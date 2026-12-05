import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { Sidebar } from './components/layout/Sidebar.tsx';
import { TopBar } from './components/layout/TopBar.tsx';
import { NocDashboardView } from './components/noc/NocDashboardView.tsx';
import { ToastContainer } from './components/ToastContainer.tsx';
import {
  DEMO_ALERTS,
  DEMO_FLOWS,
  DEMO_INCIDENTS,
  DEMO_SENSORS,
} from './data/demoData.ts';
import { AiAnalystPage } from './pages/AiAnalystPage.tsx';
import { AuditLogsPage } from './pages/AuditLogsPage.tsx';
import { IncidentManagementPage } from './pages/IncidentManagementPage.tsx';
import { InvestigationsPage } from './pages/InvestigationsPage.tsx';
import { LiveMonitoringPage } from './pages/LiveMonitoringPage.tsx';
import { MitreAttackPage } from './pages/MitreAttackPage.tsx';
import { MlModelsPage } from './pages/MlModelsPage.tsx';
import { NetworkTopologyPage } from './pages/NetworkTopologyPage.tsx';
import { OverviewPage } from './pages/OverviewPage.tsx';
import { PcapAnalyzerPage } from './pages/PcapAnalyzerPage.tsx';
import { ReportsPage } from './pages/ReportsPage.tsx';
import { SecurityAlertsPage } from './pages/SecurityAlertsPage.tsx';
import { SensorManagementPage } from './pages/SensorManagementPage.tsx';
import { SettingsPage } from './pages/SettingsPage.tsx';
import { ThreatDetectionPage } from './pages/ThreatDetectionPage.tsx';
import { ThreatIntelligencePage } from './pages/ThreatIntelligencePage.tsx';
import {
  fetchMlHealth,
  fetchMlModels,
  fetchServerAuditLogs,
  postServerAuditLog,
} from './services/apiClient.ts';
import {
  createIncidentInOrg,
  createOrganizationWorkspace,
  deleteSensorInOrg,
  ensureUserWorkspace,
  fetchUserOrganizations,
  registerSensorInOrg,
  saveAlertToOrg,
  savePcapJobToOrg,
  subscribeOrgAlerts,
  subscribeOrgAuditLogs,
  subscribeOrgIncidents,
  subscribeOrgMembers,
  subscribeOrgPcapJobs,
  subscribeOrgSensors,
  updateAlertStatusInOrg,
  updateIncidentInOrg,
  updateMemberRoleInOrg,
  writeAuditLogToOrg,
} from './services/dbService.ts';
import {
  auth,
  signInWithGoogle,
  signOutUser,
  testFirestoreConnection,
} from './services/firebase.ts';
import { sentinelWs, type LiveTransportMode } from './services/wsClient.ts';
import {
  NAV_ITEMS,
  resolvePageFromPath,
  type AlertStatus,
  type AuditLogEntry,
  type IncidentNote,
  type IncidentStatus,
  type IncidentTimelineEvent,
  type MlModelInfo,
  type MlServiceHealth,
  type NavPageId,
  type NetworkFlow,
  type NetworkSensor,
  type OrganizationInfo,
  type OrganizationMember,
  type PcapAnalysisJob,
  type PcapFinding,
  type SecurityAlert,
  type SecurityIncident,
  type SeverityLevel,
  type SocNotification,
  type ToastMessage,
  type UserRole,
} from './types/sentinel.ts';

function SentinelWorkspace() {
  const [workspaceMode, setWorkspaceMode] = useState<'noc-twin' | 'soc-forensics'>('noc-twin');
  const [activePage, setActivePage] = useState<NavPageId>(() =>
    typeof window !== 'undefined' ? resolvePageFromPath(window.location.pathname) : 'overview'
  );
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Auth & Workspace State
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [activeOrg, setActiveOrg] = useState<OrganizationInfo | null>(null);
  const [organizations, setOrganizations] = useState<OrganizationInfo[]>([]);
  const [userRole, setUserRole] = useState<UserRole>('analyst');

  // Persisted / Local Workspace Data
  const [firestoreAlerts, setFirestoreAlerts] = useState<SecurityAlert[]>([]);
  const [firestoreIncidents, setFirestoreIncidents] = useState<SecurityIncident[]>([]);
  const [firestoreSensors, setFirestoreSensors] = useState<NetworkSensor[]>([]);
  const [firestorePcapJobs, setFirestorePcapJobs] = useState<PcapAnalysisJob[]>([]);
  const [members, setMembers] = useState<OrganizationMember[]>([]);
  const [firestoreAuditLogs, setFirestoreAuditLogs] = useState<AuditLogEntry[]>([]);

  // Local Demo / Evaluation Overrides when unauthenticated or workspace empty
  const [localAlerts, setLocalAlerts] = useState<SecurityAlert[]>(DEMO_ALERTS);
  const [localIncidents, setLocalIncidents] = useState<SecurityIncident[]>(DEMO_INCIDENTS);
  const [localSensors, setLocalSensors] = useState<NetworkSensor[]>(DEMO_SENSORS);
  const [localPcapJobs, setLocalPcapJobs] = useState<PcapAnalysisJob[]>([]);
  const [serverAuditLogs, setServerAuditLogs] = useState<AuditLogEntry[]>([]);
  const [readNotificationIds, setReadNotificationIds] = useState<Record<string, boolean>>({});

  // Real-time ML & WebSocket State
  const [mlHealth, setMlHealth] = useState<MlServiceHealth | null>(null);
  const [mlModels, setMlModels] = useState<MlModelInfo[]>([]);
  const [mlLoading, setMlLoading] = useState(false);
  const [wsConnected, setWsConnected] = useState(false);
  const [wsTransport, setWsTransport] = useState<LiveTransportMode>('offline');
  const [liveSensors, setLiveSensors] = useState<NetworkSensor[]>([]);
  const [liveFlows, setLiveFlows] = useState<NetworkFlow[]>([]);

  // Contextual Page Handoffs
  const [aiInitialAlertId, setAiInitialAlertId] = useState<string | null>(null);
  const [aiInitialIncidentId, setAiInitialIncidentId] = useState<string | null>(null);
  const [aiInitialPcapJob, setAiInitialPcapJob] = useState<PcapAnalysisJob | null>(null);
  const [aiInitialPcapFinding, setAiInitialPcapFinding] = useState<PcapFinding | null>(null);
  const [alertSearchOverride, setAlertSearchOverride] = useState<string>('');

  const currentOrgId = activeOrg?.orgId ?? 'org-demo-default';
  const currentOrgOwnerUid = activeOrg?.ownerId ?? user?.uid ?? 'demo-owner';
  const currentActorUid = user?.uid ?? 'evaluation-session';
  const actorLabel = user?.displayName || user?.email || 'SOC Analyst';
  const canWrite = !user || userRole === 'admin' || userRole === 'analyst';

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback(
    (variant: ToastMessage['variant'], title: string, description?: string) => {
      const id = `toast-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev, { id, variant, title, description }].slice(-4));
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    },
    []
  );

  const navigateTo = useCallback((page: NavPageId, queryHint?: string) => {
    if (queryHint !== undefined) {
      setAlertSearchOverride(queryHint);
    } else if (page === 'security-alerts') {
      setAlertSearchOverride('');
    }
    setActivePage(page);
    const nav = NAV_ITEMS.find((item) => item.id === page);
    if (nav && typeof window !== 'undefined' && window.location.pathname !== nav.path) {
      window.history.pushState({ page }, '', nav.path);
    }
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setActivePage(resolvePageFromPath(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Boot connection check & ML health check
  const refreshMlStatus = useCallback(
    async (notifyOnComplete = false) => {
      setMlLoading(true);
      try {
        const [health, modelsRes] = await Promise.all([fetchMlHealth(), fetchMlModels()]);
        setMlHealth(health);
        setMlModels(modelsRes.models ?? []);
        if (notifyOnComplete) {
          if (health.connected) {
            addToast(
              'success',
              'Detection Engine Connected',
              `${modelsRes.models?.length ?? 0} model(s) loaded`
            );
          } else {
            addToast('warning', 'Detection Engine Disconnected', health.error);
          }
        }
      } catch {
        setMlHealth({
          connected: false,
          status: 'disconnected',
          serviceUrl: 'http://localhost:8000',
          checkedAt: new Date().toISOString(),
          error: 'Detection Engine Disconnected: Unable to reach SentinelAI ML proxy endpoint.',
        });
        setMlModels([]);
        if (notifyOnComplete) {
          addToast('error', 'Health check failed', 'Unable to reach SentinelAI ML proxy endpoint.');
        }
      } finally {
        setMlLoading(false);
      }
    },
    [addToast]
  );

  useEffect(() => {
    void testFirestoreConnection();
    void refreshMlStatus(false);
  }, [refreshMlStatus]);

  // Firebase Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        try {
          const { org, role } = await ensureUserWorkspace(nextUser);
          setActiveOrg(org);
          setUserRole(role);
          const orgs = await fetchUserOrganizations(nextUser.uid);
          setOrganizations(orgs.length > 0 ? orgs : [org]);
        } catch (err) {
          setAuthError(err instanceof Error ? err.message : 'Workspace initialization error');
        }
      } else {
        setActiveOrg(null);
        setOrganizations([]);
        setUserRole('analyst');
        setFirestoreAlerts([]);
        setFirestoreIncidents([]);
        setFirestoreSensors([]);
        setFirestorePcapJobs([]);
        setMembers([]);
        setFirestoreAuditLogs([]);
      }
    });
    return () => unsub();
  }, []);

  // Firestore real-time subscriptions when authenticated
  useEffect(() => {
    if (!authReady || !user || !activeOrg) return;

    const unsubs = [
      subscribeOrgAlerts(activeOrg.orgId, activeOrg.ownerId, setFirestoreAlerts),
      subscribeOrgIncidents(activeOrg.orgId, activeOrg.ownerId, setFirestoreIncidents),
      subscribeOrgSensors(activeOrg.orgId, activeOrg.ownerId, setFirestoreSensors),
      subscribeOrgPcapJobs(activeOrg.orgId, activeOrg.ownerId, setFirestorePcapJobs),
      subscribeOrgMembers(activeOrg.orgId, activeOrg.ownerId, setMembers),
      subscribeOrgAuditLogs(activeOrg.orgId, activeOrg.ownerId, setFirestoreAuditLogs),
    ];

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, user, activeOrg]);

  // WebSocket / SSE broker connection & server audit sync
  useEffect(() => {
    sentinelWs.connect(currentOrgId);
    const unsubStatus = sentinelWs.onStatusChange(setWsConnected);
    const unsubTransport = sentinelWs.onTransportChange(setWsTransport);
    const unsubMsg = sentinelWs.onMessage((msg) => {
      if (msg.type === 'sensors:heartbeat' && msg.payload) {
        const sensor = msg.payload as NetworkSensor;
        setLiveSensors((prev) => {
          const filtered = prev.filter((s) => s.id !== sensor.id);
          return [sensor, ...filtered];
        });
      } else if (msg.type === 'sensors:snapshot' && msg.payload) {
        const payload = msg.payload as { sensors?: NetworkSensor[] };
        if (Array.isArray(payload.sensors)) {
          setLiveSensors(payload.sensors);
        }
      } else if (msg.type === 'flows:batch' && msg.payload) {
        const payload = msg.payload as { flows?: NetworkFlow[] };
        if (Array.isArray(payload.flows) && payload.flows.length > 0) {
          setLiveFlows((prev) => [...payload.flows!, ...prev].slice(0, 200));
        }
      } else if (msg.type === 'audit:new' && msg.payload) {
        const entry = msg.payload as AuditLogEntry;
        setServerAuditLogs((prev) => [entry, ...prev.filter((e) => e.id !== entry.id)].slice(0, 200));
      }
    });

    void fetchServerAuditLogs(currentOrgId).then(setServerAuditLogs);

    return () => {
      unsubStatus();
      unsubTransport();
      unsubMsg();
      sentinelWs.disconnect();
    };
  }, [currentOrgId]);

  useEffect(() => {
    sentinelWs.subscribeOrg(currentOrgId);
  }, [currentOrgId]);

  // Effective view datasets (prefer persisted Firestore records when non-empty; otherwise explicitly labeled DEMO DATA)
  const effectiveAlerts = useMemo(
    () => (user && firestoreAlerts.length > 0 ? firestoreAlerts : localAlerts),
    [user, firestoreAlerts, localAlerts]
  );

  const effectiveIncidents = useMemo(
    () => (user && firestoreIncidents.length > 0 ? firestoreIncidents : localIncidents),
    [user, firestoreIncidents, localIncidents]
  );

  const effectiveSensors = useMemo(
    () => (user && firestoreSensors.length > 0 ? firestoreSensors : localSensors),
    [user, firestoreSensors, localSensors]
  );

  const effectivePcapJobs = useMemo(
    () => (user && firestorePcapJobs.length > 0 ? firestorePcapJobs : localPcapJobs),
    [user, firestorePcapJobs, localPcapJobs]
  );

  const activeFlows = useMemo(
    () => (liveFlows.length > 0 ? liveFlows : DEMO_FLOWS),
    [liveFlows]
  );

  const activeSensors = useMemo(
    () => (liveSensors.length > 0 ? liveSensors : effectiveSensors),
    [liveSensors, effectiveSensors]
  );

  const notifications = useMemo<SocNotification[]>(() => {
    return effectiveAlerts
      .filter((a) => a.status !== 'resolved')
      .slice(0, 8)
      .map((a) => ({
        id: `notif-${a.id}`,
        title: a.title,
        subtitle: `${a.sourceIp} → ${a.destinationIp}:${a.destinationPort} (${a.category})`,
        severity: a.severity,
        timestamp: a.createdAt,
        targetPage: 'security-alerts' as NavPageId,
        read: Boolean(readNotificationIds[`notif-${a.id}`]),
      }));
  }, [effectiveAlerts, readNotificationIds]);

  const handleMarkNotificationRead = useCallback((id: string) => {
    setReadNotificationIds((prev) => ({ ...prev, [id]: true }));
  }, []);

  const handleMarkAllNotificationsRead = useCallback(() => {
    setReadNotificationIds((prev) => {
      const next = { ...prev };
      for (const n of notifications) {
        next[n.id] = true;
      }
      return next;
    });
  }, [notifications]);

  const mergedAuditLogs = useMemo(() => {
    const combined = [...firestoreAuditLogs, ...serverAuditLogs];
    return combined.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [firestoreAuditLogs, serverAuditLogs]);

  const openAlertCount = effectiveAlerts.filter((a) => a.status !== 'resolved').length;

  const handleSignIn = async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await signInWithGoogle();
      addToast('success', 'Signed in with Google');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed.';
      setAuthError(msg);
      addToast('error', 'Sign-in failed', msg);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    await signOutUser();
    addToast('info', 'Signed out', 'Returned to evaluation workspace.');
  };

  const recordActionAudit = async (
    action: string,
    resourceType: string,
    resourceId: string,
    details: string
  ) => {
    await postServerAuditLog(currentOrgId, currentActorUid, action, resourceType, resourceId, details);
    if (user && activeOrg) {
      await writeAuditLogToOrg(
        activeOrg.orgId,
        activeOrg.ownerId,
        user.uid,
        action,
        resourceType,
        resourceId,
        details
      );
    }
  };

  const handleUpdateAlertStatus = async (alert: SecurityAlert, status: AlertStatus) => {
    try {
      if (user && activeOrg && !alert.isDemo) {
        await updateAlertStatusInOrg(activeOrg.orgId, alert.id, status);
      } else if (user && activeOrg && firestoreAlerts.some((a) => a.id === alert.id)) {
        await updateAlertStatusInOrg(activeOrg.orgId, alert.id, status);
      } else {
        setLocalAlerts((prev) =>
          prev.map((a) =>
            a.id === alert.id ? { ...a, status, updatedAt: new Date().toISOString() } : a
          )
        );
      }
      await recordActionAudit(
        `alert.${status}`,
        'security_alert',
        alert.id,
        `Alert "${alert.title}" transitioned to ${status}`
      );
      addToast('success', `Alert marked ${status}`, alert.title);
    } catch (err) {
      addToast('error', 'Failed to update alert', err instanceof Error ? err.message : undefined);
    }
  };

  const handleEscalateToIncident = async (alert: SecurityAlert) => {
    const incId = `inc-${Date.now().toString(36)}`;
    const now = new Date().toISOString();
    const initialTimeline: IncidentTimelineEvent[] = [
      {
        id: `tl-${Date.now().toString(36)}`,
        timestamp: now,
        actor: actorLabel,
        action: `Escalated from alert ${alert.id} (${alert.sourceIp} → ${alert.destinationIp}:${alert.destinationPort})`,
      },
    ];
    const payload = {
      id: incId,
      title: `Escalated: ${alert.title}`,
      description: `${alert.evidenceSummary} (Source ${alert.sourceIp} -> ${alert.destinationIp}:${alert.destinationPort})`,
      severity: alert.severity,
      linkedAlertIds: [alert.id],
      mitreTechniques: alert.mitreTechniqueId ? [alert.mitreTechniqueId] : [],
      timeline: initialTimeline,
      isDemo: alert.isDemo,
    };

    try {
      if (user && activeOrg) {
        await createIncidentInOrg(activeOrg.orgId, activeOrg.ownerId, user.uid, payload);
      } else {
        setLocalIncidents((prev) => [
          {
            ...payload,
            orgId: currentOrgId,
            orgOwnerUid: currentOrgOwnerUid,
            createdByUid: currentActorUid,
            status: 'open',
            notes: [],
            createdAt: now,
            updatedAt: now,
          },
          ...prev,
        ]);
      }
      await recordActionAudit(
        'incident.escalated_from_alert',
        'incident',
        incId,
        `Escalated alert ${alert.id} to incident ${incId}`
      );
      addToast('success', 'Escalated to incident', payload.title);
      navigateTo('incident-management');
    } catch (err) {
      addToast('error', 'Escalation failed', err instanceof Error ? err.message : undefined);
    }
  };

  const handleCreateIncident = async (payload: {
    title: string;
    description: string;
    severity: SeverityLevel;
    linkedAlertIds: string[];
    mitreTechniques: string[];
  }) => {
    const incId = `inc-${Date.now().toString(36)}`;
    const isDemo = liveSensors.length === 0;
    const now = new Date().toISOString();
    const initialTimeline: IncidentTimelineEvent[] = [
      {
        id: `tl-${Date.now().toString(36)}`,
        timestamp: now,
        actor: actorLabel,
        action: `Created incident case "${payload.title}"`,
      },
    ];
    try {
      if (user && activeOrg) {
        await createIncidentInOrg(activeOrg.orgId, activeOrg.ownerId, user.uid, {
          id: incId,
          ...payload,
          timeline: initialTimeline,
          isDemo,
        });
      } else {
        setLocalIncidents((prev) => [
          {
            id: incId,
            orgId: currentOrgId,
            orgOwnerUid: currentOrgOwnerUid,
            createdByUid: currentActorUid,
            ...payload,
            status: 'open',
            notes: [],
            timeline: initialTimeline,
            isDemo,
            createdAt: now,
            updatedAt: now,
          },
          ...prev,
        ]);
      }
      await recordActionAudit('incident.created', 'incident', incId, `Created incident "${payload.title}"`);
      addToast('success', 'Incident case created', payload.title);
    } catch (err) {
      addToast('error', 'Failed to create incident', err instanceof Error ? err.message : undefined);
    }
  };

  const handleUpdateIncident = async (
    incident: SecurityIncident,
    updates: Partial<{
      status: IncidentStatus;
      assigneeUid: string;
      noteText: string;
      resolutionSummary: string;
    }>
  ) => {
    const now = new Date().toISOString();
    const nextNotes: IncidentNote[] = [...(incident.notes ?? [])];
    const nextTimeline: IncidentTimelineEvent[] = [...(incident.timeline ?? [])];
    const auditActions: string[] = [];

    if (updates.status && updates.status !== incident.status) {
      nextTimeline.push({
        id: `tl-${Date.now().toString(36)}-st`,
        timestamp: now,
        actor: actorLabel,
        action: `Status transitioned from ${incident.status} to ${updates.status}`,
      });
      auditActions.push(`status=${updates.status}`);
    }

    if (updates.assigneeUid !== undefined && updates.assigneeUid !== incident.assigneeUid) {
      nextTimeline.push({
        id: `tl-${Date.now().toString(36)}-asg`,
        timestamp: now,
        actor: actorLabel,
        action: `Assigned case to ${updates.assigneeUid}`,
      });
      auditActions.push(`assignee=${updates.assigneeUid}`);
    }

    if (updates.noteText) {
      nextNotes.push({
        id: `note-${Date.now().toString(36)}`,
        author: actorLabel,
        text: updates.noteText,
        createdAt: now,
      });
      nextTimeline.push({
        id: `tl-${Date.now().toString(36)}-note`,
        timestamp: now,
        actor: actorLabel,
        action: `Logged investigation note`,
      });
      auditActions.push('note_added');
    }

    if (updates.resolutionSummary !== undefined) {
      nextTimeline.push({
        id: `tl-${Date.now().toString(36)}-res`,
        timestamp: now,
        actor: actorLabel,
        action: 'Updated resolution & containment summary',
      });
      auditActions.push('resolution_updated');
    }

    try {
      if (user && activeOrg && firestoreIncidents.some((i) => i.id === incident.id)) {
        await updateIncidentInOrg(activeOrg.orgId, incident.id, {
          ...(updates.status ? { status: updates.status } : {}),
          ...(updates.assigneeUid !== undefined ? { assigneeUid: updates.assigneeUid } : {}),
          ...(updates.resolutionSummary !== undefined
            ? { resolutionSummary: updates.resolutionSummary }
            : {}),
          notes: nextNotes,
          timeline: nextTimeline,
        });
      } else {
        setLocalIncidents((prev) =>
          prev.map((i) =>
            i.id === incident.id
              ? {
                  ...i,
                  ...(updates.status ? { status: updates.status } : {}),
                  ...(updates.assigneeUid !== undefined ? { assigneeUid: updates.assigneeUid } : {}),
                  ...(updates.resolutionSummary !== undefined
                    ? { resolutionSummary: updates.resolutionSummary }
                    : {}),
                  notes: nextNotes,
                  timeline: nextTimeline,
                  updatedAt: now,
                }
              : i
          )
        );
      }

      await recordActionAudit(
        updates.status ? `incident.${updates.status}` : 'incident.updated',
        'incident',
        incident.id,
        `Incident "${incident.title}" updated (${auditActions.join(', ') || 'metadata'})`
      );

      if (updates.status) {
        addToast('success', `Incident updated to ${updates.status}`, incident.title);
      } else if (updates.noteText) {
        addToast('success', 'Investigation note logged', incident.title);
      } else if (updates.assigneeUid !== undefined) {
        addToast('success', `Assigned to ${updates.assigneeUid}`, incident.title);
      } else if (updates.resolutionSummary !== undefined) {
        addToast('success', 'Resolution summary saved', incident.title);
      }
    } catch (err) {
      addToast('error', 'Failed to update incident', err instanceof Error ? err.message : undefined);
    }
  };

  const handlePcapJobCreated = async (job: PcapAnalysisJob) => {
    setLocalPcapJobs((prev) => [job, ...prev]);
    if (user && activeOrg) {
      await savePcapJobToOrg(activeOrg.orgId, activeOrg.ownerId, user.uid, job);
      await writeAuditLogToOrg(
        activeOrg.orgId,
        activeOrg.ownerId,
        user.uid,
        'pcap.uploaded',
        'pcap_job',
        job.id,
        `Submitted ${job.fileName} (${job.status})`
      );
    }
  };

  const handleRegisterSensor = async (payload: {
    id: string;
    name: string;
    interfaceName: string;
    location: string;
  }) => {
    try {
      if (user && activeOrg) {
        await registerSensorInOrg(activeOrg.orgId, activeOrg.ownerId, user.uid, payload);
      } else {
        const now = new Date().toISOString();
        setLocalSensors((prev) => [
          {
            ...payload,
            orgId: currentOrgId,
            orgOwnerUid: currentOrgOwnerUid,
            createdByUid: currentActorUid,
            status: 'pending',
            isDemo: false,
            createdAt: now,
            updatedAt: now,
          },
          ...prev,
        ]);
      }
      await recordActionAudit('sensor.registered', 'sensor', payload.id, `Registered sensor ${payload.name}`);
      addToast('success', 'Sensor record registered', payload.name);
    } catch (err) {
      addToast('error', 'Sensor registration failed', err instanceof Error ? err.message : undefined);
    }
  };

  const handleDeleteSensor = async (sensor: NetworkSensor) => {
    try {
      if (user && activeOrg && firestoreSensors.some((s) => s.id === sensor.id)) {
        await deleteSensorInOrg(activeOrg.orgId, sensor.id);
      }
      setLocalSensors((prev) => prev.filter((s) => s.id !== sensor.id));
      setLiveSensors((prev) => prev.filter((s) => s.id !== sensor.id));
      await recordActionAudit('sensor.removed', 'sensor', sensor.id, `Removed sensor ${sensor.name}`);
      addToast('info', 'Sensor removed', sensor.name);
    } catch (err) {
      addToast('error', 'Failed to remove sensor', err instanceof Error ? err.message : undefined);
    }
  };

  const handleSeedDemoToWorkspace = async () => {
    if (!user || !activeOrg) return;
    for (const alert of DEMO_ALERTS) {
      await saveAlertToOrg(activeOrg.orgId, activeOrg.ownerId, user.uid, alert);
    }
    for (const inc of DEMO_INCIDENTS) {
      await createIncidentInOrg(activeOrg.orgId, activeOrg.ownerId, user.uid, {
        id: inc.id,
        title: inc.title,
        description: inc.description,
        severity: inc.severity,
        assigneeUid: inc.assigneeUid,
        linkedAlertIds: inc.linkedAlertIds,
        mitreTechniques: inc.mitreTechniques,
        notes: inc.notes,
        timeline: inc.timeline,
        isDemo: true,
      });
    }
    await recordActionAudit(
      'workspace.demo_seeded',
      'organization',
      activeOrg.orgId,
      'Seeded labeled DEMO alerts and incidents to Firestore workspace'
    );
  };

  const handleCreateOrganization = async (orgId: string, name: string) => {
    if (!user) return;
    const newOrg = await createOrganizationWorkspace(user, orgId, name);
    setOrganizations((prev) => [...prev, newOrg]);
    setActiveOrg(newOrg);
    setUserRole('admin');
  };

  const handleUpdateMemberRole = async (uid: string, role: UserRole) => {
    if (!activeOrg) return;
    try {
      await updateMemberRoleInOrg(activeOrg.orgId, uid, role);
      await recordActionAudit('member.role_updated', 'member', uid, `Updated role to ${role}`);
      addToast('success', 'Member role updated', `Assigned role: ${role}`);
    } catch (err) {
      addToast('error', 'Failed to update role', err instanceof Error ? err.message : undefined);
    }
  };

  const handleInvestigateAlert = (alert: SecurityAlert) => {
    setAiInitialPcapJob(null);
    setAiInitialPcapFinding(null);
    setAiInitialAlertId(alert.id);
    navigateTo('ai-analyst');
  };

  const handleInvestigatePcapWithAi = (job: PcapAnalysisJob, finding?: PcapFinding | null) => {
    setAiInitialAlertId(null);
    setAiInitialIncidentId(null);
    setAiInitialPcapJob(job);
    setAiInitialPcapFinding(finding ?? null);
    navigateTo('ai-analyst');
  };

  if (workspaceMode === 'noc-twin') {
    return (
      <>
        <NocDashboardView
          orgId={currentOrgId}
          actorUid={currentActorUid}
          user={user}
          onSignIn={() => void handleSignIn()}
          onSignOut={() => void handleSignOut()}
          onOpenSocConsole={() => setWorkspaceMode('soc-forensics')}
          onNotify={addToast}
        />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  return (
    <div className="min-h-screen soc-shell-bg text-slate-100 flex">
      <button
        type="button"
        onClick={() => setWorkspaceMode('noc-twin')}
        className="fixed bottom-4 right-4 z-40 rounded-xl bg-[#353535] hover:bg-[#505050] border border-[#F4B65D]/45 px-3.5 py-2 text-xs font-medium text-[#F4B65D] shadow-[0_12px_30px_rgba(0,0,0,0.5)] transition-colors"
      >
        ← Return to 3D NOC Digital Twin
      </button>
      <Sidebar
        activePage={activePage}
        onNavigate={(page) => navigateTo(page)}
        openAlertCount={openAlertCount}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <TopBar
          activePage={activePage}
          onNavigate={navigateTo}
          onOpenMobileNav={() => setMobileNavOpen(true)}
          user={user}
          activeOrg={activeOrg}
          userRole={userRole}
          onSignIn={() => void handleSignIn()}
          onSignOut={() => void handleSignOut()}
          authLoading={authLoading}
          mlHealth={mlHealth}
          wsConnected={wsConnected}
          wsTransport={wsTransport}
          realSensorCount={liveSensors.length}
          alerts={effectiveAlerts}
          incidents={effectiveIncidents}
          sensors={activeSensors}
          flows={activeFlows}
          notifications={notifications}
          onMarkNotificationRead={handleMarkNotificationRead}
          onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
        />

        {authError && (
          <div className="mx-4 lg:mx-6 mt-3 rounded-xl soc-panel-danger px-4 py-2.5 text-xs text-red-200 flex items-center justify-between">
            <span>{authError}</span>
            <button
              type="button"
              onClick={() => setAuthError(null)}
              className="text-[#F87171] hover:text-white underline font-medium transition-colors"
            >
              Dismiss
            </button>
          </div>
        )}

        <main className="relative z-10 flex-1 p-4 lg:p-6 max-w-[1600px] w-full mx-auto">
          {activePage === 'overview' && (
            <OverviewPage
              flows={activeFlows}
              alerts={effectiveAlerts}
              sensors={activeSensors}
              realSensorCount={liveSensors.length}
              mlHealth={mlHealth}
              onNavigate={navigateTo}
              onInvestigateAlert={handleInvestigateAlert}
            />
          )}

          {activePage === 'live-monitoring' && (
            <LiveMonitoringPage
              wsConnected={wsConnected}
              wsTransport={wsTransport}
              liveSensors={liveSensors}
              liveFlows={liveFlows}
              demoFlows={DEMO_FLOWS}
              onNavigate={(page) => navigateTo(page)}
            />
          )}

          {activePage === 'security-alerts' && (
            <SecurityAlertsPage
              alerts={effectiveAlerts}
              canWrite={canWrite}
              initialSearch={alertSearchOverride}
              onUpdateStatus={handleUpdateAlertStatus}
              onEscalateToIncident={handleEscalateToIncident}
              onInvestigateWithAi={handleInvestigateAlert}
            />
          )}

          {activePage === 'incident-management' && (
            <IncidentManagementPage
              incidents={effectiveIncidents}
              alerts={effectiveAlerts}
              canWrite={canWrite}
              onCreateIncident={handleCreateIncident}
              onUpdateIncident={handleUpdateIncident}
              onAnalyzeIncidentWithAi={(inc) => {
                setAiInitialIncidentId(inc.id);
                navigateTo('ai-analyst');
              }}
              onNotify={addToast}
            />
          )}

          {activePage === 'pcap-analyzer' && (
            <PcapAnalyzerPage
              orgId={currentOrgId}
              actorUid={currentActorUid}
              userRole={userRole}
              canWrite={canWrite}
              mlHealth={mlHealth}
              jobs={effectivePcapJobs}
              onJobCreated={(job) => void handlePcapJobCreated(job)}
              onInvestigateWithAi={handleInvestigatePcapWithAi}
              onNotify={addToast}
            />
          )}

          {activePage === 'threat-detection' && (
            <ThreatDetectionPage
              orgId={currentOrgId}
              flows={activeFlows}
              mlHealth={mlHealth}
              realSensorCount={liveSensors.length}
              onNotify={addToast}
            />
          )}

          {activePage === 'network-topology' && (
            <NetworkTopologyPage
              flows={activeFlows}
              alerts={effectiveAlerts}
              sensors={activeSensors}
              realSensorCount={liveSensors.length}
              onNavigate={navigateTo}
              onInvestigateAlert={handleInvestigateAlert}
            />
          )}

          {activePage === 'investigations' && (
            <InvestigationsPage
              incidents={effectiveIncidents}
              alerts={effectiveAlerts}
              pcapJobs={effectivePcapJobs}
              canWrite={canWrite}
              actorName={actorLabel}
              onUpdateIncident={handleUpdateIncident}
              onAnalyzeIncidentWithAi={(inc) => {
                setAiInitialIncidentId(inc.id);
                navigateTo('ai-analyst');
              }}
              onNotify={addToast}
            />
          )}

          {activePage === 'ai-analyst' && (
            <AiAnalystPage
              orgId={currentOrgId}
              actorUid={currentActorUid}
              alerts={effectiveAlerts}
              incidents={effectiveIncidents}
              pcapJobs={effectivePcapJobs}
              initialAlertId={aiInitialAlertId}
              initialIncidentId={aiInitialIncidentId}
              initialPcapJob={aiInitialPcapJob}
              initialPcapFinding={aiInitialPcapFinding}
              realSensorCount={liveSensors.length}
              onNotify={addToast}
            />
          )}

          {activePage === 'mitre-attack' && (
            <MitreAttackPage
              alerts={effectiveAlerts}
              realSensorCount={liveSensors.length}
              mlHealth={mlHealth}
              onViewMatchingAlerts={(techniqueId) => navigateTo('security-alerts', techniqueId)}
            />
          )}

          {activePage === 'threat-intelligence' && (
            <ThreatIntelligencePage
              flows={activeFlows}
              alerts={effectiveAlerts}
              realSensorCount={liveSensors.length}
              onNavigate={navigateTo}
            />
          )}

          {activePage === 'ml-models' && (
            <MlModelsPage
              mlHealth={mlHealth}
              models={mlModels}
              loading={mlLoading}
              onRefresh={() => void refreshMlStatus(true)}
            />
          )}

          {activePage === 'sensor-management' && (
            <SensorManagementPage
              orgId={currentOrgId}
              sensors={effectiveSensors}
              liveSensors={liveSensors}
              canWrite={canWrite}
              onRegisterSensor={handleRegisterSensor}
              onDeleteSensor={handleDeleteSensor}
              onNotify={addToast}
            />
          )}

          {activePage === 'reports' && (
            <ReportsPage
              orgId={currentOrgId}
              alerts={effectiveAlerts}
              incidents={effectiveIncidents}
              pcapJobs={effectivePcapJobs}
              realSensorCount={liveSensors.length}
              onNotify={addToast}
            />
          )}

          {activePage === 'audit-logs' && (
            <AuditLogsPage
              orgId={currentOrgId}
              auditLogs={mergedAuditLogs}
              onNotify={addToast}
            />
          )}

          {activePage === 'settings' && (
            <SettingsPage
              user={user}
              activeOrg={activeOrg}
              organizations={organizations}
              members={members}
              userRole={userRole}
              auditLogs={mergedAuditLogs}
              onCreateOrganization={handleCreateOrganization}
              onSwitchOrganization={(org) => setActiveOrg(org)}
              onUpdateMemberRole={handleUpdateMemberRole}
              onSeedDemoToWorkspace={handleSeedDemoToWorkspace}
              onNotify={addToast}
            />
          )}
        </main>
      </div>

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <SentinelWorkspace />
    </ErrorBoundary>
  );
}
