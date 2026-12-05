import { useState } from 'react';
import { Download, Eye, FileSpreadsheet, FileText } from 'lucide-react';
import type {
  PcapAnalysisJob,
  SecurityAlert,
  SecurityIncident,
  ToastMessage,
} from '../types/sentinel.ts';
import { formatBytes } from '../utils/pcapValidator.ts';
import { alertsToCsv, buildIncidentMarkdownReport } from '../utils/securityLogic.ts';

interface ReportsPageProps {
  orgId: string;
  alerts: SecurityAlert[];
  incidents: SecurityIncident[];
  pcapJobs: PcapAnalysisJob[];
  realSensorCount: number;
  onNotify?: (variant: ToastMessage['variant'], title: string, description?: string) => void;
}

export function ReportsPage({
  orgId,
  alerts,
  incidents,
  pcapJobs,
  realSensorCount,
  onNotify,
}: ReportsPageProps) {
  const [previewTitle, setPreviewTitle] = useState<string | null>(null);
  const [previewContent, setPreviewContent] = useState<string>('');

  const triggerDownload = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    onNotify?.('success', 'Report downloaded', filename);
  };

  const handleExportAlertsCsv = () => {
    const csv = alertsToCsv(alerts);
    triggerDownload(csv, `sentinelai-alerts-${orgId}.csv`, 'text/csv;charset=utf-8');
  };

  const handleExportFullJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      organizationId: orgId,
      dataOrigin: realSensorCount === 0 ? 'DEMO DATA (0 Real Sensors Connected)' : 'LIVE TELEMETRY',
      summary: {
        totalAlerts: alerts.length,
        totalIncidents: incidents.length,
        totalPcapJobs: pcapJobs.length,
      },
      alerts,
      incidents,
      pcapJobs,
    };
    triggerDownload(
      JSON.stringify(payload, null, 2),
      `sentinelai-soc-export-${orgId}.json`,
      'application/json'
    );
  };

  const handleExportIncidentBrief = (inc: SecurityIncident) => {
    const linked = alerts.filter((a) => inc.linkedAlertIds.includes(a.id));
    const md = buildIncidentMarkdownReport(inc, linked);
    triggerDownload(md, `${inc.id}-executive-report.md`, 'text/markdown;charset=utf-8');
  };

  const handlePreviewIncidentBrief = (inc: SecurityIncident) => {
    const linked = alerts.filter((a) => inc.linkedAlertIds.includes(a.id));
    setPreviewTitle(`Preview: ${inc.id}-executive-report.md`);
    setPreviewContent(buildIncidentMarkdownReport(inc, linked));
  };

  const handleExportPcapReport = (job: PcapAnalysisJob) => {
    if (job.status !== 'completed') return;
    triggerDownload(
      JSON.stringify(
        {
          reportType: 'SentinelAI PCAP Forensics Report',
          generatedAt: new Date().toISOString(),
          job,
        },
        null,
        2
      ),
      `${job.fileName}-sentinelai-report.json`,
      'application/json'
    );
  };

  return (
    <div className="space-y-6">
      <section className="soc-panel rounded-xl p-5 space-y-4">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-100">
            Security Operations Reporting &amp; Exports
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Generate formula-safe CSV alert logs, Markdown incident briefs, and organization-scoped JSON evidence bundles.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="soc-subpanel soc-card-interactive rounded-lg p-4 flex items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-medium text-[#F1F5F9]">
                <FileSpreadsheet className="w-4 h-4 text-[#BEF264]" aria-hidden="true" />
                Alert Queue CSV Export
              </div>
              <p className="text-xs text-[#94A3B8]">
                {alerts.length} alert record(s) with explicit DEMO/LIVE origin column.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setPreviewTitle(`Preview: sentinelai-alerts-${orgId}.csv`);
                  setPreviewContent(alertsToCsv(alerts));
                }}
                className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium rounded-lg border border-white/12 bg-slate-800/45 text-slate-200 hover:bg-slate-800/75 hover:text-white whitespace-nowrap transition-colors"
              >
                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                Preview
              </button>
              <button
                type="button"
                onClick={handleExportAlertsCsv}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg soc-btn-lime whitespace-nowrap transition-all"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                Export CSV
              </button>
            </div>
          </div>

          <div className="soc-subpanel soc-card-interactive rounded-lg p-4 flex items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-medium text-[#F1F5F9]">
                <FileText className="w-4 h-4 text-[#818CF8]" aria-hidden="true" />
                Workspace JSON Snapshot
              </div>
              <p className="text-xs text-[#94A3B8]">
                Complete archive of alerts, incidents, and PCAP verification jobs.
              </p>
            </div>
            <button
              type="button"
              onClick={handleExportFullJson}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-white/12 bg-slate-800/45 text-slate-200 hover:bg-slate-800/75 hover:text-white whitespace-nowrap shrink-0 transition-colors"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Export JSON
            </button>
          </div>
        </div>
      </section>

      {previewTitle && (
        <section className="soc-panel-lime rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-[#BEF264] font-mono">{previewTitle}</h3>
            <button
              type="button"
              onClick={() => setPreviewTitle(null)}
              className="text-xs font-medium text-[#94A3B8] hover:text-white"
            >
              Close Preview
            </button>
          </div>
          <pre className="max-h-64 overflow-auto p-3.5 rounded-lg soc-subpanel text-[11px] font-mono text-slate-300 whitespace-pre-wrap">
            {previewContent}
          </pre>
        </section>
      )}

      <section className="soc-panel rounded-xl p-5 space-y-4">
        <h3 className="font-display text-sm font-semibold text-[#F1F5F9]">Incident Markdown Briefs</h3>
        {incidents.length === 0 ? (
          <p className="text-xs text-[#94A3B8]">No incident cases available to export.</p>
        ) : (
          <div className="divide-y divide-white/[0.07]">
            {incidents.map((inc) => (
              <div key={inc.id} className="py-3 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="text-xs font-medium text-[#F1F5F9]">{inc.title}</div>
                  <div className="text-[11px] text-[#94A3B8] font-mono mt-0.5">
                    {inc.id} · {inc.severity.toUpperCase()} · {inc.isDemo ? 'DEMO DATA' : 'LIVE'}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handlePreviewIncidentBrief(inc)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-white/12 bg-slate-800/45 text-slate-200 hover:bg-slate-800/75 hover:text-white whitespace-nowrap transition-colors"
                  >
                    <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                    Preview
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportIncidentBrief(inc)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-white/12 bg-slate-800/45 text-slate-200 hover:bg-slate-800/75 hover:text-white whitespace-nowrap transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    Download .md
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="soc-panel rounded-xl p-5 space-y-4">
        <h3 className="font-display text-sm font-semibold text-[#F1F5F9]">PCAP ML Forensics Reports</h3>
        {pcapJobs.length === 0 ? (
          <p className="text-xs text-[#94A3B8]">
            No PCAP submissions recorded yet. Upload a capture in the PCAP Analyzer.
          </p>
        ) : (
          <div className="divide-y divide-white/[0.07]">
            {pcapJobs.map((job) => (
              <div key={job.id} className="py-3 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="text-xs font-mono font-medium text-[#F1F5F9]">{job.fileName}</div>
                  <div className="text-[11px] text-[#94A3B8] font-mono mt-0.5">
                    {formatBytes(job.fileSizeBytes)} · SHA-256: {job.sha256.slice(0, 16)}… ·{' '}
                    {job.status === 'completed' ? 'ML Analysis Completed' : 'Detection Engine Disconnected'}
                  </div>
                </div>
                {job.status === 'completed' ? (
                  <button
                    type="button"
                    onClick={() => handleExportPcapReport(job)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-white/12 bg-slate-800/45 text-slate-200 hover:bg-slate-800/75 hover:text-white whitespace-nowrap shrink-0 transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    Download JSON
                  </button>
                ) : (
                  <span className="text-xs font-medium text-[#F59E0B] whitespace-nowrap">
                    Report unavailable (ML not run)
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
