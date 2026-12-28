import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/security/session';
import { resolveSessionAcademyId } from '@/lib/tenantContext';
import { getAcademyById, updateAcademy } from '@/lib/academiesStore';
import { getAcademyFeatureFlags } from '@/lib/saasPlatformStore';
import { safeErrorResponse } from '@/lib/security/errorHandler';
import { UPI_ID_RE } from '@/lib/feeStore';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const session = getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }
  if (session.role !== 'admin') {
    return NextResponse.json({ error: 'Forbidden: administrator access required' }, { status: 403 });
  }

  try {
    const academyId = resolveSessionAcademyId(session);
    const [academy, flags] = await Promise.all([
      getAcademyById(academyId),
      getAcademyFeatureFlags(academyId),
    ]);
    if (!academy) {
      return NextResponse.json({ error: 'Academy not found.' }, { status: 404 });
    }

    return NextResponse.json(
      {
        paymentSettings: {
          academyId: academy.id,
          slug: academy.slug,
          name: academy.name,
          upiId: academy.upiId || '',
          upiPayee: academy.upiPayee || academy.name,
          upiQrUrl: academy.upiQrUrl || '',
          feeCollectionEnabled: flags.fee_collection_enabled !== false,
        },
      },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  } catch (err) {
    return safeErrorResponse(err, 'Failed to load payment settings');
  }
}

export async function PATCH(req: NextRequest) {
  const session = getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }
  if (session.role !== 'admin') {
    return NextResponse.json({ error: 'Forbidden: administrator access required' }, { status: 403 });
  }

  try {
    const academyId = resolveSessionAcademyId(session);
    const [academy, flags] = await Promise.all([
      getAcademyById(academyId),
      getAcademyFeatureFlags(academyId),
    ]);
    if (!academy) {
      return NextResponse.json({ error: 'Academy not found.' }, { status: 404 });
    }
    if (!flags.fee_collection_enabled) {
      return NextResponse.json(
        { error: 'Online Fee Collection is disabled for this coaching center.' },
        { status: 403 }
      );
    }

    const body = (await req.json().catch(() => ({}))) as {
      upiId?: string | null;
      upiPayee?: string | null;
      upiQrUrl?: string | null;
    };

    let safeUpiId: string | null | undefined = undefined;
    if (body.upiId !== undefined) {
      const trimmed = typeof body.upiId === 'string' ? body.upiId.trim() : '';
      if (!trimmed) {
        safeUpiId = null;
      } else if (!UPI_ID_RE.test(trimmed)) {
        return NextResponse.json(
          { error: 'Please enter a valid UPI ID (e.g. academy@ybl or name@okaxis).' },
          { status: 400 }
        );
      } else {
        safeUpiId = trimmed;
      }
    }

    let safePayee: string | null | undefined = undefined;
    if (body.upiPayee !== undefined) {
      const trimmed = typeof body.upiPayee === 'string' ? body.upiPayee.trim().slice(0, 80) : '';
      safePayee = trimmed || null;
    }

    let safeQrUrl: string | null | undefined = undefined;
    if (body.upiQrUrl !== undefined) {
      const trimmed = typeof body.upiQrUrl === 'string' ? body.upiQrUrl.trim() : '';
      if (!trimmed) {
        safeQrUrl = null;
      } else if (
        (trimmed.startsWith('https://') || trimmed.startsWith('http://') || trimmed.startsWith('/')) &&
        !trimmed.startsWith('//')
      ) {
        safeQrUrl = trimmed;
      } else {
        return NextResponse.json({ error: 'Invalid UPI QR image URL.' }, { status: 400 });
      }
    }

    const result = await updateAcademy({
      id: academy.id,
      upiId: safeUpiId,
      upiPayee: safePayee,
      upiQrUrl: safeQrUrl,
    });

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json({
      success: true,
      paymentSettings: {
        academyId: result.academy.id,
        slug: result.academy.slug,
        name: result.academy.name,
        upiId: result.academy.upiId || '',
        upiPayee: result.academy.upiPayee || result.academy.name,
        upiQrUrl: result.academy.upiQrUrl || '',
        feeCollectionEnabled: true,
      },
    });
  } catch (err) {
    return safeErrorResponse(err, 'Failed to update payment settings');
  }
}
