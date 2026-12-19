/**
 * Fuzion Academy - Enterprise Security Rate Limiter
 * Provides tiered sliding-window IP rate limiting & per-account exponential backoff
 */

import { NextRequest, NextResponse } from 'next/server';

export type EndpointTier = 'auth' | 'public' | 'user';

interface WindowRecord {
  timestamps: number[];
}

interface AccountBackoffRecord {
  failures: number;
  lockUntil: number;
  lastAttempt: number;
}

// In-memory state with bounded size and periodic memory cleanup
const MAX_IP_STORE_SIZE = 10000;
const MAX_ACCOUNT_STORE_SIZE = 10000;
const ipStore = new Map<string, WindowRecord>();
const accountStore = new Map<string, AccountBackoffRecord>();

const IPV4_REGEX = /^(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$/;
const IPV6_REGEX = /^[0-9a-fA-F:]{2,45}$/;

function isValidIpAddress(candidate: string): boolean {
  if (!candidate || candidate.length > 45) return false;
  if (IPV4_REGEX.test(candidate)) return true;
  // Basic IPv6 structural check: must contain at least two colons and valid hex/colon characters
  if (candidate.includes(':') && IPV6_REGEX.test(candidate)) {
    const colonCount = (candidate.match(/:/g) || []).length;
    return colonCount >= 2 && colonCount <= 7 && !candidate.includes(':::');
  }
  return false;
}

function setBoundedEntry<K, V>(map: Map<K, V>, key: K, value: V, maxSize: number): void {
  if (map.has(key)) {
    map.delete(key);
  } else if (map.size >= maxSize) {
    const oldestKey = map.keys().next().value;
    if (oldestKey !== undefined) {
      map.delete(oldestKey);
    }
  }
  map.set(key, value);
}

/**
 * Canonicalizes account identifiers (emails lowercased, phone numbers stripped to canonical digits)
 * so formatting variations cannot bypass per-account backoff.
 */
export function normalizeAccountKey(accountIdentifier: string): string {
  const trimmed = accountIdentifier.trim().toLowerCase();
  if (!trimmed) return '';
  if (trimmed.includes('@')) {
    return trimmed;
  }
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length >= 7) {
    return `phone:${digits.length >= 10 ? digits.slice(-10) : digits}`;
  }
  return trimmed;
}

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  const n = Number.parseInt(raw || '', 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

// Configurable thresholds with environment variable overrides
export const RATE_LIMIT_CONFIG = {
  auth: {
    max: parsePositiveInt(process.env.RATE_LIMIT_AUTH_MAX, 30),
    windowMs: parsePositiveInt(process.env.RATE_LIMIT_AUTH_WINDOW_MS, 60000), // 1 minute
  },
  public: {
    max: parsePositiveInt(process.env.RATE_LIMIT_PUBLIC_MAX, 60),
    windowMs: parsePositiveInt(process.env.RATE_LIMIT_PUBLIC_WINDOW_MS, 60000),
  },
  user: {
    max: parsePositiveInt(process.env.RATE_LIMIT_USER_MAX, 120),
    windowMs: parsePositiveInt(process.env.RATE_LIMIT_USER_WINDOW_MS, 60000),
  },
  backoff: {
    baseSeconds: parsePositiveInt(process.env.AUTH_BACKOFF_BASE_SEC, 2),
    maxSeconds: parsePositiveInt(process.env.AUTH_BACKOFF_MAX_SEC, 60),
    graceAttempts: parsePositiveInt(process.env.AUTH_BACKOFF_GRACE, 3), // start backoff after 3 consecutive failures
  },
};

// Periodic garbage collection every 5 minutes to prevent memory leaks
if (typeof setInterval !== 'undefined') {
  setInterval(() => {
    const now = Date.now();
    for (const [key, record] of ipStore.entries()) {
      record.timestamps = record.timestamps.filter((ts) => now - ts < 300000);
      if (record.timestamps.length === 0) ipStore.delete(key);
    }
    for (const [key, record] of accountStore.entries()) {
      if (record.lockUntil < now && now - record.lastAttempt > 600000) {
        accountStore.delete(key);
      }
    }
  }, 300000);
}

/**
 * Extracts and validates client IP safely from standard proxy headers
 */
export function getClientIp(req: NextRequest | Request): string {
  const maybeNextReq = req as NextRequest & { ip?: string };
  if (typeof maybeNextReq.ip === 'string' && isValidIpAddress(maybeNextReq.ip.trim())) {
    return maybeNextReq.ip.trim();
  }

  const headers = req.headers;
  const vercelIp = headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim();
  if (vercelIp && isValidIpAddress(vercelIp)) {
    return vercelIp;
  }

  if (process.env.TRUST_CF_CONNECTING_IP === 'true') {
    const cfIp = headers.get('cf-connecting-ip')?.trim();
    if (cfIp && isValidIpAddress(cfIp)) {
      return cfIp;
    }
  }

  const forwarded = headers.get('x-forwarded-for');
  if (forwarded) {
    const parts = forwarded
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s && isValidIpAddress(s));
    // Prefer the rightmost proxy-appended client hop when behind a reverse proxy
    if (parts.length > 0) {
      return parts[parts.length - 1];
    }
  }

  const realIp = headers.get('x-real-ip')?.trim();
  if (realIp && isValidIpAddress(realIp)) {
    return realIp;
  }

  return '127.0.0.1';
}

/**
 * Sliding window IP-based rate limiting
 */
export function checkIpRateLimit(
  ip: string,
  tier: EndpointTier
): {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetSeconds: number;
  retryAfterSeconds: number;
} {
  const cfg = RATE_LIMIT_CONFIG[tier];
  const now = Date.now();
  const windowStart = now - cfg.windowMs;
  const safeIp = isValidIpAddress(ip) ? ip : 'invalid';
  const key = `${tier}:${safeIp}`;

  let record = ipStore.get(key);
  if (!record) {
    record = { timestamps: [] };
    setBoundedEntry(ipStore, key, record, MAX_IP_STORE_SIZE);
  } else {
    // Refresh insertion order for LRU-like eviction
    setBoundedEntry(ipStore, key, record, MAX_IP_STORE_SIZE);
  }

  // Filter timestamps within the current sliding window
  record.timestamps = record.timestamps.filter((t) => t > windowStart);

  const resetSeconds = Math.ceil(cfg.windowMs / 1000);

  if (record.timestamps.length >= cfg.max) {
    const oldestTimestamp = record.timestamps[0] || now;
    const retryAfterMs = oldestTimestamp + cfg.windowMs - now;
    const retryAfterSeconds = Math.max(1, Math.ceil(retryAfterMs / 1000));

    return {
      allowed: false,
      limit: cfg.max,
      remaining: 0,
      resetSeconds,
      retryAfterSeconds,
    };
  }

  record.timestamps.push(now);
  const remaining = Math.max(0, cfg.max - record.timestamps.length);

  return {
    allowed: true,
    limit: cfg.max,
    remaining,
    resetSeconds,
    retryAfterSeconds: 0,
  };
}

/**
 * Account-based exponential backoff checker
 * Prevents credential stuffing against specific accounts without hard lockouts
 */
export function checkAccountBackoff(accountIdentifier: string): {
  allowed: boolean;
  retryAfterSeconds: number;
  consecutiveFailures: number;
} {
  const normalized = normalizeAccountKey(accountIdentifier || '');
  if (!normalized) {
    return { allowed: true, retryAfterSeconds: 0, consecutiveFailures: 0 };
  }

  const record = accountStore.get(normalized);
  const now = Date.now();

  if (!record) {
    return { allowed: true, retryAfterSeconds: 0, consecutiveFailures: 0 };
  }

  if (record.lockUntil > now) {
    const retryAfterSeconds = Math.max(1, Math.ceil((record.lockUntil - now) / 1000));
    return {
      allowed: false,
      retryAfterSeconds,
      consecutiveFailures: record.failures,
    };
  }

  return {
    allowed: true,
    retryAfterSeconds: 0,
    consecutiveFailures: record.failures,
  };
}

/**
 * Records outcome of authentication attempt to update exponential backoff
 */
export function recordAuthAttempt(accountIdentifier: string, success: boolean): void {
  const normalized = normalizeAccountKey(accountIdentifier || '');
  if (!normalized) return;

  const now = Date.now();

  if (success) {
    accountStore.delete(normalized);
    return;
  }

  const current = accountStore.get(normalized) || {
    failures: 0,
    lockUntil: 0,
    lastAttempt: now,
  };

  current.failures += 1;
  current.lastAttempt = now;

  // Apply exponential backoff after grace attempts
  if (current.failures >= RATE_LIMIT_CONFIG.backoff.graceAttempts) {
    const exp = current.failures - RATE_LIMIT_CONFIG.backoff.graceAttempts;
    const backoffSeconds = Math.min(
      RATE_LIMIT_CONFIG.backoff.baseSeconds * Math.pow(2, exp),
      RATE_LIMIT_CONFIG.backoff.maxSeconds
    );
    current.lockUntil = now + backoffSeconds * 1000;
  }

  setBoundedEntry(accountStore, normalized, current, MAX_ACCOUNT_STORE_SIZE);
}

/**
 * Shared Postgres-backed distributed rate limiter (Edge & Node compatible).
 * Calls `public.check_rate_limit` via Supabase REST RPC with an 800ms timeout
 * and gracefully reports `{ ok: false }` so callers can fall back to local memory.
 */
export async function checkSharedRateLimit(
  bucketKey: string,
  maxHits: number,
  windowSeconds: number
): Promise<
  | { ok: true; allowed: boolean; currentHits: number; retryAfterSeconds: number }
  | { ok: false }
> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/+$/, '');
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!supabaseUrl || !serviceRoleKey) {
    return { ok: false };
  }

  try {
    const res = await fetch(`${supabaseUrl}/rest/v1/rpc/check_rate_limit`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
      },
      body: JSON.stringify({
        p_bucket_key: bucketKey,
        p_max_hits: maxHits,
        p_window_seconds: windowSeconds,
      }),
      signal: AbortSignal.timeout(800),
      cache: 'no-store',
    });

    if (!res.ok) {
      return { ok: false };
    }

    const rows = (await res.json()) as Array<{
      allowed?: boolean;
      current_hits?: number;
      retry_after_seconds?: number;
    }>;
    const row = Array.isArray(rows) ? rows[0] : undefined;
    if (!row || typeof row.allowed !== 'boolean') {
      return { ok: false };
    }

    return {
      ok: true,
      allowed: row.allowed,
      currentHits: typeof row.current_hits === 'number' ? row.current_hits : 0,
      retryAfterSeconds:
        typeof row.retry_after_seconds === 'number' && row.retry_after_seconds > 0
          ? row.retry_after_seconds
          : 60,
    };
  } catch {
    return { ok: false };
  }
}

/**
 * Standard HTTP Rate Limit Response Generator
 */
export function createRateLimitResponse(
  message: string,
  limit: number,
  remaining: number,
  resetSeconds: number,
  retryAfterSeconds: number
): NextResponse {
  return new NextResponse(
    JSON.stringify({
      error: message,
      retryAfterSeconds,
      rateLimited: true,
    }),
    {
      status: 429,
      headers: {
        'Content-Type': 'application/json',
        'Retry-After': String(retryAfterSeconds),
        'X-RateLimit-Limit': String(limit),
        'X-RateLimit-Remaining': String(remaining),
        'X-RateLimit-Reset': String(resetSeconds),
      },
    }
  );
}
