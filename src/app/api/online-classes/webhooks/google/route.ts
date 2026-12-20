import { NextRequest, NextResponse } from 'next/server';
import { FEATURE_FLAGS } from '@/lib/featureFlags';
import { computeGoogleWebhookToken, safeTimingEqual } from '@/lib/security/oauthCrypto';
import { findTeacherIntegrationByWebhookChannel } from '@/lib/onlineClassesStore';
import { syncTeacherGoogleCalendar } from '@/lib/onlineClassesOAuthSync';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  if (!FEATURE_FLAGS.ONLINE_CLASSES_ENABLED) {
    return NextResponse.json({ error: 'Disabled' }, { status: 404 });
  }

  const channelId = req.headers.get('x-goog-channel-id')?.trim() || '';
  const channelToken = req.headers.get('x-goog-channel-token')?.trim() || '';
  const resourceState = req.headers.get('x-goog-resource-state')?.trim() || '';

  if (!channelId || !channelToken) {
    return NextResponse.json({ error: 'Missing Google channel verification headers.' }, { status: 401 });
  }

  const expectedToken = computeGoogleWebhookToken(channelId);
  if (!expectedToken || !safeTimingEqual(expectedToken, channelToken)) {
    return NextResponse.json({ error: 'Invalid Google webhook token.' }, { status: 401 });
  }

  if (resourceState === 'sync') {
    return NextResponse.json({ ok: true, state: 'sync_acknowledged' });
  }

  const integration = await findTeacherIntegrationByWebhookChannel(channelId);
  if (!integration) {
    return NextResponse.json({ ok: true, ignored: true });
  }

  await syncTeacherGoogleCalendar(integration).catch(() => {});
  return NextResponse.json({ ok: true });
}
