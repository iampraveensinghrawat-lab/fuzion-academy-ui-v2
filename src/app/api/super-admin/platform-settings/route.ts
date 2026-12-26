import { NextRequest, NextResponse } from 'next/server';
import { getSuperAdminSessionFromRequest } from '@/lib/security/superAdminSession';
import { safeErrorResponse } from '@/lib/security/errorHandler';
import {
  getPlatformSettings,
  updatePlatformSettings,
  writeSuperAdminAuditLog,
} from '@/lib/saasPlatformStore';

export const dynamic = 'force-dynamic';

function requireSuperAdmin(req: NextRequest) {
  const session = getSuperAdminSessionFromRequest(req);
  if (!session) {
    return {
      ok: false as const,
      response: NextResponse.json(
        { error: 'Super Admin authentication required' },
        { status: 401 }
      ),
    };
  }
  return { ok: true as const, session };
}

export async function GET(req: NextRequest) {
  const auth = requireSuperAdmin(req);
  if (!auth.ok) return auth.response;
  try {
    const settings = await getPlatformSettings();
    return NextResponse.json({ settings });
  } catch (err) {
    return safeErrorResponse(err, 'Failed to load platform settings');
  }
}

export async function PATCH(req: NextRequest) {
  const auth = requireSuperAdmin(req);
  if (!auth.ok) return auth.response;
  try {
    const body = await req.json();
    const settings = await updatePlatformSettings({
      platformName: typeof body?.platformName === 'string' ? body.platformName : undefined,
      billingUpiId: typeof body?.billingUpiId === 'string' ? body.billingUpiId : body?.billingUpiId === null ? null : undefined,
      billingUpiPayee: typeof body?.billingUpiPayee === 'string' ? body.billingUpiPayee : body?.billingUpiPayee === null ? null : undefined,
      billingUpiQrUrl: typeof body?.billingUpiQrUrl === 'string' ? body.billingUpiQrUrl : body?.billingUpiQrUrl === null ? null : undefined,
      supportWhatsapp: typeof body?.supportWhatsapp === 'string' ? body.supportWhatsapp : body?.supportWhatsapp === null ? null : undefined,
      broadcastActive: typeof body?.broadcastActive === 'boolean' ? body.broadcastActive : undefined,
      broadcastMessage: typeof body?.broadcastMessage === 'string' ? body.broadcastMessage : body?.broadcastMessage === null ? null : undefined,
      broadcastTone: body?.broadcastTone === 'info' || body?.broadcastTone === 'success' || body?.broadcastTone === 'warning' ? body.broadcastTone : undefined,
    });
    await writeSuperAdminAuditLog({
      actorEmail: auth.session.email,
      action: 'UPDATE_PLATFORM_SETTINGS',
      details: {
        billingUpiId: settings.billingUpiId,
        broadcastActive: settings.broadcastActive,
      },
    });
    return NextResponse.json({ settings });
  } catch (err) {
    return safeErrorResponse(err, 'Failed to save platform settings');
  }
}
