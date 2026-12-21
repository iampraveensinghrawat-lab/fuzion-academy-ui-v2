import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/security/session';
import { resolveSessionAcademyId } from '@/lib/tenantContext';
import {
  getAcademyById,
  isValidHex,
  updateAcademy,
} from '@/lib/academiesStore';
import { safeErrorResponse } from '@/lib/security/errorHandler';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const session = getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }
  if (session.role !== 'admin') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  try {
    const academyId = resolveSessionAcademyId(session);
    const academy = await getAcademyById(academyId);
    if (!academy) {
      return NextResponse.json({ error: 'Academy not found.' }, { status: 404 });
    }

    return NextResponse.json(
      {
        branding: {
          academyId: academy.id,
          slug: academy.slug,
          name: academy.name,
          logoUrl: academy.logoUrl,
          primaryHex: academy.primaryHex,
          secondaryHex: academy.secondaryHex || '#082F1E',
          textHex: academy.textHex || '#141816',
          canEditBranding: Boolean(academy.canEditBranding),
        },
      },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  } catch (err) {
    return safeErrorResponse(err, 'Failed to load branding settings');
  }
}

export async function PATCH(req: NextRequest) {
  const session = getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }
  if (session.role !== 'admin') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  try {
    const academyId = resolveSessionAcademyId(session);
    const academy = await getAcademyById(academyId);
    if (!academy) {
      return NextResponse.json({ error: 'Academy not found.' }, { status: 404 });
    }
    if (!academy.canEditBranding) {
      return NextResponse.json(
        { error: 'Branding editing permission has not been enabled for your center.' },
        { status: 403 }
      );
    }

    const body = (await req.json().catch(() => ({}))) as {
      logoUrl?: string | null;
      primaryHex?: string;
      secondaryHex?: string;
      textHex?: string;
    };

    if (body.primaryHex !== undefined && !isValidHex(body.primaryHex)) {
      return NextResponse.json(
        { error: 'Primary color must be a valid #RRGGBB hex code.' },
        { status: 400 }
      );
    }
    if (body.secondaryHex !== undefined && !isValidHex(body.secondaryHex)) {
      return NextResponse.json(
        { error: 'Secondary color must be a valid #RRGGBB hex code.' },
        { status: 400 }
      );
    }
    if (body.textHex !== undefined && !isValidHex(body.textHex)) {
      return NextResponse.json(
        { error: 'Text color must be a valid #RRGGBB hex code.' },
        { status: 400 }
      );
    }

    let safeLogoUrl: string | null | undefined = undefined;
    if (body.logoUrl === null || body.logoUrl === '') {
      safeLogoUrl = null;
    } else if (typeof body.logoUrl === 'string') {
      const trimmed = body.logoUrl.trim();
      if (trimmed.startsWith('https://') || trimmed.startsWith('http://') || trimmed.startsWith('/')) {
        safeLogoUrl = trimmed;
      } else {
        return NextResponse.json({ error: 'Invalid logo URL.' }, { status: 400 });
      }
    }

    const result = await updateAcademy({
      id: academy.id,
      logoUrl: safeLogoUrl,
      primaryHex: body.primaryHex,
      secondaryHex: body.secondaryHex,
      textHex: body.textHex,
    });

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json({
      branding: {
        academyId: result.academy.id,
        slug: result.academy.slug,
        name: result.academy.name,
        logoUrl: result.academy.logoUrl,
        primaryHex: result.academy.primaryHex,
        secondaryHex: result.academy.secondaryHex || '#082F1E',
        textHex: result.academy.textHex || '#141816',
        canEditBranding: Boolean(result.academy.canEditBranding),
      },
    });
  } catch (err) {
    return safeErrorResponse(err, 'Failed to update branding settings');
  }
}
