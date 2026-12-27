import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/security/session';
import { isSupabaseServerConfigured, supabaseServer } from '@/lib/supabaseServer';
import { safeErrorResponse } from '@/lib/security/errorHandler';
import { DEFAULT_ACADEMY_ID, resolveSessionAcademyId } from '@/lib/tenantContext';
import { getAcademyById } from '@/lib/academiesStore';
import { getAcademyCodePrefix } from '@/lib/academyUserIds';

export const dynamic = 'force-dynamic';

const INVITE_CODE_RE = /^[A-Z0-9-]{4,40}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function requireAdmin(req: NextRequest) {
  const session = getSessionFromRequest(req);
  if (!session) {
    return {
      ok: false as const,
      response: NextResponse.json({ error: 'Authentication required' }, { status: 401 }),
    };
  }
  if (session.role !== 'admin') {
    return {
      ok: false as const,
      response: NextResponse.json(
        { error: 'Forbidden: administrator access required' },
        { status: 403 }
      ),
    };
  }
  return { ok: true as const, session };
}

function getEnvInviteCodes(): string[] {
  const raw = process.env.TEACHER_INVITATION_CODES?.trim();
  if (!raw) return [];
  return raw
    .split(',')
    .map((c) => c.trim().toUpperCase())
    .filter((c) => INVITE_CODE_RE.test(c));
}

function formatInviteRow(row: {
  id: string;
  code: string;
  is_used?: boolean | null;
  expires_at?: string | null;
  created_at?: string | null;
}) {
  const isUsed = Boolean(row.is_used);
  const expiresAt = row.expires_at ?? null;
  const isExpired = Boolean(expiresAt && Date.parse(expiresAt) <= Date.now());
  const status: 'active' | 'used' | 'expired' = isUsed
    ? 'used'
    : isExpired
      ? 'expired'
      : 'active';

  return {
    id: row.id,
    code: row.code,
    isUsed,
    expiresAt,
    createdAt: row.created_at ?? null,
    status,
  };
}

export async function GET(req: NextRequest) {
  const auth = requireAdmin(req);
  if (!auth.ok) return auth.response;

  try {
    const sessionAcademyId = resolveSessionAcademyId(auth.session);
    const isDefault = sessionAcademyId === DEFAULT_ACADEMY_ID;
    let invites: ReturnType<typeof formatInviteRow>[] = [];

    if (isSupabaseServerConfigured) {
      let { data, error } = await supabaseServer
        .from('teacher_invitations')
        .select('id, code, is_used, expires_at, created_at')
        .eq('academy_id', sessionAcademyId)
        .order('created_at', { ascending: false })
        .limit(100);

      if (error && error.message?.toLowerCase().includes('academy_id')) {
        if (isDefault) {
          const fallback = await supabaseServer
            .from('teacher_invitations')
            .select('id, code, is_used, expires_at, created_at')
            .order('created_at', { ascending: false })
            .limit(100);
          data = fallback.data;
          error = fallback.error;
        } else {
          data = [];
          error = null;
        }
      }

      if (error) {
        return safeErrorResponse(error, 'Failed to fetch teacher invitation codes', 500);
      }
      invites = (data || []).map(formatInviteRow);
    }

    return NextResponse.json(
      {
        invites,
        envCodes: isDefault ? getEnvInviteCodes() : [],
      },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  } catch (err: any) {
    return safeErrorResponse(err, 'Failed to load teacher invitation codes', 500);
  }
}

export async function POST(req: NextRequest) {
  const auth = requireAdmin(req);
  if (!auth.ok) return auth.response;

  if (!isSupabaseServerConfigured) {
    return NextResponse.json(
      { error: 'Database is not configured for single-use invitation codes.' },
      { status: 503 }
    );
  }

  try {
    const sessionAcademyId = resolveSessionAcademyId(auth.session);
    const isDefault = sessionAcademyId === DEFAULT_ACADEMY_ID;
    const body = await req.json().catch(() => ({}));
    const rawCustomCode =
      typeof body?.customCode === 'string' ? body.customCode.trim().toUpperCase() : '';
    const rawExpiry = Number(body?.expiresInDays);
    const expiresInDays = Number.isFinite(rawExpiry)
      ? Math.max(1, Math.min(365, Math.round(rawExpiry)))
      : 30;

    let code = rawCustomCode;
    if (code) {
      if (!INVITE_CODE_RE.test(code)) {
        return NextResponse.json(
          {
            error:
              'Invitation code must be 4–40 characters using only letters, numbers, and hyphens.',
          },
          { status: 400 }
        );
      }
    } else {
      const academy = await getAcademyById(sessionAcademyId).catch(() => null);
      const prefix = getAcademyCodePrefix(
        academy?.name || (isDefault ? 'Fuzion Academy' : 'Academy')
      );
      const year = new Date().getFullYear();
      const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
      const bytes = crypto.randomBytes(4);
      let code4 = '';
      for (let i = 0; i < 4; i++) {
        code4 += alphabet[bytes[i] % alphabet.length];
      }
      code = `${prefix}-FACULTY-${year}-${code4}`;
    }

    const expiresAt = new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000).toISOString();

    let { data, error } = await supabaseServer
      .from('teacher_invitations')
      .insert([
        {
          code,
          is_used: false,
          expires_at: expiresAt,
          academy_id: sessionAcademyId,
        },
      ])
      .select('id, code, is_used, expires_at, created_at')
      .single();

    if (error && error.message?.toLowerCase().includes('academy_id')) {
      const retry = await supabaseServer
        .from('teacher_invitations')
        .insert([
          {
            code,
            is_used: false,
            expires_at: expiresAt,
          },
        ])
        .select('id, code, is_used, expires_at, created_at')
        .single();
      data = retry.data;
      error = retry.error;
    }

    if (error || !data) {
      if (error?.code === '23505') {
        return NextResponse.json(
          { error: 'This invitation code already exists. Please choose another code.' },
          { status: 409 }
        );
      }
      return safeErrorResponse(error ?? new Error('No row returned'), 'Failed to create invitation code', 500);
    }

    return NextResponse.json(
      {
        success: true,
        invite: formatInviteRow(data),
      },
      { status: 201 }
    );
  } catch (err: any) {
    return safeErrorResponse(err, 'Failed to create teacher invitation code', 500);
  }
}

export async function DELETE(req: NextRequest) {
  const auth = requireAdmin(req);
  if (!auth.ok) return auth.response;

  if (!isSupabaseServerConfigured) {
    return NextResponse.json(
      { error: 'Database is not configured for single-use invitation codes.' },
      { status: 503 }
    );
  }

  try {
    const id = req.nextUrl.searchParams.get('id')?.trim() || '';
    if (!UUID_RE.test(id)) {
      return NextResponse.json({ error: 'Valid invitation code ID is required.' }, { status: 400 });
    }

    const sessionAcademyId = resolveSessionAcademyId(auth.session);
    const { error } = await supabaseServer
      .from('teacher_invitations')
      .delete()
      .eq('id', id)
      .eq('academy_id', sessionAcademyId);
    if (error) {
      return safeErrorResponse(error, 'Failed to revoke invitation code', 500);
    }

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return safeErrorResponse(err, 'Failed to revoke teacher invitation code', 500);
  }
}
