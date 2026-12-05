export type NodeHealthStatus = 'normal' | 'degraded' | 'critical' | 'offline';
export type ConnectionType = 'primary' | 'backup' | 'power' | 'fiber';
export type AlertSeverity = 'critical' | 'warning' | 'info' | 'resolved';
export type CameraProjectionMode = '3d' | '2d';

export type NocNodeKind =
  | 'cell-tower'
  | 'rru'
  | 'bbu'
  | 'fiber-hub'
  | 'noc'
  | 'edge-router'
  | 'microwave'
  | 'satellite'
  | 'gps'
  | 'power-system'
  | 'battery';

export interface NocNode {
  id: string;
  name: string;
  shortLabel: string;
  kind: NocNodeKind;
  typeLabel: string;
  sectorId: string;
  ipAddress: string;
  status: NodeHealthStatus;
  position: [number, number, number];
  cpuUsage: number;
  memoryUsage: number;
  temperatureC: number;
  signalStrengthDbm: number;
  packetLossPct: number;
  latencyMs: number;
  throughputGbps: number;
  powerDrawKw: number;
  lastCommunication: string;
  connectedNodeIds: string[];
  regionId: string;
  vendorModel: string;
  rackLocation: string;
  isSimulated: true;
}

export interface NocConnection {
  id: string;
  fromId: string;
  toId: string;
  type: ConnectionType;
  label: string;
  bandwidthGbps: number;
  utilizationPct: number;
  latencyMs: number;
  status: NodeHealthStatus;
  waypoints?: Array<[number, number, number]>;
}

export interface NocAlert {
  id: string;
  title: string;
  description: string;
  severity: AlertSeverity;
  timestamp: string;
  affectedNodeId: string;
  affectedNodeName: string;
  prevThroughputGbps: number;
  currThroughputGbps: number;
  trendSeries: number[];
  acknowledged: boolean;
  resolvedAt?: string;
}

export interface SpectrumSectorMetric {
  sectorId: string;
  antennaName: string;
  nodeId: string;
  congestionPct: number;
  thresholdPct: number;
  downlinkGbps: number;
  uplinkGbps: number;
  signalQuality: 'Optimal' | 'Moderate Interference' | 'Severe Attenuation';
  lastUpdated: string;
  frequencyBand: string;
}

export interface NocKpiIndicator {
  id: string;
  label: string;
  value: string;
  numericValue: number;
  unit?: string;
  status: NodeHealthStatus | 'info';
  kind: 'dial' | 'bar';
  progressPct: number;
  filterNodeIds: string[];
  description: string;
}

export interface AIIncidentDetail {
  id: string;
  nodeId: string;
  nodeName: string;
  severity: NodeHealthStatus;
  title: string;
  summary: string;
  detectedAt: string;
  sourceLabel: string;
  spectrumLoadPct: number;
  trafficLoadGbps: number;
  signalNoiseDb: number;
  packetLossPct: number;
  latencyMs: number;
  temperatureC: number;
  powerVoltageV: number;
  sparkline: number[];
  rootCauseSteps: string[];
  remediationPlan: string[];
  resolved: boolean;
}

export interface OperationsCenterOption {
  id: string;
  name: string;
  membersCount: number;
  shiftLead: string;
}

export interface NetworkRegionOption {
  id: string;
  code: string;
  name: string;
  congestionOffset: number;
  latencyOffset: number;
}

export interface LayerVisibilityState {
  primary: boolean;
  backup: boolean;
  power: boolean;
  fiber: boolean;
  labels: boolean;
  pulses: boolean;
}

export interface AnalyticsSeriesPoint {
  time: string;
  trafficGbps: number;
  bandwidthPct: number;
  latencyMs: number;
  packetLossPct: number;
  incidents: number;
  availabilityPct: number;
  powerKw: number;
}

export interface NocDashboardSnapshot {
  operationsCenterId: string;
  regionId: string;
  nodes: NocNode[];
  connections: NocConnection[];
  alerts: NocAlert[];
  sectors: SpectrumSectorMetric[];
  activeIncident: AIIncidentDetail;
  analyticsSeries: AnalyticsSeriesPoint[];
  lastTickIso: string;
  telemetryMode: 'simulated';
}
