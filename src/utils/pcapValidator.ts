export const MAX_PCAP_BYTES = 50 * 1024 * 1024; // 50 MB default ceiling
export const MIN_CONFIGURABLE_PCAP_BYTES = 1024 * 1024; // 1 MB floor
export const MAX_CONFIGURABLE_PCAP_BYTES = 500 * 1024 * 1024; // 500 MB upper bound
export const ALLOWED_PCAP_EXTENSIONS = ['.pcap', '.pcapng', '.cap'] as const;

export function getConfiguredMaxPcapBytes(overrideRaw?: string | number): number {
  let raw: unknown = overrideRaw;
  if (raw === undefined) {
    const metaEnv =
      typeof import.meta !== 'undefined' && (import.meta as unknown as { env?: Record<string, unknown> }).env
        ? (import.meta as unknown as { env: Record<string, unknown> }).env.VITE_MAX_PCAP_BYTES
        : undefined;
    const nodeEnv =
      typeof process !== 'undefined' && process.env ? process.env.MAX_PCAP_BYTES : undefined;
    raw = metaEnv ?? nodeEnv;
  }
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < MIN_CONFIGURABLE_PCAP_BYTES || parsed > MAX_CONFIGURABLE_PCAP_BYTES) {
    return MAX_PCAP_BYTES;
  }
  return Math.floor(parsed);
}

export function buildPcapFileFingerprint(
  fileName: string,
  fileSizeBytes: number,
  lastModified?: number
): string {
  const safeName = sanitizeFileName(fileName).toLowerCase();
  const safeMod = typeof lastModified === 'number' && Number.isFinite(lastModified) ? lastModified : 0;
  return `${safeName}::${Math.max(0, Math.floor(fileSizeBytes))}::${safeMod}`;
}

export interface PcapValidationResult {
  valid: boolean;
  format?: 'pcap' | 'pcapng';
  endianness?: 'little' | 'big';
  nanosecondPrecision?: boolean;
  sanitizedFileName: string;
  fileSizeBytes: number;
  error?: string;
}

/**
 * Sanitizes an uploaded filename to prevent path traversal and control-character issues.
 */
export function sanitizeFileName(rawName: string): string {
  const baseName = rawName.split(/[/\\]/).pop() ?? 'capture.pcap';
  const cleaned = baseName
    .replace(/[\x00-\x1f\x7f]/g, '')
    .replace(/[^a-zA-Z0-9._\- ]/g, '_')
    .trim();
  return cleaned.length > 0 ? cleaned.slice(0, 180) : 'capture.pcap';
}

/**
 * Validates extension, non-empty size, max size, and PCAP / PCAPNG magic header bytes.
 * Does NOT fabricate packet counts or ML predictions.
 */
export function validatePcapBuffer(
  bytes: Uint8Array,
  originalFileName: string,
  maxBytes: number = MAX_PCAP_BYTES,
  reportedSizeBytes?: number
): PcapValidationResult {
  const sanitizedFileName = sanitizeFileName(originalFileName);
  const actualSize =
    typeof reportedSizeBytes === 'number' && Number.isFinite(reportedSizeBytes)
      ? reportedSizeBytes
      : bytes.byteLength;
  const lower = sanitizedFileName.toLowerCase();
  const hasAllowedExt = ALLOWED_PCAP_EXTENSIONS.some((ext) => lower.endsWith(ext));

  if (!hasAllowedExt) {
    return {
      valid: false,
      sanitizedFileName,
      fileSizeBytes: actualSize,
      error: 'Unsupported file extension. Only .pcap, .pcapng, and .cap packet captures are accepted.',
    };
  }

  if (actualSize < 24 || bytes.byteLength < 24) {
    return {
      valid: false,
      sanitizedFileName,
      fileSizeBytes: actualSize,
      error: 'File is too small to contain a valid PCAP global header (minimum 24 bytes required).',
    };
  }

  if (actualSize > maxBytes) {
    return {
      valid: false,
      sanitizedFileName,
      fileSizeBytes: actualSize,
      error: `File exceeds maximum allowed capture size of ${formatBytes(maxBytes)}.`,
    };
  }

  const magicHex =
    (((bytes[0] << 24) |
      (bytes[1] << 16) |
      (bytes[2] << 8) |
      bytes[3]) >>> 0);

  // Standard libpcap magic numbers (big & little endian, microsecond & nanosecond)
  if (magicHex === 0xa1b2c3d4) {
    return {
      valid: true,
      format: 'pcap',
      endianness: 'big',
      nanosecondPrecision: false,
      sanitizedFileName,
      fileSizeBytes: actualSize,
    };
  }
  if (magicHex === 0xd4c3b2a1) {
    return {
      valid: true,
      format: 'pcap',
      endianness: 'little',
      nanosecondPrecision: false,
      sanitizedFileName,
      fileSizeBytes: actualSize,
    };
  }
  if (magicHex === 0xa1b23c4d) {
    return {
      valid: true,
      format: 'pcap',
      endianness: 'big',
      nanosecondPrecision: true,
      sanitizedFileName,
      fileSizeBytes: actualSize,
    };
  }
  if (magicHex === 0x4d3cb2a1) {
    return {
      valid: true,
      format: 'pcap',
      endianness: 'little',
      nanosecondPrecision: true,
      sanitizedFileName,
      fileSizeBytes: actualSize,
    };
  }

  // PCAPNG Section Header Block magic: 0x0A0D0D0A
  if (magicHex === 0x0a0d0d0a) {
    return {
      valid: true,
      format: 'pcapng',
      sanitizedFileName,
      fileSizeBytes: actualSize,
    };
  }

  return {
    valid: false,
    sanitizedFileName,
    fileSizeBytes: actualSize,
    error: 'Invalid PCAP/PCAPNG magic header bytes. File does not match libpcap or pcapng binary specification.',
  };
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = bytes / 1024;
  let unitIdx = 0;
  while (value >= 1024 && unitIdx < units.length - 1) {
    value /= 1024;
    unitIdx++;
  }
  return `${value.toFixed(value >= 100 ? 0 : 1)} ${units[unitIdx]}`;
}
