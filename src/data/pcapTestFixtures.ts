import type { PcapAnalysisJob, PcapBackendResponse } from '../types/sentinel.ts';
import { validateAndNormalizePcapResponse } from '../utils/pcapAnalysisContract.ts';

/**
 * STRICTLY ISOLATED UI / CONTRACT TEST FIXTURES.
 * Never shown automatically when the Python FastAPI ML detection engine is disconnected.
 * Only loaded when a developer or evaluator explicitly invokes "Preview Contract Fixture (Test Data)".
 */
export const TEST_FIXTURE_BACKEND_FULL: PcapBackendResponse = {
  analysis_id: 'TEST-FIXTURE-PCAP-2026-001',
  status: 'completed',
  filename: 'fixture_perimeter_syn_and_dns_anomaly.pcapng',
  capture_metadata: {
    format: 'pcapng',
    sha256: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    file_size_bytes: 1842688,
    capture_start: '2026-11-26T05:10:00Z',
    capture_end: '2026-11-26T05:14:42Z',
    link_layer: 'Ethernet (1)',
  },
  traffic_summary: {
    total_packets: 18420,
    total_bytes: 14928320,
    capture_duration_seconds: 282.4,
    unique_source_ips: 19,
    unique_destination_ips: 8,
    protocol_count: 6,
    total_flows: 942,
  },
  protocol_distribution: {
    TCP: 11840,
    UDP: 3620,
    DNS: 1480,
    HTTP: 610,
    'HTTPS/TLS': 590,
    ICMP: 210,
    Other: 70,
  },
  ip_statistics: [
    {
      source_ip: '185.220.101.44',
      destination_ip: '10.24.4.12',
      packet_count: 8420,
      traffic_volume_bytes: 6124800,
      associated_alerts: 2,
      threat_classification: 'DoS',
      protocols: ['TCP', 'HTTP'],
    },
    {
      source_ip: '45.134.26.91',
      destination_ip: '10.24.4.10',
      packet_count: 2340,
      traffic_volume_bytes: 284160,
      associated_alerts: 1,
      threat_classification: 'PortScan',
      protocols: ['TCP'],
    },
    {
      source_ip: '10.24.8.45',
      destination_ip: '198.51.100.77',
      packet_count: 1410,
      traffic_volume_bytes: 1942000,
      associated_alerts: 1,
      threat_classification: 'Suspicious DNS activity',
      protocols: ['DNS', 'UDP'],
    },
    {
      source_ip: '10.24.2.18',
      destination_ip: '10.24.1.5',
      packet_count: 1120,
      traffic_volume_bytes: 948200,
      associated_alerts: 0,
      threat_classification: 'BENIGN',
      protocols: ['HTTPS/TLS'],
    },
  ],
  findings: [
    {
      finding_id: 'FND-FIX-101',
      attack_category: 'DoS',
      severity: 'critical',
      confidence_score: 96.4,
      source_ip: '185.220.101.44',
      destination_ip: '10.24.4.12',
      destination_port: 443,
      protocol: 'TCP',
      timestamp: '2026-11-26T05:11:18Z',
      evidence: 'TCP SYN flood burst: 8,420 half-open SYN frames targeting port 443 within 45s without completing 3-way handshake.',
      detection_method: 'XGBoost Flow Classifier v2.4 + SYN/ACK Ratio Rule',
      mitre_technique_id: 'T1498.001',
    },
    {
      finding_id: 'FND-FIX-102',
      attack_category: 'PortScan',
      severity: 'high',
      confidence_score: 91.2,
      source_ip: '45.134.26.91',
      destination_ip: '10.24.4.10',
      destination_port: 22,
      protocol: 'TCP',
      timestamp: '2026-11-26T05:12:04Z',
      evidence: 'Sequential TCP SYN sweep across 142 distinct destination ports (21-8443) eliciting RST responses.',
      detection_method: 'XGBoost Flow Classifier v2.4',
      mitre_technique_id: 'T1046',
    },
    {
      finding_id: 'FND-FIX-103',
      attack_category: 'Suspicious DNS activity',
      severity: 'high',
      confidence_score: 88.5,
      source_ip: '10.24.8.45',
      destination_ip: '198.51.100.77',
      destination_port: 53,
      protocol: 'DNS',
      timestamp: '2026-11-26T05:13:29Z',
      evidence: 'High-entropy subdomain TXT queries (avg label length 46 chars, 310 req/min) indicative of DNS tunneling.',
      detection_method: 'Isolation Forest Anomaly Detector',
      mitre_technique_id: 'T1071.004',
    },
  ],
  timeline: [
    {
      id: 'tl-fix-1',
      timestamp: '2026-11-26T05:11:18Z',
      source: '185.220.101.44',
      destination: '10.24.4.12',
      protocol: 'TCP',
      event_category: 'DoS',
      severity: 'critical',
      details: 'Peak SYN flood rate 187 pkt/s toward ingress web tier.',
    },
    {
      id: 'tl-fix-2',
      timestamp: '2026-11-26T05:12:04Z',
      source: '45.134.26.91',
      destination: '10.24.4.10',
      protocol: 'TCP',
      event_category: 'PortScan',
      severity: 'high',
      details: '142-port horizontal/vertical reconnaissance sweep detected.',
    },
    {
      id: 'tl-fix-3',
      timestamp: '2026-11-26T05:13:29Z',
      source: '10.24.8.45',
      destination: '198.51.100.77',
      protocol: 'DNS',
      event_category: 'Suspicious DNS activity',
      severity: 'high',
      details: 'Anomalous TXT record exfiltration cadence observed.',
    },
  ],
  model_information: {
    classifier_name: 'Sentinel-XGBoost-IDS',
    classifier_version: '2.4.1',
    anomaly_detector_name: 'Sentinel-IsolationForest',
    anomaly_detector_version: '1.8.0',
    feature_extractor: 'CICFlowMeter-FastAPI',
  },
  processing_time: 1.84,
};

export const TEST_FIXTURE_BACKEND_PARTIAL: PcapBackendResponse = {
  analysis_id: 'TEST-FIXTURE-PCAP-PARTIAL',
  status: 'completed',
  filename: 'fixture_minimal_partial_fields.pcap',
  traffic_summary: {
    total_packets: 640,
    total_bytes: null,
    capture_duration_seconds: 12.1,
    unique_source_ips: 3,
    unique_destination_ips: null,
    protocol_count: null,
  },
  protocol_distribution: null,
  ip_statistics: [],
  findings: [
    {
      finding_id: 'FND-PARTIAL-01',
      attack_category: 'Anomalous network behavior',
      severity: 'medium',
      confidence_score: null,
      source_ip: '192.0.2.55',
      destination_ip: '10.24.1.9',
      timestamp: '2026-11-26T05:20:11Z',
      evidence: 'Unusual outbound byte ratio detected without full L7 metadata.',
      detection_method: 'Isolation Forest Anomaly Detector',
    },
  ],
  timeline: [],
  model_information: null,
  processing_time: null,
};

export function buildTestFixtureJob(variant: 'full' | 'partial', orgId: string, actorUid: string): PcapAnalysisJob {
  const raw = variant === 'full' ? TEST_FIXTURE_BACKEND_FULL : TEST_FIXTURE_BACKEND_PARTIAL;
  const sha =
    variant === 'full'
      ? 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
      : '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08';
  const size = variant === 'full' ? 1842688 : 94208;
  const normalized = validateAndNormalizePcapResponse(raw, {
    analysisId: raw.analysis_id,
    filename: raw.filename,
    fileSizeBytes: size,
    sha256: sha,
    format: variant === 'full' ? 'pcapng' : 'pcap',
  });
  const now = new Date().toISOString();
  return {
    id: normalized.analysisId,
    analysisId: normalized.analysisId,
    orgId,
    orgOwnerUid: actorUid,
    createdByUid: actorUid,
    fileName: normalized.filename,
    fileSizeBytes: size,
    sha256: sha,
    format: variant === 'full' ? 'pcapng' : 'pcap',
    status: 'completed',
    workflowState: 'COMPLETED',
    mlServiceStatus: 'test_fixture',
    findingsSummary:
      variant === 'full'
        ? 'TEST FIXTURE ONLY: 3 simulated contract findings (DoS, PortScan, Suspicious DNS activity).'
        : 'TEST FIXTURE ONLY: Partial metadata contract check with missing fields.',
    findingsCount: normalized.findingsCount,
    highestSeverity: normalized.highestSeverity,
    captureMetadata: normalized.captureMetadata,
    trafficSummary: normalized.trafficSummary,
    protocolBreakdown: normalized.protocolBreakdown,
    ipStatistics: normalized.ipStatistics,
    findings: normalized.findings,
    timeline: normalized.timeline,
    modelInformation: normalized.modelInformation,
    processingTimeSeconds: normalized.processingTimeSeconds,
    packetCount: normalized.trafficSummary?.totalPackets ?? null,
    flowCount: normalized.trafficSummary?.totalFlows ?? null,
    durationSeconds: normalized.trafficSummary?.captureDurationSeconds ?? null,
    classifications: normalized.classifications,
    protocolDistribution: normalized.protocolBreakdown?.raw ?? null,
    isTestFixture: true,
    createdAt: now,
    updatedAt: now,
  };
}
