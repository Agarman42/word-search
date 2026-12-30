const encoder = new TextEncoder();

export function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i += 1) {
    mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return mismatch === 0;
}

export async function hmacSha256Hex(secret: string, payload: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(payload));
  return bufferToHex(signature);
}

export async function sha256Hex(payload: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(payload));
  return bufferToHex(digest);
}

export function randomToken(bytes = 32): string {
  const buffer = new Uint8Array(bytes);
  crypto.getRandomValues(buffer);
  return bufferToHex(buffer.buffer);
}

export function bufferToHex(buffer: ArrayBuffer): string {
  return [...new Uint8Array(buffer)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isPlausibleEmail(email: string): boolean {
  const normalized = normalizeEmail(email);
  return normalized.length >= 3 && normalized.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized);
}

export async function hashEmail(email: string, pepper: string): Promise<string> {
  return hmacSha256Hex(pepper, normalizeEmail(email));
}

export interface StripeSignatureParts {
  timestamp: number;
  signatures: string[];
}

export function parseStripeSignatureHeader(header: string | null): StripeSignatureParts | null {
  if (!header) return null;
  const timestampMatch = /(?:^|,)t=(\d+)/.exec(header);
  if (!timestampMatch) return null;
  const signatures = [...header.matchAll(/(?:^|,)v1=([0-9a-f]+)/gi)].map((match) => match[1].toLowerCase());
  if (signatures.length === 0) return null;
  return { timestamp: Number(timestampMatch[1]), signatures };
}

export async function signStripePayload(
  secret: string,
  payload: string,
  timestamp: number,
): Promise<string> {
  const digest = await hmacSha256Hex(secret, `${timestamp}.${payload}`);
  return `t=${timestamp},v1=${digest}`;
}

export async function verifyStripeSignature(input: {
  secret: string;
  payload: string;
  header: string | null;
  nowMs: number;
  toleranceSec?: number;
}): Promise<{ ok: true } | { ok: false; reason: 'missing' | 'forged' | 'replayed' }> {
  const parsed = parseStripeSignatureHeader(input.header);
  if (!parsed) return { ok: false, reason: 'missing' };
  const tolerance = input.toleranceSec ?? 300;
  const nowSec = Math.floor(input.nowMs / 1000);
  if (!Number.isFinite(parsed.timestamp) || Math.abs(nowSec - parsed.timestamp) > tolerance) {
    return { ok: false, reason: 'replayed' };
  }
  const expected = await hmacSha256Hex(input.secret, `${parsed.timestamp}.${input.payload}`);
  const matched = parsed.signatures.some((signature) => timingSafeEqual(signature, expected));
  return matched ? { ok: true } : { ok: false, reason: 'forged' };
}

export async function signEntitlementToken(
  secret: string,
  payload: { receiptId: string; issuedAt: number; expiresAt: number; originAt: number },
): Promise<string> {
  const body = base64UrlEncode(
    JSON.stringify({
      rid: payload.receiptId,
      iat: payload.issuedAt,
      exp: payload.expiresAt,
      orig: payload.originAt,
      v: 3,
    }),
  );
  const signature = await hmacSha256Hex(secret, body);
  return `${body}.${signature}`;
}

export async function readEntitlementToken(
  secret: string,
  token: string,
): Promise<{ receiptId: string; issuedAt: number; expiresAt: number; originAt: number } | null> {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, signature] = parts;
  const expected = await hmacSha256Hex(secret, body);
  if (!timingSafeEqual(signature, expected)) return null;
  try {
    const parsed = JSON.parse(base64UrlDecode(body)) as {
      rid?: unknown;
      iat?: unknown;
      exp?: unknown;
      orig?: unknown;
      v?: unknown;
    };
    if (
      parsed.v !== 3 ||
      typeof parsed.rid !== 'string' ||
      typeof parsed.iat !== 'number' ||
      typeof parsed.exp !== 'number' ||
      typeof parsed.orig !== 'number'
    ) {
      return null;
    }
    return {
      receiptId: parsed.rid,
      issuedAt: parsed.iat,
      expiresAt: parsed.exp,
      originAt: parsed.orig,
    };
  } catch {
    return null;
  }
}

function base64UrlEncode(value: string): string {
  const bytes = encoder.encode(value);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlDecode(value: string): string {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((value.length + 3) % 4);
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export function isLiveStripeKey(key: string | undefined): boolean {
  if (!key) return false;
  return /^(sk|rk)_live_/.test(key);
}

export function isTestStripeKey(key: string | undefined): boolean {
  if (!key) return false;
  return /^(sk|rk)_test_/.test(key);
}
