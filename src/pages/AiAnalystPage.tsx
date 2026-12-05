import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Bot,
  CheckCircle2,
  Copy,
  Cpu,
  FileText,
  Loader2,
  RotateCcw,
  Send,
  ShieldAlert,
} from 'lucide-react';
import type {
  AiAnalysisRequest,
  AiAnalysisResponse,
  AiChatTurn,
  PcapAnalysisJob,
  PcapFinding,
  SecurityAlert,
  SecurityIncident,
  ToastMessage,
} from '../types/sentinel.ts';
import { invokeAiAnalyst } from '../services/apiClient.ts';
import { buildAiEvidenceFromPcapJob } from '../utils/pcapAnalysisContract.ts';

interface AiAnalystPageProps {
  orgId: string;
  actorUid: string;
  alerts: SecurityAlert[];
  incidents: SecurityIncident[];
  pcapJobs: PcapAnalysisJob[];
  initialAlertId?: string | null;
  initialIncidentId?: string | null;
  initialPcapJob?: PcapAnalysisJob | null;
  initialPcapFinding?: PcapFinding | null;
  realSensorCount: number;
  onNotify?: (variant: ToastMessage['variant'], title: string, description?: string) => void;
}

const PRESET_PROMPTS: Array<{
  label: string;
  action: AiAnalysisRequest['action'];
  question: string;
}> = [
  {
    label: 'Explain Alert',
    action: 'explain_event',
    question:
      'Explain the observed indicators in this alert, distinguish verified evidence from AI hypotheses, and outline safe verification checks.',
  },
  {
    label: 'Incident Brief',
    action: 'summarize_incident',
    question:
      'Summarize the linked incident evidence and timeline without extrapolating unverified IPs or events.',
  },
  {
    label: 'MITRE Mapping',
    action: 'map_mitre',
    question:
      'Map the observed indicators in the attached telemetry to MITRE ATT&CK techniques and explain the rationale.',
  },
  {
    label: 'Executive Report',
    action: 'generate_report',
    question:
      'Generate a structured executive and technical incident report grounded strictly in the attached telemetry.',
  },
];

interface ConversationExchange {
  id: string;
  question: string;
  action: AiAnalysisRequest['action'];
  response: AiAnalysisResponse;
}

export function AiAnalystPage({
  orgId,
  actorUid,
  alerts,
  incidents,
  pcapJobs,
  initialAlertId,
  initialIncidentId,
  initialPcapJob,
  initialPcapFinding,
  realSensorCount,
  onNotify,
}: AiAnalystPageProps) {
  const [action, setAction] = useState<AiAnalysisRequest['action']>(
    initialPcapJob
      ? 'generate_report'
      : initialIncidentId
        ? 'summarize_incident'
        : 'explain_event'
  );
  const [selectedAlertId, setSelectedAlertId] = useState<string>(
    initialPcapJob ? '' : initialAlertId ?? alerts[0]?.id ?? ''
  );
  const [selectedIncidentId, setSelectedIncidentId] = useState<string>(
    initialPcapJob ? '' : initialIncidentId ?? incidents[0]?.id ?? ''
  );
  const [selectedPcapId, setSelectedPcapId] = useState<string>(
    initialPcapJob?.id ?? pcapJobs[0]?.id ?? ''
  );
  const [focusedPcapFinding, setFocusedPcapFinding] = useState<PcapFinding | null>(
    initialPcapFinding ?? null
  );
  const [question, setQuestion] = useState(() =>
    initialPcapJob
      ? initialPcapFinding
        ? `Investigate PCAP finding ${initialPcapFinding.findingId} (${initialPcapFinding.attackCategory}: ${initialPcapFinding.sourceIp} -> ${initialPcapFinding.destinationIp}) in "${initialPcapJob.fileName}". Provide executive summary, attack explanation, evidence interpretation, potential impact, MITRE ATT&CK mapping, investigation steps, and an incident report grounded strictly in the attached capture evidence.`
        : `Analyze the PCAP capture "${initialPcapJob.fileName}" (${initialPcapJob.findingsCount ?? initialPcapJob.findings?.length ?? 0} findings). Provide executive summary, attack explanation, evidence interpretation, potential impact, MITRE ATT&CK mapping, recommended investigation steps, and an incident report without inventing unverified indicators.`
      : PRESET_PROMPTS[0].question
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exchanges, setExchanges] = useState<ConversationExchange[]>([]);

  useEffect(() => {
    if (initialAlertId) {
      setSelectedAlertId(initialAlertId);
      setAction('explain_event');
    }
  }, [initialAlertId]);

  useEffect(() => {
    if (initialIncidentId) {
      setSelectedIncidentId(initialIncidentId);
      setAction('summarize_incident');
    }
  }, [initialIncidentId]);

  useEffect(() => {
    if (initialPcapJob) {
      setSelectedPcapId(initialPcapJob.id);
      setFocusedPcapFinding(initialPcapFinding ?? null);
      setSelectedAlertId('');
      setSelectedIncidentId('');
      setAction('generate_report');
      setQuestion(
        initialPcapFinding
          ? `Investigate PCAP finding ${initialPcapFinding.findingId} (${initialPcapFinding.attackCategory}: ${initialPcapFinding.sourceIp} -> ${initialPcapFinding.destinationIp}) in "${initialPcapJob.fileName}". Provide executive summary, attack explanation, evidence interpretation, potential impact, MITRE ATT&CK mapping, investigation steps, and an incident report grounded strictly in the attached capture evidence.`
          : `Analyze the PCAP capture "${initialPcapJob.fileName}" (${initialPcapJob.findingsCount ?? initialPcapJob.findings?.length ?? 0} findings). Provide executive summary, attack explanation, evidence interpretation, potential impact, MITRE ATT&CK mapping, recommended investigation steps, and an incident report without inventing unverified indicators.`
      );
    }
  }, [initialPcapJob, initialPcapFinding]);

  const allPcapCandidates = initialPcapJob && !pcapJobs.some((j) => j.id === initialPcapJob.id)
    ? [initialPcapJob, ...pcapJobs]
    : pcapJobs;

  const selectedAlert = alerts.find((a) => a.id === selectedAlertId) ?? null;
  const selectedIncident = incidents.find((i) => i.id === selectedIncidentId) ?? null;
  const selectedPcap = allPcapCandidates.find((p) => p.id === selectedPcapId) ?? null;
  const latestResult = exchanges[exchanges.length - 1]?.response ?? null;

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (question.trim().length < 3) return;
    setLoading(true);
    setError(null);

    const history: AiChatTurn[] = exchanges.flatMap((ex) => [
      { role: 'analyst', content: ex.question, timestamp: ex.response.generatedAt },
      { role: 'assistant', content: ex.response.executiveSummary, timestamp: ex.response.generatedAt },
    ]);

    const pcapContext = selectedPcap
      ? buildAiEvidenceFromPcapJob(selectedPcap, focusedPcapFinding)
      : null;

    try {
      const response = await invokeAiAnalyst(
        {
          action,
          question: question.trim(),
          conversationHistory: history.slice(-8),
          evidenceContext: {
            alerts: selectedAlert ? [selectedAlert] : selectedPcap ? [] : alerts.slice(0, 3),
            incident: selectedIncident,
            pcapJob: pcapContext?.pcapJob ?? null,
            pcapFinding: pcapContext?.pcapFinding ?? null,
            isDemoContext: selectedPcap ? Boolean(selectedPcap.isTestFixture) : realSensorCount === 0,
          },
        },
        orgId,
        actorUid
      );
      setExchanges((prev) => [
        ...prev,
        {
          id: `turn-${Date.now().toString(36)}`,
          question: question.trim(),
          action,
          response,
        },
      ]);
      onNotify?.('success', 'AI investigation complete', `Response generated via ${response.model}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI Security Analyst request failed.';
      setError(msg);
      onNotify?.('error', 'AI Security Analyst error', msg);
    } finally {
      setLoading(false);
    }
  };

  const formatMarkdownReport = (res: AiAnalysisResponse): string => {
    const observed = Array.isArray(res.observedFacts) ? res.observedFacts : [];
    const engineFindings = Array.isArray(res.detectionEngineFindings)
      ? res.detectionEngineFindings
      : [];
    const hypotheses = Array.isArray(res.hypotheses) ? res.hypotheses : [];
    const steps = Array.isArray(res.investigationSteps) ? res.investigationSteps : [];
    const mitre = Array.isArray(res.mitreMappings) ? res.mitreMappings : [];
    const limitations = Array.isArray(res.dataLimitations) ? res.dataLimitations : [];

    const lines = [
      '# SentinelAI Security Investigation Report',
      `Generated: ${res.generatedAt}`,
      `Model: ${res.model}`,
      '',
      '## Executive Summary',
      res.executiveSummary,
      '',
      ...(res.attackExplanation ? ['## Attack Explanation', res.attackExplanation, ''] : []),
      ...(res.potentialImpact ? ['## Potential Impact', res.potentialImpact, ''] : []),
      '## Observed Evidence (Verified)',
      ...observed.map((f) => `- ${f}`),
      '',
      '## Detection Engine Findings',
      ...engineFindings.map((f) => `- ${f}`),
      '',
      '## AI-Generated Interpretations (Hypotheses)',
      ...hypotheses.map((h) => `- ${h}`),
      '',
      '## Recommended Investigation Steps',
      ...steps.map((s, i) => `${i + 1}. ${s}`),
      '',
      '## MITRE ATT&CK Mapping',
      ...mitre.map(
        (m) => `- **${m.techniqueId} (${m.tactic}) — ${m.name}**: ${m.rationale}`
      ),
      '',
      ...(res.incidentReport ? ['## Formal Incident Report', res.incidentReport, ''] : []),
      '## Data Limitations',
      ...limitations.map((d) => `- ${d}`),
    ];
    return lines.join('\n');
  };

  const handleDownloadAiReport = () => {
    if (!latestResult) return;
    const blob = new Blob([formatMarkdownReport(latestResult)], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sentinelai-investigation-${Date.now()}.md`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify?.('success', 'AI investigation report downloaded');
  };

  const handleCopyReport = async () => {
    if (!latestResult) return;
    try {
      await navigator.clipboard.writeText(formatMarkdownReport(latestResult));
      onNotify?.('success', 'Report copied to clipboard');
    } catch {
      onNotify?.('error', 'Clipboard copy failed', 'Browser blocked clipboard access.');
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
      {/* Grounded Evidence Dock & Query Controls */}
      <section className="xl:col-span-4 soc-panel-violet rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="w-7 h-7 rounded-lg bg-[#818CF8]/18 border border-[#818CF8]/35 flex items-center justify-center shrink-0">
              <Bot className="w-4 h-4 text-[#818CF8]" aria-hidden="true" />
            </span>
            <h2 className="font-display text-sm font-semibold text-[#F1F5F9]">
              Evidence Context &amp; Prompt
            </h2>
          </div>
          {exchanges.length > 0 && (
            <button
              type="button"
              onClick={() => setExchanges([])}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-[#94A3B8] hover:text-[#BEF264] transition-colors"
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
              New Thread
            </button>
          )}
        </div>

        <p className="text-xs text-slate-300 leading-relaxed">
          Executed via server-side <code className="text-[#818CF8] font-medium">POST /api/ai/analyze</code>.
          Separates verified telemetry, detection engine signals, AI hypotheses, and safe verification actions.
        </p>

        <div className="space-y-1.5">
          <div className="text-[11px] font-medium text-[#94A3B8]">Quick Investigation Prompts</div>
          <div className="flex flex-wrap gap-1.5">
            {PRESET_PROMPTS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  setAction(preset.action);
                  setQuestion(preset.question);
                }}
                className="px-2.5 py-1 text-[11px] font-medium rounded-lg border border-white/12 bg-slate-800/45 text-slate-200 hover:text-indigo-100 hover:border-[#818CF8]/50 hover:bg-[#818CF8]/16 transition-colors duration-150 whitespace-nowrap"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleAnalyze} className="space-y-3.5">
          <div>
            <label htmlFor="ai-action" className="block text-xs font-medium text-slate-300 mb-1">
              Investigation Task
            </label>
            <select
              id="ai-action"
              value={action}
              onChange={(e) => setAction(e.target.value as AiAnalysisRequest['action'])}
              className="w-full px-3 py-2 text-xs rounded-lg soc-input"
            >
              <option value="explain_event">Explain Security Event &amp; Classification</option>
              <option value="summarize_incident">Summarize Incident Evidence</option>
              <option value="map_mitre">Map Evidence to MITRE ATT&amp;CK</option>
              <option value="generate_report">Generate Full Incident Report</option>
            </select>
          </div>

          <div>
            <label htmlFor="ai-alert-select" className="block text-xs font-medium text-slate-300 mb-1">
              Alert Evidence Context
            </label>
            <select
              id="ai-alert-select"
              value={selectedAlertId}
              onChange={(e) => setSelectedAlertId(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-lg soc-input"
            >
              <option value="">Top 3 Recent Alerts</option>
              {alerts.map((a) => (
                <option key={a.id} value={a.id}>
                  [{a.severity.toUpperCase()}] {a.title} ({a.sourceIp})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="ai-incident-select" className="block text-xs font-medium text-slate-300 mb-1">
              Incident Context (Optional)
            </label>
            <select
              id="ai-incident-select"
              value={selectedIncidentId}
              onChange={(e) => setSelectedIncidentId(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-lg soc-input"
            >
              <option value="">None</option>
              {incidents.map((inc) => (
                <option key={inc.id} value={inc.id}>
                  [{inc.status.toUpperCase()}] {inc.title}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="ai-pcap-select" className="block text-xs font-medium text-slate-300 mb-1">
              PCAP Capture Context (Optional)
            </label>
            <select
              id="ai-pcap-select"
              value={selectedPcapId}
              onChange={(e) => {
                setSelectedPcapId(e.target.value);
                setFocusedPcapFinding(null);
              }}
              className="w-full px-3 py-2 text-xs rounded-lg soc-input"
            >
              <option value="">None</option>
              {allPcapCandidates.map((job) => (
                <option key={job.id} value={job.id}>
                  {job.isTestFixture ? '[TEST FIXTURE] ' : ''}
                  {job.fileName} ({job.findingsCount ?? job.findings?.length ?? 0} findings)
                </option>
              ))}
            </select>
          </div>

          {selectedPcap && (
            <div className="rounded-lg border border-[#818CF8]/35 bg-[#818CF8]/12 p-3 text-[11px] space-y-1">
              <div className="font-semibold text-indigo-200">
                Attached PCAP Analysis Snapshot
                {selectedPcap.isTestFixture ? ' (TEST FIXTURE)' : ''}
              </div>
              <div className="font-mono text-[#F1F5F9] truncate">{selectedPcap.fileName}</div>
              <div className="text-slate-300">
                Findings: {selectedPcap.findingsCount ?? selectedPcap.findings?.length ?? 0} · Packets:{' '}
                {selectedPcap.trafficSummary?.totalPackets?.toLocaleString() ?? 'Unavailable'}
              </div>
              {focusedPcapFinding && (
                <div className="text-[#BEF264] font-mono font-medium truncate">
                  Focused Finding: {focusedPcapFinding.findingId} ({focusedPcapFinding.attackCategory})
                </div>
              )}
            </div>
          )}

          {selectedAlert && (
            <div className="rounded-lg soc-subpanel p-3 text-[11px] space-y-1">
              <div className="font-semibold text-[#818CF8]">Attached Evidence Snapshot</div>
              <div className="font-mono text-slate-200 truncate">
                {selectedAlert.sourceIp} → {selectedAlert.destinationIp}:{selectedAlert.destinationPort} ({selectedAlert.protocol})
              </div>
              <div className="text-[#94A3B8]">
                Class: {selectedAlert.category} · Method: {selectedAlert.detectionMethod ?? 'Signature'}
              </div>
            </div>
          )}

          <div>
            <label htmlFor="ai-question" className="block text-xs font-medium text-slate-300 mb-1">
              Analyst Question or Follow-Up
            </label>
            <textarea
              id="ai-question"
              rows={3}
              required
              minLength={3}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-lg soc-input"
            />
          </div>

          {realSensorCount === 0 && (
            <div className="text-[11px] text-amber-200 bg-[#F59E0B]/12 border border-[#F59E0B]/30 rounded-lg p-2.5">
              Context Notice: Analyzing labeled DEMO DATA because 0 real sensors are connected.
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold rounded-full soc-btn-lime disabled:opacity-50 whitespace-nowrap"
          >
            {loading ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                Analyzing Evidence...
              </>
            ) : (
              <>
                <Send className="w-3.5 h-3.5" aria-hidden="true" />
                {exchanges.length > 0 ? 'Send Follow-Up Analysis' : 'Run Grounded AI Analysis'}
              </>
            )}
          </button>
        </form>
      </section>

      {/* Multi-Turn Structured Conversational Investigation Panel */}
      <section className="xl:col-span-8 soc-panel rounded-xl p-5 space-y-5 flex flex-col">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-4">
          <div>
            <h3 className="font-display text-sm font-semibold text-[#F1F5F9]">
              AI Security Analyst Thread ({exchanges.length} turn{exchanges.length === 1 ? '' : 's'})
            </h3>
            <p className="text-xs text-[#94A3B8] mt-0.5">
              Multi-turn grounded SOC investigation separating verified evidence from hypotheses
            </p>
          </div>
          {latestResult && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleCopyReport()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-white/12 bg-slate-800/45 text-slate-200 hover:bg-slate-800/75 hover:text-white whitespace-nowrap transition-colors duration-150"
              >
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                Copy
              </button>
              <button
                type="button"
                onClick={handleDownloadAiReport}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-white/12 bg-slate-800/45 text-slate-200 hover:bg-slate-800/75 hover:text-white whitespace-nowrap transition-colors duration-150"
              >
                <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                Download Report (.md)
              </button>
            </div>
          )}
        </div>

        {error && (
          <div role="alert" className="bg-[#F87171]/12 border border-[#F87171]/35 rounded-lg p-4 flex items-start gap-3 text-xs text-red-200">
            <AlertCircle className="w-4 h-4 text-[#F87171] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1">
              <div className="font-semibold text-red-100">AI Analysis Unavailable</div>
              <p>{error}</p>
            </div>
          </div>
        )}

        {loading && (
          <div className="py-8 px-6 border border-[#818CF8]/35 rounded-lg soc-subpanel space-y-3">
            <div className="flex items-center gap-2.5 text-xs font-medium text-indigo-200">
              <Loader2 className="w-4 h-4 animate-spin shrink-0 text-[#818CF8]" aria-hidden="true" />
              Evaluating attached telemetry with Gemini Security Analyst...
            </div>
            <div className="space-y-2">
              <div className="h-2.5 w-3/4 bg-white/[0.08] rounded" />
              <div className="h-2.5 w-full bg-white/[0.05] rounded" />
            </div>
          </div>
        )}

        {exchanges.length === 0 && !error && !loading && (
          <div className="py-16 text-center space-y-2 rounded-lg soc-subpanel">
            <ShieldAlert className="w-7 h-7 text-[#818CF8] mx-auto" aria-hidden="true" />
            <p className="text-xs font-medium text-[#F1F5F9]">Ready for grounded SOC investigation</p>
            <p className="text-xs text-[#94A3B8] max-w-md mx-auto">
              Select an alert or incident context and submit a query. Follow-up questions retain prior investigation context without fabricating unverified telemetry.
            </p>
          </div>
        )}

        {exchanges.length > 0 && (
          <div className="space-y-6">
            {exchanges.map((ex, turnIndex) => {
              const res = ex.response;
              const findings =
                res.detectionEngineFindings && res.detectionEngineFindings.length > 0
                  ? res.detectionEngineFindings
                  : [res.classificationExplanation];

              return (
                <div key={ex.id} className="space-y-4 border-b border-white/[0.08] pb-6 last:border-b-0">
                  {/* Analyst Prompt Bubble */}
                  <div className="rounded-lg border border-[#818CF8]/35 bg-[#818CF8]/[0.09] p-3.5 text-xs">
                    <div className="flex items-center justify-between text-[11px] font-mono text-indigo-200 font-medium mb-1">
                      <span>Turn {turnIndex + 1} · SOC Analyst Query</span>
                      <span>{ex.action}</span>
                    </div>
                    <p className="text-[#F1F5F9]">{ex.question}</p>
                  </div>

                  {/* Executive Summary */}
                  <div className="soc-subpanel rounded-lg p-4 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[#F1F5F9]">Executive Summary</span>
                      <span className="font-mono text-[10px] text-[#94A3B8]">{res.model}</span>
                    </div>
                    <p className="text-slate-300 leading-relaxed">{res.executiveSummary}</p>
                  </div>

                  {(res.attackExplanation || res.potentialImpact) && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                      {res.attackExplanation && (
                        <div className="soc-subpanel rounded-lg p-4 space-y-1.5">
                          <div className="font-semibold text-[#818CF8]">Attack Explanation</div>
                          <p className="text-slate-300 leading-relaxed">{res.attackExplanation}</p>
                        </div>
                      )}
                      {res.potentialImpact && (
                        <div className="soc-subpanel rounded-lg p-4 space-y-1.5">
                          <div className="font-semibold text-[#F59E0B]">Potential Impact</div>
                          <p className="text-slate-300 leading-relaxed">{res.potentialImpact}</p>
                        </div>
                      )}
                    </div>
                  )}

                  {/* 4 Explicit Separation Cards */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                    <div className="soc-subpanel border-[#34D399]/30 rounded-lg p-4 space-y-2">
                      <div className="flex items-center gap-1.5 font-semibold text-[#34D399]">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        Observed Evidence (Verified)
                      </div>
                      <ul className="space-y-1.5 text-slate-300 list-disc pl-4">
                        {res.observedFacts.map((fact, idx) => (
                          <li key={idx}>{fact}</li>
                        ))}
                      </ul>
                    </div>

                    <div className="soc-subpanel border-[#818CF8]/30 rounded-lg p-4 space-y-2">
                      <div className="flex items-center gap-1.5 font-semibold text-[#818CF8]">
                        <Cpu className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        Detection Engine Findings
                      </div>
                      <ul className="space-y-1.5 text-slate-300 list-disc pl-4">
                        {findings.map((finding, idx) => (
                          <li key={idx}>{finding}</li>
                        ))}
                      </ul>
                    </div>

                    <div className="soc-subpanel border-[#F59E0B]/30 rounded-lg p-4 space-y-2">
                      <div className="font-semibold text-[#F59E0B]">
                        AI-Generated Interpretations (Hypotheses)
                      </div>
                      <ul className="space-y-1.5 text-slate-300 list-disc pl-4">
                        {res.hypotheses.map((hyp, idx) => (
                          <li key={idx}>{hyp}</li>
                        ))}
                      </ul>
                    </div>

                    <div className="soc-subpanel border-[#BEF264]/30 rounded-lg p-4 space-y-2">
                      <div className="font-semibold text-[#BEF264]">
                        Recommended Investigation Steps
                      </div>
                      <ol className="space-y-1.5 text-slate-300 list-decimal pl-4">
                        {res.investigationSteps.map((step, idx) => (
                          <li key={idx}>{step}</li>
                        ))}
                      </ol>
                    </div>
                  </div>

                  {res.mitreMappings.length > 0 && (
                    <div className="soc-subpanel rounded-lg p-4 space-y-2 text-xs">
                      <div className="font-semibold text-[#F1F5F9]">Mapped MITRE ATT&amp;CK Techniques</div>
                      <div className="divide-y divide-white/[0.08]">
                        {res.mitreMappings.map((m) => (
                          <div key={m.techniqueId} className="py-2 first:pt-0 last:pb-0">
                            <div className="font-mono text-[#818CF8] font-medium">
                              {m.techniqueId} · {m.tactic} — {m.name}
                            </div>
                            <p className="text-slate-300 mt-0.5">{m.rationale}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {res.incidentReport && (
                    <div className="soc-subpanel rounded-lg p-4 space-y-1.5 text-xs">
                      <div className="font-semibold text-[#F1F5F9]">Incident Report</div>
                      <p className="text-slate-300 leading-relaxed whitespace-pre-wrap">
                        {res.incidentReport}
                      </p>
                    </div>
                  )}

                  {res.dataLimitations.length > 0 && (
                    <div className="soc-subpanel rounded-lg p-3 text-[11px] text-[#94A3B8] space-y-1">
                      <div className="font-semibold text-slate-200">Data Limitations &amp; Scope</div>
                      <ul className="list-disc pl-4 space-y-0.5">
                        {res.dataLimitations.map((lim, idx) => (
                          <li key={idx}>{lim}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
