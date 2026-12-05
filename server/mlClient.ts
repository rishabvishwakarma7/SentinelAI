import type {
  AttackCategory,
  MlModelInfo,
  MlModelsResponse,
  MlServiceHealth,
  NetworkFlow,
  PcapAnalysisConfig,
  PcapAnalysisMetadata,
  PcapWorkflowState,
  SuspiciousIpSummary,
  SuspiciousTimelinePoint,
} from '../src/types/sentinel.ts';
import {
  type NormalizedBackendPcapResult,
  validateAndNormalizePcapResponse,
} from '../src/utils/pcapAnalysisContract.ts';

const DEFAULT_ML_URL = 'http://localhost:8000';
const DEFAULT_TIMEOUT_MS = 20000;
const DEFAULT_PCAP_TIMEOUT_MS = 30000;

export const ENGINE_DISCONNECTED_MESSAGE =
  'Detection Engine Disconnected — PCAP analysis cannot currently be performed.';

export function isControlPlaneConflictWithoutExplicitMlUrl(): boolean {
  const hasExplicitUrl = Boolean((process.env.ML_SERVICE_URL ?? '').trim());
  return !hasExplicitUrl && process.env.CONTROL_PLANE_PORT === '8000';
}

export function getConfiguredMlServiceUrl(): string {
  const raw = (process.env.ML_SERVICE_URL ?? '').trim();
  if (!raw) {
    return isControlPlaneConflictWithoutExplicitMlUrl()
      ? 'Not configured (set ML_SERVICE_URL)'
      : DEFAULT_ML_URL;
  }
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return DEFAULT_ML_URL;
    }
    return parsed.origin + parsed.pathname.replace(/\/+$/, '');
  } catch {
    return DEFAULT_ML_URL;
  }
}

function getTimeoutMs(): number {
  const parsed = Number(process.env.ML_SERVICE_TIMEOUT_MS ?? DEFAULT_TIMEOUT_MS);
  if (!Number.isFinite(parsed) || parsed < 1000 || parsed > 120000) {
    return DEFAULT_TIMEOUT_MS;
  }
  return parsed;
}

export function getPcapUploadTimeoutMs(): number {
  const parsed = Number(
    process.env.PCAP_UPLOAD_TIMEOUT_MS ?? process.env.ML_SERVICE_TIMEOUT_MS ?? DEFAULT_PCAP_TIMEOUT_MS
  );
  if (!Number.isFinite(parsed) || parsed < 2000 || parsed > 180000) {
    return DEFAULT_PCAP_TIMEOUT_MS;
  }
  return parsed;
}

export async function checkMlHealth(): Promise<MlServiceHealth> {
  const serviceUrl = getConfiguredMlServiceUrl();
  const checkedAt = new Date().toISOString();
  if (isControlPlaneConflictWithoutExplicitMlUrl()) {
    return {
      connected: false,
      status: 'disconnected',
      serviceUrl,
      checkedAt,
      error:
        'Detection Engine Disconnected — No external Python FastAPI ML service is configured. Set ML_SERVICE_URL to connect.',
    };
  }

  const startedAt = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.min(getTimeoutMs(), 4000));

  try {
    const res = await fetch(`${serviceUrl}/api/v1/health`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    const latencyMs = Date.now() - startedAt;
    if (!res.ok) {
      return {
        connected: false,
        status: 'disconnected',
        serviceUrl,
        checkedAt,
        latencyMs,
        error: `Detection Engine Disconnected (HTTP ${res.status}).`,
      };
    }
    const payload = (await res.json()) as Record<string, unknown>;
    return {
      connected: true,
      status: 'connected',
      serviceUrl,
      checkedAt,
      latencyMs,
      version: typeof payload.version === 'string' ? payload.version : undefined,
      uptimeSeconds: typeof payload.uptime_seconds === 'number' ? payload.uptime_seconds : undefined,
    };
  } catch (err) {
    const latencyMs = Date.now() - startedAt;
    const msg =
      err instanceof Error && err.name === 'AbortError'
        ? 'Detection Engine Disconnected (request timed out).'
        : 'Detection Engine Disconnected. External Python FastAPI ML service is unreachable.';
    return {
      connected: false,
      status: 'disconnected',
      serviceUrl,
      checkedAt,
      latencyMs,
      error: msg,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchMlModels(): Promise<MlModelsResponse> {
  if (isControlPlaneConflictWithoutExplicitMlUrl()) {
    return {
      connected: false,
      models: [],
      error:
        'Detection Engine Disconnected — Configure ML_SERVICE_URL to query your external Python FastAPI ML service.',
    };
  }

  const serviceUrl = getConfiguredMlServiceUrl();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.min(getTimeoutMs(), 5000));

  try {
    const res = await fetch(`${serviceUrl}/api/v1/models`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) {
      return {
        connected: false,
        models: [],
        error: `Detection Engine Disconnected (HTTP ${res.status} on GET /api/v1/models).`,
      };
    }
    const data = (await res.json()) as { models?: Array<Record<string, unknown>> };
    const normalized: MlModelInfo[] = Array.isArray(data.models)
      ? data.models.map((m) => ({
          id: typeof m.id === 'string' ? m.id : String(m.name ?? 'model'),
          name: typeof m.name === 'string' ? m.name : 'Unnamed Model',
          modelType: typeof m.model_type === 'string' ? (m.model_type as MlModelInfo['modelType']) : undefined,
          version: typeof m.version === 'string' ? m.version : 'unknown',
          framework: typeof m.framework === 'string' ? m.framework : 'Python FastAPI',
          supportedCategories: Array.isArray(m.supported_categories)
            ? (m.supported_categories as AttackCategory[])
            : Array.isArray(m.supportedCategories)
              ? (m.supportedCategories as AttackCategory[])
              : [],
          status: m.status === 'loaded' || m.status === 'unloaded' ? m.status : 'unknown',
          lastTrainedAt:
            typeof m.last_trained_at === 'string'
              ? m.last_trained_at
              : typeof m.lastTrainedAt === 'string'
                ? m.lastTrainedAt
                : undefined,
          accuracy: typeof m.accuracy === 'number' ? m.accuracy : null,
          precision: typeof m.precision === 'number' ? m.precision : null,
          recall: typeof m.recall === 'number' ? m.recall : null,
          f1Score:
            typeof m.f1_score === 'number'
              ? m.f1_score
              : typeof m.f1Score === 'number'
                ? m.f1Score
                : null,
          falsePositiveRate:
            typeof m.false_positive_rate === 'number'
              ? m.false_positive_rate
              : typeof m.falsePositiveRate === 'number'
                ? m.falsePositiveRate
                : null,
        }))
      : [];
    return {
      connected: true,
      models: normalized,
    };
  } catch {
    return {
      connected: false,
      models: [],
      error: 'Detection Engine Disconnected. Start the Python FastAPI server and configure ML_SERVICE_URL.',
    };
  } finally {
    clearTimeout(timer);
  }
}

export interface MlPcapAnalysisOutcome {
  connected: boolean;
  workflowState: PcapWorkflowState;
  mlServiceStatus: string;
  normalized?: NormalizedBackendPcapResult;
  packetCount?: number;
  flowCount?: number;
  durationSeconds?: number;
  classifications?: Partial<Record<AttackCategory, number>>;
  protocolDistribution?: Record<string, number>;
  suspiciousIps?: SuspiciousIpSummary[];
  suspiciousTimeline?: SuspiciousTimelinePoint[];
  flaggedFlows?: NetworkFlow[];
  anomalies?: string[];
  error?: string;
}

export async function analyzePcapWithMl(params: {
  fileBuffer: Buffer;
  sanitizedFileName: string;
  fileSizeBytes: number;
  sha256: string;
  format: 'pcap' | 'pcapng';
  endianness?: 'little' | 'big';
  orgId: string;
  analysisId: string;
  analysisConfig?: PcapAnalysisConfig;
  analysisMetadata?: PcapAnalysisMetadata;
}): Promise<MlPcapAnalysisOutcome> {
  const serviceUrl = getConfiguredMlServiceUrl();
  const hasExplicitMlUrl = Boolean((process.env.ML_SERVICE_URL ?? '').trim());
  if (!hasExplicitMlUrl) {
    const health = await checkMlHealth();
    if (!health.connected) {
      return {
        connected: false,
        workflowState: 'ENGINE_DISCONNECTED',
        mlServiceStatus: 'disconnected',
        error: ENGINE_DISCONNECTED_MESSAGE,
      };
    }
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), getPcapUploadTimeoutMs());

  try {
    const form = new FormData();
    const blob = new Blob([new Uint8Array(params.fileBuffer)], { type: 'application/vnd.tcpdump.pcap' });
    form.append('file', blob, params.sanitizedFileName);
    form.append('org_id', params.orgId);
    if (params.analysisConfig) {
      form.append('analysis_config', JSON.stringify(params.analysisConfig));
    }
    if (params.analysisMetadata) {
      form.append('metadata', JSON.stringify(params.analysisMetadata));
    }

    const res = await fetch(`${serviceUrl}/api/v1/analyze/pcap`, {
      method: 'POST',
      body: form,
      signal: controller.signal,
    });

    const text = await res.text();
    let rawJson: unknown = null;
    try {
      rawJson = text ? JSON.parse(text) : null;
    } catch {
      rawJson = null;
    }

    // Distinguish upstream gateway/service unavailability vs backend capture processing error
    if (res.status === 502 || res.status === 503 || res.status === 504) {
      return {
        connected: false,
        workflowState: 'ENGINE_DISCONNECTED',
        mlServiceStatus: 'disconnected',
        error: ENGINE_DISCONNECTED_MESSAGE,
      };
    }

    if (!res.ok) {
      const errDetail =
        rawJson && typeof rawJson === 'object'
          ? String(
              (rawJson as Record<string, unknown>).error ??
                (rawJson as Record<string, unknown>).detail ??
                (rawJson as Record<string, unknown>).message ??
                `Detection engine returned HTTP ${res.status}`
            ).slice(0, 400)
          : `Detection engine failed to process capture (HTTP ${res.status}).`;
      return {
        connected: true,
        workflowState: 'FAILED',
        mlServiceStatus: 'failed',
        error: errDetail,
      };
    }

    const normalized = validateAndNormalizePcapResponse(rawJson, {
      analysisId: params.analysisId,
      filename: params.sanitizedFileName,
      fileSizeBytes: params.fileSizeBytes,
      sha256: params.sha256,
      format: params.format,
      endianness: params.endianness,
    });

    if (!normalized.validContract || normalized.status === 'failed') {
      return {
        connected: true,
        workflowState: 'FAILED',
        mlServiceStatus: 'failed',
        normalized,
        error: normalized.error ?? 'Detection engine reported an analysis failure.',
      };
    }

    const rawObj = (rawJson && typeof rawJson === 'object' ? rawJson : {}) as Record<string, unknown>;

    return {
      connected: true,
      workflowState: 'COMPLETED',
      mlServiceStatus: 'completed',
      normalized,
      packetCount: normalized.trafficSummary?.totalPackets ?? undefined,
      flowCount: normalized.trafficSummary?.totalFlows ?? undefined,
      durationSeconds: normalized.trafficSummary?.captureDurationSeconds ?? undefined,
      classifications: normalized.classifications ?? undefined,
      protocolDistribution: normalized.protocolBreakdown?.raw ?? undefined,
      suspiciousIps: Array.isArray(rawObj.suspicious_ips)
        ? (rawObj.suspicious_ips as SuspiciousIpSummary[])
        : undefined,
      suspiciousTimeline: Array.isArray(rawObj.suspicious_timeline)
        ? (rawObj.suspicious_timeline as SuspiciousTimelinePoint[])
        : undefined,
      flaggedFlows: Array.isArray(rawObj.flagged_flows) ? (rawObj.flagged_flows as NetworkFlow[]) : undefined,
      anomalies: normalized.anomalies ?? undefined,
    };
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === 'AbortError';
    return {
      connected: false,
      workflowState: 'ENGINE_DISCONNECTED',
      mlServiceStatus: 'disconnected',
      error: isTimeout
        ? `${ENGINE_DISCONNECTED_MESSAGE} (Request timed out.)`
        : ENGINE_DISCONNECTED_MESSAGE,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchPcapAnalysisByIdFromMl(
  analysisId: string,
  orgId: string
): Promise<{
  available: boolean;
  connected: boolean;
  normalized?: NormalizedBackendPcapResult;
  error?: string;
}> {
  const serviceUrl = getConfiguredMlServiceUrl();
  const hasExplicitMlUrl = Boolean((process.env.ML_SERVICE_URL ?? '').trim());
  if (!hasExplicitMlUrl) {
    const health = await checkMlHealth();
    if (!health.connected) {
      return {
        available: false,
        connected: false,
        error: ENGINE_DISCONNECTED_MESSAGE,
      };
    }
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.min(getTimeoutMs(), 8000));

  try {
    const res = await fetch(
      `${serviceUrl}/api/v1/analyze/pcap/${encodeURIComponent(analysisId)}?org_id=${encodeURIComponent(orgId)}`,
      {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      }
    );

    if (res.status === 404 || res.status === 405 || res.status === 501) {
      return {
        available: false,
        connected: true,
        error: 'Analysis details unavailable: remote engine does not have this capture record.',
      };
    }

    if (!res.ok) {
      return {
        available: false,
        connected: false,
        error: `Detection Engine returned HTTP ${res.status} while retrieving analysis.`,
      };
    }

    const raw = (await res.json()) as unknown;
    const normalized = validateAndNormalizePcapResponse(raw, {
      analysisId,
      filename: 'retrieved-capture.pcap',
      fileSizeBytes: 0,
      sha256: '',
    });

    if (!normalized.validContract) {
      return {
        available: false,
        connected: true,
        error: normalized.error ?? 'Invalid analysis payload returned from remote engine.',
      };
    }

    return {
      available: true,
      connected: true,
      normalized,
    };
  } catch {
    return {
      available: false,
      connected: false,
      error: ENGINE_DISCONNECTED_MESSAGE,
    };
  } finally {
    clearTimeout(timer);
  }
}

export interface FlowDetectionInput {
  sourceIp: string;
  sourcePort: number;
  destinationIp: string;
  destinationPort: number;
  protocol: string;
  bytesSent: number;
  bytesReceived: number;
  packetCount: number;
  durationMs: number;
}

export interface MlFlowDetectionOutcome {
  connected: boolean;
  mlServiceStatus: string;
  classification?: AttackCategory;
  confidence?: number;
  anomalyScore?: number;
  modelVersion?: string;
  error?: string;
}

export async function detectFlowWithMl(
  flow: FlowDetectionInput,
  orgId: string
): Promise<MlFlowDetectionOutcome> {
  if (isControlPlaneConflictWithoutExplicitMlUrl()) {
    return {
      connected: false,
      mlServiceStatus: 'disconnected',
      error: 'Detection Engine Disconnected. Configure ML_SERVICE_URL for live flow inference.',
    };
  }
  const serviceUrl = getConfiguredMlServiceUrl();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.min(getTimeoutMs(), 8000));

  try {
    const res = await fetch(`${serviceUrl}/api/v1/detect/flow`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        org_id: orgId,
        flow: {
          src_ip: flow.sourceIp,
          src_port: flow.sourcePort,
          dst_ip: flow.destinationIp,
          dst_port: flow.destinationPort,
          protocol: flow.protocol,
          bytes_sent: flow.bytesSent,
          bytes_received: flow.bytesReceived,
          packet_count: flow.packetCount,
          duration_ms: flow.durationMs,
        },
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      return {
        connected: false,
        mlServiceStatus: 'disconnected',
        error: `Detection Engine Disconnected (HTTP ${res.status} on POST /api/v1/detect/flow).`,
      };
    }

    const payload = (await res.json()) as Record<string, unknown>;
    return {
      connected: true,
      mlServiceStatus: 'completed',
      classification: payload.classification as AttackCategory | undefined,
      confidence: typeof payload.confidence === 'number' ? payload.confidence : undefined,
      anomalyScore: typeof payload.anomaly_score === 'number' ? payload.anomaly_score : undefined,
      modelVersion: typeof payload.model_version === 'string' ? payload.model_version : undefined,
    };
  } catch {
    return {
      connected: false,
      mlServiceStatus: 'disconnected',
      error: 'Detection Engine Disconnected. Live flow inference unavailable.',
    };
  } finally {
    clearTimeout(timer);
  }
}
