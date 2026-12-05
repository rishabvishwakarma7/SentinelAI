import 'dotenv/config';
import crypto from 'node:crypto';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import multer from 'multer';
import { WebSocket, WebSocketServer } from 'ws';
import { createServer as createViteServer } from 'vite';
import {
  formatBytes,
  getConfiguredMaxPcapBytes,
  validatePcapBuffer,
} from './src/utils/pcapValidator.ts';
import { DEFAULT_PCAP_ANALYSIS_CONFIG } from './src/utils/pcapAnalysisContract.ts';
import type {
  AiAnalysisRequest,
  NetworkSensor,
  PcapAnalysisConfig,
  PcapAnalysisJob,
  PcapAnalysisMetadata,
} from './src/types/sentinel.ts';
import {
  analyzePcapWithMl,
  checkMlHealth,
  detectFlowWithMl,
  ENGINE_DISCONNECTED_MESSAGE,
  fetchMlModels,
  fetchPcapAnalysisByIdFromMl,
} from './server/mlClient.ts';
import { GeminiUnavailableError, runAiSecurityAnalysis } from './server/geminiAnalyst.ts';
import {
  aiAnalysisLimiter,
  canActorAnalyzePcap,
  extractActorContext,
  generalApiLimiter,
  getServerAuditLogs,
  isValidIpv4OrV6,
  pcapUploadLimiter,
  recordServerAuditLog,
  sanitizeOrgId,
  securityHeadersMiddleware,
  writeConfinedTempPcap,
} from './server/securityMiddleware.ts';

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';
const CONFIGURED_MAX_PCAP_BYTES = getConfiguredMaxPcapBytes();

// Connected live sensors registry (isolated by orgId). Starts empty: 0 real sensors connected.
const liveSensorsByOrg = new Map<string, Map<string, NetworkSensor>>();

// Bounded org-scoped cache of analyzed PCAP metadata/results (never stores raw PCAP binaries)
const pcapAnalysisStoreByOrg = new Map<string, Map<string, PcapAnalysisJob>>();
const inFlightPcapHashes = new Set<string>();
const MAX_CACHED_ANALYSES_PER_ORG = 50;

function storeOrgPcapJob(orgId: string, job: PcapAnalysisJob): void {
  let orgMap = pcapAnalysisStoreByOrg.get(orgId);
  if (!orgMap) {
    orgMap = new Map<string, PcapAnalysisJob>();
    pcapAnalysisStoreByOrg.set(orgId, orgMap);
  }
  const key = job.analysisId ?? job.id;
  if (orgMap.has(key)) {
    orgMap.delete(key);
  }
  orgMap.set(key, job);
  if (orgMap.size > MAX_CACHED_ANALYSES_PER_ORG) {
    const oldestKey = orgMap.keys().next().value;
    if (oldestKey) orgMap.delete(oldestKey);
  }
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: CONFIGURED_MAX_PCAP_BYTES,
    files: 1,
  },
});

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(securityHeadersMiddleware);
  app.use(express.json({ limit: '1mb' }));

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  interface ClientMeta {
    orgId: string;
  }
  const clientMetaMap = new WeakMap<WebSocket, ClientMeta>();
  const sseClients = new Map<express.Response, ClientMeta>();

  function broadcastToOrg(orgId: string, eventType: string, payload: unknown) {
    const message = JSON.stringify({
      type: eventType,
      orgId,
      timestamp: new Date().toISOString(),
      payload,
    });
    for (const client of wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        const meta = clientMetaMap.get(client);
        if (!meta || meta.orgId === orgId) {
          client.send(message);
        }
      }
    }
    const sseFrame = `data: ${message}\n\n`;
    for (const [res, meta] of sseClients.entries()) {
      if (!res.writableEnded && meta.orgId === orgId) {
        res.write(sseFrame);
      }
    }
  }

  wss.on('connection', async (ws) => {
    const defaultOrgId = 'org-demo-default';
    clientMetaMap.set(ws, { orgId: defaultOrgId });

    const mlHealth = await checkMlHealth();
    const connectedSensorCount = liveSensorsByOrg.get(defaultOrgId)?.size ?? 0;
    ws.send(
      JSON.stringify({
        type: 'ws:init',
        timestamp: new Date().toISOString(),
        payload: {
          mlHealth,
          connectedSensorCount,
        },
      })
    );

    ws.on('message', (raw) => {
      try {
        const parsed = JSON.parse(raw.toString()) as { type?: string; orgId?: string };
        if (parsed.type === 'subscribe' && parsed.orgId) {
          const orgId = sanitizeOrgId(parsed.orgId);
          clientMetaMap.set(ws, { orgId });
          const orgSensors = Array.from(liveSensorsByOrg.get(orgId)?.values() ?? []);
          ws.send(
            JSON.stringify({
              type: 'sensors:snapshot',
              orgId,
              timestamp: new Date().toISOString(),
              payload: { sensors: orgSensors },
            })
          );
        }
      } catch {
        // Ignore malformed client WS messages
      }
    });
  });

  // Apply general rate limiter to API routes (stream endpoint opens 1 persistent connection per session)
  app.use('/api', generalApiLimiter);

  // Server-Sent Events live broker stream fallback when WebSocket upgrades are unavailable
  app.get('/api/stream', async (req, res) => {
    const orgId = sanitizeOrgId(req.query.orgId ?? req.headers['x-org-id']);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    sseClients.set(res, { orgId });

    const mlHealth = await checkMlHealth();
    const orgSensors = Array.from(liveSensorsByOrg.get(orgId)?.values() ?? []);
    if (!res.writableEnded) {
      res.write(
        `data: ${JSON.stringify({
          type: 'ws:init',
          orgId,
          timestamp: new Date().toISOString(),
          payload: {
            mlHealth,
            connectedSensorCount: orgSensors.length,
          },
        })}\n\n`
      );
      res.write(
        `data: ${JSON.stringify({
          type: 'sensors:snapshot',
          orgId,
          timestamp: new Date().toISOString(),
          payload: { sensors: orgSensors },
        })}\n\n`
      );
    }

    const keepalive = setInterval(() => {
      if (!res.writableEnded) {
        res.write(': keepalive\n\n');
      }
    }, 20000);

    req.on('close', () => {
      clearInterval(keepalive);
      sseClients.delete(res);
    });
  });

  // Health check for SentinelAI server
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'sentinelai-api',
      timestamp: new Date().toISOString(),
      autoBlockingEnabled: false,
      maxPcapBytes: CONFIGURED_MAX_PCAP_BYTES,
    });
  });

  // External Python FastAPI ML Service Contract: GET /api/v1/health
  app.get('/api/v1/health', async (_req, res) => {
    const health = await checkMlHealth();
    res.status(200).json(health);
  });

  // External Python FastAPI ML Service Contract: GET /api/v1/models
  app.get('/api/v1/models', async (_req, res) => {
    const modelsResult = await fetchMlModels();
    res.status(200).json(modelsResult);
  });

  // External Python FastAPI ML Service Contract: POST /api/v1/analyze/pcap
  app.post('/api/v1/analyze/pcap', pcapUploadLimiter, (req, res) => {
    upload.single('file')(req, res, async (uploadErr) => {
      if (uploadErr) {
        if (uploadErr instanceof multer.MulterError && uploadErr.code === 'LIMIT_FILE_SIZE') {
          res.status(413).json({
            error: `Uploaded PCAP file exceeds the ${formatBytes(CONFIGURED_MAX_PCAP_BYTES)} size limit.`,
          });
          return;
        }
        res.status(400).json({ error: 'Invalid multipart PCAP upload request.' });
        return;
      }

      const actor = extractActorContext(req);
      if (!actor.validAuthHeader) {
        res.status(401).json({ error: 'Malformed Authorization header.' });
        return;
      }
      if (!canActorAnalyzePcap(actor.role)) {
        res.status(403).json({
          error: 'Insufficient permissions: viewer role cannot submit PCAP captures for analysis.',
        });
        return;
      }

      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'No PCAP file provided in multipart field "file".' });
        return;
      }

      const validation = validatePcapBuffer(
        new Uint8Array(file.buffer),
        file.originalname,
        CONFIGURED_MAX_PCAP_BYTES,
        file.size
      );
      if (!validation.valid) {
        res.status(400).json({
          error: validation.error ?? 'PCAP validation failed.',
          validation,
        });
        return;
      }

      const sha256 = crypto.createHash('sha256').update(file.buffer).digest('hex');
      const inFlightKey = `${actor.orgId}:${sha256}`;
      if (inFlightPcapHashes.has(inFlightKey)) {
        res.status(409).json({
          error: 'Duplicate submission blocked: an identical capture file is currently being analyzed.',
        });
        return;
      }

      let analysisConfig: PcapAnalysisConfig = { ...DEFAULT_PCAP_ANALYSIS_CONFIG };
      if (typeof req.body?.analysis_config === 'string' && req.body.analysis_config.trim()) {
        try {
          const parsedCfg = JSON.parse(req.body.analysis_config) as Partial<PcapAnalysisConfig>;
          analysisConfig = {
            deepPacketInspection: Boolean(
              parsedCfg.deepPacketInspection ?? DEFAULT_PCAP_ANALYSIS_CONFIG.deepPacketInspection
            ),
            behavioralAnomalyDetection: Boolean(
              parsedCfg.behavioralAnomalyDetection ??
                DEFAULT_PCAP_ANALYSIS_CONFIG.behavioralAnomalyDetection
            ),
            dnsSuspiciousActivityDetection: Boolean(
              parsedCfg.dnsSuspiciousActivityDetection ??
                DEFAULT_PCAP_ANALYSIS_CONFIG.dnsSuspiciousActivityDetection
            ),
            mlClassificationEnabled: Boolean(
              parsedCfg.mlClassificationEnabled ?? DEFAULT_PCAP_ANALYSIS_CONFIG.mlClassificationEnabled
            ),
            confidenceThreshold:
              typeof parsedCfg.confidenceThreshold === 'number' &&
              Number.isFinite(parsedCfg.confidenceThreshold)
                ? Math.max(0, Math.min(100, parsedCfg.confidenceThreshold))
                : DEFAULT_PCAP_ANALYSIS_CONFIG.confidenceThreshold,
          };
        } catch {
          res.status(400).json({ error: 'Invalid JSON in multipart field "analysis_config".' });
          return;
        }
      }

      let analysisMetadata: PcapAnalysisMetadata = {
        orgId: actor.orgId,
        actorUid: actor.actorUid,
        submittedAt: new Date().toISOString(),
      };
      if (typeof req.body?.metadata === 'string' && req.body.metadata.trim()) {
        try {
          const parsedMeta = JSON.parse(req.body.metadata) as Partial<PcapAnalysisMetadata>;
          analysisMetadata = {
            orgId: actor.orgId,
            actorUid: actor.actorUid,
            sourceLabel:
              typeof parsedMeta.sourceLabel === 'string'
                ? parsedMeta.sourceLabel.trim().slice(0, 120)
                : undefined,
            notes:
              typeof parsedMeta.notes === 'string' ? parsedMeta.notes.trim().slice(0, 400) : undefined,
            submittedAt: new Date().toISOString(),
          };
        } catch {
          res.status(400).json({ error: 'Invalid JSON in multipart field "metadata".' });
          return;
        }
      }

      const analysisId = `pcap-${sha256.slice(0, 12)}-${Date.now().toString(36)}`;
      inFlightPcapHashes.add(inFlightKey);
      let tempHandle: Awaited<ReturnType<typeof writeConfinedTempPcap>> | null = null;

      try {
        // Confined non-executable temporary file lifecycle with guaranteed cleanup
        tempHandle = await writeConfinedTempPcap(file.buffer, validation.sanitizedFileName);

        const mlOutcome = await analyzePcapWithMl({
          fileBuffer: file.buffer,
          sanitizedFileName: validation.sanitizedFileName,
          fileSizeBytes: validation.fileSizeBytes,
          sha256,
          format: validation.format ?? 'pcap',
          endianness: validation.endianness,
          orgId: actor.orgId,
          analysisId,
          analysisConfig,
          analysisMetadata,
        });

        const auditEntry = recordServerAuditLog({
          orgId: actor.orgId,
          orgOwnerUid: actor.actorUid,
          actorUid: actor.actorUid,
          action: 'pcap.analyze_requested',
          resourceType: 'pcap_job',
          resourceId: analysisId,
          details: `Validated ${validation.sanitizedFileName} (${validation.fileSizeBytes} bytes); workflow: ${mlOutcome.workflowState}`,
        });
        broadcastToOrg(actor.orgId, 'audit:new', auditEntry);

        const nowIso = new Date().toISOString();
        const norm = mlOutcome.normalized;
        const status: PcapAnalysisJob['status'] =
          mlOutcome.workflowState === 'COMPLETED'
            ? 'completed'
            : mlOutcome.workflowState === 'FAILED'
              ? 'failed'
              : 'ml_disconnected';

        const jobPayload: PcapAnalysisJob = {
          id: norm?.analysisId ?? analysisId,
          analysisId: norm?.analysisId ?? analysisId,
          orgId: actor.orgId,
          orgOwnerUid: actor.actorUid,
          createdByUid: actor.actorUid,
          fileName: validation.sanitizedFileName,
          fileSizeBytes: validation.fileSizeBytes,
          sha256,
          format: validation.format ?? 'pcap',
          endianness: validation.endianness,
          status,
          workflowState: mlOutcome.workflowState,
          mlServiceStatus: mlOutcome.mlServiceStatus,
          findingsSummary:
            mlOutcome.workflowState === 'COMPLETED'
              ? `${norm?.findingsCount ?? 0} finding(s) · Highest: ${norm?.highestSeverity ?? 'none'}`
              : mlOutcome.workflowState === 'FAILED'
                ? mlOutcome.error ?? 'Backend processing error'
                : ENGINE_DISCONNECTED_MESSAGE,
          findingsCount: norm?.findingsCount ?? (mlOutcome.workflowState === 'COMPLETED' ? 0 : null),
          highestSeverity: norm?.highestSeverity ?? null,
          analysisConfig,
          analysisMetadata,
          captureMetadata: norm?.captureMetadata ?? {
            format: validation.format ?? 'pcap',
            endianness: validation.endianness,
            sha256,
            fileSizeBytes: validation.fileSizeBytes,
          },
          trafficSummary: norm?.trafficSummary ?? null,
          protocolBreakdown: norm?.protocolBreakdown ?? null,
          ipStatistics: norm?.ipStatistics ?? null,
          findings: norm?.findings ?? null,
          timeline: norm?.timeline ?? null,
          modelInformation: norm?.modelInformation ?? null,
          processingTimeSeconds: norm?.processingTimeSeconds ?? null,
          packetCount: mlOutcome.packetCount ?? null,
          flowCount: mlOutcome.flowCount ?? null,
          durationSeconds: mlOutcome.durationSeconds ?? null,
          classifications: mlOutcome.classifications ?? null,
          protocolDistribution: mlOutcome.protocolDistribution ?? null,
          suspiciousIps: mlOutcome.suspiciousIps ?? null,
          suspiciousTimeline: mlOutcome.suspiciousTimeline ?? null,
          flaggedFlows: mlOutcome.flaggedFlows ?? null,
          anomalies: mlOutcome.anomalies ?? null,
          error: mlOutcome.error,
          createdAt: nowIso,
          updatedAt: nowIso,
        };

        storeOrgPcapJob(actor.orgId, jobPayload);
        broadcastToOrg(actor.orgId, 'pcap:updated', jobPayload);

        const httpStatus =
          mlOutcome.workflowState === 'COMPLETED'
            ? 200
            : mlOutcome.workflowState === 'FAILED'
              ? 422
              : 202;
        res.status(httpStatus).json(jobPayload);
      } finally {
        inFlightPcapHashes.delete(inFlightKey);
        if (tempHandle) {
          await tempHandle.cleanup();
        }
      }
    });
  });

  // Retrieve previously analyzed PCAP results by analysis_id (org-scoped server cache -> FastAPI fallback)
  app.get('/api/v1/analyze/pcap/:analysisId', async (req, res) => {
    const actor = extractActorContext(req);
    const analysisId = String(req.params.analysisId ?? '').trim().slice(0, 128);
    if (!analysisId || !/^[a-zA-Z0-9_\-]+$/.test(analysisId)) {
      res.status(400).json({ error: 'Invalid analysisId format.' });
      return;
    }

    const cached = pcapAnalysisStoreByOrg.get(actor.orgId)?.get(analysisId);
    if (cached) {
      res.status(200).json({ available: true, job: cached });
      return;
    }

    const remote = await fetchPcapAnalysisByIdFromMl(analysisId, actor.orgId);
    if (remote.available && remote.normalized) {
      const n = remote.normalized;
      const nowIso = new Date().toISOString();
      const restored: PcapAnalysisJob = {
        id: n.analysisId,
        analysisId: n.analysisId,
        orgId: actor.orgId,
        orgOwnerUid: actor.actorUid,
        createdByUid: actor.actorUid,
        fileName: n.filename,
        fileSizeBytes: n.captureMetadata.fileSizeBytes ?? 0,
        sha256: n.captureMetadata.sha256 ?? '',
        format: n.captureMetadata.format === 'pcapng' ? 'pcapng' : 'pcap',
        status: n.status === 'completed' ? 'completed' : 'failed',
        workflowState: n.status === 'completed' ? 'COMPLETED' : 'FAILED',
        mlServiceStatus: n.status,
        findingsCount: n.findingsCount,
        highestSeverity: n.highestSeverity,
        captureMetadata: n.captureMetadata,
        trafficSummary: n.trafficSummary,
        protocolBreakdown: n.protocolBreakdown,
        ipStatistics: n.ipStatistics,
        findings: n.findings,
        timeline: n.timeline,
        modelInformation: n.modelInformation,
        processingTimeSeconds: n.processingTimeSeconds,
        packetCount: n.trafficSummary?.totalPackets ?? null,
        flowCount: n.trafficSummary?.totalFlows ?? null,
        durationSeconds: n.trafficSummary?.captureDurationSeconds ?? null,
        classifications: n.classifications,
        protocolDistribution: n.protocolBreakdown?.raw ?? null,
        anomalies: n.anomalies,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      storeOrgPcapJob(actor.orgId, restored);
      res.status(200).json({ available: true, job: restored });
      return;
    }

    res.status(remote.connected ? 404 : 503).json({
      available: false,
      analysisId,
      error:
        remote.error ??
        'Analysis details unavailable: detailed results are not stored in browser storage and could not be retrieved from the backend.',
    });
  });

  // External Python FastAPI ML Service Contract: POST /api/v1/detect/flow
  app.post('/api/v1/detect/flow', async (req, res) => {
    const body = req.body as Record<string, unknown>;
    const orgId = sanitizeOrgId(body?.orgId ?? req.headers['x-org-id']);

    if (
      !isValidIpv4OrV6(body?.sourceIp) ||
      !isValidIpv4OrV6(body?.destinationIp) ||
      typeof body?.destinationPort !== 'number' ||
      body.destinationPort < 0 ||
      body.destinationPort > 65535
    ) {
      res.status(400).json({
        error: 'Invalid flow payload. Provide valid sourceIp, destinationIp, and destinationPort (0-65535).',
      });
      return;
    }

    const result = await detectFlowWithMl(
      {
        sourceIp: String(body.sourceIp).trim(),
        sourcePort: Number(body.sourcePort ?? 0),
        destinationIp: String(body.destinationIp).trim(),
        destinationPort: Number(body.destinationPort),
        protocol: typeof body.protocol === 'string' ? body.protocol.slice(0, 16) : 'TCP',
        bytesSent: Number(body.bytesSent ?? 0),
        bytesReceived: Number(body.bytesReceived ?? 0),
        packetCount: Number(body.packetCount ?? 1),
        durationMs: Number(body.durationMs ?? 1),
      },
      orgId
    );

    res.status(result.connected ? 200 : 200).json(result);
  });

  // Grounded Gemini AI Security Analyst endpoint
  app.post('/api/ai/analyze', aiAnalysisLimiter, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const body = req.body as Partial<AiAnalysisRequest> & { orgId?: string };
    const orgId = sanitizeOrgId(body?.orgId ?? req.headers['x-org-id']);
    const actorUid =
      typeof req.headers['x-actor-uid'] === 'string' && req.headers['x-actor-uid'].trim()
        ? req.headers['x-actor-uid'].trim().slice(0, 128)
        : 'anonymous-session';

    const allowedActions = ['explain_event', 'summarize_incident', 'map_mitre', 'generate_report'];
    if (!body.action || !allowedActions.includes(body.action)) {
      res.status(400).json({ error: 'Invalid AI analysis action.' });
      return;
    }
    if (typeof body.question !== 'string' || body.question.trim().length < 3) {
      res.status(400).json({ error: 'Question must be at least 3 characters.' });
      return;
    }
    if (!body.evidenceContext || typeof body.evidenceContext !== 'object') {
      res.status(400).json({ error: 'Evidence context is required for grounded AI analysis.' });
      return;
    }

    try {
      const analysis = await runAiSecurityAnalysis({
        action: body.action,
        question: body.question.trim(),
        conversationHistory: Array.isArray(body.conversationHistory) ? body.conversationHistory : undefined,
        evidenceContext: body.evidenceContext,
      });

      const auditEntry = recordServerAuditLog({
        orgId,
        orgOwnerUid: actorUid,
        actorUid,
        action: `ai.${body.action}`,
        resourceType: 'ai_analyst',
        resourceId: body.evidenceContext.incident?.id ?? body.evidenceContext.alerts?.[0]?.id ?? 'general',
        details: `AI Security Analyst invoked (${body.action})`,
      });
      broadcastToOrg(orgId, 'audit:new', auditEntry);

      res.status(200).json(analysis);
    } catch (err) {
      if (err instanceof GeminiUnavailableError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      const message = err instanceof Error ? err.message : 'AI analysis failed.';
      res.status(502).json({ error: message });
    }
  });

  // Real sensor ingestion endpoint (passive monitoring only; no auto-blocking)
  app.post('/api/sensors/ingest', (req, res) => {
    const body = req.body as Record<string, unknown>;
    const orgId = sanitizeOrgId(body?.orgId ?? req.headers['x-org-id']);
    const sensorId = typeof body?.sensorId === 'string' ? body.sensorId.trim().slice(0, 64) : '';
    if (!sensorId || !/^[a-zA-Z0-9_\-]+$/.test(sensorId)) {
      res.status(400).json({ error: 'Valid sensorId is required.' });
      return;
    }

    const sensorRecord: NetworkSensor = {
      id: sensorId,
      orgId,
      orgOwnerUid: 'sensor-agent',
      createdByUid: 'sensor-agent',
      name: typeof body.name === 'string' ? body.name.slice(0, 80) : sensorId,
      interfaceName: typeof body.interfaceName === 'string' ? body.interfaceName.slice(0, 32) : 'eth0',
      location: typeof body.location === 'string' ? body.location.slice(0, 100) : 'unspecified',
      status: 'connected',
      version: typeof body.version === 'string' ? body.version.slice(0, 32) : '1.0.0',
      lastHeartbeat: new Date().toISOString(),
      isDemo: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    if (!liveSensorsByOrg.has(orgId)) {
      liveSensorsByOrg.set(orgId, new Map());
    }
    liveSensorsByOrg.get(orgId)!.set(sensorId, sensorRecord);
    broadcastToOrg(orgId, 'sensors:heartbeat', sensorRecord);

    if (Array.isArray(body.flows) && body.flows.length > 0) {
      broadcastToOrg(orgId, 'flows:batch', {
        sensorId,
        flows: body.flows.slice(0, 50),
      });
    }

    res.json({ accepted: true, sensor: sensorRecord });
  });

  // Organization-isolated server audit logs
  app.get('/api/audit-logs', (req, res) => {
    const orgId = sanitizeOrgId(req.query.orgId ?? req.headers['x-org-id']);
    res.json({ orgId, logs: getServerAuditLogs(orgId) });
  });

  app.post('/api/audit-logs', (req, res) => {
    const body = req.body as Record<string, unknown>;
    const orgId = sanitizeOrgId(body?.orgId ?? req.headers['x-org-id']);
    const actorUid =
      typeof body?.actorUid === 'string' && body.actorUid.trim()
        ? body.actorUid.trim().slice(0, 128)
        : 'session-user';
    if (typeof body?.action !== 'string' || typeof body?.resourceType !== 'string') {
      res.status(400).json({ error: 'action and resourceType are required.' });
      return;
    }
    const entry = recordServerAuditLog({
      orgId,
      orgOwnerUid: actorUid,
      actorUid,
      action: body.action.slice(0, 100),
      resourceType: body.resourceType.slice(0, 64),
      resourceId: typeof body.resourceId === 'string' ? body.resourceId.slice(0, 128) : 'n/a',
      details: typeof body.details === 'string' ? body.details.slice(0, 500) : '',
    });
    broadcastToOrg(orgId, 'audit:new', entry);
    res.status(201).json(entry);
  });

  // Ensure unmatched /api/* endpoints return JSON rather than SPA HTML
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Ensure Express body/middleware errors on /api/* return JSON rather than HTML
  app.use(
    '/api',
    (
      err: unknown,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      const status =
        typeof (err as { status?: unknown })?.status === 'number'
          ? ((err as { status: number }).status)
          : typeof (err as { statusCode?: unknown })?.statusCode === 'number'
            ? ((err as { statusCode: number }).statusCode)
            : 500;
      const message =
        err instanceof Error ? err.message : 'Unexpected SentinelAI API server error.';
      res.status(status >= 400 && status < 600 ? status : 500).json({ error: message });
    }
  );

  // Frontend serving (Vite dev middleware in dev, static dist in production)
  if (!IS_PROD) {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`SentinelAI server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start SentinelAI server:', err);
  process.exit(1);
});
