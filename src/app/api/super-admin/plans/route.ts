import { NextRequest, NextResponse } from 'next/server';
import { getSuperAdminSessionFromRequest } from '@/lib/security/superAdminSession';
import { safeErrorResponse } from '@/lib/security/errorHandler';
import {
  createSubscriptionPlan,
  deleteSubscriptionPlan,
  listSubscriptionPlans,
  updateSubscriptionPlan,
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
    const { plans, storageMode } = await listSubscriptionPlans();
    return NextResponse.json({ plans, storageMode });
  } catch (err) {
    return safeErrorResponse(err, 'Failed to load subscription plans');
  }
}

export async function POST(req: NextRequest) {
  const auth = requireSuperAdmin(req);
  if (!auth.ok) return auth.response;
  try {
    const body = await req.json();
    const res = await createSubscriptionPlan({
      code: String(body?.code || body?.name || ''),
      name: String(body?.name || ''),
      monthlyPriceInr: Number(body?.monthlyPriceInr ?? 0),
      yearlyPriceInr:
        body?.yearlyPriceInr !== undefined ? Number(body.yearlyPriceInr) : undefined,
      maxStudents: Number(body?.maxStudents ?? 200),
      maxTeachers: Number(body?.maxTeachers ?? 10),
      defaultFeatures: body?.defaultFeatures,
      isActive: typeof body?.isActive === 'boolean' ? body.isActive : true,
      sortOrder: typeof body?.sortOrder === 'number' ? body.sortOrder : 10,
    });
    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: res.status });
    }
    await writeSuperAdminAuditLog({
      actorEmail: auth.session.email,
      action: 'CREATE_PLAN',
      details: { planId: res.plan.id, code: res.plan.code, name: res.plan.name },
    });
    return NextResponse.json({ plan: res.plan }, { status: 201 });
  } catch (err) {
    return safeErrorResponse(err, 'Failed to create subscription plan');
  }
}

export async function PATCH(req: NextRequest) {
  const auth = requireSuperAdmin(req);
  if (!auth.ok) return auth.response;
  try {
    const body = await req.json();
    if (!body?.id || typeof body.id !== 'string') {
      return NextResponse.json({ error: 'Plan id is required.' }, { status: 400 });
    }
    const res = await updateSubscriptionPlan({
      id: body.id,
      name: typeof body.name === 'string' ? body.name : undefined,
      monthlyPriceInr:
        body.monthlyPriceInr !== undefined ? Number(body.monthlyPriceInr) : undefined,
      yearlyPriceInr:
        body.yearlyPriceInr !== undefined ? Number(body.yearlyPriceInr) : undefined,
      maxStudents: body.maxStudents !== undefined ? Number(body.maxStudents) : undefined,
      maxTeachers: body.maxTeachers !== undefined ? Number(body.maxTeachers) : undefined,
      defaultFeatures: body.defaultFeatures,
      isActive: typeof body.isActive === 'boolean' ? body.isActive : undefined,
      sortOrder: body.sortOrder !== undefined ? Number(body.sortOrder) : undefined,
    });
    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: res.status });
    }
    await writeSuperAdminAuditLog({
      actorEmail: auth.session.email,
      action: 'UPDATE_PLAN',
      details: { planId: res.plan.id, code: res.plan.code, monthlyPriceInr: res.plan.monthlyPriceInr },
    });
    return NextResponse.json({ plan: res.plan });
  } catch (err) {
    return safeErrorResponse(err, 'Failed to update subscription plan');
  }
}

export async function DELETE(req: NextRequest) {
  const auth = requireSuperAdmin(req);
  if (!auth.ok) return auth.response;
  try {
    const id = req.nextUrl.searchParams.get('id')?.trim() || '';
    if (!id) {
      return NextResponse.json({ error: 'Plan id is required.' }, { status: 400 });
    }
    const res = await deleteSubscriptionPlan(id);
    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: res.status });
    }
    await writeSuperAdminAuditLog({
      actorEmail: auth.session.email,
      action: 'DELETE_PLAN',
      details: { planId: id },
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return safeErrorResponse(err, 'Failed to delete subscription plan');
  }
}
