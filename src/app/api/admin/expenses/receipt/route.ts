import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/security/session';
import { resolveSessionAcademyId } from '@/lib/tenantContext';
import { isSupabaseServerConfigured, supabaseServer } from '@/lib/supabaseServer';
import { safeErrorResponse } from '@/lib/security/errorHandler';

export const dynamic = 'force-dynamic';

const ALLOWED_MIME = new Map<string, string>([
  ['image/png', 'png'],
  ['image/jpeg', 'jpg'],
  ['image/jpg', 'jpg'],
  ['image/webp', 'webp'],
  ['application/pdf', 'pdf'],
]);

const MAX_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

function sanitizeFolderSegment(raw: string): string {
  const clean = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '')
    .slice(0, 64);
  return clean || 'default';
}

function matchesMagicBytes(buffer: Buffer, ext: string): boolean {
  if (ext === 'png') {
    return (
      buffer.length >= 8 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  if (ext === 'jpg') {
    return (
      buffer.length >= 3 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff
    );
  }
  if (ext === 'webp') {
    return (
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  if (ext === 'pdf') {
    return buffer.length >= 5 && buffer.subarray(0, 5).toString('ascii') === '%PDF-';
  }
  return false;
}

export async function POST(req: NextRequest) {
  const session = getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }
  if (session.role !== 'admin') {
    return NextResponse.json(
      { error: 'Forbidden: administrator access required' },
      { status: 403 }
    );
  }
  if (!isSupabaseServerConfigured) {
    return NextResponse.json(
      { error: 'Supabase Storage is not configured.' },
      { status: 503 }
    );
  }

  const sessionAcademyId = resolveSessionAcademyId(session);
  const safeAcademyId = sanitizeFolderSegment(sessionAcademyId);

  try {
    const formData = await req.formData();
    const file = formData.get('file');
    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'Receipt file is required.' }, { status: 400 });
    }

    const normalizedType = (file.type || '').trim().toLowerCase();
    const ext = ALLOWED_MIME.get(normalizedType);
    if (!ext) {
      return NextResponse.json(
        { error: 'Only PNG, JPG, WEBP, or PDF files are allowed.' },
        { status: 400 }
      );
    }

    if (file.size <= 0 || file.size > MAX_SIZE_BYTES) {
      return NextResponse.json(
        { error: 'Receipt file must be smaller than 5 MB.' },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    if (!matchesMagicBytes(buffer, ext)) {
      return NextResponse.json(
        { error: 'File contents do not match the declared file type.' },
        { status: 400 }
      );
    }

    const suffix = crypto.randomBytes(4).toString('hex');
    const storagePath = `expenses/${safeAcademyId}/receipt-${Date.now()}-${suffix}.${ext}`;
    const contentType = normalizedType === 'image/jpg' ? 'image/jpeg' : normalizedType;

    const { error } = await supabaseServer.storage
      .from('study-materials')
      .upload(storagePath, buffer, {
        contentType,
        upsert: false,
      });

    if (error) {
      return safeErrorResponse(error, 'Failed to upload expense receipt');
    }

    const { data } = supabaseServer.storage
      .from('study-materials')
      .getPublicUrl(storagePath);

    return NextResponse.json({ url: data.publicUrl, path: storagePath });
  } catch (err) {
    return safeErrorResponse(err, 'Failed to upload expense receipt');
  }
}
