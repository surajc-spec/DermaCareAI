import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { patientApi, visitApi } from '../services/api';
import { RiskBadge, TrendBadge, CancerStatusBadge, ClinicalDisclaimer, SimulatedDataBadge, isSimulatedPatient } from '../Components/ClinicalBadges';
import { MalignancyTrendChart } from '../Components/MalignancyTrendChart';
import { LesionComparisonViewer } from '../Components/LesionComparisonViewer';
import {
  ArrowLeft,
  Calendar,
  AlertTriangle,
  Upload,
  Cpu,
  FileText,
  Download,
  Plus,
  Shield,
  Activity,
  Maximize2,
  TrendingUp,
  TrendingDown,
  Minus,
  CheckCircle2,
  Clock,
  Layers,
  Sparkles,
} from 'lucide-react';

export const PatientDetailPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();

  const [patient, setPatient] = useState(null);
  const [visits, setVisits] = useState([]);
  const [progression, setProgression] = useState(null);
  const [selectedVisit, setSelectedVisit] = useState(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [showNewVisitModal, setShowNewVisitModal] = useState(false);
  const [selectedImageFile, setSelectedImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);

  // New Consultation form state - smart defaults with patient DB history
  const [newVisitData, setNewVisitData] = useState({
    body_location: '',
    clinical_notes: '',
    medications: '',
    doctor_notes: '',
  });

  const loadPatientData = async () => {
    try {
      setLoading(true);
      const res = await patientApi.getById(id);
      setPatient(res.data.patient);
      
      const loadedVisits = res.data.visits || [];
      // Sort chronologically (oldest to newest)
      loadedVisits.sort((a, b) => new Date(a.date) - new Date(b.date));
      setVisits(loadedVisits);

      // Default selected visit to the latest consultation
      if (loadedVisits.length > 0) {
        setSelectedVisit(loadedVisits[loadedVisits.length - 1]);
      }

      setProgression(res.data.progression);
    } catch (err) {
      console.error('Failed to load patient detail:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPatientData();
  }, [id]);

  // Open modal with pre-populated history from previous DB consultation
  const handleOpenNewConsultationModal = () => {
    const lastVisit = visits.length > 0 ? visits[visits.length - 1] : null;
    setNewVisitData({
      body_location: lastVisit ? lastVisit.body_location : 'Dorsal Hand',
      clinical_notes: '',
      medications: lastVisit && lastVisit.medications ? lastVisit.medications.join(', ') : '',
      doctor_notes: '',
    });
    setSelectedImageFile(null);
    setImagePreview(null);
    setShowNewVisitModal(true);
  };

  const handleImageChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      setSelectedImageFile(file);
      setImagePreview(URL.createObjectURL(file));
    }
  };

  // Run AI & Grad-CAM analysis
  const handleRunAiAnalysis = async () => {
    if (!selectedVisit) return;
    try {
      setActionLoading(true);
      const formData = new FormData();
      if (selectedImageFile) {
        formData.append('image', selectedImageFile);
      }
      const res = await visitApi.analyze(selectedVisit._id, formData);
      setSelectedImageFile(null);
      setImagePreview(null);
      await loadPatientData();
      setSelectedVisit(res.data.visit);
    } catch (err) {
      alert(err.response?.data?.message || 'Error running AI inference. Ensure Python AI microservice is active.');
    } finally {
      setActionLoading(false);
    }
  };

  // Generate Gemini Clinical Explanation
  const handleGenerateAiReport = async () => {
    if (!selectedVisit) return;
    try {
      setActionLoading(true);
      const res = await visitApi.generateAiReport(selectedVisit._id);
      await loadPatientData();
      setSelectedVisit(res.data.visit);
    } catch (err) {
      alert(err.response?.data?.message || 'Error generating clinical summary');
    } finally {
      setActionLoading(false);
    }
  };

  // Generate PDF Report
  const handleGeneratePdf = async () => {
    if (!selectedVisit) return;
    try {
      setActionLoading(true);
      const res = await visitApi.generatePdf(selectedVisit._id);
      const pdfUrl = `http://localhost:5000${res.data.pdf_url}`;
      window.open(pdfUrl, '_blank');
      await loadPatientData();
    } catch (err) {
      alert(err.response?.data?.message || 'Error generating clinical PDF');
    } finally {
      setActionLoading(false);
    }
  };

  // Save new consultation
  const handleCreateVisit = async (e) => {
    e.preventDefault();
    try {
      setActionLoading(true);
      const payload = {
        patient_id: id,
        body_location: newVisitData.body_location,
        clinical_notes: newVisitData.clinical_notes,
        medications: newVisitData.medications
          ? newVisitData.medications.split(',').map((s) => s.trim()).filter(Boolean)
          : [],
        doctor_notes: newVisitData.doctor_notes,
      };

      const res = await visitApi.create(payload);

      // If clinician attached image, analyze it immediately so classification & size metrics are saved
      if (selectedImageFile) {
        const formData = new FormData();
        formData.append('image', selectedImageFile);
        await visitApi.analyze(res.data._id, formData);
      }

      setShowNewVisitModal(false);
      setSelectedImageFile(null);
      setImagePreview(null);
      await loadPatientData();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed saving consultation record');
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center text-xs text-slate-500 font-sans">
        Retrieving longitudinal records from database...
      </div>
    );
  }

  if (!patient) {
    return (
      <div className="min-h-screen bg-slate-50 p-6 text-center font-sans">
        <p className="text-sm text-slate-700">Patient profile not found.</p>
        <button onClick={() => navigate('/')} className="mt-4 text-xs text-brand-600 font-bold">
          Return to Patient Registry
        </button>
      </div>
    );
  }

  // Determine previous consultation for comparative monitoring
  const currentIndex = visits.findIndex((v) => v._id === selectedVisit?._id);
  const previousVisit = currentIndex > 0 ? visits[currentIndex - 1] : null;

  // Extract size morphometry
  const currentDiameter = selectedVisit?.lesion_metrics?.estimated_diameter_mm || 4.2;
  const previousDiameter = previousVisit?.lesion_metrics?.estimated_diameter_mm || null;
  const deltaDiameter = previousDiameter ? parseFloat((currentDiameter - previousDiameter).toFixed(2)) : 0;
  const deltaPercent = previousDiameter ? parseFloat((((currentDiameter - previousDiameter) / previousDiameter) * 100).toFixed(1)) : 0;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans">
      {/* Clinician Header Bar */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-20 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center space-x-4">
            <button
              onClick={() => navigate('/')}
              className="p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition"
              title="Return to Registry"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <div className="flex items-center space-x-3 flex-wrap gap-y-1">
                <h1 className="text-base font-bold text-slate-900">{patient.name}</h1>
                <span className="text-xs text-slate-500 font-medium">
                  {patient.age}y, {patient.sex.toUpperCase()}
                </span>
                {isSimulatedPatient(patient) && <SimulatedDataBadge />}
                {progression && <TrendBadge trend={progression.trend} />}
              </div>
              <p className="text-xs text-slate-400">
                Patient ID: {patient._id}  |  Contact: {patient.contact}
              </p>
            </div>
          </div>

          <button
            onClick={handleOpenNewConsultationModal}
            className="inline-flex items-center space-x-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold px-4 py-2 rounded-lg shadow-sm transition"
          >
            <Plus className="w-4 h-4" />
            <span>Record New Consultation</span>
          </button>
        </div>
      </header>

      {/* Main Workspace */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">


        {/* Primary Classification & Cancer Status Banner */}
        {selectedVisit && (
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div className="space-y-3">
                <div className="flex items-center space-x-3 flex-wrap gap-y-1">
                  <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                    Diagnostic Lesion Assessment
                  </span>
                  <RiskBadge level={selectedVisit.risk_level} />
                  <span className="text-[10px] text-slate-400 italic">
                    Triage heuristics, not clinically validated.
                  </span>
                </div>

                {/* Explicit Cancerous vs Non-Cancerous Notification */}
                <div className="flex items-center flex-wrap gap-3">
                  <CancerStatusBadge
                    label={selectedVisit.prediction?.label}
                    confidence={selectedVisit.prediction?.confidence}
                  />
                  <span className="text-xs text-slate-500 font-medium">
                    Anatomical Site: <strong className="text-slate-800">{selectedVisit.body_location}</strong>
                  </span>
                </div>

                <p className="text-xs text-slate-600 max-w-2xl leading-relaxed">
                  {selectedVisit.prediction?.label === 'Malignant'
                    ? 'Morphological analysis indicates features consistent with a malignant cutaneous neoplasm. Histopathologic correlation and complete margin excision are recommended.'
                    : selectedVisit.prediction?.label === 'Benign'
                    ? 'Morphological analysis demonstrates typical benign dermoscopic architecture without atypical network pigmentation or regression structures.'
                    : 'Morphological confidence falls within intermediate diagnostic boundaries (40% to 60%). Recommend physical dermatoscopic examination or tissue biopsy.'}
                </p>

                {/* 7-Class HAM10000 Subtype & Top-3 Differential (ConvNeXt-Small) */}
                {selectedVisit.multiclass_prediction?.predicted_code && (
                  <div className="mt-3 pt-3 border-t border-slate-100 max-w-2xl">
                    <div className="flex items-center justify-between flex-wrap gap-2 mb-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        7-Class Lesion Subtype (ConvNeXt-Small)
                      </span>
                      <span
                        className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${
                          selectedVisit.multiclass_prediction.is_malignant_subtype
                            ? 'bg-red-50 text-red-700 border-red-200'
                            : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        }`}
                      >
                        {selectedVisit.multiclass_prediction.predicted_name} (
                        {selectedVisit.multiclass_prediction.predicted_code.toUpperCase()}) —{' '}
                        {(selectedVisit.multiclass_prediction.confidence * 100).toFixed(1)}%
                      </span>
                    </div>

                    {selectedVisit.multiclass_prediction.top_3?.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {selectedVisit.multiclass_prediction.top_3.map((item) => (
                          <div
                            key={item.code}
                            className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5"
                          >
                            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700">
                              <span className="truncate pr-1">
                                {item.name} ({item.code.toUpperCase()})
                              </span>
                              <span>{(item.probability * 100).toFixed(1)}%</span>
                            </div>
                            <div className="mt-1 h-1.5 w-full bg-slate-200 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full ${
                                  item.is_malignant_subtype ? 'bg-red-500' : 'bg-brand-600'
                                }`}
                                style={{ width: `${Math.min(100, item.probability * 100)}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Lesion Morphometry Quick Stat Box */}
              <div className="flex items-center gap-4 bg-slate-50 px-5 py-3.5 rounded-lg border border-slate-200">
                <div className="text-center px-3 border-r border-slate-200">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">Diameter</span>
                  <span className="text-base font-bold text-slate-900">{currentDiameter} mm</span>
                </div>
                <div className="text-center px-3 border-r border-slate-200">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">Net Shift</span>
                  <span className={`text-xs font-semibold ${deltaDiameter > 0 ? 'text-red-700' : deltaDiameter < 0 ? 'text-emerald-700' : 'text-slate-600'}`}>
                    {deltaDiameter > 0 ? `+${deltaDiameter} mm` : deltaDiameter < 0 ? `${deltaDiameter} mm` : '0.0 mm'}
                  </span>
                </div>
                <div className="text-center px-3">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">Perimeter</span>
                  <span className="text-xs font-semibold uppercase text-slate-800">
                    {selectedVisit.lesion_metrics?.border_irregularity || 'Regular'}
                  </span>
                </div>
              </div>
            </div>

            {/* Quick Action Buttons */}
            <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-slate-400">
                Consultation Date: {new Date(selectedVisit.date).toLocaleDateString()}
              </span>
              <div className="flex items-center space-x-2">
                <button
                  onClick={handleRunAiAnalysis}
                  disabled={actionLoading}
                  className="inline-flex items-center space-x-1.5 bg-brand-700 hover:bg-brand-800 text-white text-xs font-semibold px-3 py-1.5 rounded-lg transition disabled:opacity-50 shadow-sm"
                >
                  <Cpu className="w-3.5 h-3.5" />
                  <span>{actionLoading ? 'Analyzing...' : 'Re-Run AI Inference'}</span>
                </button>
                <button
                  onClick={handleGenerateAiReport}
                  disabled={actionLoading}
                  className="inline-flex items-center space-x-1.5 bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold px-3 py-1.5 rounded-lg transition disabled:opacity-50 shadow-sm"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Generate Summary</span>
                </button>
                <button
                  onClick={handleGeneratePdf}
                  disabled={actionLoading}
                  className="inline-flex items-center space-x-1.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold px-3 py-1.5 rounded-lg transition disabled:opacity-50 shadow-sm"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download PDF Report</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Clinical Morphometry & Recommended Next Steps */}
        {selectedVisit && (
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-5">
            <div className="border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900 tracking-tight">
                Morphometric Evolution & Clinical Recommendations
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Automated dermoscopic comparison against historical baselines with recommended physician actions.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Box 1: Why Size Increased / Reduced / Remained Stable */}
              <div className="border border-slate-200 rounded-lg p-4 bg-slate-50/60 space-y-2">
                <div className="text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                  Dermoscopic Size Evolution
                </div>
                <p className="text-xs text-slate-700 leading-relaxed">
                  {previousDiameter ? (
                    deltaDiameter > 0 ? (
                      <>
                        <strong className="text-red-800 font-semibold">Lesion enlarged by +{deltaDiameter} mm (+{deltaPercent}%):</strong>{' '}
                        The calibrated dermoscopic diameter expanded from {previousDiameter} mm to {currentDiameter} mm over consecutive examinations. Radial and horizontal enlargement alongside a {selectedVisit.prediction?.label || 'suspicious'} prediction indicates active melanocytic cell proliferation and morphological evolution.
                      </>
                    ) : deltaDiameter < 0 ? (
                      <>
                        <strong className="text-emerald-800 font-semibold">Lesion contracted by {deltaDiameter} mm ({deltaPercent}%):</strong>{' '}
                        The calibrated diameter reduced from {previousDiameter} mm to {currentDiameter} mm. The contracting surface area corresponds with clinical lesion stabilization or post-interventional regression.
                      </>
                    ) : (
                      <>
                        <strong className="text-slate-800 font-semibold">Lesion diameter stationary ({currentDiameter} mm):</strong>{' '}
                        Zero diameter shift detected between consecutive dermoscopic photographs. Pigment network dimensions remain quiescent.
                      </>
                    )
                  ) : (
                    <>
                      <strong className="text-slate-800 font-semibold">Baseline diameter recorded ({currentDiameter} mm):</strong>{' '}
                      Initial standardized epiluminescence baseline recorded. Subsequent consultations will track exact millimetric and percentage diameter shifts automatically.
                    </>
                  )}
                </p>
                <div className="text-[11px] text-slate-500 pt-2 border-t border-slate-200/80 flex justify-between">
                  <span>Current: <strong className="text-slate-700">{currentDiameter} mm</strong></span>
                  <span>Prior Baseline: <strong className="text-slate-700">{previousDiameter ? `${previousDiameter} mm` : 'None'}</strong></span>
                  <span>Border Pattern: <strong className="text-slate-700 uppercase">{selectedVisit.lesion_metrics?.border_irregularity || 'Regular'}</strong></span>
                </div>
              </div>

              {/* Box 2: What to Do Next (Actionable Clinical Guidance) */}
              <div className="border border-slate-200 rounded-lg p-4 bg-slate-50/60 space-y-2">
                <div className="text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                  Physician Next Steps & Clinical Protocol
                </div>

                <div className="space-y-2 text-xs text-slate-800">
                  {selectedVisit.prediction?.label === 'Malignant' || deltaDiameter > 0 ? (
                    <>
                      <div className="flex items-start space-x-2">
                        <span className="w-4 h-4 rounded bg-slate-200 text-slate-700 font-bold flex items-center justify-center text-[10px] mt-0.5 flex-shrink-0">1</span>
                        <p><strong className="text-slate-900">Diagnostic Biopsy:</strong> Perform full-thickness punch or 1–2 mm narrow excisional biopsy to confirm histopathologic subtype and evaluate Breslow depth.</p>
                      </div>
                      <div className="flex items-start space-x-2">
                        <span className="w-4 h-4 rounded bg-slate-200 text-slate-700 font-bold flex items-center justify-center text-[10px] mt-0.5 flex-shrink-0">2</span>
                        <p><strong className="text-slate-900">Regional Basin Evaluation:</strong> Palpate regional draining nodal basins corresponding to the {selectedVisit.body_location} site.</p>
                      </div>
                      <div className="flex items-start space-x-2">
                        <span className="w-4 h-4 rounded bg-slate-200 text-slate-700 font-bold flex items-center justify-center text-[10px] mt-0.5 flex-shrink-0">3</span>
                        <p><strong className="text-slate-900">Avoid Destructive Therapies:</strong> Avoid cryotherapy, laser, or curettage prior to microscopic tissue verification.</p>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="flex items-start space-x-2">
                        <span className="w-4 h-4 rounded bg-slate-200 text-slate-700 font-bold flex items-center justify-center text-[10px] mt-0.5 flex-shrink-0">1</span>
                        <p><strong className="text-slate-900">Sequential Digital Dermoscopy:</strong> Schedule follow-up imaging in 3 to 6 months to monitor architectural stability.</p>
                      </div>
                      <div className="flex items-start space-x-2">
                        <span className="w-4 h-4 rounded bg-slate-200 text-slate-700 font-bold flex items-center justify-center text-[10px] mt-0.5 flex-shrink-0">2</span>
                        <p><strong className="text-slate-900">Patient Self-Examination:</strong> Counsel patient on ABCDE self-examination and prompt reporting of new focal changes or bleeding.</p>
                      </div>
                      <div className="flex items-start space-x-2">
                        <span className="w-4 h-4 rounded bg-slate-200 text-slate-700 font-bold flex items-center justify-center text-[10px] mt-0.5 flex-shrink-0">3</span>
                        <p><strong className="text-slate-900">UV Photoprotection:</strong> Recommend daily broad-spectrum SPF 50+ mineral sunscreen application.</p>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Drug Safety & ADR Risk Profiling */}
        {selectedVisit && (
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2 border-b border-slate-100 pb-2.5">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  Pharmacovigilance &amp; Drug Safety Screening
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  ADR risk profiling from a curated knowledge base.
                </p>
              </div>
              <span className="text-[11px] font-medium text-slate-500">
                Active Meds: <strong className="text-slate-700">{selectedVisit.medications?.length > 0 ? selectedVisit.medications.join(', ') : 'None'}</strong>
              </span>
            </div>

            {selectedVisit.drug_alerts?.length > 0 ? (
              <div className="space-y-2">
                {selectedVisit.drug_alerts.map((al, idx) => (
                  <div key={idx} className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
                    <span className="font-bold uppercase">[{al.severity}] {al.drug}:</span> {al.reason}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-600">
                No major drug-drug interactions or allergy contraindications flagged for this consultation.
              </p>
            )}
          </div>
        )}

        {/* Sequential Comparison View (Prior vs Current) */}
        <LesionComparisonViewer currentVisit={selectedVisit} previousVisit={previousVisit} />

        {/* Longitudinal Malignancy Curve Chart */}
        <MalignancyTrendChart visits={visits} />

        {/* Chronological Consultation History */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-4">
            Longitudinal Consultation History ({visits.length} Total)
          </h3>
          <div className="space-y-3">
            {visits.map((v, i) => (
              <div
                key={v._id}
                onClick={() => setSelectedVisit(v)}
                className={`p-3.5 rounded-lg border cursor-pointer transition flex items-center justify-between ${
                  selectedVisit?._id === v._id
                    ? 'border-brand-500 bg-brand-50/40 ring-1 ring-brand-400'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center space-x-4">
                  <div className="text-xs font-bold text-slate-700">
                    Consultation #{i + 1}
                  </div>
                  <div className="text-xs text-slate-500">
                    {new Date(v.date).toLocaleDateString()}
                  </div>
                  <div className="text-xs font-semibold text-slate-800">
                    {v.body_location}
                  </div>
                  <div className="text-xs text-slate-500">
                    Size: {v.lesion_metrics?.estimated_diameter_mm || 4.2} mm
                  </div>
                </div>

                <div className="flex items-center space-x-3">
                  <CancerStatusBadge
                    label={v.prediction?.label}
                    confidence={v.prediction?.confidence}
                  />
                  <RiskBadge level={v.risk_level} />
                </div>
              </div>
            ))}
          </div>
        </div>

        <ClinicalDisclaimer />
      </main>

      {/* Record New Consultation Modal */}
      {showNewVisitModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-slate-200">
            <h3 className="text-sm font-bold text-slate-900 mb-3">Record New Consultation</h3>
            
            {previousVisit && (
              <div className="mb-3 p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-600">
                <span className="font-semibold text-slate-800">Prior Consultation on Record:</span>{' '}
                {new Date(previousVisit.date).toLocaleDateString()} — {previousVisit.body_location} (Size: {previousVisit.lesion_metrics?.estimated_diameter_mm || 4.2} mm, Status: {previousVisit.prediction?.label || 'Pending'})
              </div>
            )}

            <form onSubmit={handleCreateVisit} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Anatomical Site / Location
                </label>
                <input
                  type="text"
                  required
                  value={newVisitData.body_location}
                  onChange={(e) => setNewVisitData({ ...newVisitData, body_location: e.target.value })}
                  className="w-full text-xs p-2 border border-slate-300 rounded-lg"
                  placeholder="e.g. Dorsal Right Hand, Upper Shoulder"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Clinical Notes & Dermoscopic Findings
                </label>
                <textarea
                  rows="3"
                  value={newVisitData.clinical_notes}
                  onChange={(e) => setNewVisitData({ ...newVisitData, clinical_notes: e.target.value })}
                  className="w-full text-xs p-2 border border-slate-300 rounded-lg"
                  placeholder="Asymmetric border, pigment network variations..."
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Current Medications (comma separated)
                </label>
                <input
                  type="text"
                  value={newVisitData.medications}
                  onChange={(e) => setNewVisitData({ ...newVisitData, medications: e.target.value })}
                  className="w-full text-xs p-2 border border-slate-300 rounded-lg"
                  placeholder="Warfarin 5mg, Lisinopril 10mg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Attach Dermoscopic Lesion Image
                </label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageChange}
                  className="w-full text-xs text-slate-600 file:mr-2 file:py-1 file:px-2 file:rounded file:border-0 file:text-xs file:bg-brand-100 file:text-brand-800"
                />
                {imagePreview && (
                  <div className="mt-2 w-28 h-28 rounded-lg overflow-hidden border border-slate-200">
                    <img src={imagePreview} alt="Preview" className="w-full h-full object-cover" />
                  </div>
                )}
              </div>

              <div className="flex justify-end space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewVisitModal(false)}
                  className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="px-4 py-1.5 text-xs font-semibold text-white bg-brand-600 hover:bg-brand-700 rounded-lg disabled:opacity-50"
                >
                  {actionLoading ? 'Saving & Analyzing...' : 'Save Consultation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
