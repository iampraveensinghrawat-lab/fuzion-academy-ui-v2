import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { validateLoginInput } from '@/lib/security/validator';
import {
  checkAccountBackoff,
  checkSharedRateLimit,
  normalizeAccountKey,
  recordAuthAttempt,
} from '@/lib/security/rateLimit';
import { safeErrorResponse } from '@/lib/security/errorHandler';
import { SESSION_COOKIE_NAME, signSessionToken } from '@/lib/security/session';
import { getCloudRegistry, sanitizeUserRecord, SyncedUserRecord } from '@/lib/serverSyncRegistry';
import { verifyPasswordHash } from '@/lib/security/password';
import { isSupabaseServerConfigured, supabaseServer } from '@/lib/supabaseServer';
import { DEFAULT_ACADEMY_ID, resolveAcademyBySlugOrId } from '@/lib/tenantContext';
import {
  checkAcademyAccessById,
  formatAcademyBlockMessage,
} from '@/lib/academyAccessGuard';

const INVALID_CREDENTIALS_MSG = 'Invalid email/mobile or password.';
const DUMMY_LOGIN_HASH =
  'scrypt$00000000000000000000000000000000$' + '0'.repeat(128);

function matchesIdentifier(
  candidate: { email?: string | null; mobile?: string | null; phone?: string | null },
  emailOrMobile: string
): boolean {
  const normalized = emailOrMobile.trim().toLowerCase();
  const digits = emailOrMobile.replace(/\D/g, '');

  if (candidate.email && candidate.email.trim().toLowerCase() === normalized) {
    return true;
  }
  if (candidate.mobile && candidate.mobile.trim().toLowerCase() === normalized) {
    return true;
  }
  if (digits.length >= 7) {
    if (candidate.mobile && candidate.mobile.replace(/\D/g, '') === digits) {
      return true;
    }
    if (candidate.phone && candidate.phone.replace(/\D/g, '') === digits) {
      return true;
    }
  }
  return false;
}

function timingSafePasswordEqual(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const hashB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function resolveAccountUuid(id: string | undefined, email: string): string {
  const trimmed = id?.trim() || '';
  if (UUID_RE.test(trimmed)) return trimmed.toLowerCase();
  const hex = crypto
    .createHash('sha256')
    .update(`fuzion-user:${email.trim().toLowerCase()}`)
    .digest('hex')
    .slice(0, 32);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

async function ensureActiveSqlAccountForLogin(user: SyncedUserRecord): Promise<{
  userId: string;
  sessionVersion: number;
}> {
  const fallbackSv =
    typeof user.sessionVersion === 'number' &&
    Number.isFinite(user.sessionVersion) &&
    user.sessionVersion > 0
      ? user.sessionVersion
      : 1;
  const normalizedEmail = user.email.trim().toLowerCase();
  const candidateId = resolveAccountUuid(user.id, normalizedEmail);

  if (!isSupabaseServerConfigured) {
    return { userId: user.id || candidateId, sessionVersion: fallbackSv };
  }

  try {
    const { data: existingRows, error: lookupErr } = await supabaseServer
      .from('user_accounts')
      .select('id, status, session_version')
      .ilike('email', normalizedEmail)
      .limit(1);

    if (!lookupErr && Array.isArray(existingRows) && existingRows.length > 0) {
      const existing = existingRows[0];
      const existingId = String(existing.id || candidateId);
      const existingSv =
        typeof existing.session_version === 'number' &&
        Number.isFinite(existing.session_version) &&
        existing.session_version > 0
          ? existing.session_version
          : fallbackSv;

      if ((existing.status || '').trim().toLowerCase() !== 'active') {
        await supabaseServer
          .from('user_accounts')
          .update({ status: 'active' })
          .eq('id', existingId);
      }

      return { userId: existingId, sessionVersion: existingSv };
    }

    const baseUpsertRow = {
      id: candidateId,
      full_name: user.name || normalizedEmail.split('@')[0],
      email: normalizedEmail,
      mobile: user.mobile || user.phone || null,
      password_hash: user.passwordHash || '',
      role: user.role,
      status: 'active',
      avatar_url: user.avatar || null,
      session_version: fallbackSv,
    };

    let { data: upsertedRows, error: upsertErr } = await supabaseServer
      .from('user_accounts')
      .upsert([{ ...baseUpsertRow, academy_id: user.academyId || DEFAULT_ACADEMY_ID }], {
        onConflict: 'email',
      })
      .select('id, session_version')
      .limit(1);

    if (upsertErr && upsertErr.message?.toLowerCase().includes('academy_id')) {
      const retry = await supabaseServer
        .from('user_accounts')
        .upsert([baseUpsertRow], { onConflict: 'email' })
        .select('id, session_version')
        .limit(1);
      upsertedRows = retry.data;
      upsertErr = retry.error;
    }

    if (!upsertErr && Array.isArray(upsertedRows) && upsertedRows.length > 0) {
      const row = upsertedRows[0];
      const sv =
        typeof row.session_version === 'number' &&
        Number.isFinite(row.session_version) &&
        row.session_version > 0
          ? row.session_version
          : fallbackSv;
      return { userId: String(row.id || candidateId), sessionVersion: sv };
    }
  } catch (err: any) {
    console.warn('[auth/login] SQL account sync notice:', err?.message || err);
  }

  return { userId: user.id || candidateId, sessionVersion: fallbackSv };
}

async function findUserAccount(
  emailOrMobile: string,
  role: SyncedUserRecord['role']
): Promise<SyncedUserRecord | null> {
  const registry = await getCloudRegistry(true);
  const fromRegistry = registry.users.find(
    (u) => u.role === role && matchesIdentifier(u, emailOrMobile)
  );
  if (fromRegistry) {
    const resolved = await resolveAcademyBySlugOrId({
      academyId: fromRegistry.academyId,
      academySlug: fromRegistry.academySlug,
    });
    return {
      ...fromRegistry,
      academyId: resolved.academyId,
      academySlug: resolved.academySlug,
    };
  }

  if (!isSupabaseServerConfigured) {
    return null;
  }

  try {
    let { data: userAccounts, error: uaError } = await supabaseServer
      .from('user_accounts')
      .select('id, full_name, email, mobile, role, status, avatar_url, password_hash, session_version, academy_id')
      .eq('role', role);

    if (uaError && uaError.message?.toLowerCase().includes('academy_id')) {
      const retry = await supabaseServer
        .from('user_accounts')
        .select('id, full_name, email, mobile, role, status, avatar_url, password_hash, session_version')
        .eq('role', role);
      userAccounts = retry.data as typeof userAccounts;
      uaError = retry.error;
    }

    if (!uaError && Array.isArray(userAccounts)) {
      const matched = userAccounts.find((row: any) => matchesIdentifier(row, emailOrMobile));
      if (matched) {
        const resolved = await resolveAcademyBySlugOrId({
          academyId: matched.academy_id || null,
        });
        return {
          id: String(matched.id),
          name: matched.full_name || matched.email,
          email: String(matched.email).trim().toLowerCase(),
          mobile: matched.mobile ?? undefined,
          phone: matched.mobile ?? undefined,
          role: matched.role,
          status: matched.status || 'active',
          avatar: matched.avatar_url ?? undefined,
          passwordHash: matched.password_hash || undefined,
          academyId: resolved.academyId,
          academySlug: resolved.academySlug,
          sessionVersion:
            typeof matched.session_version === 'number' && Number.isFinite(matched.session_version)
              ? matched.session_version
              : 1,
        };
      }
    }
  } catch {
    // Table may not exist; ignore and continue fallback
  }

  if (role === 'student') {
    try {
      const { data: students, error: stError } = await supabaseServer
        .from('students')
        .select('id, name, email, mobile, phone, batch, cefr_level, xp, attendance_rate, status, password_hash');

      if (!stError && Array.isArray(students)) {
        const matched = students.find((row: any) => matchesIdentifier(row, emailOrMobile));
        if (matched) {
          return {
            id: String(matched.id),
            name: matched.name || matched.email,
            email: String(matched.email).trim().toLowerCase(),
            mobile: matched.mobile ?? undefined,
            phone: matched.phone ?? undefined,
            role: 'student',
            batch: matched.batch || undefined,
            cefrLevel: matched.cefr_level || undefined,
            xp: typeof matched.xp === 'number' ? matched.xp : undefined,
            attendanceRate: typeof matched.attendance_rate === 'number' ? matched.attendance_rate : undefined,
            status: matched.status || 'active',
            passwordHash: matched.password_hash || undefined,
            sessionVersion: 1,
          };
        }
      }
    } catch {
      // Table may not exist; ignore
    }
  }

  return null;
}

export async function POST(req: Request) {
  try {
    let body: any;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { error: 'Invalid JSON request payload' },
        { status: 400 }
      );
    }

    // 1. Strict Schema Input Validation
    const validation = validateLoginInput(body);
    if (!validation.success || !validation.data) {
      return NextResponse.json(
        { error: 'Invalid input format', details: validation.errors },
        { status: 400 }
      );
    }

    const { emailOrMobile, password, role } = validation.data;
    const requestedSlug =
      typeof body.academySlug === 'string' ? body.academySlug.trim().toLowerCase() : '';
    const backoffKey = normalizeAccountKey(emailOrMobile);

    // 2. Distributed + Local Per-Account Backoff Protection
    const sharedLimit = await checkSharedRateLimit(`login-acct:${backoffKey}`, 10, 900);
    if (sharedLimit.ok && !sharedLimit.allowed) {
      return NextResponse.json(
        {
          error: `Too many consecutive failed attempts. Please wait ${sharedLimit.retryAfterSeconds}s before retrying.`,
          retryAfterSeconds: sharedLimit.retryAfterSeconds,
          rateLimited: true,
        },
        {
          status: 429,
          headers: {
            'Retry-After': String(sharedLimit.retryAfterSeconds),
          },
        }
      );
    }

    const backoffCheck = checkAccountBackoff(backoffKey);
    if (!backoffCheck.allowed) {
      return NextResponse.json(
        {
          error: `Too many consecutive failed attempts. Please wait ${backoffCheck.retryAfterSeconds}s before retrying.`,
          retryAfterSeconds: backoffCheck.retryAfterSeconds,
          rateLimited: true,
        },
        {
          status: 429,
          headers: {
            'Retry-After': String(backoffCheck.retryAfterSeconds),
          },
        }
      );
    }

    // 3. Credential Verification Check (Password length / auth credentials)
    if (password.length < 6 || password.length > 128) {
      recordAuthAttempt(backoffKey, false);
      return NextResponse.json(
        { error: 'Invalid credentials. Password must be between 6 and 128 characters.' },
        { status: 401 }
      );
    }

    // 4. Account Lookup & Role Verification (constant-time on missing account)
    const matchedUser = await findUserAccount(emailOrMobile, role);
    if (!matchedUser) {
      verifyPasswordHash(password, DUMMY_LOGIN_HASH);
      recordAuthAttempt(backoffKey, false);
      return NextResponse.json(
        { error: INVALID_CREDENTIALS_MSG },
        { status: 401 }
      );
    }

    // 5. Server-side Password Verification BEFORE checking status (prevents pre-auth status enumeration)
    if (matchedUser.passwordHash) {
      if (!verifyPasswordHash(password, matchedUser.passwordHash)) {
        recordAuthAttempt(backoffKey, false);
        return NextResponse.json(
          { error: INVALID_CREDENTIALS_MSG },
          { status: 401 }
        );
      }
    } else if (role === 'admin') {
      const expectedAdminPassword = process.env.ADMIN_PASSWORD?.trim();
      if (!expectedAdminPassword || !timingSafePasswordEqual(password, expectedAdminPassword)) {
        recordAuthAttempt(backoffKey, false);
        return NextResponse.json(
          { error: INVALID_CREDENTIALS_MSG },
          { status: 401 }
        );
      }
    } else {
      verifyPasswordHash(password, DUMMY_LOGIN_HASH);
      recordAuthAttempt(backoffKey, false);
      return NextResponse.json(
        { error: INVALID_CREDENTIALS_MSG },
        { status: 401 }
      );
    }

    // 6. Status verification after password succeeds
    const statusLower = (matchedUser.status || '').trim().toLowerCase();
    if (statusLower === 'pending_approval') {
      return NextResponse.json(
        { error: 'Your account is pending administrator approval.' },
        { status: 403 }
      );
    }
    if (statusLower !== 'active') {
      return NextResponse.json(
        { error: 'Your account is currently disabled or inactive. Please contact an administrator.' },
        { status: 403 }
      );
    }

    const resolvedAcademy = await resolveAcademyBySlugOrId({
      academyId: matchedUser.academyId,
      academySlug: matchedUser.academySlug,
    });

    if (requestedSlug) {
      const requestedAcademy = await resolveAcademyBySlugOrId({
        academySlug: requestedSlug,
      });
      if (requestedAcademy.academyId !== resolvedAcademy.academyId) {
        return NextResponse.json(
          {
            error:
              'This account belongs to a different coaching center. Please sign in through your academy portal.',
            code: 'WRONG_ACADEMY',
            actualAcademySlug: resolvedAcademy.academySlug,
          },
          { status: 403 }
        );
      }
    }

    const academyAccess = await checkAcademyAccessById(resolvedAcademy.academyId);
    if (!academyAccess.allowed) {
      return NextResponse.json(
        {
          error: formatAcademyBlockMessage(academyAccess.reason, academyAccess.academyName),
          code: 'ACADEMY_PAUSED',
          reason: academyAccess.reason,
          academySlug: resolvedAcademy.academySlug,
        },
        { status: 403 }
      );
    }

    // Auth Success: Reset consecutive failure records
    recordAuthAttempt(backoffKey, true);

    const { userId: authoritativeId, sessionVersion: authoritativeSv } =
      await ensureActiveSqlAccountForLogin({
        ...matchedUser,
        academyId: resolvedAcademy.academyId,
        academySlug: resolvedAcademy.academySlug,
      });
    const syncedUser: SyncedUserRecord = {
      ...matchedUser,
      id: authoritativeId,
      sessionVersion: authoritativeSv,
      academyId: resolvedAcademy.academyId,
      academySlug: resolvedAcademy.academySlug,
    };

    const token = signSessionToken({
      userId: authoritativeId,
      email: syncedUser.email,
      role: syncedUser.role,
      academyId: resolvedAcademy.academyId,
      academySlug: resolvedAcademy.academySlug,
      sv: authoritativeSv,
    });

    const res = NextResponse.json({
      success: true,
      message: `Successfully authenticated for ${syncedUser.role} portal.`,
      role: syncedUser.role,
      user: sanitizeUserRecord(syncedUser),
    });

    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 60 * 60 * 24 * 7, // 7 days
    });

    return res;
  } catch (error: any) {
    return safeErrorResponse(error, 'Authentication processing failed', 500);
  }
}
