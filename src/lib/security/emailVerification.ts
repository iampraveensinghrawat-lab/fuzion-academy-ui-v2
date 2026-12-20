import crypto from 'node:crypto';
import dns from 'node:dns';
import { isSupabaseServerConfigured } from '@/lib/supabaseServer';
import { readPrivateJson, writePrivateJson } from '@/lib/security/privateStorage';

const STRICT_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const OTP_STORAGE_PATH = 'system/fuzion-email-otps.json';
const OTP_TTL_MS = 10 * 60 * 1000; // 10 minutes
const OTP_COOLDOWN_MS = 30 * 1000; // 30 seconds resend cooldown
const OTP_MAX_ATTEMPTS = 5;
const VERIFIED_TOKEN_TTL_MS = 30 * 60 * 1000; // 30 minutes to finish submitting signup form

const BLOCKED_EMAIL_DOMAINS = new Set([
  'example.com',
  'example.org',
  'example.net',
  'test.com',
  'localhost',
  'mailinator.com',
  'tempmail.com',
  'guerrillamail.com',
  '10minutemail.com',
  'yopmail.com',
  'trashmail.com',
  'sharklasers.com',
  'throwawaymail.com',
  'dispostable.com',
]);

interface StoredOtpChallenge {
  email: string;
  otpHash: string;
  salt: string;
  attempts: number;
  maxAttempts: number;
  sentAt: number;
  expiresAt: number;
}

interface VerifiedTokenPayload {
  email: string;
  purpose: 'signup_email_verified';
  nonce: string;
  exp: number;
}

const globalForOtp = globalThis as unknown as {
  __fuzionOtpEphemeralSecret?: string;
  __fuzionEmailOtpCache?: Record<string, StoredOtpChallenge>;
  __fuzionEmailOtpLock?: Promise<void>;
};

function getOtpSecret(): string | null {
  const configured = process.env.SESSION_SECRET?.trim();
  if (configured) return configured;
  if (process.env.NODE_ENV === 'production') {
    return null;
  }
  if (!globalForOtp.__fuzionOtpEphemeralSecret) {
    globalForOtp.__fuzionOtpEphemeralSecret = crypto.randomBytes(32).toString('hex');
  }
  return globalForOtp.__fuzionOtpEphemeralSecret;
}

function hashOtp(salt: string, email: string, code: string, secret: string): string {
  return crypto
    .createHmac('sha256', `fuzion-email-otp:${secret}`)
    .update(`${salt}:${email.trim().toLowerCase()}:${code.trim()}`)
    .digest('hex');
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      const err = new Error('DNS lookup timeout') as Error & { code?: string };
      err.code = 'ETIMEOUT';
      reject(err);
    }, timeoutMs);
    promise
      .then((val) => {
        clearTimeout(timer);
        resolve(val);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

/**
 * Validates strict email format, blocks fake/disposable domains, and checks
 * DNS MX (with RFC 5321 A-record fallback) so dead/typo'd domains fail early.
 */
export async function validateDeliverableEmail(
  rawEmail: string
): Promise<{ valid: true; email: string } | { valid: false; error: string }> {
  const email = typeof rawEmail === 'string' ? rawEmail.trim().toLowerCase() : '';
  if (!email || email.length > 120 || !STRICT_EMAIL_RE.test(email)) {
    return { valid: false, error: 'Please enter a valid email address.' };
  }

  const atIdx = email.lastIndexOf('@');
  const domain = atIdx >= 0 ? email.slice(atIdx + 1) : '';
  if (!domain || BLOCKED_EMAIL_DOMAINS.has(domain)) {
    return {
      valid: false,
      error: 'Please use a real, permanent email address (disposable or test domains are not allowed).',
    };
  }

  try {
    const mxRecords = await withTimeout(dns.promises.resolveMx(domain), 3000);
    if (Array.isArray(mxRecords) && mxRecords.length > 0) {
      return { valid: true, email };
    }
    return {
      valid: false,
      error: `The email domain "${domain}" cannot receive emails. Please check for typos.`,
    };
  } catch (err: any) {
    const code = err?.code || '';
    if (code === 'ENODATA' || code === 'ENOTIMP') {
      try {
        const aRecords = await withTimeout(dns.promises.resolve4(domain), 2500);
        if (Array.isArray(aRecords) && aRecords.length > 0) {
          return { valid: true, email };
        }
        return {
          valid: false,
          error: `The email domain "${domain}" cannot receive emails. Please check for typos.`,
        };
      } catch (aErr: any) {
        const aCode = aErr?.code || '';
        if (aCode === 'ENOTFOUND' || aCode === 'ENODATA') {
          return {
            valid: false,
            error: `The email domain "${domain}" does not exist. Please check for typos.`,
          };
        }
        return { valid: true, email };
      }
    }

    if (code === 'ENOTFOUND' || code === 'EINVAL' || code === 'EBADNAME') {
      return {
        valid: false,
        error: `The email domain "${domain}" does not exist. Please check for typos.`,
      };
    }

    // On transient DNS timeouts (ETIMEOUT / EAI_AGAIN), allow OTP delivery to verify real inbox
    return { valid: true, email };
  }
}

async function withOtpLock<T>(fn: () => Promise<T>): Promise<T> {
  const prev = globalForOtp.__fuzionEmailOtpLock ?? Promise.resolve();
  let release!: () => void;
  const next = new Promise<void>((resolve) => {
    release = resolve;
  });
  globalForOtp.__fuzionEmailOtpLock = prev.then(() => next);
  await prev;
  try {
    return await fn();
  } finally {
    release();
  }
}

async function readOtpMap(): Promise<Record<string, StoredOtpChallenge>> {
  const now = Date.now();
  if (isSupabaseServerConfigured) {
    const res = await readPrivateJson<{ challenges?: Record<string, StoredOtpChallenge> }>(
      OTP_STORAGE_PATH
    );
    if (res.ok && res.data?.challenges && typeof res.data.challenges === 'object') {
      const pruned: Record<string, StoredOtpChallenge> = {};
      for (const [k, v] of Object.entries(res.data.challenges)) {
        if (v && typeof v.expiresAt === 'number' && v.expiresAt > now) {
          pruned[k] = v;
        }
      }
      globalForOtp.__fuzionEmailOtpCache = pruned;
      return pruned;
    }
    if (!res.ok && res.notFound) {
      return {};
    }
  }
  const cache = globalForOtp.__fuzionEmailOtpCache ?? {};
  const pruned: Record<string, StoredOtpChallenge> = {};
  for (const [k, v] of Object.entries(cache)) {
    if (v && typeof v.expiresAt === 'number' && v.expiresAt > now) {
      pruned[k] = v;
    }
  }
  globalForOtp.__fuzionEmailOtpCache = pruned;
  return pruned;
}

async function writeOtpMap(map: Record<string, StoredOtpChallenge>): Promise<void> {
  const now = Date.now();
  const pruned: Record<string, StoredOtpChallenge> = {};
  for (const [k, v] of Object.entries(map)) {
    if (v && typeof v.expiresAt === 'number' && v.expiresAt > now) {
      pruned[k] = v;
    }
  }
  globalForOtp.__fuzionEmailOtpCache = pruned;
  if (isSupabaseServerConfigured) {
    await writePrivateJson(OTP_STORAGE_PATH, { challenges: pruned });
  }
}

export async function createEmailOtpChallenge(
  rawEmail: string
): Promise<
  | { ok: true; email: string; otpCode: string; expiresInSeconds: number; cooldownSeconds: number }
  | { ok: false; retryAfterSeconds: number; error: string }
> {
  const secret = getOtpSecret();
  if (!secret) {
    throw new Error('SESSION_SECRET is required in production.');
  }
  const email = rawEmail.trim().toLowerCase();

  return withOtpLock(async () => {
    const map = await readOtpMap();
    const now = Date.now();
    const existing = map[email];
    if (existing && now - existing.sentAt < OTP_COOLDOWN_MS) {
      const waitSec = Math.max(1, Math.ceil((OTP_COOLDOWN_MS - (now - existing.sentAt)) / 1000));
      return {
        ok: false as const,
        retryAfterSeconds: waitSec,
        error: `Please wait ${waitSec}s before requesting a new verification code.`,
      };
    }

    const otpCode = String(crypto.randomInt(100000, 1000000));
    const salt = crypto.randomBytes(16).toString('hex');
    map[email] = {
      email,
      otpHash: hashOtp(salt, email, otpCode, secret),
      salt,
      attempts: 0,
      maxAttempts: OTP_MAX_ATTEMPTS,
      sentAt: now,
      expiresAt: now + OTP_TTL_MS,
    };

    await writeOtpMap(map);
    return {
      ok: true as const,
      email,
      otpCode,
      expiresInSeconds: Math.floor(OTP_TTL_MS / 1000),
      cooldownSeconds: Math.floor(OTP_COOLDOWN_MS / 1000),
    };
  });
}

export function signEmailVerificationToken(email: string): string {
  const secret = getOtpSecret();
  if (!secret) {
    throw new Error('SESSION_SECRET is required in production.');
  }
  const payload: VerifiedTokenPayload = {
    email: email.trim().toLowerCase(),
    purpose: 'signup_email_verified',
    nonce: crypto.randomBytes(12).toString('base64url'),
    exp: Date.now() + VERIFIED_TOKEN_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', `fuzion-email-verified:${secret}`)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyEmailVerificationToken(token: unknown, expectedEmail: string): boolean {
  if (typeof token !== 'string' || !token) return false;
  const secret = getOtpSecret();
  if (!secret) return false;

  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return false;
  const [encoded, providedSig] = parts;

  try {
    const expectedSig = crypto
      .createHmac('sha256', `fuzion-email-verified:${secret}`)
      .update(encoded)
      .digest();
    const providedBuf = Buffer.from(providedSig, 'base64url');
    if (expectedSig.length !== providedBuf.length || !crypto.timingSafeEqual(expectedSig, providedBuf)) {
      return false;
    }

    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as Partial<VerifiedTokenPayload>;

    return Boolean(
      parsed &&
        parsed.purpose === 'signup_email_verified' &&
        typeof parsed.email === 'string' &&
        parsed.email.trim().toLowerCase() === expectedEmail.trim().toLowerCase() &&
        typeof parsed.exp === 'number' &&
        Number.isFinite(parsed.exp) &&
        parsed.exp > Date.now()
    );
  } catch {
    return false;
  }
}

export async function verifyEmailOtpChallenge(
  rawEmail: string,
  rawCode: string
): Promise<
  | { ok: true; verifiedEmail: string; verificationToken: string }
  | { ok: false; error: string }
> {
  const secret = getOtpSecret();
  if (!secret) {
    throw new Error('SESSION_SECRET is required in production.');
  }
  const email = rawEmail.trim().toLowerCase();
  const code = typeof rawCode === 'string' ? rawCode.replace(/\s+/g, '') : '';

  if (!/^\d{6}$/.test(code)) {
    return { ok: false, error: 'Please enter the 6-digit numeric code sent to your email.' };
  }

  return withOtpLock(async () => {
    const map = await readOtpMap();
    const challenge = map[email];
    const now = Date.now();

    if (!challenge || challenge.expiresAt <= now) {
      if (challenge) {
        delete map[email];
        await writeOtpMap(map);
      }
      return {
        ok: false as const,
        error: 'Verification code expired or not found. Please click "Send Code" to request a new one.',
      };
    }

    if (challenge.attempts >= challenge.maxAttempts) {
      delete map[email];
      await writeOtpMap(map);
      return {
        ok: false as const,
        error: 'Too many incorrect attempts. Please request a new verification code.',
      };
    }

    const expectedHash = Buffer.from(challenge.otpHash, 'hex');
    const providedHash = Buffer.from(hashOtp(challenge.salt, email, code, secret), 'hex');

    if (
      expectedHash.length !== providedHash.length ||
      !crypto.timingSafeEqual(expectedHash, providedHash)
    ) {
      const nextAttempts = challenge.attempts + 1;
      const remaining = challenge.maxAttempts - nextAttempts;
      if (remaining <= 0) {
        delete map[email];
        await writeOtpMap(map);
        return {
          ok: false as const,
          error: 'Too many incorrect attempts. Please request a new verification code.',
        };
      }
      map[email] = { ...challenge, attempts: nextAttempts };
      await writeOtpMap(map);
      return {
        ok: false as const,
        error: `Incorrect code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`,
      };
    }

    // Single-use: remove challenge and issue signed 30-minute signup token
    delete map[email];
    await writeOtpMap(map);
    return {
      ok: true as const,
      verifiedEmail: email,
      verificationToken: signEmailVerificationToken(email),
    };
  });
}
