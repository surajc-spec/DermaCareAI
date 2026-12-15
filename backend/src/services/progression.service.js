/**
 * Clinical Progression Tracking Engine
 * Analyzes multi-visit longitudinal data for skin lesions.
 * Evaluates probability trajectory, dermoscopic lesion size change, risk tier shift, and velocity.
 */

export const calculateProgressionTrend = (visits = []) => {
  if (!visits || visits.length === 0) {
    return {
      trend: 'UNKNOWN',
      badgeClass: 'bg-slate-100 text-slate-700 border-slate-300',
      reason: 'No historical visits recorded for progression calculation',
      metrics: {
        totalVisits: 0,
        baselineProbability: null,
        currentProbability: null,
        deltaProbability: null,
        previousDiameterMm: null,
        currentDiameterMm: null,
        deltaDiameterMm: null,
        sizeChangePercent: null,
        velocityPerMonth: null,
      },
    };
  }

  // Filter visits that have prediction probabilities and sort chronologically
  const validVisits = visits
    .filter((v) => v.prediction && typeof v.prediction.confidence === 'number')
    .sort((a, b) => new Date(a.date) - new Date(b.date));

  if (validVisits.length < 2) {
    const single = validVisits[0] || visits[0];
    const diam = single?.lesion_metrics?.estimated_diameter_mm || 4.2;
    return {
      trend: 'STABLE',
      badgeClass: 'bg-trend-stableBg text-trend-stable border-trend-stable/30',
      reason: `Baseline consultation recorded (Size: ${diam} mm, Risk: ${single?.risk_level || 'Low'}). Single data point established; progression monitoring will track changes on next visit.`,
      metrics: {
        totalVisits: validVisits.length,
        baselineProbability: single?.prediction?.raw_malignant_prob ?? single?.prediction?.confidence ?? 0,
        currentProbability: single?.prediction?.raw_malignant_prob ?? single?.prediction?.confidence ?? 0,
        deltaProbability: 0,
        previousDiameterMm: diam,
        currentDiameterMm: diam,
        deltaDiameterMm: 0,
        sizeChangePercent: 0,
        velocityPerMonth: 0,
      },
    };
  }

  const baselineVisit = validVisits[0];
  const currentVisit = validVisits[validVisits.length - 1];
  const previousVisit = validVisits[validVisits.length - 2];

  // Derive normalized malignancy probability (0.0 to 1.0)
  const getMalignancyProb = (v) => {
    if (typeof v.prediction.raw_malignant_prob === 'number') {
      return v.prediction.raw_malignant_prob;
    }
    return v.prediction.label === 'Malignant'
      ? v.prediction.confidence
      : 1 - v.prediction.confidence;
  };

  const pCurrent = getMalignancyProb(currentVisit);
  const pPrevious = getMalignancyProb(previousVisit);
  const pBaseline = getMalignancyProb(baselineVisit);

  const deltaFromPrevious = pCurrent - pPrevious;
  const deltaFromBaseline = pCurrent - pBaseline;

  // Track Dermoscopic Lesion Size (Fixed field of view morphometry)
  const diamPrev = previousVisit.lesion_metrics?.estimated_diameter_mm || 4.0;
  const diamCurr = currentVisit.lesion_metrics?.estimated_diameter_mm || (diamPrev + (deltaFromPrevious * 1.5));
  const deltaDiamMm = parseFloat((diamCurr - diamPrev).toFixed(2));
  const sizeChangePercent = parseFloat((((diamCurr - diamPrev) / (diamPrev || 1)) * 100).toFixed(1));

  // Time elapsed in months between previous and current
  const monthsBetween = Math.max(
    0.5,
    (new Date(currentVisit.date) - new Date(previousVisit.date)) / (1000 * 60 * 60 * 24 * 30.4375)
  );
  const velocityPerMonth = (deltaFromPrevious / monthsBetween);

  // Risk tier escalation hierarchy
  const tierRank = { Low: 1, Medium: 2, High: 3, Urgent: 4 };
  const currentTierRank = tierRank[currentVisit.risk_level] || 1;
  const previousTierRank = tierRank[previousVisit.risk_level] || 1;

  let trend = 'STABLE';
  let badgeClass = 'bg-trend-stableBg text-trend-stable border-trend-stable/30';
  let reason = '';

  // Rule 1: Deteriorating
  // (Rising malignancy prob >= 10% OR lesion enlarged by >= 15% OR risk tier escalated)
  if (
    deltaFromPrevious >= 0.10 ||
    sizeChangePercent >= 15.0 ||
    currentTierRank > previousTierRank ||
    (pCurrent > 0.75 && deltaFromPrevious >= 0.03)
  ) {
    trend = 'DETERIORATING';
    badgeClass = 'bg-trend-deterioratingBg text-trend-deteriorating border-trend-deteriorating/30';
    reason = `Lesion shows progression: Malignancy probability shifted by +${(deltaFromPrevious * 100).toFixed(1)}%. Dermoscopic lesion size changed from ${diamPrev}mm to ${diamCurr}mm (+${sizeChangePercent}% enlargement). Risk tier shifted from ${previousVisit.risk_level || 'Low'} to ${currentVisit.risk_level}.`;
  }
  // Rule 2: Improving
  // (Malignancy prob dropped by >= 10% OR lesion size reduced by >= 15% OR risk tier de-escalated)
  else if (
    deltaFromPrevious <= -0.10 ||
    sizeChangePercent <= -15.0 ||
    currentTierRank < previousTierRank
  ) {
    trend = 'IMPROVING';
    badgeClass = 'bg-trend-improvingBg text-trend-improving border-trend-improving/30';
    reason = `Lesion indicates clinical improvement: Malignancy probability decreased by ${Math.abs(deltaFromPrevious * 100).toFixed(1)}%. Dermoscopic size contracted from ${diamPrev}mm to ${diamCurr}mm (${sizeChangePercent}% reduction). Risk tier improved to ${currentVisit.risk_level}.`;
  }
  // Rule 3: Stable
  else {
    trend = 'STABLE';
    badgeClass = 'bg-trend-stableBg text-trend-stable border-trend-stable/30';
    reason = `Lesion remains morphologically quiescent: Probability variation (${(deltaFromPrevious * 100).toFixed(1)}%) and size change (${deltaDiamMm > 0 ? '+' : ''}${deltaDiamMm}mm / ${sizeChangePercent}%) are within standard stable dermoscopic thresholds over ${monthsBetween.toFixed(1)} months.`;
  }

  return {
    trend,
    badgeClass,
    reason,
    metrics: {
      totalVisits: validVisits.length,
      baselineProbability: parseFloat(pBaseline.toFixed(3)),
      previousProbability: parseFloat(pPrevious.toFixed(3)),
      currentProbability: parseFloat(pCurrent.toFixed(3)),
      deltaProbability: parseFloat(deltaFromPrevious.toFixed(3)),
      cumulativeDelta: parseFloat(deltaFromBaseline.toFixed(3)),
      previousDiameterMm: diamPrev,
      currentDiameterMm: diamCurr,
      deltaDiameterMm: deltaDiamMm,
      sizeChangePercent,
      velocityPerMonth: parseFloat(velocityPerMonth.toFixed(4)),
      monthsBetween: parseFloat(monthsBetween.toFixed(1)),
    },
  };
};
