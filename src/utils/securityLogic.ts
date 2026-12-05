import {
  ATTACK_CATEGORIES,
  NAV_ITEMS,
  SEVERITY_LEVELS,
  type AlertStatus,
  type AttackCategory,
  type DetectionTimelinePoint,
  type EntityTrafficSummary,
  type GlobalSearchResult,
  type MitreTechnique,
  type NetworkConnection,
  type NetworkFlow,
  type NetworkNode,
  type NetworkSensor,
  type ProtocolDistItem,
  type SecurityAlert,
  type SecurityIncident,
  type SeverityLevel,
  type ThreatIntelSummary,
  type TopologyRiskState,
  type TopologySnapshot,
  type TrafficTimelinePoint,
} from '../types/sentinel.ts';
import { DEMO_TOPOLOGY_NODE_LAYOUT } from '../data/demoData.ts';

export const MITRE_TECHNIQUES: MitreTechnique[] = [
  {
    techniqueId: 'T1498',
    name: 'Network Denial of Service',
    tactic: 'Impact',
    description: 'Adversaries exhaust network bandwidth or session state via volumetric floods or malformed packet bursts.',
    categories: ['DoS', 'DDoS'],
    detectionGuidance: 'Inspect SYN/ACK ratios, packet-per-second spikes, and asymmetric destination flow volumes.',
    subTechniques: [
      {
        id: 'T1498.001',
        name: 'Direct Network Flood',
        description: 'High-volume SYN, UDP, or ICMP floods sent directly toward perimeter ingress interfaces.',
      },
      {
        id: 'T1498.002',
        name: 'Reflection Amplification',
        description: 'Spoofed requests sent to open UDP resolvers to amplify traffic directed at victim IPs.',
      },
    ],
  },
  {
    techniqueId: 'T1499',
    name: 'Endpoint Denial of Service',
    tactic: 'Impact',
    description: 'Targeted exhaustion of application worker threads, TLS handshakes, or HTTP request queues.',
    categories: ['DoS', 'Web Attacks'],
    detectionGuidance: 'Correlate prolonged incomplete HTTP sessions with elevated CPU or worker saturation on target ports.',
    subTechniques: [
      {
        id: 'T1499.002',
        name: 'Service Exhaustion Flood',
        description: 'Rapid HTTP GET/POST bursts forcing web servers to exhaust socket and worker pools.',
      },
      {
        id: 'T1499.003',
        name: 'Application Exhaustion Flood',
        description: 'Expensive API queries or slowloris-style incomplete headers keeping threads occupied.',
      },
    ],
  },
  {
    techniqueId: 'T1046',
    name: 'Network Service Discovery',
    tactic: 'Discovery',
    description: 'Systematic probing of TCP/UDP ports to enumerate listening services and firewall posture.',
    categories: ['PortScan'],
    detectionGuidance: 'Flag single source IPs touching multiple distinct destination ports across short windows with RST/SYN-ACK replies.',
    subTechniques: [
      {
        id: 'T1046.001',
        name: 'Sequential TCP SYN Enumeration',
        description: 'Half-open SYN probes sweeping common administrative ports such as 22, 23, 3389, 8080, and 8443.',
      },
    ],
  },
  {
    techniqueId: 'T1110',
    name: 'Brute Force',
    tactic: 'Credential Access',
    description: 'Repeated authentication attempts against SSH, RDP, SMB, or web login endpoints.',
    categories: ['Brute Force'],
    detectionGuidance: 'Monitor high-frequency short flows to ports 22, 3389, or 443 with uniform payload sizes.',
    subTechniques: [
      {
        id: 'T1110.001',
        name: 'Password Guessing',
        description: 'Repeated interactive login attempts against exposed SSH or RDP bastions.',
      },
      {
        id: 'T1110.004',
        name: 'Credential Stuffing',
        description: 'Automated replay of leaked username/password pairs across authentication services.',
      },
    ],
  },
  {
    techniqueId: 'T1190',
    name: 'Exploit Public-Facing Application',
    tactic: 'Initial Access',
    description: 'Injection, path traversal, or deserialization payloads targeting internet-exposed HTTP/HTTPS applications.',
    categories: ['Web Attacks'],
    detectionGuidance: 'Correlate anomalous HTTP flow lengths and URI entropy with WAF/reverse-proxy error spikes.',
    subTechniques: [
      {
        id: 'T1190.001',
        name: 'HTTP Payload Injection & Traversal',
        description: 'Abnormal URI query strings or oversized POST bodies aimed at public web APIs.',
      },
    ],
  },
  {
    techniqueId: 'T1071',
    name: 'Application Layer Protocol (C2)',
    tactic: 'Command and Control',
    description: 'Periodic beaconing or command exchange over HTTP, TLS, or DNS channels from compromised hosts.',
    categories: ['Botnet', 'Anomaly'],
    detectionGuidance: 'Analyze periodic inter-arrival timing, low-jitter outbound connections, and unusual destination ASNs.',
    subTechniques: [
      {
        id: 'T1071.001',
        name: 'Web Protocols (HTTPS / TLS)',
        description: 'Beaconing traffic disguised inside encrypted TLS sessions to non-standard ports such as 8443.',
      },
      {
        id: 'T1071.004',
        name: 'DNS Tunneling',
        description: 'Asymmetric UDP/53 TXT query bursts exfiltrating encoded payloads via DNS lookups.',
      },
    ],
  },
  {
    techniqueId: 'T1095',
    name: 'Non-Application Layer Protocol',
    tactic: 'Command and Control',
    description: 'Raw socket, ICMP, or non-standard transport tunneling used to bypass deep packet inspection.',
    categories: ['Botnet', 'Anomaly'],
    detectionGuidance: 'Inspect ICMP payload sizes and sustained raw TCP/UDP streams outside baseline port profiles.',
    subTechniques: [
      {
        id: 'T1095.001',
        name: 'Raw TCP/ICMP Covert Channel',
        description: 'Unusual raw transport sessions bypassing standard application proxies.',
      },
    ],
  },
];

export interface AlertFilterOptions {
  search: string;
  severity: SeverityLevel | 'all';
  category: AttackCategory | 'all';
  status: AlertStatus | 'all';
}

export type AlertSortField = 'createdAt' | 'severity' | 'category' | 'status';
export type SortDirection = 'asc' | 'desc';

const SEVERITY_RANK: Record<SeverityLevel, number> = {
  critical: 5,
  high: 4,
  medium: 3,
  low: 2,
  informational: 1,
};

export function filterAlerts(alerts: SecurityAlert[], options: AlertFilterOptions): SecurityAlert[] {
  const q = options.search.trim().toLowerCase();
  return alerts.filter((alert) => {
    if (options.severity !== 'all' && alert.severity !== options.severity) return false;
    if (options.category !== 'all' && alert.category !== options.category) return false;
    if (options.status !== 'all' && alert.status !== options.status) return false;
    if (!q) return true;
    return (
      alert.id.toLowerCase().includes(q) ||
      alert.title.toLowerCase().includes(q) ||
      alert.sourceIp.toLowerCase().includes(q) ||
      alert.destinationIp.toLowerCase().includes(q) ||
      String(alert.destinationPort).includes(q) ||
      alert.category.toLowerCase().includes(q) ||
      (alert.mitreTechniqueId?.toLowerCase().includes(q) ?? false) ||
      alert.evidenceSummary.toLowerCase().includes(q)
    );
  });
}

export function sortAlerts(
  alerts: SecurityAlert[],
  field: AlertSortField,
  direction: SortDirection
): SecurityAlert[] {
  const mult = direction === 'asc' ? 1 : -1;
  return [...alerts].sort((a, b) => {
    if (field === 'severity') {
      return (SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity]) * mult;
    }
    if (field === 'category') {
      return a.category.localeCompare(b.category) * mult;
    }
    if (field === 'status') {
      return a.status.localeCompare(b.status) * mult;
    }
    return a.createdAt.localeCompare(b.createdAt) * mult;
  });
}

export interface FlowFilterOptions {
  search: string;
  category: AttackCategory | 'ALL';
  protocol: string | 'ALL';
}

export type FlowSortField = 'timestamp' | 'packetCount' | 'bytes' | 'classification';

export function filterFlows(flows: NetworkFlow[], options: FlowFilterOptions): NetworkFlow[] {
  const q = options.search.trim().toLowerCase();
  return flows.filter((flow) => {
    if (options.category !== 'ALL' && flow.classification !== options.category) return false;
    if (options.protocol !== 'ALL' && flow.protocol !== options.protocol) return false;
    if (!q) return true;
    return (
      flow.sourceIp.toLowerCase().includes(q) ||
      flow.destinationIp.toLowerCase().includes(q) ||
      String(flow.destinationPort).includes(q) ||
      flow.protocol.toLowerCase().includes(q) ||
      flow.classification.toLowerCase().includes(q) ||
      flow.sensorId.toLowerCase().includes(q)
    );
  });
}

export function sortFlows(
  flows: NetworkFlow[],
  field: FlowSortField,
  direction: SortDirection
): NetworkFlow[] {
  const mult = direction === 'asc' ? 1 : -1;
  return [...flows].sort((a, b) => {
    if (field === 'packetCount') {
      return (a.packetCount - b.packetCount) * mult;
    }
    if (field === 'bytes') {
      return ((a.bytesSent + a.bytesReceived) - (b.bytesSent + b.bytesReceived)) * mult;
    }
    if (field === 'classification') {
      return a.classification.localeCompare(b.classification) * mult;
    }
    return a.timestamp.localeCompare(b.timestamp) * mult;
  });
}

export function paginateItems<T>(
  items: T[],
  page: number,
  pageSize: number
): { items: T[]; totalPages: number; currentPage: number; totalItems: number } {
  const safeSize = Math.max(1, Math.floor(pageSize));
  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / safeSize));
  const currentPage = Math.min(Math.max(1, Math.floor(page)), totalPages);
  const start = (currentPage - 1) * safeSize;
  return {
    items: items.slice(start, start + safeSize),
    totalPages,
    currentPage,
    totalItems,
  };
}

export function computeTrafficTimeline(flows: NetworkFlow[]): TrafficTimelinePoint[] {
  if (flows.length === 0) return [];
  const buckets = new Map<string, TrafficTimelinePoint>();
  for (let h = 0; h < 24; h += 2) {
    const label = `${String(h).padStart(2, '0')}:00`;
    buckets.set(label, { label, totalFlows: 0, threatsDetected: 0 });
  }

  for (const flow of flows) {
    const rawHour = flow.timestamp.length >= 13 ? Number(flow.timestamp.slice(11, 13)) : 0;
    const evenHour = Number.isFinite(rawHour) ? Math.floor(Math.max(0, Math.min(23, rawHour)) / 2) * 2 : 0;
    const label = `${String(evenHour).padStart(2, '0')}:00`;
    const entry = buckets.get(label) ?? { label, totalFlows: 0, threatsDetected: 0 };
    entry.totalFlows += 1;
    if (flow.classification !== 'BENIGN') {
      entry.threatsDetected += 1;
    }
    buckets.set(label, entry);
  }

  return Array.from(buckets.values()).sort((a, b) => a.label.localeCompare(b.label));
}

export function computeAttackDistribution(
  flows: NetworkFlow[]
): Array<{ category: AttackCategory; count: number; percentage: number }> {
  const counts = new Map<AttackCategory, number>();
  for (const cat of ATTACK_CATEGORIES) {
    counts.set(cat, 0);
  }
  for (const flow of flows) {
    counts.set(flow.classification, (counts.get(flow.classification) ?? 0) + 1);
  }
  const total = flows.length;
  return ATTACK_CATEGORIES.map((category) => {
    const count = counts.get(category) ?? 0;
    return {
      category,
      count,
      percentage: total > 0 ? Math.round((count / total) * 1000) / 10 : 0,
    };
  });
}

export function computeProtocolDistribution(flows: NetworkFlow[]): ProtocolDistItem[] {
  const counts = new Map<string, { count: number; bytesTotal: number }>();
  for (const flow of flows) {
    const proto = flow.protocol || 'TCP';
    const current = counts.get(proto) ?? { count: 0, bytesTotal: 0 };
    current.count += 1;
    current.bytesTotal += flow.bytesSent + flow.bytesReceived;
    counts.set(proto, current);
  }
  const total = flows.length;
  return Array.from(counts.entries())
    .map(([protocol, info]) => ({
      protocol,
      count: info.count,
      percentage: total > 0 ? Math.round((info.count / total) * 1000) / 10 : 0,
      bytesTotal: info.bytesTotal,
    }))
    .sort((a, b) => b.count - a.count);
}

export function computeTopSourceIps(flows: NetworkFlow[], limit = 6): EntityTrafficSummary[] {
  const map = new Map<string, EntityTrafficSummary>();
  for (const flow of flows) {
    const existing = map.get(flow.sourceIp) ?? {
      label: flow.sourceIp,
      count: 0,
      threatCount: 0,
      bytesTotal: 0,
    };
    existing.count += 1;
    if (flow.classification !== 'BENIGN') existing.threatCount += 1;
    existing.bytesTotal += flow.bytesSent + flow.bytesReceived;
    map.set(flow.sourceIp, existing);
  }
  return Array.from(map.values())
    .sort((a, b) => b.threatCount - a.threatCount || b.count - a.count)
    .slice(0, limit);
}

export function computeTopDestinationPorts(flows: NetworkFlow[], limit = 6): EntityTrafficSummary[] {
  const map = new Map<string, EntityTrafficSummary>();
  for (const flow of flows) {
    const portLabel = flow.destinationPort === 0 ? `${flow.protocol}/0` : `${flow.protocol}/${flow.destinationPort}`;
    const existing = map.get(portLabel) ?? {
      label: portLabel,
      count: 0,
      threatCount: 0,
      bytesTotal: 0,
    };
    existing.count += 1;
    if (flow.classification !== 'BENIGN') existing.threatCount += 1;
    existing.bytesTotal += flow.bytesSent + flow.bytesReceived;
    map.set(portLabel, existing);
  }
  return Array.from(map.values())
    .sort((a, b) => b.count - a.count || b.threatCount - a.threatCount)
    .slice(0, limit);
}

export function computeSeverityDistribution(
  alerts: SecurityAlert[]
): Array<{ severity: SeverityLevel; count: number; percentage: number }> {
  const counts: Record<SeverityLevel, number> = {
    critical: 0,
    high: 0,
    medium: 0,
    low: 0,
    informational: 0,
  };
  for (const alert of alerts) {
    counts[alert.severity] = (counts[alert.severity] ?? 0) + 1;
  }
  const total = alerts.length;
  return SEVERITY_LEVELS.map((severity) => ({
    severity,
    count: counts[severity],
    percentage: total > 0 ? Math.round((counts[severity] / total) * 1000) / 10 : 0,
  }));
}

export function computeDetectionActivityTimeline(
  alerts: SecurityAlert[]
): DetectionTimelinePoint[] {
  const buckets = new Map<string, DetectionTimelinePoint>();
  for (const alert of alerts) {
    const hourLabel = alert.createdAt.length >= 13
      ? `${alert.createdAt.slice(11, 13)}:00`
      : '00:00';
    const current = buckets.get(hourLabel) ?? {
      label: hourLabel,
      critical: 0,
      high: 0,
      medium: 0,
      low: 0,
      informational: 0,
    };
    current[alert.severity] = (current[alert.severity] ?? 0) + 1;
    buckets.set(hourLabel, current);
  }
  return Array.from(buckets.values()).sort((a, b) => a.label.localeCompare(b.label));
}

export function deriveFlowSeverity(category: AttackCategory): SeverityLevel {
  switch (category) {
    case 'DDoS':
    case 'Botnet':
      return 'critical';
    case 'DoS':
    case 'Brute Force':
    case 'Web Attacks':
      return 'high';
    case 'PortScan':
    case 'Anomaly':
      return 'medium';
    case 'BENIGN':
      return 'informational';
  }
}

export function riskStateFromSeverity(severity: SeverityLevel | 'none'): TopologyRiskState {
  switch (severity) {
    case 'critical':
      return 'critical';
    case 'high':
      return 'high';
    case 'medium':
    case 'low':
      return 'suspicious';
    case 'informational':
    case 'none':
      return 'normal';
  }
}

export function computeThreatIntelSummary(
  flows: NetworkFlow[],
  alerts: SecurityAlert[]
): ThreatIntelSummary {
  const threatFlows = flows.filter((f) => f.classification !== 'BENIGN');

  const attackerMap = new Map<
    string,
    { threatFlows: number; categories: Set<AttackCategory>; highestSeverity: SeverityLevel; alertCount: number }
  >();
  for (const f of threatFlows) {
    const sev = deriveFlowSeverity(f.classification);
    const entry = attackerMap.get(f.sourceIp) ?? {
      threatFlows: 0,
      categories: new Set<AttackCategory>(),
      highestSeverity: 'informational',
      alertCount: 0,
    };
    entry.threatFlows += 1;
    entry.categories.add(f.classification);
    if (SEVERITY_RANK[sev] > SEVERITY_RANK[entry.highestSeverity]) {
      entry.highestSeverity = sev;
    }
    attackerMap.set(f.sourceIp, entry);
  }

  for (const a of alerts) {
    if (a.category === 'BENIGN') continue;
    const entry = attackerMap.get(a.sourceIp) ?? {
      threatFlows: 0,
      categories: new Set<AttackCategory>(),
      highestSeverity: a.severity,
      alertCount: 0,
    };
    entry.alertCount += 1;
    entry.categories.add(a.category);
    if (SEVERITY_RANK[a.severity] > SEVERITY_RANK[entry.highestSeverity]) {
      entry.highestSeverity = a.severity;
    }
    attackerMap.set(a.sourceIp, entry);
  }

  const targetMap = new Map<
    string,
    { inboundThreatFlows: number; ports: Set<number>; alertCount: number }
  >();
  for (const f of threatFlows) {
    const entry = targetMap.get(f.destinationIp) ?? {
      inboundThreatFlows: 0,
      ports: new Set<number>(),
      alertCount: 0,
    };
    entry.inboundThreatFlows += 1;
    if (f.destinationPort > 0) entry.ports.add(f.destinationPort);
    targetMap.set(f.destinationIp, entry);
  }
  for (const a of alerts) {
    if (a.category === 'BENIGN') continue;
    const entry = targetMap.get(a.destinationIp) ?? {
      inboundThreatFlows: 0,
      ports: new Set<number>(),
      alertCount: 0,
    };
    entry.alertCount += 1;
    if (a.destinationPort > 0) entry.ports.add(a.destinationPort);
    targetMap.set(a.destinationIp, entry);
  }

  const attackDist = computeAttackDistribution(threatFlows).filter((d) => d.count > 0);
  const activeMitre = MITRE_TECHNIQUES.map((tech) => ({
    techniqueId: tech.techniqueId,
    name: tech.name,
    tactic: tech.tactic,
    alertCount: alerts.filter((a) => a.mitreTechniqueId === tech.techniqueId).length,
  }))
    .filter((m) => m.alertCount > 0)
    .sort((a, b) => b.alertCount - a.alertCount);

  return {
    topAttackingIps: Array.from(attackerMap.entries())
      .map(([ip, v]) => ({
        ip,
        threatFlows: v.threatFlows,
        categories: Array.from(v.categories),
        highestSeverity: v.highestSeverity,
        alertCount: v.alertCount,
      }))
      .sort((a, b) => SEVERITY_RANK[b.highestSeverity] - SEVERITY_RANK[a.highestSeverity] || b.threatFlows - a.threatFlows)
      .slice(0, 6),
    mostTargetedHosts: Array.from(targetMap.entries())
      .map(([ip, v]) => ({
        ip,
        inboundThreatFlows: v.inboundThreatFlows,
        portsTargeted: Array.from(v.ports).sort((a, b) => a - b),
        alertCount: v.alertCount,
      }))
      .sort((a, b) => b.inboundThreatFlows - a.inboundThreatFlows || b.alertCount - a.alertCount)
      .slice(0, 6),
    topAttackCategories: attackDist.sort((a, b) => b.count - a.count),
    activeMitreTechniques: activeMitre,
  };
}

/**
 * Computes interactive topology nodes and communication vectors directly from telemetry flows & alerts.
 * Strictly marks data origin (`isDemo`) and renders disconnected sensors with neutral state.
 */
export function buildTopologySnapshot(
  flows: NetworkFlow[],
  alerts: SecurityAlert[],
  sensors: NetworkSensor[],
  isDemo: boolean
): TopologySnapshot {
  const layoutByIp = new Map(DEMO_TOPOLOGY_NODE_LAYOUT.map((n) => [n.ip, n]));
  const nodeMap = new Map<string, NetworkNode>();

  for (const base of DEMO_TOPOLOGY_NODE_LAYOUT) {
    nodeMap.set(base.ip, {
      id: base.id,
      ip: base.ip,
      hostname: base.hostname,
      deviceType: base.deviceType,
      subnet: base.subnet,
      riskState: sensors.every((s) => s.status === 'disconnected') && base.deviceType === 'gateway' && flows.length === 0
        ? 'disconnected'
        : 'normal',
      x: base.x,
      y: base.y,
      openPorts: [],
      protocols: [],
      trafficBytes: 0,
      flowCount: 0,
      associatedAlertIds: [],
      threatScore: 0,
      lastObservedAt: flows[0]?.timestamp ?? '2026-11-26T00:00:00Z',
      isDemo,
    });
  }

  let dynamicOffset = 0;
  const ensureNode = (ip: string): NetworkNode => {
    const existing = nodeMap.get(ip);
    if (existing) return existing;
    const isPrivate = ip.startsWith('10.') || ip.startsWith('192.168.') || ip.startsWith('172.16.');
    const col = isPrivate ? 700 : 120;
    const row = 90 + ((dynamicOffset * 68) % 320);
    dynamicOffset += 1;
    const created: NetworkNode = {
      id: `node-${ip.replace(/[^a-zA-Z0-9]/g, '-')}`,
      ip,
      hostname: isPrivate ? `Host-${ip.split('.').slice(-2).join('-')}` : `External-${ip}`,
      deviceType: isPrivate ? 'workstation' : 'external',
      subnet: isPrivate ? 'Internal LAN' : 'External / Untrusted',
      riskState: 'normal',
      x: col,
      y: row,
      openPorts: [],
      protocols: [],
      trafficBytes: 0,
      flowCount: 0,
      associatedAlertIds: [],
      threatScore: 0,
      lastObservedAt: new Date().toISOString(),
      isDemo,
    };
    nodeMap.set(ip, created);
    return created;
  };

  const edgeMap = new Map<string, NetworkConnection>();

  for (const flow of flows) {
    const src = ensureNode(flow.sourceIp);
    const dst = ensureNode(flow.destinationIp);
    const flowBytes = flow.bytesSent + flow.bytesReceived;

    src.trafficBytes += flowBytes;
    src.flowCount += 1;
    if (!src.protocols.includes(flow.protocol)) src.protocols.push(flow.protocol);
    if (flow.timestamp > src.lastObservedAt) src.lastObservedAt = flow.timestamp;

    dst.trafficBytes += flowBytes;
    dst.flowCount += 1;
    if (!dst.protocols.includes(flow.protocol)) dst.protocols.push(flow.protocol);
    if (flow.destinationPort > 0 && !dst.openPorts.includes(flow.destinationPort)) {
      dst.openPorts.push(flow.destinationPort);
    }
    if (flow.timestamp > dst.lastObservedAt) dst.lastObservedAt = flow.timestamp;

    const sev = deriveFlowSeverity(flow.classification);
    const flowRisk = riskStateFromSeverity(sev);
    const riskScoreMap: Record<TopologyRiskState, number> = {
      disconnected: 0,
      normal: 8,
      suspicious: 48,
      high: 76,
      critical: 95,
    };

    if (flow.classification !== 'BENIGN') {
      src.threatScore = Math.max(src.threatScore, riskScoreMap[flowRisk]);
      dst.threatScore = Math.max(dst.threatScore, Math.round(riskScoreMap[flowRisk] * 0.72));
      if (riskScoreMap[flowRisk] > riskScoreMap[src.riskState]) {
        src.riskState = flowRisk;
      }
      if (riskScoreMap[flowRisk] > riskScoreMap[dst.riskState]) {
        dst.riskState = flowRisk === 'critical' ? 'high' : flowRisk;
      }
    }

    const edgeKey = `${src.id}__${dst.id}__${flow.protocol}`;
    const existingEdge = edgeMap.get(edgeKey);
    if (!existingEdge) {
      edgeMap.set(edgeKey, {
        id: `edge-${edgeMap.size + 1}`,
        sourceNodeId: src.id,
        targetNodeId: dst.id,
        sourceIp: flow.sourceIp,
        destinationIp: flow.destinationIp,
        protocol: flow.protocol,
        destinationPort: flow.destinationPort,
        bytesTotal: flowBytes,
        packetCount: flow.packetCount,
        flowCount: 1,
        classification: flow.classification,
        riskState: flowRisk,
        lastObservedAt: flow.timestamp,
        isDemo,
      });
    } else {
      existingEdge.bytesTotal += flowBytes;
      existingEdge.packetCount += flow.packetCount;
      existingEdge.flowCount += 1;
      if (flow.timestamp > existingEdge.lastObservedAt) existingEdge.lastObservedAt = flow.timestamp;
      if (flow.classification !== 'BENIGN' && riskScoreMap[flowRisk] >= riskScoreMap[existingEdge.riskState]) {
        existingEdge.classification = flow.classification;
        existingEdge.riskState = flowRisk;
      }
    }
  }

  for (const alert of alerts) {
    const src = nodeMap.get(alert.sourceIp);
    const dst = nodeMap.get(alert.destinationIp);
    const alertRisk = riskStateFromSeverity(alert.severity);
    const riskOrder: Record<TopologyRiskState, number> = {
      disconnected: 0,
      normal: 1,
      suspicious: 2,
      high: 3,
      critical: 4,
    };
    if (src) {
      if (!src.associatedAlertIds.includes(alert.id)) src.associatedAlertIds.push(alert.id);
      if (riskOrder[alertRisk] > riskOrder[src.riskState]) src.riskState = alertRisk;
    }
    if (dst) {
      if (!dst.associatedAlertIds.includes(alert.id)) dst.associatedAlertIds.push(alert.id);
      if (riskOrder[alertRisk] > riskOrder[dst.riskState]) dst.riskState = alertRisk;
    }
  }

  // Keep layout nodes ordered first, filter out completely unused nodes only if not part of known infrastructure
  const nodes = Array.from(nodeMap.values()).filter(
    (n) => layoutByIp.has(n.ip) || n.flowCount > 0 || n.associatedAlertIds.length > 0
  );
  for (const n of nodes) {
    n.openPorts.sort((a, b) => a - b);
  }

  return {
    nodes,
    connections: Array.from(edgeMap.values()),
    isDemo,
  };
}

export function searchGlobalWorkspace(params: {
  query: string;
  alerts: SecurityAlert[];
  incidents: SecurityIncident[];
  sensors: NetworkSensor[];
  flows: NetworkFlow[];
}): GlobalSearchResult[] {
  const q = params.query.trim().toLowerCase();
  if (!q) return [];

  const results: GlobalSearchResult[] = [];

  for (const item of NAV_ITEMS) {
    if (item.label.toLowerCase().includes(q) || item.section.toLowerCase().includes(q)) {
      results.push({
        id: `page-${item.id}`,
        kind: 'page',
        title: item.label,
        subtitle: `Navigate to ${item.section}`,
        targetPage: item.id,
      });
    }
  }

  for (const alert of params.alerts) {
    if (
      alert.title.toLowerCase().includes(q) ||
      alert.sourceIp.toLowerCase().includes(q) ||
      alert.destinationIp.toLowerCase().includes(q) ||
      alert.category.toLowerCase().includes(q) ||
      alert.id.toLowerCase().includes(q)
    ) {
      results.push({
        id: `alt-${alert.id}`,
        kind: 'alert',
        title: alert.title,
        subtitle: `${alert.severity.toUpperCase()} · ${alert.sourceIp} → ${alert.destinationIp}:${alert.destinationPort}`,
        targetPage: 'security-alerts',
        queryHint: alert.sourceIp,
      });
    }
  }

  for (const inc of params.incidents) {
    if (inc.title.toLowerCase().includes(q) || inc.description.toLowerCase().includes(q) || inc.id.toLowerCase().includes(q)) {
      results.push({
        id: `inc-${inc.id}`,
        kind: 'incident',
        title: inc.title,
        subtitle: `Incident · ${inc.status.toUpperCase()} · ${inc.severity.toUpperCase()}`,
        targetPage: 'incident-management',
      });
    }
  }

  for (const sensor of params.sensors) {
    if (
      sensor.name.toLowerCase().includes(q) ||
      sensor.location.toLowerCase().includes(q) ||
      sensor.interfaceName.toLowerCase().includes(q)
    ) {
      results.push({
        id: `sen-${sensor.id}`,
        kind: 'sensor',
        title: sensor.name,
        subtitle: `${sensor.interfaceName} · ${sensor.location} · ${sensor.status}`,
        targetPage: 'sensor-management',
      });
    }
  }

  for (const tech of MITRE_TECHNIQUES) {
    if (
      tech.techniqueId.toLowerCase().includes(q) ||
      tech.name.toLowerCase().includes(q) ||
      tech.tactic.toLowerCase().includes(q)
    ) {
      results.push({
        id: `mitre-${tech.techniqueId}`,
        kind: 'mitre',
        title: `${tech.techniqueId} · ${tech.name}`,
        subtitle: `MITRE Tactic: ${tech.tactic}`,
        targetPage: 'mitre-attack',
      });
    }
  }

  for (const flow of params.flows.slice(0, 60)) {
    if (
      flow.sourceIp.toLowerCase().includes(q) ||
      flow.destinationIp.toLowerCase().includes(q) ||
      flow.classification.toLowerCase().includes(q)
    ) {
      results.push({
        id: `flow-${flow.id}`,
        kind: 'flow',
        title: `${flow.sourceIp} → ${flow.destinationIp}:${flow.destinationPort}`,
        subtitle: `${flow.protocol} · ${flow.classification} · ${flow.packetCount} pkts`,
        targetPage: 'threat-detection',
      });
    }
  }

  return results.slice(0, 12);
}

export function computeKpiTrendPercent(values: number[]): number | null {
  if (values.length < 4) return null;
  const mid = Math.floor(values.length / 2);
  const prev = values.slice(0, mid).reduce((a, b) => a + b, 0);
  const curr = values.slice(mid).reduce((a, b) => a + b, 0);
  if (prev === 0) return curr > 0 ? 100 : 0;
  return Math.round(((curr - prev) / prev) * 1000) / 10;
}

export function getMitreTechniquesForCategory(category: AttackCategory): MitreTechnique[] {
  return MITRE_TECHNIQUES.filter((tech) => tech.categories.includes(category));
}

export function formatBytesCompact(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes >= 1_000_000_000) return `${(bytes / 1_000_000_000).toFixed(2)} GB`;
  if (bytes >= 1_000_000) return `${(bytes / 1_000_000).toFixed(2)} MB`;
  if (bytes >= 1_000) return `${(bytes / 1_000).toFixed(1)} KB`;
  return `${bytes} B`;
}

/**
 * Neutralizes spreadsheet formula injection (=, +, -, @, tab, CR) before quoting CSV cells.
 */
export function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const formulaSafe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  const escaped = formulaSafe.replace(/"/g, '""');
  return `"${escaped}"`;
}

export function alertsToCsv(alerts: SecurityAlert[]): string {
  const headers = [
    'ID',
    'Title',
    'Category',
    'Severity',
    'Status',
    'Source IP',
    'Destination IP',
    'Destination Port',
    'Protocol',
    'Sensor ID',
    'Detection Method',
    'MITRE Technique',
    'Data Origin',
    'Created At',
  ];
  const rows = alerts.map((a) =>
    [
      a.id,
      a.title,
      a.category,
      a.severity,
      a.status,
      a.sourceIp,
      a.destinationIp,
      a.destinationPort,
      a.protocol,
      a.sensorId,
      a.detectionMethod ?? '',
      a.mitreTechniqueId ?? '',
      a.isDemo ? 'DEMO DATA' : 'LIVE TELEMETRY',
      a.createdAt,
    ]
      .map(escapeCsvCell)
      .join(',')
  );
  return [headers.map(escapeCsvCell).join(','), ...rows].join('\n');
}

export function buildIncidentMarkdownReport(
  incident: SecurityIncident,
  linkedAlerts: SecurityAlert[]
): string {
  const dataLabel = incident.isDemo ? 'DEMO DATA (Simulated Telemetry for Evaluation)' : 'LIVE TELEMETRY';
  const lines = [
    `# SentinelAI Incident Report: ${incident.title}`,
    '',
    `- **Incident ID:** ${incident.id}`,
    `- **Data Origin:** ${dataLabel}`,
    `- **Severity:** ${incident.severity.toUpperCase()}`,
    `- **Status:** ${incident.status}`,
    `- **Assignee:** ${incident.assigneeUid || 'Unassigned'}`,
    `- **Created:** ${incident.createdAt}`,
    `- **Updated:** ${incident.updatedAt}`,
    `- **MITRE ATT&CK Techniques:** ${incident.mitreTechniques.length > 0 ? incident.mitreTechniques.join(', ') : 'None mapped'}`,
    '',
    '## Incident Summary',
    incident.description,
    '',
  ];

  if (incident.resolutionSummary) {
    lines.push('## Resolution Summary', incident.resolutionSummary, '');
  }

  if (incident.aiSummary) {
    lines.push('## AI Analyst Notes', incident.aiSummary, '');
  }

  if (incident.notes && incident.notes.length > 0) {
    lines.push('## Analyst Investigation Notes');
    for (const note of incident.notes) {
      lines.push(`- [${note.createdAt}] **${note.author}**: ${note.text}`);
    }
    lines.push('');
  }

  lines.push('## Linked Alert Evidence');
  if (linkedAlerts.length === 0) {
    lines.push('No linked alerts attached to this incident.');
  } else {
    for (const alert of linkedAlerts) {
      lines.push(
        `- **${alert.id}** | ${alert.severity.toUpperCase()} | ${alert.category} | ${alert.sourceIp} -> ${alert.destinationIp}:${alert.destinationPort} (${alert.protocol}) — ${alert.evidenceSummary}`
      );
    }
  }

  return lines.join('\n');
}

export function isValidFirestoreId(id: string): boolean {
  return typeof id === 'string' && id.length >= 1 && id.length <= 128 && /^[a-zA-Z0-9_\-]+$/.test(id);
}
