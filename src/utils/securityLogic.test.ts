import test from 'node:test';
import assert from 'node:assert/strict';
import {
  alertsToCsv,
  buildTopologySnapshot,
  computeAttackDistribution,
  computeDetectionActivityTimeline,
  computeProtocolDistribution,
  computeSeverityDistribution,
  computeThreatIntelSummary,
  computeTopDestinationPorts,
  computeTopSourceIps,
  computeTrafficTimeline,
  deriveFlowSeverity,
  escapeCsvCell,
  filterAlerts,
  filterFlows,
  getMitreTechniquesForCategory,
  isValidFirestoreId,
  paginateItems,
  searchGlobalWorkspace,
  sortAlerts,
  sortFlows,
} from './securityLogic.ts';
import { DEMO_ALERTS, DEMO_FLOWS, DEMO_INCIDENTS, DEMO_SENSORS } from '../data/demoData.ts';
import { NAV_ITEMS, resolvePageFromPath, type NetworkFlow, type SecurityAlert } from '../types/sentinel.ts';

const sampleAlerts: SecurityAlert[] = [
  {
    id: 'alt-1',
    orgId: 'org-demo',
    orgOwnerUid: 'user-1',
    createdByUid: 'user-1',
    title: 'SYN Flood Surge on Ingress',
    category: 'DDoS',
    severity: 'critical',
    status: 'open',
    sourceIp: '198.51.100.44',
    destinationIp: '10.0.4.12',
    destinationPort: 443,
    protocol: 'TCP',
    sensorId: 'demo-sensor-01',
    mitreTechniqueId: 'T1498',
    confidence: null,
    detectionMethod: 'DEMO Baseline',
    evidenceSummary: 'Elevated SYN packet ratio observed in demo capture.',
    isDemo: true,
    createdAt: '2026-11-26T01:00:00Z',
    updatedAt: '2026-11-26T01:00:00Z',
  },
  {
    id: 'alt-2',
    orgId: 'org-demo',
    orgOwnerUid: 'user-1',
    createdByUid: 'user-1',
    title: 'SSH Credential Stuffing Pattern',
    category: 'Brute Force',
    severity: 'high',
    status: 'acknowledged',
    sourceIp: '203.0.113.88',
    destinationIp: '10.0.4.25',
    destinationPort: 22,
    protocol: 'TCP',
    sensorId: 'demo-sensor-02',
    mitreTechniqueId: 'T1110',
    confidence: null,
    detectionMethod: 'DEMO Baseline',
    evidenceSummary: 'Repeated short-lived TCP sessions to port 22.',
    isDemo: true,
    createdAt: '2026-11-26T02:10:00Z',
    updatedAt: '2026-11-26T02:10:00Z',
  },
  {
    id: 'alt-3',
    orgId: 'org-demo',
    orgOwnerUid: 'user-1',
    createdByUid: 'user-1',
    title: 'ICMP Telemetry Probe',
    category: 'BENIGN',
    severity: 'informational',
    status: 'resolved',
    sourceIp: '10.0.0.1',
    destinationIp: '10.0.0.2',
    destinationPort: 0,
    protocol: 'ICMP',
    sensorId: 'demo-sensor-01',
    confidence: null,
    detectionMethod: 'DEMO Audit',
    evidenceSummary: 'Routine telemetry heartbeat.',
    isDemo: true,
    createdAt: '2026-11-26T02:15:00Z',
    updatedAt: '2026-11-26T02:15:00Z',
  },
];

const sampleFlows: NetworkFlow[] = [
  {
    id: 'f1',
    timestamp: '2026-11-26T01:00:00Z',
    sourceIp: '10.0.0.1',
    sourcePort: 50000,
    destinationIp: '10.0.0.2',
    destinationPort: 443,
    protocol: 'TLS',
    bytesSent: 1200,
    bytesReceived: 3400,
    packetCount: 18,
    durationMs: 120,
    classification: 'BENIGN',
    confidence: null,
    sensorId: 'demo-sensor-01',
    isDemo: true,
  },
  {
    id: 'f2',
    timestamp: '2026-11-26T01:01:00Z',
    sourceIp: '198.51.100.44',
    sourcePort: 41234,
    destinationIp: '10.0.4.12',
    destinationPort: 443,
    protocol: 'TCP',
    bytesSent: 64000,
    bytesReceived: 0,
    packetCount: 1000,
    durationMs: 500,
    classification: 'DDoS',
    confidence: null,
    sensorId: 'demo-sensor-01',
    isDemo: true,
  },
];

test('DEMO_FLOWS and DEMO_ALERTS mathematically reconcile across all Overview charts and KPIs', () => {
  const totalFlows = DEMO_FLOWS.length;
  const threatsDetected = DEMO_FLOWS.filter((f) => f.classification !== 'BENIGN').length;
  const timeline = computeTrafficTimeline(DEMO_FLOWS);
  const attackDist = computeAttackDistribution(DEMO_FLOWS);
  const protocolDist = computeProtocolDistribution(DEMO_FLOWS);
  const severityDist = computeSeverityDistribution(DEMO_ALERTS);
  const detectionBuckets = computeDetectionActivityTimeline(DEMO_ALERTS);

  const timelineFlowsSum = timeline.reduce((s, p) => s + p.totalFlows, 0);
  const timelineThreatsSum = timeline.reduce((s, p) => s + p.threatsDetected, 0);
  const attackSum = attackDist.reduce((s, a) => s + a.count, 0);
  const attackNonBenignSum = attackDist
    .filter((a) => a.category !== 'BENIGN')
    .reduce((s, a) => s + a.count, 0);
  const protoSum = protocolDist.reduce((s, p) => s + p.count, 0);
  const severitySum = severityDist.reduce((s, x) => s + x.count, 0);
  const detectionSum = detectionBuckets.reduce(
    (s, b) => s + b.critical + b.high + b.medium + b.low + b.informational,
    0
  );

  assert.equal(timelineFlowsSum, totalFlows);
  assert.equal(attackSum, totalFlows);
  assert.equal(protoSum, totalFlows);
  assert.equal(timelineThreatsSum, threatsDetected);
  assert.equal(attackNonBenignSum, threatsDetected);
  assert.equal(severitySum, DEMO_ALERTS.length);
  assert.equal(detectionSum, DEMO_ALERTS.length);
  assert.equal(severityDist.length, 5);
});

test('filterAlerts filters by severity (including informational), category, status, and search query', () => {
  const onlyInfo = filterAlerts(sampleAlerts, {
    search: '',
    severity: 'informational',
    category: 'all',
    status: 'all',
  });
  assert.equal(onlyInfo.length, 1);
  assert.equal(onlyInfo[0].id, 'alt-3');

  const searchIp = filterAlerts(sampleAlerts, {
    search: '203.0.113.88',
    severity: 'all',
    category: 'all',
    status: 'all',
  });
  assert.equal(searchIp.length, 1);
  assert.equal(searchIp[0].id, 'alt-2');
});

test('sortAlerts orders alerts by severity (5 levels) and createdAt accurately', () => {
  const bySevDesc = sortAlerts(sampleAlerts, 'severity', 'desc');
  assert.equal(bySevDesc[0].id, 'alt-1');
  assert.equal(bySevDesc[2].id, 'alt-3');

  const byTimeDesc = sortAlerts(sampleAlerts, 'createdAt', 'desc');
  assert.equal(byTimeDesc[0].id, 'alt-3');
});

test('filterFlows and sortFlows filter and sort telemetry records accurately', () => {
  const onlyTcp = filterFlows(sampleFlows, { search: '198.51', category: 'ALL', protocol: 'TCP' });
  assert.equal(onlyTcp.length, 1);
  assert.equal(onlyTcp[0].id, 'f2');

  const sortedByPackets = sortFlows(sampleFlows, 'packetCount', 'desc');
  assert.equal(sortedByPackets[0].id, 'f2');
});

test('paginateItems bounds page numbers and slices accurately', () => {
  const paged = paginateItems(['a', 'b', 'c', 'd', 'e'], 2, 2);
  assert.deepEqual(paged.items, ['c', 'd']);
  assert.equal(paged.totalPages, 3);
  assert.equal(paged.currentPage, 2);

  const clamped = paginateItems(['a', 'b'], 99, 2);
  assert.equal(clamped.currentPage, 1);
});

test('computeAttackDistribution computes all 8 categories accurately', () => {
  const dist = computeAttackDistribution(sampleFlows);
  assert.equal(dist.length, 8);
  assert.equal(dist.find((d) => d.category === 'BENIGN')?.percentage, 50);
  assert.equal(dist.find((d) => d.category === 'DDoS')?.percentage, 50);
  assert.equal(dist.find((d) => d.category === 'PortScan')?.count, 0);
});

test('computeSeverityDistribution counts alerts across 5 severity levels', () => {
  const sev = computeSeverityDistribution(sampleAlerts);
  assert.equal(sev.length, 5);
  assert.equal(sev.find((s) => s.severity === 'critical')?.count, 1);
  assert.equal(sev.find((s) => s.severity === 'high')?.count, 1);
  assert.equal(sev.find((s) => s.severity === 'informational')?.count, 1);
  assert.equal(sev.find((s) => s.severity === 'low')?.count, 0);
});

test('computeTopSourceIps, computeTopDestinationPorts, and computeThreatIntelSummary derive ranked intelligence', () => {
  const topIps = computeTopSourceIps(DEMO_FLOWS);
  assert.ok(topIps.length > 0);
  assert.ok(topIps[0].threatCount >= 1);

  const topPorts = computeTopDestinationPorts(DEMO_FLOWS);
  assert.ok(topPorts.length > 0);

  const intel = computeThreatIntelSummary(DEMO_FLOWS, DEMO_ALERTS);
  assert.ok(intel.topAttackingIps.length > 0);
  assert.ok(intel.mostTargetedHosts.length > 0);
  assert.ok(intel.activeMitreTechniques.length > 0);
});

test('buildTopologySnapshot produces nodes and directional connections matching flows and alerts', () => {
  const snapshot = buildTopologySnapshot(DEMO_FLOWS, DEMO_ALERTS, DEMO_SENSORS, true);
  assert.equal(snapshot.isDemo, true);
  assert.ok(snapshot.nodes.length >= 12);
  assert.ok(snapshot.connections.length >= 10);
  const attackerNode = snapshot.nodes.find((n) => n.ip === '198.51.100.44');
  assert.ok(attackerNode);
  assert.equal(attackerNode.riskState, 'critical');
  assert.ok(attackerNode.associatedAlertIds.includes('demo-alt-101'));
});

test('searchGlobalWorkspace finds alerts, incidents, sensors, MITRE techniques, and pages', () => {
  const res = searchGlobalWorkspace({
    query: 'T1498',
    alerts: DEMO_ALERTS,
    incidents: DEMO_INCIDENTS,
    sensors: DEMO_SENSORS,
    flows: DEMO_FLOWS,
  });
  assert.ok(res.some((r) => r.kind === 'mitre' && r.targetPage === 'mitre-attack'));
});

test('deriveFlowSeverity maps attack categories consistently across 5 levels', () => {
  assert.equal(deriveFlowSeverity('DDoS'), 'critical');
  assert.equal(deriveFlowSeverity('Brute Force'), 'high');
  assert.equal(deriveFlowSeverity('PortScan'), 'medium');
  assert.equal(deriveFlowSeverity('BENIGN'), 'informational');
});

test('escapeCsvCell neutralizes spreadsheet formula injection', () => {
  assert.equal(escapeCsvCell('=CMD("calc")'), '"\'=CMD(""calc"")"');
  assert.equal(escapeCsvCell('+1-800'), '"\'+1-800"');
  assert.equal(escapeCsvCell('normal text'), '"normal text"');
});

test('alertsToCsv emits header and escaped rows', () => {
  const csv = alertsToCsv(sampleAlerts);
  const lines = csv.split('\n');
  assert.equal(lines.length, 4);
  assert.match(lines[1], /DEMO DATA/);
});

test('getMitreTechniquesForCategory returns techniques with sub-techniques', () => {
  const scanTechs = getMitreTechniquesForCategory('PortScan');
  assert.equal(scanTechs[0].techniqueId, 'T1046');
  assert.ok(scanTechs[0].subTechniques.length >= 1);
});

test('isValidFirestoreId enforces safe ID characters and length', () => {
  assert.equal(isValidFirestoreId('org_sentinel-01'), true);
  assert.equal(isValidFirestoreId('../evil'), false);
  assert.equal(isValidFirestoreId(''), false);
});

test('resolvePageFromPath resolves all 16 canonical routes and aliases cleanly', () => {
  assert.equal(NAV_ITEMS.length, 16);
  for (const item of NAV_ITEMS) {
    assert.equal(resolvePageFromPath(item.path), item.id);
  }
  assert.equal(resolvePageFromPath('/incident-management'), 'incident-management');
  assert.equal(resolvePageFromPath('/sensor-management'), 'sensor-management');
  assert.equal(resolvePageFromPath('/topology'), 'network-topology');
  assert.equal(resolvePageFromPath('/unknown-path'), 'overview');
});
