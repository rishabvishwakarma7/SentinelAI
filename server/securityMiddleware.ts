import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import { isIP } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import rateLimit from 'express-rate-limit';
import type { NextFunction, Request, Response } from 'express';
import type { AuditLogEntry, UserRole } from '../src/types/sentinel.ts';
import { sanitizeFileName } from '../src/utils/pcapValidator.ts';

export const generalApiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many API requests. Please wait a minute before retrying.' },
});

export const aiAnalysisLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'AI Security Analyst rate limit reached. Wait 60 seconds before issuing more queries.' },
});

export const pcapUploadLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'PCAP upload rate limit reached. Wait 60 seconds before uploading another capture.' },
});

export function securityHeadersMiddleware(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
}

export function sanitizeOrgId(raw: unknown): string {
  if (typeof raw !== 'string') return 'org-demo-default';
  const trimmed = raw.trim();
  if (/^[a-zA-Z0-9_\-]{2,64}$/.test(trimmed)) {
    return trimmed;
  }
  return 'org-demo-default';
}

export interface ActorContext {
  orgId: string;
  actorUid: string;
  role: UserRole;
  hasBearerToken: boolean;
  validAuthHeader: boolean;
}

export function extractActorContext(req: Request): ActorContext {
  const orgId = sanitizeOrgId(
    (req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>).orgId : undefined) ??
      req.query.orgId ??
      req.headers['x-org-id']
  );
  const rawUid = req.headers['x-actor-uid'];
  const actorUid =
    typeof rawUid === 'string' && /^[a-zA-Z0-9_\-:.@]{1,128}$/.test(rawUid.trim())
      ? rawUid.trim()
      : 'anonymous-session';

  const rawRole = typeof req.headers['x-actor-role'] === 'string' ? req.headers['x-actor-role'].trim().toLowerCase() : '';
  const role: UserRole =
    rawRole === 'admin' || rawRole === 'analyst' || rawRole === 'viewer' ? rawRole : 'analyst';

  const authHeader = req.headers.authorization;
  let hasBearerToken = false;
  let validAuthHeader = true;
  if (typeof authHeader === 'string' && authHeader.trim().length > 0) {
    const match = /^Bearer\s+([A-Za-z0-9\-._~+/]+=*)$/.exec(authHeader.trim());
    if (match && match[1].length >= 16) {
      hasBearerToken = true;
    } else {
      validAuthHeader = false;
    }
  }

  return { orgId, actorUid, role, hasBearerToken, validAuthHeader };
}

export function canActorAnalyzePcap(role: UserRole): boolean {
  return role === 'admin' || role === 'analyst';
}

export function isValidIpv4OrV6(ip: unknown): boolean {
  if (typeof ip !== 'string') return false;
  const trimmed = ip.trim();
  return isIP(trimmed) !== 0;
}

export interface ConfinedTempPcapHandle {
  tempDir: string;
  tempFilePath: string;
  cleanup: () => Promise<void>;
}

/**
 * Persists an uploaded capture into an isolated mode-0700 temp folder with mode-0600 (non-executable)
 * and path-containment verification, guaranteeing cleanup via the returned cleanup() callback.
 */
export async function writeConfinedTempPcap(
  buffer: Buffer,
  originalSafeName: string
): Promise<ConfinedTempPcapHandle> {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'sentinelai-pcap-'));
  await fs.chmod(tempDir, 0o700);
  const safeBase = sanitizeFileName(originalSafeName).replace(/\s+/g, '_');
  const uniqueName = `${crypto.randomUUID()}-${safeBase}`;
  const resolved = path.resolve(tempDir, uniqueName);
  if (!resolved.startsWith(tempDir + path.sep)) {
    await fs.rm(tempDir, { recursive: true, force: true });
    throw new Error('Confined temporary file path check failed.');
  }
  await fs.writeFile(resolved, buffer, { mode: 0o600 });
  return {
    tempDir,
    tempFilePath: resolved,
    cleanup: async () => {
      await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
    },
  };
}

// Organization-isolated in-memory audit buffer (paired with Firestore persistence on authenticated clients)
const auditLogsByOrg = new Map<string, AuditLogEntry[]>();
const MAX_LOGS_PER_ORG = 250;

export function recordServerAuditLog(entry: Omit<AuditLogEntry, 'id' | 'createdAt'>): AuditLogEntry {
  const fullEntry: AuditLogEntry = {
    ...entry,
    id: `srv-audit-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: new Date().toISOString(),
  };
  const existing = auditLogsByOrg.get(entry.orgId) ?? [];
  const updated = [fullEntry, ...existing].slice(0, MAX_LOGS_PER_ORG);
  auditLogsByOrg.set(entry.orgId, updated);
  return fullEntry;
}

export function getServerAuditLogs(orgId: string): AuditLogEntry[] {
  return auditLogsByOrg.get(orgId) ?? [];
}

