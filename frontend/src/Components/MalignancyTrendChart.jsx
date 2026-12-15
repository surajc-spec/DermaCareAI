import React from 'react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
} from 'recharts';

export const MalignancyTrendChart = ({ visits = [] }) => {
  if (!visits || visits.length === 0) {
    return (
      <div className="h-64 flex items-center justify-center bg-slate-50 border border-slate-200 rounded-lg text-slate-400 text-sm">
        No chronological visit data available for trend trajectory.
      </div>
    );
  }

  const data = visits.map((v, idx) => {
    const rawProb =
      typeof v.prediction?.raw_malignant_prob === 'number'
        ? v.prediction.raw_malignant_prob
        : v.prediction?.label === 'Malignant'
        ? v.prediction.confidence
        : v.prediction
        ? 1 - v.prediction.confidence
        : null;

    return {
      visitNumber: `Visit ${idx + 1}`,
      date: new Date(v.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: '2-digit' }),
      probability: rawProb !== null ? parseFloat((rawProb * 100).toFixed(1)) : null,
      riskLevel: v.risk_level || 'Low',
      label: v.prediction?.label || 'Pending',
    };
  }).filter((d) => d.probability !== null);

  const CustomTooltip = ({ active, payload }) => {
    if (active && payload && payload.length) {
      const p = payload[0].payload;
      return (
        <div className="bg-slate-900 text-white p-3 rounded-lg shadow-lg text-xs space-y-1">
          <p className="font-bold text-slate-200">{p.visitNumber} ({p.date})</p>
          <p>Malignancy Probability: <span className="font-semibold text-brand-300">{p.probability}%</span></p>
          <p>Classification: <span className="font-semibold">{p.label}</span></p>
          <p>Risk Tier: <span className="font-semibold">{p.riskLevel}</span></p>
        </div>
      );
    }
    return null;
  };

  return (
    <div className="w-full bg-white p-4 rounded-xl border border-slate-200">
      <div className="flex justify-between items-center mb-4">
        <div>
          <h3 className="text-sm font-bold text-slate-800">Longitudinal Malignancy Probability Trajectory</h3>
          <p className="text-xs text-slate-500">Historical model risk curve across consecutive patient consultations</p>
        </div>
        <span className="text-xs bg-slate-100 text-slate-600 px-2 py-1 rounded font-medium">
          Threshold: 50%
        </span>
      </div>

      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 10, right: 20, left: -10, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
            <XAxis dataKey="date" tick={{ fill: '#64748b', fontSize: 11 }} />
            <YAxis domain={[0, 100]} unit="%" tick={{ fill: '#64748b', fontSize: 11 }} />
            <Tooltip content={<CustomTooltip />} />
            <ReferenceLine y={50} stroke="#ef4444" strokeDasharray="4 4" label={{ value: 'Equivocal (50%)', fill: '#ef4444', fontSize: 10 }} />
            <Line
              type="monotone"
              dataKey="probability"
              stroke="#0284c7"
              strokeWidth={3}
              dot={{ r: 5, fill: '#0c8fe9', stroke: '#ffffff', strokeWidth: 2 }}
              activeDot={{ r: 7, fill: '#0359a1' }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};
