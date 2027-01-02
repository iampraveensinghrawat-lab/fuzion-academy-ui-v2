import { NextRequest, NextResponse } from 'next/server';
import { getSuperAdminSessionFromRequest } from '@/lib/security/superAdminSession';
import { safeErrorResponse } from '@/lib/security/errorHandler';
import { getAcademyById } from '@/lib/academiesStore';
import {
  getAcademyFeatureFlags,
  upsertAcademyFeatureFlags,
  writeSuperAdminAuditLog,
  type PlanFeatureDefaults,
} from '@/lib/saasPlatformStore';

export const dynamic = 'force-dynamic';

const FLAG_KEYS: Array<keyof PlanFeatureDefaults> = [
  'portal_access_enabled',
  'ai_speaking_coach_enabled',
  'games_library_enabled',
  'parent_portal_enabled',
  'online_classes_enabled',
  'admissions_test_enabled',
  'whatsapp_alerts_enabled',
  'ai_crm_enabled',
  'fee_collection_enabled',
  'recorded_lectures_enabled',
  'shared_pdf_library_enabled',
  'pdf_uploader_enabled',
  'html_game_uploader_enabled',
  'activity_planner_enabled',
];

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = getSuperAdminSessionFromRequest(req);
  if (!session) {
    return NextResponse.json(
      { error: 'Super Admin authentication required' },
      { status: 401 }
    );
  }

  try {
    const { id } = await context.params;
    const academy = await getAcademyById(id);
    if (!academy) {
      return NextResponse.json({ error: 'Academy not found.' }, { status: 404 });
    }
    const features = await getAcademyFeatureFlags(academy.id);
    return NextResponse.json(
      { academyId: academy.id, features },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  } catch (err) {
    return safeErrorResponse(err, 'Failed to load feature flags');
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = getSuperAdminSessionFromRequest(req);
  if (!session) {
    return NextResponse.json(
      { error: 'Super Admin authentication required' },
      { status: 401 }
    );
  }

  try {
    const { id } = await context.params;
    const academy = await getAcademyById(id);
    if (!academy) {
      return NextResponse.json({ error: 'Academy not found.' }, { status: 404 });
    }

    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const raw =
      body.features && typeof body.features === 'object'
        ? (body.features as Record<string, unknown>)
        : body;

    const patch: Partial<PlanFeatureDefaults> = {};
    for (const key of FLAG_KEYS) {
      if (typeof raw[key] === 'boolean') {
        patch[key] = raw[key] as boolean;
      }
    }

    if (Object.keys(patch).length === 0) {
      return NextResponse.json(
        { error: 'No valid feature flag booleans provided.' },
        { status: 400 }
      );
    }

    const features = await upsertAcademyFeatureFlags(academy.id, patch);

    await writeSuperAdminAuditLog({
      actorEmail: session.email,
      academyId: academy.id,
      action: 'UPDATE_FEATURE_FLAGS',
      details: { slug: academy.slug, patch },
    });

    return NextResponse.json({ academyId: academy.id, features });
  } catch (err) {
    return safeErrorResponse(err, 'Failed to update feature flags');
  }
}
