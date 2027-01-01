import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { isSupabaseServerConfigured, supabaseServer } from '@/lib/supabaseServer';
import { getSessionFromRequest } from '@/lib/security/session';
import { safeErrorResponse } from '@/lib/security/errorHandler';
import { checkAcademyAccessById } from '@/lib/academyAccessGuard';
import { getAcademyById } from '@/lib/academiesStore';
import {
  DEFAULT_ACADEMY_ID,
  isSameAcademy,
  resolveSessionAcademyId,
} from '@/lib/tenantContext';
import {
  buildCenterPdfStoragePath,
  extractStoragePathFromUrl,
  isPathOwnedByAcademy,
  resolveStudyLibraryAccess,
  sanitizeAcademyStorageKey,
} from '@/lib/studyLibraryAccess';

export const dynamic = 'force-dynamic';

function isAllowedPdfRedirectUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.includes('\\') || trimmed.includes('..')) {
    return false;
  }
  try {
    const u = new URL(trimmed);
    if (u.protocol !== 'https:') return false;
    if (u.port || u.username || u.password) return false;
    if (!u.pathname.toLowerCase().endsWith('.pdf')) return false;
    const allowedHosts = new Set<string>();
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
      try {
        const raw = process.env.VERCEL_URL.trim();
        const host = raw.includes('://') ? new URL(raw).hostname : raw.split('/')[0];
        if (host) allowedHosts.add(host.toLowerCase());
      } catch {
        // ignore malformed VERCEL_URL
      }
    }
    if (process.env.NODE_ENV !== 'production') {
      allowedHosts.add('localhost');
    }
    return allowedHosts.has(u.hostname.toLowerCase());
  } catch {
    return false;
  }
}

const MAX_CLOUD_PDF_BYTES = 50 * 1024 * 1024;

async function proxyCloudPdf(
  cloudUrl: string,
  actualName: string,
  isDownload: boolean
): Promise<NextResponse | null> {
  const upstream = await fetch(cloudUrl, {
    redirect: 'error',
    signal: AbortSignal.timeout(15_000),
  });
  if (!upstream.ok || !upstream.body) {
    return null;
  }
  const declaredLen = upstream.headers.get('content-length');
  if (declaredLen && Number(declaredLen) > MAX_CLOUD_PDF_BYTES) {
    return new NextResponse('PDF exceeds maximum allowed size', { status: 413 });
  }
  const headers: Record<string, string> = {
    'Content-Type': 'application/pdf',
    'Content-Disposition': isDownload
      ? `attachment; filename="${encodeURIComponent(actualName)}"`
      : `inline; filename="${encodeURIComponent(actualName)}"`,
    'Content-Security-Policy': "default-src 'none'; object-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'self';",
    'Cache-Control': 'private, max-age=3600',
    'X-Content-Type-Options': 'nosniff',
  };
  if (declaredLen) {
    headers['Content-Length'] = declaredLen;
  }
  return new NextResponse(upstream.body, { status: 200, headers });
}

function isRegularPdfInsideDir(dir: string, candidate: string): boolean {
  try {
    const resolvedDir = fs.realpathSync(dir);
    const resolvedCandidate = fs.realpathSync(candidate);
    if (!resolvedCandidate.startsWith(resolvedDir + path.sep)) {
      return false;
    }
    const stat = fs.lstatSync(resolvedCandidate);
    return stat.isFile() && resolvedCandidate.toLowerCase().endsWith('.pdf');
  } catch {
    return false;
  }
}

function resolvePdfInDir(dir: string, fileName: string): string | null {
  if (!fileName.toLowerCase().endsWith('.pdf')) {
    return null;
  }
  const directPath = path.resolve(dir, fileName);
  if (!directPath.startsWith(dir + path.sep)) {
    return null;
  }
  if (fs.existsSync(directPath) && isRegularPdfInsideDir(dir, directPath)) {
    return directPath;
  }
  if (!fs.existsSync(dir)) {
    return null;
  }

  const allFiles = fs.readdirSync(dir);
  const ciMatch = allFiles.find((f) => f.toLowerCase() === fileName.toLowerCase());
  if (ciMatch) {
    const matched = path.resolve(dir, ciMatch);
    if (matched.startsWith(dir + path.sep) && isRegularPdfInsideDir(dir, matched)) {
      return matched;
    }
  }

  return null;
}

function streamLocalFile(filePath: string): ReadableStream<Uint8Array> {
  const nodeStream = fs.createReadStream(filePath);
  return new ReadableStream<Uint8Array>({
    start(controller) {
      nodeStream.on('data', (chunk) => {
        controller.enqueue(typeof chunk === 'string' ? Buffer.from(chunk) : new Uint8Array(chunk));
      });
      nodeStream.on('end', () => controller.close());
      nodeStream.on('error', (err) => controller.error(err));
    },
    cancel() {
      nodeStream.destroy();
    },
  });
}

export async function GET(req: NextRequest) {
  try {
    const session = getSessionFromRequest(req);
    if (!session) {
      return new NextResponse('Authentication required', { status: 401 });
    }

    const sessionAcademyId = resolveSessionAcademyId(session);
    const access = await checkAcademyAccessById(sessionAcademyId);
    if (!access.allowed) {
      return new NextResponse('Center portal unavailable.', {
        status: 403,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      });
    }

    let safeAcademyId: string;
    try {
      safeAcademyId = sanitizeAcademyStorageKey(sessionAcademyId);
    } catch {
      return new NextResponse('Invalid coaching center context.', {
        status: 403,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      });
    }

    const searchParams = req.nextUrl.searchParams;
    const rawFileParam = searchParams.get('file');
    const isDownload = searchParams.get('download') === '1';

    if (!rawFileParam) {
      return new NextResponse('File parameter required', { status: 400 });
    }

    // Decode in case of double-encoding
    let decodedFile = rawFileParam;
    try {
      decodedFile = decodeURIComponent(rawFileParam);
    } catch {
      return new NextResponse('Invalid file parameter encoding.', { status: 400 });
    }

    // Reject traversal attempts, backslashes, and null bytes outright
    if (
      rawFileParam.includes('\\') ||
      rawFileParam.includes('\0') ||
      decodedFile.includes('\\') ||
      decodedFile.includes('\0') ||
      rawFileParam.includes('..') ||
      decodedFile.includes('..')
    ) {
      return new NextResponse('Invalid file path.', { status: 400 });
    }

    const trimmedPath = decodedFile.trim().replace(/^\/+/, '');
    if (trimmedPath.includes('/')) {
      const firstSlash = trimmedPath.indexOf('/');
      const prefix = trimmedPath.slice(0, firstSlash);
      const isSharedPrefix = prefix.toLowerCase() === 'materials';
      const isOwnPrefix = prefix === safeAcademyId;
      if (!isSharedPrefix && !isOwnPrefix) {
        return new NextResponse('Forbidden: cross-academy PDF access denied.', {
          status: 403,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' },
        });
      }
      const rest = trimmedPath.slice(firstSlash + 1);
      if (rest.includes('/')) {
        return new NextResponse('Invalid file path.', { status: 400 });
      }
    }

    // Isolate basename
    const fileName = path.basename(trimmedPath);
    if (!fileName || !fileName.toLowerCase().endsWith('.pdf')) {
      return new NextResponse('Only .pdf study material files are allowed.', { status: 400 });
    }

    // 1. Strictly center-scoped local disk folder ONLY (.uploads/materials/<safeAcademyId>/)
    const centerUploadDir = path.resolve(process.cwd(), '.uploads', 'materials', safeAcademyId);
    const centerDiskPath = resolvePdfInDir(centerUploadDir, fileName);
    if (centerDiskPath) {
      const actualName = path.basename(centerDiskPath);
      if (!isPathOwnedByAcademy(`${safeAcademyId}/${actualName}`, sessionAcademyId)) {
        return new NextResponse('Forbidden: cross-academy PDF access denied.', { status: 403 });
      }
      const stat = fs.statSync(centerDiskPath);
      return new NextResponse(streamLocalFile(centerDiskPath), {
        status: 200,
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Length': String(stat.size),
          'Content-Disposition': isDownload
            ? `attachment; filename="${encodeURIComponent(actualName)}"`
            : `inline; filename="${encodeURIComponent(actualName)}"`,
          'Content-Security-Policy': "default-src 'none'; object-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'self';",
          'Cache-Control': 'private, max-age=3600',
          'X-Content-Type-Options': 'nosniff',
        },
      });
    }

    // 2. Strictly center-scoped Supabase study_materials DB & Storage (<safeAcademyId>/)
    if (isSupabaseServerConfigured) {
      try {
        const isDefault = sessionAcademyId === DEFAULT_ACADEMY_ID;

        // 2a. Strict academy_id-scoped lookup in study_materials (escape LIKE wildcards %, _, \)
        const escapedFileName = fileName.replace(/[\\%_]/g, (ch) => `\\${ch}`);
        const { data: initialDbMatches, error: dbErr } = await supabaseServer
          .from('study_materials')
          .select('file_url, academy_id')
          .eq('academy_id', sessionAcademyId)
          .ilike('file_name', escapedFileName)
          .limit(5);
        let dbMatches = initialDbMatches;

        if (dbErr && dbErr.message?.toLowerCase().includes('academy_id')) {
          if (isDefault) {
            const legacy = await supabaseServer
              .from('study_materials')
              .select('file_url')
              .ilike('file_name', escapedFileName)
              .limit(1);
            dbMatches = (legacy.data || []).map((row: any) => ({
              file_url: row.file_url,
              academy_id: DEFAULT_ACADEMY_ID,
            }));
          } else {
            dbMatches = [];
          }
        }

        const ownedMatch = (dbMatches || []).find((m: any) =>
          isSameAcademy(m.academy_id, sessionAcademyId)
        );

        if (ownedMatch?.file_url && isAllowedPdfRedirectUrl(ownedMatch.file_url)) {
          const storagePath = extractStoragePathFromUrl(ownedMatch.file_url, 'study-materials');
          if (!storagePath || isPathOwnedByAcademy(storagePath, sessionAcademyId)) {
            const proxied = await proxyCloudPdf(ownedMatch.file_url, fileName, isDownload);
            if (proxied) return proxied;
          }
        }

        // 2b. Exact case-insensitive PDF lookup ONLY in this center's Storage folder (<safeAcademyId>/)
        const { data: storageFiles } = await supabaseServer.storage
          .from('study-materials')
          .list(safeAcademyId);
        if (storageFiles && storageFiles.length > 0) {
          const found = storageFiles.find(
            (f: any) =>
              typeof f.name === 'string' &&
              f.name.toLowerCase().endsWith('.pdf') &&
              f.name.toLowerCase() === fileName.toLowerCase()
          );
          if (found) {
            const centerStoragePath = buildCenterPdfStoragePath(sessionAcademyId, found.name);
            if (isPathOwnedByAcademy(centerStoragePath, sessionAcademyId)) {
              const { data: pUrl } = supabaseServer.storage
                .from('study-materials')
                .getPublicUrl(centerStoragePath);
              if (pUrl?.publicUrl && isAllowedPdfRedirectUrl(pUrl.publicUrl)) {
                const proxied = await proxyCloudPdf(pUrl.publicUrl, found.name, isDownload);
                if (proxied) return proxied;
              }
            }
          }
        }
      } catch (cloudErr) {
        console.warn('[PDF API] Supabase center lookup notice:', cloudErr);
      }
    }

    // 3. Shared 120 static English PDFs in public/materials/ (gated by academyCategory & shared_pdf_library_enabled)
    const publicMaterialsDir = path.resolve(process.cwd(), 'public', 'materials');
    const publicPath = resolvePdfInDir(publicMaterialsDir, fileName);
    if (publicPath) {
      const academy = await getAcademyById(sessionAcademyId);
      const academyCategory = academy?.academyCategory === 'general' ? 'general' : 'english';
      const { canViewSharedEnglishPdfs } = resolveStudyLibraryAccess({
        academyCategory,
        sharedPdfLibrary: access.features?.shared_pdf_library_enabled !== false,
        pdfUploader: access.features?.pdf_uploader_enabled !== false,
      });

      if (!canViewSharedEnglishPdfs) {
        return new NextResponse('Shared English PDF library is disabled for this center.', {
          status: 403,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' },
        });
      }

      const stat = fs.statSync(publicPath);
      const actualName = path.basename(publicPath);
      return new NextResponse(streamLocalFile(publicPath), {
        status: 200,
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Length': String(stat.size),
          'Content-Disposition': isDownload
            ? `attachment; filename="${encodeURIComponent(actualName)}"`
            : `inline; filename="${encodeURIComponent(actualName)}"`,
          'Content-Security-Policy': "default-src 'none'; object-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'self';",
          'Cache-Control': 'private, max-age=3600',
          'X-Content-Type-Options': 'nosniff',
        },
      });
    }

    return new NextResponse('PDF was not found in the materials library.', {
      status: 404,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  } catch (error: any) {
    return safeErrorResponse(error, 'Error serving PDF document', 500);
  }
}
