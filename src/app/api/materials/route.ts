import { NextRequest, NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabaseServer';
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

export const dynamic = 'force-dynamic';

function isMissingAcademyIdColumn(error: { message?: string } | null | undefined): boolean {
  return Boolean(error?.message?.toLowerCase().includes('academy_id'));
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
        isCustom: true,
      }));

    return NextResponse.json({ materials: mapped }, { headers: { 'Cache-Control': 'no-store, max-age=0' } });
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

      const { title, fileName, fileUrl, level, category, description } = validation.data;
      if (!isAllowedMaterialUrl(fileUrl)) {
        return NextResponse.json(
          { error: 'fileUrl origin is not an authorized storage or app domain' },
          { status: 400 }
        );
      }
      const sessionAcademyId = resolveSessionAcademyId(session);
      const timestamp = Date.now();
      const materialId = `mat-upload-${timestamp}`;

      let { error: dbError } = await supabaseServer.from('study_materials').insert([
        {
          id: materialId,
          academy_id: sessionAcademyId,
          title,
          file_name: fileName,
          file_url: fileUrl,
          category,
          cefr_level: level,
          description: description || `Uploaded by faculty on ${new Date().toLocaleDateString()}`,
        },
      ]);

      if (isMissingAcademyIdColumn(dbError)) {
        if (sessionAcademyId === DEFAULT_ACADEMY_ID) {
          const legacy = await supabaseServer.from('study_materials').insert([
            {
              id: materialId,
              title,
              file_name: fileName,
              file_url: fileUrl,
              category,
              cefr_level: level,
              description: description || `Uploaded by faculty on ${new Date().toLocaleDateString()}`,
            },
          ]);
          dbError = legacy.error;
        } else {
          return NextResponse.json(
            { error: 'Multi-tenant study materials schema migration is pending.' },
            { status: 503 }
          );
        }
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
        description: description || `Uploaded by faculty on ${new Date().toLocaleDateString()}`,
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

    const timestamp = Date.now();
    const cleanName = `${timestamp}_${sanitizeUploadFilename(file.name, 'pdf')}`;
    const storagePath = cleanName;

    // 1. Upload to Supabase Cloud Storage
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

    const publicUrl = publicUrlData.publicUrl;
    const materialId = `mat-upload-${timestamp}`;
    const cleanTitle = title.trim() || file.name.replace(/\.[^/.]+$/, '');

    const sessionAcademyId = resolveSessionAcademyId(session);

    // 3. Save to Supabase 'study_materials' table
    let { error: dbError } = await supabaseServer.from('study_materials').insert([
      {
        id: materialId,
        academy_id: sessionAcademyId,
        title: cleanTitle,
        file_name: cleanName,
        file_url: publicUrl,
        category,
        cefr_level: level,
        description: description.trim() || `Uploaded by faculty on ${new Date().toLocaleDateString()}`,
      },
    ]);

    if (isMissingAcademyIdColumn(dbError)) {
      if (sessionAcademyId === DEFAULT_ACADEMY_ID) {
        const legacy = await supabaseServer.from('study_materials').insert([
          {
            id: materialId,
            title: cleanTitle,
            file_name: cleanName,
            file_url: publicUrl,
            category,
            cefr_level: level,
            description: description.trim() || `Uploaded by faculty on ${new Date().toLocaleDateString()}`,
          },
        ]);
        dbError = legacy.error;
      } else {
        return NextResponse.json(
          { error: 'Multi-tenant study materials schema migration is pending.' },
          { status: 503 }
        );
      }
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
      description: description.trim() || `Uploaded by faculty on ${new Date().toLocaleDateString()}`,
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

    const body = await req.json();
    const validation = validateMaterialInput(body, true);
    if (!validation.success || !validation.data) {
      return NextResponse.json(
        { error: 'Invalid input schema', details: validation.errors },
        { status: 400 }
      );
    }

    const { id, title, fileName, fileUrl, level, category, description } = validation.data;
    if (!isAllowedMaterialUrl(fileUrl)) {
      return NextResponse.json(
        { error: 'fileUrl origin is not an authorized storage or app domain' },
        { status: 400 }
      );
    }

    const sessionAcademyId = resolveSessionAcademyId(session);

    const { data: existing, error: lookupError } = await supabaseServer
      .from('study_materials')
      .select('id, academy_id')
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

    const updates: any = {
      title,
      file_name: fileName,
      file_url: fileUrl,
      cefr_level: level,
      category,
      description,
    };

    const updateQuery = supabaseServer
      .from('study_materials')
      .update(updates)
      .eq('id', id!);
    const { data, error } = await (legacySchema
      ? updateQuery
      : updateQuery.eq('academy_id', sessionAcademyId)
    )
      .select()
      .maybeSingle();

    if (error) {
      console.warn('Supabase study_materials update notice:', error.message);
    }

    const updatedMaterial = {
      id,
      title: title || data?.title,
      fileName: fileName || data?.file_name,
      filePath: fileUrl || data?.file_url,
      level: level || data?.cefr_level || 'A1-A2',
      category: category || data?.category || 'Speaking & Discussion',
      description: description !== undefined ? description : data?.description,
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

    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');

    if (!id || typeof id !== 'string' || id.length > 100) {
      return NextResponse.json({ error: 'Valid Material ID required' }, { status: 400 });
    }

    const sessionAcademyId = resolveSessionAcademyId(session);

    const { data: existing, error: lookupError } = await supabaseServer
      .from('study_materials')
      .select('id, academy_id')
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

    return NextResponse.json({ success: true, message: 'Material removed from cloud catalog' });
  } catch (err: any) {
    return safeErrorResponse(err, 'Failed to remove material', 500);
  }
}
