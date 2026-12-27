import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/security/session';
import { safeErrorResponse } from '@/lib/security/errorHandler';
import { readPrivateJson, writePrivateJson } from '@/lib/security/privateStorage';
import { getAcademyBySlug } from '@/lib/academiesStore';
import { DEFAULT_ACADEMY_ID, resolveSessionAcademyId } from '@/lib/tenantContext';

export const dynamic = 'force-dynamic';

export interface AcademyPromoCard {
  enabled: boolean;
  badge: string;
  description: string;
  ctaLabel: string;
  ctaUrl: string;
  updatedAt?: string;
}

function getStoragePath(academyId: string): string {
  const safeId = academyId.replace(/[^a-zA-Z0-9_-]/g, '') || 'default';
  return `academies/${safeId}/promo-card.json`;
}

function sanitizeUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim().slice(0, 500);
  if (!trimmed) return '';
  if (/^(https?:\/\/|tel:|mailto:|\/)/i.test(trimmed) && !/^\/\//.test(trimmed)) {
    return trimmed;
  }
  return '';
}

function sanitizePromoCard(raw: Record<string, unknown>): AcademyPromoCard {
  return {
    enabled: Boolean(raw.enabled),
    badge: typeof raw.badge === 'string' ? raw.badge.trim().slice(0, 60) : '',
    description: typeof raw.description === 'string' ? raw.description.trim().slice(0, 180) : '',
    ctaLabel: typeof raw.ctaLabel === 'string' ? raw.ctaLabel.trim().slice(0, 40) : '',
    ctaUrl: sanitizeUrl(raw.ctaUrl),
    updatedAt: new Date().toISOString(),
  };
}

export async function GET(req: NextRequest) {
  try {
    const slugParam = req.nextUrl.searchParams.get('academy')?.trim().toLowerCase() || '';
    const session = getSessionFromRequest(req);

    let academyId = '';
    if (session) {
      academyId = resolveSessionAcademyId(session);
    } else if (slugParam) {
      const academy = await getAcademyBySlug(slugParam).catch(() => null);
      if (academy) {
        academyId = academy.id;
      } else {
        return NextResponse.json(
          { promoCard: null },
          { headers: { 'Cache-Control': 'no-store, max-age=0' } }
        );
      }
    } else {
      academyId = DEFAULT_ACADEMY_ID;
    }

    const res = await readPrivateJson<AcademyPromoCard>(getStoragePath(academyId));
    if (!res.ok || !res.data || typeof res.data !== 'object') {
      return NextResponse.json(
        { promoCard: null },
        { headers: { 'Cache-Control': 'no-store, max-age=0' } }
      );
    }

    const card: AcademyPromoCard = {
      enabled: Boolean(res.data.enabled),
      badge: typeof res.data.badge === 'string' ? res.data.badge : '',
      description: typeof res.data.description === 'string' ? res.data.description : '',
      ctaLabel: typeof res.data.ctaLabel === 'string' ? res.data.ctaLabel : '',
      ctaUrl: sanitizeUrl(res.data.ctaUrl),
      updatedAt: typeof res.data.updatedAt === 'string' ? res.data.updatedAt : undefined,
    };

    return NextResponse.json(
      { promoCard: card },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  } catch (err: unknown) {
    return safeErrorResponse(err, 'Failed to load promo card', 500);
  }
}

export async function PUT(req: NextRequest) {
  try {
    const session = getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }
    if (session.role !== 'admin') {
      return NextResponse.json({ error: 'Forbidden: administrator access required' }, { status: 403 });
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid JSON request body' }, { status: 400 });
    }

    const card = sanitizePromoCard(body as Record<string, unknown>);
    if (card.enabled && (!card.badge || !card.ctaLabel)) {
      return NextResponse.json(
        { error: 'Badge title and button label are required when the promo card is enabled.' },
        { status: 400 }
      );
    }
    if (
      typeof (body as Record<string, unknown>).ctaUrl === 'string' &&
      String((body as Record<string, unknown>).ctaUrl).trim() !== '' &&
      !card.ctaUrl
    ) {
      return NextResponse.json(
        { error: 'Button URL must start with https://, http://, tel:, mailto:, or /.' },
        { status: 400 }
      );
    }

    const academyId = resolveSessionAcademyId(session);
    const writeRes = await writePrivateJson(getStoragePath(academyId), card);
    if (!writeRes.ok) {
      return NextResponse.json({ error: 'Failed to save promo card' }, { status: 500 });
    }

    return NextResponse.json(
      { success: true, promoCard: card },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  } catch (err: unknown) {
    return safeErrorResponse(err, 'Failed to save promo card', 500);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const session = getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }
    if (session.role !== 'admin') {
      return NextResponse.json({ error: 'Forbidden: administrator access required' }, { status: 403 });
    }

    const academyId = resolveSessionAcademyId(session);
    const disabledCard: AcademyPromoCard = {
      enabled: false,
      badge: '',
      description: '',
      ctaLabel: '',
      ctaUrl: '',
      updatedAt: new Date().toISOString(),
    };
    const writeRes = await writePrivateJson(getStoragePath(academyId), disabledCard);
    if (!writeRes.ok) {
      return NextResponse.json({ error: 'Failed to clear promo card' }, { status: 500 });
    }

    return NextResponse.json(
      { success: true, promoCard: null },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  } catch (err: unknown) {
    return safeErrorResponse(err, 'Failed to clear promo card', 500);
  }
}
