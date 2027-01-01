import { NextRequest, NextResponse } from 'next/server';
import { getSuperAdminSessionFromRequest } from '@/lib/security/superAdminSession';
import { safeErrorResponse } from '@/lib/security/errorHandler';
import {
  createAcademy,
  listAcademies,
  permanentlyDeleteAcademy,
  softDeleteAcademy,
  updateAcademy,
  validateOptionalHttpsUrl,
  type CreateAcademyInput,
  type UpdateAcademyInput,
} from '@/lib/academiesStore';
import {
  provisionAcademyOwnerAccount,
  type OwnerAccountProvisionResult,
} from '@/lib/ownerAccountProvisioner';
import {
  listSubscriptionPlans,
  upsertAcademyFeatureFlags,
  writeSuperAdminAuditLog,
  type PlanFeatureDefaults,
} from '@/lib/saasPlatformStore';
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
    const body = (await req.json()) as Partial<CreateAcademyInput> & {
      features?: Partial<PlanFeatureDefaults>;
    };
    if (!body?.name || !body?.ownerEmail) {
      return NextResponse.json(
        { error: 'Academy name and owner email are required.' },
        { status: 400 }
      );
    }

    const googleBusinessCheck = validateOptionalHttpsUrl(
      body.googleBusinessUrl,
      'Google Business / Maps Profile URL'
    );
    if (!googleBusinessCheck.ok) {
      return NextResponse.json({ error: googleBusinessCheck.error }, { status: 400 });
    }
    const googleReviewCheck = validateOptionalHttpsUrl(
      body.googleReviewUrl,
      'Google Review Link'
    );
    if (!googleReviewCheck.ok) {
      return NextResponse.json({ error: googleReviewCheck.error }, { status: 400 });
    }

    const result = await createAcademy({
      slug: String(body.slug || body.name),
      name: String(body.name),
      academyCategory: body.academyCategory === 'general' ? 'general' : 'english',
      tagline: typeof body.tagline === 'string' ? body.tagline : undefined,
      founderName: typeof body.founderName === 'string' ? body.founderName : undefined,
      ownerEmail: String(body.ownerEmail),
      customDomain: typeof body.customDomain === 'string' ? body.customDomain : null,
      logoUrl: typeof body.logoUrl === 'string' ? body.logoUrl : null,
      accentColor: body.accentColor,
      primaryHex: typeof body.primaryHex === 'string' ? body.primaryHex : undefined,
      secondaryHex: typeof body.secondaryHex === 'string' ? body.secondaryHex : undefined,
      textHex: typeof body.textHex === 'string' ? body.textHex : undefined,
      canEditBranding:
        typeof body.canEditBranding === 'boolean' ? body.canEditBranding : false,
      location: typeof body.location === 'string' ? body.location : undefined,
      helpline: typeof body.helpline === 'string' ? body.helpline : undefined,
      whatsappNumber: typeof body.whatsappNumber === 'string' ? body.whatsappNumber : undefined,
      upiId: typeof body.upiId === 'string' ? body.upiId : null,
      upiPayee: typeof body.upiPayee === 'string' ? body.upiPayee : null,
      upiQrUrl: typeof body.upiQrUrl === 'string' ? body.upiQrUrl : null,
      googleBusinessUrl: googleBusinessCheck.value,
      googleReviewUrl: googleReviewCheck.value,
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
        body.academyCategory === 'general'
          ? false
          : typeof body.features?.games_library_enabled === 'boolean'
            ? body.features.games_library_enabled
            : typeof body.gamesLibraryEnabled === 'boolean'
              ? body.gamesLibraryEnabled
              : true,
      whatsappAlertsEnabled:
        typeof body.features?.whatsapp_alerts_enabled === 'boolean'
          ? body.features.whatsapp_alerts_enabled
          : typeof body.whatsappAlertsEnabled === 'boolean'
            ? body.whatsappAlertsEnabled
            : true,
    });

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    const isGeneralAcademy = result.academy.academyCategory === 'general';
    if (body.features && typeof body.features === 'object') {
      await upsertAcademyFeatureFlags(result.academy.id, {
        ...body.features,
        ...(isGeneralAcademy
          ? { shared_pdf_library_enabled: false, games_library_enabled: false }
          : {}),
      }).catch(() => {});
    } else {
      await upsertAcademyFeatureFlags(result.academy.id, {
        games_library_enabled: isGeneralAcademy ? false : result.academy.gamesLibraryEnabled,
        whatsapp_alerts_enabled: result.academy.whatsappAlertsEnabled,
        ...(isGeneralAcademy
          ? { shared_pdf_library_enabled: false, games_library_enabled: false }
          : {}),
      }).catch(() => {});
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
    const body = (await req.json()) as Partial<UpdateAcademyInput> & {
      features?: Partial<PlanFeatureDefaults>;
    };
    if (!body?.id || typeof body.id !== 'string') {
      return NextResponse.json({ error: 'Academy id is required.' }, { status: 400 });
    }

    let validatedGoogleBusinessUrl: string | null | undefined;
    if (body.googleBusinessUrl !== undefined) {
      const check = validateOptionalHttpsUrl(
        body.googleBusinessUrl,
        'Google Business / Maps Profile URL'
      );
      if (!check.ok) {
        return NextResponse.json({ error: check.error }, { status: 400 });
      }
      validatedGoogleBusinessUrl = check.value;
    }

    let validatedGoogleReviewUrl: string | null | undefined;
    if (body.googleReviewUrl !== undefined) {
      const check = validateOptionalHttpsUrl(body.googleReviewUrl, 'Google Review Link');
      if (!check.ok) {
        return NextResponse.json({ error: check.error }, { status: 400 });
      }
      validatedGoogleReviewUrl = check.value;
    }

    const { features: featurePatch, ...academyPatch } = body;
    const result = await updateAcademy({
      ...(academyPatch as UpdateAcademyInput),
      id: body.id,
      ...(body.academyCategory === 'general' || body.academyCategory === 'english'
        ? { academyCategory: body.academyCategory }
        : {}),
      ...(validatedGoogleBusinessUrl !== undefined
        ? { googleBusinessUrl: validatedGoogleBusinessUrl }
        : {}),
      ...(validatedGoogleReviewUrl !== undefined
        ? { googleReviewUrl: validatedGoogleReviewUrl }
        : {}),
      ...(body.academyCategory === 'general'
        ? { gamesLibraryEnabled: false }
        : typeof featurePatch?.games_library_enabled === 'boolean'
          ? { gamesLibraryEnabled: featurePatch.games_library_enabled }
          : {}),
      ...(typeof featurePatch?.whatsapp_alerts_enabled === 'boolean'
        ? { whatsappAlertsEnabled: featurePatch.whatsapp_alerts_enabled }
        : {}),
    });

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    const isGeneralAcademy = result.academy.academyCategory === 'general';
    if (featurePatch && typeof featurePatch === 'object') {
      const normalizedPatch: Partial<PlanFeatureDefaults> = {
        ...featurePatch,
        ...(isGeneralAcademy
          ? { shared_pdf_library_enabled: false, games_library_enabled: false }
          : {}),
      };
      await upsertAcademyFeatureFlags(result.academy.id, normalizedPatch).catch(() => {});
      await writeSuperAdminAuditLog({
        actorEmail: auth.session.email,
        academyId: result.academy.id,
        action: 'UPDATE_FEATURE_FLAGS',
        details: { slug: result.academy.slug, patch: normalizedPatch },
      });
    } else if (
      typeof body.gamesLibraryEnabled === 'boolean' ||
      typeof body.whatsappAlertsEnabled === 'boolean' ||
      isGeneralAcademy
    ) {
      await upsertAcademyFeatureFlags(result.academy.id, {
        ...(typeof body.gamesLibraryEnabled === 'boolean'
          ? { games_library_enabled: body.gamesLibraryEnabled }
          : {}),
        ...(typeof body.whatsappAlertsEnabled === 'boolean'
          ? { whatsapp_alerts_enabled: body.whatsappAlertsEnabled }
          : {}),
        ...(isGeneralAcademy
          ? { shared_pdf_library_enabled: false, games_library_enabled: false }
          : {}),
      }).catch(() => {});
    }

    const responseAcademy = isGeneralAcademy
      ? { ...result.academy, gamesLibraryEnabled: false }
      : result.academy;

    return NextResponse.json({ academy: responseAcademy, storageMode: result.storageMode });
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
