import type {
  AttackCategory,
  MlModelInfo,
  NetworkFlow,
  NetworkNode,
  NetworkSensor,
  SecurityAlert,
  SecurityIncident,
} from '../types/sentinel.ts';

/**
 * Explicitly labeled DEMO DATA used strictly when 0 real sensors are connected.
 * Every Overview KPI, chart, topology node, and table reconciles directly from
 * DEMO_FLOWS, DEMO_ALERTS, DEMO_INCIDENTS, and DEMO_SENSORS.
 */

interface FlowSeedSpec {
  hour: string;
  sourceIp: string;
  sourcePort: number;
  destinationIp: string;
  destinationPort: number;
  protocol: NetworkFlow['protocol'];
  bytesSent: number;
  bytesReceived: number;
  packetCount: number;
  durationMs: number;
  classification: AttackCategory;
  sensorId: string;
}

const FLOW_SEEDS: FlowSeedSpec[] = [
  // 00:00 UTC
  { hour: '00:00', sourceIp: '10.20.5.101', sourcePort: 52104, destinationIp: '10.20.1.5', destinationPort: 443, protocol: 'TLS', bytesSent: 3400, bytesReceived: 18200, packetCount: 24, durationMs: 85, classification: 'BENIGN', sensorId: 'demo-internal-core-04' },
  { hour: '00:00', sourceIp: '10.20.6.14', sourcePort: 48210, destinationIp: '10.20.2.9', destinationPort: 5432, protocol: 'TCP', bytesSent: 5200, bytesReceived: 21400, packetCount: 38, durationMs: 110, classification: 'BENIGN', sensorId: 'demo-internal-core-04' },
  { hour: '00:00', sourceIp: '192.0.2.155', sourcePort: 59120, destinationIp: '10.20.0.10', destinationPort: 23, protocol: 'TCP', bytesSent: 1800, bytesReceived: 120, packetCount: 30, durationMs: 140, classification: 'PortScan', sensorId: 'demo-edge-gw-01' },
  { hour: '00:00', sourceIp: '10.20.5.101', sourcePort: 53002, destinationIp: '10.20.4.80', destinationPort: 443, protocol: 'HTTP', bytesSent: 2100, bytesReceived: 8400, packetCount: 18, durationMs: 60, classification: 'BENIGN', sensorId: 'demo-internal-core-04' },
  // 02:00 UTC
  { hour: '02:00', sourceIp: '10.20.11.42', sourcePort: 51100, destinationIp: '10.20.1.5', destinationPort: 443, protocol: 'TLS', bytesSent: 4200, bytesReceived: 15800, packetCount: 28, durationMs: 92, classification: 'BENIGN', sensorId: 'demo-internal-core-04' },
  { hour: '02:00', sourceIp: '10.20.6.14', sourcePort: 41200, destinationIp: '10.20.0.10', destinationPort: 161, protocol: 'UDP', bytesSent: 1400, bytesReceived: 3200, packetCount: 16, durationMs: 45, classification: 'BENIGN', sensorId: 'demo-internal-core-04' },
  { hour: '02:00', sourceIp: '203.0.113.88', sourcePort: 41920, destinationIp: '10.20.8.22', destinationPort: 22, protocol: 'TCP', bytesSent: 9400, bytesReceived: 4800, packetCount: 84, durationMs: 1120, classification: 'Brute Force', sensorId: 'demo-dmz-probe-02' },
  { hour: '02:00', sourceIp: '10.20.5.101', sourcePort: 55110, destinationIp: '10.20.4.15', destinationPort: 443, protocol: 'TLS', bytesSent: 2600, bytesReceived: 12100, packetCount: 20, durationMs: 74, classification: 'BENIGN', sensorId: 'demo-internal-core-04' },
  // 04:00 UTC
  { hour: '04:00', sourceIp: '198.51.100.44', sourcePort: 54822, destinationIp: '10.20.4.15', destinationPort: 443, protocol: 'TCP', bytesSent: 184200, bytesReceived: 1200, packetCount: 3120, durationMs: 420, classification: 'DDoS', sensorId: 'demo-edge-gw-01' },
  { hour: '04:00', sourceIp: '192.0.2.155', sourcePort: 60114, destinationIp: '10.20.0.10', destinationPort: 8080, protocol: 'TCP', bytesSent: 2400, bytesReceived: 180, packetCount: 40, durationMs: 190, classification: 'PortScan', sensorId: 'demo-edge-gw-01' },
  { hour: '04:00', sourceIp: '10.20.5.101', sourcePort: 54211, destinationIp: '10.20.2.9', destinationPort: 5432, protocol: 'TCP', bytesSent: 4100, bytesReceived: 19200, packetCount: 32, durationMs: 98, classification: 'BENIGN', sensorId: 'demo-internal-core-04' },
  { hour: '04:00', sourceIp: '10.20.6.14', sourcePort: 33400, destinationIp: '10.20.0.1', destinationPort: 53, protocol: 'UDP', bytesSent: 820, bytesReceived: 1400, packetCount: 10, durationMs: 30, classification: 'BENIGN', sensorId: 'demo-internal-core-04' },
  // 06:00 UTC
  { hour: '06:00', sourceIp: '203.0.113.12', sourcePort: 38102, destinationIp: '10.20.4.15', destinationPort: 80, protocol: 'TCP', bytesSent: 96400, bytesReceived: 512, packetCount: 1640, durationMs: 880, classification: 'DoS', sensorId: 'demo-edge-gw-01' },
  { hour: '06:00', sourceIp: '10.20.5.101', sourcePort: 51890, destinationIp: '10.20.1.5', destinationPort: 443, protocol: 'TLS', bytesSent: 3100, bytesReceived: 16500, packetCount: 22, durationMs: 80, classification: 'BENIGN', sensorId: 'demo-internal-core-04' },
  { hour: '06:00', sourceIp: '10.20.11.42', sourcePort: 49210, destinationIp: '10.20.4.80', destinationPort: 443, protocol: 'HTTP', bytesSent: 5400, bytesReceived: 22800, packetCount: 36, durationMs: 130, classification: 'BENIGN', sensorId: 'demo-internal-core-04' },
  { hour: '06:00', sourceIp: '10.20.14.66', sourcePort: 51004, destinationIp: '10.20.1.5', destinationPort: 389, protocol: 'TCP', bytesSent: 2400, bytesReceived: 6200, packetCount: 19, durationMs: 65, classification: 'BENIGN', sensorId: 'demo-internal-core-04' },
  // 08:00 UTC
  { hour: '08:00', sourceIp: '198.51.100.19', sourcePort: 51204, destinationIp: '10.20.4.80', destinationPort: 443, protocol: 'HTTP', bytesSent: 14800, bytesReceived: 6200, packetCount: 38, durationMs: 650, classification: 'Web Attacks', sensorId: 'demo-dmz-probe-02' },
  { hour: '08:00', sourceIp: '203.0.113.88', sourcePort: 42801, destinationIp: '10.20.8.22', destinationPort: 22, protocol: 'TCP', bytesSent: 11200, bytesReceived: 5100, packetCount: 96, durationMs: 1240, classification: 'Brute Force', sensorId: 'demo-dmz-probe-02' },
  { hour: '08:00', sourceIp: '10.20.5.101', sourcePort: 59442, destinationIp: '10.20.1.5', destinationPort: 443, protocol: 'TLS', bytesSent: 3200, bytesReceived: 18400, packetCount: 24, durationMs: 95, classification: 'BENIGN', sensorId: 'demo-internal-core-04' },
  { hour: '08:00', sourceIp: '10.20.6.14', sourcePort: 44812, destinationIp: '10.20.2.9', destinationPort: 5432, protocol: 'TCP', bytesSent: 6400, bytesReceived: 24100, packetCount: 42, durationMs: 112, classification: 'BENIGN', sensorId: 'demo-internal-core-04' },
  { hour: '08:00', sourceIp: '10.20.11.42', sourcePort: 50120, destinationIp: '10.20.0.10', destinationPort: 123, protocol: 'UDP', bytesSent: 480, bytesReceived: 480, packetCount: 8, durationMs: 24, classification: 'BENIGN', sensorId: 'demo-internal-core-04' },
  // 10:00 UTC
  { hour: '10:00', sourceIp: '10.20.14.66', sourcePort: 49912, destinationIp: '192.0.2.210', destinationPort: 8443, protocol: 'TLS', bytesSent: 4120, bytesReceived: 2150, packetCount: 28, durationMs: 310, classification: 'Botnet', sensorId: 'demo-internal-core-04' },
  { hour: '10:00', sourceIp: '198.51.100.44', sourcePort: 55901, destinationIp: '10.20.4.15', destinationPort: 443, protocol: 'TCP', bytesSent: 215000, bytesReceived: 1400, packetCount: 3580, durationMs: 490, classification: 'DDoS', sensorId: 'demo-edge-gw-01' },
  { hour: '10:00', sourceIp: '192.0.2.155', sourcePort: 60442, destinationIp: '10.20.8.22', destinationPort: 3389, protocol: 'TCP', bytesSent: 1900, bytesReceived: 160, packetCount: 34, durationMs: 160, classification: 'PortScan', sensorId: 'demo-edge-gw-01' },
  { hour: '10:00', sourceIp: '10.20.5.101', sourcePort: 61200, destinationIp: '10.20.4.80', destinationPort: 443, protocol: 'TLS', bytesSent: 2100, bytesReceived: 9800, packetCount: 18, durationMs: 64, classification: 'BENIGN', sensorId: 'demo-internal-core-04' },
  { hour: '10:00', sourceIp: '10.20.4.15', sourcePort: 39100, destinationIp: '10.20.2.9', destinationPort: 5432, protocol: 'TCP', bytesSent: 9200, bytesReceived: 44200, packetCount: 62, durationMs: 148, classification: 'BENIGN', sensorId: 'demo-internal-core-04' },
  // 12:00 UTC
  { hour: '12:00', sourceIp: '198.51.100.19', sourcePort: 52304, destinationIp: '10.20.4.80', destinationPort: 443, protocol: 'HTTP', bytesSent: 18200, bytesReceived: 4900, packetCount: 44, durationMs: 710, classification: 'Web Attacks', sensorId: 'demo-dmz-probe-02' },
  { hour: '12:00', sourceIp: '10.20.11.42', sourcePort: 53011, destinationIp: '198.51.100.77', destinationPort: 53, protocol: 'UDP', bytesSent: 18400, bytesReceived: 2400, packetCount: 64, durationMs: 540, classification: 'Anomaly', sensorId: 'demo-internal-core-04' },
  { hour: '12:00', sourceIp: '10.20.5.101', sourcePort: 58312, destinationIp: '10.20.0.10', destinationPort: 443, protocol: 'TLS', bytesSent: 3900, bytesReceived: 14100, packetCount: 25, durationMs: 88, classification: 'BENIGN', sensorId: 'demo-internal-core-04' },
  { hour: '12:00', sourceIp: '10.20.4.80', sourcePort: 40112, destinationIp: '10.20.2.9', destinationPort: 5432, protocol: 'TCP', bytesSent: 11200, bytesReceived: 51400, packetCount: 74, durationMs: 175, classification: 'BENIGN', sensorId: 'demo-internal-core-04' },
  { hour: '12:00', sourceIp: '10.20.0.1', sourcePort: 0, destinationIp: '10.20.0.10', destinationPort: 0, protocol: 'ICMP', bytesSent: 640, bytesReceived: 640, packetCount: 10, durationMs: 18, classification: 'BENIGN', sensorId: 'demo-edge-gw-01' },
  // 14:00 UTC
  { hour: '14:00', sourceIp: '198.51.100.44', sourcePort: 56110, destinationIp: '10.20.4.15', destinationPort: 443, protocol: 'TCP', bytesSent: 248000, bytesReceived: 1100, packetCount: 4120, durationMs: 540, classification: 'DDoS', sensorId: 'demo-edge-gw-01' },
  { hour: '14:00', sourceIp: '203.0.113.12', sourcePort: 39118, destinationIp: '10.20.4.15', destinationPort: 80, protocol: 'HTTP', bytesSent: 112000, bytesReceived: 680, packetCount: 1890, durationMs: 920, classification: 'DoS', sensorId: 'demo-edge-gw-01' },
  { hour: '14:00', sourceIp: '10.20.14.66', sourcePort: 50122, destinationIp: '192.0.2.210', destinationPort: 8443, protocol: 'TLS', bytesSent: 4320, bytesReceived: 2210, packetCount: 30, durationMs: 325, classification: 'Botnet', sensorId: 'demo-internal-core-04' },
  { hour: '14:00', sourceIp: '203.0.113.88', sourcePort: 43900, destinationIp: '10.20.8.22', destinationPort: 22, protocol: 'TCP', bytesSent: 12900, bytesReceived: 5800, packetCount: 110, durationMs: 1380, classification: 'Brute Force', sensorId: 'demo-dmz-probe-02' },
  { hour: '14:00', sourceIp: '10.20.5.101', sourcePort: 60120, destinationIp: '10.20.1.5', destinationPort: 443, protocol: 'TLS', bytesSent: 4100, bytesReceived: 17900, packetCount: 28, durationMs: 90, classification: 'BENIGN', sensorId: 'demo-internal-core-04' },
  { hour: '14:00', sourceIp: '10.20.6.14', sourcePort: 41880, destinationIp: '10.20.0.10', destinationPort: 53, protocol: 'UDP', bytesSent: 960, bytesReceived: 1840, packetCount: 12, durationMs: 32, classification: 'BENIGN', sensorId: 'demo-internal-core-04' },
  // 16:00 UTC
  { hour: '16:00', sourceIp: '198.51.100.19', sourcePort: 53900, destinationIp: '10.20.4.80', destinationPort: 443, protocol: 'HTTP', bytesSent: 16400, bytesReceived: 5200, packetCount: 41, durationMs: 680, classification: 'Web Attacks', sensorId: 'demo-dmz-probe-02' },
  { hour: '16:00', sourceIp: '192.0.2.155', sourcePort: 61802, destinationIp: '10.20.4.80', destinationPort: 8443, protocol: 'TCP', bytesSent: 2100, bytesReceived: 140, packetCount: 36, durationMs: 175, classification: 'PortScan', sensorId: 'demo-edge-gw-01' },
  { hour: '16:00', sourceIp: '10.20.11.42', sourcePort: 54119, destinationIp: '198.51.100.77', destinationPort: 53, protocol: 'UDP', bytesSent: 21200, bytesReceived: 2800, packetCount: 72, durationMs: 590, classification: 'Anomaly', sensorId: 'demo-internal-core-04' },
  { hour: '16:00', sourceIp: '10.20.4.15', sourcePort: 38210, destinationIp: '10.20.2.9', destinationPort: 5432, protocol: 'TCP', bytesSent: 8400, bytesReceived: 38900, packetCount: 54, durationMs: 140, classification: 'BENIGN', sensorId: 'demo-internal-core-04' },
  { hour: '16:00', sourceIp: '10.20.5.101', sourcePort: 61900, destinationIp: '10.20.4.15', destinationPort: 443, protocol: 'TLS', bytesSent: 2900, bytesReceived: 15200, packetCount: 22, durationMs: 78, classification: 'BENIGN', sensorId: 'demo-internal-core-04' },
  // 18:00 UTC
  { hour: '18:00', sourceIp: '10.20.14.66', sourcePort: 51330, destinationIp: '192.0.2.210', destinationPort: 8443, protocol: 'TLS', bytesSent: 4180, bytesReceived: 2100, packetCount: 29, durationMs: 315, classification: 'Botnet', sensorId: 'demo-internal-core-04' },
  { hour: '18:00', sourceIp: '203.0.113.88', sourcePort: 44120, destinationIp: '10.20.8.22', destinationPort: 22, protocol: 'TCP', bytesSent: 8800, bytesReceived: 4100, packetCount: 78, durationMs: 990, classification: 'Brute Force', sensorId: 'demo-dmz-probe-02' },
  { hour: '18:00', sourceIp: '10.20.5.101', sourcePort: 57100, destinationIp: '10.20.1.5', destinationPort: 443, protocol: 'TLS', bytesSent: 3300, bytesReceived: 16200, packetCount: 24, durationMs: 82, classification: 'BENIGN', sensorId: 'demo-internal-core-04' },
  { hour: '18:00', sourceIp: '10.20.6.14', sourcePort: 46100, destinationIp: '10.20.0.10', destinationPort: 161, protocol: 'UDP', bytesSent: 1550, bytesReceived: 3800, packetCount: 18, durationMs: 49, classification: 'BENIGN', sensorId: 'demo-internal-core-04' },
  // 20:00 UTC
  { hour: '20:00', sourceIp: '203.0.113.12', sourcePort: 39812, destinationIp: '10.20.4.15', destinationPort: 80, protocol: 'TCP', bytesSent: 82100, bytesReceived: 490, packetCount: 1410, durationMs: 790, classification: 'DoS', sensorId: 'demo-edge-gw-01' },
  { hour: '20:00', sourceIp: '10.20.4.80', sourcePort: 41990, destinationIp: '10.20.2.9', destinationPort: 5432, protocol: 'TCP', bytesSent: 7900, bytesReceived: 32400, packetCount: 48, durationMs: 122, classification: 'BENIGN', sensorId: 'demo-internal-core-04' },
  { hour: '20:00', sourceIp: '10.20.0.10', sourcePort: 0, destinationIp: '10.20.1.5', destinationPort: 0, protocol: 'ICMP', bytesSent: 512, bytesReceived: 512, packetCount: 8, durationMs: 14, classification: 'BENIGN', sensorId: 'demo-internal-core-04' },
  { hour: '20:00', sourceIp: '10.20.5.101', sourcePort: 56100, destinationIp: '10.20.4.80', destinationPort: 443, protocol: 'HTTP', bytesSent: 2400, bytesReceived: 11200, packetCount: 20, durationMs: 70, classification: 'BENIGN', sensorId: 'demo-internal-core-04' },
  // 22:00 UTC
  { hour: '22:00', sourceIp: '10.20.14.66', sourcePort: 51908, destinationIp: '192.0.2.210', destinationPort: 8443, protocol: 'TLS', bytesSent: 4090, bytesReceived: 2080, packetCount: 27, durationMs: 305, classification: 'Botnet', sensorId: 'demo-internal-core-04' },
  { hour: '22:00', sourceIp: '10.20.5.101', sourcePort: 58901, destinationIp: '10.20.1.5', destinationPort: 443, protocol: 'TLS', bytesSent: 3100, bytesReceived: 15800, packetCount: 22, durationMs: 76, classification: 'BENIGN', sensorId: 'demo-internal-core-04' },
  { hour: '22:00', sourceIp: '10.20.6.14', sourcePort: 44902, destinationIp: '10.20.2.9', destinationPort: 5432, protocol: 'TCP', bytesSent: 5600, bytesReceived: 22400, packetCount: 40, durationMs: 115, classification: 'BENIGN', sensorId: 'demo-internal-core-04' },
  { hour: '22:00', sourceIp: '10.20.0.1', sourcePort: 0, destinationIp: '10.20.8.22', destinationPort: 0, protocol: 'ICMP', bytesSent: 384, bytesReceived: 384, packetCount: 6, durationMs: 12, classification: 'BENIGN', sensorId: 'demo-dmz-probe-02' },
];

export const DEMO_FLOWS: NetworkFlow[] = FLOW_SEEDS.map((seed, index) => {
  const num = String(index + 1).padStart(3, '0');
  const minute = String((index * 7) % 58).padStart(2, '0');
  const second = String((index * 13) % 59).padStart(2, '0');
  return {
    id: `demo-flow-${num}`,
    timestamp: `2026-11-26T${seed.hour.slice(0, 2)}:${minute}:${second}Z`,
    sourceIp: seed.sourceIp,
    sourcePort: seed.sourcePort,
    destinationIp: seed.destinationIp,
    destinationPort: seed.destinationPort,
    protocol: seed.protocol,
    bytesSent: seed.bytesSent,
    bytesReceived: seed.bytesReceived,
    packetCount: seed.packetCount,
    durationMs: seed.durationMs,
    classification: seed.classification,
    confidence: null,
    anomalyScore: null,
    detectionMethod: 'DEMO Baseline Signature',
    sensorId: seed.sensorId,
    isDemo: true,
  };
});

export const DEMO_ALERTS: SecurityAlert[] = [
  {
    id: 'demo-alt-101',
    orgId: 'org-demo-default',
    orgOwnerUid: 'demo-owner',
    createdByUid: 'demo-owner',
    title: 'High-Rate TCP SYN Burst Targeting Edge HTTPS VIP',
    category: 'DDoS',
    severity: 'critical',
    status: 'open',
    sourceIp: '198.51.100.44',
    destinationIp: '10.20.4.15',
    destinationPort: 443,
    protocol: 'TCP',
    sensorId: 'demo-edge-gw-01',
    mitreTechniqueId: 'T1498',
    confidence: null,
    detectionMethod: 'DEMO Baseline Signature',
    evidenceSummary:
      'DEMO DATA: 4,120+ packet SYN burst observed targeting 10.20.4.15:443 with minimal ACK response ratio.',
    isDemo: true,
    createdAt: '2026-11-26T14:15:15Z',
    updatedAt: '2026-11-26T14:15:15Z',
  },
  {
    id: 'demo-alt-102',
    orgId: 'org-demo-default',
    orgOwnerUid: 'demo-owner',
    createdByUid: 'demo-owner',
    title: 'Periodic Outbound TLS Beaconing Pattern Detected',
    category: 'Botnet',
    severity: 'critical',
    status: 'investigating',
    sourceIp: '10.20.14.66',
    destinationIp: '192.0.2.210',
    destinationPort: 8443,
    protocol: 'TLS',
    sensorId: 'demo-internal-core-04',
    mitreTechniqueId: 'T1071',
    confidence: null,
    detectionMethod: 'DEMO Behavioral Heuristic',
    evidenceSummary:
      'DEMO DATA: Internal host 10.20.14.66 initiated uniform ~4.1KB outbound sessions to external endpoint 192.0.2.210:8443.',
    isDemo: true,
    createdAt: '2026-11-26T10:25:04Z',
    updatedAt: '2026-11-26T10:25:30Z',
  },
  {
    id: 'demo-alt-103',
    orgId: 'org-demo-default',
    orgOwnerUid: 'demo-owner',
    createdByUid: 'demo-owner',
    title: 'Repeated Short SSH Sessions on Bastion Interface',
    category: 'Brute Force',
    severity: 'high',
    status: 'open',
    sourceIp: '203.0.113.88',
    destinationIp: '10.20.8.22',
    destinationPort: 22,
    protocol: 'TCP',
    sensorId: 'demo-dmz-probe-02',
    mitreTechniqueId: 'T1110',
    confidence: null,
    detectionMethod: 'DEMO Baseline Signature',
    evidenceSummary:
      'DEMO DATA: Repeated short-lived SSH handshake bursts against port 22 from external IP 203.0.113.88.',
    isDemo: true,
    createdAt: '2026-11-26T08:12:08Z',
    updatedAt: '2026-11-26T08:12:08Z',
  },
  {
    id: 'demo-alt-104',
    orgId: 'org-demo-default',
    orgOwnerUid: 'demo-owner',
    createdByUid: 'demo-owner',
    title: 'Malicious HTTP Payload Length & URI Anomaly',
    category: 'Web Attacks',
    severity: 'high',
    status: 'acknowledged',
    sourceIp: '198.51.100.19',
    destinationIp: '10.20.4.80',
    destinationPort: 443,
    protocol: 'HTTP',
    sensorId: 'demo-dmz-probe-02',
    mitreTechniqueId: 'T1190',
    confidence: null,
    detectionMethod: 'DEMO WAF Signature',
    evidenceSummary:
      'DEMO DATA: Elevated HTTP request entropy and payload variance observed on API gateway 10.20.4.80.',
    isDemo: true,
    createdAt: '2026-11-26T12:18:20Z',
    updatedAt: '2026-11-26T12:19:50Z',
  },
  {
    id: 'demo-alt-105',
    orgId: 'org-demo-default',
    orgOwnerUid: 'demo-owner',
    createdByUid: 'demo-owner',
    title: 'Sustained HTTP Flood Surge Against Web Tier',
    category: 'DoS',
    severity: 'high',
    status: 'open',
    sourceIp: '203.0.113.12',
    destinationIp: '10.20.4.15',
    destinationPort: 80,
    protocol: 'TCP',
    sensorId: 'demo-edge-gw-01',
    mitreTechniqueId: 'T1499',
    confidence: null,
    detectionMethod: 'DEMO Rate Threshold',
    evidenceSummary:
      'DEMO DATA: Single-source asymmetric traffic spike from 203.0.113.12 exhausting port 80 connections on 10.20.4.15.',
    isDemo: true,
    createdAt: '2026-11-26T06:40:12Z',
    updatedAt: '2026-11-26T06:40:12Z',
  },
  {
    id: 'demo-alt-106',
    orgId: 'org-demo-default',
    orgOwnerUid: 'demo-owner',
    createdByUid: 'demo-owner',
    title: 'Sequential TCP Port Enumeration Across DMZ Subnet',
    category: 'PortScan',
    severity: 'medium',
    status: 'open',
    sourceIp: '192.0.2.155',
    destinationIp: '10.20.0.10',
    destinationPort: 8080,
    protocol: 'TCP',
    sensorId: 'demo-edge-gw-01',
    mitreTechniqueId: 'T1046',
    confidence: null,
    detectionMethod: 'DEMO Scan Detector',
    evidenceSummary:
      'DEMO DATA: Rapid low-byte SYN probes across ports 23, 3389, 8080, and 8443 from 192.0.2.155.',
    isDemo: true,
    createdAt: '2026-11-26T04:19:42Z',
    updatedAt: '2026-11-26T04:19:42Z',
  },
  {
    id: 'demo-alt-107',
    orgId: 'org-demo-default',
    orgOwnerUid: 'demo-owner',
    createdByUid: 'demo-owner',
    title: 'Asymmetric DNS TXT Query Volume Spike',
    category: 'Anomaly',
    severity: 'low',
    status: 'resolved',
    sourceIp: '10.20.11.42',
    destinationIp: '198.51.100.77',
    destinationPort: 53,
    protocol: 'UDP',
    sensorId: 'demo-internal-core-04',
    mitreTechniqueId: 'T1071',
    confidence: null,
    detectionMethod: 'DEMO Statistical Baseline',
    evidenceSummary:
      'DEMO DATA: Elevated outbound UDP/53 byte ratio from host 10.20.11.42 compared to 7-day baseline.',
    isDemo: true,
    createdAt: '2026-11-26T16:33:50Z',
    updatedAt: '2026-11-26T16:45:30Z',
  },
  {
    id: 'demo-alt-108',
    orgId: 'org-demo-default',
    orgOwnerUid: 'demo-owner',
    createdByUid: 'demo-owner',
    title: 'ICMP Telemetry Heartbeat Probe Observed Across Core VLAN',
    category: 'BENIGN',
    severity: 'informational',
    status: 'resolved',
    sourceIp: '10.20.0.1',
    destinationIp: '10.20.0.10',
    destinationPort: 0,
    protocol: 'ICMP',
    sensorId: 'demo-edge-gw-01',
    mitreTechniqueId: undefined,
    confidence: null,
    detectionMethod: 'DEMO Baseline Audit',
    evidenceSummary:
      'DEMO DATA: Routine health echo between Edge-GW-01 and Core-RTR-01 logged for audit completeness.',
    isDemo: true,
    createdAt: '2026-11-26T20:05:10Z',
    updatedAt: '2026-11-26T20:05:10Z',
  },
];

export const DEMO_INCIDENTS: SecurityIncident[] = [
  {
    id: 'demo-inc-201',
    orgId: 'org-demo-default',
    orgOwnerUid: 'demo-owner',
    createdByUid: 'demo-owner',
    title: 'Potential C2 Beaconing & Perimeter SYN Flood Correlation',
    description:
      'DEMO DATA: Tracking internal workstation 10.20.14.66 periodic outbound TLS pattern alongside concurrent edge SYN surge targeting 10.20.4.15.',
    severity: 'critical',
    status: 'triage',
    assigneeUid: 'SOC Tier-2 Lead',
    linkedAlertIds: ['demo-alt-101', 'demo-alt-102'],
    mitreTechniques: ['T1498', 'T1071'],
    notes: [
      {
        id: 'note-1',
        author: 'Tier-2 Analyst',
        text: 'Confirmed 4 uniform 4KB outbound sessions to 192.0.2.210:8443 in demo capture.',
        createdAt: '2026-11-26T14:20:00Z',
      },
    ],
    timeline: [
      {
        id: 'tl-1',
        timestamp: '2026-11-26T10:25:04Z',
        actor: 'SentinelAI Rule Engine',
        action: 'Detected outbound TLS beaconing from 10.20.14.66',
      },
      {
        id: 'tl-2',
        timestamp: '2026-11-26T14:15:15Z',
        actor: 'SentinelAI Rule Engine',
        action: 'Correlated edge SYN flood alert demo-alt-101',
      },
      {
        id: 'tl-3',
        timestamp: '2026-11-26T14:20:00Z',
        actor: 'SOC Tier-2 Lead',
        action: 'Assigned case and requested endpoint EDR verification on WS-Finance-14',
      },
    ],
    isDemo: true,
    createdAt: '2026-11-26T14:16:00Z',
    updatedAt: '2026-11-26T14:20:00Z',
  },
  {
    id: 'demo-inc-202',
    orgId: 'org-demo-default',
    orgOwnerUid: 'demo-owner',
    createdByUid: 'demo-owner',
    title: 'DMZ SSH Brute Force & Web Application Probing',
    description:
      'DEMO DATA: External reconnaissance, sequential port scanning, and credential stuffing targeting DMZ bastion and API gateway.',
    severity: 'high',
    status: 'open',
    assigneeUid: 'DMZ Triage Queue',
    linkedAlertIds: ['demo-alt-103', 'demo-alt-104', 'demo-alt-106'],
    mitreTechniques: ['T1110', 'T1190', 'T1046'],
    notes: [
      {
        id: 'note-2',
        author: 'SOC Tier-1',
        text: 'Grouped SSH brute-force attempts (203.0.113.88) and API URI anomalies (198.51.100.19).',
        createdAt: '2026-11-26T12:25:00Z',
      },
    ],
    timeline: [
      {
        id: 'tl-4',
        timestamp: '2026-11-26T04:19:42Z',
        actor: 'SentinelAI Scan Detector',
        action: 'Observed DMZ sequential port scan from 192.0.2.155',
      },
      {
        id: 'tl-5',
        timestamp: '2026-11-26T08:12:08Z',
        actor: 'SentinelAI Rule Engine',
        action: 'Flagged SSH brute-force pattern on 10.20.8.22:22',
      },
    ],
    isDemo: true,
    createdAt: '2026-11-26T08:30:40Z',
    updatedAt: '2026-11-26T12:25:00Z',
  },
];

export const DEMO_SENSORS: NetworkSensor[] = [
  {
    id: 'demo-edge-gw-01',
    orgId: 'org-demo-default',
    orgOwnerUid: 'demo-owner',
    createdByUid: 'demo-owner',
    name: 'Edge Perimeter Tap 01 (DEMO)',
    interfaceName: 'eth0-span',
    location: 'US-East Perimeter Ingress',
    status: 'disconnected',
    version: 'zeek-demo-template',
    isDemo: true,
    createdAt: '2026-11-26T00:00:00Z',
    updatedAt: '2026-11-26T22:00:00Z',
  },
  {
    id: 'demo-dmz-probe-02',
    orgId: 'org-demo-default',
    orgOwnerUid: 'demo-owner',
    createdByUid: 'demo-owner',
    name: 'DMZ Bastion Probe 02 (DEMO)',
    interfaceName: 'ens192',
    location: 'DMZ Segment B',
    status: 'disconnected',
    version: 'zeek-demo-template',
    isDemo: true,
    createdAt: '2026-11-26T00:00:00Z',
    updatedAt: '2026-11-26T22:00:00Z',
  },
  {
    id: 'demo-internal-core-04',
    orgId: 'org-demo-default',
    orgOwnerUid: 'demo-owner',
    createdByUid: 'demo-owner',
    name: 'Core East-West Collector (DEMO)',
    interfaceName: 'bond0',
    location: 'Core VLAN Trunk',
    status: 'disconnected',
    version: 'zeek-demo-template',
    isDemo: true,
    createdAt: '2026-11-26T00:00:00Z',
    updatedAt: '2026-11-26T22:00:00Z',
  },
];

/**
 * Spatial coordinates for the interactive SOC Network Topology graph (viewBox 0..920 x 0..460).
 * Node traffic, ports, protocols, and associated alerts are aggregated dynamically in securityLogic.ts.
 */
export const DEMO_TOPOLOGY_NODE_LAYOUT: Array<
  Pick<NetworkNode, 'id' | 'ip' | 'hostname' | 'deviceType' | 'subnet' | 'x' | 'y'>
> = [
  { id: 'node-ext-ddos', ip: '198.51.100.44', hostname: 'ext-198-51-100-44', deviceType: 'attacker', subnet: 'External / Untrusted', x: 86, y: 92 },
  { id: 'node-ext-web', ip: '198.51.100.19', hostname: 'ext-198-51-100-19', deviceType: 'attacker', subnet: 'External / Untrusted', x: 178, y: 124 },
  { id: 'node-ext-dos', ip: '203.0.113.12', hostname: 'ext-203-0-113-12', deviceType: 'attacker', subnet: 'External / Untrusted', x: 86, y: 196 },
  { id: 'node-ext-ssh', ip: '203.0.113.88', hostname: 'ext-203-0-113-88', deviceType: 'attacker', subnet: 'External / Untrusted', x: 178, y: 274 },
  { id: 'node-ext-scan', ip: '192.0.2.155', hostname: 'ext-192-0-2-155', deviceType: 'suspicious', subnet: 'External / Untrusted', x: 86, y: 364 },
  { id: 'node-gw-01', ip: '10.20.0.1', hostname: 'Edge-GW-01', deviceType: 'gateway', subnet: '10.20.0.0/24', x: 292, y: 224 },
  { id: 'node-web-01', ip: '10.20.4.15', hostname: 'Web-Server01', deviceType: 'server', subnet: '10.20.4.0/24 (DMZ)', x: 454, y: 112 },
  { id: 'node-api-02', ip: '10.20.4.80', hostname: 'API-Gateway02', deviceType: 'server', subnet: '10.20.4.0/24 (DMZ)', x: 454, y: 224 },
  { id: 'node-ssh-01', ip: '10.20.8.22', hostname: 'Bastion-SSH-01', deviceType: 'server', subnet: '10.20.8.0/24 (DMZ)', x: 454, y: 336 },
  { id: 'node-rtr-01', ip: '10.20.0.10', hostname: 'Core-RTR-01', deviceType: 'router', subnet: '10.20.0.0/16', x: 604, y: 224 },
  { id: 'node-db-01', ip: '10.20.2.9', hostname: 'DB-Cluster-01', deviceType: 'server', subnet: '10.20.2.0/24 (Data)', x: 604, y: 96 },
  { id: 'node-dc-01', ip: '10.20.1.5', hostname: 'Auth-DC-01', deviceType: 'subnet', subnet: '10.20.1.0/24 (Identity)', x: 604, y: 368 },
  { id: 'node-ws-01', ip: '10.20.5.101', hostname: 'WS-Analyst-01', deviceType: 'workstation', subnet: '10.20.5.0/24', x: 778, y: 96 },
  { id: 'node-iot-06', ip: '10.20.6.14', hostname: 'IoT-Bridge-06', deviceType: 'device', subnet: '10.20.6.0/24', x: 778, y: 196 },
  { id: 'node-ws-11', ip: '10.20.11.42', hostname: 'WS-DevOps-11', deviceType: 'suspicious', subnet: '10.20.11.0/24', x: 778, y: 292 },
  { id: 'node-ws-14', ip: '10.20.14.66', hostname: 'WS-Finance-14', deviceType: 'suspicious', subnet: '10.20.14.0/24', x: 778, y: 386 },
  { id: 'node-ext-c2', ip: '192.0.2.210', hostname: 'ext-c2-210', deviceType: 'attacker', subnet: 'External / C2 Watch', x: 908, y: 386 },
  { id: 'node-ext-dns', ip: '198.51.100.77', hostname: 'ext-dns-77', deviceType: 'external', subnet: 'External / Unverified', x: 908, y: 292 },
];

/**
 * Expected ML Engine Reference Architecture Catalog when external FastAPI is disconnected.
 * Metrics are strictly null/unavailable when disconnected — never fabricated.
 */
export const ML_REFERENCE_CATALOG: MlModelInfo[] = [
  {
    id: 'xgboost-attack-classifier',
    name: 'XGBoost Attack Classifier',
    modelType: 'XGBoost Attack Classifier',
    version: 'Unavailable (Disconnected)',
    framework: 'XGBoost / Python FastAPI',
    supportedCategories: ['BENIGN', 'DoS', 'DDoS', 'PortScan', 'Brute Force', 'Web Attacks', 'Botnet'],
    status: 'unknown',
    lastTrainedAt: undefined,
    accuracy: null,
    precision: null,
    recall: null,
    f1Score: null,
    falsePositiveRate: null,
  },
  {
    id: 'isolation-forest-anomaly',
    name: 'Isolation Forest Anomaly Detector',
    modelType: 'Isolation Forest Anomaly Detector',
    version: 'Unavailable (Disconnected)',
    framework: 'scikit-learn / Python FastAPI',
    supportedCategories: ['Anomaly', 'BENIGN'],
    status: 'unknown',
    lastTrainedAt: undefined,
    accuracy: null,
    precision: null,
    recall: null,
    f1Score: null,
    falsePositiveRate: null,
  },
  {
    id: 'rule-based-detection-engine',
    name: 'Rule-Based Detection Engine',
    modelType: 'Rule-Based Detection Engine',
    version: 'Local Signature Baseline v1',
    framework: 'Suricata / Zeek Heuristic Rules',
    supportedCategories: ['PortScan', 'Brute Force', 'DoS', 'DDoS', 'Web Attacks'],
    status: 'loaded',
    lastTrainedAt: undefined,
    accuracy: null,
    precision: null,
    recall: null,
    f1Score: null,
    falsePositiveRate: null,
  },
];
