import React from 'react';
import { ShieldAlert } from 'lucide-react';

export const RiskBadge = ({ level }) => {
  const styles = {
    Urgent: 'bg-red-50 text-red-700 border-red-200',
    High: 'bg-orange-50 text-orange-700 border-orange-200',
    Medium: 'bg-amber-50 text-amber-700 border-amber-200',
    Low: 'bg-slate-50 text-slate-700 border-slate-200',
    Inconclusive: 'bg-purple-50 text-purple-700 border-purple-200',
  };

  const currentStyle = styles[level] || 'bg-slate-50 text-slate-600 border-slate-200';

  return (
    <span
      title="Triage heuristics, not clinically validated."
      className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold tracking-wide border uppercase ${currentStyle}`}
    >
      {level ? `${level} Priority` : 'Unassigned'}
    </span>
  );
};

export const CancerStatusBadge = ({ label, confidence }) => {
  if (!label) {
    return (
      <div className="inline-flex items-center space-x-2 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-slate-600">
        <span className="text-[11px] font-semibold tracking-wide uppercase">Status: Awaiting Analysis</span>
      </div>
    );
  }

  const isMalignant = label.toLowerCase() === 'malignant';
  const isInconclusive = label.toLowerCase() === 'inconclusive';

  if (isMalignant) {
    return (
      <div className="inline-flex items-center space-x-2.5 px-3 py-1.5 rounded-lg border border-red-200 bg-red-50/60 text-red-900 shadow-none">
        <span className="inline-block w-1.5 h-1.5 rounded-full bg-red-600"></span>
        <div className="flex items-baseline space-x-2">
          <span className="text-xs font-bold tracking-tight text-red-950">
            Malignant (Cancerous)
          </span>
          {confidence && (
            <span className="text-[11px] font-medium text-red-700/80">
              Confidence: {(confidence * 100).toFixed(1)}%
            </span>
          )}
        </div>
      </div>
    );
  }

  if (isInconclusive) {
    return (
      <div className="inline-flex items-center space-x-2.5 px-3 py-1.5 rounded-lg border border-amber-200 bg-amber-50/60 text-amber-900 shadow-none">
        <span className="inline-block w-1.5 h-1.5 rounded-full bg-amber-600"></span>
        <div className="flex items-baseline space-x-2">
          <span className="text-xs font-bold tracking-tight text-amber-950">
            Inconclusive — Biopsy Recommended
          </span>
          {confidence && (
            <span className="text-[11px] font-medium text-amber-700/80">
              Confidence: {(confidence * 100).toFixed(1)}%
            </span>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="inline-flex items-center space-x-2.5 px-3 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50/60 text-emerald-900 shadow-none">
      <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-600"></span>
      <div className="flex items-baseline space-x-2">
        <span className="text-xs font-bold tracking-tight text-emerald-950">
          Benign (Non-Cancerous)
        </span>
        {confidence && (
          <span className="text-[11px] font-medium text-emerald-700/80">
            Confidence: {(confidence * 100).toFixed(1)}%
          </span>
        )}
      </div>
    </div>
  );
};

export const TrendBadge = ({ trend }) => {
  const styles = {
    IMPROVING: {
      container: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      dot: 'bg-emerald-600',
      label: 'Trend: Regressing / Improving',
    },
    STABLE: {
      container: 'bg-slate-50 text-slate-700 border-slate-200',
      dot: 'bg-slate-500',
      label: 'Trend: Stationary',
    },
    DETERIORATING: {
      container: 'bg-red-50 text-red-800 border-red-200',
      dot: 'bg-red-600',
      label: 'Trend: Progressive Enlargement',
    },
  };

  const current = styles[trend] || styles.STABLE;

  return (
    <span className={`inline-flex items-center space-x-1.5 px-2 py-0.5 rounded text-[11px] font-semibold border ${current.container}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${current.dot}`}></span>
      <span>{current.label}</span>
    </span>
  );
};

const SEEDED_PATIENT_NAMES = new Set([
  'Eleanor Vance',
  'Marcus Sterling',
  'Sophia Chen',
  'Arthur Pendelton',
  'Rachel Rivera',
]);

export const isSimulatedPatient = (patient) =>
  Boolean(patient?.is_simulated || SEEDED_PATIENT_NAMES.has(patient?.name));

export const SimulatedDataBadge = () => (
  <span
    title="Seeded demonstration patient record"
    className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-amber-50 text-amber-800 border border-amber-300"
  >
    SIMULATED DATA
  </span>
);

export const ClinicalDisclaimer = () => (
  <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs text-slate-600 flex items-start space-x-2">
    <ShieldAlert className="w-4 h-4 text-slate-400 mt-0.5 flex-shrink-0" />
    <p>
      <strong className="text-slate-800">Clinical Decision Support Disclaimer:</strong> Clinical decision support only. Not a replacement for clinical judgment. Must be correlated histopathologically.
    </p>
  </div>
);
