import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import type {
  AlertStatus,
  AuditLogEntry,
  IncidentNote,
  IncidentStatus,
  IncidentTimelineEvent,
  NetworkSensor,
  OrganizationInfo,
  OrganizationMember,
  PcapAnalysisJob,
  SecurityAlert,
  SecurityIncident,
  SeverityLevel,
  UserRole,
} from '../types/sentinel.ts';
import { db, handleFirestoreError, OperationType } from './firebase.ts';

function toIsoString(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string') return value;
  return new Date().toISOString();
}

function clampStr(val: string, maxLen: number): string {
  return val.trim().slice(0, maxLen);
}

function serializeNotes(notes?: IncidentNote[]): string[] {
  if (!Array.isArray(notes)) return [];
  return notes.slice(0, 20).map((n) =>
    `${n.createdAt}|${n.author.replace(/\|/g, '/')}|${n.text.replace(/\|/g, '/')}`.slice(0, 500)
  );
}

function deserializeNotes(raw: unknown): IncidentNote[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((x): x is string => typeof x === 'string')
    .map((entry, idx) => {
      const [createdAt, author, ...rest] = entry.split('|');
      return {
        id: `note-fs-${idx}`,
        createdAt: createdAt || new Date().toISOString(),
        author: author || 'Analyst',
        text: rest.join('|') || entry,
      };
    });
}

function serializeTimeline(timeline?: IncidentTimelineEvent[]): string[] {
  if (!Array.isArray(timeline)) return [];
  return timeline.slice(0, 20).map((ev) =>
    `${ev.timestamp}|${ev.actor.replace(/\|/g, '/')}|${ev.action.replace(/\|/g, '/')}`.slice(0, 500)
  );
}

function deserializeTimeline(raw: unknown): IncidentTimelineEvent[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((x): x is string => typeof x === 'string')
    .map((entry, idx) => {
      const [timestamp, actor, ...rest] = entry.split('|');
      return {
        id: `tl-fs-${idx}`,
        timestamp: timestamp || new Date().toISOString(),
        actor: actor || 'System',
        action: rest.join('|') || entry,
      };
    });
}

export function deriveDefaultOrgId(uid: string): string {
  const safe = uid.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 20);
  return `org-${safe || 'default'}`;
}

export async function ensureUserWorkspace(user: User): Promise<{
  org: OrganizationInfo;
  role: UserRole;
}> {
  const uid = user.uid;
  const displayName = clampStr(user.displayName || user.email?.split('@')[0] || 'SOC Analyst', 100);
  const email = clampStr(user.email || `${uid}@unknown.local`, 254);

  const publicRef = doc(db, 'users', uid, 'public', 'profile');
  const privateRef = doc(db, 'users', uid, 'private', 'info');

  let activeOrgId = deriveDefaultOrgId(uid);

  try {
    const pubSnap = await getDoc(publicRef);
    if (pubSnap.exists() && typeof pubSnap.data().activeOrgId === 'string') {
      activeOrgId = pubSnap.data().activeOrgId;
    } else {
      await setDoc(publicRef, {
        uid,
        displayName,
        activeOrgId,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}/public/profile`);
  }

  try {
    const privSnap = await getDoc(privateRef);
    if (!privSnap.exists()) {
      await setDoc(privateRef, {
        uid,
        email,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}/private/info`);
  }

  const orgRef = doc(db, 'organizations', activeOrgId);
  const memberRef = doc(db, 'organizations', activeOrgId, 'members', uid);

  let orgData: OrganizationInfo;
  try {
    const orgSnap = await getDoc(orgRef);
    if (!orgSnap.exists()) {
      await setDoc(orgRef, {
        orgId: activeOrgId,
        name: `${displayName} SOC`,
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      orgData = {
        orgId: activeOrgId,
        name: `${displayName} SOC`,
        ownerId: uid,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
    } else {
      const d = orgSnap.data();
      orgData = {
        orgId: String(d.orgId),
        name: String(d.name),
        ownerId: String(d.ownerId),
        mlServiceUrl: typeof d.mlServiceUrl === 'string' ? d.mlServiceUrl : undefined,
        createdAt: toIsoString(d.createdAt),
        updatedAt: toIsoString(d.updatedAt),
      };
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `organizations/${activeOrgId}`);
  }

  let role: UserRole = 'admin';
  try {
    const memberSnap = await getDoc(memberRef);
    if (!memberSnap.exists()) {
      await setDoc(memberRef, {
        userId: uid,
        orgId: activeOrgId,
        orgOwnerUid: orgData.ownerId,
        displayName,
        role: orgData.ownerId === uid ? 'admin' : 'analyst',
        joinedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      role = orgData.ownerId === uid ? 'admin' : 'analyst';
    } else {
      const r = memberSnap.data().role;
      if (r === 'admin' || r === 'analyst' || r === 'viewer') {
        role = r;
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `organizations/${activeOrgId}/members/${uid}`);
  }

  return { org: orgData, role };
}

export async function fetchUserOrganizations(uid: string): Promise<OrganizationInfo[]> {
  const path = 'organizations';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid));
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        orgId: String(d.orgId),
        name: String(d.name),
        ownerId: String(d.ownerId),
        mlServiceUrl: typeof d.mlServiceUrl === 'string' ? d.mlServiceUrl : undefined,
        createdAt: toIsoString(d.createdAt),
        updatedAt: toIsoString(d.updatedAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createOrganizationWorkspace(
  user: User,
  orgId: string,
  name: string
): Promise<OrganizationInfo> {
  const cleanId = orgId.replace(/[^a-zA-Z0-9_\-]/g, '-').slice(0, 64);
  const cleanName = clampStr(name, 100);
  const orgRef = doc(db, 'organizations', cleanId);
  const memberRef = doc(db, 'organizations', cleanId, 'members', user.uid);
  const publicRef = doc(db, 'users', user.uid, 'public', 'profile');

  try {
    await setDoc(orgRef, {
      orgId: cleanId,
      name: cleanName,
      ownerId: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await setDoc(memberRef, {
      userId: user.uid,
      orgId: cleanId,
      orgOwnerUid: user.uid,
      displayName: clampStr(user.displayName || user.email || 'Admin', 100),
      role: 'admin',
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await updateDoc(publicRef, {
      activeOrgId: cleanId,
      updatedAt: serverTimestamp(),
    });
    return {
      orgId: cleanId,
      name: cleanName,
      ownerId: user.uid,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `organizations/${cleanId}`);
  }
}

export function subscribeOrgAlerts(
  orgId: string,
  orgOwnerUid: string,
  onData: (alerts: SecurityAlert[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `organizations/${orgId}/alerts`;
  const q = query(
    collection(db, path),
    where('orgOwnerUid', '==', orgOwnerUid),
    orderBy('createdAt', 'desc')
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: SecurityAlert[] = snap.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: String(d.id),
          orgId: String(d.orgId),
          orgOwnerUid: String(d.orgOwnerUid),
          createdByUid: String(d.createdByUid),
          title: String(d.title),
          category: d.category,
          severity: d.severity,
          status: d.status,
          sourceIp: String(d.sourceIp),
          destinationIp: String(d.destinationIp),
          destinationPort: Number(d.destinationPort),
          protocol: String(d.protocol),
          sensorId: String(d.sensorId),
          mitreTechniqueId: typeof d.mitreTechniqueId === 'string' ? d.mitreTechniqueId : undefined,
          confidence: typeof d.confidence === 'number' ? d.confidence : null,
          detectionMethod: typeof d.detectionMethod === 'string' ? d.detectionMethod : undefined,
          evidenceSummary: String(d.evidenceSummary),
          isDemo: Boolean(d.isDemo),
          createdAt: toIsoString(d.createdAt),
          updatedAt: toIsoString(d.updatedAt),
        };
      });
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) onError(wrapped);
      }
    }
  );
}

export async function saveAlertToOrg(
  orgId: string,
  orgOwnerUid: string,
  actorUid: string,
  alert: Omit<SecurityAlert, 'orgId' | 'orgOwnerUid' | 'createdByUid' | 'createdAt' | 'updatedAt'>
): Promise<void> {
  const path = `organizations/${orgId}/alerts/${alert.id}`;
  try {
    await setDoc(doc(db, path), {
      id: alert.id,
      orgId,
      orgOwnerUid,
      createdByUid: actorUid,
      title: clampStr(alert.title, 160),
      category: alert.category,
      severity: alert.severity,
      status: alert.status,
      sourceIp: clampStr(alert.sourceIp, 64),
      destinationIp: clampStr(alert.destinationIp, 64),
      destinationPort: Math.max(0, Math.min(65535, Math.floor(alert.destinationPort))),
      protocol: clampStr(alert.protocol, 16),
      sensorId: clampStr(alert.sensorId, 64),
      ...(alert.mitreTechniqueId ? { mitreTechniqueId: clampStr(alert.mitreTechniqueId, 32) } : {}),
      ...(typeof alert.confidence === 'number'
        ? { confidence: Math.max(0, Math.min(100, alert.confidence)) }
        : {}),
      ...(alert.detectionMethod ? { detectionMethod: clampStr(alert.detectionMethod, 80) } : {}),
      evidenceSummary: clampStr(alert.evidenceSummary, 1000),
      isDemo: alert.isDemo,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateAlertStatusInOrg(
  orgId: string,
  alertId: string,
  status: AlertStatus
): Promise<void> {
  const path = `organizations/${orgId}/alerts/${alertId}`;
  try {
    await updateDoc(doc(db, path), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export function subscribeOrgIncidents(
  orgId: string,
  orgOwnerUid: string,
  onData: (incidents: SecurityIncident[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `organizations/${orgId}/incidents`;
  const q = query(
    collection(db, path),
    where('orgOwnerUid', '==', orgOwnerUid),
    orderBy('createdAt', 'desc')
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: SecurityIncident[] = snap.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: String(d.id),
          orgId: String(d.orgId),
          orgOwnerUid: String(d.orgOwnerUid),
          createdByUid: String(d.createdByUid),
          title: String(d.title),
          description: String(d.description),
          severity: d.severity,
          status: d.status,
          assigneeUid: typeof d.assigneeUid === 'string' ? d.assigneeUid : undefined,
          linkedAlertIds: Array.isArray(d.linkedAlertIds) ? d.linkedAlertIds : [],
          mitreTechniques: Array.isArray(d.mitreTechniques) ? d.mitreTechniques : [],
          notes: deserializeNotes(d.notes),
          timeline: deserializeTimeline(d.timeline),
          resolutionSummary: typeof d.resolutionSummary === 'string' ? d.resolutionSummary : undefined,
          aiSummary: typeof d.aiSummary === 'string' ? d.aiSummary : undefined,
          isDemo: Boolean(d.isDemo),
          createdAt: toIsoString(d.createdAt),
          updatedAt: toIsoString(d.updatedAt),
        };
      });
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) onError(wrapped);
      }
    }
  );
}

export async function createIncidentInOrg(
  orgId: string,
  orgOwnerUid: string,
  actorUid: string,
  payload: {
    id: string;
    title: string;
    description: string;
    severity: SeverityLevel;
    assigneeUid?: string;
    linkedAlertIds: string[];
    mitreTechniques: string[];
    notes?: IncidentNote[];
    timeline?: IncidentTimelineEvent[];
    isDemo: boolean;
  }
): Promise<void> {
  const path = `organizations/${orgId}/incidents/${payload.id}`;
  try {
    await setDoc(doc(db, path), {
      id: payload.id,
      orgId,
      orgOwnerUid,
      createdByUid: actorUid,
      title: clampStr(payload.title, 160),
      description: clampStr(payload.description, 2000),
      severity: payload.severity,
      status: 'open',
      ...(payload.assigneeUid ? { assigneeUid: clampStr(payload.assigneeUid, 128) } : {}),
      linkedAlertIds: payload.linkedAlertIds.slice(0, 10),
      mitreTechniques: payload.mitreTechniques.slice(0, 10),
      ...(payload.notes ? { notes: serializeNotes(payload.notes) } : {}),
      ...(payload.timeline ? { timeline: serializeTimeline(payload.timeline) } : {}),
      isDemo: payload.isDemo,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateIncidentInOrg(
  orgId: string,
  incidentId: string,
  updates: Partial<{
    status: IncidentStatus;
    severity: SeverityLevel;
    assigneeUid: string;
    notes: IncidentNote[];
    timeline: IncidentTimelineEvent[];
    resolutionSummary: string;
    aiSummary: string;
  }>
): Promise<void> {
  const path = `organizations/${orgId}/incidents/${incidentId}`;
  try {
    await updateDoc(doc(db, path), {
      ...(updates.status ? { status: updates.status } : {}),
      ...(updates.severity ? { severity: updates.severity } : {}),
      ...(updates.assigneeUid !== undefined ? { assigneeUid: clampStr(updates.assigneeUid, 128) } : {}),
      ...(updates.notes ? { notes: serializeNotes(updates.notes) } : {}),
      ...(updates.timeline ? { timeline: serializeTimeline(updates.timeline) } : {}),
      ...(updates.resolutionSummary !== undefined
        ? { resolutionSummary: clampStr(updates.resolutionSummary, 2000) }
        : {}),
      ...(updates.aiSummary ? { aiSummary: clampStr(updates.aiSummary, 4000) } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export function subscribeOrgSensors(
  orgId: string,
  orgOwnerUid: string,
  onData: (sensors: NetworkSensor[]) => void
): Unsubscribe {
  const path = `organizations/${orgId}/sensors`;
  const q = query(
    collection(db, path),
    where('orgOwnerUid', '==', orgOwnerUid),
    orderBy('createdAt', 'desc')
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: String(d.id),
            orgId: String(d.orgId),
            orgOwnerUid: String(d.orgOwnerUid),
            createdByUid: String(d.createdByUid),
            name: String(d.name),
            interfaceName: String(d.interfaceName),
            location: String(d.location),
            status: d.status,
            isDemo: Boolean(d.isDemo),
            createdAt: toIsoString(d.createdAt),
            updatedAt: toIsoString(d.updatedAt),
          };
        })
      );
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function registerSensorInOrg(
  orgId: string,
  orgOwnerUid: string,
  actorUid: string,
  sensor: { id: string; name: string; interfaceName: string; location: string }
): Promise<void> {
  const path = `organizations/${orgId}/sensors/${sensor.id}`;
  try {
    await setDoc(doc(db, path), {
      id: sensor.id,
      orgId,
      orgOwnerUid,
      createdByUid: actorUid,
      name: clampStr(sensor.name, 80),
      interfaceName: clampStr(sensor.interfaceName, 32),
      location: clampStr(sensor.location, 100),
      status: 'pending',
      isDemo: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteSensorInOrg(orgId: string, sensorId: string): Promise<void> {
  const path = `organizations/${orgId}/sensors/${sensorId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function savePcapJobToOrg(
  orgId: string,
  orgOwnerUid: string,
  actorUid: string,
  job: PcapAnalysisJob
): Promise<void> {
  const path = `organizations/${orgId}/pcapJobs/${job.id}`;
  try {
    await setDoc(doc(db, path), {
      id: job.id,
      orgId,
      orgOwnerUid,
      createdByUid: actorUid,
      fileName: clampStr(job.fileName, 255),
      fileSizeBytes: Math.max(1, Math.floor(job.fileSizeBytes)),
      sha256: job.sha256.slice(0, 64),
      status: job.status,
      mlServiceStatus: clampStr(job.mlServiceStatus, 64),
      ...(job.findingsSummary ? { findingsSummary: clampStr(job.findingsSummary, 2000) } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export function subscribeOrgPcapJobs(
  orgId: string,
  orgOwnerUid: string,
  onData: (jobs: PcapAnalysisJob[]) => void
): Unsubscribe {
  const path = `organizations/${orgId}/pcapJobs`;
  const q = query(
    collection(db, path),
    where('orgOwnerUid', '==', orgOwnerUid),
    orderBy('createdAt', 'desc')
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: String(d.id),
            orgId: String(d.orgId),
            orgOwnerUid: String(d.orgOwnerUid),
            createdByUid: String(d.createdByUid),
            fileName: String(d.fileName),
            fileSizeBytes: Number(d.fileSizeBytes),
            sha256: String(d.sha256),
            format: 'pcap',
            status: d.status,
            mlServiceStatus: String(d.mlServiceStatus),
            findingsSummary: typeof d.findingsSummary === 'string' ? d.findingsSummary : undefined,
            createdAt: toIsoString(d.createdAt),
            updatedAt: toIsoString(d.updatedAt),
          };
        })
      );
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeOrgMembers(
  orgId: string,
  orgOwnerUid: string,
  onData: (members: OrganizationMember[]) => void
): Unsubscribe {
  const path = `organizations/${orgId}/members`;
  const q = query(collection(db, path), where('orgOwnerUid', '==', orgOwnerUid));
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            userId: String(d.userId),
            orgId: String(d.orgId),
            orgOwnerUid: String(d.orgOwnerUid),
            displayName: String(d.displayName),
            role: d.role,
            joinedAt: toIsoString(d.joinedAt),
            updatedAt: toIsoString(d.updatedAt),
          };
        })
      );
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function updateMemberRoleInOrg(
  orgId: string,
  userId: string,
  role: UserRole
): Promise<void> {
  const path = `organizations/${orgId}/members/${userId}`;
  try {
    await updateDoc(doc(db, path), {
      role,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function writeAuditLogToOrg(
  orgId: string,
  orgOwnerUid: string,
  actorUid: string,
  action: string,
  resourceType: string,
  resourceId: string,
  details: string
): Promise<void> {
  const logId = `log-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  const path = `organizations/${orgId}/auditLogs/${logId}`;
  try {
    await setDoc(doc(db, path), {
      id: logId,
      orgId,
      orgOwnerUid,
      actorUid,
      action: clampStr(action, 100),
      resourceType: clampStr(resourceType, 64),
      resourceId: clampStr(resourceId, 128),
      details: clampStr(details, 500),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export function subscribeOrgAuditLogs(
  orgId: string,
  orgOwnerUid: string,
  onData: (logs: AuditLogEntry[]) => void
): Unsubscribe {
  const path = `organizations/${orgId}/auditLogs`;
  const q = query(
    collection(db, path),
    where('orgOwnerUid', '==', orgOwnerUid),
    orderBy('createdAt', 'desc')
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: String(d.id),
            orgId: String(d.orgId),
            orgOwnerUid: String(d.orgOwnerUid),
            actorUid: String(d.actorUid),
            action: String(d.action),
            resourceType: String(d.resourceType),
            resourceId: String(d.resourceId),
            details: String(d.details),
            createdAt: toIsoString(d.createdAt),
          };
        })
      );
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}
