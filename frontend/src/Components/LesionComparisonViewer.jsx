import React from 'react';
import { Eye, Layers } from 'lucide-react';

export const LesionComparisonViewer = ({ currentVisit, previousVisit }) => {
  const getImageUrl = (path) => {
    if (!path) return null;
    if (path.startsWith('http')) return path;
    return `http://localhost:5000${path}`;
  };

  return (
    <div className="bg-white p-5 rounded-xl border border-slate-200">
      <div className="flex items-center justify-between mb-4 pb-2 border-b border-slate-100">
        <div className="flex items-center space-x-2">
          <Layers className="w-5 h-5 text-brand-600" />
          <h3 className="text-sm font-bold text-slate-800">Sequential Dermoscopic & Heatmap Comparison</h3>
        </div>
        <span className="text-xs text-slate-500 font-medium">Side-by-side progression review</span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Previous Visit */}
        <div className="border border-slate-200 rounded-lg p-3 bg-slate-50/50">
          <div className="flex justify-between items-center mb-2">
            <span className="text-xs font-bold text-slate-600">Prior Consultation</span>
            <span className="text-xs text-slate-400">
              {previousVisit ? new Date(previousVisit.date).toLocaleDateString() : 'N/A'}
            </span>
          </div>
          {previousVisit?.lesion_image_path ? (
            <div className="space-y-2">
              <div className="relative rounded overflow-hidden aspect-video bg-black/5 flex items-center justify-center">
                <img
                  src={getImageUrl(previousVisit.lesion_image_path)}
                  alt="Prior Lesion"
                  className="w-full h-full object-cover"
                />
                <span className="absolute bottom-1 left-1 bg-black/60 text-white text-[10px] px-1.5 py-0.5 rounded">
                  Clinical Image
                </span>
              </div>
              {previousVisit.gradcam_path && (
                <div className="relative rounded overflow-hidden aspect-video bg-black/5 flex items-center justify-center">
                  <img
                    src={getImageUrl(previousVisit.gradcam_path)}
                    alt="Prior Grad-CAM"
                    className="w-full h-full object-cover"
                  />
                  <span className="absolute bottom-1 left-1 bg-brand-900/80 text-white text-[10px] px-1.5 py-0.5 rounded">
                    Grad-CAM Saliency
                  </span>
                </div>
              )}
            </div>
          ) : (
            <div className="h-44 flex items-center justify-center border-2 border-dashed border-slate-200 rounded text-xs text-slate-400">
              No prior image recorded for baseline
            </div>
          )}
          <div className="mt-2 text-xs text-slate-600 flex justify-between">
            <span>Risk: <strong>{previousVisit?.risk_level || 'N/A'}</strong></span>
            <span>Prob: <strong>{previousVisit?.prediction ? `${(previousVisit.prediction.confidence * 100).toFixed(0)}%` : 'N/A'}</strong></span>
          </div>
        </div>

        {/* Current Visit */}
        <div className="border border-brand-200 rounded-lg p-3 bg-brand-50/20">
          <div className="flex justify-between items-center mb-2">
            <span className="text-xs font-bold text-brand-700">Current Consultation</span>
            <span className="text-xs text-brand-600 font-medium">
              {currentVisit ? new Date(currentVisit.date).toLocaleDateString() : 'Today'}
            </span>
          </div>
          {currentVisit?.lesion_image_path ? (
            <div className="space-y-2">
              <div className="relative rounded overflow-hidden aspect-video bg-black/5 flex items-center justify-center">
                <img
                  src={getImageUrl(currentVisit.lesion_image_path)}
                  alt="Current Lesion"
                  className="w-full h-full object-cover"
                />
                <span className="absolute bottom-1 left-1 bg-black/60 text-white text-[10px] px-1.5 py-0.5 rounded">
                  Clinical Image
                </span>
              </div>
              {currentVisit.gradcam_path && (
                <div className="relative rounded overflow-hidden aspect-video bg-black/5 flex items-center justify-center">
                  <img
                    src={getImageUrl(currentVisit.gradcam_path)}
                    alt="Current Grad-CAM"
                    className="w-full h-full object-cover"
                  />
                  <span className="absolute bottom-1 left-1 bg-brand-900/80 text-white text-[10px] px-1.5 py-0.5 rounded">
                    Grad-CAM Saliency
                  </span>
                </div>
              )}
            </div>
          ) : (
            <div className="h-44 flex items-center justify-center border-2 border-dashed border-slate-200 rounded text-xs text-slate-400">
              Awaiting image upload for current consultation
            </div>
          )}
          <div className="mt-2 text-xs text-slate-700 flex justify-between">
            <span>Risk: <strong className="text-brand-700">{currentVisit?.risk_level || 'Pending'}</strong></span>
            <span>Prob: <strong>{currentVisit?.prediction ? `${(currentVisit.prediction.confidence * 100).toFixed(0)}%` : 'Pending'}</strong></span>
          </div>
        </div>
      </div>
    </div>
  );
};
