import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAiEvidenceFromPcapJob,
  buildIpDrilldownDetails,
  computeHighestSeverity,
  deriveWorkflowStateFromJob,
  filterAndSortTimeline,
  filterFindings,
  isDuplicatePcapSubmission,
  validateAndNormalizePcapResponse,
} from './pcapAnalysisContract.ts';
import {
  buildPcapFileFingerprint,
  getConfiguredMaxPcapBytes,
  validatePcapBuffer,
} from './pcapValidator.ts';
import { buildTestFixtureJob, TEST_FIXTURE_BACKEND_FULL, TEST_FIXTURE_BACKEND_PARTIAL } from '../data/pcapTestFixtures.ts';

test('Scenario 1 & 2 & 3 & 4: validator accepts valid .pcap/.pcapng and rejects unsupported/oversized captures', () => {
  const pcap = new Uint8Array(64);
  pcap[0] = 0xd4;
  pcap[1] = 0xc3;
  pcap[2] = 0xb2;
  pcap[3] = 0xa1;
  assert.equal(validatePcapBuffer(pcap, 'capture.pcap', 1024 * 1024, 2048).valid, true);

  const pcapng = new Uint8Array(64);
  pcapng[0] = 0x0a;
  pcapng[1] = 0x0d;
  pcapng[2] = 0x0d;
  pcapng[3] = 0x0a;
  assert.equal(validatePcapBuffer(pcapng, 'capture.pcapng', 1024 * 1024, 4096).valid, true);

  // Unsupported format
  const badFmt = validatePcapBuffer(pcap, 'notes.txt', 1024 * 1024, 512);
  assert.equal(badFmt.valid, false);
  assert.match(badFmt.error ?? '', /extension/i);

  // Oversized file using configurable limit
  const max5Mb = getConfiguredMaxPcapBytes(5 * 1024 * 1024);
  assert.equal(max5Mb, 5 * 1024 * 1024);
  const oversized = validatePcapBuffer(pcap, 'huge.pcap', max5Mb, 8 * 1024 * 1024);
  assert.equal(oversized.valid, false);
  assert.match(oversized.error ?? '', /exceeds maximum/i);
});

test('Scenario 7: validateAndNormalizePcapResponse normalizes complete Milestone 3 backend contract', () => {
  const res = validateAndNormalizePcapResponse(TEST_FIXTURE_BACKEND_FULL, {
    analysisId: 'fallback-1',
    filename: 'fallback.pcap',
    fileSizeBytes: 1842688,
    sha256: 'abc',
  });

  assert.equal(res.validContract, true);
  assert.equal(res.status, 'completed');
  assert.equal(res.analysisId, 'TEST-FIXTURE-PCAP-2026-001');
  assert.equal(res.trafficSummary?.totalPackets, 18420);
  assert.equal(res.protocolBreakdown?.TCP, 11840);
  assert.equal(res.protocolBreakdown?.['HTTPS/TLS'], 590);
  assert.equal(res.findingsCount, 3);
  assert.equal(res.highestSeverity, 'critical');
  assert.equal(res.ipStatistics?.length, 4);
  assert.equal(res.timeline?.length, 3);
  assert.equal(res.modelInformation?.classifierName, 'Sentinel-XGBoost-IDS');
  assert.equal(res.processingTimeSeconds, 1.84);
});

test('Scenario 8: validateAndNormalizePcapResponse handles missing/null fields gracefully without crashing', () => {
  const res = validateAndNormalizePcapResponse(TEST_FIXTURE_BACKEND_PARTIAL, {
    analysisId: 'fallback-partial',
    filename: 'partial.pcap',
    fileSizeBytes: 94208,
    sha256: 'def',
  });

  assert.equal(res.validContract, true);
  assert.equal(res.status, 'completed');
  assert.equal(res.trafficSummary?.totalPackets, 640);
  assert.equal(res.trafficSummary?.totalBytes, null);
  assert.equal(res.protocolBreakdown, null);
  assert.equal(res.modelInformation, null);
  assert.equal(res.processingTimeSeconds, null);
  assert.equal(res.findings?.[0].confidenceScore, null);
  assert.equal(res.highestSeverity, 'medium');

  // Non-object malformed payload
  const invalid = validateAndNormalizePcapResponse('not-json-object', {
    analysisId: 'bad-1',
    filename: 'bad.pcap',
    fileSizeBytes: 128,
    sha256: '000',
  });
  assert.equal(invalid.validContract, false);
  assert.equal(invalid.status, 'failed');
});

test('Scenario 6: backend processing failed status is preserved cleanly', () => {
  const failed = validateAndNormalizePcapResponse(
    {
      analysis_id: 'pcap-err-1',
      status: 'failed',
      filename: 'corrupt.pcap',
      error: 'Truncated packet record at offset 412.',
    },
    {
      analysisId: 'pcap-err-1',
      filename: 'corrupt.pcap',
      fileSizeBytes: 1024,
      sha256: 'aaa',
    }
  );
  assert.equal(failed.validContract, true);
  assert.equal(failed.status, 'failed');
  assert.match(failed.error ?? '', /Truncated packet record/);
});

test('Duplicate submission guard blocks in-flight and completed identical files unless overridden', () => {
  const job = buildTestFixtureJob('full', 'org-1', 'user-1');
  job.isTestFixture = false;
  const fp = buildPcapFileFingerprint(job.fileName, job.fileSizeBytes, 1000);

  const inFlight = isDuplicatePcapSubmission(job.fileName, job.fileSizeBytes, fp, fp, []);
  assert.equal(inFlight.duplicate, true);

  const existing = isDuplicatePcapSubmission(job.fileName, job.fileSizeBytes, null, fp, [job]);
  assert.equal(existing.duplicate, true);
  assert.equal(existing.existingJob?.id, job.id);
});

test('IP drilldown, timeline filtering/sorting, findings filtering, and AI evidence extraction work deterministically', () => {
  const job = buildTestFixtureJob('full', 'org-1', 'user-1');
  assert.equal(deriveWorkflowStateFromJob(job), 'COMPLETED');
  assert.equal(computeHighestSeverity(job.findings), 'critical');

  const drill = buildIpDrilldownDetails('185.220.101.44', job);
  assert.equal(drill.totalPackets, 8420);
  assert.equal(drill.matchingFindings.length, 1);
  assert.equal(drill.matchingTimeline.length, 1);

  const timelineFiltered = filterAndSortTimeline(job.timeline ?? [], {
    search: '',
    severity: 'high',
    category: 'all',
    protocol: 'DNS',
    sortField: 'timestamp',
    sortDirection: 'asc',
  });
  assert.equal(timelineFiltered.length, 1);
  assert.equal(timelineFiltered[0].eventCategory, 'Suspicious DNS activity');

  const findingsFiltered = filterFindings(job.findings ?? [], {
    search: 'PortScan',
    severity: 'all',
    category: 'all',
  });
  assert.equal(findingsFiltered.length, 1);
  assert.equal(findingsFiltered[0].findingId, 'FND-FIX-102');

  const aiCtx = buildAiEvidenceFromPcapJob(job, job.findings?.[0]);
  assert.equal(aiCtx.isDemoContext, true);
  assert.equal(aiCtx.pcapFinding?.findingId, 'FND-FIX-101');
  assert.equal(aiCtx.pcapJob?.fileName, job.fileName);
});
