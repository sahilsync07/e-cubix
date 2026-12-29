import crypto from 'node:crypto';

const SESSION_TTL_SECONDS = 60 * 60 * 24 * 365; // 365 days (revoked instantly via tokenVersion)

function getRequiredSecret(name: 'AUTH_SESSION_SECRET' | 'DAILY_CODE_SECRET'): string {
  const val = process.env[name];
  if (val && val.length >= 16) return val;
  if (process.env.NODE_ENV === 'production') {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  // Stable dev-only fallback so `npm run dev` works before .env.local secrets are customized
  return `dev-only-insecure-${name}-please-set-in-env-local`;
}

export function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  return digits;
}

export function hashPin(pin: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(pin, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPin(pin: string, storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, expectedHex] = parts;
  const expected = Buffer.from(expectedHex, 'hex');
  const actual = crypto.scryptSync(pin, salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

/**
 * Returns YYYY-MM-DD in Asia/Kolkata (IST) so daily codes rotate at midnight IST.
 */
export function getIstDateString(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

/**
 * Deterministic 365-day rotating 6-digit access code computed strictly on the server.
 * Only Super Admin sees this code inside the Admin console.
 */
export function getDailyAccessCode(istDateStr: string = getIstDateString()): string {
  const secret = getRequiredSecret('DAILY_CODE_SECRET');
  const digest = crypto.createHmac('sha256', secret).update(`cubix-daily-2fa:${istDateStr}`).digest();
  const num = digest.readUInt32BE(0) % 900000 + 100000;
  return String(num);
}

export function getUpcomingDailyCodes(days = 7, baseDate: Date = new Date()): { date: string; code: string }[] {
  const list: { date: string; code: string }[] = [];
  for (let i = 0; i < days; i++) {
    const d = new Date(baseDate.getTime() + i * 86_400_000);
    const date = getIstDateString(d);
    list.push({ date, code: getDailyAccessCode(date) });
  }
  return list;
}

export function verifyDailyAccessCode(submittedCode: string, date: Date = new Date()): boolean {
  const expected = getDailyAccessCode(getIstDateString(date));
  const clean = submittedCode.trim();
  if (clean.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(clean, 'utf8'), Buffer.from(expected, 'utf8'));
}

export interface SessionPayload {
  uid: string;
  tv: number;
  exp: number;
}

export function signSessionToken(uid: string, tokenVersion: number, ttlSeconds = SESSION_TTL_SECONDS): string {
  const payload: SessionPayload = {
    uid,
    tv: tokenVersion,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getRequiredSecret('AUTH_SESSION_SECRET'))
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function extractBearerToken(authHeader: string | null): string | null {
  if (!authHeader) return null;
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

export function verifySessionToken(token: string | undefined | null): SessionPayload | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, providedSig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getRequiredSecret('AUTH_SESSION_SECRET'))
    .update(encoded)
    .digest('base64url');
  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed.uid || typeof parsed.tv !== 'number' || typeof parsed.exp !== 'number') return null;
    if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}
