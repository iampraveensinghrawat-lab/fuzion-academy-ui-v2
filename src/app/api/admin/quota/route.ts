import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/security/session';
import { safeErrorResponse } from '@/lib/security/errorHandler';
import { resolveSessionAcademyId } from '@/lib/tenantContext';
import { getAcademyUsage } from '@/lib/quotaGuard';
import { getPlatformSettings } from '@/lib/saasPlatformStore';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const session = getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }
  if (session.role !== 'admin' && session.role !== 'teacher') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  try {
    const academyId = resolveSessionAcademyId(session);
    const [usage, settings] = await Promise.all([
      getAcademyUsage(academyId),
      getPlatformSettings(),
    ]);

    return NextResponse.json(
      {
        usage,
        platform: {
          platformName: settings.platformName,
          billingUpiId: settings.billingUpiId,
          billingUpiPayee: settings.billingUpiPayee,
          billingUpiQrUrl: settings.billingUpiQrUrl,
          supportWhatsapp: settings.supportWhatsapp,
          broadcastActive: settings.broadcastActive,
          broadcastMessage: settings.broadcastMessage,
          broadcastTone: settings.broadcastTone,
        },
      },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  } catch (err) {
    return safeErrorResponse(err, 'Failed to load quota and platform settings');
  }
}
