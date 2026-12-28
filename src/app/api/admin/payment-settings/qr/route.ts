import { NextRequest, NextResponse } from 'next/server';
import { getSuperAdminSessionFromRequest } from '@/lib/security/superAdminSession';
import { getSessionFromRequest } from '@/lib/security/session';
import { resolveSessionAcademyId } from '@/lib/tenantContext';
import { getAcademyById } from '@/lib/academiesStore';
import { getAcademyFeatureFlags } from '@/lib/saasPlatformStore';
import { isSupabaseServerConfigured, supabaseServer } from '@/lib/supabaseServer';
import { safeErrorResponse } from '@/lib/security/errorHandler';

export const dynamic = 'force-dynamic';

const ALLOWED_MIME = new Map<string, string>([
  ['image/png', 'png'],
  ['image/jpeg', 'jpg'],
  ['image/jpg', 'jpg'],
  ['image/webp', 'webp'],
]);

const MAX_SIZE_BYTES = 2 * 1024 * 1024; // 2 MB

function sanitizeFolderSegment(raw: string): string {
  const clean = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '')
    .slice(0, 64);
  return clean || 'draft';
}

export async function POST(req: NextRequest) {
  const superAdmin = getSuperAdminSessionFromRequest(req);
  const userSession = superAdmin ? null : getSessionFromRequest(req);

  if (!superAdmin && !userSession) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }

  if (!isSupabaseServerConfigured) {
    return NextResponse.json(
      { error: 'Supabase Storage is not configured.' },
      { status: 503 }
    );
  }

  try {
    const formData = await req.formData();
    let scopeId = 'draft';

    if (superAdmin) {
      const requestedId = String(formData.get('academyId') || '').trim();
      scopeId = requestedId ? sanitizeFolderSegment(requestedId) : 'draft';
    } else if (userSession) {
      if (userSession.role !== 'admin') {
        return NextResponse.json(
          { error: 'Only authorized administrators can upload payment QR codes.' },
          { status: 403 }
        );
      }
      const academyId = resolveSessionAcademyId(userSession);
      const [academy, flags] = await Promise.all([
        getAcademyById(academyId),
        getAcademyFeatureFlags(academyId),
      ]);
      if (!academy) {
        return NextResponse.json({ error: 'Academy not found.' }, { status: 404 });
      }
      if (!flags.fee_collection_enabled) {
        return NextResponse.json(
          { error: 'Online Fee Collection is disabled for your center.' },
          { status: 403 }
        );
      }
      scopeId = sanitizeFolderSegment(academy.id);
    }

    const file = formData.get('file');
    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'QR image file is required.' }, { status: 400 });
    }
    const ext = ALLOWED_MIME.get(file.type.toLowerCase());
    if (!ext) {
      return NextResponse.json(
        { error: 'Only PNG, JPG, or WEBP images are allowed.' },
        { status: 400 }
      );
    }
    if (file.size <= 0 || file.size > MAX_SIZE_BYTES) {
      return NextResponse.json(
        { error: 'QR image must be smaller than 2 MB.' },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const storagePath = `branding/upi-qr/${scopeId}/qr-${Date.now()}.${ext}`;

    const { error } = await supabaseServer.storage
      .from('study-materials')
      .upload(storagePath, buffer, {
        contentType: file.type,
        upsert: true,
      });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const { data } = supabaseServer.storage
      .from('study-materials')
      .getPublicUrl(storagePath);

    return NextResponse.json({ url: data.publicUrl, path: storagePath });
  } catch (err) {
    return safeErrorResponse(err, 'Failed to upload UPI QR image');
  }
}
