import test from 'node:test';
import assert from 'node:assert/strict';
import { formatBytes, sanitizeFileName, validatePcapBuffer } from './pcapValidator.ts';

test('validatePcapBuffer accepts valid little-endian libpcap header', () => {
  const buf = new Uint8Array(64);
  buf[0] = 0xd4;
  buf[1] = 0xc3;
  buf[2] = 0xb2;
  buf[3] = 0xa1;
  const res = validatePcapBuffer(buf, 'capture_edge.pcap');
  assert.equal(res.valid, true);
  assert.equal(res.format, 'pcap');
  assert.equal(res.endianness, 'little');
});

test('validatePcapBuffer accepts valid pcapng Section Header Block', () => {
  const buf = new Uint8Array(64);
  buf[0] = 0x0a;
  buf[1] = 0x0d;
  buf[2] = 0x0d;
  buf[3] = 0x0a;
  const res = validatePcapBuffer(buf, 'sensor_01.pcapng');
  assert.equal(res.valid, true);
  assert.equal(res.format, 'pcapng');
});

test('validatePcapBuffer rejects invalid magic bytes and bad extensions', () => {
  const buf = new Uint8Array(64).fill(0x41);
  const badMagic = validatePcapBuffer(buf, 'spoofed.pcap');
  assert.equal(badMagic.valid, false);
  assert.match(badMagic.error ?? '', /magic header/i);

  const badExt = validatePcapBuffer(buf, 'payload.exe');
  assert.equal(badExt.valid, false);
  assert.match(badExt.error ?? '', /extension/i);
});

test('sanitizeFileName strips directory traversal paths', () => {
  assert.equal(sanitizeFileName('../../etc/passwd.pcap'), 'passwd.pcap');
  assert.equal(sanitizeFileName('C:\\captures\\test\x00.pcapng'), 'test.pcapng');
});

test('formatBytes formats byte sizes cleanly', () => {
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(2048), '2.0 KB');
  assert.equal(formatBytes(5 * 1024 * 1024), '5.0 MB');
});
