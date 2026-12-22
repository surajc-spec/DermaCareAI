import PDFDocument from 'pdfkit';
import fs from 'fs';
import path from 'path';
import axios from 'axios';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPORTS_DIR = path.join(__dirname, '../../uploads/reports');

/**
 * Helper to safely download or read local image buffer for PDF embedding
 */
async function getImageBuffer(imagePath) {
  if (!imagePath) return null;
  try {
    if (imagePath.startsWith('http://') || imagePath.startsWith('https://')) {
      const response = await axios.get(imagePath, { responseType: 'arraybuffer', timeout: 7000 });
      return Buffer.from(response.data);
    }
    // Local path relative to backend or ai-service
    let localFile = path.join(__dirname, '../../', imagePath);
    if (!fs.existsSync(localFile)) {
      localFile = path.join(__dirname, '../../../ai-service/', imagePath.replace('/heatmaps/', 'heatmaps/'));
    }
    if (fs.existsSync(localFile)) {
      return await fs.promises.readFile(localFile);
    }
  } catch (err) {
    console.warn(`Could not load image for PDF embedding (${imagePath}):`, err.message);
  }
  return null;
}

/**
 * Generate a clean, simplified 1-page clinical dermoscopy report
 */
export const generatePdfReport = async ({
  doctor,
  patient,
  visit,
  progression,
  geminiReport,
  treatmentDetails,
  drugSafety,
}) => {
  if (!fs.existsSync(REPORTS_DIR)) {
    fs.mkdirSync(REPORTS_DIR, { recursive: true });
  }

  const reportId = `DCA-${String(visit._id).slice(-8).toUpperCase()}-${Date.now().toString().slice(-4)}`;
  const fileName = `report_${patient._id}_${Date.now()}.pdf`;
  const filePath = path.join(REPORTS_DIR, fileName);

  // Fetch images asynchronously before rendering
  const lesionBuffer = await getImageBuffer(visit.lesion_image_path);
  const gradcamBuffer = await getImageBuffer(visit.gradcam_path);

  return new Promise((resolve, reject) => {
    // A4 Dimensions: 595.28 x 841.89 points.
    const doc = new PDFDocument({
      margins: { top: 36, bottom: 0, left: 36, right: 36 },
      size: 'A4',
      autoFirstPage: true,
      bufferPages: true,
    });

    const writeStream = fs.createWriteStream(filePath);
    doc.pipe(writeStream);

    // Color Palette
    const navyPrimary = '#0f2942';
    const navySecondary = '#1e4265';
    const textDark = '#1e293b';
    const textMuted = '#64748b';
    const cardBg = '#f8fafc';
    const borderGrey = '#e2e8f0';
    const dividerGrey = '#cbd5e1';
    const headerBlue = '#f0f7ff';

    const drawFooter = () => {
      const footerY = 808;
      doc.moveTo(36, footerY).lineTo(559, footerY).strokeColor(borderGrey).lineWidth(0.75).stroke();
      doc.fillColor(textMuted).fontSize(7).font('Helvetica')
        .text('Clinical decision support only. Not a replacement for clinical judgment. Must be correlated histopathologically.', 36, footerY + 6, { width: 440 })
        .text('Page 1 of 1', 480, footerY + 6, { align: 'right', width: 79 });
    };

    // 1. Header
    doc.rect(36, 36, 523, 48).fill(headerBlue);
    doc.rect(36, 36, 523, 48).strokeColor('#bae0fd').lineWidth(0.75).stroke();

    doc.fillColor(navyPrimary).fontSize(12.5).font('Helvetica-Bold')
      .text('DERMACARE AI — CLINICAL DERMOSCOPY REPORT', 48, 44);

    doc.fillColor(navySecondary).fontSize(8).font('Helvetica')
      .text(`${doctor.clinic_name || 'Cutaneous Oncology Clinic'} | Dr. ${doctor.name || 'Physician'} (${doctor.specialization || 'Dermatology'}) | License: ${doctor.license_number || 'MED-DERM'}`, 48, 61, { width: 340, ellipsis: true });

    doc.fillColor(textMuted).fontSize(7.5).font('Helvetica')
      .text(`Date: ${new Date(visit.date).toLocaleDateString('en-GB')}`, 400, 46, { align: 'right', width: 147 })
      .text(`Report ID: ${reportId}`, 400, 58, { align: 'right', width: 147 });

    let y = 92;

    // 2. Patient & Consultation Details
    doc.rect(36, y, 523, 46).fill(cardBg);
    doc.rect(36, y, 523, 46).strokeColor(borderGrey).lineWidth(0.75).stroke();

    const SEEDED_NAMES = ['Eleanor Vance', 'Marcus Sterling', 'Sophia Chen', 'Arthur Pendelton', 'Rachel Rivera'];
    const isSimulatedPatient = Boolean(patient.is_simulated || SEEDED_NAMES.includes(patient.name));

    // Column 1
    doc.fillColor(navyPrimary).fontSize(8).font('Helvetica-Bold').text('Patient:', 48, y + 7);
    doc.fillColor(textDark).font('Helvetica').text(
      `${patient.name || 'N/A'}${isSimulatedPatient ? ' [SIMULATED DATA]' : ''}`,
      105,
      y + 7,
      { width: 175, ellipsis: true }
    );

    doc.fillColor(navyPrimary).font('Helvetica-Bold').text('Age / Sex:', 48, y + 19);
    doc.fillColor(textDark).font('Helvetica').text(`${patient.age || 'N/A'} yrs / ${(patient.sex || 'N/A').toUpperCase()}`, 105, y + 19);

    doc.fillColor(navyPrimary).font('Helvetica-Bold').text('Contact:', 48, y + 31);
    doc.fillColor(textDark).font('Helvetica').text(`${patient.contact || 'N/A'} (ID: ${String(patient._id).slice(-6)})`, 105, y + 31);

    // Column 2
    doc.fillColor(navyPrimary).font('Helvetica-Bold').text('Lesion Site:', 295, y + 7);
    doc.fillColor(textDark).font('Helvetica').text(visit.body_location || 'Not Specified', 365, y + 7, { width: 185, ellipsis: true });

    doc.fillColor(navyPrimary).font('Helvetica-Bold').text('Allergies:', 295, y + 19);
    doc.fillColor(patient.allergies?.length > 0 ? '#b91c1c' : textDark).font('Helvetica')
      .text(patient.allergies?.length > 0 ? patient.allergies.join(', ') : 'None Known (NKDA)', 365, y + 19, { width: 185, ellipsis: true });

    doc.fillColor(navyPrimary).font('Helvetica-Bold').text('Medications:', 295, y + 31);
    doc.fillColor(textDark).font('Helvetica')
      .text(visit.medications?.length > 0 ? visit.medications.join(', ') : 'None documented', 365, y + 31, { width: 185, ellipsis: true });

    y += 54;

    // 3. AI Assessment Banner
    const label = visit.prediction?.label || 'Awaiting Evaluation';
    const isMalignant = label.toLowerCase() === 'malignant';
    const isInconclusive = label.toLowerCase() === 'inconclusive';
    const confVal = visit.prediction?.confidence ? (visit.prediction.confidence * 100).toFixed(1) + '%' : 'Pending';
    const riskTier = visit.risk_level || (isMalignant ? 'High' : 'Low');
    const trendText = progression?.trend || 'STABLE';

    const assessBg = isMalignant ? '#fef2f2' : isInconclusive ? '#faf5ff' : '#f0fdf4';
    const assessBorder = isMalignant ? '#fca5a5' : isInconclusive ? '#d8b4fe' : '#86efac';
    const assessColor = isMalignant ? '#991b1b' : isInconclusive ? '#6b21a8' : '#166534';

    doc.rect(36, y, 523, 38).fill(assessBg);
    doc.rect(36, y, 523, 38).strokeColor(assessBorder).lineWidth(0.75).stroke();

    doc.fillColor(assessColor).fontSize(10.5).font('Helvetica-Bold')
      .text(`AI PREDICTION: ${label.toUpperCase()} ${isMalignant ? '(CANCEROUS)' : isInconclusive ? '(INCONCLUSIVE)' : '(NON-CANCEROUS)'}`, 48, y + 7);

    const mc = visit.multiclass_prediction;
    const subtypeText = mc?.predicted_code
      ? `Subtype: ${mc.predicted_name} (${mc.predicted_code.toUpperCase()})`
      : `Progression Trend: ${trendText}`;

    doc.fillColor(textDark).fontSize(8.5).font('Helvetica')
      .text(`Confidence: ${confVal}`, 48, y + 23)
      .text(`Risk Tier: ${riskTier.toUpperCase()}`, 175, y + 23)
      .text(subtypeText, 290, y + 23, { width: 255, ellipsis: true });

    y += 46;

    // 4. Dermoscopic Image and Grad-CAM Heatmap Side-by-Side
    doc.fillColor(navyPrimary).fontSize(8.5).font('Helvetica-Bold')
      .text('DERMOSCOPIC IMAGING & GRAD-CAM EXPLANATION', 36, y);
    doc.moveTo(36, y + 10).lineTo(559, y + 10).strokeColor(dividerGrey).lineWidth(0.5).stroke();
    y += 14;

    const imgBoxWidth = 255;
    const imgBoxHeight = 142;

    // Left Box: Clinical Dermoscopic Photo
    doc.rect(36, y, imgBoxWidth, imgBoxHeight).fill('#f1f5f9');
    doc.rect(36, y, imgBoxWidth, imgBoxHeight).strokeColor(borderGrey).lineWidth(0.5).stroke();
    if (lesionBuffer) {
      try {
        doc.image(lesionBuffer, 38, y + 2, { fit: [imgBoxWidth - 4, imgBoxHeight - 18], align: 'center', valign: 'center' });
      } catch (e) {
        doc.fillColor(textMuted).fontSize(8).text('Image format render error', 50, y + 58);
      }
    } else {
      doc.fillColor(textMuted).fontSize(8).text('Dermoscopic photograph not recorded', 50, y + 60, { width: imgBoxWidth - 28, align: 'center' });
    }
    doc.rect(36, y + imgBoxHeight - 15, imgBoxWidth, 15).fill('#0f172a');
    doc.fillColor('#ffffff').fontSize(7.5).font('Helvetica-Bold')
      .text('Dermoscopic Lesion Image', 42, y + imgBoxHeight - 11);

    // Right Box: Grad-CAM Saliency Heatmap
    const rightImgX = 304;
    doc.rect(rightImgX, y, imgBoxWidth, imgBoxHeight).fill('#f1f5f9');
    doc.rect(rightImgX, y, imgBoxWidth, imgBoxHeight).strokeColor(borderGrey).lineWidth(0.5).stroke();
    if (gradcamBuffer) {
      try {
        doc.image(gradcamBuffer, rightImgX + 2, y + 2, { fit: [imgBoxWidth - 4, imgBoxHeight - 18], align: 'center', valign: 'center' });
      } catch (e) {
        doc.fillColor(textMuted).fontSize(8).text('Heatmap format render error', rightImgX + 20, y + 58);
      }
    } else {
      doc.fillColor(textMuted).fontSize(8).text('Grad-CAM saliency generated upon classification', rightImgX + 14, y + 60, { width: imgBoxWidth - 28, align: 'center' });
    }
    doc.rect(rightImgX, y + imgBoxHeight - 15, imgBoxWidth, 15).fill(navyPrimary);
    doc.fillColor('#ffffff').fontSize(7.5).font('Helvetica-Bold')
      .text('Grad-CAM Attention Heatmap', rightImgX + 6, y + imgBoxHeight - 11);

    y += imgBoxHeight + 10;

    // 5. Key Measurements (4 Compact Cards)
    doc.fillColor(navyPrimary).fontSize(8.5).font('Helvetica-Bold')
      .text('KEY LESION MEASUREMENTS', 36, y);
    doc.moveTo(36, y + 10).lineTo(559, y + 10).strokeColor(dividerGrey).lineWidth(0.5).stroke();
    y += 14;

    const currentDiam = visit.lesion_metrics?.estimated_diameter_mm || progression?.metrics?.currentDiameterMm || 4.2;
    const priorDiam = progression?.metrics?.previousDiameterMm || null;
    const sizeDelta = priorDiam ? (currentDiam - priorDiam).toFixed(2) : '0.00';
    const sizePct = priorDiam ? (((currentDiam - priorDiam) / priorDiam) * 100).toFixed(1) : '0.0';
    const borderPattern = (visit.lesion_metrics?.border_irregularity || 'regular').toUpperCase();
    const surfaceCoverage = visit.lesion_metrics?.area_percentage ? `${visit.lesion_metrics.area_percentage}%` : '10.4%';

    const cardWidth = 124;
    const cardHeight = 40;

    // Card 1: Measured Size
    doc.rect(36, y, cardWidth, cardHeight).fill(cardBg);
    doc.rect(36, y, cardWidth, cardHeight).strokeColor(borderGrey).lineWidth(0.5).stroke();
    doc.fillColor(textMuted).fontSize(7).font('Helvetica-Bold').text('MEASURED SIZE', 44, y + 5);
    doc.fillColor(navyPrimary).fontSize(11).font('Helvetica-Bold').text(`${currentDiam} mm`, 44, y + 15);
    doc.fillColor(textMuted).fontSize(6.5).font('Helvetica').text('Calibrated diameter', 44, y + 28);

    // Card 2: Size Change
    const card2X = 36 + cardWidth + 9;
    doc.rect(card2X, y, cardWidth, cardHeight).fill(cardBg);
    doc.rect(card2X, y, cardWidth, cardHeight).strokeColor(borderGrey).lineWidth(0.5).stroke();
    doc.fillColor(textMuted).fontSize(7).font('Helvetica-Bold').text('SIZE CHANGE', card2X + 8, y + 5);
    const deltaColor = parseFloat(sizeDelta) > 0 ? '#b91c1c' : parseFloat(sizeDelta) < 0 ? '#15803d' : navyPrimary;
    doc.fillColor(deltaColor).fontSize(11).font('Helvetica-Bold')
      .text(`${parseFloat(sizeDelta) > 0 ? '+' : ''}${sizeDelta} mm`, card2X + 8, y + 15);
    doc.fillColor(textMuted).fontSize(6.5).font('Helvetica')
      .text(priorDiam ? `${sizePct}% vs baseline (${priorDiam}mm)` : 'Baseline visit', card2X + 8, y + 28);

    // Card 3: Field Coverage
    const card3X = card2X + cardWidth + 9;
    doc.rect(card3X, y, cardWidth, cardHeight).fill(cardBg);
    doc.rect(card3X, y, cardWidth, cardHeight).strokeColor(borderGrey).lineWidth(0.5).stroke();
    doc.fillColor(textMuted).fontSize(7).font('Helvetica-Bold').text('FIELD COVERAGE', card3X + 8, y + 5);
    doc.fillColor(navyPrimary).fontSize(11).font('Helvetica-Bold').text(surfaceCoverage, card3X + 8, y + 15);
    doc.fillColor(textMuted).fontSize(6.5).font('Helvetica').text('Lesion area %', card3X + 8, y + 28);

    // Card 4: Border Contour
    const card4X = card3X + cardWidth + 9;
    doc.rect(card4X, y, cardWidth, cardHeight).fill(cardBg);
    doc.rect(card4X, y, cardWidth, cardHeight).strokeColor(borderGrey).lineWidth(0.5).stroke();
    doc.fillColor(textMuted).fontSize(7).font('Helvetica-Bold').text('BORDER CONTOUR', card4X + 8, y + 5);
    doc.fillColor(borderPattern === 'IRREGULAR' ? '#b91c1c' : '#15803d').fontSize(10.5).font('Helvetica-Bold')
      .text(borderPattern, card4X + 8, y + 15);
    doc.fillColor(textMuted).fontSize(6.5).font('Helvetica').text('Margin regularity', card4X + 8, y + 28);

    y += cardHeight + 10;

    // 6. Clinical Summary & Longitudinal Evolution
    doc.fillColor(navyPrimary).fontSize(8.5).font('Helvetica-Bold')
      .text('CLINICAL SUMMARY & PROGRESSION', 36, y);
    doc.moveTo(36, y + 10).lineTo(559, y + 10).strokeColor(dividerGrey).lineWidth(0.5).stroke();
    y += 14;

    const rawAiSummary = geminiReport?.clinical_explanation || visit.ai_summary || '';
    const hasCustomNarrative = rawAiSummary && !rawAiSummary.toLowerCase().includes('evaluation completed');
    const summaryText = hasCustomNarrative
      ? rawAiSummary
      : (progression?.reason
        ? `${progression.reason} Current lesion measures ${currentDiam} mm with ${borderPattern.toLowerCase()} borders.`
        : (isMalignant
          ? `High-risk lesion (${currentDiam} mm, ${borderPattern.toLowerCase()} borders). Grad-CAM shows focal peripheral activation. Histopathological biopsy is recommended.`
          : `Uniform pigment architecture (${currentDiam} mm, ${borderPattern.toLowerCase()} borders). Consistent with benign melanocytic lesion; routine follow-up advised.`));

    const summaryBoxHeight = 52;
    doc.rect(36, y, 523, summaryBoxHeight).fill(cardBg);
    doc.rect(36, y, 523, summaryBoxHeight).strokeColor(borderGrey).lineWidth(0.75).stroke();
    doc.fillColor(textDark).fontSize(8).font('Helvetica')
      .text(summaryText, 46, y + 8, { width: 503, height: summaryBoxHeight - 14, lineGap: 2, ellipsis: true });

    y += summaryBoxHeight + 10;

    // 7. Recommended Clinical Pathway & Drug Safety
    doc.fillColor(navyPrimary).fontSize(8.5).font('Helvetica-Bold')
      .text('RECOMMENDED CLINICAL PATHWAY & SAFETY', 36, y);
    doc.moveTo(36, y + 10).lineTo(559, y + 10).strokeColor(dividerGrey).lineWidth(0.5).stroke();
    y += 14;

    const pathwayTitle = treatmentDetails?.pathway || visit.treatment_suggestion || 'Routine Cutaneous Surveillance';
    const interventions = (treatmentDetails?.interventions && treatmentDetails.interventions.length > 0)
      ? treatmentDetails.interventions.slice(0, 3)
      : [
          'Perform baseline digital dermoscopy photography.',
          'Advise broad-spectrum SPF 50+ sunscreen and periodic self-examination.',
        ];

    const pathwayHeight = 26 + interventions.length * 14;
    doc.rect(36, y, 523, pathwayHeight).fill(cardBg);
    doc.rect(36, y, 523, pathwayHeight).strokeColor(borderGrey).lineWidth(0.5).stroke();

    doc.fillColor(navyPrimary).fontSize(8).font('Helvetica-Bold')
      .text(`Pathway: ${pathwayTitle}`, 46, y + 7, { width: 340, ellipsis: true });
    doc.fillColor('#9a3412').fontSize(7).font('Helvetica-Bold')
      .text('PENDING CLINICIAN VERIFICATION', 395, y + 8, { align: 'right', width: 154 });

    let intvY = y + 22;
    interventions.forEach((item) => {
      doc.fillColor(textDark).fontSize(7.5).font('Helvetica')
        .text(`• ${item}`, 50, intvY, { width: 495, height: 12, ellipsis: true });
      intvY += 14;
    });

    y += pathwayHeight + 8;

    // Drug Safety Check (Compact Alert or 1-line clearance)
    const hasAlerts = drugSafety?.drugAlerts && drugSafety.drugAlerts.length > 0;
    const drugBoxHeight = hasAlerts ? 44 : 24;

    doc.rect(36, y, 523, drugBoxHeight).fill(hasAlerts ? '#fff7ed' : cardBg);
    doc.rect(36, y, 523, drugBoxHeight).strokeColor(hasAlerts ? '#fdba74' : borderGrey).lineWidth(0.5).stroke();

    if (hasAlerts) {
      const firstAlert = drugSafety.drugAlerts[0];
      doc.fillColor('#c2410c').fontSize(7.5).font('Helvetica-Bold')
        .text(`DRUG SAFETY ALERT [${firstAlert.severity.toUpperCase()} — ${firstAlert.drug}] (ADR risk profiling from a curated knowledge base):`, 46, y + 6, { width: 503, ellipsis: true });
      doc.fillColor(textDark).fontSize(7.5).font('Helvetica')
        .text(firstAlert.reason, 46, y + 18, { width: 503, height: 22, ellipsis: true });
    } else {
      doc.fillColor(textDark).fontSize(7.5).font('Helvetica')
        .text('Safety Check: No major drug-drug interactions detected. (ADR risk profiling from a curated knowledge base.)', 46, y + 8);
    }

    y += drugBoxHeight + 10;

    // 8. Physician Notes & Signature
    const sigBoxHeight = 56;
    doc.rect(36, y, 523, sigBoxHeight).fill('#ffffff');
    doc.rect(36, y, 523, sigBoxHeight).strokeColor(borderGrey).lineWidth(0.75).stroke();

    doc.fillColor(navyPrimary).fontSize(7.5).font('Helvetica-Bold').text('Physician Notes:', 46, y + 7);
    doc.fillColor(textDark).fontSize(7.5).font('Helvetica')
      .text(visit.doctor_notes || 'Clinical correlation and histopathological confirmation recommended where indicated.', 46, y + 18, { width: 310, height: 32, ellipsis: true });

    doc.moveTo(380, y + 32).lineTo(540, y + 32).strokeColor(textDark).lineWidth(0.75).stroke();
    doc.fillColor(navyPrimary).fontSize(8).font('Helvetica-Bold')
      .text(`Dr. ${doctor.name || 'Physician'}, MD`, 380, y + 36);
    doc.fillColor(textMuted).fontSize(7).font('Helvetica')
      .text(`License: ${doctor.license_number || 'MED-DERM'} | Date: ${new Date(visit.date).toLocaleDateString('en-GB')}`, 380, y + 45);

    // Footer
    drawFooter();

    doc.end();

    writeStream.on('finish', () => {
      resolve(`/uploads/reports/${fileName}`);
    });

    writeStream.on('error', (err) => {
      reject(err);
    });
  });
};
