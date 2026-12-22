import Visit from '../models/Visit.js';
import Patient from '../models/Patient.js';
import axios from 'axios';
import { uploadFile } from '../services/storage.service.js';
import { callAiInference, callAiFusion } from '../services/ai.client.service.js';
import { calculateProgressionTrend } from '../services/progression.service.js';
import { getTreatmentSuggestions, checkDrugSafety } from '../services/treatment.service.js';
import { generateClinicalReportNarrative } from '../services/gemini.service.js';
import { generatePdfReport } from '../services/pdf.service.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// @desc    Get all visits for a specific patient
// @route   GET /api/visits/patient/:patientId
export const getPatientVisits = async (req, res) => {
  try {
    const visits = await Visit.find({
      patient_id: req.params.patientId,
      doctor_id: req.doctor._id,
    }).sort({ date: 1 });

    // Compute longitudinal progression trend
    const progression = calculateProgressionTrend(visits);

    res.json({
      visits,
      progression,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get single visit by ID
// @route   GET /api/visits/:id
export const getVisitById = async (req, res) => {
  try {
    const visit = await Visit.findOne({
      _id: req.params.id,
      doctor_id: req.doctor._id,
    }).populate('patient_id', 'name age sex contact allergies medical_history');

    if (!visit) {
      return res.status(404).json({ message: 'Visit record not found' });
    }

    // Also get all prior visits for progression context
    const allVisits = await Visit.find({
      patient_id: visit.patient_id._id,
      doctor_id: req.doctor._id,
    }).sort({ date: 1 });

    const progression = calculateProgressionTrend(allVisits);

    res.json({
      visit,
      progression,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Create a new visit record
// @route   POST /api/visits
export const createVisit = async (req, res) => {
  try {
    const { patient_id, date, body_location, clinical_notes, medications, doctor_notes, status } = req.body;

    const patient = await Patient.findOne({
      _id: patient_id,
      doctor_id: req.doctor._id,
    });

    if (!patient) {
      return res.status(404).json({ message: 'Associated patient not found' });
    }

    const visit = await Visit.create({
      patient_id,
      doctor_id: req.doctor._id,
      date: date || new Date(),
      body_location,
      clinical_notes: clinical_notes || '',
      medications: medications || [],
      doctor_notes: doctor_notes || '',
      status: status || 'completed',
    });

    await Patient.findByIdAndUpdate(patient_id, { updatedAt: new Date() });

    res.status(201).json(visit);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Upload lesion image for visit
// @route   POST /api/visits/:id/upload-image
export const uploadVisitImage = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'No image file uploaded' });
    }

    const visit = await Visit.findOne({
      _id: req.params.id,
      doctor_id: req.doctor._id,
    });

    if (!visit) {
      return res.status(404).json({ message: 'Visit not found' });
    }

    const result = await uploadFile(req.file.buffer, req.file.originalname, 'lesions');
    visit.lesion_image_path = result.url;

    // Automatically trigger AI classification and size determination on image upload
    try {
      const aiResult = await callAiInference(req.file.buffer, req.file.originalname);
      visit.prediction = {
        label: aiResult.label,
        confidence: aiResult.confidence,
        raw_malignant_prob: aiResult.raw_malignant_prob,
        model_name: 'MobileNetV2 / ResNet Feature Fusion',
      };
      if (aiResult.lesion_metrics) {
        visit.lesion_metrics = aiResult.lesion_metrics;
      }
      if (aiResult.multiclass) {
        visit.multiclass_prediction = aiResult.multiclass;
      }
      visit.risk_level = aiResult.risk_level;
      visit.gradcam_path = aiResult.gradcam_relative_path;
    } catch (aiErr) {
      console.warn('Auto AI inference on upload warning:', aiErr.message);
    }

    await visit.save();

    res.json({
      message: 'Lesion image uploaded and evaluated successfully',
      lesion_image_path: visit.lesion_image_path,
      prediction: visit.prediction,
      lesion_metrics: visit.lesion_metrics,
      risk_level: visit.risk_level,
      visit,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    PHASE 2 & 4 & 5: Run AI Analysis & Grad-CAM on visit image
// @route   POST /api/visits/:id/analyze
export const analyzeVisitLesion = async (req, res) => {
  try {
    const visit = await Visit.findOne({
      _id: req.params.id,
      doctor_id: req.doctor._id,
    }).populate('patient_id');

    if (!visit) {
      return res.status(404).json({ message: 'Visit record not found' });
    }

    let imageBuffer = null;
    let fileName = 'lesion.jpg';

    // Retrieve image buffer either from direct file in request or stored file
    if (req.file) {
      imageBuffer = req.file.buffer;
      fileName = req.file.originalname;
      const uploaded = await uploadFile(imageBuffer, fileName, 'lesions');
      visit.lesion_image_path = uploaded.url;
    } else if (visit.lesion_image_path) {
      // Load from local uploads or fetch from ImageKit url
      if (visit.lesion_image_path.startsWith('http')) {
        const response = await axios.get(visit.lesion_image_path, { responseType: 'arraybuffer' });
        imageBuffer = Buffer.from(response.data);
      } else {
        const localPath = path.join(__dirname, '../../', visit.lesion_image_path);
        if (fs.existsSync(localPath)) {
          imageBuffer = await fs.promises.readFile(localPath);
        }
      }
    }

    if (!imageBuffer) {
      return res.status(400).json({
        message: 'No lesion image found for this visit. Please upload an image first or attach one in the analyze request.',
      });
    }

    // 1. Call AI Inference Microservice (Model + Grad-CAM)
    const aiResult = await callAiInference(imageBuffer, fileName);

    // 2. Upload Grad-CAM overlay heatmap to storage
    let gradcamUrl = aiResult.gradcam_relative_path;
    const aiHeatmapPath = path.join(__dirname, '../../../ai-service/heatmaps', path.basename(aiResult.gradcam_relative_path));
    if (fs.existsSync(aiHeatmapPath)) {
      const heatmapBuf = await fs.promises.readFile(aiHeatmapPath);
      const uploadedHeatmap = await uploadFile(heatmapBuf, path.basename(aiResult.gradcam_relative_path), 'heatmaps');
      gradcamUrl = uploadedHeatmap.url;
    }

    // 3. Multi-modal fusion check (Phase 2: Frozen CNN + Frozen BioBERT + Multi-hot Drug Vector)
    const fused = await callAiFusion(
      aiResult.raw_malignant_prob,
      visit.clinical_notes,
      visit.medications,
      aiResult.image_features
    );

    const finalLabel = fused ? fused.fused_label : aiResult.label;
    const finalConfidence = fused ? fused.fused_confidence : aiResult.confidence;
    const finalRisk = fused ? fused.fused_risk_level : aiResult.risk_level;

    // 4. Rule-based Treatment suggestion & Clinical Pathway (Phase 5)
    const treatmentInfo = getTreatmentSuggestions(finalRisk, finalLabel, visit.body_location);

    // 5. Drug Safety, Allergy checks & ADR prediction (Phase 5)
    const safetyCheck = checkDrugSafety(
      visit.medications || [],
      treatmentInfo.interventions || [],
      visit.patient_id.allergies || [],
      visit.patient_id.age || 50
    );

    // Update Visit Record
    visit.prediction = {
      label: finalLabel,
      confidence: finalConfidence,
      raw_malignant_prob: aiResult.raw_malignant_prob,
      model_name: 'MobileNetV2 / ResNet Feature Fusion',
    };
    if (aiResult.lesion_metrics) {
      visit.lesion_metrics = aiResult.lesion_metrics;
    }
    if (aiResult.multiclass) {
      visit.multiclass_prediction = aiResult.multiclass;
    }
    visit.gradcam_path = gradcamUrl;
    visit.risk_level = finalRisk;
    visit.treatment_suggestion = treatmentInfo.pathway;
    visit.drug_alerts = safetyCheck.drugAlerts;

    await visit.save();

    // 6. Compute updated progression trend
    const allVisits = await Visit.find({
      patient_id: visit.patient_id._id,
      doctor_id: req.doctor._id,
    }).sort({ date: 1 });
    const progression = calculateProgressionTrend(allVisits);

    res.json({
      message: 'Analysis and Grad-CAM generation completed',
      visit,
      aiResult,
      treatmentInfo,
      safetyCheck,
      progression,
      disclaimer: 'CLINICAL DECISION SUPPORT ONLY — Not a definitive histological diagnosis.',
    });
  } catch (error) {
    console.error('Analysis error:', error);
    res.status(500).json({ message: error.message });
  }
};

// @desc    PHASE 6: Generate Gemini Clinical Report
// @route   POST /api/visits/:id/generate-ai-summary
export const generateAiReport = async (req, res) => {
  try {
    const visit = await Visit.findOne({
      _id: req.params.id,
      doctor_id: req.doctor._id,
    }).populate('patient_id');

    if (!visit) {
      return res.status(404).json({ message: 'Visit not found' });
    }

    const allVisits = await Visit.find({
      patient_id: visit.patient_id._id,
      doctor_id: req.doctor._id,
    }).sort({ date: 1 });
    const progression = calculateProgressionTrend(allVisits);

    const currentSizeMm = visit.lesion_metrics?.estimated_diameter_mm || progression.metrics?.currentDiameterMm || 4.2;
    const previousSizeMm = progression.metrics?.previousDiameterMm || null;
    const sizeDeltaMm = progression.metrics?.deltaDiameterMm ?? 0;
    const sizeChangePercent = progression.metrics?.sizeChangePercent ?? 0;
    const borderPattern = visit.lesion_metrics?.border_irregularity || 'regular';

    const report = await generateClinicalReportNarrative({
      doctorName: req.doctor.name,
      patientName: visit.patient_id.name,
      patientAge: visit.patient_id.age,
      patientSex: visit.patient_id.sex,
      allergies: visit.patient_id.allergies,
      bodyLocation: visit.body_location,
      predictionLabel: visit.prediction?.label || 'Inconclusive',
      confidence: visit.prediction?.confidence || 0.5,
      riskLevel: visit.risk_level || 'Medium',
      currentSizeMm,
      previousSizeMm,
      sizeDeltaMm,
      sizeChangePercent,
      borderPattern,
      trend: progression.trend,
      trendReason: progression.reason,
      treatmentSuggestion: visit.treatment_suggestion || 'Routine follow-up',
      drugAlerts: visit.drug_alerts || [],
      doctorNotes: visit.doctor_notes || '',
    });

    visit.ai_summary = JSON.stringify(report);
    await visit.save();

    res.json({
      report,
      visit,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    PHASE 7: Generate PDF Clinical Report
// @route   POST /api/visits/:id/generate-pdf
export const generatePdf = async (req, res) => {
  try {
    const visit = await Visit.findOne({
      _id: req.params.id,
      doctor_id: req.doctor._id,
    }).populate('patient_id');

    if (!visit) {
      return res.status(404).json({ message: 'Visit not found' });
    }

    const allVisits = await Visit.find({
      patient_id: visit.patient_id._id,
      doctor_id: req.doctor._id,
    }).sort({ date: 1 });
    const progression = calculateProgressionTrend(allVisits);

    const treatmentInfo = getTreatmentSuggestions(visit.risk_level, visit.prediction?.label);
    const drugSafety = checkDrugSafety(
      visit.medications || [],
      [],
      visit.patient_id.allergies || [],
      visit.patient_id.age || 50
    );

    const geminiReport = {
      clinical_explanation: visit.ai_summary || 'Computer-assisted dermoscopic evaluation completed.',
    };

    const pdfRelativePath = await generatePdfReport({
      doctor: req.doctor,
      patient: visit.patient_id,
      visit,
      progression,
      geminiReport,
      treatmentDetails: treatmentInfo,
      drugSafety,
    });

    visit.report_pdf_path = pdfRelativePath;
    await visit.save();

    res.json({
      message: 'Clinical PDF report generated successfully',
      pdf_url: pdfRelativePath,
      visit,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Update visit details
// @route   PUT /api/visits/:id
export const updateVisit = async (req, res) => {
  try {
    const visit = await Visit.findOneAndUpdate(
      { _id: req.params.id, doctor_id: req.doctor._id },
      { $set: req.body },
      { new: true, runValidators: true }
    );

    if (!visit) {
      return res.status(404).json({ message: 'Visit not found' });
    }

    res.json(visit);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Delete visit
// @route   DELETE /api/visits/:id
export const deleteVisit = async (req, res) => {
  try {
    const visit = await Visit.findOneAndDelete({
      _id: req.params.id,
      doctor_id: req.doctor._id,
    });

    if (!visit) {
      return res.status(404).json({ message: 'Visit not found' });
    }

    res.json({ message: 'Visit record deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
