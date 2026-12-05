import type {
  AiAnalysisRequest,
  AttackCategory,
  PcapAnalysisConfig,
  PcapAnalysisJob,
  PcapCaptureMetadata,
  PcapFinding,
  PcapIpStatEntry,
  PcapModelInformation,
  PcapProtocolBreakdown,
  PcapTimelineEntry,
  PcapTrafficSummary,
  PcapWorkflowState,
  SeverityLevel,
} from '../types/sentinel.ts';
import { sanitizeFileName } from './pcapValidator.ts';

export const DEFAULT_PCAP_ANALYSIS_CONFIG: PcapAnalysisConfig = {
  deepPacketInspection: true,
  behavioralAnomalyDetection: true,
  dnsSuspiciousActivityDetection: true,
  mlClassificationEnabled: true,
  confidenceThreshold: 60,
};

const SEVERITY_RANK: Record<SeverityLevel, number> = {
  critical: 5,
  high: 4,
  medium: 3,
  low: 2,
  informational: 1,
};

function sanitizeText(val: unknown, maxLen = 400): string | null {
  if (typeof val !== 'string') return null;
  const cleaned = val.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '').trim();
  return cleaned.length > 0 ? cleaned.slice(0, maxLen) : null;
}

function toFiniteNumber(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string' && val.trim() !== '') {
    const n = Number(val);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

export function normalizeSeverity(raw: unknown): SeverityLevel {
  if (typeof raw !== 'string') return 'medium';
  const lower = raw.trim().toLowerCase();
  if (lower === 'critical') return 'critical';
  if (lower === 'high') return 'high';
  if (lower === 'medium' || lower === 'moderate') return 'medium';
  if (lower === 'low') return 'low';
  if (lower === 'informational' || lower === 'info') return 'informational';
  return 'medium';
}

export function normalizeConfidenceScore(raw: unknown): number | null {
  const n = toFiniteNumber(raw);
  if (n === null) return null;
  // Normalize 0..1 probabilities into 0..100 percentage if strictly <= 1 and > 0
  if (n > 0 && n <= 1) {
    return Math.round(n * 1000) / 10;
  }
  return Math.max(0, Math.min(100, Math.round(n * 10) / 10));
}

export function normalizeProtocolBreakdown(raw: unknown): PcapProtocolBreakdown | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const record = raw as Record<string, unknown>;
  const rawMap: Record<string, number> = {};

  let tcp: number | null = null;
  let udp: number | null = null;
  let dns: number | null = null;
  let http: number | null = null;
  let httpsTls: number | null = null;
  let icmp: number | null = null;
  let other: number | null = null;

  const addTo = (current: number | null, add: number): number => (current ?? 0) + add;

  for (const [k, v] of Object.entries(record)) {
    const count = toFiniteNumber(v);
    if (count === null || count < 0) continue;
    const keyUpper = k.trim().toUpperCase();
    rawMap[k.trim()] = count;

    if (keyUpper === 'TCP') tcp = addTo(tcp, count);
    else if (keyUpper === 'UDP') udp = addTo(udp, count);
    else if (keyUpper === 'DNS') dns = addTo(dns, count);
    else if (keyUpper === 'HTTP') http = addTo(http, count);
    else if (keyUpper === 'HTTPS' || keyUpper === 'TLS' || keyUpper === 'SSL' || keyUpper === 'HTTPS/TLS' || keyUpper === 'HTTPS_TLS') {
      httpsTls = addTo(httpsTls, count);
    } else if (keyUpper === 'ICMP' || keyUpper === 'ICMPV6') icmp = addTo(icmp, count);
    else other = addTo(other, count);
  }

  if (Object.keys(rawMap).length === 0) return null;

  return {
    TCP: tcp,
    UDP: udp,
    DNS: dns,
    HTTP: http,
    'HTTPS/TLS': httpsTls,
    ICMP: icmp,
    Other: other,
    raw: rawMap,
  };
}

export function normalizeTrafficSummary(
  payload: Record<string, unknown>,
  protocolBreakdown: PcapProtocolBreakdown | null
): PcapTrafficSummary | null {
  const ts =
    payload.traffic_summary && typeof payload.traffic_summary === 'object' && !Array.isArray(payload.traffic_summary)
      ? (payload.traffic_summary as Record<string, unknown>)
      : {};

  const totalPackets = toFiniteNumber(ts.total_packets ?? ts.packet_count ?? payload.packet_count);
  const totalBytes = toFiniteNumber(ts.total_bytes ?? ts.bytes_total ?? payload.total_bytes);
  const captureDurationSeconds = toFiniteNumber(
    ts.capture_duration_seconds ?? ts.capture_duration ?? ts.duration_seconds ?? payload.duration_seconds
  );
  const uniqueSourceIps = toFiniteNumber(ts.unique_source_ips ?? ts.source_ip_count);
  const uniqueDestinationIps = toFiniteNumber(ts.unique_destination_ips ?? ts.destination_ip_count);
  const totalFlows = toFiniteNumber(ts.total_flows ?? ts.flow_count ?? payload.flow_count);

  let protocolCount = toFiniteNumber(ts.protocol_count);
  if (protocolCount === null && protocolBreakdown?.raw) {
    const active = Object.values(protocolBreakdown.raw).filter((c) => c > 0).length;
    if (active > 0) protocolCount = active;
  }

  if (
    totalPackets === null &&
    totalBytes === null &&
    captureDurationSeconds === null &&
    uniqueSourceIps === null &&
    uniqueDestinationIps === null &&
    protocolCount === null &&
    totalFlows === null
  ) {
    return null;
  }

  return {
    totalPackets,
    totalBytes,
    captureDurationSeconds,
    uniqueSourceIps,
    uniqueDestinationIps,
    protocolCount,
    totalFlows,
  };
}

export function normalizeIpStatistics(payload: Record<string, unknown>): PcapIpStatEntry[] | null {
  if (Array.isArray(payload.ip_statistics)) {
    const items: PcapIpStatEntry[] = [];
    for (let i = 0; i < payload.ip_statistics.length; i++) {
      const raw = payload.ip_statistics[i];
      if (!raw || typeof raw !== 'object') continue;
      const r = raw as Record<string, unknown>;
      const sourceIp =
        sanitizeText(r.source_ip ?? r.sourceIp ?? (r.role === 'source' ? r.ip : null) ?? r.ip, 64) ??
        'Unavailable';
      const destinationIp =
        sanitizeText(
          r.destination_ip ?? r.destinationIp ?? (r.role === 'destination' ? r.ip : null),
          64
        ) ?? 'Multiple / Any';
      items.push({
        id: sanitizeText(r.id, 64) ?? `ipstat-${i + 1}`,
        sourceIp,
        destinationIp,
        packetCount: toFiniteNumber(r.packet_count ?? r.packetCount ?? r.flow_count),
        trafficVolumeBytes: toFiniteNumber(r.traffic_volume_bytes ?? r.traffic_volume ?? r.bytes_total),
        associatedAlerts: toFiniteNumber(r.associated_alerts ?? r.alert_count),
        threatClassification: sanitizeText(r.threat_classification ?? r.classification ?? r.category, 80),
        protocols: Array.isArray(r.protocols)
          ? r.protocols.map((p) => sanitizeText(p, 24)).filter((p): p is string => Boolean(p))
          : undefined,
      });
    }
    return items;
  }

  // Legacy suspicious_ips fallback
  if (Array.isArray(payload.suspicious_ips)) {
    const items: PcapIpStatEntry[] = [];
    for (let i = 0; i < payload.suspicious_ips.length; i++) {
      const raw = payload.suspicious_ips[i];
      if (!raw || typeof raw !== 'object') continue;
      const r = raw as Record<string, unknown>;
      const ip = sanitizeText(r.ip, 64);
      if (!ip) continue;
      const role = r.role === 'destination' ? 'destination' : 'source';
      items.push({
        id: `ipstat-legacy-${i + 1}`,
        sourceIp: role === 'source' ? ip : 'Multiple / External',
        destinationIp: role === 'destination' ? ip : 'Multiple / Internal',
        packetCount: toFiniteNumber(r.packet_count ?? r.flowCount ?? r.flow_count),
        trafficVolumeBytes: toFiniteNumber(r.traffic_volume_bytes ?? r.bytes_total),
        associatedAlerts: toFiniteNumber(r.associated_alerts ?? r.flowCount ?? r.flow_count),
        threatClassification: sanitizeText(r.category ?? r.threat_classification, 80),
      });
    }
    return items;
  }

  return null;
}

export function normalizeFindings(payload: Record<string, unknown>): PcapFinding[] | null {
  if (!Array.isArray(payload.findings)) {
    // Support legacy flagged_flows if findings not provided
    if (Array.isArray(payload.flagged_flows)) {
      const mapped: PcapFinding[] = [];
      for (let i = 0; i < payload.flagged_flows.length; i++) {
        const raw = payload.flagged_flows[i];
        if (!raw || typeof raw !== 'object') continue;
        const r = raw as Record<string, unknown>;
        mapped.push({
          findingId: sanitizeText(r.id, 64) ?? `FND-${String(i + 1).padStart(3, '0')}`,
          attackCategory: sanitizeText(r.classification ?? r.attack_category, 80) ?? 'Anomaly',
          severity: normalizeSeverity(r.severity),
          confidenceScore: normalizeConfidenceScore(r.confidence),
          sourceIp: sanitizeText(r.sourceIp ?? r.source_ip, 64) ?? 'Unavailable',
          destinationIp: sanitizeText(r.destinationIp ?? r.destination_ip, 64) ?? 'Unavailable',
          destinationPort: toFiniteNumber(r.destinationPort ?? r.destination_port),
          protocol: sanitizeText(r.protocol, 24),
          timestamp: sanitizeText(r.timestamp, 64) ?? 'Unavailable',
          evidence:
            sanitizeText(r.evidence, 600) ??
            `Flow flagged on port ${String(r.destinationPort ?? r.destination_port ?? 'n/a')} (${String(r.protocol ?? 'TCP')})`,
          detectionMethod: sanitizeText(r.detectionMethod ?? r.detection_method, 80) ?? 'ML Flow Classifier',
        });
      }
      return mapped;
    }
    return null;
  }

  const findings: PcapFinding[] = [];
  for (let i = 0; i < payload.findings.length; i++) {
    const raw = payload.findings[i];
    if (!raw || typeof raw !== 'object') continue;
    const r = raw as Record<string, unknown>;
    findings.push({
      findingId: sanitizeText(r.finding_id ?? r.id, 64) ?? `FND-${String(i + 1).padStart(3, '0')}`,
      attackCategory: sanitizeText(r.attack_category ?? r.category, 80) ?? 'Unspecified',
      severity: normalizeSeverity(r.severity),
      confidenceScore: normalizeConfidenceScore(r.confidence_score ?? r.confidence),
      sourceIp: sanitizeText(r.source_ip ?? r.sourceIp, 64) ?? 'Unavailable',
      destinationIp: sanitizeText(r.destination_ip ?? r.destinationIp, 64) ?? 'Unavailable',
      destinationPort: toFiniteNumber(r.destination_port ?? r.destinationPort),
      protocol: sanitizeText(r.protocol, 24),
      timestamp: sanitizeText(r.timestamp, 64) ?? 'Unavailable',
      evidence: sanitizeText(r.evidence ?? r.evidence_summary ?? r.description, 800) ?? 'Unavailable',
      detectionMethod: sanitizeText(r.detection_method ?? r.detectionMethod, 80) ?? 'Unavailable',
      mitreTechniqueId: sanitizeText(r.mitre_technique_id ?? r.mitreTechniqueId, 32),
    });
  }
  return findings;
}

export function normalizeTimeline(payload: Record<string, unknown>): PcapTimelineEntry[] | null {
  if (Array.isArray(payload.timeline)) {
    const entries: PcapTimelineEntry[] = [];
    for (let i = 0; i < payload.timeline.length; i++) {
      const raw = payload.timeline[i];
      if (!raw || typeof raw !== 'object') continue;
      const r = raw as Record<string, unknown>;
      entries.push({
        id: sanitizeText(r.id, 64) ?? `tl-${i + 1}`,
        timestamp: sanitizeText(r.timestamp, 64) ?? 'Unavailable',
        source: sanitizeText(r.source ?? r.source_ip, 80) ?? 'Unavailable',
        destination: sanitizeText(r.destination ?? r.destination_ip, 80) ?? 'Unavailable',
        protocol: sanitizeText(r.protocol, 24) ?? 'Unavailable',
        eventCategory: sanitizeText(r.event_category ?? r.category, 80) ?? 'Unspecified',
        severity: normalizeSeverity(r.severity),
        details: sanitizeText(r.details ?? r.evidence, 400) ?? undefined,
      });
    }
    return entries;
  }

  // Legacy suspicious_timeline fallback
  if (Array.isArray(payload.suspicious_timeline)) {
    const entries: PcapTimelineEntry[] = [];
    for (let i = 0; i < payload.suspicious_timeline.length; i++) {
      const raw = payload.suspicious_timeline[i];
      if (!raw || typeof raw !== 'object') continue;
      const r = raw as Record<string, unknown>;
      entries.push({
        id: `tl-legacy-${i + 1}`,
        timestamp: sanitizeText(r.timestamp, 64) ?? 'Unavailable',
        source: 'Aggregated Window',
        destination: 'Capture Scope',
        protocol: 'ALL',
        eventCategory: sanitizeText(r.topCategory ?? r.top_category, 80) ?? 'Anomaly',
        severity: 'medium',
        details: `${String(toFiniteNumber(r.eventCount ?? r.event_count) ?? 0)} event(s) in bucket`,
      });
    }
    return entries;
  }

  return null;
}

export function normalizeCaptureMetadata(
  payload: Record<string, unknown>,
  fallback: { format: string; endianness?: string; sha256: string; fileSizeBytes: number }
): PcapCaptureMetadata {
  const cm =
    payload.capture_metadata && typeof payload.capture_metadata === 'object' && !Array.isArray(payload.capture_metadata)
      ? (payload.capture_metadata as Record<string, unknown>)
      : {};
  return {
    format: sanitizeText(cm.format, 24) ?? fallback.format,
    endianness: sanitizeText(cm.endianness, 16) ?? fallback.endianness,
    sha256: sanitizeText(cm.sha256, 64) ?? fallback.sha256,
    fileSizeBytes: toFiniteNumber(cm.file_size_bytes) ?? fallback.fileSizeBytes,
    captureStart: sanitizeText(cm.capture_start ?? cm.start_time, 64),
    captureEnd: sanitizeText(cm.capture_end ?? cm.end_time, 64),
    linkLayer: sanitizeText(cm.link_layer ?? cm.datalink, 64),
  };
}

export function normalizeModelInformation(payload: Record<string, unknown>): PcapModelInformation | null {
  const mi =
    payload.model_information && typeof payload.model_information === 'object' && !Array.isArray(payload.model_information)
      ? (payload.model_information as Record<string, unknown>)
      : null;
  if (!mi) return null;
  return {
    classifierName: sanitizeText(mi.classifier_name ?? mi.classifier, 100),
    classifierVersion: sanitizeText(mi.classifier_version ?? mi.version, 40),
    anomalyDetectorName: sanitizeText(mi.anomaly_detector_name ?? mi.anomaly_detector, 100),
    anomalyDetectorVersion: sanitizeText(mi.anomaly_detector_version, 40),
    featureExtractor: sanitizeText(mi.feature_extractor, 100),
  };
}

export function computeHighestSeverity(findings: PcapFinding[] | null | undefined): SeverityLevel | 'none' {
  if (!findings || findings.length === 0) return 'none';
  let best: SeverityLevel = 'informational';
  for (const f of findings) {
    if (SEVERITY_RANK[f.severity] > SEVERITY_RANK[best]) {
      best = f.severity;
    }
  }
  return best;
}

export function deriveWorkflowStateFromJob(job: PcapAnalysisJob | null | undefined): PcapWorkflowState {
  if (!job) return 'IDLE';
  if (job.workflowState) return job.workflowState;
  switch (job.status) {
    case 'completed':
      return 'COMPLETED';
    case 'ml_disconnected':
      return 'ENGINE_DISCONNECTED';
    case 'failed':
      return 'FAILED';
    case 'queued':
    case 'validated':
      return 'PROCESSING';
    default:
      return 'IDLE';
  }
}

export interface NormalizedBackendPcapResult {
  validContract: boolean;
  analysisId: string;
  status: 'completed' | 'failed';
  filename: string;
  captureMetadata: PcapCaptureMetadata;
  trafficSummary: PcapTrafficSummary | null;
  protocolBreakdown: PcapProtocolBreakdown | null;
  ipStatistics: PcapIpStatEntry[] | null;
  findings: PcapFinding[] | null;
  timeline: PcapTimelineEntry[] | null;
  modelInformation: PcapModelInformation | null;
  processingTimeSeconds: number | null;
  findingsCount: number;
  highestSeverity: SeverityLevel | 'none';
  classifications: Partial<Record<AttackCategory, number>> | null;
  anomalies: string[] | null;
  error?: string;
}

/**
 * Strictly validates and normalizes untrusted JSON from the external Python FastAPI backend.
 * Missing or malformed subfields degrade cleanly to null without fabricating data.
 */
export function validateAndNormalizePcapResponse(
  raw: unknown,
  fallback: {
    analysisId: string;
    filename: string;
    fileSizeBytes: number;
    sha256: string;
    format?: string;
    endianness?: string;
  }
): NormalizedBackendPcapResult {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      validContract: false,
      analysisId: fallback.analysisId,
      status: 'failed',
      filename: sanitizeFileName(fallback.filename),
      captureMetadata: {
        format: fallback.format ?? 'pcap',
        endianness: fallback.endianness,
        sha256: fallback.sha256,
        fileSizeBytes: fallback.fileSizeBytes,
      },
      trafficSummary: null,
      protocolBreakdown: null,
      ipStatistics: null,
      findings: null,
      timeline: null,
      modelInformation: null,
      processingTimeSeconds: null,
      findingsCount: 0,
      highestSeverity: 'none',
      classifications: null,
      anomalies: null,
      error: 'Detection engine returned an invalid non-object JSON payload.',
    };
  }

  const payload = raw as Record<string, unknown>;
  const rawStatus = sanitizeText(payload.status, 32)?.toLowerCase();
  if (rawStatus === 'failed' || rawStatus === 'error') {
    return {
      validContract: true,
      analysisId: sanitizeText(payload.analysis_id, 128) ?? fallback.analysisId,
      status: 'failed',
      filename: sanitizeFileName(sanitizeText(payload.filename, 255) ?? fallback.filename),
      captureMetadata: normalizeCaptureMetadata(payload, {
        format: fallback.format ?? 'pcap',
        endianness: fallback.endianness,
        sha256: fallback.sha256,
        fileSizeBytes: fallback.fileSizeBytes,
      }),
      trafficSummary: null,
      protocolBreakdown: null,
      ipStatistics: null,
      findings: null,
      timeline: null,
      modelInformation: normalizeModelInformation(payload),
      processingTimeSeconds: toFiniteNumber(payload.processing_time),
      findingsCount: 0,
      highestSeverity: 'none',
      classifications: null,
      anomalies: null,
      error: sanitizeText(payload.error ?? payload.detail ?? payload.message, 500) ?? 'Backend failed to analyze PCAP capture.',
    };
  }

  const protocolBreakdown = normalizeProtocolBreakdown(payload.protocol_distribution);
  const trafficSummary = normalizeTrafficSummary(payload, protocolBreakdown);
  const ipStatistics = normalizeIpStatistics(payload);
  const findings = normalizeFindings(payload);
  const timeline = normalizeTimeline(payload);
  const captureMetadata = normalizeCaptureMetadata(payload, {
    format: fallback.format ?? 'pcap',
    endianness: fallback.endianness,
    sha256: fallback.sha256,
    fileSizeBytes: fallback.fileSizeBytes,
  });
  const modelInformation = normalizeModelInformation(payload);
  const processingTimeSeconds = toFiniteNumber(payload.processing_time ?? payload.processing_time_seconds);
  const findingsCount = findings ? findings.length : 0;
  const highestSeverity = computeHighestSeverity(findings);

  let classifications: Partial<Record<AttackCategory, number>> | null = null;
  if (payload.classifications && typeof payload.classifications === 'object' && !Array.isArray(payload.classifications)) {
    classifications = {};
    for (const [k, v] of Object.entries(payload.classifications as Record<string, unknown>)) {
      const n = toFiniteNumber(v);
      if (n !== null) {
        classifications[k as AttackCategory] = n;
      }
    }
  } else if (findings && findings.length > 0) {
    const counts: Record<string, number> = {};
    for (const f of findings) {
      counts[f.attackCategory] = (counts[f.attackCategory] ?? 0) + 1;
    }
    classifications = counts as Partial<Record<AttackCategory, number>>;
  }

  const anomalies = Array.isArray(payload.anomalies)
    ? payload.anomalies.map((a) => sanitizeText(a, 300)).filter((a): a is string => Boolean(a))
    : null;

  return {
    validContract: true,
    analysisId: sanitizeText(payload.analysis_id, 128) ?? fallback.analysisId,
    status: 'completed',
    filename: sanitizeFileName(sanitizeText(payload.filename, 255) ?? fallback.filename),
    captureMetadata,
    trafficSummary,
    protocolBreakdown,
    ipStatistics,
    findings,
    timeline,
    modelInformation,
    processingTimeSeconds,
    findingsCount,
    highestSeverity,
    classifications,
    anomalies,
  };
}

export interface TimelineFilterOptions {
  search: string;
  severity: SeverityLevel | 'all';
  category: string | 'all';
  protocol: string | 'all';
  sortField: 'timestamp' | 'severity' | 'category';
  sortDirection: 'asc' | 'desc';
}

export function filterAndSortTimeline(
  entries: PcapTimelineEntry[],
  options: TimelineFilterOptions
): PcapTimelineEntry[] {
  const q = options.search.trim().toLowerCase();
  const filtered = entries.filter((item) => {
    if (options.severity !== 'all' && item.severity !== options.severity) return false;
    if (options.category !== 'all' && item.eventCategory.toLowerCase() !== options.category.toLowerCase()) {
      return false;
    }
    if (options.protocol !== 'all' && item.protocol.toLowerCase() !== options.protocol.toLowerCase()) {
      return false;
    }
    if (!q) return true;
    return (
      item.source.toLowerCase().includes(q) ||
      item.destination.toLowerCase().includes(q) ||
      item.protocol.toLowerCase().includes(q) ||
      item.eventCategory.toLowerCase().includes(q) ||
      item.timestamp.toLowerCase().includes(q) ||
      (item.details?.toLowerCase().includes(q) ?? false)
    );
  });

  const mult = options.sortDirection === 'asc' ? 1 : -1;
  return [...filtered].sort((a, b) => {
    if (options.sortField === 'severity') {
      return (SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity]) * mult;
    }
    if (options.sortField === 'category') {
      return a.eventCategory.localeCompare(b.eventCategory) * mult;
    }
    return a.timestamp.localeCompare(b.timestamp) * mult;
  });
}

export function filterFindings(
  findings: PcapFinding[],
  options: { search: string; severity: SeverityLevel | 'all'; category: string | 'all' }
): PcapFinding[] {
  const q = options.search.trim().toLowerCase();
  return findings.filter((f) => {
    if (options.severity !== 'all' && f.severity !== options.severity) return false;
    if (options.category !== 'all' && f.attackCategory.toLowerCase() !== options.category.toLowerCase()) {
      return false;
    }
    if (!q) return true;
    return (
      f.findingId.toLowerCase().includes(q) ||
      f.attackCategory.toLowerCase().includes(q) ||
      f.sourceIp.toLowerCase().includes(q) ||
      f.destinationIp.toLowerCase().includes(q) ||
      f.evidence.toLowerCase().includes(q) ||
      f.detectionMethod.toLowerCase().includes(q)
    );
  });
}

export interface IpInvestigationDetails {
  ip: string;
  totalPackets: number | null;
  totalBytes: number | null;
  associatedAlerts: number | null;
  threatClassifications: string[];
  matchingStats: PcapIpStatEntry[];
  matchingFindings: PcapFinding[];
  matchingTimeline: PcapTimelineEntry[];
  protocols: string[];
}

export function buildIpDrilldownDetails(ip: string, job: PcapAnalysisJob | null): IpInvestigationDetails {
  const matchingStats = (job?.ipStatistics ?? []).filter(
    (s) => s.sourceIp === ip || s.destinationIp === ip
  );
  const matchingFindings = (job?.findings ?? []).filter(
    (f) => f.sourceIp === ip || f.destinationIp === ip
  );
  const matchingTimeline = (job?.timeline ?? []).filter(
    (t) => t.source === ip || t.destination === ip || t.source.startsWith(`${ip}:`) || t.destination.startsWith(`${ip}:`)
  );

  let totalPackets: number | null = null;
  let totalBytes: number | null = null;
  let associatedAlerts: number | null = null;
  const classes = new Set<string>();
  const protocols = new Set<string>();

  for (const s of matchingStats) {
    if (s.packetCount !== null) totalPackets = (totalPackets ?? 0) + s.packetCount;
    if (s.trafficVolumeBytes !== null) totalBytes = (totalBytes ?? 0) + s.trafficVolumeBytes;
    if (s.associatedAlerts !== null) associatedAlerts = (associatedAlerts ?? 0) + s.associatedAlerts;
    if (s.threatClassification) classes.add(s.threatClassification);
    for (const p of s.protocols ?? []) protocols.add(p);
  }
  for (const f of matchingFindings) {
    classes.add(f.attackCategory);
    if (f.protocol) protocols.add(f.protocol);
  }
  for (const t of matchingTimeline) {
    if (t.protocol && t.protocol !== 'Unavailable') protocols.add(t.protocol);
  }

  return {
    ip,
    totalPackets,
    totalBytes,
    associatedAlerts: associatedAlerts ?? (matchingFindings.length > 0 ? matchingFindings.length : null),
    threatClassifications: Array.from(classes),
    matchingStats,
    matchingFindings,
    matchingTimeline,
    protocols: Array.from(protocols),
  };
}

export function isDuplicatePcapSubmission(
  fileName: string,
  fileSizeBytes: number,
  inFlightFingerprint: string | null,
  candidateFingerprint: string,
  existingJobs: PcapAnalysisJob[]
): { duplicate: boolean; reason?: string; existingJob?: PcapAnalysisJob } {
  if (inFlightFingerprint && inFlightFingerprint === candidateFingerprint) {
    return {
      duplicate: true,
      reason: 'An identical capture file is already being uploaded or analyzed.',
    };
  }
  const cleanName = sanitizeFileName(fileName).toLowerCase();
  const match = existingJobs.find(
    (j) =>
      !j.isTestFixture &&
      j.fileName.toLowerCase() === cleanName &&
      j.fileSizeBytes === fileSizeBytes &&
      (j.status === 'completed' || j.status === 'queued')
  );
  if (match) {
    return {
      duplicate: true,
      reason: `"${match.fileName}" (${fileSizeBytes.toLocaleString()} bytes) was already analyzed (${match.analysisId ?? match.id}).`,
      existingJob: match,
    };
  }
  return { duplicate: false };
}

export function buildAiEvidenceFromPcapJob(
  job: PcapAnalysisJob,
  focusedFinding?: PcapFinding | null
): AiAnalysisRequest['evidenceContext'] {
  return {
    isDemoContext: Boolean(job.isTestFixture),
    pcapFinding: focusedFinding ?? null,
    pcapJob: {
      id: job.id,
      analysisId: job.analysisId ?? job.id,
      fileName: job.fileName,
      fileSizeBytes: job.fileSizeBytes,
      sha256: job.sha256,
      status: job.status,
      mlServiceStatus: job.mlServiceStatus,
      trafficSummary: job.trafficSummary ?? null,
      protocolBreakdown: job.protocolBreakdown ?? null,
      findings: (job.findings ?? []).slice(0, 12),
      ipStatistics: (job.ipStatistics ?? []).slice(0, 12),
      timeline: (job.timeline ?? []).slice(0, 15),
      modelInformation: job.modelInformation ?? null,
      processingTimeSeconds: job.processingTimeSeconds ?? null,
      isTestFixture: job.isTestFixture,
      createdAt: job.createdAt,
    },
  };
}
