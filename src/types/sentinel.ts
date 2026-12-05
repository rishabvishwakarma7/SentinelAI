export const ATTACK_CATEGORIES = [
  'BENIGN',
  'DoS',
  'DDoS',
  'PortScan',
  'Brute Force',
  'Web Attacks',
  'Botnet',
  'Anomaly',
] as const;

export type AttackCategory = (typeof ATTACK_CATEGORIES)[number];

export const SEVERITY_LEVELS = [
  'critical',
  'high',
  'medium',
  'low',
  'informational',
] as const;

export type SeverityLevel = (typeof SEVERITY_LEVELS)[number];
export type AlertStatus = 'open' | 'acknowledged' | 'investigating' | 'resolved';
export type IncidentStatus = 'open' | 'triage' | 'contained' | 'closed';
export type SensorStatus = 'pending' | 'connected' | 'disconnected' | 'degraded';
export type LiveConnectionState = 'Connected' | 'Disconnected' | 'Connecting' | 'Error';
export type UserRole = 'admin' | 'analyst' | 'viewer';

export type NavPageId =
  | 'overview'
  | 'live-monitoring'
  | 'security-alerts'
  | 'incident-management'
  | 'pcap-analyzer'
  | 'threat-detection'
  | 'network-topology'
  | 'investigations'
  | 'ai-analyst'
  | 'mitre-attack'
  | 'threat-intelligence'
  | 'ml-models'
  | 'sensor-management'
  | 'reports'
  | 'audit-logs'
  | 'settings';

export type NavSectionId =
  | 'Operations'
  | 'Detection & Forensics'
  | 'Intelligence'
  | 'Administration';

export interface NavItemConfig {
  id: NavPageId;
  path: string;
  label: string;
  section: NavSectionId;
}

export const NAV_ITEMS: NavItemConfig[] = [
  { id: 'overview', path: '/overview', label: 'Overview', section: 'Operations' },
  { id: 'live-monitoring', path: '/live-monitoring', label: 'Live Network Monitoring', section: 'Operations' },
  { id: 'security-alerts', path: '/security-alerts', label: 'Security Alerts', section: 'Operations' },
  { id: 'incident-management', path: '/incidents', label: 'Incident Management', section: 'Operations' },
  { id: 'pcap-analyzer', path: '/pcap-analyzer', label: 'PCAP Analyzer', section: 'Detection & Forensics' },
  { id: 'threat-detection', path: '/threat-detection', label: 'Threat Detection', section: 'Detection & Forensics' },
  { id: 'network-topology', path: '/network-topology', label: 'Network Topology', section: 'Detection & Forensics' },
  { id: 'investigations', path: '/investigations', label: 'Investigations', section: 'Detection & Forensics' },
  { id: 'ai-analyst', path: '/ai-analyst', label: 'AI Security Analyst', section: 'Intelligence' },
  { id: 'mitre-attack', path: '/mitre-attack', label: 'MITRE ATT&CK', section: 'Intelligence' },
  { id: 'threat-intelligence', path: '/threat-intelligence', label: 'Threat Intelligence', section: 'Intelligence' },
  { id: 'ml-models', path: '/ml-models', label: 'ML Model Management', section: 'Intelligence' },
  { id: 'sensor-management', path: '/sensors', label: 'Sensor Management', section: 'Administration' },
  { id: 'reports', path: '/reports', label: 'Reports', section: 'Administration' },
  { id: 'audit-logs', path: '/audit-logs', label: 'Audit Logs', section: 'Administration' },
  { id: 'settings', path: '/settings', label: 'Settings', section: 'Administration' },
];

export function resolvePageFromPath(pathname: string): NavPageId {
  const clean = pathname.replace(/\/+$/, '').toLowerCase() || '/overview';
  const exact = NAV_ITEMS.find((n) => n.path === clean);
  if (exact) return exact.id;
  if (clean === '/incident-management') return 'incident-management';
  if (clean === '/sensor-management') return 'sensor-management';
  if (clean === '/topology') return 'network-topology';
  if (clean === '/threat-intel') return 'threat-intelligence';
  if (clean === '/audit') return 'audit-logs';
  return 'overview';
}

export interface NetworkFlow {
  id: string;
  timestamp: string;
  sourceIp: string;
  sourcePort: number;
  destinationIp: string;
  destinationPort: number;
  protocol: 'TCP' | 'UDP' | 'ICMP' | 'HTTP' | 'TLS';
  bytesSent: number;
  bytesReceived: number;
  packetCount: number;
  durationMs: number;
  classification: AttackCategory;
  confidence: number | null;
  anomalyScore?: number | null;
  detectionMethod?: string;
  severity?: SeverityLevel;
  sensorId: string;
  isDemo: boolean;
}

export interface SecurityAlert {
  id: string;
  orgId: string;
  orgOwnerUid: string;
  createdByUid: string;
  title: string;
  category: AttackCategory;
  severity: SeverityLevel;
  status: AlertStatus;
  sourceIp: string;
  destinationIp: string;
  destinationPort: number;
  protocol: string;
  sensorId: string;
  mitreTechniqueId?: string;
  confidence?: number | null;
  detectionMethod?: string;
  evidenceSummary: string;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface IncidentNote {
  id: string;
  author: string;
  text: string;
  createdAt: string;
}

export interface IncidentTimelineEvent {
  id: string;
  timestamp: string;
  actor: string;
  action: string;
}

export interface SecurityIncident {
  id: string;
  orgId: string;
  orgOwnerUid: string;
  createdByUid: string;
  title: string;
  description: string;
  severity: SeverityLevel;
  status: IncidentStatus;
  assigneeUid?: string;
  linkedAlertIds: string[];
  mitreTechniques: string[];
  notes?: IncidentNote[];
  timeline?: IncidentTimelineEvent[];
  resolutionSummary?: string;
  aiSummary?: string;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface NetworkSensor {
  id: string;
  orgId: string;
  orgOwnerUid: string;
  createdByUid: string;
  name: string;
  interfaceName: string;
  location: string;
  status: SensorStatus;
  version?: string;
  lastHeartbeat?: string;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

export type TopologyNodeType =
  | 'gateway'
  | 'router'
  | 'server'
  | 'workstation'
  | 'device'
  | 'subnet'
  | 'external'
  | 'suspicious'
  | 'attacker';

export type TopologyRiskState = 'normal' | 'suspicious' | 'high' | 'critical' | 'disconnected';

export interface NetworkNode {
  id: string;
  ip: string;
  hostname: string;
  deviceType: TopologyNodeType;
  subnet: string;
  riskState: TopologyRiskState;
  x: number;
  y: number;
  openPorts: number[];
  protocols: string[];
  trafficBytes: number;
  flowCount: number;
  associatedAlertIds: string[];
  threatScore: number;
  lastObservedAt: string;
  isDemo: boolean;
}

export interface NetworkConnection {
  id: string;
  sourceNodeId: string;
  targetNodeId: string;
  sourceIp: string;
  destinationIp: string;
  protocol: string;
  destinationPort: number;
  bytesTotal: number;
  packetCount: number;
  flowCount: number;
  classification: AttackCategory;
  riskState: TopologyRiskState;
  lastObservedAt: string;
  isDemo: boolean;
}

export interface TopologySnapshot {
  nodes: NetworkNode[];
  connections: NetworkConnection[];
  isDemo: boolean;
}

export interface SuspiciousIpSummary {
  ip: string;
  role: 'source' | 'destination' | 'both';
  category: AttackCategory;
  flowCount: number;
}

export interface SuspiciousTimelinePoint {
  timestamp: string;
  eventCount: number;
  topCategory: AttackCategory;
}

export type PcapWorkflowState =
  | 'IDLE'
  | 'VALIDATING'
  | 'UPLOADING'
  | 'PROCESSING'
  | 'COMPLETED'
  | 'FAILED'
  | 'ENGINE_DISCONNECTED';

export interface PcapAnalysisConfig {
  deepPacketInspection: boolean;
  behavioralAnomalyDetection: boolean;
  dnsSuspiciousActivityDetection: boolean;
  mlClassificationEnabled: boolean;
  confidenceThreshold: number;
}

export interface PcapAnalysisMetadata {
  orgId: string;
  actorUid: string;
  sourceLabel?: string;
  notes?: string;
  submittedAt: string;
}

export interface PcapCaptureMetadata {
  format?: string;
  endianness?: string;
  sha256?: string;
  fileSizeBytes?: number;
  captureStart?: string | null;
  captureEnd?: string | null;
  linkLayer?: string | null;
}

export interface PcapTrafficSummary {
  totalPackets: number | null;
  totalBytes: number | null;
  captureDurationSeconds: number | null;
  uniqueSourceIps: number | null;
  uniqueDestinationIps: number | null;
  protocolCount: number | null;
  totalFlows?: number | null;
}

export interface PcapProtocolBreakdown {
  TCP: number | null;
  UDP: number | null;
  DNS: number | null;
  HTTP: number | null;
  'HTTPS/TLS': number | null;
  ICMP: number | null;
  Other: number | null;
  raw?: Record<string, number>;
}

export interface PcapIpStatEntry {
  id: string;
  sourceIp: string;
  destinationIp: string;
  packetCount: number | null;
  trafficVolumeBytes: number | null;
  associatedAlerts: number | null;
  threatClassification: string | null;
  protocols?: string[];
}

export interface PcapFinding {
  findingId: string;
  attackCategory: string;
  severity: SeverityLevel;
  confidenceScore: number | null;
  sourceIp: string;
  destinationIp: string;
  destinationPort?: number | null;
  protocol?: string | null;
  timestamp: string;
  evidence: string;
  detectionMethod: string;
  mitreTechniqueId?: string | null;
}

export interface PcapTimelineEntry {
  id: string;
  timestamp: string;
  source: string;
  destination: string;
  protocol: string;
  eventCategory: string;
  severity: SeverityLevel;
  details?: string;
}

export interface PcapModelInformation {
  classifierName?: string | null;
  classifierVersion?: string | null;
  anomalyDetectorName?: string | null;
  anomalyDetectorVersion?: string | null;
  featureExtractor?: string | null;
}

export interface PcapBackendResponse {
  analysis_id: string;
  status: string;
  filename: string;
  capture_metadata?: Record<string, unknown> | null;
  traffic_summary?: Record<string, unknown> | null;
  protocol_distribution?: Record<string, unknown> | null;
  ip_statistics?: unknown[] | null;
  findings?: unknown[] | null;
  timeline?: unknown[] | null;
  model_information?: Record<string, unknown> | null;
  processing_time?: number | null;
  error?: string;
}

export interface PcapAnalysisJob {
  id: string;
  analysisId?: string;
  orgId: string;
  orgOwnerUid: string;
  createdByUid: string;
  fileName: string;
  fileSizeBytes: number;
  sha256: string;
  format: 'pcap' | 'pcapng';
  endianness?: 'little' | 'big';
  status: 'validated' | 'queued' | 'completed' | 'ml_disconnected' | 'failed';
  workflowState?: PcapWorkflowState;
  mlServiceStatus: string;
  findingsSummary?: string;
  findingsCount?: number | null;
  highestSeverity?: SeverityLevel | 'none' | null;
  analysisConfig?: PcapAnalysisConfig;
  analysisMetadata?: PcapAnalysisMetadata;
  captureMetadata?: PcapCaptureMetadata | null;
  trafficSummary?: PcapTrafficSummary | null;
  protocolBreakdown?: PcapProtocolBreakdown | null;
  ipStatistics?: PcapIpStatEntry[] | null;
  findings?: PcapFinding[] | null;
  timeline?: PcapTimelineEntry[] | null;
  modelInformation?: PcapModelInformation | null;
  processingTimeSeconds?: number | null;
  // Legacy / summary fields preserved for backward compatibility
  packetCount?: number | null;
  flowCount?: number | null;
  durationSeconds?: number | null;
  classifications?: Partial<Record<AttackCategory, number>> | null;
  protocolDistribution?: Record<string, number> | null;
  suspiciousIps?: SuspiciousIpSummary[] | null;
  suspiciousTimeline?: SuspiciousTimelinePoint[] | null;
  flaggedFlows?: NetworkFlow[] | null;
  anomalies?: string[] | null;
  isTestFixture?: boolean;
  error?: string;
  createdAt: string;
  updatedAt: string;
}

export interface MlServiceHealth {
  connected: boolean;
  status: 'connected' | 'disconnected' | 'degraded';
  serviceUrl: string;
  checkedAt: string;
  latencyMs?: number;
  version?: string;
  uptimeSeconds?: number;
  error?: string;
}

export type MlModelCategory =
  | 'XGBoost Attack Classifier'
  | 'Isolation Forest Anomaly Detector'
  | 'Rule-Based Detection Engine';

export interface MlModelInfo {
  id: string;
  name: string;
  modelType?: MlModelCategory;
  version: string;
  framework: string;
  supportedCategories: AttackCategory[];
  status: 'loaded' | 'unloaded' | 'unknown';
  lastTrainedAt?: string;
  accuracy?: number | null;
  precision?: number | null;
  recall?: number | null;
  f1Score?: number | null;
  falsePositiveRate?: number | null;
}

export interface MlModelsResponse {
  connected: boolean;
  models: MlModelInfo[];
  error?: string;
}

export interface FlowDetectPayload {
  orgId: string;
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

export interface FlowDetectResponse {
  connected: boolean;
  mlServiceStatus: string;
  classification?: AttackCategory;
  confidence?: number;
  anomalyScore?: number;
  modelVersion?: string;
  error?: string;
}

export interface MitreSubTechnique {
  id: string;
  name: string;
  description: string;
}

export interface MitreTechnique {
  techniqueId: string;
  name: string;
  tactic: string;
  description: string;
  categories: AttackCategory[];
  detectionGuidance: string;
  subTechniques: MitreSubTechnique[];
}

export interface AuditLogEntry {
  id: string;
  orgId: string;
  orgOwnerUid: string;
  actorUid: string;
  actorLabel?: string;
  action: string;
  resourceType: string;
  resourceId: string;
  details: string;
  createdAt: string;
}

export interface OrganizationInfo {
  orgId: string;
  name: string;
  ownerId: string;
  mlServiceUrl?: string;
  createdAt: string;
  updatedAt: string;
}

export interface OrganizationMember {
  userId: string;
  orgId: string;
  orgOwnerUid: string;
  displayName: string;
  role: UserRole;
  joinedAt: string;
  updatedAt: string;
}

export interface TrafficTimelinePoint {
  label: string;
  totalFlows: number;
  threatsDetected: number;
}

export interface DetectionTimelinePoint {
  label: string;
  critical: number;
  high: number;
  medium: number;
  low: number;
  informational: number;
}

export interface ProtocolDistItem {
  protocol: string;
  count: number;
  percentage: number;
  bytesTotal: number;
}

export interface EntityTrafficSummary {
  label: string;
  count: number;
  threatCount: number;
  bytesTotal: number;
}

export interface ThreatIntelSummary {
  topAttackingIps: Array<{
    ip: string;
    threatFlows: number;
    categories: AttackCategory[];
    highestSeverity: SeverityLevel;
    alertCount: number;
  }>;
  mostTargetedHosts: Array<{
    ip: string;
    inboundThreatFlows: number;
    portsTargeted: number[];
    alertCount: number;
  }>;
  topAttackCategories: Array<{ category: AttackCategory; count: number; percentage: number }>;
  activeMitreTechniques: Array<{ techniqueId: string; name: string; tactic: string; alertCount: number }>;
}

export interface GlobalSearchResult {
  id: string;
  kind: 'alert' | 'incident' | 'sensor' | 'flow' | 'mitre' | 'page';
  title: string;
  subtitle: string;
  targetPage: NavPageId;
  queryHint?: string;
}

export interface SocNotification {
  id: string;
  title: string;
  subtitle: string;
  severity: SeverityLevel;
  timestamp: string;
  targetPage: NavPageId;
  read: boolean;
}

export interface AiChatTurn {
  role: 'analyst' | 'assistant';
  content: string;
  timestamp: string;
}

export interface AiAnalysisRequest {
  action: 'explain_event' | 'summarize_incident' | 'map_mitre' | 'generate_report';
  question: string;
  conversationHistory?: AiChatTurn[];
  evidenceContext: {
    alerts?: SecurityAlert[];
    incident?: SecurityIncident | null;
    flows?: NetworkFlow[];
    pcapJob?: Partial<PcapAnalysisJob> | null;
    pcapFinding?: PcapFinding | null;
    isDemoContext: boolean;
  };
}

export interface AiAnalysisResponse {
  model: string;
  generatedAt: string;
  observedFacts: string[];
  detectionEngineFindings: string[];
  hypotheses: string[];
  investigationSteps: string[];
  mitreMappings: Array<{
    techniqueId: string;
    tactic: string;
    name: string;
    rationale: string;
  }>;
  classificationExplanation: string;
  attackExplanation?: string;
  potentialImpact?: string;
  incidentReport?: string;
  executiveSummary: string;
  dataLimitations: string[];
}

export interface ToastMessage {
  id: string;
  variant: 'success' | 'error' | 'info' | 'warning';
  title: string;
  description?: string;
}

// --- Architecture Integration Contracts (Zeek / PostgreSQL / Redis / FastAPI) ---

export interface ZeekSensorIngestContract {
  sensorId: string;
  orgId: string;
  interfaceName: string;
  zeekVersion: string;
  captureFormat: 'conn.log' | 'http.log' | 'dns.log' | 'ssl.log' | 'notice.log';
  flows: Array<Omit<NetworkFlow, 'id' | 'isDemo'>>;
  heartbeatIso: string;
}

export interface PostgresPersistenceContract {
  engine: 'postgresql';
  schemaVersion: string;
  tables: readonly ['network_flows', 'security_alerts', 'incidents', 'pcap_jobs', 'sensors', 'audit_logs'];
  retentionDays: number;
}

export interface RedisStreamContract {
  engine: 'redis-streams';
  channels: {
    rawFlows: string;
    mlPredictions: string;
    socAlerts: string;
  };
  consumerGroup: string;
}
