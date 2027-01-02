import { NextRequest, NextResponse } from 'next/server';
import { getAcademyBySlug, sanitizePublicAcademy } from '@/lib/academiesStore';
import { getAcademyFeatureFlags } from '@/lib/saasPlatformStore';
import { safeErrorResponse } from '@/lib/security/errorHandler';

export const dynamic = 'force-dynamic';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const academy = await getAcademyBySlug(slug);
    if (!academy) {
      return NextResponse.json({ error: 'Coaching center not found' }, { status: 404 });
    }

    const features = await getAcademyFeatureFlags(academy.id);
    return NextResponse.json(
      { academy: sanitizePublicAcademy(academy), features },
      { headers: { 'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60' } }
    );
  } catch (err) {
    return safeErrorResponse(err, 'Failed to load coaching center');
  }
}
