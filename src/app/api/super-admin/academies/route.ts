import { NextRequest, NextResponse } from 'next/server';
import { getSuperAdminSessionFromRequest } from '@/lib/security/superAdminSession';
import { safeErrorResponse } from '@/lib/security/errorHandler';
import {
  createAcademy,
  listAcademies,
  permanentlyDeleteAcademy,
  softDeleteAcademy,
  updateAcademy,
  type CreateAcademyInput,
  type UpdateAcademyInput,
} from '@/lib/academiesStore';
import {
  provisionAcademyOwnerAccount,
  type OwnerAccountProvisionResult,
} from '@/lib/ownerAccountProvisioner';
import { listSubscriptionPlans, writeSuperAdminAuditLog } from '@/lib/saasPlatformStore';
import { getAllAcademiesUsageMap } from '@/lib/quotaGuard';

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

const PLAN_MONTHLY_INR: Record<string, number> = {
  starter: 1499,
  pro: 2999,
  whitelabel: 5999,
  flagship: 0,
};

export async function GET(req: NextRequest) {
  const auth = requireSuperAdmin(req);
  if (!auth.ok) return auth.response;

  try {
    const [{ academies, storageMode }, { plans }, usageByAcademy] = await Promise.all([
      listAcademies(),
      listSubscriptionPlans(),
      getAllAcademiesUsageMap().catch(() => ({} as Record<string, { students: number; teachers: number }>)),
    ]);
    const priceByCode = new Map<string, number>();
    for (const p of plans) {
      priceByCode.set(p.code, p.monthlyPriceInr);
    }
    const resolveMonthlyPrice = (planCode: string) =>
      priceByCode.has(planCode)
        ? priceByCode.get(planCode) ?? 0
        : PLAN_MONTHLY_INR[planCode] ?? 0;

    const activePaidCenters = academies.filter(
      (a) => a.status === 'active' && resolveMonthlyPrice(a.plan) > 0
    );
    const monthlyRevenueInr = activePaidCenters.reduce(
      (sum, a) => sum + resolveMonthlyPrice(a.plan),
      0
    );

    const summary = {
      totalCenters: academies.length,
      activeCenters: academies.filter((a) => a.status === 'active').length,
      pausedCenters: academies.filter((a) => a.status === 'paused').length,
      totalStudentCapacity: academies.reduce((sum, a) => sum + a.studentLimit, 0),
      gamesEnabledCenters: academies.filter((a) => a.gamesLibraryEnabled).length,
      monthlyRevenueInr,
      payingCenters: activePaidCenters.length,
    };

    return NextResponse.json({ academies, summary, storageMode, usageByAcademy });
  } catch (err) {
    return safeErrorResponse(err, 'Failed to load academies');
  }
}

export async function POST(req: NextRequest) {
  const auth = requireSuperAdmin(req);
  if (!auth.ok) return auth.response;

  try {
    const body = (await req.json()) as Partial<CreateAcademyInput>;
    if (!body?.name || !body?.ownerEmail) {
      return NextResponse.json(
        { error: 'Academy name and owner email are required.' },
        { status: 400 }
      );
    }

    const result = await createAcademy({
      slug: String(body.slug || body.name),
      name: String(body.name),
      tagline: typeof body.tagline === 'string' ? body.tagline : undefined,
      founderName: typeof body.founderName === 'string' ? body.founderName : undefined,
      ownerEmail: String(body.ownerEmail),
      customDomain: typeof body.customDomain === 'string' ? body.customDomain : null,
      logoUrl: typeof body.logoUrl === 'string' ? body.logoUrl : null,
      accentColor: body.accentColor,
      location: typeof body.location === 'string' ? body.location : undefined,
      helpline: typeof body.helpline === 'string' ? body.helpline : undefined,
      whatsappNumber: typeof body.whatsappNumber === 'string' ? body.whatsappNumber : undefined,
      upiId: typeof body.upiId === 'string' ? body.upiId : null,
      upiPayee: typeof body.upiPayee === 'string' ? body.upiPayee : null,
      upiQrUrl: typeof body.upiQrUrl === 'string' ? body.upiQrUrl : null,
      googleBusinessUrl:
        typeof body.googleBusinessUrl === 'string' ? body.googleBusinessUrl : null,
      googleReviewUrl: typeof body.googleReviewUrl === 'string' ? body.googleReviewUrl : null,
      currency: body.currency,
      timezone: typeof body.timezone === 'string' ? body.timezone : undefined,
      plan: body.plan,
      status: body.status,
      studentLimit:
        typeof body.studentLimit === 'number' ? body.studentLimit : Number(body.studentLimit),
      teacherLimit:
        typeof body.teacherLimit === 'number' ? body.teacherLimit : Number(body.teacherLimit) || 10,
      planId: typeof body.planId === 'string' ? body.planId : null,
      gamesLibraryEnabled:
        typeof body.gamesLibraryEnabled === 'boolean' ? body.gamesLibraryEnabled : true,
      whatsappAlertsEnabled:
        typeof body.whatsappAlertsEnabled === 'boolean' ? body.whatsappAlertsEnabled : true,
    });

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    let ownerAccount: OwnerAccountProvisionResult | null = null;
    try {
      ownerAccount = await provisionAcademyOwnerAccount(result.academy);
    } catch (provErr) {
      console.error('[super-admin/academies] Owner provisioning notice:', provErr);
    }

    return NextResponse.json(
      { academy: result.academy, storageMode: result.storageMode, ownerAccount },
      { status: 201 }
    );
  } catch (err) {
    return safeErrorResponse(err, 'Failed to create academy');
  }
}

export async function PATCH(req: NextRequest) {
  const auth = requireSuperAdmin(req);
  if (!auth.ok) return auth.response;

  try {
    const body = (await req.json()) as Partial<UpdateAcademyInput>;
    if (!body?.id || typeof body.id !== 'string') {
      return NextResponse.json({ error: 'Academy id is required.' }, { status: 400 });
    }

    const result = await updateAcademy({
      ...(body as UpdateAcademyInput),
      id: body.id,
    });

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json({ academy: result.academy, storageMode: result.storageMode });
  } catch (err) {
    return safeErrorResponse(err, 'Failed to update academy');
  }
}

export async function DELETE(req: NextRequest) {
  const auth = requireSuperAdmin(req);
  if (!auth.ok) return auth.response;

  try {
    const id = req.nextUrl.searchParams.get('id')?.trim() || '';
    const permanent = req.nextUrl.searchParams.get('permanent') === 'true';
    const confirmSlug = req.nextUrl.searchParams.get('confirmSlug')?.trim() || '';

    if (!id) {
      return NextResponse.json({ error: 'Academy id is required.' }, { status: 400 });
    }

    if (permanent) {
      const res = await permanentlyDeleteAcademy(id, confirmSlug);
      if (!res.ok) {
        return NextResponse.json({ error: res.error }, { status: res.status });
      }
      await writeSuperAdminAuditLog({
        actorEmail: auth.session.email,
        action: 'PERMANENT_DELETE_CENTER',
        details: { academyId: id, slug: res.slug },
      });
      return NextResponse.json({ ok: true, mode: 'permanent', slug: res.slug });
    }

    const res = await softDeleteAcademy(id);
    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: res.status });
    }
    await writeSuperAdminAuditLog({
      actorEmail: auth.session.email,
      academyId: id,
      action: 'SOFT_DELETE_CENTER',
      details: { slug: res.academy.slug, name: res.academy.name },
    });
    return NextResponse.json({ ok: true, mode: 'soft', academy: res.academy });
  } catch (err) {
    return safeErrorResponse(err, 'Failed to delete academy');
  }
}
