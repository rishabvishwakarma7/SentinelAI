import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpDown,
  Bot,
  CheckCircle2,
  Clock,
  Cpu,
  Download,
  ExternalLink,
  FileUp,
  Filter,
  FlaskConical,
  History,
  Info,
  Loader2,
  Network,
  RefreshCw,
  Search,
  ServerOff,
  ShieldAlert,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { PcapProtocolBreakdownChart } from '../components/charts/SocCharts.tsx';
import { SeverityIndicator } from '../components/SeverityLabel.tsx';
import { buildTestFixtureJob } from '../data/pcapTestFixtures.ts';
import { fetchPcapAnalysisDetails, uploadPcapForAnalysis } from '../services/apiClient.ts';
import type {
  MlServiceHealth,
  PcapAnalysisConfig,
  PcapAnalysisJob,
  PcapFinding,
  PcapWorkflowState,
  SeverityLevel,
  ToastMessage,
  UserRole,
} from '../types/sentinel.ts';
import {
  buildIpDrilldownDetails,
  computeHighestSeverity,
  DEFAULT_PCAP_ANALYSIS_CONFIG,
  deriveWorkflowStateFromJob,
  filterAndSortTimeline,
  filterFindings,
  isDuplicatePcapSubmission,
} from '../utils/pcapAnalysisContract.ts';
import {
  buildPcapFileFingerprint,
  formatBytes,
  getConfiguredMaxPcapBytes,
  validatePcapBuffer,
} from '../utils/pcapValidator.ts';
import { formatBytesCompact } from '../utils/securityLogic.ts';

interface PcapAnalyzerPageProps {
  orgId: string;
  actorUid: string;
  userRole: UserRole;
  canWrite: boolean;
  mlHealth: MlServiceHealth | null;
  jobs: PcapAnalysisJob[];
  onJobCreated: (job: PcapAnalysisJob) => void;
  onInvestigateWithAi: (job: PcapAnalysisJob, finding?: PcapFinding | null) => void;
  onNotify?: (variant: ToastMessage['variant'], title: string, description?: string) => void;
}

const WORKFLOW_BADGE_MAP: Record<
  PcapWorkflowState,
  { label: string; className: string }
> = {
  IDLE: {
    label: 'IDLE',
    className: 'border-white/15 bg-white/[0.06] text-slate-300',
  },
  VALIDATING: {
    label: 'VALIDATING',
    className: 'border-sky-400/35 bg-sky-500/15 text-sky-300',
  },
  UPLOADING: {
    label: 'UPLOADING',
    className: 'border-[#BEF264]/45 bg-[#BEF264]/15 text-[#D9F99D]',
  },
  PROCESSING: {
    label: 'PROCESSING',
    className: 'border-indigo-400/40 bg-indigo-500/15 text-indigo-300',
  },
  COMPLETED: {
    label: 'COMPLETED',
    className: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300',
  },
  FAILED: {
    label: 'FAILED',
    className: 'border-red-400/40 bg-red-500/15 text-red-300',
  },
  ENGINE_DISCONNECTED: {
    label: 'ENGINE DISCONNECTED',
    className: 'border-amber-400/40 bg-amber-500/15 text-amber-300',
  },
};

export function PcapAnalyzerPage({
  orgId,
  actorUid,
  userRole,
  canWrite,
  mlHealth,
  jobs,
  onJobCreated,
  onInvestigateWithAi,
  onNotify,
}: PcapAnalyzerPageProps) {
  const maxPcapBytes = useMemo(() => getConfiguredMaxPcapBytes(), []);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const uploadSectionRef = useRef<HTMLElement | null>(null);
  const abortUploadRef = useRef<(() => void) | null>(null);

  // Upload & validation state
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedFingerprint, setSelectedFingerprint] = useState<string | null>(null);
  const [inFlightFingerprint, setInFlightFingerprint] = useState<string | null>(null);
  const [allowDuplicateResubmit, setAllowDuplicateResubmit] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [validationMeta, setValidationMeta] = useState<{
    format: 'pcap' | 'pcapng';
    endianness?: string;
    sanitizedName: string;
    size: number;
  } | null>(null);

  // Analysis pipeline state
  const [workflowState, setWorkflowState] = useState<PcapWorkflowState>('IDLE');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [apiError, setApiError] = useState<string | null>(null);
  const [showUploadPanel, setShowUploadPanel] = useState(true);
  const [showConfigPanel, setShowConfigPanel] = useState(false);
  const [analysisConfig, setAnalysisConfig] = useState<PcapAnalysisConfig>({
    ...DEFAULT_PCAP_ANALYSIS_CONFIG,
  });
  const [sourceLabel, setSourceLabel] = useState('');
  const [analystNotes, setAnalystNotes] = useState('');

  // Active displayed analysis & history reopening state
  const [activeJob, setActiveJob] = useState<PcapAnalysisJob | null>(jobs[0] ?? null);
  const [reopeningId, setReopeningId] = useState<string | null>(null);
  const [historyError, setHistoryError] = useState<string | null>(null);

  // Results exploration filters
  const [selectedIp, setSelectedIp] = useState<string | null>(null);
  const [findingSearch, setFindingSearch] = useState('');
  const [findingSeverityFilter, setFindingSeverityFilter] = useState<SeverityLevel | 'all'>('all');
  const [findingCategoryFilter, setFindingCategoryFilter] = useState<string>('all');
  const [timelineSearch, setTimelineSearch] = useState('');
  const [timelineSeverityFilter, setTimelineSeverityFilter] = useState<SeverityLevel | 'all'>('all');
  const [timelineProtocolFilter, setTimelineProtocolFilter] = useState<string>('all');
  const [timelineCategoryFilter, setTimelineCategoryFilter] = useState<string>('all');
  const [timelineSortField, setTimelineSortField] = useState<'timestamp' | 'severity' | 'category'>(
    'timestamp'
  );
  const [timelineSortDirection, setTimelineSortDirection] = useState<'asc' | 'desc'>('desc');

  useEffect(() => {
    if (!activeJob && jobs.length > 0) {
      setActiveJob(jobs[0]);
      setWorkflowState(deriveWorkflowStateFromJob(jobs[0]));
    }
  }, [jobs, activeJob]);

  const effectiveWorkflowBadge =
    workflowState === 'VALIDATING' ||
    workflowState === 'UPLOADING' ||
    workflowState === 'PROCESSING'
      ? workflowState
      : activeJob
        ? deriveWorkflowStateFromJob(activeJob)
        : workflowState;

  const duplicateCheck = useMemo(() => {
    if (!selectedFile || !selectedFingerprint) return { duplicate: false };
    return isDuplicatePcapSubmission(
      selectedFile.name,
      selectedFile.size,
      inFlightFingerprint,
      selectedFingerprint,
      jobs
    );
  }, [selectedFile, selectedFingerprint, inFlightFingerprint, jobs]);

  const resetFileSelection = () => {
    if (abortUploadRef.current) {
      abortUploadRef.current();
      abortUploadRef.current = null;
    }
    setSelectedFile(null);
    setSelectedFingerprint(null);
    setValidationMeta(null);
    setValidationError(null);
    setApiError(null);
    setUploadProgress(0);
    setAllowDuplicateResubmit(false);
    setWorkflowState(activeJob ? deriveWorkflowStateFromJob(activeJob) : 'IDLE');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleFilePicked = async (file: File | null) => {
    setValidationError(null);
    setApiError(null);
    setValidationMeta(null);
    setSelectedFile(null);
    setSelectedFingerprint(null);
    setAllowDuplicateResubmit(false);

    if (!file) {
      setWorkflowState(activeJob ? deriveWorkflowStateFromJob(activeJob) : 'IDLE');
      return;
    }

    setWorkflowState('VALIDATING');
    try {
      // Read ONLY the first 64 bytes for magic-header verification (never load/parse full PCAP in browser)
      const headerSlice = file.slice(0, 64);
      const buffer = new Uint8Array(await headerSlice.arrayBuffer());
      const result = validatePcapBuffer(buffer, file.name, maxPcapBytes, file.size);

      if (!result.valid) {
        const msg = result.error ?? 'Invalid PCAP capture file.';
        setValidationError(msg);
        setWorkflowState('FAILED');
        onNotify?.('error', 'PCAP validation failed', msg);
        return;
      }

      const fp = buildPcapFileFingerprint(file.name, file.size, file.lastModified);
      setSelectedFile(file);
      setSelectedFingerprint(fp);
      setValidationMeta({
        format: result.format ?? 'pcap',
        endianness: result.endianness,
        sanitizedName: result.sanitizedFileName,
        size: file.size,
      });
      setWorkflowState('IDLE');
    } catch {
      setValidationError('Unable to inspect capture file header in browser.');
      setWorkflowState('FAILED');
      onNotify?.('error', 'File read error', 'Unable to inspect capture file header.');
    }
  };

  const handleUploadAndAnalyze = async () => {
    if (!selectedFile || !selectedFingerprint) return;
    if (!canWrite) {
      onNotify?.('error', 'Read-only role', 'Viewer role cannot submit PCAP captures.');
      return;
    }
    if (duplicateCheck.duplicate && !allowDuplicateResubmit) {
      setApiError(duplicateCheck.reason ?? 'Duplicate capture submission blocked.');
      onNotify?.('warning', 'Duplicate submission prevented', duplicateCheck.reason);
      return;
    }

    setWorkflowState('UPLOADING');
    setUploadProgress(0);
    setApiError(null);
    setInFlightFingerprint(selectedFingerprint);

    try {
      const result = await uploadPcapForAnalysis({
        file: selectedFile,
        orgId,
        actorUid,
        actorRole: userRole,
        analysisConfig,
        metadata: {
          sourceLabel: sourceLabel.trim() || undefined,
          notes: analystNotes.trim() || undefined,
        },
        onProgress: (pct) => setUploadProgress(pct),
        onUploadComplete: () => setWorkflowState('PROCESSING'),
        onRegisterAbort: (abortFn) => {
          abortUploadRef.current = abortFn;
        },
      });

      abortUploadRef.current = null;
      const nextState = deriveWorkflowStateFromJob(result);
      setWorkflowState(nextState);
      setActiveJob(result);
      setSelectedIp(null);
      onJobCreated(result);

      if (nextState === 'COMPLETED') {
        onNotify?.(
          'success',
          'PCAP analysis completed',
          `${result.fileName} · ${result.findingsCount ?? 0} finding(s) detected`
        );
        setSelectedFile(null);
        setValidationMeta(null);
        setSelectedFingerprint(null);
        if (fileInputRef.current) fileInputRef.current.value = '';
      } else if (nextState === 'ENGINE_DISCONNECTED') {
        onNotify?.(
          'warning',
          'Detection Engine Disconnected',
          'PCAP headers validated, but ML analysis requires the external Python FastAPI service.'
        );
      } else if (nextState === 'FAILED') {
        setApiError(result.error ?? 'Detection engine failed to process the capture.');
        onNotify?.('error', 'PCAP analysis failed', result.error);
      }
    } catch (err) {
      abortUploadRef.current = null;
      const msg = err instanceof Error ? err.message : 'PCAP upload failed.';
      if (msg.toLowerCase().includes('cancelled')) {
        setWorkflowState(activeJob ? deriveWorkflowStateFromJob(activeJob) : 'IDLE');
        onNotify?.('info', 'Upload cancelled', 'Capture submission was aborted before completion.');
      } else {
        setApiError(msg);
        setWorkflowState('FAILED');
        onNotify?.('error', 'PCAP submission failed', msg);
      }
    } finally {
      setInFlightFingerprint(null);
    }
  };

  const handleOpenHistoryJob = async (job: PcapAnalysisJob) => {
    setHistoryError(null);
    setSelectedIp(null);

    if (
      job.isTestFixture ||
      job.trafficSummary !== undefined ||
      job.findings !== undefined ||
      job.status === 'ml_disconnected'
    ) {
      setActiveJob(job);
      setWorkflowState(deriveWorkflowStateFromJob(job));
      return;
    }

    const targetId = job.analysisId ?? job.id;
    setReopeningId(targetId);
    const res = await fetchPcapAnalysisDetails(targetId, orgId, actorUid);
    setReopeningId(null);

    if (res.available && res.job) {
      setActiveJob(res.job);
      setWorkflowState(deriveWorkflowStateFromJob(res.job));
      onNotify?.('success', 'Loaded analysis details', job.fileName);
    } else {
      setActiveJob(job);
      setWorkflowState(deriveWorkflowStateFromJob(job));
      const msg = res.error ?? 'Analysis details unavailable from backend.';
      setHistoryError(msg);
      onNotify?.('warning', 'Detailed results unavailable', msg);
    }
  };

  const handleDownloadReport = (job: PcapAnalysisJob) => {
    if (deriveWorkflowStateFromJob(job) !== 'COMPLETED') return;
    const reportPayload = {
      reportType: 'SentinelAI PCAP Forensics Report',
      generatedAt: new Date().toISOString(),
      isTestFixture: Boolean(job.isTestFixture),
      job,
    };
    const blob = new Blob([JSON.stringify(reportPayload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${job.fileName}-sentinelai-report.json`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify?.('success', 'Forensics report downloaded', `${job.fileName}-sentinelai-report.json`);
  };

  const handleLoadFixturePreview = (variant: 'full' | 'partial') => {
    const fixture = buildTestFixtureJob(variant, orgId, actorUid);
    setActiveJob(fixture);
    setSelectedIp(null);
    setHistoryError(null);
    setWorkflowState('COMPLETED');
    onNotify?.(
      'info',
      'Loaded Contract Test Fixture',
      variant === 'full'
        ? 'Showing TEST FIXTURE ONLY (simulated backend contract response).'
        : 'Showing TEST FIXTURE ONLY (partial/missing fields graceful handling).'
    );
  };

  const isUploadingOrProcessing = workflowState === 'UPLOADING' || workflowState === 'PROCESSING';
  const activeState = activeJob ? deriveWorkflowStateFromJob(activeJob) : 'IDLE';
  const isCompletedReport = activeState === 'COMPLETED';

  const findingCategories = useMemo(() => {
    const set = new Set<string>();
    for (const f of activeJob?.findings ?? []) {
      set.add(f.attackCategory);
    }
    return Array.from(set);
  }, [activeJob?.findings]);

  const timelineCategories = useMemo(() => {
    const set = new Set<string>();
    for (const t of activeJob?.timeline ?? []) {
      set.add(t.eventCategory);
    }
    return Array.from(set);
  }, [activeJob?.timeline]);

  const filteredFindings = useMemo(() => {
    return filterFindings(activeJob?.findings ?? [], {
      search: findingSearch,
      severity: findingSeverityFilter,
      category: findingCategoryFilter,
    });
  }, [activeJob?.findings, findingSearch, findingSeverityFilter, findingCategoryFilter]);

  const filteredTimeline = useMemo(() => {
    return filterAndSortTimeline(activeJob?.timeline ?? [], {
      search: timelineSearch,
      severity: timelineSeverityFilter,
      category: timelineCategoryFilter,
      protocol: timelineProtocolFilter,
      sortField: timelineSortField,
      sortDirection: timelineSortDirection,
    });
  }, [
    activeJob?.timeline,
    timelineSearch,
    timelineSeverityFilter,
    timelineCategoryFilter,
    timelineProtocolFilter,
    timelineSortField,
    timelineSortDirection,
  ]);

  const ipDrilldown = useMemo(() => {
    if (!selectedIp || !activeJob) return null;
    return buildIpDrilldownDetails(selectedIp, activeJob);
  }, [selectedIp, activeJob]);

  const trafficSummary = activeJob?.trafficSummary;
  const badgeInfo = WORKFLOW_BADGE_MAP[effectiveWorkflowBadge];

  return (
    <div className="space-y-6">
      {/* Section 1: Workspace Header */}
      <section className="soc-panel rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="font-display text-lg font-semibold text-slate-100">
                Network Traffic Analyzer
              </h2>
              <span
                data-testid="pcap-workflow-state"
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[11px] font-mono font-semibold rounded border ${badgeInfo.className}`}
              >
                {(workflowState === 'UPLOADING' ||
                  workflowState === 'PROCESSING' ||
                  workflowState === 'VALIDATING') && (
                  <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                )}
                {badgeInfo.label}
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Analyze packet captures and identify suspicious network behavior.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div
              data-testid="pcap-engine-status"
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-medium ${
                mlHealth?.connected
                  ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-300'
                  : 'border-amber-400/35 bg-amber-500/15 text-amber-300'
              }`}
            >
              {mlHealth?.connected ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300 shrink-0" aria-hidden="true" />
              ) : (
                <ServerOff className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
              )}
              <span>
                {mlHealth?.connected
                  ? `Detection Engine Connected (${mlHealth.serviceUrl})`
                  : 'Detection Engine Disconnected'}
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                setShowUploadPanel(true);
                uploadSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
              }}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold rounded-full soc-btn-lime transition-all whitespace-nowrap"
            >
              <FileUp className="w-3.5 h-3.5" aria-hidden="true" />
              Upload new PCAP
            </button>
          </div>
        </div>

        {/* Section 3: Explicit Disconnected Engine Notice (Never Fabricates Results) */}
        {!mlHealth?.connected && (
          <div
            role="status"
            className="rounded-xl border border-amber-400/30 bg-amber-500/[0.08] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
          >
            <div className="flex items-start gap-2.5 text-amber-100">
              <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <div className="font-semibold text-amber-200">
                  Detection Engine Disconnected — PCAP analysis cannot currently be performed.
                </div>
                <p className="text-[11px] text-amber-100/80 mt-0.5">
                  Client &amp; server capture validation (.pcap / .pcapng magic headers, size limit, SHA-256) remains active,
                  but ML flow classification and packet dissection require the external FastAPI engine ({mlHealth?.serviceUrl ?? 'http://localhost:8000'}).
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 max-w-full">
              <button
                type="button"
                onClick={() => handleLoadFixturePreview('full')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded-lg border border-white/15 bg-white/[0.06] text-slate-200 hover:text-[#D9F99D] hover:border-[#BEF264]/45 hover:bg-white/[0.1] whitespace-nowrap transition-colors"
              >
                <FlaskConical className="w-3 h-3" aria-hidden="true" />
                Preview Contract Fixture (Test Data)
              </button>
              <button
                type="button"
                onClick={() => handleLoadFixturePreview('partial')}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-lg border border-white/15 bg-white/[0.06] text-slate-300 hover:text-white hover:bg-white/[0.1] whitespace-nowrap transition-colors"
              >
                Test Missing Fields
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Section 2: File Upload & Pipeline Submission */}
      {showUploadPanel && (
        <section ref={uploadSectionRef} className="soc-panel rounded-xl p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-100">
                Capture Upload &amp; Pipeline Configuration
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Supports <code className="text-slate-200 font-medium">.pcap</code> and{' '}
                <code className="text-slate-200 font-medium">.pcapng</code> captures up to{' '}
                <span className="font-mono text-slate-200 font-medium">{formatBytes(maxPcapBytes)}</span>. Submitted securely via{' '}
                <code className="text-[#D9F99D] font-medium">POST /api/v1/analyze/pcap</code>.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowConfigPanel((v) => !v)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-white/12 bg-white/[0.05] text-slate-200 hover:text-[#D9F99D] hover:bg-white/[0.1] whitespace-nowrap transition-colors"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                {showConfigPanel ? 'Hide Analysis Config' : 'Analysis Config'}
              </button>
              {activeJob && (
                <button
                  type="button"
                  onClick={() => setShowUploadPanel(false)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-slate-400 hover:text-white"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                  Collapse
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Drag & Drop Target */}
            <div className="lg:col-span-7 space-y-3">
              <div
                onDragEnter={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (!isDragging) setIsDragging(true);
                }}
                onDragLeave={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  void handleFilePicked(e.dataTransfer.files?.[0] ?? null);
                }}
                className={`border border-dashed rounded-xl p-6 text-center space-y-3 transition-colors ${
                  isDragging
                    ? 'border-[#BEF264]/70 bg-[#BEF264]/[0.08]'
                    : 'border-white/15 bg-white/[0.03] hover:border-[#BEF264]/45'
                }`}
              >
                <FileUp className="w-7 h-7 text-[#D9F99D] mx-auto" aria-hidden="true" />
                <div className="space-y-1">
                  <p className="text-xs text-slate-100 font-medium">
                    {isDragging
                      ? 'Release capture file to validate magic header'
                      : 'Drag & drop a .pcap or .pcapng capture here, or browse'}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Browser checks only the 64-byte magic header; full packets are never parsed client-side.
                  </p>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pcap,.pcapng,.cap"
                  aria-label="Select PCAP file"
                  className="hidden"
                  onChange={(e) => void handleFilePicked(e.target.files?.[0] ?? null)}
                />
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    disabled={isUploadingOrProcessing}
                    onClick={() => fileInputRef.current?.click()}
                    className="px-4 py-2 text-xs font-medium rounded-lg border border-white/15 bg-white/[0.06] text-slate-100 hover:bg-white/[0.12] transition-colors disabled:opacity-40 whitespace-nowrap"
                  >
                    Browse Capture File
                  </button>
                  {(selectedFile || validationError) && (
                    <button
                      type="button"
                      onClick={resetFileSelection}
                      className="px-3 py-2 text-xs font-medium rounded-lg border border-white/15 bg-white/[0.05] text-slate-300 hover:text-red-300 hover:border-red-400/45 transition-colors whitespace-nowrap"
                    >
                      {isUploadingOrProcessing ? 'Cancel Upload' : 'Cancel Selection'}
                    </button>
                  )}
                </div>
              </div>

              {validationError && (
                <div
                  role="alert"
                  className="bg-red-500/12 border border-red-400/35 rounded-lg p-3 flex items-start gap-2.5 text-xs text-red-200"
                >
                  <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{validationError}</span>
                </div>
              )}

              {apiError && (
                <div
                  role="alert"
                  className="bg-red-500/12 border border-red-400/35 rounded-lg p-3 flex items-start gap-2.5 text-xs text-red-200"
                >
                  <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{apiError}</span>
                </div>
              )}
            </div>

            {/* Selected File Summary, Config & Submit Controls */}
            <div className="lg:col-span-5 flex flex-col justify-between space-y-3 soc-subpanel rounded-xl p-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-100">Submission Queue</span>
                  {validationMeta && (
                    <span className="text-[11px] font-mono text-emerald-300 font-semibold uppercase">
                      {validationMeta.format}
                      {validationMeta.endianness ? ` (${validationMeta.endianness})` : ''}
                    </span>
                  )}
                </div>

                {!validationMeta ? (
                  <div className="py-5 text-center text-xs text-slate-400 border border-white/[0.08] rounded-lg bg-white/[0.02]">
                    No capture file staged. Select a valid <code className="text-slate-200 font-medium">.pcap</code> or{' '}
                    <code className="text-slate-200 font-medium">.pcapng</code> file.
                  </div>
                ) : (
                  <div className="rounded-lg border border-emerald-400/35 bg-emerald-500/12 p-3 space-y-1.5 text-xs">
                    <div className="flex items-center gap-1.5 text-emerald-300 font-medium">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-300" aria-hidden="true" />
                      Header Validated
                    </div>
                    <div className="font-mono text-slate-100 truncate" title={validationMeta.sanitizedName}>
                      {validationMeta.sanitizedName}
                    </div>
                    <div className="font-mono tabular-nums text-[11px] text-slate-300">
                      Size: {formatBytes(validationMeta.size)}
                    </div>
                  </div>
                )}

                {duplicateCheck.duplicate && (
                  <div className="rounded-lg border border-amber-400/35 bg-amber-500/12 p-3 text-xs space-y-2">
                    <div className="font-semibold text-amber-200">Duplicate Submission Guard</div>
                    <p className="text-[11px] text-amber-100/85">{duplicateCheck.reason}</p>
                    {!inFlightFingerprint && (
                      <label className="flex items-center gap-2 text-[11px] text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={allowDuplicateResubmit}
                          onChange={(e) => setAllowDuplicateResubmit(e.target.checked)}
                          className="rounded border-white/20 accent-[#BEF264]"
                        />
                        Force re-analysis of identical capture
                      </label>
                    )}
                  </div>
                )}

                {showConfigPanel && (
                  <div className="rounded-lg border border-white/10 bg-white/[0.03] p-3 space-y-2.5 text-xs">
                    <div className="font-semibold text-slate-200 text-[11px] uppercase tracking-wider">
                      Detection Pipeline Parameters
                    </div>
                    <label className="flex items-center justify-between gap-2 text-slate-300 cursor-pointer">
                      <span>Deep Packet Inspection</span>
                      <input
                        type="checkbox"
                        checked={analysisConfig.deepPacketInspection}
                        onChange={(e) =>
                          setAnalysisConfig((c) => ({ ...c, deepPacketInspection: e.target.checked }))
                        }
                        className="accent-[#BEF264]"
                      />
                    </label>
                    <label className="flex items-center justify-between gap-2 text-slate-300 cursor-pointer">
                      <span>Behavioral Anomaly Detection</span>
                      <input
                        type="checkbox"
                        checked={analysisConfig.behavioralAnomalyDetection}
                        onChange={(e) =>
                          setAnalysisConfig((c) => ({
                            ...c,
                            behavioralAnomalyDetection: e.target.checked,
                          }))
                        }
                        className="accent-[#BEF264]"
                      />
                    </label>
                    <label className="flex items-center justify-between gap-2 text-slate-300 cursor-pointer">
                      <span>Suspicious DNS Activity</span>
                      <input
                        type="checkbox"
                        checked={analysisConfig.dnsSuspiciousActivityDetection}
                        onChange={(e) =>
                          setAnalysisConfig((c) => ({
                            ...c,
                            dnsSuspiciousActivityDetection: e.target.checked,
                          }))
                        }
                        className="accent-[#BEF264]"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] text-slate-400">
                        Min Confidence Threshold: {analysisConfig.confidenceThreshold}%
                      </span>
                      <input
                        type="range"
                        min={20}
                        max={95}
                        step={5}
                        value={analysisConfig.confidenceThreshold}
                        onChange={(e) =>
                          setAnalysisConfig((c) => ({
                            ...c,
                            confidenceThreshold: Number(e.target.value),
                          }))
                        }
                        className="w-full accent-[#BEF264]"
                      />
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                      <input
                        type="text"
                        value={sourceLabel}
                        onChange={(e) => setSourceLabel(e.target.value)}
                        placeholder="Capture sensor / segment"
                        aria-label="Capture source label"
                        className="px-2.5 py-1.5 text-[11px] rounded-lg soc-input"
                      />
                      <input
                        type="text"
                        value={analystNotes}
                        onChange={(e) => setAnalystNotes(e.target.value)}
                        placeholder="Optional case / ticket note"
                        aria-label="Optional analysis metadata note"
                        className="px-2.5 py-1.5 text-[11px] rounded-lg soc-input"
                      />
                    </div>
                  </div>
                )}

                {isUploadingOrProcessing && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs text-slate-300">
                      <span className="inline-flex items-center gap-1.5">
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#BEF264]" aria-hidden="true" />
                        {workflowState === 'PROCESSING'
                          ? 'Dispatched — awaiting FastAPI analysis...'
                          : 'Uploading capture multipart payload...'}
                      </span>
                      <span className="font-mono tabular-nums">{uploadProgress}%</span>
                    </div>
                    <div className="h-2 w-full bg-white/[0.06] border border-white/10 rounded overflow-hidden">
                      <div
                        className="h-full bg-[#BEF264] transition-all duration-150"
                        style={{ width: `${uploadProgress}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="space-y-2 pt-2">
                {!canWrite && (
                  <p className="text-[11px] font-medium text-amber-300">
                    Read-only viewer role cannot submit PCAP files.
                  </p>
                )}
                <button
                  type="button"
                  disabled={
                    !selectedFile ||
                    !canWrite ||
                    isUploadingOrProcessing ||
                    (duplicateCheck.duplicate && !allowDuplicateResubmit)
                  }
                  onClick={() => void handleUploadAndAnalyze()}
                  className="w-full py-2.5 px-4 text-xs font-semibold rounded-lg soc-btn-lime transition-all disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
                >
                  {isUploadingOrProcessing
                    ? workflowState === 'PROCESSING'
                      ? 'Analyzing Packets...'
                      : 'Uploading Capture...'
                    : 'Submit PCAP for Analysis'}
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Section 4: Analysis Results Dashboard */}
      {!activeJob ? (
        <section className="soc-panel rounded-xl py-14 px-6 text-center space-y-2.5">
          <ShieldAlert className="w-8 h-8 text-slate-500 mx-auto" aria-hidden="true" />
          <h2 className="font-display text-sm font-semibold text-slate-100">
            No Packet Capture Analysis Selected
          </h2>
          <p className="text-xs text-slate-400 max-w-lg mx-auto leading-relaxed">
            Upload a <code className="text-slate-200 font-medium">.pcap</code> or{' '}
            <code className="text-slate-200 font-medium">.pcapng</code> capture above or select a completed capture from the
            Analysis History table below to inspect traffic overview, protocol distribution, IP intelligence, security findings, and packet timeline.
          </p>
        </section>
      ) : (
        <div className="space-y-6">
          {/* Active Capture Header & Actions */}
          <section className="soc-panel rounded-xl p-5 space-y-4">
            {activeJob.isTestFixture && (
              <div
                role="note"
                className="rounded-lg border border-indigo-400/35 bg-indigo-500/15 px-3.5 py-2 flex items-center justify-between gap-2 text-xs text-indigo-200"
              >
                <span className="font-mono font-semibold">
                  TEST FIXTURE — NOT REAL ANALYSIS (Simulated Backend Contract Response)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setActiveJob(jobs[0] ?? null);
                    setWorkflowState(jobs[0] ? deriveWorkflowStateFromJob(jobs[0]) : 'IDLE');
                  }}
                  className="text-[11px] font-medium text-indigo-300 hover:text-white underline whitespace-nowrap"
                >
                  Exit Fixture Preview
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2.5 text-xs">
                  <span className="font-mono text-[#D9F99D] font-semibold">
                    {activeJob.analysisId ?? activeJob.id}
                  </span>
                  <span className="text-slate-500" aria-hidden="true">·</span>
                  <span className="font-mono font-medium text-slate-100">{activeJob.fileName}</span>
                  <span className="text-slate-500" aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums text-slate-400">
                    {formatBytes(activeJob.fileSizeBytes)}
                  </span>
                </div>
                <div className="text-[11px] font-mono text-slate-400 break-all">
                  SHA-256: {activeJob.sha256 || 'Unavailable'}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={!isCompletedReport}
                  onClick={() => onInvestigateWithAi(activeJob, null)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-indigo-500/25 border border-indigo-400/40 text-indigo-100 hover:bg-indigo-500/35 transition-colors disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
                >
                  <Bot className="w-3.5 h-3.5" aria-hidden="true" />
                  Investigate with AI
                </button>
                <button
                  type="button"
                  disabled={!isCompletedReport}
                  onClick={() => handleDownloadReport(activeJob)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg border border-white/12 bg-white/[0.05] text-slate-200 hover:bg-white/[0.1] hover:text-white transition-colors disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  Export JSON
                </button>
              </div>
            </div>

            {/* Disconnected or Failed State Banners */}
            {activeState === 'ENGINE_DISCONNECTED' && (
              <div className="rounded-lg border border-amber-400/35 bg-amber-500/10 p-4 text-xs text-amber-100 space-y-1">
                <div className="font-semibold text-amber-200">
                  Detection Engine Disconnected — PCAP analysis cannot currently be performed.
                </div>
                <p className="text-amber-100/85">
                  Binary headers and SHA-256 checksum were verified by SentinelAI, but no packet parsing or ML
                  inference was performed because the FastAPI service is offline.
                </p>
              </div>
            )}

            {activeState === 'FAILED' && (
              <div className="rounded-lg border border-red-400/35 bg-red-500/12 p-4 text-xs text-red-100 space-y-1">
                <div className="font-semibold text-red-200">Analysis Failed</div>
                <p>{activeJob.error || activeJob.findingsSummary || 'The detection engine failed to analyze this capture.'}</p>
              </div>
            )}

            {/* A. Traffic Overview */}
            {isCompletedReport && (
              <div className="space-y-2.5 pt-2 border-t border-white/[0.08]">
                <div className="text-xs font-semibold text-slate-100 flex items-center gap-2">
                  <Network className="w-3.5 h-3.5 text-[#D9F99D]" aria-hidden="true" />
                  A. Traffic Overview
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                  <div className="soc-subpanel rounded-lg p-3">
                    <div className="text-[11px] text-slate-400">Total Packets</div>
                    <div className="mt-1 text-sm font-mono tabular-nums font-semibold text-slate-100">
                      {trafficSummary?.totalPackets !== null && trafficSummary?.totalPackets !== undefined
                        ? trafficSummary.totalPackets.toLocaleString()
                        : 'Unavailable'}
                    </div>
                  </div>
                  <div className="soc-subpanel rounded-lg p-3">
                    <div className="text-[11px] text-slate-400">Total Bytes</div>
                    <div className="mt-1 text-sm font-mono tabular-nums font-semibold text-slate-100">
                      {trafficSummary?.totalBytes !== null && trafficSummary?.totalBytes !== undefined
                        ? formatBytesCompact(trafficSummary.totalBytes)
                        : 'Unavailable'}
                    </div>
                  </div>
                  <div className="soc-subpanel rounded-lg p-3">
                    <div className="text-[11px] text-slate-400">Capture Duration</div>
                    <div className="mt-1 text-sm font-mono tabular-nums font-semibold text-slate-100">
                      {trafficSummary?.captureDurationSeconds !== null &&
                      trafficSummary?.captureDurationSeconds !== undefined
                        ? `${trafficSummary.captureDurationSeconds.toFixed(1)}s`
                        : 'Unavailable'}
                    </div>
                  </div>
                  <div className="soc-subpanel rounded-lg p-3">
                    <div className="text-[11px] text-slate-400">Unique Source IPs</div>
                    <div className="mt-1 text-sm font-mono tabular-nums font-semibold text-[#D9F99D]">
                      {trafficSummary?.uniqueSourceIps !== null &&
                      trafficSummary?.uniqueSourceIps !== undefined
                        ? trafficSummary.uniqueSourceIps.toLocaleString()
                        : 'Unavailable'}
                    </div>
                  </div>
                  <div className="soc-subpanel rounded-lg p-3">
                    <div className="text-[11px] text-slate-400">Unique Dest IPs</div>
                    <div className="mt-1 text-sm font-mono tabular-nums font-semibold text-indigo-300">
                      {trafficSummary?.uniqueDestinationIps !== null &&
                      trafficSummary?.uniqueDestinationIps !== undefined
                        ? trafficSummary.uniqueDestinationIps.toLocaleString()
                        : 'Unavailable'}
                    </div>
                  </div>
                  <div className="soc-subpanel rounded-lg p-3">
                    <div className="text-[11px] text-slate-400">Protocol Count</div>
                    <div className="mt-1 text-sm font-mono tabular-nums font-semibold text-slate-100">
                      {trafficSummary?.protocolCount !== null &&
                      trafficSummary?.protocolCount !== undefined
                        ? trafficSummary.protocolCount.toLocaleString()
                        : 'Unavailable'}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </section>

          {isCompletedReport && (
            <>
              {/* B. Protocol Analysis & C. IP Address Intelligence */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
                <section className="xl:col-span-5 soc-panel rounded-xl p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="font-display text-sm font-semibold text-slate-100">
                        B. Protocol Analysis
                      </h3>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Click a protocol bucket to filter the packet timeline
                      </p>
                    </div>
                    {timelineProtocolFilter !== 'all' && (
                      <button
                        type="button"
                        onClick={() => setTimelineProtocolFilter('all')}
                        className="text-[11px] font-medium text-[#D9F99D] hover:underline"
                      >
                        Reset ({timelineProtocolFilter})
                      </button>
                    )}
                  </div>

                  <PcapProtocolBreakdownChart
                    breakdown={activeJob.protocolBreakdown}
                    selectedProtocol={timelineProtocolFilter}
                    onSelectProtocol={(proto) => setTimelineProtocolFilter(proto)}
                  />
                </section>

                <section className="xl:col-span-7 soc-panel rounded-xl p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-display text-sm font-semibold text-slate-100">
                        C. IP Address Intelligence
                      </h3>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Click any IP address to open its forensic investigation drill-down
                      </p>
                    </div>
                    {selectedIp && (
                      <button
                        type="button"
                        onClick={() => setSelectedIp(null)}
                        className="text-[11px] font-medium text-[#D9F99D] hover:underline"
                      >
                        Close IP Detail ({selectedIp})
                      </button>
                    )}
                  </div>

                  {!activeJob.ipStatistics || activeJob.ipStatistics.length === 0 ? (
                    <div className="py-10 text-center text-xs text-[#94A3B8] rounded-lg soc-subpanel">
                      IP address statistics unavailable in this analysis payload.
                    </div>
                  ) : (
                    <div className="soc-table-shell overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-white/[0.08] text-[11px] text-[#94A3B8]">
                            <th className="py-2.5 px-3.5">Source IP</th>
                            <th className="py-2.5 px-3">Destination IP</th>
                            <th className="py-2.5 px-3 text-right">Packets</th>
                            <th className="py-2.5 px-3 text-right">Volume</th>
                            <th className="py-2.5 px-3 text-right">Alerts</th>
                            <th className="py-2.5 px-3.5">Classification</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.07]">
                          {activeJob.ipStatistics.map((row) => (
                            <tr key={row.id} className="hover:bg-slate-800/50 transition-colors duration-150">
                              <td className="py-2.5 px-3.5 font-mono">
                                <button
                                  type="button"
                                  onClick={() => setSelectedIp(row.sourceIp)}
                                  className="text-[#BEF264] font-medium hover:text-[#ECFCCB] hover:underline inline-flex items-center gap-1"
                                >
                                  {row.sourceIp}
                                  <ExternalLink className="w-2.5 h-2.5 opacity-60" aria-hidden="true" />
                                </button>
                              </td>
                              <td className="py-2.5 px-3 font-mono">
                                {row.destinationIp !== 'Multiple / Any' &&
                                row.destinationIp !== 'Multiple / Internal' ? (
                                  <button
                                    type="button"
                                    onClick={() => setSelectedIp(row.destinationIp)}
                                    className="text-[#818CF8] font-medium hover:text-indigo-200 hover:underline"
                                  >
                                    {row.destinationIp}
                                  </button>
                                ) : (
                                  <span className="text-[#94A3B8]">{row.destinationIp}</span>
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-200">
                                {row.packetCount !== null ? row.packetCount.toLocaleString() : 'Unavailable'}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-300">
                                {row.trafficVolumeBytes !== null
                                  ? formatBytesCompact(row.trafficVolumeBytes)
                                  : 'Unavailable'}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-200">
                                {row.associatedAlerts !== null ? row.associatedAlerts : 'Unavailable'}
                              </td>
                              <td className="py-2.5 px-3.5 text-slate-200">
                                {row.threatClassification ?? 'Unavailable'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {/* IP Investigation Detail Panel */}
                  {ipDrilldown && (
                    <div
                      data-testid="ip-investigation-panel"
                      className="soc-panel-lime rounded-xl p-4 space-y-3 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-[10px] font-mono uppercase text-[#D9F99D] font-semibold">
                            IP Investigation Detail
                          </div>
                          <div className="font-mono text-sm font-semibold text-slate-100">
                            {ipDrilldown.ip}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            onInvestigateWithAi(
                              activeJob,
                              ipDrilldown.matchingFindings[0] ?? null
                            )
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold rounded-lg bg-indigo-500/25 border border-indigo-400/40 text-indigo-100 hover:bg-indigo-500/35 transition-colors"
                        >
                          <Bot className="w-3 h-3" aria-hidden="true" />
                          Investigate IP with AI
                        </button>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        <div className="soc-subpanel rounded-lg p-2">
                          <div className="text-[10px] text-slate-400">Packets</div>
                          <div className="font-mono font-semibold text-slate-100 mt-0.5">
                            {ipDrilldown.totalPackets !== null
                              ? ipDrilldown.totalPackets.toLocaleString()
                              : 'Unavailable'}
                          </div>
                        </div>
                        <div className="soc-subpanel rounded-lg p-2">
                          <div className="text-[10px] text-slate-400">Volume</div>
                          <div className="font-mono font-semibold text-slate-100 mt-0.5">
                            {ipDrilldown.totalBytes !== null
                              ? formatBytesCompact(ipDrilldown.totalBytes)
                              : 'Unavailable'}
                          </div>
                        </div>
                        <div className="soc-subpanel rounded-lg p-2">
                          <div className="text-[10px] text-slate-400">Associated Alerts</div>
                          <div className="font-mono font-semibold text-amber-300 mt-0.5">
                            {ipDrilldown.associatedAlerts !== null
                              ? ipDrilldown.associatedAlerts
                              : 'Unavailable'}
                          </div>
                        </div>
                        <div className="soc-subpanel rounded-lg p-2">
                          <div className="text-[10px] text-slate-400">Protocols</div>
                          <div className="font-mono font-medium text-[#D9F99D] mt-0.5 truncate">
                            {ipDrilldown.protocols.length > 0
                              ? ipDrilldown.protocols.join(', ')
                              : 'Unavailable'}
                          </div>
                        </div>
                      </div>

                      {ipDrilldown.matchingFindings.length > 0 && (
                        <div className="space-y-1.5">
                          <div className="text-[11px] font-semibold text-slate-200">
                            Related Security Findings ({ipDrilldown.matchingFindings.length})
                          </div>
                          {ipDrilldown.matchingFindings.map((f) => (
                            <div
                              key={f.findingId}
                              className="rounded-lg soc-subpanel p-2.5 flex items-start justify-between gap-3"
                            >
                              <div className="space-y-0.5">
                                <div className="font-medium text-slate-100">
                                  {f.findingId} · {f.attackCategory}
                                </div>
                                <p className="text-[11px] text-slate-400">{f.evidence}</p>
                              </div>
                              <SeverityIndicator severity={f.severity} />
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </section>
              </div>

              {/* D. Security Findings */}
              <section className="soc-panel rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-sm font-semibold text-slate-100">
                      D. Security Findings ({filteredFindings.length})
                    </h3>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Displays only verified attack categories and anomaly detections returned by the engine
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-2.5 top-2" aria-hidden="true" />
                      <input
                        type="text"
                        value={findingSearch}
                        onChange={(e) => setFindingSearch(e.target.value)}
                        placeholder="Search findings, IPs..."
                        aria-label="Search security findings"
                        className="pl-8 pr-2.5 py-1.5 text-xs rounded-lg soc-input"
                      />
                    </div>
                    <select
                      aria-label="Filter findings by severity"
                      value={findingSeverityFilter}
                      onChange={(e) =>
                        setFindingSeverityFilter(e.target.value as SeverityLevel | 'all')
                      }
                      className="px-2.5 py-1.5 text-xs rounded-lg soc-input"
                    >
                      <option value="all">All Severities</option>
                      <option value="critical">Critical</option>
                      <option value="high">High</option>
                      <option value="medium">Medium</option>
                      <option value="low">Low</option>
                      <option value="informational">Informational</option>
                    </select>
                    <select
                      aria-label="Filter findings by attack category"
                      value={findingCategoryFilter}
                      onChange={(e) => setFindingCategoryFilter(e.target.value)}
                      className="px-2.5 py-1.5 text-xs rounded-lg soc-input"
                    >
                      <option value="all">All Categories</option>
                      {findingCategories.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {!activeJob.findings || activeJob.findings.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-400 rounded-lg soc-subpanel">
                    No security findings or attack classifications were reported for this capture.
                  </div>
                ) : filteredFindings.length === 0 ? (
                  <div className="py-6 text-center text-xs text-slate-400 rounded-lg soc-subpanel">
                    No findings match your current filters.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {filteredFindings.map((finding) => (
                      <article
                        key={finding.findingId}
                        className="rounded-lg soc-subpanel p-4 space-y-2.5 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2.5">
                            <span className="font-mono font-semibold text-[#D9F99D]">
                              {finding.findingId}
                            </span>
                            <span className="font-semibold text-slate-100">
                              {finding.attackCategory}
                            </span>
                            <SeverityIndicator severity={finding.severity} />
                            <span className="font-mono text-[11px] text-slate-400">
                              Confidence:{' '}
                              {finding.confidenceScore !== null
                                ? `${finding.confidenceScore.toFixed(1)}%`
                                : 'Unavailable'}
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={() => onInvestigateWithAi(activeJob, finding)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold rounded-lg border border-indigo-400/35 bg-indigo-500/20 text-indigo-200 hover:bg-indigo-500/30 whitespace-nowrap transition-colors"
                          >
                            <Bot className="w-3 h-3" aria-hidden="true" />
                            Investigate with AI
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 font-mono text-[11px] text-slate-300">
                          <div>
                            <span className="text-slate-500">Flow: </span>
                            <button
                              type="button"
                              onClick={() => setSelectedIp(finding.sourceIp)}
                              className="text-[#D9F99D] font-medium hover:underline"
                            >
                              {finding.sourceIp}
                            </button>{' '}
                            →{' '}
                            <button
                              type="button"
                              onClick={() => setSelectedIp(finding.destinationIp)}
                              className="text-indigo-300 font-medium hover:underline"
                            >
                              {finding.destinationIp}
                            </button>
                            {finding.destinationPort ? `:${finding.destinationPort}` : ''}
                          </div>
                          <div>
                            <span className="text-slate-500">Timestamp: </span>
                            <span>{finding.timestamp}</span>
                          </div>
                          <div>
                            <span className="text-slate-500">Method: </span>
                            <span className="font-sans text-slate-200">{finding.detectionMethod}</span>
                          </div>
                        </div>

                        <p className="text-slate-300 leading-relaxed bg-white/[0.03] border border-white/[0.08] rounded-lg p-2.5">
                          {finding.evidence}
                        </p>
                      </article>
                    ))}
                  </div>
                )}
              </section>

              {/* E. Packet Timeline */}
              <section className="soc-panel rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-[#D9F99D]" aria-hidden="true" />
                    <div>
                      <h3 className="font-display text-sm font-semibold text-slate-100">
                        E. Packet &amp; Suspicious Activity Timeline ({filteredTimeline.length})
                      </h3>
                      <p className="text-[11px] text-slate-400">
                        Filterable and sortable chronological packet event stream
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <Filter className="w-3.5 h-3.5 text-[#94A3B8] absolute left-2.5 top-2" aria-hidden="true" />
                      <input
                        type="text"
                        value={timelineSearch}
                        onChange={(e) => setTimelineSearch(e.target.value)}
                        placeholder="Filter timeline..."
                        aria-label="Filter timeline events"
                        className="w-44 sm:w-52 pl-8 pr-2.5 py-1.5 text-xs rounded-lg soc-input"
                      />
                    </div>
                    <select
                      aria-label="Filter timeline by severity"
                      value={timelineSeverityFilter}
                      onChange={(e) =>
                        setTimelineSeverityFilter(e.target.value as SeverityLevel | 'all')
                      }
                      className="px-2.5 py-1.5 text-xs rounded-lg soc-input"
                    >
                      <option value="all">All Severities</option>
                      <option value="critical">Critical</option>
                      <option value="high">High</option>
                      <option value="medium">Medium</option>
                      <option value="low">Low</option>
                      <option value="informational">Informational</option>
                    </select>
                    <select
                      aria-label="Filter timeline by event category"
                      value={timelineCategoryFilter}
                      onChange={(e) => setTimelineCategoryFilter(e.target.value)}
                      className="px-2.5 py-1.5 text-xs rounded-lg soc-input"
                    >
                      <option value="all">All Event Categories</option>
                      {timelineCategories.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() =>
                        setTimelineSortDirection((d) => (d === 'asc' ? 'desc' : 'asc'))
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-white/12 bg-slate-800/45 text-slate-200 hover:text-[#BEF264] hover:bg-slate-800/75 transition-colors"
                    >
                      <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                      {timelineSortField} ({timelineSortDirection})
                    </button>
                  </div>
                </div>

                {!activeJob.timeline || activeJob.timeline.length === 0 ? (
                  <div className="py-8 text-center text-xs text-[#94A3B8] rounded-lg soc-subpanel">
                    No suspicious timeline events returned for this capture.
                  </div>
                ) : filteredTimeline.length === 0 ? (
                  <div className="py-6 text-center text-xs text-[#94A3B8] rounded-lg soc-subpanel">
                    No timeline events match the selected filters.
                  </div>
                ) : (
                  <div className="soc-table-shell overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-white/[0.08] text-[11px] text-[#94A3B8]">
                          <th className="py-2.5 px-3.5">
                            <button
                              type="button"
                              onClick={() => setTimelineSortField('timestamp')}
                              className="hover:text-[#BEF264]"
                            >
                              Timestamp
                            </button>
                          </th>
                          <th className="py-2.5 px-3">Source</th>
                          <th className="py-2.5 px-3">Destination</th>
                          <th className="py-2.5 px-3">Protocol</th>
                          <th className="py-2.5 px-3">
                            <button
                              type="button"
                              onClick={() => setTimelineSortField('category')}
                              className="hover:text-[#BEF264]"
                            >
                              Event Category
                            </button>
                          </th>
                          <th className="py-2.5 px-3.5">
                            <button
                              type="button"
                              onClick={() => setTimelineSortField('severity')}
                              className="hover:text-[#BEF264]"
                            >
                              Severity
                            </button>
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/[0.07]">
                        {filteredTimeline.map((evt) => (
                          <tr key={evt.id} className="hover:bg-slate-800/50 transition-colors duration-150">
                            <td className="py-2.5 px-3.5 font-mono text-[#94A3B8] whitespace-nowrap">
                              {evt.timestamp}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-[#BEF264] font-medium">{evt.source}</td>
                            <td className="py-2.5 px-3 font-mono text-[#818CF8] font-medium">{evt.destination}</td>
                            <td className="py-2.5 px-3 font-mono text-slate-200">{evt.protocol}</td>
                            <td className="py-2.5 px-3 text-[#F1F5F9]">{evt.eventCategory}</td>
                            <td className="py-2.5 px-3.5">
                              <SeverityIndicator severity={evt.severity} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Model & Processing Metadata Footer */}
                <div className="pt-3 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-3 text-[11px] text-slate-400 font-mono">
                  <div className="inline-flex items-center gap-2">
                    <Cpu className="w-3.5 h-3.5 text-[#D9F99D]" aria-hidden="true" />
                    <span>
                      Classifier:{' '}
                      {activeJob.modelInformation?.classifierName
                        ? `${activeJob.modelInformation.classifierName} ${activeJob.modelInformation.classifierVersion ?? ''}`
                        : 'Unavailable'}
                    </span>
                    <span className="text-slate-600">·</span>
                    <span>
                      Anomaly:{' '}
                      {activeJob.modelInformation?.anomalyDetectorName
                        ? `${activeJob.modelInformation.anomalyDetectorName} ${activeJob.modelInformation.anomalyDetectorVersion ?? ''}`
                        : 'Unavailable'}
                    </span>
                  </div>
                  <div>
                    Processing Time:{' '}
                    {activeJob.processingTimeSeconds !== null &&
                    activeJob.processingTimeSeconds !== undefined
                      ? `${activeJob.processingTimeSeconds.toFixed(2)}s`
                      : 'Unavailable'}
                  </div>
                </div>
              </section>
            </>
          )}
        </div>
      )}

      {/* Section 5: Analysis History */}
      <section className="soc-panel rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-[#D9F99D]" aria-hidden="true" />
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-100">
                PCAP Analysis History ({jobs.length})
              </h2>
              <p className="text-[11px] text-slate-400">
                Reopen previously analyzed captures via backend retrieval (raw PCAP files are never persisted in browser storage).
              </p>
            </div>
          </div>
        </div>

        {historyError && (
          <div
            role="status"
            className="rounded-lg border border-amber-400/35 bg-amber-500/12 px-3.5 py-2.5 flex items-center gap-2 text-xs text-amber-100"
          >
            <Info className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
            <span>{historyError}</span>
          </div>
        )}

        {jobs.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400 rounded-lg soc-subpanel">
            No PCAP capture analyses submitted in this workspace yet.
          </div>
        ) : (
          <div className="soc-table-shell overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-white/[0.08] text-[11px] text-[#94A3B8]">
                  <th className="py-2.5 px-3.5">Analysis ID</th>
                  <th className="py-2.5 px-3">Filename</th>
                  <th className="py-2.5 px-3">Upload Date</th>
                  <th className="py-2.5 px-3 text-right">File Size</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Findings</th>
                  <th className="py-2.5 px-3">Highest Severity</th>
                  <th className="py-2.5 px-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.07]">
                {jobs.map((job) => {
                  const rowId = job.analysisId ?? job.id;
                  const state = deriveWorkflowStateFromJob(job);
                  const fCount = job.findingsCount ?? job.findings?.length ?? null;
                  const highSev = job.highestSeverity ?? computeHighestSeverity(job.findings);
                  const isActive = (activeJob?.analysisId ?? activeJob?.id) === rowId;
                  return (
                    <tr
                      key={rowId}
                      className={isActive ? 'bg-[#BEF264]/[0.10]' : 'hover:bg-slate-800/50 transition-colors duration-150'}
                    >
                      <td className="py-2.5 px-3.5 font-mono text-[#BEF264] font-medium whitespace-nowrap">
                        {rowId}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-medium text-[#F1F5F9] max-w-[220px] truncate">
                        {job.fileName}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[#94A3B8] whitespace-nowrap">
                        {job.createdAt.slice(0, 19).replace('T', ' ')}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-300 whitespace-nowrap">
                        {formatBytes(job.fileSizeBytes)}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] font-medium whitespace-nowrap">
                        <span
                          className={
                            state === 'COMPLETED'
                              ? 'text-[#34D399]'
                              : state === 'FAILED'
                                ? 'text-[#F87171]'
                                : 'text-[#F59E0B]'
                          }
                        >
                          {WORKFLOW_BADGE_MAP[state].label}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-200">
                        {fCount !== null ? fCount : 'Unavailable'}
                      </td>
                      <td className="py-2.5 px-3">
                        {highSev && highSev !== 'none' ? (
                          <SeverityIndicator severity={highSev} />
                        ) : (
                          <span className="text-slate-500 font-mono">
                            {state === 'COMPLETED' ? 'None' : 'Unavailable'}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          disabled={reopeningId === rowId}
                          onClick={() => void handleOpenHistoryJob(job)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-lg border border-white/12 bg-slate-800/45 text-slate-200 hover:border-[#BEF264]/45 hover:text-[#BEF264] hover:bg-slate-800/75 disabled:opacity-50 transition-colors"
                        >
                          {reopeningId === rowId ? (
                            <RefreshCw className="w-3 h-3 animate-spin" aria-hidden="true" />
                          ) : null}
                          {isActive ? 'Selected' : 'Open'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
