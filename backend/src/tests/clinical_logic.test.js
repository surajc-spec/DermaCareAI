import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculateProgressionTrend } from '../services/progression.service.js';
import { checkDrugSafety, getTreatmentSuggestions } from '../services/treatment.service.js';
import { generateClinicalReportNarrative } from '../services/gemini.service.js';

test('Clinical Progression: Flags Deteriorating on rising malignancy probability', () => {
  const visits = [
    {
      date: new Date('2026-01-01'),
      risk_level: 'Low',
      prediction: { label: 'Benign', confidence: 0.90, raw_malignant_prob: 0.10 }
    },
    {
      date: new Date('2026-04-01'),
      risk_level: 'Urgent',
      prediction: { label: 'Malignant', confidence: 0.85, raw_malignant_prob: 0.85 }
    }
  ];

  const result = calculateProgressionTrend(visits);
  assert.equal(result.trend, 'DETERIORATING');
  assert.ok(result.metrics.deltaProbability > 0.5);
});

test('Clinical Progression: Flags Improving when probability drops significantly', () => {
  const visits = [
    {
      date: new Date('2026-01-01'),
      risk_level: 'Urgent',
      prediction: { label: 'Malignant', confidence: 0.92, raw_malignant_prob: 0.92 }
    },
    {
      date: new Date('2026-05-01'),
      risk_level: 'Low',
      prediction: { label: 'Benign', confidence: 0.95, raw_malignant_prob: 0.05 }
    }
  ];

  const result = calculateProgressionTrend(visits);
  assert.equal(result.trend, 'IMPROVING');
});

test('Clinical Progression: Flags Stable when variations remain within threshold', () => {
  const visits = [
    {
      date: new Date('2026-01-01'),
      risk_level: 'Low',
      prediction: { label: 'Benign', confidence: 0.92, raw_malignant_prob: 0.08 }
    },
    {
      date: new Date('2026-06-01'),
      risk_level: 'Low',
      prediction: { label: 'Benign', confidence: 0.90, raw_malignant_prob: 0.10 }
    }
  ];

  const result = calculateProgressionTrend(visits);
  assert.equal(result.trend, 'STABLE');
});

test('Drug Safety: Detects major drug-drug interaction between 5-FU and Warfarin', () => {
  const safety = checkDrugSafety(['Warfarin'], ['Fluorouracil (5-FU)'], [], 68);
  assert.equal(safety.hasSafetyWarning, true);
  assert.ok(safety.drugAlerts.some(a => a.severity === 'major'));
});

test('Drug Safety: Detects severe allergy contraindication', () => {
  const safety = checkDrugSafety(['Lisinopril'], ['Aspirin'], ['Aspirin'], 55);
  assert.equal(safety.allergyConflicts.length, 1);
  assert.equal(safety.allergyConflicts[0].allergy, 'Aspirin');
});

test('Treatment Pathway: Assigns biopsy for urgent risk tier', () => {
  const pathway = getTreatmentSuggestions('Urgent', 'Malignant');
  assert.ok(pathway.pathway.includes('Biopsy'));
  assert.ok(pathway.interventions.length > 0);
});

test('Drug Safety: Labels ADR output as curated knowledge-base profiling', () => {
  const safety = checkDrugSafety(['Warfarin'], [], [], 70);
  assert.equal(safety.adrMethodLabel, 'ADR risk profiling from a curated knowledge base.');
  assert.ok(Array.isArray(safety.adrProfiles));
});

test('Gemini Service: Offline fallback returns structured narrative and clinical disclaimer', async () => {
  const narrative = await generateClinicalReportNarrative({
    doctorName: 'Dr. Test',
    patientName: 'Test Patient',
    patientAge: 45,
    patientSex: 'male',
    bodyLocation: 'Left arm',
    predictionLabel: 'Benign',
    confidence: 0.92,
    riskLevel: 'Low',
    trend: 'STABLE',
    trendReason: 'Baseline recorded',
    treatmentSuggestion: 'Routine surveillance',
  });
  assert.ok(narrative.size_evolution_explanation);
  assert.ok(narrative.recommended_next_steps);
  assert.ok(narrative.clinical_explanation);
  assert.ok(narrative.draft_report_narrative.includes('Must be correlated histopathologically.'));
});
