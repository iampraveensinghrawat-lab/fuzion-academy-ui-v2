import { decryptSecret, validateMeetingUrl } from '@/lib/security/oauthCrypto';
import {
  createOrUpsertMeeting,
  TeacherIntegrationRecord,
  updateIntegrationSyncMeta,
} from '@/lib/onlineClassesStore';

export const OAUTH_STATE_COOKIE_NAME = 'fa_oauth_state';

export function resolveRequestOrigin(req: Request): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  try {
    const reqUrl = new URL(req.url);
    if (
      process.env.NODE_ENV !== 'production' ||
      reqUrl.hostname === 'localhost' ||
      reqUrl.hostname === '127.0.0.1'
    ) {
      return reqUrl.origin;
    }
    const forwardedProto = req.headers.get('x-forwarded-proto')?.split(',')[0]?.trim();
    const forwardedHost = req.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
    if (forwardedHost) {
      const proto = forwardedProto === 'http' ? 'http' : 'https';
      return `${proto}://${forwardedHost}`;
    }
    return configured ? configured.replace(/\/+$/, '') : reqUrl.origin;
  } catch {
    return (configured || 'https://fuzion-academy-ui-v2.vercel.app').replace(/\/+$/, '');
  }
}

export function isGoogleOAuthConfigured(): boolean {
  return Boolean(process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim());
}

export function isZoomOAuthConfigured(): boolean {
  return Boolean(process.env.ZOOM_CLIENT_ID?.trim() && process.env.ZOOM_CLIENT_SECRET?.trim());
}

export function getOAuthConfigStatus(origin: string) {
  const cleanOrigin = origin.replace(/\/+$/, '');
  return {
    googleConfigured: isGoogleOAuthConfigured(),
    zoomConfigured: isZoomOAuthConfigured(),
    googleRedirectUri: `${cleanOrigin}/api/online-classes/oauth/google/callback`,
    zoomRedirectUri: `${cleanOrigin}/api/online-classes/oauth/zoom/callback`,
  };
}

export function buildGoogleAuthUrl(origin: string, state: string): string {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim() || '';
  const redirectUri = `${origin.replace(/\/+$/, '')}/api/online-classes/oauth/google/callback`;
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid email profile https://www.googleapis.com/auth/calendar.readonly',
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: 'true',
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export function buildZoomAuthUrl(origin: string, state: string): string {
  const clientId = process.env.ZOOM_CLIENT_ID?.trim() || '';
  const redirectUri = `${origin.replace(/\/+$/, '')}/api/online-classes/oauth/zoom/callback`;
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: clientId,
    redirect_uri: redirectUri,
    state,
  });
  return `https://zoom.us/oauth/authorize?${params.toString()}`;
}

interface TokenExchangeResult {
  accessToken: string;
  refreshToken: string | null;
  expiresAt: string | null;
  scope: string | null;
}

export async function exchangeGoogleCodeForTokens(
  code: string,
  redirectUri: string
): Promise<TokenExchangeResult> {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim() || '';
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim() || '';
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
    }).toString(),
    signal: AbortSignal.timeout(8000),
    cache: 'no-store',
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, any>;
  if (!res.ok || !data.access_token) {
    throw new Error(data.error_description || data.error || 'Google token exchange failed.');
  }
  const expiresIn = Number(data.expires_in) || 3600;
  return {
    accessToken: String(data.access_token),
    refreshToken: data.refresh_token ? String(data.refresh_token) : null,
    expiresAt: new Date(Date.now() + expiresIn * 1000).toISOString(),
    scope: data.scope ? String(data.scope) : null,
  };
}

export async function refreshGoogleToken(refreshToken: string): Promise<TokenExchangeResult> {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim() || '';
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim() || '';
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      refresh_token: refreshToken,
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: 'refresh_token',
    }).toString(),
    signal: AbortSignal.timeout(8000),
    cache: 'no-store',
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, any>;
  if (!res.ok || !data.access_token) {
    throw new Error(data.error_description || data.error || 'Google token refresh failed.');
  }
  const expiresIn = Number(data.expires_in) || 3600;
  return {
    accessToken: String(data.access_token),
    refreshToken: data.refresh_token ? String(data.refresh_token) : null,
    expiresAt: new Date(Date.now() + expiresIn * 1000).toISOString(),
    scope: data.scope ? String(data.scope) : null,
  };
}

export async function fetchGoogleUserProfile(
  accessToken: string
): Promise<{ accountId: string | null; email: string | null }> {
  const res = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(6000),
    cache: 'no-store',
  });
  if (!res.ok) return { accountId: null, email: null };
  const data = (await res.json().catch(() => ({}))) as Record<string, any>;
  return {
    accountId: data.id ? String(data.id) : null,
    email: data.email ? String(data.email).toLowerCase() : null,
  };
}

export async function exchangeZoomCodeForTokens(
  code: string,
  redirectUri: string
): Promise<TokenExchangeResult> {
  const clientId = process.env.ZOOM_CLIENT_ID?.trim() || '';
  const clientSecret = process.env.ZOOM_CLIENT_SECRET?.trim() || '';
  const basic = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
  const res = await fetch('https://zoom.us/oauth/token', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${basic}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri,
    }).toString(),
    signal: AbortSignal.timeout(8000),
    cache: 'no-store',
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, any>;
  if (!res.ok || !data.access_token) {
    throw new Error(data.reason || data.error || 'Zoom token exchange failed.');
  }
  const expiresIn = Number(data.expires_in) || 3600;
  return {
    accessToken: String(data.access_token),
    refreshToken: data.refresh_token ? String(data.refresh_token) : null,
    expiresAt: new Date(Date.now() + expiresIn * 1000).toISOString(),
    scope: data.scope ? String(data.scope) : null,
  };
}

export async function refreshZoomToken(refreshToken: string): Promise<TokenExchangeResult> {
  const clientId = process.env.ZOOM_CLIENT_ID?.trim() || '';
  const clientSecret = process.env.ZOOM_CLIENT_SECRET?.trim() || '';
  const basic = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
  const res = await fetch('https://zoom.us/oauth/token', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${basic}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
    }).toString(),
    signal: AbortSignal.timeout(8000),
    cache: 'no-store',
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, any>;
  if (!res.ok || !data.access_token) {
    throw new Error(data.reason || data.error || 'Zoom token refresh failed.');
  }
  const expiresIn = Number(data.expires_in) || 3600;
  return {
    accessToken: String(data.access_token),
    refreshToken: data.refresh_token ? String(data.refresh_token) : null,
    expiresAt: new Date(Date.now() + expiresIn * 1000).toISOString(),
    scope: data.scope ? String(data.scope) : null,
  };
}

export async function fetchZoomUserProfile(
  accessToken: string
): Promise<{ accountId: string | null; email: string | null }> {
  const res = await fetch('https://api.zoom.us/v2/users/me', {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(6000),
    cache: 'no-store',
  });
  if (!res.ok) return { accountId: null, email: null };
  const data = (await res.json().catch(() => ({}))) as Record<string, any>;
  return {
    accountId: data.id ? String(data.id) : null,
    email: data.email ? String(data.email).toLowerCase() : null,
  };
}

async function resolveActiveAccessToken(
  integration: TeacherIntegrationRecord
): Promise<string | null> {
  let accessToken = decryptSecret(integration.accessTokenEnc);
  const expiresMs = integration.tokenExpiresAt ? Date.parse(integration.tokenExpiresAt) : NaN;
  const needsRefresh = !accessToken || (Number.isFinite(expiresMs) && expiresMs - Date.now() < 60_000);

  if (!needsRefresh && accessToken) {
    return accessToken;
  }

  const refreshToken = decryptSecret(integration.refreshTokenEnc);
  if (!refreshToken) {
    await updateIntegrationSyncMeta(integration.id, { status: 'expired' });
    return null;
  }

  try {
    const refreshed =
      integration.provider === 'google_meet'
        ? await refreshGoogleToken(refreshToken)
        : await refreshZoomToken(refreshToken);

    accessToken = refreshed.accessToken;
    await updateIntegrationSyncMeta(integration.id, {
      accessToken: refreshed.accessToken,
      refreshToken: refreshed.refreshToken ?? undefined,
      tokenExpiresAt: refreshed.expiresAt,
      status: 'connected',
    });
    return accessToken;
  } catch {
    await updateIntegrationSyncMeta(integration.id, { status: 'expired' });
    return null;
  }
}

export async function syncTeacherGoogleCalendar(
  integration: TeacherIntegrationRecord
): Promise<{ ok: boolean; syncedCount: number; error?: string }> {
  if (!isGoogleOAuthConfigured()) {
    return { ok: false, syncedCount: 0, error: 'Google OAuth credentials are not configured.' };
  }
  const accessToken = await resolveActiveAccessToken(integration);
  if (!accessToken) {
    return { ok: false, syncedCount: 0, error: 'Google token expired. Please reconnect.' };
  }

  const timeMin = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
  const params = new URLSearchParams({
    timeMin,
    maxResults: '100',
    singleEvents: 'true',
    orderBy: 'startTime',
  });
  const res = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events?${params.toString()}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(8000),
      cache: 'no-store',
    }
  );
  if (!res.ok) {
    if (res.status === 401) {
      await updateIntegrationSyncMeta(integration.id, { status: 'expired' });
    }
    return { ok: false, syncedCount: 0, error: `Google Calendar sync failed (${res.status}).` };
  }

  const data = (await res.json().catch(() => ({}))) as { items?: Record<string, any>[] };
  const events = Array.isArray(data.items) ? data.items : [];
  let syncedCount = 0;

  for (const ev of events) {
    if (!ev || ev.status === 'cancelled' || !ev.id) continue;
    const rawMeetUrl =
      (typeof ev.hangoutLink === 'string' && ev.hangoutLink) ||
      (Array.isArray(ev.conferenceData?.entryPoints)
        ? ev.conferenceData.entryPoints.find((ep: any) => ep?.entryPointType === 'video')?.uri
        : '');
    const meetUrl = validateMeetingUrl(rawMeetUrl || '');
    if (!meetUrl) continue;

    const startRaw = ev.start?.dateTime || ev.start?.date;
    const endRaw = ev.end?.dateTime || ev.end?.date;
    if (!startRaw) continue;
    const startMs = Date.parse(startRaw);
    const endMs = endRaw ? Date.parse(endRaw) : startMs + 60 * 60 * 1000;
    if (!Number.isFinite(startMs)) continue;
    const durationMinutes = Math.max(
      15,
      Math.min(1440, Math.round((Math.max(endMs, startMs + 60_000) - startMs) / 60_000))
    );

    await createOrUpsertMeeting({
      academyId: integration.academyId,
      teacherId: integration.teacherId,
      teacherEmail: integration.teacherEmail,
      teacherName: integration.teacherName || integration.teacherEmail,
      provider: 'google_meet',
      externalMeetingId: String(ev.id),
      title: String(ev.summary || 'Google Meet Class').slice(0, 180),
      description: String(ev.description || '').slice(0, 2000),
      startTime: new Date(startMs).toISOString(),
      endTime: new Date(Number.isFinite(endMs) ? endMs : startMs + durationMinutes * 60_000).toISOString(),
      durationMinutes,
      timezone: String(ev.start?.timeZone || 'Asia/Kolkata'),
      joinUrl: meetUrl,
      hostUrl: meetUrl,
      status: 'scheduled',
      source: 'oauth_sync',
    });
    syncedCount += 1;
  }

  await updateIntegrationSyncMeta(integration.id, {
    status: 'connected',
    lastSyncedAt: new Date().toISOString(),
  });
  return { ok: true, syncedCount };
}

export async function syncTeacherZoomMeetings(
  integration: TeacherIntegrationRecord
): Promise<{ ok: boolean; syncedCount: number; error?: string }> {
  if (!isZoomOAuthConfigured()) {
    return { ok: false, syncedCount: 0, error: 'Zoom OAuth credentials are not configured.' };
  }
  const accessToken = await resolveActiveAccessToken(integration);
  if (!accessToken) {
    return { ok: false, syncedCount: 0, error: 'Zoom token expired. Please reconnect.' };
  }

  const res = await fetch('https://api.zoom.us/v2/users/me/meetings?type=upcoming&page_size=50', {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(8000),
    cache: 'no-store',
  });
  if (!res.ok) {
    if (res.status === 401) {
      await updateIntegrationSyncMeta(integration.id, { status: 'expired' });
    }
    return { ok: false, syncedCount: 0, error: `Zoom sync failed (${res.status}).` };
  }

  const data = (await res.json().catch(() => ({}))) as { meetings?: Record<string, any>[] };
  const meetings = Array.isArray(data.meetings) ? data.meetings : [];
  let syncedCount = 0;

  for (let idx = 0; idx < meetings.length; idx++) {
    const m = meetings[idx];
    if (!m || !m.id || !m.start_time) continue;
    const joinUrl = validateMeetingUrl(String(m.join_url || ''));
    if (!joinUrl) continue;

    let hostUrl: string | null = validateMeetingUrl(String(m.start_url || ''));
    if (!hostUrl && idx < 15) {
      try {
        const detailRes = await fetch(`https://api.zoom.us/v2/meetings/${encodeURIComponent(String(m.id))}`, {
          headers: { Authorization: `Bearer ${accessToken}` },
          signal: AbortSignal.timeout(4000),
          cache: 'no-store',
        });
        if (detailRes.ok) {
          const detail = (await detailRes.json().catch(() => ({}))) as Record<string, any>;
          hostUrl = validateMeetingUrl(String(detail.start_url || ''));
        }
      } catch {
        // Non-fatal: keep joinUrl and skip hostUrl if detail fetch times out
      }
    }

    const startMs = Date.parse(String(m.start_time));
    if (!Number.isFinite(startMs)) continue;
    const durationMinutes = Math.max(15, Math.min(1440, Number(m.duration) || 60));

    await createOrUpsertMeeting({
      academyId: integration.academyId,
      teacherId: integration.teacherId,
      teacherEmail: integration.teacherEmail,
      teacherName: integration.teacherName || integration.teacherEmail,
      provider: 'zoom',
      externalMeetingId: String(m.id),
      title: String(m.topic || 'Zoom Live Class').slice(0, 180),
      description: String(m.agenda || '').slice(0, 2000),
      startTime: new Date(startMs).toISOString(),
      endTime: new Date(startMs + durationMinutes * 60_000).toISOString(),
      durationMinutes,
      timezone: String(m.timezone || 'Asia/Kolkata'),
      joinUrl,
      hostUrl,
      status: 'scheduled',
      source: 'oauth_sync',
    });
    syncedCount += 1;
  }

  await updateIntegrationSyncMeta(integration.id, {
    status: 'connected',
    lastSyncedAt: new Date().toISOString(),
  });
  return { ok: true, syncedCount };
}
