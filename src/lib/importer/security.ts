import dns from 'node:dns/promises';
import net from 'node:net';

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'ip6-localhost',
  'ip6-loopback',
  'metadata.google.internal',
  'metadata',
  '0.0.0.0',
]);

const MAX_REDIRECTS = 4;
const DEFAULT_PAGE_MAX_BYTES = 3 * 1024 * 1024; // 3 MB
export const MAX_IMAGE_UPLOAD_MB = Math.min(
  50,
  Math.max(4, Number(process.env['MAX_IMAGE_UPLOAD_MB'] || 20) || 20)
);
export const MAX_IMAGE_UPLOAD_BYTES = MAX_IMAGE_UPLOAD_MB * 1024 * 1024;
const DEFAULT_REMOTE_IMAGE_MAX_BYTES = Math.min(MAX_IMAGE_UPLOAD_BYTES, 12 * 1024 * 1024);

export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
  'image/heic',
  'image/heif',
]);

export class SafeUrlError extends Error {
  code: string;
  statusCode: number;
  constructor(code: string, message: string, statusCode = 400) {
    super(message);
    this.code = code;
    this.statusCode = statusCode;
  }
}

function isPrivateIPv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return true;
  const [a, b] = parts;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local & cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 192 && b === 0) return true; // TEST-NET-1 / IETF
  if (a === 198 && (b === 18 || b === 19 || b === 51)) return true; // benchmarking / TEST-NET-2
  if (a === 203 && b === 0) return true; // TEST-NET-3
  if (a >= 224) return true; // multicast & reserved
  return false;
}

function isPrivateIPv6(ip: string): boolean {
  const norm = ip.toLowerCase();
  if (norm === '::' || norm === '::1' || norm === '0:0:0:0:0:0:0:1' || norm === '0:0:0:0:0:0:0:0') {
    return true;
  }
  // IPv4-mapped IPv6 e.g. ::ffff:127.0.0.1
  if (norm.startsWith('::ffff:')) {
    const v4Part = norm.slice('::ffff:'.length);
    if (net.isIPv4(v4Part)) return isPrivateIPv4(v4Part);
    // hex form ::ffff:7f00:1
    const hexParts = v4Part.split(':');
    if (hexParts.length === 2) {
      const hi = parseInt(hexParts[0], 16);
      const lo = parseInt(hexParts[1], 16);
      if (!Number.isNaN(hi) && !Number.isNaN(lo)) {
        const ipv4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
        return isPrivateIPv4(ipv4);
      }
    }
    return true;
  }
  if (norm.startsWith('fc') || norm.startsWith('fd')) return true; // fc00::/7 ULA
  if (norm.startsWith('fe8') || norm.startsWith('fe9') || norm.startsWith('fea') || norm.startsWith('feb')) {
    return true; // fe80::/10 link-local
  }
  if (norm.startsWith('ff')) return true; // multicast
  return false;
}

export function isBlockedIp(ip: string): boolean {
  const family = net.isIP(ip);
  if (family === 4) return isPrivateIPv4(ip);
  if (family === 6) return isPrivateIPv6(ip);
  return true;
}

export function normalizeInputUrl(rawUrl: string): URL {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) {
    throw new SafeUrlError('EMPTY_URL', 'Please enter a product URL.');
  }
  if (trimmed.length > 2048) {
    throw new SafeUrlError('URL_TOO_LONG', 'URL exceeds maximum length (2048 characters).');
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new SafeUrlError('INVALID_URL', 'Invalid URL format. Include https:// or http://.');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new SafeUrlError('INVALID_SCHEME', 'Only HTTP and HTTPS URLs are permitted.');
  }
  if (parsed.username || parsed.password) {
    throw new SafeUrlError('CREDENTIALS_BLOCKED', 'URLs containing embedded credentials are not allowed.');
  }
  if (parsed.port && parsed.port !== '80' && parsed.port !== '443') {
    throw new SafeUrlError('PORT_BLOCKED', `Non-standard port (${parsed.port}) is blocked for security.`);
  }
  parsed.hash = '';
  return parsed;
}

export async function validateSafeRemoteUrl(rawUrl: string): Promise<URL> {
  const parsed = normalizeInputUrl(rawUrl);
  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');

  if (
    BLOCKED_HOSTNAMES.has(hostname) ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.arpa')
  ) {
    throw new SafeUrlError(
      'PRIVATE_HOST_BLOCKED',
      `Access to internal or restricted host "${hostname}" is blocked.`
    );
  }

  // Direct IP literal check
  if (net.isIP(hostname) !== 0) {
    if (isBlockedIp(hostname)) {
      throw new SafeUrlError(
        'PRIVATE_IP_BLOCKED',
        `Private, loopback, or reserved IP address "${hostname}" is blocked.`
      );
    }
    return parsed;
  }

  // Reject decimal/octal/hex obfuscated IPv4 hostnames (e.g., 2130706433 or 0x7f000001)
  if (/^\d+$/.test(hostname) || /^0x[0-9a-f]+$/i.test(hostname)) {
    throw new SafeUrlError('OBFUSCATED_IP_BLOCKED', 'Numeric or obfuscated IP hostnames are blocked.');
  }

  // DNS resolution validation (anti-DNS-rebinding/SSRF)
  let addresses: { address: string; family: number }[];
  try {
    addresses = await dns.lookup(hostname, { all: true, verbatim: true });
  } catch {
    throw new SafeUrlError('DNS_FAILED', `Could not resolve hostname "${hostname}".`);
  }
  if (!addresses || addresses.length === 0) {
    throw new SafeUrlError('DNS_EMPTY', `Hostname "${hostname}" did not resolve to any IP address.`);
  }
  for (const entry of addresses) {
    if (isBlockedIp(entry.address)) {
      throw new SafeUrlError(
        'PRIVATE_IP_RESOLVED',
        `Hostname "${hostname}" resolved to a restricted internal IP address and was blocked.`
      );
    }
  }

  return parsed;
}

export async function safeFetch(
  rawUrl: string,
  options: {
    timeoutMs?: number;
    maxBytes?: number;
    accept?: string;
    headers?: Record<string, string>;
  } = {}
): Promise<{
  url: string;
  status: number;
  contentType: string;
  headers: Headers;
  buffer: Buffer;
}> {
  const timeoutMs = options.timeoutMs ?? 12000;
  const maxBytes = options.maxBytes ?? DEFAULT_PAGE_MAX_BYTES;
  let currentUrl = rawUrl;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const validated = await validateSafeRemoteUrl(currentUrl);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    let res: Response;
    try {
      res = await fetch(validated.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (compatible; VYRAAN-CatalogImporter/1.0; +https://vyraan.in)',
          Accept:
            options.accept ||
            'text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-IN,en;q=0.9',
          ...(options.headers || {}),
        },
      });
    } catch (err: unknown) {
      clearTimeout(timer);
      if (err instanceof Error && err.name === 'AbortError') {
        throw new SafeUrlError('TIMEOUT', `Request timed out after ${Math.round(timeoutMs / 1000)}s.`, 504);
      }
      throw new SafeUrlError(
        'FETCH_FAILED',
        `Network request failed for ${validated.hostname}: ${err instanceof Error ? err.message : 'Unknown error'}.`,
        502
      );
    }

    // Revalidate every redirect target explicitly (prevents open-redirect SSRF)
    if (res.status >= 300 && res.status < 400) {
      clearTimeout(timer);
      const location = res.headers.get('location');
      if (!location) {
        throw new SafeUrlError('INVALID_REDIRECT', 'Redirect response missing Location header.', 502);
      }
      if (hop === MAX_REDIRECTS) {
        throw new SafeUrlError('TOO_MANY_REDIRECTS', `Exceeded maximum of ${MAX_REDIRECTS} redirects.`, 502);
      }
      currentUrl = new URL(location, validated.toString()).toString();
      continue;
    }

    // Read body with strict byte cap
    const contentLengthHeader = res.headers.get('content-length');
    if (contentLengthHeader) {
      const declared = Number(contentLengthHeader);
      if (!Number.isNaN(declared) && declared > maxBytes) {
        clearTimeout(timer);
        throw new SafeUrlError(
          'RESPONSE_TOO_LARGE',
          `Remote response (${Math.round(declared / 1024)} KB) exceeds the ${Math.round(maxBytes / 1024)} KB limit.`,
          413
        );
      }
    }

    const chunks: Uint8Array[] = [];
    let totalBytes = 0;
    try {
      if (res.body) {
        const reader = res.body.getReader();
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            totalBytes += value.byteLength;
            if (totalBytes > maxBytes) {
              await reader.cancel();
              throw new SafeUrlError(
                'RESPONSE_TOO_LARGE',
                `Remote response exceeded the ${Math.round(maxBytes / 1024)} KB safety limit.`,
                413
              );
            }
            chunks.push(value);
          }
        }
      } else {
        const ab = await res.arrayBuffer();
        if (ab.byteLength > maxBytes) {
          throw new SafeUrlError('RESPONSE_TOO_LARGE', 'Remote response exceeded size limit.', 413);
        }
        chunks.push(new Uint8Array(ab));
      }
    } finally {
      clearTimeout(timer);
    }

    return {
      url: validated.toString(),
      status: res.status,
      contentType: (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase(),
      headers: res.headers,
      buffer: Buffer.concat(chunks.map((c) => Buffer.from(c))),
    };
  }

  throw new SafeUrlError('TOO_MANY_REDIRECTS', 'Too many redirects.', 502);
}

export function safeFetchImage(url: string) {
  return safeFetch(url, {
    timeoutMs: 7000,
    maxBytes: DEFAULT_REMOTE_IMAGE_MAX_BYTES,
    accept: 'image/avif,image/webp,image/png,image/jpeg,image/gif;q=0.9,*/*;q=0.5',
  });
}

export function detectImageMagicBytes(buf: Buffer): string | null {
  if (buf.length < 12) return null;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'image/png';
  }
  // GIF: GIF87a or GIF89a
  if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x38) return 'image/gif';
  // WebP: RIFF....WEBP
  if (
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  ) {
    return 'image/webp';
  }
  // AVIF / HEIC / HEIF ftyp container
  if (buf[4] === 0x66 && buf[5] === 0x74 && buf[6] === 0x79 && buf[7] === 0x70) {
    const brand = buf.subarray(8, 12).toString('ascii').toLowerCase();
    if (brand === 'avif' || brand === 'avis') return 'image/avif';
    if (brand === 'heic' || brand === 'heix' || brand === 'hevc' || brand === 'hevx') return 'image/heic';
    if (brand === 'heif' || brand === 'heim' || brand === 'heis' || brand === 'msf1') return 'image/heif';
    if (brand === 'mif1') return 'image/avif';
  }
  return null;
}

// Simple sliding-window in-memory rate limiter for Admin import routes
const rateBuckets = new Map<string, number[]>();

export function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const prev = (rateBuckets.get(key) || []).filter((t) => now - t < windowMs);
  if (prev.length >= maxRequests) {
    rateBuckets.set(key, prev);
    return false;
  }
  prev.push(now);
  rateBuckets.set(key, prev);
  return true;
}

export function sanitizeText(value: unknown, maxLen = 4000): string {
  return String(value ?? '')
    .replace(/\u0000/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function sanitizeMultilineText(value: unknown, maxLen = 8000): string {
  return String(value ?? '')
    .replace(/\u0000/g, '')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, maxLen);
}

export function isSafePublicUrl(url: string): boolean {
  try {
    const p = new URL(url);
    return p.protocol === 'http:' || p.protocol === 'https:';
  } catch {
    return false;
  }
}

export function isSafeImageUrl(url: string): boolean {
  const trimmed = String(url || '').trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('/api/media/') || trimmed.startsWith('/assets/')) return true;
  return isSafePublicUrl(trimmed);
}
