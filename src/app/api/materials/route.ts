import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { isSupabaseServerConfigured, supabaseServer } from '@/lib/supabaseServer';
import {
  VALID_MATERIAL_CATEGORIES,
  VALID_MATERIAL_LEVELS,
  validateMaterialInput,
} from '@/lib/security/validator';
import { safeErrorResponse } from '@/lib/security/errorHandler';
import { getSessionFromRequest } from '@/lib/security/session';
import {
  FILE_UPLOAD_LIMITS,
  validatePdfContent,
  sanitizeUploadFilename,
} from '@/lib/security/fileUploadSecurity';
import {
  DEFAULT_ACADEMY_ID,
  isSameAcademy,
  resolveSessionAcademyId,
} from '@/lib/tenantContext';
import {
  checkAcademyAccessById,
  checkAcademyServiceEnabled,
} from '@/lib/academyAccessGuard';
import {
  buildCenterPdfStoragePath,
  extractStoragePathFromUrl,
  isPathOwnedByAcademy,
  sanitizeAcademyStorageKey,
} from '@/lib/studyLibraryAccess';
import { getCloudRegistry } from '@/lib/serverSyncRegistry';

export const dynamic = 'force-dynamic';

async function enforcePdfUploaderEnabled(
  sessionAcademyId: string
): Promise<NextResponse | null> {
  const guard = await checkAcademyServiceEnabled(sessionAcademyId, 'pdf_uploader_enabled');
  if (!guard.allowed) {
    const error =
      guard.reason === 'service_disabled'
        ? 'PDF Uploader is disabled for this coaching center.'
        : 'Center portal unavailable.';
    return NextResponse.json({ error }, { status: 403 });
  }
  return null;
}

function isStorageUrlOwnedByAcademy(fileUrl: string, sessionAcademyId: string): boolean {
  const storagePath = extractStoragePathFromUrl(fileUrl, 'study-materials');
  if (!storagePath) return true;
  return isPathOwnedByAcademy(storagePath, sessionAcademyId);
}

async function removeOwnedMaterialAssets(
  sessionAcademyId: string,
  fileUrl?: string | null,
  fileName?: string | null
): Promise<void> {
  let safeAcademyId: string;
  try {
    safeAcademyId = sanitizeAcademyStorageKey(sessionAcademyId);
  } catch {
    return;
  }

  // 1. Remove from Supabase Storage ONLY if path strictly belongs to this academy folder
  if (isSupabaseServerConfigured && fileUrl) {
    const storagePath = extractStoragePathFromUrl(fileUrl, 'study-materials');
    if (storagePath && isPathOwnedByAcademy(storagePath, sessionAcademyId)) {
      try {
        await supabaseServer.storage.from('study-materials').remove([storagePath]);
      } catch (err) {
        console.warn('[materials] Failed to remove owned Supabase PDF:', err);
      }
    }
  }

  // 2. Remove local disk fallback file ONLY inside .uploads/materials/<safeAcademyId>/
  if (fileName && typeof fileName === 'string') {
    const baseName = path.basename(fileName.replace(/\\/g, '/'));
    if (baseName && baseName.toLowerCase().endsWith('.pdf')) {
      const logicalPath = `${safeAcademyId}/${baseName}`;
      if (isPathOwnedByAcademy(logicalPath, sessionAcademyId)) {
        const centerDir = path.resolve(process.cwd(), '.uploads', 'materials', safeAcademyId);
        const candidatePath = path.resolve(centerDir, baseName);
        if (candidatePath.startsWith(centerDir + path.sep) && fs.existsSync(candidatePath)) {
          try {
            const stat = fs.lstatSync(candidatePath);
            if (stat.isFile()) {
              fs.unlinkSync(candidatePath);
            }
          } catch (err) {
            console.warn('[materials] Failed to remove owned local PDF:', err);
          }
        }
      }
    }
  }
}

function isMissingAcademyIdColumn(error: { message?: string } | null | undefined): boolean {
  return Boolean(error?.message?.toLowerCase().includes('academy_id'));
}

function isMissingMaterialMetaColumn(
  error: { code?: string; message?: string } | null | undefined
): boolean {
  if (!error) return false;
  const code = (error.code || '').toUpperCase();
  const msg = (error.message || '').toLowerCase();
  return (
    msg.includes('target_batch') ||
    msg.includes('watermark_enabled') ||
    code === '42703' ||
    code === 'PGRST204'
  );
}

function matchesTargetBatch(
  materialTargetBatch: string | null | undefined,
  studentBatch: string
): boolean {
  const target = (materialTargetBatch || '').trim();
  if (!target || target.toLowerCase() === 'all batches') return true;
  if (!studentBatch.trim()) return false;
  return target.toLowerCase() === studentBatch.trim().toLowerCase();
}

async function insertMaterialWithFallback(
  row: Record<string, unknown>,
  isDefaultAcademy: boolean
): Promise<{ error: { code?: string; message?: string } | null; blockedForLegacyTenant?: boolean }> {
  let payload: Record<string, unknown> = { ...row };
  let { error } = await supabaseServer.from('study_materials').insert([payload]);

  if (error && isMissingMaterialMetaColumn(error)) {
    const withoutMeta = { ...payload };
    delete withoutMeta.target_batch;
    delete withoutMeta.watermark_enabled;
    payload = withoutMeta;
    const retryMeta = await supabaseServer.from('study_materials').insert([payload]);
    error = retryMeta.error;
  }

  if (error && isMissingAcademyIdColumn(error)) {
    if (!isDefaultAcademy) {
      return { error, blockedForLegacyTenant: true };
    }
    const withoutAcademy = { ...payload };
    delete withoutAcademy.academy_id;
    let retryLegacy = await supabaseServer.from('study_materials').insert([withoutAcademy]);
    if (retryLegacy.error && isMissingMaterialMetaColumn(retryLegacy.error)) {
      delete withoutAcademy.target_batch;
      delete withoutAcademy.watermark_enabled;
      retryLegacy = await supabaseServer.from('study_materials').insert([withoutAcademy]);
    }
    error = retryLegacy.error;
  }

  return { error };
}

function isAllowedMaterialUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.includes('\\') || trimmed.includes('..')) {
    return false;
  }
  if (trimmed.startsWith('/api/pdf?file=') && trimmed.toLowerCase().endsWith('.pdf')) {
    return true;
  }
  try {
    const u = new URL(trimmed);
    if (u.protocol !== 'https:') return false;
    if (!u.pathname.toLowerCase().endsWith('.pdf')) return false;
    const allowedHosts = new Set<string>(['fuzion-academy.vercel.app']);
    for (const envVal of [
      process.env.NEXT_PUBLIC_SUPABASE_URL,
      process.env.NEXT_PUBLIC_SITE_URL,
    ]) {
      if (envVal) {
        try {
          allowedHosts.add(new URL(envVal).hostname.toLowerCase());
        } catch {
          // ignore malformed env URL
        }
      }
    }
    if (process.env.VERCEL_URL) {
      allowedHosts.add(process.env.VERCEL_URL.trim().toLowerCase());
    }
    if (process.env.NODE_ENV !== 'production') {
      allowedHosts.add('localhost');
    }
    return allowedHosts.has(u.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export async function GET(req: NextRequest) {
  try {
    const session = getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const sessionAcademyId = resolveSessionAcademyId(session);
    const access = await checkAcademyAccessById(sessionAcademyId);
    if (!access.allowed) {
      return NextResponse.json({ error: 'Center portal unavailable.' }, { status: 403 });
    }
    const isDefault = sessionAcademyId === DEFAULT_ACADEMY_ID;

    let { data, error } = await supabaseServer
      .from('study_materials')
      .select('*')
      .eq('academy_id', sessionAcademyId)
      .order('created_at', { ascending: false });

    if (isMissingAcademyIdColumn(error)) {
      if (isDefault) {
        const legacy = await supabaseServer
          .from('study_materials')
          .select('*')
          .order('created_at', { ascending: false });
        data = legacy.data;
        error = legacy.error;
      } else {
        data = [];
        error = null;
      }
    }

    if (error) {
      console.warn('Supabase study_materials GET notice:', error.message);
      return NextResponse.json({ materials: [] }, { headers: { 'Cache-Control': 'no-store, max-age=0' } });
    }

    const mapped = (data || [])
      .filter((m: any) => isSameAcademy(m.academy_id, sessionAcademyId))
      .map((m: any) => ({
        id: m.id,
        title: m.title,
        fileName: m.file_name,
        filePath: m.file_url,
        level: m.cefr_level || 'A1-A2',
        category: m.category || 'Speaking & Discussion',
        description: m.description,
        targetBatch: m.target_batch || 'All Batches',
        watermarkEnabled: Boolean(m.watermark_enabled),
        isCustom: true,
      }));

    if (session.role === 'teacher' || session.role === 'admin') {
      return NextResponse.json(
        { materials: mapped },
        { headers: { 'Cache-Control': 'no-store, max-age=0' } }
      );
    }

    const cloud = await getCloudRegistry();

    if (session.role === 'student') {
      const studentRecord = cloud.users.find(
        (u) =>
          u.role === 'student' &&
          isSameAcademy(u.academyId, sessionAcademyId) &&
          (u.email.toLowerCase() === session.email.toLowerCase() || u.id === session.userId)
      );
      const studentBatch = studentRecord?.batch || '';
      const visible = mapped.filter((m) => matchesTargetBatch(m.targetBatch, studentBatch));
      return NextResponse.json(
        { materials: visible },
        { headers: { 'Cache-Control': 'no-store, max-age=0' } }
      );
    }

    if (session.role === 'parent') {
      const requestedStudentCode = req.nextUrl.searchParams
        .get('studentCode')
        ?.trim()
        .toUpperCase();
      const parentAccount = cloud.users.find(
        (u) =>
          u.role === 'parent' &&
          isSameAcademy(u.academyId, sessionAcademyId) &&
          u.email.toLowerCase() === session.email.toLowerCase()
      );
      const linkedCodes = (parentAccount?.linkedStudentCodes || [])
        .map((c) => c.trim().toUpperCase())
        .filter(Boolean);

      if (requestedStudentCode && !linkedCodes.includes(requestedStudentCode)) {
        return NextResponse.json(
          { error: 'Forbidden: student is not linked to your parent account' },
          { status: 403 }
        );
      }

      const targetCode = requestedStudentCode || linkedCodes[0] || '';
      const linkedStudent = targetCode
        ? cloud.users.find(
            (u) =>
              u.role === 'student' &&
              isSameAcademy(u.academyId, sessionAcademyId) &&
              u.studentCode?.trim().toUpperCase() === targetCode
          )
        : undefined;
      const targetBatch = linkedStudent?.batch || '';
      const visible = mapped.filter((m) => matchesTargetBatch(m.targetBatch, targetBatch));
      return NextResponse.json(
        { materials: visible },
        { headers: { 'Cache-Control': 'no-store, max-age=0' } }
      );
    }

    return NextResponse.json(
      { materials: mapped.filter((m) => matchesTargetBatch(m.targetBatch, '')) },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  } catch (err: any) {
    return safeErrorResponse(err, 'Failed to fetch study materials', 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }
    if (session.role !== 'teacher' && session.role !== 'admin') {
      return NextResponse.json(
        { error: 'Forbidden: teacher or admin access required' },
        { status: 403 }
      );
    }

    const sessionAcademyId = resolveSessionAcademyId(session);
    const uploaderBlocked = await enforcePdfUploaderEnabled(sessionAcademyId);
    if (uploaderBlocked) {
      return uploaderBlocked;
    }

    const contentType = req.headers.get('content-type') || '';

    // A. Direct JSON Metadata Registration
    if (contentType.includes('application/json')) {
      const body = await req.json();
      const validation = validateMaterialInput(body, false);
      if (!validation.success || !validation.data) {
        return NextResponse.json(
          { error: 'Invalid input schema', details: validation.errors },
          { status: 400 }
        );
      }

      const {
        title,
        fileName,
        fileUrl,
        level,
        category,
        description,
        targetBatch,
        watermarkEnabled,
      } = validation.data;
      if (!isAllowedMaterialUrl(fileUrl)) {
        return NextResponse.json(
          { error: 'fileUrl origin is not an authorized storage or app domain' },
          { status: 400 }
        );
      }
      if (!isStorageUrlOwnedByAcademy(fileUrl, sessionAcademyId)) {
        return NextResponse.json(
          { error: 'Forbidden: cannot reference another center’s PDF storage path.' },
          { status: 403 }
        );
      }
      const timestamp = Date.now();
      const materialId = `mat-upload-${timestamp}`;
      const finalDescription =
        description || `Uploaded by faculty on ${new Date().toLocaleDateString()}`;

      const { error: dbError, blockedForLegacyTenant } = await insertMaterialWithFallback(
        {
          id: materialId,
          academy_id: sessionAcademyId,
          title,
          file_name: fileName,
          file_url: fileUrl,
          category,
          cefr_level: level,
          description: finalDescription,
          target_batch: targetBatch,
          watermark_enabled: watermarkEnabled,
        },
        sessionAcademyId === DEFAULT_ACADEMY_ID
      );

      if (blockedForLegacyTenant) {
        return NextResponse.json(
          { error: 'Multi-tenant study materials schema migration is pending.' },
          { status: 503 }
        );
      }

      if (dbError) {
        console.warn('Supabase study_materials insert notice:', dbError.message);
      }

      const newMaterial = {
        id: materialId,
        title,
        fileName,
        filePath: fileUrl,
        level,
        category,
        description: finalDescription,
        targetBatch,
        watermarkEnabled,
        isCustom: true,
      };

      return NextResponse.json({
        success: true,
        material: newMaterial,
        message: 'PDF successfully registered and synchronized across all devices!',
      });
    }

    // B. Fallback: FormData Upload via Server
    const contentLengthHeader = req.headers.get('content-length');
    if (contentLengthHeader) {
      const declaredBytes = Number(contentLengthHeader);
      if (Number.isFinite(declaredBytes) && declaredBytes > FILE_UPLOAD_LIMITS.pdfMaxBytes + 64 * 1024) {
        return NextResponse.json(
          { error: 'Payload too large: exceeds maximum allowed PDF upload size' },
          { status: 413 }
        );
      }
    }

    const formData = await req.formData();
    const file = formData.get('file') as File | null;
    const title = typeof formData.get('title') === 'string' ? (formData.get('title') as string).trim().slice(0, 140) : '';
    const rawLevel = typeof formData.get('level') === 'string' ? (formData.get('level') as string).trim() : '';
    const level = (VALID_MATERIAL_LEVELS as readonly string[]).includes(rawLevel) ? rawLevel : 'A1-A2';
    const rawCategory =
      typeof formData.get('category') === 'string' ? (formData.get('category') as string).trim() : '';
    const category = (VALID_MATERIAL_CATEGORIES as readonly string[]).includes(rawCategory)
      ? rawCategory
      : 'Speaking & Discussion';
    const description = typeof formData.get('description') === 'string' ? (formData.get('description') as string).trim().slice(0, 600) : '';
    const rawTargetBatch =
      typeof formData.get('targetBatch') === 'string'
        ? (formData.get('targetBatch') as string).trim().slice(0, 80)
        : '';
    const targetBatch = rawTargetBatch || 'All Batches';
    const rawWatermark = formData.get('watermarkEnabled');
    const watermarkEnabled =
      rawWatermark === 'true' || rawWatermark === '1' || rawWatermark === 'on';

    if (!file) {
      return NextResponse.json({ error: 'No PDF file provided' }, { status: 400 });
    }

    if (file.size > FILE_UPLOAD_LIMITS.pdfMaxBytes) {
      return NextResponse.json(
        { error: 'Payload too large: exceeds maximum allowed PDF upload size' },
        { status: 413 }
      );
    }

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    // Magic byte content validation
    const contentCheck = validatePdfContent(buffer, file.name);
    if (!contentCheck.valid) {
      return NextResponse.json({ error: contentCheck.error }, { status: 400 });
    }

    let safeAcademyId: string;
    try {
      safeAcademyId = sanitizeAcademyStorageKey(sessionAcademyId);
    } catch {
      return NextResponse.json({ error: 'Invalid coaching center identifier.' }, { status: 403 });
    }

    const timestamp = Date.now();
    const cleanName = `${timestamp}_${sanitizeUploadFilename(file.name, 'pdf')}`;
    const storagePath = buildCenterPdfStoragePath(sessionAcademyId, cleanName);

    let publicUrl: string;
    if (isSupabaseServerConfigured) {
      // 1. Upload strictly under center-ID folder in Supabase Cloud Storage
      const { error: uploadError } = await supabaseServer.storage
        .from('study-materials')
        .upload(storagePath, buffer, {
          contentType: 'application/pdf',
          upsert: true,
        });

      if (uploadError) {
        console.error('Supabase Storage upload error:', uploadError);
        return safeErrorResponse(uploadError, 'Cloud storage upload failed', 500);
      }

      // 2. Get permanent public HTTPS URL
      const { data: publicUrlData } = supabaseServer.storage
        .from('study-materials')
        .getPublicUrl(storagePath);

      publicUrl = publicUrlData.publicUrl;
    } else {
      // Local disk fallback strictly scoped under .uploads/materials/<safeAcademyId>/
      const centerDir = path.resolve(process.cwd(), '.uploads', 'materials', safeAcademyId);
      const targetFile = path.resolve(centerDir, path.basename(storagePath));
      if (
        !isPathOwnedByAcademy(storagePath, sessionAcademyId) ||
        !targetFile.startsWith(centerDir + path.sep)
      ) {
        return NextResponse.json({ error: 'Invalid center storage path.' }, { status: 400 });
      }
      fs.mkdirSync(centerDir, { recursive: true });
      fs.writeFileSync(targetFile, buffer);
      publicUrl = `/api/pdf?file=${encodeURIComponent(path.basename(storagePath))}`;
    }

    const materialId = `mat-upload-${timestamp}`;
    const cleanTitle = title.trim() || file.name.replace(/\.[^/.]+$/, '');

    // 3. Save to Supabase 'study_materials' table
    const finalDescription =
      description.trim() || `Uploaded by faculty on ${new Date().toLocaleDateString()}`;
    const { error: dbError, blockedForLegacyTenant } = await insertMaterialWithFallback(
      {
        id: materialId,
        academy_id: sessionAcademyId,
        title: cleanTitle,
        file_name: cleanName,
        file_url: publicUrl,
        category,
        cefr_level: level,
        description: finalDescription,
        target_batch: targetBatch,
        watermark_enabled: watermarkEnabled,
      },
      sessionAcademyId === DEFAULT_ACADEMY_ID
    );

    if (blockedForLegacyTenant) {
      return NextResponse.json(
        { error: 'Multi-tenant study materials schema migration is pending.' },
        { status: 503 }
      );
    }

    if (dbError) {
      console.warn('Supabase study_materials insert notice:', dbError.message);
    }

    const newMaterial = {
      id: materialId,
      title: cleanTitle,
      fileName: cleanName,
      filePath: publicUrl,
      level,
      category,
      description: finalDescription,
      targetBatch,
      watermarkEnabled,
      isCustom: true,
    };

    return NextResponse.json({
      success: true,
      material: newMaterial,
      message: 'PDF successfully uploaded to cloud storage and accessible across all devices!',
    });
  } catch (error: any) {
    return safeErrorResponse(error, 'Failed to save PDF material', 500);
  }
}

export async function PUT(req: NextRequest) {
  try {
    const session = getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }
    if (session.role !== 'teacher' && session.role !== 'admin') {
      return NextResponse.json(
        { error: 'Forbidden: teacher or admin access required' },
        { status: 403 }
      );
    }

    const sessionAcademyId = resolveSessionAcademyId(session);
    const uploaderBlocked = await enforcePdfUploaderEnabled(sessionAcademyId);
    if (uploaderBlocked) {
      return uploaderBlocked;
    }

    const body = await req.json();
    const validation = validateMaterialInput(body, true);
    if (!validation.success || !validation.data) {
      return NextResponse.json(
        { error: 'Invalid input schema', details: validation.errors },
        { status: 400 }
      );
    }

    const {
      id,
      title,
      fileName,
      fileUrl,
      level,
      category,
      description,
      targetBatch,
      watermarkEnabled,
    } = validation.data;
    if (!isAllowedMaterialUrl(fileUrl)) {
      return NextResponse.json(
        { error: 'fileUrl origin is not an authorized storage or app domain' },
        { status: 400 }
      );
    }
    if (!isStorageUrlOwnedByAcademy(fileUrl, sessionAcademyId)) {
      return NextResponse.json(
        { error: 'Forbidden: cannot reference another center’s PDF storage path.' },
        { status: 403 }
      );
    }

    const { data: existing, error: lookupError } = await supabaseServer
      .from('study_materials')
      .select('id, academy_id, file_name, file_url')
      .eq('id', id!)
      .maybeSingle();

    const legacySchema = isMissingAcademyIdColumn(lookupError);
    if (legacySchema) {
      if (sessionAcademyId !== DEFAULT_ACADEMY_ID) {
        return NextResponse.json(
          { error: 'Forbidden: cross-academy access denied' },
          { status: 403 }
        );
      }
    } else {
      if (lookupError) {
        return safeErrorResponse(lookupError, 'Failed to verify study material ownership', 500);
      }
      if (!existing) {
        return NextResponse.json({ error: 'Study material not found' }, { status: 404 });
      }
      if (!isSameAcademy((existing as { academy_id?: string | null }).academy_id, sessionAcademyId)) {
        return NextResponse.json(
          { error: 'Forbidden: cross-academy access denied' },
          { status: 403 }
        );
      }
    }

    const updates: Record<string, unknown> = {
      title,
      file_name: fileName,
      file_url: fileUrl,
      cefr_level: level,
      category,
      description,
      target_batch: targetBatch,
      watermark_enabled: watermarkEnabled,
    };

    const runUpdate = (patch: Record<string, unknown>) => {
      const updateQuery = supabaseServer.from('study_materials').update(patch).eq('id', id!);
      return (legacySchema ? updateQuery : updateQuery.eq('academy_id', sessionAcademyId))
        .select()
        .maybeSingle();
    };

    let { data, error } = await runUpdate(updates);
    if (error && isMissingMaterialMetaColumn(error)) {
      const fallbackPatch = { ...updates };
      delete fallbackPatch.target_batch;
      delete fallbackPatch.watermark_enabled;
      const retry = await runUpdate(fallbackPatch);
      data = retry.data;
      error = retry.error;
    }

    if (error) {
      console.warn('Supabase study_materials update notice:', error.message);
    }

    // If the file was replaced, remove old asset ONLY when strictly owned by this academy
    const prevRow = existing as { file_name?: string | null; file_url?: string | null } | null;
    if (
      !error &&
      prevRow &&
      ((prevRow.file_url && prevRow.file_url !== fileUrl) ||
        (prevRow.file_name && prevRow.file_name !== fileName))
    ) {
      await removeOwnedMaterialAssets(sessionAcademyId, prevRow.file_url, prevRow.file_name);
    }

    const updatedMaterial = {
      id,
      title: title || data?.title,
      fileName: fileName || data?.file_name,
      filePath: fileUrl || data?.file_url,
      level: level || data?.cefr_level || 'A1-A2',
      category: category || data?.category || 'Speaking & Discussion',
      description: description !== undefined ? description : data?.description,
      targetBatch: targetBatch || data?.target_batch || 'All Batches',
      watermarkEnabled:
        body.watermarkEnabled !== undefined ? watermarkEnabled : Boolean(data?.watermark_enabled),
      isCustom: true,
    };

    return NextResponse.json({
      success: true,
      material: updatedMaterial,
      message: 'PDF Study Material updated successfully!',
    });
  } catch (err: any) {
    return safeErrorResponse(err, 'Failed to update study material', 500);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const session = getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }
    if (session.role !== 'teacher' && session.role !== 'admin') {
      return NextResponse.json(
        { error: 'Forbidden: teacher or admin access required' },
        { status: 403 }
      );
    }

    const sessionAcademyId = resolveSessionAcademyId(session);
    const uploaderBlocked = await enforcePdfUploaderEnabled(sessionAcademyId);
    if (uploaderBlocked) {
      return uploaderBlocked;
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');

    if (!id || typeof id !== 'string' || id.length > 100) {
      return NextResponse.json({ error: 'Valid Material ID required' }, { status: 400 });
    }

    const { data: existing, error: lookupError } = await supabaseServer
      .from('study_materials')
      .select('id, academy_id, file_name, file_url')
      .eq('id', id)
      .maybeSingle();

    if (isMissingAcademyIdColumn(lookupError)) {
      if (sessionAcademyId !== DEFAULT_ACADEMY_ID) {
        return NextResponse.json(
          { error: 'Forbidden: cross-academy access denied' },
          { status: 403 }
        );
      }
      const { error } = await supabaseServer.from('study_materials').delete().eq('id', id);
      if (error) {
        return safeErrorResponse(error, 'Failed to remove material from cloud catalog', 500);
      }
      return NextResponse.json({ success: true, message: 'Material removed from cloud catalog' });
    }

    if (lookupError) {
      return safeErrorResponse(lookupError, 'Failed to verify study material ownership', 500);
    }
    if (!existing) {
      return NextResponse.json({ error: 'Study material not found' }, { status: 404 });
    }
    if (!isSameAcademy((existing as { academy_id?: string | null }).academy_id, sessionAcademyId)) {
      return NextResponse.json(
        { error: 'Forbidden: cross-academy access denied' },
        { status: 403 }
      );
    }

    const { error } = await supabaseServer
      .from('study_materials')
      .delete()
      .eq('id', id)
      .eq('academy_id', sessionAcademyId);
    if (error) {
      return safeErrorResponse(error, 'Failed to remove material from cloud catalog', 500);
    }

    const existingRow = existing as { file_name?: string | null; file_url?: string | null };
    await removeOwnedMaterialAssets(sessionAcademyId, existingRow.file_url, existingRow.file_name);

    return NextResponse.json({ success: true, message: 'Material removed from cloud catalog' });
  } catch (err: any) {
    return safeErrorResponse(err, 'Failed to remove material', 500);
  }
}
