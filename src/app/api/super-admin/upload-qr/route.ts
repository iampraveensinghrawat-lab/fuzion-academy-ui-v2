import { NextRequest, NextResponse } from 'next/server';
import { getSuperAdminSessionFromRequest } from '@/lib/security/superAdminSession';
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

export async function POST(req: NextRequest) {
  const session = getSuperAdminSessionFromRequest(req);
  if (!session) {
    return NextResponse.json(
      { error: 'Super Admin authentication required' },
      { status: 401 }
    );
  }

  if (!isSupabaseServerConfigured) {
    return NextResponse.json(
      { error: 'Supabase Storage is not configured.' },
      { status: 503 }
    );
  }

  try {
    const formData = await req.formData();
    const file = formData.get('file');
    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'Image file is required.' }, { status: 400 });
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
        { error: 'Image must be smaller than 2 MB.' },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const storagePath = `platform/billing-qr-${Date.now()}.${ext}`;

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

    return NextResponse.json({ url: data.publicUrl });
  } catch (err) {
    return safeErrorResponse(err, 'Failed to upload QR image');
  }
}
