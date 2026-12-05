import { useEffect, useMemo, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  Clock,
  FileSearch,
  MessageSquarePlus,
  Search,
  UserCheck,
} from 'lucide-react';
import { SeverityIndicator, StatusText } from '../components/SeverityLabel.tsx';
import type {
  IncidentStatus,
  PcapAnalysisJob,
  SecurityAlert,
  SecurityIncident,
  ToastMessage,
} from '../types/sentinel.ts';
import { formatBytes } from '../utils/pcapValidator.ts';

interface InvestigationsPageProps {
  incidents: SecurityIncident[];
  alerts: SecurityAlert[];
  pcapJobs: PcapAnalysisJob[];
  canWrite: boolean;
  actorName: string;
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

export function InvestigationsPage({
  incidents,
  alerts,
  pcapJobs,
  canWrite,
  actorName,
  onUpdateIncident,
  onAnalyzeIncidentWithAi,
  onNotify,
}: InvestigationsPageProps) {
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string>(incidents[0]?.id ?? '');
  const [noteDraft, setNoteDraft] = useState('');
  const [assigneeDraft, setAssigneeDraft] = useState('');
  const [resolutionDraft, setResolutionDraft] = useState('');

  const filteredIncidents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return incidents.filter((inc) => {
      if (!q) return true;
      return (
        inc.title.toLowerCase().includes(q) ||
        inc.description.toLowerCase().includes(q) ||
        inc.id.toLowerCase().includes(q) ||
        (inc.assigneeUid?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [incidents, search]);

  const activeCase =
    filteredIncidents.find((i) => i.id === selectedId) ?? filteredIncidents[0] ?? null;

  useEffect(() => {
    setAssigneeDraft(activeCase?.assigneeUid ?? '');
    setResolutionDraft(activeCase?.resolutionSummary ?? '');
  }, [activeCase?.id, activeCase?.assigneeUid, activeCase?.resolutionSummary]);

  const linkedAlerts = useMemo(() => {
    if (!activeCase) return [];
    return alerts.filter((a) => activeCase.linkedAlertIds.includes(a.id));
  }, [activeCase, alerts]);

  const handleSelectCase = (inc: SecurityIncident) => {
    setSelectedId(inc.id);
    setAssigneeDraft(inc.assigneeUid ?? '');
    setResolutionDraft(inc.resolutionSummary ?? '');
  };

  const handleAddNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCase || !noteDraft.trim()) return;
    void onUpdateIncident(activeCase, { noteText: noteDraft.trim() });
    setNoteDraft('');
  };

  const handleSaveAssignee = () => {
    if (!activeCase) return;
    void onUpdateIncident(activeCase, { assigneeUid: assigneeDraft.trim() || 'Unassigned' });
  };

  const handleSaveResolution = () => {
    if (!activeCase) return;
    if (!resolutionDraft.trim()) {
      onNotify?.('warning', 'Resolution summary is empty');
      return;
    }
    void onUpdateIncident(activeCase, { resolutionSummary: resolutionDraft.trim() });
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
      {/* Active Investigation Cases List */}
      <section className="xl:col-span-4 soc-panel rounded-xl p-4 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileSearch className="w-4 h-4 text-[#D9F99D]" aria-hidden="true" />
            <h2 className="font-display text-sm font-semibold text-slate-100">
              Active Investigations ({filteredIncidents.length})
            </h2>
          </div>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-3 top-2.5" aria-hidden="true" />
          <input
            type="text"
            aria-label="Filter investigation cases"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter cases, assignees, IDs..."
            className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg soc-input"
          />
        </div>

        <div className="divide-y divide-white/[0.07] max-h-[600px] overflow-y-auto">
          {filteredIncidents.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#94A3B8]">
              No investigation cases match your query.
            </div>
          ) : (
            filteredIncidents.map((inc) => {
              const selected = activeCase?.id === inc.id;
              return (
                <button
                  key={inc.id}
                  type="button"
                  onClick={() => handleSelectCase(inc)}
                  className={`w-full text-left py-3 px-2.5 rounded-md transition-colors duration-150 space-y-1.5 ${
                    selected
                      ? 'bg-[#BEF264]/[0.10] border border-[#BEF264]/35'
                      : 'hover:bg-slate-800/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <SeverityIndicator severity={inc.severity} />
                    <StatusText status={inc.status} />
                  </div>
                  <div className="text-xs font-medium text-slate-100">{inc.title}</div>
                  <div className="text-[11px] font-mono text-slate-400 flex items-center justify-between">
                    <span>{inc.assigneeUid || 'Unassigned'}</span>
                    <span>{inc.linkedAlertIds.length} alerts</span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </section>

      {/* Case Evidence & Investigation Workbench */}
      <section className="xl:col-span-8 soc-panel-violet rounded-xl p-5 space-y-5">
        {!activeCase ? (
          <div className="py-16 text-center text-xs text-slate-400">
            Select an investigation case from the left queue or escalate an alert to begin.
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/[0.08] pb-4">
              <div className="space-y-1 flex-1 min-w-[260px]">
                <div className="flex flex-wrap items-center gap-2.5 text-xs">
                  <SeverityIndicator severity={activeCase.severity} />
                  <span className="text-slate-600" aria-hidden="true">·</span>
                  <StatusText status={activeCase.status} />
                  <span className="text-slate-600" aria-hidden="true">·</span>
                  <span className="font-mono text-slate-400">{activeCase.id}</span>
                  <span className="text-slate-600" aria-hidden="true">·</span>
                  <span className="text-amber-300 font-medium text-[11px]">
                    {activeCase.isDemo ? 'DEMO DATA' : 'LIVE CASE'}
                  </span>
                </div>
                <h3 className="font-display text-base font-semibold text-white">
                  {activeCase.title}
                </h3>
                <p className="text-xs text-slate-300 leading-relaxed">{activeCase.description}</p>
              </div>

              <button
                type="button"
                onClick={() => onAnalyzeIncidentWithAi(activeCase)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-full soc-btn-lime transition-all shrink-0"
              >
                <Bot className="w-3.5 h-3.5" aria-hidden="true" />
                Open in AI Analyst
              </button>
            </div>

            {/* Assignee + Status Controls */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-lg soc-subpanel p-3.5 space-y-2">
                <label htmlFor="inv-assignee" className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
                  <UserCheck className="w-3.5 h-3.5 text-[#D9F99D]" aria-hidden="true" />
                  Assigned Analyst / Queue
                </label>
                <div className="flex gap-2">
                  <input
                    id="inv-assignee"
                    type="text"
                    disabled={!canWrite || activeCase.status === 'closed'}
                    value={assigneeDraft}
                    onChange={(e) => setAssigneeDraft(e.target.value)}
                    placeholder="e.g., SOC Tier-2 Lead"
                    className="flex-1 px-2.5 py-1.5 text-xs rounded-lg soc-input disabled:opacity-50"
                  />
                  <button
                    type="button"
                    disabled={!canWrite || activeCase.status === 'closed'}
                    onClick={handleSaveAssignee}
                    className="px-3 py-1.5 text-xs font-medium rounded-lg border border-[#BEF264]/35 bg-[#BEF264]/12 text-[#ECFCCB] hover:bg-[#BEF264]/20 disabled:opacity-40"
                  >
                    Assign
                  </button>
                </div>
              </div>

              <div className="rounded-lg soc-subpanel p-3.5 space-y-2">
                <div className="text-xs font-medium text-slate-300">Case Stage</div>
                <div className="flex flex-wrap gap-1.5">
                  {(['open', 'triage', 'contained', 'closed'] as IncidentStatus[]).map((st) => (
                    <button
                      key={st}
                      type="button"
                      disabled={!canWrite || activeCase.status === 'closed' || activeCase.status === st}
                      onClick={() => void onUpdateIncident(activeCase, { status: st })}
                      className={`px-2.5 py-1 text-xs rounded-lg border capitalize transition-colors ${
                        activeCase.status === st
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

            {/* Linked Alert Evidence & PCAP Artifacts */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="rounded-lg soc-subpanel p-4 space-y-2.5">
                <div className="text-xs font-semibold text-slate-200">
                  Linked Alert Evidence ({linkedAlerts.length})
                </div>
                {linkedAlerts.length === 0 ? (
                  <p className="text-xs text-slate-400">No alerts attached to this case yet.</p>
                ) : (
                  <div className="space-y-2 max-h-44 overflow-y-auto">
                    {linkedAlerts.map((a) => (
                      <div key={a.id} className="rounded border border-white/[0.08] bg-white/[0.03] p-2.5 text-xs space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-slate-100 truncate">{a.title}</span>
                          <SeverityIndicator severity={a.severity} />
                        </div>
                        <div className="font-mono text-[11px] text-slate-400">
                          {a.sourceIp} → {a.destinationIp}:{a.destinationPort} ({a.category})
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-lg soc-subpanel p-4 space-y-2.5">
                <div className="text-xs font-semibold text-slate-200">
                  Submitted PCAP Artifacts ({pcapJobs.length})
                </div>
                {pcapJobs.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    No PCAP captures attached in this session. Upload captures in PCAP Analyzer.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-44 overflow-y-auto">
                    {pcapJobs.slice(0, 4).map((job) => (
                      <div key={job.id} className="rounded border border-white/[0.08] bg-white/[0.03] p-2.5 text-xs space-y-1">
                        <div className="font-mono font-medium text-slate-100 truncate">{job.fileName}</div>
                        <div className="text-[11px] font-mono text-slate-400">
                          {formatBytes(job.fileSizeBytes)} · SHA-256: {job.sha256.slice(0, 14)}… · {job.status}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Analyst Notes & Audit Timeline */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="rounded-lg soc-subpanel p-4 space-y-3">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                  <MessageSquarePlus className="w-3.5 h-3.5 text-[#D9F99D]" aria-hidden="true" />
                  Investigation Notes ({activeCase.notes?.length ?? 0})
                </div>

                <div className="space-y-2 max-h-44 overflow-y-auto">
                  {(!activeCase.notes || activeCase.notes.length === 0) ? (
                    <p className="text-xs text-slate-400">No analyst notes logged yet.</p>
                  ) : (
                    activeCase.notes.map((n) => (
                      <div key={n.id} className="rounded border border-white/[0.08] bg-white/[0.03] p-2.5 text-xs space-y-1">
                        <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono">
                          <span className="text-[#D9F99D] font-medium">{n.author}</span>
                          <span>{n.createdAt.slice(0, 19).replace('T', ' ')}</span>
                        </div>
                        <p className="text-slate-300">{n.text}</p>
                      </div>
                    ))
                  )}
                </div>

                <form onSubmit={handleAddNote} className="flex gap-2">
                  <input
                    type="text"
                    disabled={!canWrite || activeCase.status === 'closed'}
                    value={noteDraft}
                    onChange={(e) => setNoteDraft(e.target.value)}
                    placeholder={`Add investigation note as ${actorName}...`}
                    aria-label="New investigation note"
                    className="flex-1 px-2.5 py-1.5 text-xs rounded-lg soc-input disabled:opacity-50"
                  />
                  <button
                    type="submit"
                    disabled={!canWrite || activeCase.status === 'closed' || !noteDraft.trim()}
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#818CF8]/85 hover:bg-[#818CF8] text-white disabled:opacity-40 transition-colors"
                  >
                    Log Note
                  </button>
                </form>
              </div>

              <div className="rounded-lg soc-subpanel p-4 space-y-3">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                  <Clock className="w-3.5 h-3.5 text-[#818CF8]" aria-hidden="true" />
                  Case Timeline ({activeCase.timeline?.length ?? 0})
                </div>

                <div className="space-y-2 max-h-56 overflow-y-auto">
                  {(!activeCase.timeline || activeCase.timeline.length === 0) ? (
                    <p className="text-xs text-[#94A3B8]">No timeline milestones recorded yet.</p>
                  ) : (
                    activeCase.timeline.map((ev) => (
                      <div key={ev.id} className="border-b border-white/[0.08] pb-2 last:border-b-0 text-xs space-y-0.5">
                        <div className="flex items-center justify-between text-[11px] font-mono text-[#94A3B8]">
                          <span className="text-[#818CF8] font-medium">{ev.actor}</span>
                          <span>{ev.timestamp.slice(0, 19).replace('T', ' ')}</span>
                        </div>
                        <div className="text-slate-300">{ev.action}</div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            {/* Resolution Summary */}
            <div className="rounded-lg soc-subpanel p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <label htmlFor="inv-resolution" className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />
                  Resolution &amp; Containment Summary
                </label>
                <button
                  type="button"
                  disabled={!canWrite || activeCase.status === 'closed'}
                  onClick={handleSaveResolution}
                  className="px-3 py-1 text-xs font-medium rounded-lg border border-[#34D399]/35 bg-[#34D399]/12 text-emerald-200 hover:bg-[#34D399]/22 disabled:opacity-40 transition-colors"
                >
                  Save Summary
                </button>
              </div>
              <textarea
                id="inv-resolution"
                rows={2}
                disabled={!canWrite || activeCase.status === 'closed'}
                value={resolutionDraft}
                onChange={(e) => setResolutionDraft(e.target.value)}
                placeholder="Document verified root cause, containment controls applied, and follow-up verification checks..."
                className="w-full px-3 py-2 text-xs rounded-lg soc-input disabled:opacity-50"
              />
            </div>
          </>
        )}
      </section>
    </div>
  );
}
