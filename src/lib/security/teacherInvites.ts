import { isSupabaseServerConfigured, supabaseServer } from '@/lib/supabaseServer';

const INVITE_CODE_RE = /^[A-Z0-9-]{4,40}$/;

function parseEnvInvitationCodes(): string[] {
  const raw = process.env.TEACHER_INVITATION_CODES?.trim();
  if (!raw) return [];
  return raw
    .split(',')
    .map((c) => c.trim().toUpperCase())
    .filter((c) => INVITE_CODE_RE.test(c));
}

export async function verifyTeacherInvitationCode(
  rawCode: string,
  opts?: { consume?: boolean; email?: string }
): Promise<{ valid: boolean; error?: string }> {
  const cleanCode = (rawCode || '').trim().toUpperCase();
  if (!cleanCode || !INVITE_CODE_RE.test(cleanCode)) {
    return {
      valid: false,
      error:
        'Invalid or expired Teacher Invitation Code. Please obtain an authorised invitation code from Fuzion Academy administration.',
    };
  }

  // 1. Check explicitly configured environment codes (operator-managed reusable codes)
  const envCodes = parseEnvInvitationCodes();
  if (envCodes.includes(cleanCode)) {
    return { valid: true };
  }

  // 2. Check Postgres single-use / expiring `teacher_invitations` table
  if (isSupabaseServerConfigured) {
    try {
      const { data: invite, error } = await supabaseServer
        .from('teacher_invitations')
        .select('id, code, is_used, expires_at')
        .eq('code', cleanCode)
        .limit(1)
        .maybeSingle();

      if (!error && invite) {
        if (invite.is_used) {
          return {
            valid: false,
            error: 'This Teacher Invitation Code has already been used.',
          };
        }
        if (invite.expires_at && Date.parse(invite.expires_at) <= Date.now()) {
          return {
            valid: false,
            error: 'This Teacher Invitation Code has expired.',
          };
        }

        if (opts?.consume) {
          const { data: updated, error: updateErr } = await supabaseServer
            .from('teacher_invitations')
            .update({ is_used: true })
            .eq('id', invite.id)
            .eq('is_used', false)
            .select('id')
            .maybeSingle();

          if (updateErr || !updated) {
            return {
              valid: false,
              error: 'This Teacher Invitation Code has already been claimed.',
            };
          }
        }

        return { valid: true };
      }
    } catch {
      // Fall through to env/dev checks if teacher_invitations table is unavailable
    }
  }

  // 3. Development-only convenience fallback when no production codes are configured
  if (process.env.NODE_ENV !== 'production' && envCodes.length === 0) {
    if (cleanCode === 'FA-TEACH-2026') {
      return { valid: true };
    }
  }

  return {
    valid: false,
    error:
      'Invalid or expired Teacher Invitation Code. Please obtain an authorised invitation code from Fuzion Academy administration.',
  };
}
