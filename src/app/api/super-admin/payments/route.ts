import { NextRequest, NextResponse } from 'next/server';
import { getSuperAdminSessionFromRequest } from '@/lib/security/superAdminSession';
import { safeErrorResponse } from '@/lib/security/errorHandler';
import {
  listSubscriptionPayments,
  recordSubscriptionPayment,
  type PaymentBillingCycle,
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
    const academyId = req.nextUrl.searchParams.get('academyId')?.trim() || undefined;
    const payments = await listSubscriptionPayments(academyId);
    return NextResponse.json({ payments });
  } catch (err) {
    return safeErrorResponse(err, 'Failed to load subscription payments');
  }
}

export async function POST(req: NextRequest) {
  const auth = requireSuperAdmin(req);
  if (!auth.ok) return auth.response;
  try {
    const body = await req.json();
    const academyId = typeof body?.academyId === 'string' ? body.academyId.trim() : '';
    if (!academyId) {
      return NextResponse.json({ error: 'Academy id is required.' }, { status: 400 });
    }
    const rawCycle = String(body?.billingCycle || 'monthly');
    const billingCycle: PaymentBillingCycle =
      rawCycle === 'quarterly' || rawCycle === 'yearly' || rawCycle === 'custom'
        ? rawCycle
        : 'monthly';

    const result = await recordSubscriptionPayment({
      academyId,
      planId: typeof body?.planId === 'string' ? body.planId : null,
      amountInr: Number(body?.amountInr ?? 0),
      billingCycle,
      daysToExtend:
        typeof body?.daysToExtend === 'number' && body.daysToExtend > 0
          ? body.daysToExtend
          : undefined,
      upiReference: typeof body?.upiReference === 'string' ? body.upiReference : null,
      notes: typeof body?.notes === 'string' ? body.notes : null,
      recordedBy: auth.session.email,
    });
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json(
      { payment: result.payment, periodEnd: result.periodEnd },
      { status: 201 }
    );
  } catch (err) {
    return safeErrorResponse(err, 'Failed to record payment');
  }
}
