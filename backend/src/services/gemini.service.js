import axios from 'axios';
import dotenv from 'dotenv';
dotenv.config();

const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash';
const GEMINI_API_URL = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;

/**
 * Gemini Clinical Report Generation Service with Explainable AI (XAI)
 * Explains whether lesion size increased or reduced, why, and what specific steps the clinician should take next.
 */
export const generateClinicalReportNarrative = async ({
  doctorName,
  patientName,
  patientAge,
  patientSex,
  allergies = [],
  bodyLocation,
  predictionLabel,
  confidence,
  riskLevel,
  currentSizeMm = 4.2,
  previousSizeMm = null,
  sizeDeltaMm = 0,
  sizeChangePercent = 0,
  borderPattern = 'regular',
  gradcamDescription,
  trend,
  trendReason,
  treatmentSuggestion,
  drugAlerts = [],
  doctorNotes = '',
}) => {
  const apiKey = process.env.GEMINI_API_KEY;

  const isEnlarged = sizeDeltaMm > 0;
  const isReduced = sizeDeltaMm < 0;
  const isStableSize = sizeDeltaMm === 0;

  const sizeContext = previousSizeMm
    ? `Lesion calibrated diameter shifted from ${previousSizeMm} mm to ${currentSizeMm} mm (${isEnlarged ? '+' : ''}${sizeDeltaMm} mm, ${isEnlarged ? '+' : ''}${sizeChangePercent}% ${isEnlarged ? 'enlargement' : 'reduction'}). Border pattern: ${borderPattern}.`
    : `Baseline lesion calibrated diameter established at ${currentSizeMm} mm with ${borderPattern} border contours.`;

  const structuredPrompt = `
You are an expert dermatological Explainable AI (XAI) clinical documentation assistant generating decision-support documentation for a clinician.
CRITICAL MEDICAL DIRECTIVES:
1. You are communicating with a licensed physician (${doctorName}).
2. Do NOT invent new findings. Adhere strictly to the input measurements and prediction.
3. CLEARLY EXPLAIN THE SIZE DYNAMICS: Explicitly explain whether the lesion increased, decreased, or remained stable in size, and explain what clinical significance this holds alongside the AI prediction.
4. DETAIL ACTIONABLE NEXT STEPS: Provide structured, prioritized next steps for the attending clinician.
5. All outputs must clearly serve as Clinical Decision Support only.

INPUT METRICS:
- Doctor: ${doctorName}
- Patient: ${patientName}, ${patientAge}yo ${patientSex}
- Documented Allergies: ${allergies.length > 0 ? allergies.join(', ') : 'None documented'}
- Anatomical Site: ${bodyLocation}
- Diagnostic Finding: ${predictionLabel} (Confidence: ${(confidence * 100).toFixed(1)}%)
- Risk Stratification Tier: ${riskLevel}
- Dermoscopic Size Evolution: ${sizeContext}
- Grad-CAM Interpretability: ${gradcamDescription || 'Activation localized to lesion boundaries and pigment network.'}
- Longitudinal Progression Trend: ${trend} (${trendReason})
- Proposed Clinical Pathway: ${treatmentSuggestion}
- Pharmacovigilance Alerts: ${drugAlerts.length > 0 ? drugAlerts.map(d => `${d.drug}: ${d.reason}`).join('; ') : 'None detected'}
- Doctor Notes: ${doctorNotes || 'None'}

TASK:
Produce a JSON response with exactly four keys:
{
  "size_evolution_explanation": "A direct clinical explanation of whether the lesion size increased, decreased, or remained quiescent (citing the exact mm and % delta), and how this correlates with the neural network classification.",
  "recommended_next_steps": "A prioritized, step-by-step numbered list of exact clinical actions the doctor should execute next (e.g., diagnostic biopsy margins, dermatoscopy interval, excision staging, or sun protection).",
  "clinical_explanation": "A concise technical overview of the lesion's morphological architecture and Grad-CAM visual attention focus for the electronic health record.",
  "draft_report_narrative": "A complete formal clinical note ready for physician sign-off."
}
Return ONLY valid JSON.
`;

  // Fallback clinical generator if API key is not configured or network unavailable
  const generateFallback = () => {
    let sizeExplanationText = '';
    let nextStepsText = '';

    if (isEnlarged) {
      sizeExplanationText = `Dermoscopic morphometry reveals an active size increase of +${sizeDeltaMm} mm (+${sizeChangePercent}% enlargement) compared to the prior consultation baseline (${previousSizeMm} mm to ${currentSizeMm} mm). Rapid horizontal or vertical lesion expansion alongside ${predictionLabel.toLowerCase()} neural network features (${(confidence * 100).toFixed(1)}% confidence, ${riskLevel} risk) indicates cellular proliferation and escalating architectural atypia.`;
      nextStepsText = `1. Immediate Biopsy Consideration: Execute a full-thickness diagnostic punch or narrow excisional biopsy with 1-2 mm clinical margins to establish histopathological Breslow depth.\n2. Lymph Node Palpation: Inspect regional draining lymph node basins for palpable lymphadenopathy.\n3. Surgical Oncology / Mohs Referral: If lesion is on aesthetically sensitive or functional zones (digits, facial), schedule immediate Mohs surgery evaluation.\n4. Avoid Destructive Modalities: Do not perform cryotherapy or curettage prior to definitive histological staging.`;
    } else if (isReduced) {
      sizeExplanationText = `Dermoscopic morphometry indicates favorable clinical contraction of ${sizeDeltaMm} mm (${sizeChangePercent}% size reduction) from ${previousSizeMm} mm to ${currentSizeMm} mm. Border contour remains ${borderPattern}. Combined with the ${predictionLabel.toLowerCase()} classification, the contracted surface area suggests lesion quiescence or post-treatment regression.`;
      nextStepsText = `1. Sequential Digital Dermoscopy: Capture follow-up standardized digital epiluminescence photographs in 3 to 6 months to ensure sustained regression.\n2. Dermoscopic Pigment Audit: Inspect for any atypical regression structures (peppering, blue-white veil) that could indicate spontaneous melanoma regression.\n3. Patient Counseling: Advise regular skin self-checks (ABCDE criteria) and daily SPF 50+ mineral photoprotection.`;
    } else {
      sizeExplanationText = `Dermoscopic morphometry demonstrates stationary dimensions at ${currentSizeMm} mm (0.0 mm shift). Lesion contours remain ${borderPattern}. Statistical classification designates this finding as ${predictionLabel.toLowerCase()} with ${(confidence * 100).toFixed(1)}% model confidence in the ${riskLevel} tier.`;
      nextStepsText = `1. Longitudinal Monitoring: Schedule follow-up cutaneous examination at regular surveillance interval.\n2. Digital Photography Storage: Archive high-resolution dermoscopic image to electronic health records for future comparative morphometry.\n3. Sun Protection: Emphasize broad-spectrum UV protection and advise prompt reporting of any spontaneous pruritus or focal bleeding.`;
    }

    return {
      size_evolution_explanation: sizeExplanationText,
      recommended_next_steps: nextStepsText,
      clinical_explanation: `Computer-assisted dermoscopic evaluation of the lesion located at ${bodyLocation} indicates a ${predictionLabel.toLowerCase()} profile (${(confidence * 100).toFixed(1)}% confidence, ${riskLevel} risk). Calibrated morphometry measures ${currentSizeMm} mm with ${borderPattern} border architecture. Neural activation saliency corresponds with focal peripheral pigment distribution.`,
      draft_report_narrative: `EXPLAINABLE AI CLINICAL SUMMARY:\n\n1. Diagnostic Finding: ${predictionLabel} (${(confidence * 100).toFixed(1)}% | ${riskLevel} Risk).\n2. Morphometric Trajectory: ${previousSizeMm ? `Size changed from ${previousSizeMm}mm to ${currentSizeMm}mm (${sizeDeltaMm > 0 ? '+' : ''}${sizeDeltaMm}mm / ${sizeChangePercent}%)` : `Baseline diameter established at ${currentSizeMm}mm`}.\n3. Recommended Actions:\n${nextStepsText}\n\nATTENDING PHYSICIAN NOTE:\nClinical decision support only. Not a replacement for clinical judgment. Must be correlated histopathologically.`,
    };
  };

  if (!apiKey || apiKey.includes('your_') || apiKey.trim() === '') {
    return generateFallback();
  }

  try {
    const response = await axios.post(
      `${GEMINI_API_URL}?key=${apiKey}`,
      {
        contents: [{ role: 'user', parts: [{ text: structuredPrompt }] }],
        generationConfig: {
          temperature: 0.2,
          responseMimeType: 'application/json',
        },
      },
      { timeout: 12000 }
    );

    const textContent = response.data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (textContent) {
      return JSON.parse(textContent);
    }
    return generateFallback();
  } catch (error) {
    console.warn('Gemini API call failed, using clinical fallback engine:', error.message);
    return generateFallback();
  }
};
