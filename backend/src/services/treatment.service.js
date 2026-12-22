import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const drugsPath = path.join(__dirname, '../data/drugs.json');
const interactionsPath = path.join(__dirname, '../data/drug_interactions.json');

let drugCatalog = [];
let interactionRules = [];

try {
  drugCatalog = JSON.parse(fs.readFileSync(drugsPath, 'utf-8'));
  interactionRules = JSON.parse(fs.readFileSync(interactionsPath, 'utf-8'));
} catch (e) {
  console.error('Failed reading drug databases:', e.message);
}

/**
 * Standard Clinical Pathway Recommender (Decision Support Only)
 */
export const getTreatmentSuggestions = (riskLevel, predictionLabel, bodyLocation = 'Skin') => {
  const disclaimer = 'DECISION SUPPORT ONLY — All pathways require clinical correlation and physician verification.';

  let pathway = '';
  let urgency = 'Standard';
  let interventions = [];
  let followUpInterval = '';

  switch (riskLevel) {
    case 'Urgent':
      pathway = 'Immediate Diagnostic Biopsy & Cutaneous Oncology Referral';
      urgency = 'Immediate (Within 7-14 days)';
      followUpInterval = 'Post-procedure pathology review in 1-2 weeks';
      interventions = [
        'Perform diagnostic punch or full-thickness excisional biopsy with 1-2 mm clinical margin.',
        'Request expedited histopathology with Breslow depth and margin clearance evaluation.',
        'Palpate regional lymph node basins (cervical, axillary, or inguinal depending on lesion anatomical site).',
        'Avoid destructive therapies (cryotherapy, electrodesiccation) prior to definitive histopathologic staging.',
      ];
      break;

    case 'High':
      pathway = 'Surgical Biopsy / Mohs Evaluation Protocol';
      urgency = 'Priority (Within 2-4 weeks)';
      followUpInterval = '4 weeks post-biopsy or definitive excision';
      interventions = [
        'Surgical evaluation for excisional biopsy or specialized Mohs micrographic surgery if cosmetically sensitive area (face, digits).',
        'High-magnification epiluminescence dermoscopy documentation of pigment patterns.',
        'Patient counseling regarding sun-avoidance, photoprotective clothing, and baseline photographic monitoring.',
      ];
      break;

    case 'Medium':
      pathway = 'Short-Term Dermoscopic Surveillance / Consider Shave vs Topical Regimen';
      urgency = 'Moderate (Within 6-8 weeks)';
      followUpInterval = '6 to 8 weeks short-interval digital dermoscopic monitoring';
      interventions = [
        'Execute baseline sequential digital dermoscopy imaging (SDDI) to detect subtle dynamic structural changes.',
        'If clinically favoring actinic keratosis or superficial lesions, consider topical Fluorouracil (5-FU) or Cryotherapy after clinical verification.',
        'Instruct patient on ABCDE self-surveillance and immediate reporting if spontaneous bleeding or accelerated enlargement occurs.',
      ];
      break;

    case 'Low':
    default:
      pathway = 'Routine Cutaneous Surveillance & Photoprotection Protocol';
      urgency = 'Routine';
      followUpInterval = '12 months annual full-body cutaneous examination';
      interventions = [
        'Reassure patient regarding benign morphological characteristics.',
        'Advise daily broad-spectrum SPF 50+ mineral sunscreen application.',
        'Store digital dermoscopy photo in patient electronic longitudinal record for annual comparative review.',
      ];
      break;
  }

  return {
    pathway,
    urgency,
    interventions,
    followUpInterval,
    disclaimer,
  };
};

/**
 * Drug Interaction & Safety Engine
 * Cross-checks patient current medications, suggested treatments, and allergies.
 * Note: ADR output is rule-based ADR risk profiling from a curated knowledge base (not ML prediction).
 */
export const checkDrugSafety = (patientMedications = [], proposedDrugs = [], patientAllergies = [], patientAge = 50) => {
  const alerts = [];
  const allergyConflicts = [];
  const adrProfiles = [];

  const allActiveDrugs = [...patientMedications, ...proposedDrugs];

  // 1. Check Allergy List vs Proposed & Current Meds
  for (const allergy of patientAllergies) {
    const cleanAllergy = allergy.toLowerCase().trim();
    for (const drug of allActiveDrugs) {
      const cleanDrug = drug.toLowerCase().trim();
      if (cleanDrug.includes(cleanAllergy) || cleanAllergy.includes(cleanDrug)) {
        allergyConflicts.push({
          allergy,
          drug,
          severity: 'major',
          reason: `Patient has documented allergy to "${allergy}". Prescription of "${drug}" is strictly contraindicated.`,
        });
      }
    }
  }

  // 2. Check Pairwise Interactions Against Rules
  for (let i = 0; i < allActiveDrugs.length; i++) {
    for (let j = i + 1; j < allActiveDrugs.length; j++) {
      const drug1 = allActiveDrugs[i].toLowerCase();
      const drug2 = allActiveDrugs[j].toLowerCase();

      for (const rule of interactionRules) {
        const ruleA = rule.drug_a.toLowerCase();
        const ruleB = rule.drug_b.toLowerCase();

        const match =
          (drug1.includes(ruleA) && drug2.includes(ruleB)) ||
          (drug1.includes(ruleB) && drug2.includes(ruleA));

        if (match) {
          alerts.push({
            drug: `${rule.drug_a} + ${rule.drug_b}`,
            severity: rule.severity,
            reason: `${rule.mechanism} Recommendation: ${rule.clinical_management}`,
          });
        }
      }
    }
  }

  // 3. ADR risk profiling from a curated knowledge base (Ranked by Age & Drug Risk)
  for (const drugName of allActiveDrugs) {
    const matchedCatalog = drugCatalog.find((c) =>
      drugName.toLowerCase().includes(c.name.toLowerCase()) ||
      c.name.toLowerCase().includes(drugName.toLowerCase())
    );

    if (matchedCatalog) {
      let riskScore = 1;
      if (patientAge >= 65) riskScore += 1; // Elderly elevated clearance risk
      if (matchedCatalog.category.includes('antineoplastic')) riskScore += 2;

      adrProfiles.push({
        drug: matchedCatalog.name,
        category: matchedCatalog.category,
        riskScore,
        likelyAdrs: matchedCatalog.common_adrs,
        elderlyCaution: patientAge >= 65 ? 'Elevated systemic absorption/clearance vulnerability due to patient age.' : null,
      });
    }
  }

  adrProfiles.sort((a, b) => b.riskScore - a.riskScore);

  return {
    drugAlerts: alerts,
    allergyConflicts,
    adrProfiles,
    adrPredictions: adrProfiles,
    adrMethodLabel: 'ADR risk profiling from a curated knowledge base.',
    hasSafetyWarning: alerts.length > 0 || allergyConflicts.length > 0,
    disclaimer: 'Clinical decision support only. Not a replacement for clinical judgment. Must be correlated histopathologically.',
  };
};
