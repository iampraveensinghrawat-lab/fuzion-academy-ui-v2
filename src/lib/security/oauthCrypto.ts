import crypto from 'node:crypto';

export type OAuthProvider = 'google_meet' | 'zoom';

export interface OAuthStatePayload {
  userId: string;
  email: string;
  role: 'teacher' | 'admin';
  provider: OAuthProvider;
  nonce: string;
  exp: number;
}

const ENC_PREFIX = 'enc:v1:';
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000; // 10 minutes

const globalForOAuthCrypto = globalThis as unknown as {
  __fuzionOAuthEphemeralSecret?: string;
};

function getRawSigningSecret(): string | null {
  const dedicated = process.env.OAUTH_ENCRYPTION_KEY?.trim();
  if (dedicated) return dedicated;
  const sessionSecret = process.env.SESSION_SECRET?.trim();
  if (sessionSecret) return sessionSecret;
  if (process.env.NODE_ENV === 'production') {
    return null;
  }
  if (!globalForOAuthCrypto.__fuzionOAuthEphemeralSecret) {
    globalForOAuthCrypto.__fuzionOAuthEphemeralSecret = crypto.randomBytes(32).toString('hex');
  }
  return globalForOAuthCrypto.__fuzionOAuthEphemeralSecret;
}

function getDerivedAesKey(): Buffer | null {
  const raw = getRawSigningSecret();
  if (!raw) return null;
  return crypto.createHash('sha256').update(`fuzion-oauth-aes:${raw}`).digest();
}

function getStateSigningKey(): string | null {
  const raw = getRawSigningSecret();
  if (!raw) return null;
  return `fuzion-oauth-state:${raw}`;
}

/**
 * Encrypts sensitive strings (OAuth access/refresh tokens, teacher host_url)
 * using AES-256-GCM before storing in Postgres or private JSON storage.
 */
export function encryptSecret(plaintext: string): string {
  const key = getDerivedAesKey();
  if (!key) {
    throw new Error('OAUTH_ENCRYPTION_KEY or SESSION_SECRET is required in production.');
  }
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${ENC_PREFIX}${iv.toString('base64url')}:${authTag.toString('base64url')}:${encrypted.toString('base64url')}`;
}

/**
 * Decrypts values previously encrypted with encryptSecret().
 * Returns null if missing, malformed, or tampered.
 */
export function decryptSecret(value?: string | null): string | null {
  if (!value || typeof value !== 'string') return null;
  if (!value.startsWith(ENC_PREFIX)) {
    return null;
  }
  const key = getDerivedAesKey();
  if (!key) return null;

  const rest = value.slice(ENC_PREFIX.length);
  const parts = rest.split(':');
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
    return null;
  }

  try {
    const iv = Buffer.from(parts[0], 'base64url');
    const authTag = Buffer.from(parts[1], 'base64url');
    const ciphertext = Buffer.from(parts[2], 'base64url');
    if (iv.length !== 12 || authTag.length !== 16) return null;

    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return decrypted.toString('utf8');
  } catch {
    return null;
  }
}

export function createOAuthNonce(): string {
  return crypto.randomBytes(16).toString('base64url');
}

export function signOAuthState(
  input: Omit<OAuthStatePayload, 'exp'>,
  ttlMs: number = OAUTH_STATE_TTL_MS
): string {
  const key = getStateSigningKey();
  if (!key) {
    throw new Error('OAUTH_ENCRYPTION_KEY or SESSION_SECRET is required in production.');
  }
  const payload: OAuthStatePayload = {
    userId: input.userId,
    email: input.email,
    role: input.role,
    provider: input.provider,
    nonce: input.nonce,
    exp: Date.now() + ttlMs,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', key).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyOAuthState(token?: string | null): OAuthStatePayload | null {
  if (!token || typeof token !== 'string') return null;
  const key = getStateSigningKey();
  if (!key) return null;

  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  const [encoded, providedSig] = parts;

  try {
    const expected = crypto.createHmac('sha256', key).update(encoded).digest();
    const provided = Buffer.from(providedSig, 'base64url');
    if (expected.length !== provided.length || !crypto.timingSafeEqual(expected, provided)) {
      return null;
    }

    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as Partial<OAuthStatePayload>;

    if (
      !parsed ||
      typeof parsed.userId !== 'string' ||
      !parsed.userId ||
      typeof parsed.email !== 'string' ||
      !parsed.email ||
      (parsed.role !== 'teacher' && parsed.role !== 'admin') ||
      (parsed.provider !== 'google_meet' && parsed.provider !== 'zoom') ||
      typeof parsed.nonce !== 'string' ||
      parsed.nonce.length < 8 ||
      typeof parsed.exp !== 'number' ||
      !Number.isFinite(parsed.exp) ||
      parsed.exp <= Date.now()
    ) {
      return null;
    }

    return {
      userId: parsed.userId,
      email: parsed.email,
      role: parsed.role,
      provider: parsed.provider,
      nonce: parsed.nonce,
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

export function safeTimingEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function computeGoogleWebhookToken(channelId: string): string {
  const secret = process.env.GOOGLE_WEBHOOK_TOKEN?.trim() || getRawSigningSecret() || '';
  if (!secret) return '';
  return crypto.createHmac('sha256', secret).update(`google-watch:${channelId}`).digest('hex');
}

function isPrivateOrLocalHostname(hostname: string): boolean {
  const h = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !h ||
    h === 'localhost' ||
    h === '127.0.0.1' ||
    h === '0.0.0.0' ||
    h === '::1' ||
    h.endsWith('.local') ||
    h.endsWith('.localhost')
  ) {
    return true;
  }
  const ipv4Match = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])];
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 192 && b === 168) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 169 && b === 254) return true;
  }
  return false;
}

/**
 * Validates Zoom / Google Meet join or host URLs strictly as public HTTPS URLs.
 */
export function validateMeetingUrl(rawUrl: string): string | null {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048) return null;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    if (parsed.username || parsed.password) return null;
    if (isPrivateOrLocalHostname(parsed.hostname)) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}
