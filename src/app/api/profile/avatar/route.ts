import { NextRequest, NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabaseServer';
import { getSessionFromRequest } from '@/lib/security/session';
import { patchCloudUser } from '@/lib/serverSyncRegistry';
import { safeErrorResponse } from '@/lib/security/errorHandler';

export const dynamic = 'force-dynamic';

const MAX_AVATAR_BYTES = 2 * 1024 * 1024; // 2 MB
const MAX_MULTIPART_BYTES = MAX_AVATAR_BYTES + 64 * 1024;

type VerifiedImageFormat = {
  ext: 'jpg' | 'png' | 'webp';
  mime: 'image/jpeg' | 'image/png' | 'image/webp';
};

/**
 * Inspect actual binary magic bytes rather than trusting the client-supplied MIME header.
 */
function detectImageFormatFromBytes(buf: Buffer): VerifiedImageFormat | null {
  if (buf.length < 12) return null;

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg' };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { ext: 'png', mime: 'image/png' };
  }

  // WEBP: "RIFF" <4-byte size> "WEBP"
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ext: 'webp', mime: 'image/webp' };
  }

  return null;
}

export async function POST(req: NextRequest) {
  try {
    const session = getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const contentLengthHeader = req.headers.get('content-length');
    if (contentLengthHeader) {
      const contentLength = Number(contentLengthHeader);
      if (Number.isFinite(contentLength) && contentLength > MAX_MULTIPART_BYTES) {
        return NextResponse.json(
          { error: 'Photo must be smaller than 2 MB.' },
          { status: 413 }
        );
      }
    }

    const contentType = req.headers.get('content-type') || '';

    if (contentType.includes('application/json')) {
      const body = await req.json().catch(() => null);
      if (body && body.remove === true) {
        await patchCloudUser(
          { id: session.userId, email: session.email },
          { avatar: '' }
        );
        return NextResponse.json({ success: true, avatar: null });
      }
      return NextResponse.json({ error: 'Invalid request payload' }, { status: 400 });
    }

    const formData = await req.formData();
    const file = formData.get('file');
    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'Image file is required' }, { status: 400 });
    }

    if (file.size <= 0 || file.size > MAX_AVATAR_BYTES) {
      return NextResponse.json(
        { error: 'Photo must be smaller than 2 MB.' },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    if (buffer.length > MAX_AVATAR_BYTES) {
      return NextResponse.json(
        { error: 'Photo must be smaller than 2 MB.' },
        { status: 400 }
      );
    }

    const verified = detectImageFormatFromBytes(buffer);
    if (!verified) {
      return NextResponse.json(
        { error: 'Invalid image file. Only genuine JPG, PNG, and WEBP images are supported.' },
        { status: 400 }
      );
    }

    const safeId = session.userId.replace(/[^a-zA-Z0-9_-]/g, '');
    const storagePath = `avatars/${safeId}-${Date.now()}.${verified.ext}`;

    const { error: uploadError } = await supabaseServer.storage
      .from('study-materials')
      .upload(storagePath, buffer, {
        contentType: verified.mime,
        upsert: true,
        cacheControl: '3600',
      });

    if (uploadError) {
      return safeErrorResponse(uploadError, 'Failed to upload profile photo', 500);
    }

    const { data: urlData } = supabaseServer.storage
      .from('study-materials')
      .getPublicUrl(storagePath);

    const avatarUrl = urlData.publicUrl;

    await patchCloudUser(
      { id: session.userId, email: session.email },
      { avatar: avatarUrl }
    );

    return NextResponse.json({ success: true, avatar: avatarUrl });
  } catch (err: any) {
    return safeErrorResponse(err, 'Failed to update profile photo', 500);
  }
}
