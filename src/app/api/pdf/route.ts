import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { supabaseServer } from '@/lib/supabaseServer';
import { getSessionFromRequest } from '@/lib/security/session';
import { safeErrorResponse } from '@/lib/security/errorHandler';
import {
  DEFAULT_ACADEMY_ID,
  isSameAcademy,
  resolveSessionAcademyId,
} from '@/lib/tenantContext';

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

    const searchParams = req.nextUrl.searchParams;
    let fileName = searchParams.get('file');
    const isDownload = searchParams.get('download') === '1';

    if (!fileName) {
      return new NextResponse('File parameter required', { status: 400 });
    }

    // Decode in case of double-encoding
    try {
      fileName = decodeURIComponent(fileName);
    } catch {
      // keep original
    }

    // Strip path traversal attempts and isolate filename
    fileName = path.basename(fileName.replace(/^\/?materials\//i, '').replace(/^[/\\]+/, ''));
    if (!fileName || !fileName.toLowerCase().endsWith('.pdf')) {
      return new NextResponse('Only .pdf study material files are allowed.', { status: 400 });
    }

    const uploadMaterialsDir = path.resolve(process.cwd(), '.uploads', 'materials');
    const publicMaterialsDir = path.resolve(process.cwd(), 'public', 'materials');

    const targetPath =
      resolvePdfInDir(uploadMaterialsDir, fileName) ||
      resolvePdfInDir(publicMaterialsDir, fileName);

    // If file does not exist on local disk, check Supabase Cloud Storage & Database
    if (!targetPath) {
      try {
        const sessionAcademyId = resolveSessionAcademyId(session);
        const isDefault = sessionAcademyId === DEFAULT_ACADEMY_ID;

        // 1. Exact case-insensitive lookup in study_materials (escape LIKE wildcards %, _, \)
        const escapedFileName = fileName.replace(/[\\%_]/g, (ch) => `\\${ch}`);
        const { data: initialDbMatches, error: dbErr } = await supabaseServer
          .from('study_materials')
          .select('file_url, academy_id')
          .ilike('file_name', escapedFileName)
          .limit(10);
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
        const belongsToOtherAcademy =
          !ownedMatch &&
          (dbMatches || []).some((m: any) => !isSameAcademy(m.academy_id, sessionAcademyId));

        if (ownedMatch?.file_url && isAllowedPdfRedirectUrl(ownedMatch.file_url)) {
          const proxied = await proxyCloudPdf(ownedMatch.file_url, fileName, isDownload);
          if (proxied) return proxied;
        }

        // 2. Exact case-insensitive PDF lookup in study-materials bucket root (default academy fallback only, never cross-tenant)
        if (!belongsToOtherAcademy && isDefault) {
          const { data: storageFiles } = await supabaseServer.storage.from('study-materials').list();
          if (storageFiles && storageFiles.length > 0) {
            const found = storageFiles.find(
              (f: any) =>
                typeof f.name === 'string' &&
                f.name.toLowerCase().endsWith('.pdf') &&
                f.name.toLowerCase() === fileName.toLowerCase()
            );
            if (found) {
              const { data: pUrl } = supabaseServer.storage.from('study-materials').getPublicUrl(found.name);
              if (pUrl?.publicUrl && isAllowedPdfRedirectUrl(pUrl.publicUrl)) {
                const proxied = await proxyCloudPdf(pUrl.publicUrl, found.name, isDownload);
                if (proxied) return proxied;
              }
            }
          }
        }
      } catch (cloudErr) {
        console.warn('[PDF API] Supabase cloud fallback notice:', cloudErr);
      }

      return new NextResponse('PDF was not found in the materials library.', {
        status: 404,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      });
    }

    const stat = fs.statSync(targetPath);
    const actualName = path.basename(targetPath);

    return new NextResponse(streamLocalFile(targetPath), {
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
  } catch (error: any) {
    return safeErrorResponse(error, 'Error serving PDF document', 500);
  }
}
