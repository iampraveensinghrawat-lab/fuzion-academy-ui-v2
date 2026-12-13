import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/security/session';
import { safeErrorResponse } from '@/lib/security/errorHandler';

export const dynamic = 'force-dynamic';

const MAX_GAME_HTML_BYTES = 15 * 1024 * 1024;
const ALLOWED_GAME_PATH_PREFIXES = [
  '/storage/v1/object/public/games/',
  '/storage/v1/object/public/study-materials/games/',
];

function getAllowedGameHosts(): Set<string> {
  const hosts = new Set<string>();
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  if (supabaseUrl) {
    try {
      hosts.add(new URL(supabaseUrl).hostname.toLowerCase());
    } catch {
      // ignore malformed env URL
    }
  }
  return hosts;
}

function isAllowedGamePathname(rawPathname: string): boolean {
  let decoded = rawPathname;
  try {
    decoded = decodeURIComponent(rawPathname);
  } catch {
    return false;
  }
  const normalized = decoded.toLowerCase();
  if (
    rawPathname.includes('..') ||
    decoded.includes('..') ||
    normalized.includes('\\') ||
    normalized.includes('%2e')
  ) {
    return false;
  }
  const hasAllowedPrefix = ALLOWED_GAME_PATH_PREFIXES.some((prefix) =>
    normalized.startsWith(prefix)
  );
  if (!hasAllowedPrefix) return false;
  return normalized.endsWith('.html') || normalized.endsWith('.htm');
}

async function readStreamWithLimit(
  response: Response,
  maxBytes: number
): Promise<{ ok: true; text: string } | { ok: false }> {
  if (!response.body) {
    const text = await response.text();
    if (Buffer.byteLength(text, 'utf8') > maxBytes) {
      return { ok: false };
    }
    return { ok: true, text };
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        return { ok: false };
      }
      chunks.push(value);
    }
  }

  return {
    ok: true,
    text: Buffer.concat(chunks.map((c) => Buffer.from(c))).toString('utf8'),
  };
}

export async function GET(req: NextRequest) {
  const session = getSessionFromRequest(req);
  if (!session) {
    return new NextResponse('Authentication required', { status: 401 });
  }

  const url = req.nextUrl.searchParams.get('url');
  if (!url) {
    return new NextResponse('URL parameter is required', { status: 400 });
  }

  // SSRF Protection: Pin HTTPS scheme, Supabase Storage host, and exact games/*.html path
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(url);
    if (parsedUrl.protocol !== 'https:') {
      return new NextResponse('Only secure HTTPS URLs are allowed', { status: 403 });
    }
    if (parsedUrl.port || parsedUrl.username || parsedUrl.password) {
      return new NextResponse('Forbidden: explicit URL port or credentials are not allowed', {
        status: 403,
      });
    }

    const allowedHosts = getAllowedGameHosts();
    if (!allowedHosts.has(parsedUrl.hostname.toLowerCase())) {
      return new NextResponse('Forbidden: Target domain is not an authorized cloud storage origin', {
        status: 403,
      });
    }

    if (!isAllowedGamePathname(parsedUrl.pathname)) {
      return new NextResponse('Forbidden: Only cloud HTML game objects are allowed', {
        status: 403,
      });
    }
  } catch {
    return new NextResponse('Invalid URL format', { status: 400 });
  }

  try {
    const response = await fetch(parsedUrl.toString(), {
      redirect: 'error',
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      return new NextResponse(`Failed to fetch game file (HTTP ${response.status})`, {
        status: response.status,
      });
    }

    const upstreamType = (response.headers.get('content-type') || '').toLowerCase();
    if (
      upstreamType &&
      !upstreamType.startsWith('text/html') &&
      !upstreamType.startsWith('text/plain') &&
      !upstreamType.startsWith('application/octet-stream')
    ) {
      return new NextResponse('Forbidden: Upstream asset is not an HTML game', { status: 403 });
    }

    const contentLength = response.headers.get('content-length');
    if (contentLength && Number(contentLength) > MAX_GAME_HTML_BYTES) {
      return new NextResponse('Game file exceeds maximum allowed size', { status: 413 });
    }

    const bodyRead = await readStreamWithLimit(response, MAX_GAME_HTML_BYTES);
    if (!bodyRead.ok) {
      return new NextResponse('Game file exceeds maximum allowed size', { status: 413 });
    }

    return new NextResponse(bodyRead.text, {
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Security-Policy':
          "default-src 'none'; script-src 'unsafe-inline' https://cdn.tailwindcss.com https://cdnjs.cloudflare.com https://cdn.jsdelivr.net https://unpkg.com; style-src 'unsafe-inline' https://cdn.tailwindcss.com https://fonts.googleapis.com https://cdnjs.cloudflare.com https://cdn.jsdelivr.net https://unpkg.com; font-src https://fonts.gstatic.com https://cdnjs.cloudflare.com data:; img-src data: blob: https:; media-src data: blob:; connect-src 'none'; form-action 'none'; frame-ancestors 'self'; object-src 'none'; base-uri 'none'; sandbox allow-scripts allow-forms;",
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'SAMEORIGIN',
        'Referrer-Policy': 'no-referrer',
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (error: any) {
    return safeErrorResponse(error, 'Error loading interactive game', 500);
  }
}
