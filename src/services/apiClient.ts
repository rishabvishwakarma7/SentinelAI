import type {
  AiAnalysisRequest,
  AiAnalysisResponse,
  AuditLogEntry,
  FlowDetectPayload,
  FlowDetectResponse,
  MlModelsResponse,
  MlServiceHealth,
  PcapAnalysisConfig,
  PcapAnalysisJob,
  PcapAnalysisMetadata,
  UserRole,
} from '../types/sentinel.ts';

async function fetchJsonWithTimeout<T>(
  input: RequestInfo | URL,
  init?: RequestInit,
  timeoutMs: number = 15000
): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const headers = new Headers(init?.headers);
    if (!headers.has('Accept')) {
      headers.set('Accept', 'application/json');
    }

    const res = await fetch(input, {
      ...init,
      headers,
      credentials: init?.credentials ?? 'same-origin',
      signal: controller.signal,
    });
    const contentType = (res.headers.get('content-type') ?? '').toLowerCase();
    const text = await res.text();
    const trimmed = text.trim();

    if (!trimmed) {
      if (!res.ok) {
        throw new Error(`Request failed with empty response (HTTP ${res.status}).`);
      }
      throw new Error(
        `Server returned an empty response instead of JSON (HTTP ${res.status}). Please retry.`
      );
    }

    let parsed: unknown = null;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      const looksLikeHtml =
        contentType.includes('text/html') ||
        /^<!doctype\s+html/i.test(trimmed) ||
        /^<html[\s>]/i.test(trimmed);
      if (looksLikeHtml) {
        throw new Error(
          `Backend API returned an HTML page instead of JSON (HTTP ${res.status}). Refresh the page if your preview session expired, or verify the SentinelAI Node server is running.`
        );
      }
      throw new Error(`Invalid JSON response from server (HTTP ${res.status}).`);
    }

    if (!res.ok) {
      const errObj =
        parsed && typeof parsed === 'object' ? (parsed as { error?: string }) : {};
      throw new Error(errObj.error || `Request failed with HTTP ${res.status}.`);
    }
    return parsed as T;
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('Request timed out waiting for SentinelAI backend.');
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function fetchMlHealth(): Promise<MlServiceHealth> {
  return fetchJsonWithTimeout<MlServiceHealth>('/api/v1/health', undefined, 7000);
}

export async function fetchMlModels(): Promise<MlModelsResponse> {
  return fetchJsonWithTimeout<MlModelsResponse>('/api/v1/models', undefined, 8000);
}

export interface UploadPcapParams {
  file: File;
  orgId: string;
  actorUid: string;
  actorRole?: UserRole;
  authToken?: string | null;
  analysisConfig?: PcapAnalysisConfig;
  metadata?: Partial<PcapAnalysisMetadata>;
  onProgress: (percent: number) => void;
  onUploadComplete?: () => void;
  onRegisterAbort?: (abortFn: () => void) => void;
}

export function uploadPcapForAnalysis(
  params: UploadPcapParams
): Promise<PcapAnalysisJob & { error?: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/v1/analyze/pcap');
    xhr.timeout = 45000;
    xhr.setRequestHeader('x-org-id', params.orgId);
    xhr.setRequestHeader('x-actor-uid', params.actorUid);
    if (params.actorRole) {
      xhr.setRequestHeader('x-actor-role', params.actorRole);
    }
    if (params.authToken) {
      xhr.setRequestHeader('Authorization', `Bearer ${params.authToken}`);
    }

    params.onRegisterAbort?.(() => {
      xhr.abort();
    });

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        const pct = Math.min(100, Math.round((event.loaded / event.total) * 100));
        params.onProgress(pct);
      }
    };

    xhr.upload.onload = () => {
      params.onProgress(100);
      params.onUploadComplete?.();
    };

    xhr.onload = () => {
      try {
        const parsed = JSON.parse(xhr.responseText) as PcapAnalysisJob & { error?: string };
        if (xhr.status >= 400 && !parsed.sha256) {
          reject(new Error(parsed.error || `Upload failed with HTTP ${xhr.status}`));
          return;
        }
        resolve(parsed);
      } catch {
        reject(new Error(`Unexpected response from server (HTTP ${xhr.status})`));
      }
    };

    xhr.onabort = () => reject(new Error('PCAP upload cancelled by analyst.'));
    xhr.ontimeout = () => reject(new Error('PCAP upload timed out waiting for server response.'));
    xhr.onerror = () => reject(new Error('Network error occurred during PCAP upload.'));

    const formData = new FormData();
    formData.append('orgId', params.orgId);
    if (params.analysisConfig) {
      formData.append('analysis_config', JSON.stringify(params.analysisConfig));
    }
    if (params.metadata) {
      formData.append(
        'metadata',
        JSON.stringify({
          ...params.metadata,
          orgId: params.orgId,
          actorUid: params.actorUid,
          submittedAt: new Date().toISOString(),
        })
      );
    }
    formData.append('file', params.file);
    xhr.send(formData);
  });
}

export async function fetchPcapAnalysisDetails(
  analysisId: string,
  orgId: string,
  actorUid: string
): Promise<{ available: boolean; job?: PcapAnalysisJob; error?: string }> {
  try {
    const res = await fetch(
      `/api/v1/analyze/pcap/${encodeURIComponent(analysisId)}?orgId=${encodeURIComponent(orgId)}`,
      {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'x-org-id': orgId,
          'x-actor-uid': actorUid,
        },
      }
    );
    const data = (await res.json()) as { available?: boolean; job?: PcapAnalysisJob; error?: string };
    if (res.ok && data.available && data.job) {
      return { available: true, job: data.job };
    }
    return {
      available: false,
      error: data.error || `Analysis details unavailable (HTTP ${res.status}).`,
    };
  } catch {
    return {
      available: false,
      error: 'Unable to retrieve PCAP analysis details from backend.',
    };
  }
}

export async function detectSingleFlow(payload: FlowDetectPayload): Promise<FlowDetectResponse> {
  return fetchJsonWithTimeout<FlowDetectResponse>(
    '/api/v1/detect/flow',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    10000
  );
}

export async function invokeAiAnalyst(
  request: AiAnalysisRequest,
  orgId: string,
  actorUid: string
): Promise<AiAnalysisResponse> {
  const data = await fetchJsonWithTimeout<Partial<AiAnalysisResponse>>(
    '/api/ai/analyze',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'x-org-id': orgId,
        'x-actor-uid': actorUid,
      },
      body: JSON.stringify({ ...request, orgId }),
    },
    45000
  );

  if (
    !data ||
    typeof data !== 'object' ||
    (typeof data.executiveSummary !== 'string' && !Array.isArray(data.observedFacts))
  ) {
    throw new Error('AI Security Analyst returned an incomplete response payload.');
  }

  return {
    model: typeof data.model === 'string' ? data.model : 'gemini-4-hydrogen',
    generatedAt: typeof data.generatedAt === 'string' ? data.generatedAt : new Date().toISOString(),
    observedFacts: Array.isArray(data.observedFacts) ? data.observedFacts : [],
    detectionEngineFindings: Array.isArray(data.detectionEngineFindings)
      ? data.detectionEngineFindings
      : [],
    hypotheses: Array.isArray(data.hypotheses) ? data.hypotheses : [],
    investigationSteps: Array.isArray(data.investigationSteps) ? data.investigationSteps : [],
    mitreMappings: Array.isArray(data.mitreMappings) ? data.mitreMappings : [],
    classificationExplanation:
      typeof data.classificationExplanation === 'string' ? data.classificationExplanation : '',
    attackExplanation:
      typeof data.attackExplanation === 'string' ? data.attackExplanation : '',
    potentialImpact: typeof data.potentialImpact === 'string' ? data.potentialImpact : '',
    incidentReport: typeof data.incidentReport === 'string' ? data.incidentReport : '',
    executiveSummary: typeof data.executiveSummary === 'string' ? data.executiveSummary : '',
    dataLimitations: Array.isArray(data.dataLimitations) ? data.dataLimitations : [],
  };
}

export async function fetchServerAuditLogs(orgId: string): Promise<AuditLogEntry[]> {
  try {
    const data = await fetchJsonWithTimeout<{ logs?: AuditLogEntry[] }>(
      `/api/audit-logs?orgId=${encodeURIComponent(orgId)}`,
      undefined,
      8000
    );
    return Array.isArray(data.logs) ? data.logs : [];
  } catch {
    return [];
  }
}

export async function postServerAuditLog(
  orgId: string,
  actorUid: string,
  action: string,
  resourceType: string,
  resourceId: string,
  details: string
): Promise<void> {
  try {
    await fetchJsonWithTimeout(
      '/api/audit-logs',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orgId, actorUid, action, resourceType, resourceId, details }),
      },
      6000
    );
  } catch {
    // Non-blocking audit mirror; Firestore audit log persists independently when signed in
  }
}
