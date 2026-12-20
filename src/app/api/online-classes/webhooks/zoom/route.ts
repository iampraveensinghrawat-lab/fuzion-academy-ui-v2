import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { FEATURE_FLAGS } from '@/lib/featureFlags';
import { safeTimingEqual, validateMeetingUrl } from '@/lib/security/oauthCrypto';
import {
  applyWebhookMeetingStatus,
  createOrUpsertMeeting,
  deleteMeetingByExternalId,
  findTeacherIntegrationByProviderAccount,
} from '@/lib/onlineClassesStore';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  if (!FEATURE_FLAGS.ONLINE_CLASSES_ENABLED) {
    return NextResponse.json({ error: 'Disabled' }, { status: 404 });
  }

  const secret = process.env.ZOOM_WEBHOOK_SECRET_TOKEN?.trim();
  if (!secret) {
    return NextResponse.json({ error: 'Zoom webhook secret not configured.' }, { status: 503 });
  }

  const rawBody = await req.text();
  const timestamp = req.headers.get('x-zm-request-timestamp')?.trim() || '';
  const signature = req.headers.get('x-zm-signature')?.trim() || '';

  const tsNum = Number(timestamp);
  if (!timestamp || !signature || !Number.isFinite(tsNum) || Math.abs(Date.now() / 1000 - tsNum) > 300) {
    return NextResponse.json({ error: 'Invalid or stale webhook timestamp.' }, { status: 401 });
  }

  const expectedHash = crypto
    .createHmac('sha256', secret)
    .update(`v0:${timestamp}:${rawBody}`)
    .digest('hex');
  const expectedSig = `v0=${expectedHash}`;
  if (!safeTimingEqual(expectedSig, signature)) {
    return NextResponse.json({ error: 'Invalid webhook signature.' }, { status: 401 });
  }

  let body: Record<string, any> = {};
  try {
    body = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  if (body.event === 'endpoint.url_validation') {
    const plainToken = typeof body.payload?.plainToken === 'string' ? body.payload.plainToken : '';
    if (!plainToken) {
      return NextResponse.json({ error: 'Missing plainToken.' }, { status: 400 });
    }
    const encryptedToken = crypto.createHmac('sha256', secret).update(plainToken).digest('hex');
    return NextResponse.json({ plainToken, encryptedToken });
  }

  const obj = body.payload?.object;
  const externalId = obj?.id ? String(obj.id) : '';
  if (!externalId) {
    return NextResponse.json({ ok: true, ignored: true });
  }

  switch (body.event) {
    case 'meeting.started':
      await applyWebhookMeetingStatus('zoom', externalId, 'live');
      break;
    case 'meeting.ended':
      await applyWebhookMeetingStatus('zoom', externalId, 'ended');
      break;
    case 'meeting.deleted':
      await deleteMeetingByExternalId('zoom', externalId);
      break;
    case 'meeting.created':
    case 'meeting.updated': {
      const hostId = typeof obj?.host_id === 'string' ? obj.host_id : null;
      const hostEmail = typeof obj?.host_email === 'string' ? obj.host_email : null;
      const integration = await findTeacherIntegrationByProviderAccount('zoom', hostId, hostEmail);
      if (integration) {
        const joinUrl = validateMeetingUrl(String(obj.join_url || ''));
        const hostUrl = validateMeetingUrl(String(obj.start_url || ''));
        const startMs = Date.parse(String(obj.start_time || ''));
        const duration = Math.max(15, Math.min(1440, Number(obj.duration) || 60));
        if (joinUrl && Number.isFinite(startMs)) {
          await createOrUpsertMeeting({
            teacherId: integration.teacherId,
            teacherEmail: integration.teacherEmail,
            teacherName: integration.teacherName || integration.teacherEmail,
            provider: 'zoom',
            externalMeetingId: externalId,
            title: String(obj.topic || 'Zoom Live Class').slice(0, 180),
            description: String(obj.agenda || '').slice(0, 2000),
            startTime: new Date(startMs).toISOString(),
            endTime: new Date(startMs + duration * 60_000).toISOString(),
            durationMinutes: duration,
            timezone: String(obj.timezone || 'Asia/Kolkata'),
            joinUrl,
            hostUrl,
            status: 'scheduled',
            source: 'webhook',
          });
        }
      }
      break;
    }
    default:
      break;
  }

  return NextResponse.json({ ok: true });
}
