import React, { useState, useEffect, useCallback } from 'react';
import { 
  Database, 
  Search, 
  Calendar, 
  Filter, 
  FolderOpen, 
  Trash2, 
  Edit3, 
  ExternalLink, 
  RefreshCw, 
  CheckCircle2, 
  Clock, 
  FileText, 
  AlertTriangle,
  ArrowRight,
  ShieldCheck,
  Download,
  Loader2
} from 'lucide-react';
import { SavedRouteHeader, SavedRouteRecord, RoutePlanStatus } from '../types';
import { fetchSavedRoutes, fetchRoutePlanById, deleteRoutePlan } from '../services/apiService';

interface SavedRoutesHistoryProps {
  onReopenRoutePlan: (record: SavedRouteRecord) => void;
  onEditRoutePlanModal: (header: SavedRouteHeader) => void;
}

export const SavedRoutesHistory: React.FC<SavedRoutesHistoryProps> = ({
  onReopenRoutePlan,
  onEditRoutePlanModal,
}) => {
  const [routes, setRoutes] = useState<SavedRouteHeader[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Delete modal state
  const [deleteTarget, setDeleteTarget] = useState<SavedRouteHeader | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Loading detail state
  const [loadingDetailId, setLoadingDetailId] = useState<number | null>(null);

  const loadSavedRoutes = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await fetchSavedRoutes({
        search: search.trim() || undefined,
        status: statusFilter !== 'all' ? statusFilter : undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
      });
      setRoutes(data);
    } catch (err: any) {
      setError(err.message || 'Failed to connect to MariaDB database');
    } finally {
      setIsLoading(false);
    }
  }, [search, statusFilter, startDate, endDate]);

  useEffect(() => {
    loadSavedRoutes();
  }, [loadSavedRoutes]);

  const handleReopen = async (header: SavedRouteHeader) => {
    setLoadingDetailId(header.id);
    try {
      const fullRecord = await fetchRoutePlanById(header.id);
      onReopenRoutePlan(fullRecord);
    } catch (err: any) {
      alert(`Error loading route plan #${header.id}: ` + err.message);
    } finally {
      setLoadingDetailId(null);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      await deleteRoutePlan(deleteTarget.id);
      setDeleteTarget(null);
      await loadSavedRoutes();
    } catch (err: any) {
      alert('Failed to delete route plan: ' + err.message);
    } finally {
      setIsDeleting(false);
    }
  };

  const getStatusBadge = (status: RoutePlanStatus) => {
    switch (status) {
      case 'completed':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
            Completed
          </span>
        );
      case 'active':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-indigo-100 text-indigo-800 border border-indigo-200">
            <Clock className="w-3 h-3 text-indigo-600" />
            Active
          </span>
        );
      case 'draft':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-200">
            <FileText className="w-3 h-3 text-amber-600" />
            Draft
          </span>
        );
      case 'archived':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200">
            Archived
          </span>
        );
      default:
        return null;
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner / Database Tools Header */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 rounded-2xl p-6 text-white shadow-xl border border-indigo-900/40 relative overflow-hidden">
        <div className="absolute right-0 top-0 translate-x-8 -translate-y-8 w-64 h-64 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />
        
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 relative z-10">
          <div>
            <div className="flex items-center gap-2 text-indigo-400 font-semibold text-xs uppercase tracking-wider mb-1">
              <Database className="w-4 h-4" />
              MariaDB Database Persistence & History
            </div>
            <h2 className="text-2xl font-bold text-white">Saved Daily Route Plans</h2>
            <p className="text-slate-300 text-sm mt-1 max-w-2xl">
              Access all historical route plans stored in MariaDB. Reopen any daily route into the optimizer map, edit order metrics, or administer the database via phpMyAdmin.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <a
              href="http://localhost:8082"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-slate-800/90 hover:bg-slate-700/90 border border-slate-700 text-white rounded-xl text-sm font-semibold transition-all shadow-md group"
            >
              <ExternalLink className="w-4 h-4 text-indigo-400 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
              Open phpMyAdmin (Port 8082)
            </a>

            <button
              onClick={loadSavedRoutes}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-sm font-semibold transition-all shadow-md shadow-indigo-900/50"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>

        {/* Database & Backup Info Bar */}
        <div className="mt-6 pt-4 border-t border-slate-800/80 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs text-slate-300">
          <div className="flex items-center gap-2 bg-slate-800/40 p-2.5 rounded-lg border border-slate-800">
            <Database className="w-4 h-4 text-emerald-400 shrink-0" />
            <div>
              <span className="font-semibold text-white">Database:</span> MariaDB 11 (<code>swiftroute_db</code>)
            </div>
          </div>
          <div className="flex items-center gap-2 bg-slate-800/40 p-2.5 rounded-lg border border-slate-800">
            <ShieldCheck className="w-4 h-4 text-indigo-400 shrink-0" />
            <div>
              <span className="font-semibold text-white">Auto DB Backup:</span> Daily 24h cron to <code>./backups</code>
            </div>
          </div>
          <div className="flex items-center gap-2 bg-slate-800/40 p-2.5 rounded-lg border border-slate-800">
            <FileText className="w-4 h-4 text-amber-400 shrink-0" />
            <div>
              <span className="font-semibold text-white">phpMyAdmin Login:</span> <code>swiftroute_user</code>
            </div>
          </div>
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200/80 space-y-3 md:space-y-0 md:flex md:items-center md:justify-between md:gap-4">
        {/* Search */}
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search saved routes by plan name or filename..."
            className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Status Filter */}
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-slate-400 hidden sm:inline-block" />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="py-2 px-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all font-medium"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active</option>
              <option value="completed">Completed</option>
              <option value="draft">Draft</option>
              <option value="archived">Archived</option>
            </select>
          </div>

          {/* Date Range */}
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-slate-400 hidden sm:inline-block" />
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="py-2 px-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
            />
            <span className="text-slate-400 text-xs">to</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="py-2 px-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
            />
          </div>

          {(search || statusFilter !== 'all' || startDate || endDate) && (
            <button
              onClick={() => {
                setSearch('');
                setStatusFilter('all');
                setStartDate('');
                setEndDate('');
              }}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 px-2 py-1"
            >
              Clear Filters
            </button>
          )}
        </div>
      </div>

      {/* Main Data Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        {error ? (
          <div className="p-12 text-center space-y-3">
            <AlertTriangle className="w-10 h-10 text-amber-500 mx-auto" />
            <h3 className="text-lg font-bold text-slate-800">Database Connection Issue</h3>
            <p className="text-slate-500 text-sm max-w-md mx-auto">{error}</p>
            <button
              onClick={loadSavedRoutes}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-sm font-semibold transition-all inline-flex items-center gap-2"
            >
              <RefreshCw className="w-4 h-4" /> Try Again
            </button>
          </div>
        ) : isLoading ? (
          <div className="p-16 text-center space-y-3">
            <Loader2 className="w-8 h-8 text-indigo-600 animate-spin mx-auto" />
            <p className="text-slate-500 text-sm font-medium">Fetching saved route plans from MariaDB...</p>
          </div>
        ) : routes.length === 0 ? (
          <div className="p-16 text-center space-y-3">
            <div className="w-12 h-12 bg-slate-100 text-slate-400 rounded-2xl flex items-center justify-center mx-auto">
              <FolderOpen className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-slate-700">No Saved Route Plans Found</h3>
            <p className="text-slate-400 text-sm max-w-sm mx-auto">
              Import a CRM CSV file in the Optimizer view and click "Save Daily Route Plan" to store your routes here.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-500 text-xs font-semibold uppercase tracking-wider">
                  <th className="py-3.5 px-4">Plan Name & Details</th>
                  <th className="py-3.5 px-4">Ship Date</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4 text-center">Routes</th>
                  <th className="py-3.5 px-4 text-center">Stops</th>
                  <th className="py-3.5 px-4 text-right">Total Weight</th>
                  <th className="py-3.5 px-4 text-right">Total Value</th>
                  <th className="py-3.5 px-4 text-center">Saved At</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm text-slate-700">
                {routes.map((header) => (
                  <tr key={header.id} className="hover:bg-slate-50/80 transition-colors group">
                    <td className="py-4 px-4 font-semibold text-slate-900">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 font-bold text-xs shrink-0">
                          #{header.id}
                        </div>
                        <div>
                          <div className="font-bold text-slate-900 group-hover:text-indigo-600 transition-colors">
                            {header.plan_name}
                          </div>
                          {header.raw_filename && (
                            <div className="text-xs text-slate-400 font-normal">
                              Source: {header.raw_filename}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>

                    <td className="py-4 px-4 whitespace-nowrap text-slate-600 font-medium">
                      {new Date(header.route_date).toLocaleDateString('en-US', {
                        year: 'numeric',
                        month: 'short',
                        day: 'numeric',
                        timeZone: 'UTC'
                      })}
                    </td>

                    <td className="py-4 px-4 whitespace-nowrap">
                      {getStatusBadge(header.status)}
                    </td>

                    <td className="py-4 px-4 text-center font-bold text-slate-800">
                      {header.total_routes}
                    </td>

                    <td className="py-4 px-4 text-center font-bold text-slate-800">
                      {header.total_stops}
                    </td>

                    <td className="py-4 px-4 text-right font-medium text-slate-700 whitespace-nowrap">
                      {Number(header.total_weight).toLocaleString()} lbs
                    </td>

                    <td className="py-4 px-4 text-right font-bold text-emerald-700 whitespace-nowrap">
                      ${Number(header.total_value).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>

                    <td className="py-4 px-4 text-center text-xs text-slate-400 whitespace-nowrap">
                      {new Date(header.created_at).toLocaleDateString()}{' '}
                      <span className="text-slate-300">
                        {new Date(header.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </td>

                    <td className="py-4 px-4 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-2">
                        {/* Reopen / Load into Map */}
                        <button
                          onClick={() => handleReopen(header)}
                          disabled={loadingDetailId === header.id}
                          title="Reopen in Optimizer"
                          className="inline-flex items-center gap-1 px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg font-semibold text-xs transition-all shadow-sm disabled:opacity-50"
                        >
                          {loadingDetailId === header.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <FolderOpen className="w-3.5 h-3.5" />
                          )}
                          Reopen
                        </button>

                        {/* Edit metadata */}
                        <button
                          onClick={() => onEditRoutePlanModal(header)}
                          title="Edit Route Plan Details"
                          className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>

                        {/* Delete */}
                        <button
                          onClick={() => setDeleteTarget(header)}
                          title="Delete Record"
                          className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-100 max-w-md w-full p-6 space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-red-100 text-red-600 flex items-center justify-center mx-auto">
              <Trash2 className="w-6 h-6" />
            </div>
            <div className="text-center space-y-1">
              <h3 className="text-lg font-bold text-slate-900">Delete Saved Route Plan?</h3>
              <p className="text-slate-500 text-sm">
                Are you sure you want to delete <span className="font-semibold text-slate-800">"{deleteTarget.plan_name}"</span> (#
                {deleteTarget.id})? This action cannot be undone.
              </p>
            </div>
            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="flex-1 py-2.5 border border-slate-200 rounded-xl text-slate-700 font-semibold text-sm hover:bg-slate-50 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteConfirm}
                disabled={isDeleting}
                className="flex-1 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-xl font-semibold text-sm shadow-md shadow-red-200 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {isDeleting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Deleting...
                  </>
                ) : (
                  'Yes, Delete'
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
