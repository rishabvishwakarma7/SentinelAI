import { useEffect, useState } from 'react';
import { Bot, FolderPlus, Search } from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog.tsx';
import { PaginationControls } from '../components/PaginationControls.tsx';
import { SeverityIndicator, StatusText } from '../components/SeverityLabel.tsx';
import {
  ATTACK_CATEGORIES,
  type AlertStatus,
  type AttackCategory,
  type SecurityAlert,
  type SeverityLevel,
} from '../types/sentinel.ts';
import {
  filterAlerts,
  paginateItems,
  sortAlerts,
  type AlertSortField,
  type SortDirection,
} from '../utils/securityLogic.ts';

interface SecurityAlertsPageProps {
  alerts: SecurityAlert[];
  canWrite: boolean;
  initialSearch?: string;
  onUpdateStatus: (alert: SecurityAlert, status: AlertStatus) => Promise<void> | void;
  onEscalateToIncident: (alert: SecurityAlert) => Promise<void> | void;
  onInvestigateWithAi: (alert: SecurityAlert) => void;
}

const PAGE_SIZE = 6;

export function SecurityAlertsPage({
  alerts,
  canWrite,
  initialSearch = '',
  onUpdateStatus,
  onEscalateToIncident,
  onInvestigateWithAi,
}: SecurityAlertsPageProps) {
  const [search, setSearch] = useState(initialSearch);
  const [severity, setSeverity] = useState<SeverityLevel | 'all'>('all');
  const [category, setCategory] = useState<AttackCategory | 'all'>('all');
  const [status, setStatus] = useState<AlertStatus | 'all'>('all');
  const [sortField, setSortField] = useState<AlertSortField>('severity');
  const [sortDir, setSortDir] = useState<SortDirection>('desc');
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string>(alerts[0]?.id ?? '');
  const [pendingResolveAlert, setPendingResolveAlert] = useState<SecurityAlert | null>(null);

  useEffect(() => {
    setSearch(initialSearch);
    setPage(1);
  }, [initialSearch]);

  useEffect(() => {
    setPage(1);
  }, [search, severity, category, status, sortField, sortDir]);

  const filtered = filterAlerts(alerts, { search, severity, category, status });
  const sorted = sortAlerts(filtered, sortField, sortDir);
  const paged = paginateItems(sorted, page, PAGE_SIZE);

  const selectedAlert =
    alerts.find((a) => a.id === selectedId) ?? paged.items[0] ?? sorted[0] ?? null;

  return (
    <div className="space-y-6">
      {/* Filter Toolbar */}
      <section className="soc-panel rounded-xl p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
        <div className="md:col-span-4">
          <label htmlFor="alert-search" className="block text-[11px] font-medium text-slate-400 mb-1">
            Search Alerts
          </label>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" aria-hidden="true" />
            <input
              id="alert-search"
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Alert ID, IP, title, MITRE ID..."
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg soc-input"
            />
          </div>
        </div>

        <div className="md:col-span-2">
          <label htmlFor="alert-severity-filter" className="block text-[11px] font-medium text-[#94A3B8] mb-1">
            Severity
          </label>
          <select
            id="alert-severity-filter"
            value={severity}
            onChange={(e) => setSeverity(e.target.value as SeverityLevel | 'all')}
            className="w-full px-2.5 py-1.5 text-xs rounded-lg soc-input"
          >
            <option value="all">All Severities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
            <option value="informational">Informational</option>
          </select>
        </div>

        <div className="md:col-span-2">
          <label htmlFor="alert-category-filter" className="block text-[11px] font-medium text-[#94A3B8] mb-1">
            Category
          </label>
          <select
            id="alert-category-filter"
            value={category}
            onChange={(e) => setCategory(e.target.value as AttackCategory | 'all')}
            className="w-full px-2.5 py-1.5 text-xs rounded-lg soc-input"
          >
            <option value="all">All Categories</option>
            {ATTACK_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2">
          <label htmlFor="alert-status-filter" className="block text-[11px] font-medium text-[#94A3B8] mb-1">
            Status
          </label>
          <select
            id="alert-status-filter"
            value={status}
            onChange={(e) => setStatus(e.target.value as AlertStatus | 'all')}
            className="w-full px-2.5 py-1.5 text-xs rounded-lg soc-input"
          >
            <option value="all">All Statuses</option>
            <option value="open">Open</option>
            <option value="acknowledged">Acknowledged</option>
            <option value="investigating">Investigating</option>
            <option value="resolved">Resolved</option>
          </select>
        </div>

        <div className="md:col-span-2">
          <label htmlFor="alert-sort" className="block text-[11px] font-medium text-[#94A3B8] mb-1">
            Sort By
          </label>
          <select
            id="alert-sort"
            value={`${sortField}:${sortDir}`}
            onChange={(e) => {
              const [f, d] = e.target.value.split(':') as [AlertSortField, SortDirection];
              setSortField(f);
              setSortDir(d);
            }}
            className="w-full px-2.5 py-1.5 text-xs rounded-lg soc-input"
          >
            <option value="severity:desc">Severity (High–Low)</option>
            <option value="createdAt:desc">Newest First</option>
            <option value="createdAt:asc">Oldest First</option>
            <option value="category:asc">Category (A–Z)</option>
          </select>
        </div>
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Alert Queue Table */}
        <section className="xl:col-span-8 soc-panel rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-slate-100">
              SOC Alert Queue ({sorted.length})
            </h2>
            <span className="text-xs text-slate-400">
              {canWrite ? 'Triage actions enabled' : 'Viewer mode'}
            </span>
          </div>

          {paged.items.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400 space-y-2">
              <p>No security alerts match your current filter criteria.</p>
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="text-[#D9F99D] hover:text-[#ECFCCB] font-medium underline"
                >
                  Clear search filter
                </button>
              )}
            </div>
          ) : (
            <div className="soc-table-shell overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/[0.08] text-[11px] font-medium text-[#94A3B8]">
                    <th className="py-2.5 px-3.5">Alert / ID</th>
                    <th className="py-2.5 px-3">Severity</th>
                    <th className="py-2.5 px-3">Method &amp; Conf.</th>
                    <th className="py-2.5 px-3">Endpoints</th>
                    <th className="py-2.5 px-3.5 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.07] text-xs">
                  {paged.items.map((alert) => {
                    const isSelected = selectedAlert?.id === alert.id;
                    return (
                      <tr
                        key={alert.id}
                        className={`transition-colors duration-150 ${
                          isSelected ? 'bg-[#BEF264]/[0.10]' : 'hover:bg-slate-800/50'
                        }`}
                      >
                        <td className="py-2.5 px-3.5">
                          <button
                            type="button"
                            onClick={() => setSelectedId(alert.id)}
                            className="text-left font-medium text-[#F1F5F9] hover:text-[#BEF264] transition-colors"
                          >
                            {alert.title}
                          </button>
                          <div className="text-[11px] font-mono text-[#94A3B8]">
                            {alert.id} · {alert.isDemo ? 'DEMO DATA' : 'LIVE'} · {alert.category}
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <SeverityIndicator severity={alert.severity} />
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="text-slate-200 whitespace-nowrap">
                            {alert.detectionMethod ?? 'Signature'}
                          </div>
                          <div className="font-mono text-[11px] text-[#94A3B8] tabular-nums">
                            {typeof alert.confidence === 'number' ? `${alert.confidence}%` : 'Unavailable'}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-slate-300 whitespace-nowrap">
                          {alert.sourceIp} → {alert.destinationIp}:{alert.destinationPort}
                        </td>
                        <td className="py-2.5 px-3.5 text-right whitespace-nowrap">
                          <StatusText status={alert.status} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <PaginationControls
            currentPage={paged.currentPage}
            totalPages={paged.totalPages}
            totalItems={paged.totalItems}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
            itemLabel="alerts"
          />
        </section>

        {/* Inspector Drawer */}
        <section className="xl:col-span-4 soc-panel-violet rounded-xl p-5 space-y-4">
          <h3 className="font-display text-sm font-semibold text-slate-100">Alert Evidence Inspector</h3>
          {!selectedAlert ? (
            <p className="text-xs text-slate-400">Select an alert from the queue to inspect telemetry and take triage actions.</p>
          ) : (
            <div className="space-y-4">
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <SeverityIndicator severity={selectedAlert.severity} />
                  <span className="text-[11px] font-mono font-medium text-[#D9F99D]">{selectedAlert.id}</span>
                </div>
                <h4 className="text-sm font-semibold text-white">{selectedAlert.title}</h4>
                <p className="text-xs text-slate-400">
                  {selectedAlert.isDemo ? 'DEMO DATA' : 'LIVE TELEMETRY'} · Sensor {selectedAlert.sensorId}
                </p>
              </div>

              <div className="soc-subpanel rounded-md p-3 space-y-2 text-xs">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">Source IP</span>
                  <span className="font-mono font-medium text-slate-100">{selectedAlert.sourceIp}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">Destination</span>
                  <span className="font-mono font-medium text-slate-100">
                    {selectedAlert.destinationIp}:{selectedAlert.destinationPort}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">Protocol</span>
                  <span className="font-mono font-medium text-slate-100">{selectedAlert.protocol}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">Detection Method</span>
                  <span className="text-slate-200">{selectedAlert.detectionMethod ?? 'Signature Rule'}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">ML Confidence</span>
                  <span className="font-mono tabular-nums text-slate-100">
                    {typeof selectedAlert.confidence === 'number'
                      ? `${selectedAlert.confidence}%`
                      : 'Unavailable (Offline)'}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">MITRE Technique</span>
                  <span className="font-mono font-semibold text-indigo-300">{selectedAlert.mitreTechniqueId ?? 'Unmapped'}</span>
                </div>
              </div>

              <div className="space-y-1">
                <div className="text-xs font-medium text-slate-300">Observed Evidence Summary</div>
                <p className="text-xs text-slate-300 leading-relaxed soc-subpanel rounded-md p-3">
                  {selectedAlert.evidenceSummary}
                </p>
              </div>

              <div className="space-y-2 pt-2 border-t border-white/[0.08]">
                <div className="text-xs font-medium text-slate-300">Triage Actions</div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={!canWrite || selectedAlert.status === 'resolved'}
                    onClick={() => void onUpdateStatus(selectedAlert, 'acknowledged')}
                    className="px-3 py-1.5 text-xs font-medium rounded-lg border border-white/12 bg-white/[0.05] text-slate-200 hover:bg-white/[0.1] hover:text-white disabled:opacity-40 whitespace-nowrap"
                  >
                    Acknowledge
                  </button>
                  <button
                    type="button"
                    disabled={!canWrite || selectedAlert.status === 'resolved'}
                    onClick={() => setPendingResolveAlert(selectedAlert)}
                    className="px-3 py-1.5 text-xs font-medium rounded-lg border border-emerald-400/35 bg-emerald-500/12 text-emerald-200 hover:bg-emerald-500/22 disabled:opacity-40 whitespace-nowrap"
                  >
                    Mark Resolved
                  </button>
                </div>

                <button
                  type="button"
                  disabled={!canWrite}
                  onClick={() => void onEscalateToIncident(selectedAlert)}
                  className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded-lg border border-white/12 bg-white/[0.05] text-slate-200 hover:bg-white/[0.1] hover:text-white disabled:opacity-40 whitespace-nowrap"
                >
                  <FolderPlus className="w-3.5 h-3.5" aria-hidden="true" />
                  Escalate to Incident
                </button>

                <button
                  type="button"
                  onClick={() => onInvestigateWithAi(selectedAlert)}
                  className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold rounded-full soc-btn-lime transition-all whitespace-nowrap"
                >
                  <Bot className="w-3.5 h-3.5" aria-hidden="true" />
                  Investigate with AI Analyst
                </button>
              </div>
            </div>
          )}
        </section>
      </div>

      <ConfirmDialog
        open={Boolean(pendingResolveAlert)}
        title="Resolve Security Alert"
        description={
          pendingResolveAlert
            ? `Mark "${pendingResolveAlert.title}" as resolved? Resolved alerts are locked from non-admin re-opening once persisted.`
            : ''
        }
        confirmLabel="Mark Resolved"
        tone="warning"
        onCancel={() => setPendingResolveAlert(null)}
        onConfirm={() => {
          if (pendingResolveAlert) {
            void onUpdateStatus(pendingResolveAlert, 'resolved');
            setPendingResolveAlert(null);
          }
        }}
      />
    </div>
  );
}
