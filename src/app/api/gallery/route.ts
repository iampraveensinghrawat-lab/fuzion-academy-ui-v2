import { NextRequest, NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabaseServer';
import { getSessionFromRequest } from '@/lib/security/session';
import { safeErrorResponse } from '@/lib/security/errorHandler';
import { isSameAcademy, resolveSessionAcademyId } from '@/lib/tenantContext';
import { getAcademyBySlug } from '@/lib/academiesStore';
import {
  checkAcademyAccessById,
  checkAcademyServiceEnabled,
} from '@/lib/academyAccessGuard';
import {
  VALID_GALLERY_CATEGORIES,
  buildCenterGalleryStoragePath,
  isPathOwnedByAcademy,
  type GalleryAlbumCategory,
} from '@/lib/activityPlannerRules';

export const dynamic = 'force-dynamic';

const MAX_GALLERY_IMAGE_BYTES = 5 * 1024 * 1024;
const GALLERY_BUCKET = 'center-gallery';
const FALLBACK_BUCKET = 'study-materials';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isMissingTableError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  const code = (error.code || '').toUpperCase();
  const msg = (error.message || '').toLowerCase();
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    msg.includes('could not find the table') ||
    msg.includes('does not exist')
  );
}

function detectImageFormat(buffer: Buffer): { mime: string; ext: 'jpg' | 'png' | 'webp' } | null {
  if (buffer.length < 12) return null;
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mime: 'image/jpeg', ext: 'jpg' };
  }
  // PNG: 89 50 4E 47
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return { mime: 'image/png', ext: 'png' };
  }
  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { mime: 'image/webp', ext: 'webp' };
  }
  return null;
}

async function uploadGalleryImage(
  buffer: Buffer,
  storagePath: string,
  mime: string
): Promise<{ publicUrl: string; storedPath: string }> {
  const primary = await supabaseServer.storage
    .from(GALLERY_BUCKET)
    .upload(storagePath, buffer, { contentType: mime, upsert: true });

  if (!primary.error) {
    const { data } = supabaseServer.storage.from(GALLERY_BUCKET).getPublicUrl(storagePath);
    return { publicUrl: data.publicUrl, storedPath: storagePath };
  }

  await supabaseServer.storage.createBucket(GALLERY_BUCKET, { public: true }).catch(() => {});
  const retryPrimary = await supabaseServer.storage
    .from(GALLERY_BUCKET)
    .upload(storagePath, buffer, { contentType: mime, upsert: true });

  if (!retryPrimary.error) {
    const { data } = supabaseServer.storage.from(GALLERY_BUCKET).getPublicUrl(storagePath);
    return { publicUrl: data.publicUrl, storedPath: storagePath };
  }

  const fallbackPath = `gallery/${storagePath}`;
  const fallback = await supabaseServer.storage
    .from(FALLBACK_BUCKET)
    .upload(fallbackPath, buffer, { contentType: mime, upsert: true });

  if (!fallback.error) {
    const { data } = supabaseServer.storage.from(FALLBACK_BUCKET).getPublicUrl(fallbackPath);
    return { publicUrl: data.publicUrl, storedPath: fallbackPath };
  }

  throw new Error(
    retryPrimary.error?.message || primary.error?.message || fallback.error?.message || 'Storage upload failed'
  );
}

function mapGalleryRow(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    academyId: String(row.academy_id),
    activityId: row.activity_id ? String(row.activity_id) : null,
    albumCategory: String(row.album_category) as GalleryAlbumCategory,
    albumTitle: String(row.album_title),
    caption: row.caption ? String(row.caption) : null,
    eventDate: String(row.event_date),
    storagePath: String(row.storage_path),
    imageUrl: String(row.image_url),
    isPublicPromo: Boolean(row.is_public_promo),
    uploadedBy: row.uploaded_by ? String(row.uploaded_by) : null,
    createdAt: String(row.created_at),
  };
}

export async function GET(req: NextRequest) {
  try {
    const publicSlug = req.nextUrl.searchParams.get('publicSlug')?.trim().toLowerCase() || '';

    // Public Promotion Posters Mode — strictly exposes ONLY opted-in promotion posters
    if (publicSlug) {
      const academy = await getAcademyBySlug(publicSlug);
      if (!academy) {
        return NextResponse.json({ items: [] });
      }
      const access = await checkAcademyAccessById(academy.id);
      if (!access.allowed) {
        return NextResponse.json({ items: [] });
      }
      const enabled = await checkAcademyServiceEnabled(academy.id, 'activity_planner_enabled');
      if (!enabled) {
        return NextResponse.json({ items: [] });
      }

      const { data, error } = await supabaseServer
        .from('center_gallery_items')
        .select('id, album_title, caption, event_date, image_url, created_at')
        .eq('academy_id', academy.id)
        .eq('album_category', 'promotion')
        .eq('is_public_promo', true)
        .order('created_at', { ascending: false })
        .limit(12);

      if (error) {
        if (isMissingTableError(error)) return NextResponse.json({ items: [] });
        return safeErrorResponse(error, 'Failed to load public posters', 500);
      }

      const items = (data || []).map((row: Record<string, unknown>) => ({
        id: String(row.id),
        albumTitle: String(row.album_title),
        caption: row.caption ? String(row.caption) : null,
        eventDate: String(row.event_date),
        imageUrl: String(row.image_url),
      }));

      return NextResponse.json(
        { items },
        { headers: { 'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60' } }
      );
    }

    // Authenticated Center Gallery Mode
    const session = getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const sessionAcademyId = resolveSessionAcademyId(session);
    const access = await checkAcademyAccessById(sessionAcademyId);
    if (!access.allowed) {
      return NextResponse.json(
        { error: 'This coaching center portal is currently paused or unavailable.' },
        { status: 403 }
      );
    }
    const enabled = await checkAcademyServiceEnabled(
      sessionAcademyId,
      'activity_planner_enabled'
    );
    if (!enabled) {
      return NextResponse.json(
        { error: 'Activity Planner & Gallery is disabled for this coaching center.' },
        { status: 403 }
      );
    }

    const categoryFilter = req.nextUrl.searchParams.get('category')?.trim() || '';
    const activityIdFilter = req.nextUrl.searchParams.get('activityId')?.trim() || '';

    let query = supabaseServer
      .from('center_gallery_items')
      .select('*')
      .eq('academy_id', sessionAcademyId)
      .order('event_date', { ascending: false })
      .order('created_at', { ascending: false });

    if (categoryFilter && VALID_GALLERY_CATEGORIES.has(categoryFilter as GalleryAlbumCategory)) {
      query = query.eq('album_category', categoryFilter);
    }
    if (activityIdFilter && UUID_RE.test(activityIdFilter)) {
      query = query.eq('activity_id', activityIdFilter);
    }

    const { data, error } = await query;
    if (error) {
      if (isMissingTableError(error)) {
        return NextResponse.json({ items: [], schemaMissing: true });
      }
      return safeErrorResponse(error, 'Failed to load gallery items', 500);
    }

    const items = (data || [])
      .filter((r: any) => isSameAcademy(r.academy_id, sessionAcademyId))
      .map((r: any) => mapGalleryRow(r as Record<string, unknown>));

    return NextResponse.json(
      { items, schemaMissing: false },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  } catch (err) {
    return safeErrorResponse(err, 'Failed to load center gallery', 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }
    if (session.role !== 'admin' && session.role !== 'teacher') {
      return NextResponse.json({ error: 'Forbidden: faculty access required' }, { status: 403 });
    }

    const sessionAcademyId = resolveSessionAcademyId(session);
    const access = await checkAcademyAccessById(sessionAcademyId);
    if (!access.allowed) {
      return NextResponse.json(
        { error: 'This coaching center portal is currently paused or unavailable.' },
        { status: 403 }
      );
    }
    const enabled = await checkAcademyServiceEnabled(
      sessionAcademyId,
      'activity_planner_enabled'
    );
    if (!enabled) {
      return NextResponse.json(
        { error: 'Activity Planner & Gallery is disabled for this coaching center.' },
        { status: 403 }
      );
    }

    const formData = await req.formData();
    const file = formData.get('file') as File | null;
    const albumCategory = String(formData.get('albumCategory') || '').trim() as GalleryAlbumCategory;
    const albumTitle = String(formData.get('albumTitle') || '').trim().slice(0, 140);
    const caption = String(formData.get('caption') || '').trim().slice(0, 400) || null;
    const eventDateRaw = String(formData.get('eventDate') || '').trim();
    const eventDate = DATE_RE.test(eventDateRaw) ? eventDateRaw : new Date().toISOString().slice(0, 10);
    const activityIdRaw = String(formData.get('activityId') || '').trim();
    const activityId = UUID_RE.test(activityIdRaw) ? activityIdRaw : null;
    const isPublicPromo =
      albumCategory === 'promotion' &&
      String(formData.get('isPublicPromo') || '').toLowerCase() === 'true';

    if (!file) {
      return NextResponse.json({ error: 'Image file is required.' }, { status: 400 });
    }
    if (file.size <= 0 || file.size > MAX_GALLERY_IMAGE_BYTES) {
      return NextResponse.json({ error: 'Image must be smaller than 5 MB.' }, { status: 413 });
    }
    if (!VALID_GALLERY_CATEGORIES.has(albumCategory)) {
      return NextResponse.json({ error: 'Invalid album category.' }, { status: 400 });
    }
    if (!albumTitle) {
      return NextResponse.json({ error: 'Album title is required.' }, { status: 400 });
    }

    // If linked to an activity, confirm the activity belongs to the same academy
    if (activityId) {
      const { data: act } = await supabaseServer
        .from('center_activities')
        .select('id, academy_id')
        .eq('id', activityId)
        .eq('academy_id', sessionAcademyId)
        .maybeSingle();
      if (!act || !isSameAcademy(act.academy_id, sessionAcademyId)) {
        return NextResponse.json({ error: 'Linked activity not found for this center.' }, { status: 404 });
      }
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const detected = detectImageFormat(buffer);
    if (!detected) {
      return NextResponse.json(
        { error: 'Only valid JPEG, PNG, or WebP images are allowed.' },
        { status: 400 }
      );
    }

    const safeFileName = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${detected.ext}`;
    const relativePath = buildCenterGalleryStoragePath(sessionAcademyId, albumCategory, safeFileName);
    const { publicUrl, storedPath } = await uploadGalleryImage(buffer, relativePath, detected.mime);

    const { data: inserted, error: insErr } = await supabaseServer
      .from('center_gallery_items')
      .insert({
        academy_id: sessionAcademyId,
        activity_id: activityId,
        album_category: albumCategory,
        album_title: albumTitle,
        caption,
        event_date: eventDate,
        storage_path: storedPath,
        image_url: publicUrl,
        is_public_promo: isPublicPromo,
        uploaded_by: session.email,
      })
      .select('*')
      .single();

    if (insErr) {
      if (isMissingTableError(insErr)) {
        return NextResponse.json(
          { error: 'Please run the Activity Planner SQL migration in Supabase first.' },
          { status: 503 }
        );
      }
      return safeErrorResponse(insErr, 'Failed to save gallery photo record', 500);
    }

    return NextResponse.json({
      success: true,
      item: mapGalleryRow(inserted as Record<string, unknown>),
    });
  } catch (err) {
    return safeErrorResponse(err, 'Failed to upload gallery photo', 500);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }
    if (session.role !== 'admin' && session.role !== 'teacher') {
      return NextResponse.json({ error: 'Forbidden: faculty access required' }, { status: 403 });
    }

    const sessionAcademyId = resolveSessionAcademyId(session);
    const access = await checkAcademyAccessById(sessionAcademyId);
    if (!access.allowed) {
      return NextResponse.json(
        { error: 'This coaching center portal is currently paused or unavailable.' },
        { status: 403 }
      );
    }
    const enabled = await checkAcademyServiceEnabled(
      sessionAcademyId,
      'activity_planner_enabled'
    );
    if (!enabled) {
      return NextResponse.json(
        { error: 'Activity Planner & Gallery is disabled for this coaching center.' },
        { status: 403 }
      );
    }

    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const id = String(body.id || '').trim();
    if (!UUID_RE.test(id)) {
      return NextResponse.json({ error: 'Valid gallery item ID is required.' }, { status: 400 });
    }

    const { data: existing } = await supabaseServer
      .from('center_gallery_items')
      .select('*')
      .eq('id', id)
      .eq('academy_id', sessionAcademyId)
      .maybeSingle();

    if (!existing || !isSameAcademy(existing.academy_id, sessionAcademyId)) {
      return NextResponse.json({ error: 'Gallery photo not found.' }, { status: 404 });
    }

    const patch: Record<string, unknown> = {};
    if (typeof body.albumTitle === 'string' && body.albumTitle.trim()) {
      patch.album_title = body.albumTitle.trim().slice(0, 140);
    }
    if (typeof body.caption === 'string') {
      patch.caption = body.caption.trim().slice(0, 400) || null;
    }
    if (typeof body.isPublicPromo === 'boolean') {
      patch.is_public_promo =
        existing.album_category === 'promotion' ? body.isPublicPromo : false;
    }

    const { data: updated, error } = await supabaseServer
      .from('center_gallery_items')
      .update(patch)
      .eq('id', id)
      .eq('academy_id', sessionAcademyId)
      .select('*')
      .single();

    if (error) {
      return safeErrorResponse(error, 'Failed to update gallery item', 500);
    }
    return NextResponse.json({
      success: true,
      item: mapGalleryRow(updated as Record<string, unknown>),
    });
  } catch (err) {
    return safeErrorResponse(err, 'Failed to update gallery item', 500);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const session = getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }
    if (session.role !== 'admin' && session.role !== 'teacher') {
      return NextResponse.json({ error: 'Forbidden: faculty access required' }, { status: 403 });
    }

    const sessionAcademyId = resolveSessionAcademyId(session);
    const access = await checkAcademyAccessById(sessionAcademyId);
    if (!access.allowed) {
      return NextResponse.json(
        { error: 'This coaching center portal is currently paused or unavailable.' },
        { status: 403 }
      );
    }
    const enabled = await checkAcademyServiceEnabled(
      sessionAcademyId,
      'activity_planner_enabled'
    );
    if (!enabled) {
      return NextResponse.json(
        { error: 'Activity Planner & Gallery is disabled for this coaching center.' },
        { status: 403 }
      );
    }

    const id = req.nextUrl.searchParams.get('id')?.trim() || '';
    if (!UUID_RE.test(id)) {
      return NextResponse.json({ error: 'Valid gallery item ID is required.' }, { status: 400 });
    }

    const { data: existing } = await supabaseServer
      .from('center_gallery_items')
      .select('*')
      .eq('id', id)
      .eq('academy_id', sessionAcademyId)
      .maybeSingle();

    if (!existing || !isSameAcademy(existing.academy_id, sessionAcademyId)) {
      return NextResponse.json({ error: 'Gallery photo not found.' }, { status: 404 });
    }

    const rawPath = String(existing.storage_path || '');
    const normalizedForCheck = rawPath.startsWith('gallery/') ? rawPath.slice('gallery/'.length) : rawPath;
    if (rawPath && isPathOwnedByAcademy(normalizedForCheck, sessionAcademyId)) {
      const bucket = rawPath.startsWith('gallery/') ? FALLBACK_BUCKET : GALLERY_BUCKET;
      await supabaseServer.storage.from(bucket).remove([rawPath]).catch(() => {});
    }

    const { error } = await supabaseServer
      .from('center_gallery_items')
      .delete()
      .eq('id', id)
      .eq('academy_id', sessionAcademyId);

    if (error) {
      return safeErrorResponse(error, 'Failed to delete gallery photo', 500);
    }
    return NextResponse.json({ success: true });
  } catch (err) {
    return safeErrorResponse(err, 'Failed to delete gallery photo', 500);
  }
}
