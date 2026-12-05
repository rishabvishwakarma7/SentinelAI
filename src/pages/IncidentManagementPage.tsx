import { useEffect, useState } from 'react';
import { Bot, Clock, Download, MessageSquarePlus, Plus, Search, UserCheck } from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog.tsx';
import { SeverityIndicator, StatusText } from '../components/SeverityLabel.tsx';
import type {
  IncidentStatus,
  SecurityAlert,
  SecurityIncident,
  SeverityLevel,
  ToastMessage,
} from '../types/sentinel.ts';
import { buildIncidentMarkdownReport } from '../utils/securityLogic.ts';

interface IncidentManagementPageProps {
  incidents: SecurityIncident[];
  alerts: SecurityAlert[];
  canWrite: boolean;
  onCreateIncident: (payload: {
    title: string;
    description: string;
    severity: SeverityLevel;
    linkedAlertIds: string[];
    mitreTechniques: string[];
  }) => Promise<void> | void;
  onUpdateIncident: (
    incident: SecurityIncident,
    updates: Partial<{
      status: IncidentStatus;
      assigneeUid: string;
      noteText: string;
      resolutionSummary: string;
    }>
  ) => Promise<void> | void;
  onAnalyzeIncidentWithAi: (incident: SecurityIncident) => void;
  onNotify?: (variant: ToastMessage['variant'], title: string, description?: string) => void;
}

export function IncidentManagementPage({
  incidents,
  alerts,
  canWrite,
  onCreateIncident,
  onUpdateIncident,
  onAnalyzeIncidentWithAi,
  onNotify,
}: IncidentManagementPageProps) {
  const [selectedId, setSelectedId] = useState<string>(incidents[0]?.id ?? '');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<IncidentStatus | 'all'>('all');
  const [severityFilter, setSeverityFilter] = useState<SeverityLevel | 'all'>('all');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [severity, setSeverity] = useState<SeverityLevel>('high');
  const [mitreInput, setMitreInput] = useState('T1046');
  const [pendingCloseIncident, setPendingCloseIncident] = useState<SecurityIncident | null>(null);
  const [assigneeInput, setAssigneeInput] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [resolutionInput, setResolutionInput] = useState('');

  const filteredIncidents = incidents.filter((inc) => {
    if (statusFilter !== 'all' && inc.status !== statusFilter) return false;
    if (severityFilter !== 'all' && inc.severity !== severityFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      inc.title.toLowerCase().includes(q) ||
      inc.description.toLowerCase().includes(q) ||
      inc.id.toLowerCase().includes(q) ||
      inc.mitreTechniques.some((t) => t.toLowerCase().includes(q))
    );
  });

  const selected =
    filteredIncidents.find((i) => i.id === selectedId) ?? filteredIncidents[0] ?? null;

  useEffect(() => {
    setAssigneeInput(selected?.assigneeUid ?? '');
    setResolutionInput(selected?.resolutionSummary ?? '');
  }, [selected?.id, selected?.assigneeUid, selected?.resolutionSummary]);

  const handleSelect = (inc: SecurityIncident) => {
    setSelectedId(inc.id);
    setAssigneeInput(inc.assigneeUid ?? '');
    setResolutionInput(inc.resolutionSummary ?? '');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 3 || description.trim().length < 3) return;
    const techniques = mitreInput
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 10);

    void onCreateIncident({
      title: title.trim(),
      description: description.trim(),
      severity,
      linkedAlertIds: [],
      mitreTechniques: techniques,
    });
    setTitle('');
    setDescription('');
    setShowCreateForm(false);
  };

  const handleExportMarkdown = (incident: SecurityIncident) => {
    const linked = alerts.filter((a) => incident.linkedAlertIds.includes(a.id));
    const md = buildIncidentMarkdownReport(incident, linked);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${incident.id}-report.md`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify?.('success', 'Incident report exported', `${incident.id}-report.md`);
  };

  const handleStatusClick = (inc: SecurityIncident, nextStatus: IncidentStatus) => {
    if (nextStatus === 'closed') {
      setPendingCloseIncident(inc);
      return;
    }
    void onUpdateIncident(inc, { status: nextStatus });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-100">SOC Incident Case Queue</h2>
          <p className="text-xs text-slate-400">
            Track multi-alert investigations, assignees, analyst notes, timelines, and resolution briefs.
          </p>
        </div>
        <button
          type="button"
          disabled={!canWrite}
          onClick={() => setShowCreateForm((prev) => !prev)}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-full soc-btn-lime transition-all disabled:opacity-40 whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          New Incident Case
        </button>
      </div>

      {/* Filter Bar */}
      <section className="soc-panel rounded-xl p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
        <div className="md:col-span-6">
          <label htmlFor="inc-search" className="block text-[11px] font-medium text-slate-400 mb-1">
            Search Incidents
          </label>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" aria-hidden="true" />
            <input
              id="inc-search"
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Title, description, ID, or MITRE technique..."
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg soc-input"
            />
          </div>
        </div>

        <div className="md:col-span-3">
          <label htmlFor="inc-status-filter" className="block text-[11px] font-medium text-[#94A3B8] mb-1">
            Status
          </label>
          <select
            id="inc-status-filter"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as IncidentStatus | 'all')}
            className="w-full px-2.5 py-1.5 text-xs rounded-lg soc-input"
          >
            <option value="all">All Statuses</option>
            <option value="open">Open</option>
            <option value="triage">Triage</option>
            <option value="contained">Contained</option>
            <option value="closed">Closed</option>
          </select>
        </div>

        <div className="md:col-span-3">
          <label htmlFor="inc-severity-filter" className="block text-[11px] font-medium text-[#94A3B8] mb-1">
            Severity
          </label>
          <select
            id="inc-severity-filter"
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value as SeverityLevel | 'all')}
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
      </section>

      {showCreateForm && (
        <form
          onSubmit={handleSubmit}
          className="soc-panel-lime rounded-xl p-5 space-y-4"
        >
          <h3 className="font-display text-sm font-semibold text-[#F1F5F9]">Create Incident Case</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label htmlFor="inc-title" className="block text-xs text-slate-300 font-medium mb-1">
                Incident Title
              </label>
              <input
                id="inc-title"
                required
                minLength={3}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Coordinated SSH & Web Probe from 203.0.113.88"
                className="w-full px-3 py-2 text-xs rounded-lg soc-input"
              />
            </div>
            <div>
              <label htmlFor="inc-severity" className="block text-xs text-slate-300 font-medium mb-1">
                Severity
              </label>
              <select
                id="inc-severity"
                value={severity}
                onChange={(e) => setSeverity(e.target.value as SeverityLevel)}
                className="w-full px-3 py-2 text-xs rounded-lg soc-input"
              >
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
                <option value="informational">Informational</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="inc-desc" className="block text-xs text-slate-300 font-medium mb-1">
              Initial Case Description &amp; Observed Scope
            </label>
            <textarea
              id="inc-desc"
              required
              minLength={3}
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Summarize observed evidence without unverified assumptions..."
              className="w-full px-3 py-2 text-xs rounded-lg soc-input"
            />
          </div>

          <div>
            <label htmlFor="inc-mitre" className="block text-xs text-slate-300 font-medium mb-1">
              MITRE ATT&amp;CK Technique IDs (comma-separated)
            </label>
            <input
              id="inc-mitre"
              value={mitreInput}
              onChange={(e) => setMitreInput(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono rounded-lg soc-input"
            />
          </div>

          <div className="flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="px-3.5 py-1.5 text-xs font-medium rounded-lg border border-white/12 bg-white/[0.05] text-slate-200 hover:bg-white/[0.1] hover:text-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 text-xs font-semibold rounded-full soc-btn-lime transition-all"
            >
              Create Incident
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <section className="xl:col-span-5 soc-panel rounded-xl divide-y divide-white/[0.07] overflow-hidden">
          {filteredIncidents.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">
              No incidents match your current filter criteria.
            </div>
          ) : (
            filteredIncidents.map((inc) => {
              const active = selected?.id === inc.id;
              return (
                <button
                  key={inc.id}
                  type="button"
                  onClick={() => handleSelect(inc)}
                  className={`w-full text-left p-4 transition-colors duration-150 space-y-2 ${
                    active ? 'bg-[#BEF264]/[0.10]' : 'hover:bg-slate-800/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <SeverityIndicator severity={inc.severity} />
                    <StatusText status={inc.status} />
                  </div>
                  <div className="text-sm font-medium text-slate-100">{inc.title}</div>
                  <div className="text-[11px] text-slate-400 font-mono flex items-center justify-between">
                    <span>{inc.isDemo ? 'DEMO DATA' : 'LIVE'} · {inc.linkedAlertIds.length} linked alerts</span>
                    <span className="text-[#D9F99D] font-medium">{inc.assigneeUid || 'Unassigned'}</span>
                  </div>
                </button>
              );
            })
          )}
        </section>

        <section className="xl:col-span-7 soc-panel-violet rounded-xl p-5 space-y-5">
          {!selected ? (
            <div className="py-12 text-center text-xs text-slate-400">
              Select an incident to inspect case evidence, assignees, notes, and containment status.
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/[0.08] pb-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-3 text-xs">
                    <SeverityIndicator severity={selected.severity} />
                    <span className="text-slate-600" aria-hidden="true">·</span>
                    <StatusText status={selected.status} />
                    <span className="text-slate-600" aria-hidden="true">·</span>
                    <span className="text-slate-400">{selected.isDemo ? 'DEMO DATA' : 'LIVE'}</span>
                  </div>
                  <h3 className="font-display text-base font-semibold text-white">{selected.title}</h3>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleExportMarkdown(selected)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-white/12 bg-white/[0.05] text-slate-200 hover:bg-white/[0.1] hover:text-white whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    Export Report
                  </button>
                  <button
                    type="button"
                    onClick={() => onAnalyzeIncidentWithAi(selected)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-full soc-btn-lime whitespace-nowrap"
                  >
                    <Bot className="w-3.5 h-3.5" aria-hidden="true" />
                    AI Summary
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-medium text-slate-300">Case Description</div>
                <p className="text-xs text-slate-300 leading-relaxed soc-subpanel rounded-md p-3.5">
                  {selected.description}
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label htmlFor="case-assignee" className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
                    <UserCheck className="w-3.5 h-3.5 text-[#D9F99D]" aria-hidden="true" />
                    Assignee
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="case-assignee"
                      type="text"
                      disabled={!canWrite || selected.status === 'closed'}
                      value={assigneeInput}
                      onChange={(e) => setAssigneeInput(e.target.value)}
                      placeholder="Analyst or tier queue..."
                      className="flex-1 px-2.5 py-1.5 text-xs rounded-lg soc-input disabled:opacity-50"
                    />
                    <button
                      type="button"
                      disabled={!canWrite || selected.status === 'closed'}
                      onClick={() =>
                        void onUpdateIncident(selected, {
                          assigneeUid: assigneeInput.trim() || 'Unassigned',
                        })
                      }
                      className="px-3 py-1.5 text-xs font-medium rounded-lg border border-[#BEF264]/35 bg-[#BEF264]/12 text-[#ECFCCB] hover:bg-[#BEF264]/20 disabled:opacity-40"
                    >
                      Save
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-medium text-slate-300">Workflow Progression</div>
                  <div className="flex flex-wrap gap-1.5">
                    {(['open', 'triage', 'contained', 'closed'] as IncidentStatus[]).map((st) => (
                      <button
                        key={st}
                        type="button"
                        disabled={!canWrite || selected.status === 'closed' || selected.status === st}
                        onClick={() => handleStatusClick(selected, st)}
                        className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors capitalize whitespace-nowrap ${
                          selected.status === st
                            ? 'bg-[#BEF264]/18 border-[#BEF264]/45 text-[#ECFCCB] font-semibold'
                            : 'bg-white/[0.05] border-white/12 text-slate-300 hover:bg-white/[0.1] hover:text-white'
                        } disabled:opacity-40`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-medium text-slate-300">
                  Linked Alerts ({selected.linkedAlertIds.length})
                </div>
                {selected.linkedAlertIds.length === 0 ? (
                  <p className="text-xs text-slate-400">No alerts linked to this case yet.</p>
                ) : (
                  <div className="space-y-2">
                    {alerts
                      .filter((a) => selected.linkedAlertIds.includes(a.id))
                      .map((a) => (
                        <div
                          key={a.id}
                          className="soc-subpanel rounded-md p-3 flex items-center justify-between gap-3 text-xs"
                        >
                          <div>
                            <div className="font-medium text-slate-100">{a.title}</div>
                            <div className="font-mono text-[11px] text-slate-400 mt-0.5">
                              {a.sourceIp} → {a.destinationIp}:{a.destinationPort} ({a.category})
                            </div>
                          </div>
                          <SeverityIndicator severity={a.severity} />
                        </div>
                      ))}
                  </div>
                )}
              </div>

              {/* Analyst Investigation Notes & Timeline */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="soc-subpanel rounded-md p-3.5 space-y-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-slate-200">
                    <MessageSquarePlus className="w-3.5 h-3.5 text-[#D9F99D]" aria-hidden="true" />
                    Investigation Notes ({selected.notes?.length ?? 0})
                  </div>
                  <div className="space-y-1.5 max-h-36 overflow-y-auto text-xs">
                    {(!selected.notes || selected.notes.length === 0) ? (
                      <p className="text-slate-400">No notes yet.</p>
                    ) : (
                      selected.notes.map((n) => (
                        <div key={n.id} className="border-b border-white/[0.08] pb-1.5 last:border-b-0">
                          <div className="font-mono text-[10px] text-[#D9F99D] font-medium">
                            {n.author} · {n.createdAt.slice(11, 19)} UTC
                          </div>
                          <div className="text-slate-300">{n.text}</div>
                        </div>
                      ))
                    )}
                  </div>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      disabled={!canWrite || selected.status === 'closed'}
                      value={noteInput}
                      onChange={(e) => setNoteInput(e.target.value)}
                      placeholder="Log analyst finding..."
                      aria-label="Add incident note"
                      className="flex-1 px-2.5 py-1 text-xs rounded-lg soc-input disabled:opacity-50"
                    />
                    <button
                      type="button"
                      disabled={!canWrite || selected.status === 'closed' || !noteInput.trim()}
                      onClick={() => {
                        void onUpdateIncident(selected, { noteText: noteInput.trim() });
                        setNoteInput('');
                      }}
                      className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-[#818CF8]/85 hover:bg-[#818CF8] text-white disabled:opacity-40 transition-colors"
                    >
                      Add
                    </button>
                  </div>
                </div>

                <div className="soc-subpanel rounded-md p-3.5 space-y-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-slate-200">
                    <Clock className="w-3.5 h-3.5 text-[#818CF8]" aria-hidden="true" />
                    Incident Timeline ({selected.timeline?.length ?? 0})
                  </div>
                  <div className="space-y-1.5 max-h-44 overflow-y-auto text-xs">
                    {(!selected.timeline || selected.timeline.length === 0) ? (
                      <p className="text-[#94A3B8]">No timeline milestones yet.</p>
                    ) : (
                      selected.timeline.map((ev) => (
                        <div key={ev.id} className="border-b border-white/[0.08] pb-1.5 last:border-b-0">
                          <div className="font-mono text-[10px] text-[#818CF8] font-medium">
                            {ev.timestamp.slice(0, 19).replace('T', ' ')} · {ev.actor}
                          </div>
                          <div className="text-slate-300">{ev.action}</div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>

              {/* Resolution Summary */}
              <div className="soc-subpanel rounded-md p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <label htmlFor="case-resolution" className="text-xs font-medium text-slate-200">
                    Resolution Summary
                  </label>
                  <button
                    type="button"
                    disabled={!canWrite || selected.status === 'closed'}
                    onClick={() =>
                      void onUpdateIncident(selected, {
                        resolutionSummary: resolutionInput.trim(),
                      })
                    }
                    className="px-2.5 py-1 text-xs font-medium rounded-lg border border-[#34D399]/35 bg-[#34D399]/12 text-emerald-200 hover:bg-[#34D399]/22 disabled:opacity-40 transition-colors"
                  >
                    Save Summary
                  </button>
                </div>
                <textarea
                  id="case-resolution"
                  rows={2}
                  disabled={!canWrite || selected.status === 'closed'}
                  value={resolutionInput}
                  onChange={(e) => setResolutionInput(e.target.value)}
                  placeholder="Document final root cause and remediation steps..."
                  className="w-full px-2.5 py-1.5 text-xs rounded-lg soc-input disabled:opacity-50"
                />
              </div>
            </>
          )}
        </section>
      </div>

      <ConfirmDialog
        open={Boolean(pendingCloseIncident)}
        title="Close Incident Case"
        description={
          pendingCloseIncident
            ? `Close "${pendingCloseIncident.title}"? Once closed, non-admin analysts cannot modify this incident case.`
            : ''
        }
        confirmLabel="Close Incident"
        tone="warning"
        onCancel={() => setPendingCloseIncident(null)}
        onConfirm={() => {
          if (pendingCloseIncident) {
            void onUpdateIncident(pendingCloseIncident, { status: 'closed' });
            setPendingCloseIncident(null);
          }
        }}
      />
    </div>
  );
}
