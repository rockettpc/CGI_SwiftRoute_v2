import React, { useState } from 'react';
import { X, Save, Calendar, FileText, Tag, Loader2, CheckCircle } from 'lucide-react';
import { RouteGroup, OptimizationMetrics } from '../types';
import { saveRoutePlan, updateRoutePlan } from '../services/apiService';

interface SaveRouteModalProps {
  isOpen: boolean;
  onClose: () => void;
  routes: RouteGroup[];
  metrics: OptimizationMetrics | null;
  intelligence?: string;
  existingId?: number | null;
  existingName?: string;
  existingDate?: string;
  existingStatus?: string;
  onSuccess: (id: number) => void;
}

export const SaveRouteModal: React.FC<SaveRouteModalProps> = ({
  isOpen,
  onClose,
  routes,
  metrics,
  intelligence,
  existingId,
  existingName,
  existingDate,
  existingStatus,
  onSuccess,
}) => {
  const defaultDate = existingDate 
    ? new Date(existingDate).toISOString().split('T')[0]
    : new Date().toISOString().split('T')[0];

  const [planName, setPlanName] = useState(
    existingName || `Daily Route Plan - ${defaultDate}`
  );
  const [routeDate, setRouteDate] = useState(defaultDate);
  const [status, setStatus] = useState<string>(existingStatus || 'active');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!planName.trim() || !routeDate) {
      setError('Please provide a route plan name and date.');
      return;
    }

    setIsSaving(true);
    setError(null);

    try {
      if (existingId) {
        await updateRoutePlan(existingId, {
          planName,
          routeDate,
          status,
          totalRoutes: metrics?.totalRoutes || routes.length,
          totalStops: metrics?.totalStops || routes.reduce((acc, r) => acc + r.stops.length, 0),
          totalWeight: metrics?.totalWeight || routes.reduce((acc, r) => acc + r.totalWeight, 0),
          totalValue: metrics?.totalValue || routes.reduce((acc, r) => acc + r.totalValue, 0),
          routeData: routes,
          aiIntelligence: intelligence,
        });
        onSuccess(existingId);
      } else {
        const result = await saveRoutePlan({
          planName,
          routeDate,
          status,
          totalRoutes: metrics?.totalRoutes || routes.length,
          totalStops: metrics?.totalStops || routes.reduce((acc, r) => acc + r.stops.length, 0),
          totalWeight: metrics?.totalWeight || routes.reduce((acc, r) => acc + r.totalWeight, 0),
          totalValue: metrics?.totalValue || routes.reduce((acc, r) => acc + r.totalValue, 0),
          routeData: routes,
          aiIntelligence: intelligence,
        });
        onSuccess(result.id);
      }
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to save route plan');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-100 max-w-lg w-full overflow-hidden">
        {/* Header */}
        <div className="bg-gradient-to-r from-indigo-900 to-slate-900 text-white px-6 py-5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-indigo-500/20 rounded-lg text-indigo-300">
              <Save className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-lg leading-tight">
                {existingId ? 'Update Saved Route Plan' : 'Save Daily Route Plan'}
              </h3>
              <p className="text-xs text-indigo-200">Store route snapshot to MariaDB database</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body Form */}
        <form onSubmit={handleSave} className="p-6 space-y-4">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-600">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1">
              Plan Name / Label
            </label>
            <div className="relative">
              <FileText className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
              <input
                type="text"
                required
                value={planName}
                onChange={(e) => setPlanName(e.target.value)}
                placeholder="e.g. North Region Delivery - Aug 20"
                className="w-full pl-9 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1">
                Ship Date
              </label>
              <div className="relative">
                <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type="date"
                  required
                  value={routeDate}
                  onChange={(e) => setRouteDate(e.target.value)}
                  className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1">
                Status
              </label>
              <div className="relative">
                <Tag className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all"
                >
                  <option value="draft">Draft</option>
                  <option value="active">Active</option>
                  <option value="completed">Completed</option>
                  <option value="archived">Archived</option>
                </select>
              </div>
            </div>
          </div>

          {/* Stats Preview */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2">
            <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider">Plan Summary</h4>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="bg-white p-2.5 rounded-lg border border-slate-100 shadow-sm">
                <div className="text-xs text-slate-400">Routes</div>
                <div className="text-base font-bold text-indigo-900">{routes.length}</div>
              </div>
              <div className="bg-white p-2.5 rounded-lg border border-slate-100 shadow-sm">
                <div className="text-xs text-slate-400">Stops</div>
                <div className="text-base font-bold text-indigo-900">
                  {metrics?.totalStops || routes.reduce((acc, r) => acc + r.stops.length, 0)}
                </div>
              </div>
              <div className="bg-white p-2.5 rounded-lg border border-slate-100 shadow-sm">
                <div className="text-xs text-slate-400">Weight</div>
                <div className="text-base font-bold text-indigo-900">
                  {(metrics?.totalWeight || routes.reduce((acc, r) => acc + r.totalWeight, 0)).toLocaleString()} lbs
                </div>
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 text-sm font-medium transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-md shadow-indigo-200 transition-all disabled:opacity-50"
            >
              {isSaving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Saving...
                </>
              ) : (
                <>
                  <CheckCircle className="w-4 h-4" />
                  {existingId ? 'Update Record' : 'Save to MariaDB'}
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
