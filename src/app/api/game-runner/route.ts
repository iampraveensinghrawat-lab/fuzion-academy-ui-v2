import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/security/session';
import { safeErrorResponse } from '@/lib/security/errorHandler';
import { getAcademyById } from '@/lib/academiesStore';
import { checkAcademyAccessById } from '@/lib/academyAccessGuard';
import { resolveSessionAcademyId } from '@/lib/tenantContext';
import {
  extractGameStoragePathFromUrl,
  isPathOwnedByAcademy,
  resolveGamesAccess,
} from '@/lib/studyLibraryAccess';

export const dynamic = 'force-dynamic';

const MAX_GAME_HTML_BYTES = 15 * 1024 * 1024;
const ALLOWED_GAME_PATH_PREFIXES = [
  '/storage/v1/object/public/games/',
  '/storage/v1/object/public/study-materials/games/',
];

const SANDBOX_COMPAT_SHIM = `<script data-fuzion-sandbox-shim="1">(function(){
function createMemStorage(){
  var data = Object.create(null);
  var api = {
    getItem: function(k){ var key = String(k); return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null; },
    setItem: function(k, v){ data[String(k)] = String(v); },
    removeItem: function(k){ delete data[String(k)]; },
    clear: function(){ data = Object.create(null); },
    key: function(i){ var keys = Object.keys(data); return keys[i] !== undefined ? keys[i] : null; }
  };
  return new Proxy(api, {
    get: function(target, prop){
      if (prop === 'length') return Object.keys(data).length;
      if (Object.prototype.hasOwnProperty.call(target, prop)) return target[prop];
      return Object.prototype.hasOwnProperty.call(data, prop) ? data[prop] : undefined;
    },
    set: function(target, prop, value){
      if (typeof prop === 'string' && !Object.prototype.hasOwnProperty.call(target, prop) && prop !== 'length') {
        data[prop] = String(value);
      }
      return true;
    },
    deleteProperty: function(target, prop){
      if (typeof prop === 'string') delete data[prop];
      return true;
    },
    has: function(target, prop){
      return prop === 'length' || Object.prototype.hasOwnProperty.call(target, prop) || Object.prototype.hasOwnProperty.call(data, prop);
    },
    ownKeys: function(){
      return Object.keys(data);
    },
    getOwnPropertyDescriptor: function(target, prop){
      if (Object.prototype.hasOwnProperty.call(data, prop)) {
        return { enumerable: true, configurable: true, writable: true, value: data[prop] };
      }
      return undefined;
    }
  });
}
function ensureStorage(name){
  try {
    var s = window[name];
    var probe = '__fuzion_probe__';
    s.setItem(probe, '1');
    s.removeItem(probe);
  } catch (e) {
    try {
      var mem = createMemStorage();
      Object.defineProperty(window, name, { configurable: true, get: function(){ return mem; } });
    } catch (_) {}
  }
}
ensureStorage('localStorage');
ensureStorage('sessionStorage');
try { void document.cookie; } catch (e) {
  try {
    var cookieJar = Object.create(null);
    Object.defineProperty(document, 'cookie', {
      configurable: true,
      get: function(){
        return Object.keys(cookieJar).map(function(k){ return k + '=' + cookieJar[k]; }).join('; ');
      },
      set: function(val){
        var part = String(val || '').split(';')[0] || '';
        var idx = part.indexOf('=');
        if (idx > 0) cookieJar[part.slice(0, idx).trim()] = part.slice(idx + 1).trim();
      }
    });
  } catch (_) {}
}
(function patchSpeechRecognitionMicPreflight(){
  var Ctor = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Ctor || !Ctor.prototype || typeof Ctor.prototype.start !== 'function') return;
  if (Ctor.prototype.__fuzionMicPreflightPatched) return;
  var origStart = Ctor.prototype.start;
  var micPermissionReady = false;
  Ctor.prototype.__fuzionMicPreflightPatched = true;
  Ctor.prototype.start = function(){
    var self = this;
    var args = arguments;
    if (micPermissionReady || !navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      return origStart.apply(self, args);
    }
    navigator.mediaDevices.getUserMedia({ audio: true }).then(function(stream){
      try {
        stream.getTracks().forEach(function(track){ try { track.stop(); } catch(_){} });
      } catch(_){}
      micPermissionReady = true;
      try {
        origStart.apply(self, args);
      } catch (startErr) {
        if (typeof self.onerror === 'function') {
          self.onerror({ error: 'audio-capture', message: (startErr && startErr.message) || 'Could not start speech recognition.' });
        }
      }
    }).catch(function(err){
      var name = (err && err.name) || '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
        if (typeof self.onerror === 'function') {
          self.onerror({
            error: 'not-allowed',
            message: 'Microphone permission is blocked. Click the lock or mic icon in your browser address bar, allow Microphone, and try again.'
          });
        }
        return;
      }
      if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        if (typeof self.onerror === 'function') {
          self.onerror({
            error: 'audio-capture',
            message: 'No working microphone was found on this device. Please connect or unmute your microphone and try again.'
          });
        }
        return;
      }
      try { origStart.apply(self, args); } catch(_){}
    });
  };
})();
})();</script>`;

function injectSandboxCompatShim(html: string): string {
  if (html.includes('data-fuzion-sandbox-shim="1"')) return html;
  if (/<head(?:\s[^>]*)?>/i.test(html)) {
    return html.replace(/<head(?:\s[^>]*)?>/i, (m) => `${m}\n${SANDBOX_COMPAT_SHIM}`);
  }
  if (/<html(?:\s[^>]*)?>/i.test(html)) {
    return html.replace(/<html(?:\s[^>]*)?>/i, (m) => `${m}\n${SANDBOX_COMPAT_SHIM}`);
  }
  if (/<!doctype[^>]*>/i.test(html)) {
    return html.replace(/<!doctype[^>]*>/i, (m) => `${m}\n${SANDBOX_COMPAT_SHIM}`);
  }
  return `${SANDBOX_COMPAT_SHIM}\n${html}`;
}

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

  const sessionAcademyId = resolveSessionAcademyId(session);
  const access = await checkAcademyAccessById(sessionAcademyId);
  if (!access.allowed) {
    return new NextResponse('Center portal unavailable.', { status: 403 });
  }

  const academy = await getAcademyById(sessionAcademyId);
  const academyCategory = academy?.academyCategory === 'general' ? 'general' : 'english';
  const gamesAccess = resolveGamesAccess({
    academyCategory,
    gamesLibrary: access.features?.games_library_enabled !== false,
    htmlGameUploader: access.features?.html_game_uploader_enabled === true,
  });
  if (!gamesAccess.hasGamesArcade) {
    return new NextResponse('Games Arcade is disabled for this coaching center.', {
      status: 403,
    });
  }

  const url = req.nextUrl.searchParams.get('url');
  if (!url) {
    return new NextResponse('URL parameter is required', { status: 400 });
  }

  const lowerRawUrl = url.toLowerCase();
  if (
    url.includes('..') ||
    url.includes('\\') ||
    url.includes('\0') ||
    lowerRawUrl.includes('%2e')
  ) {
    return new NextResponse('Forbidden: invalid game path', { status: 403 });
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

    const storagePath = extractGameStoragePathFromUrl(parsedUrl.toString());
    if (!storagePath || !isPathOwnedByAcademy(storagePath, sessionAcademyId)) {
      return new NextResponse('Forbidden: cross-academy game access denied', {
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

    const patchedHtml = injectSandboxCompatShim(bodyRead.text);

    return new NextResponse(patchedHtml, {
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Security-Policy':
          "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' https://cdn.tailwindcss.com https://cdnjs.cloudflare.com https://cdn.jsdelivr.net https://unpkg.com https://esm.sh; style-src 'unsafe-inline' https://cdn.tailwindcss.com https://fonts.googleapis.com https://cdnjs.cloudflare.com https://cdn.jsdelivr.net https://unpkg.com; font-src https://fonts.gstatic.com https://cdnjs.cloudflare.com https://cdn.jsdelivr.net https://unpkg.com data:; img-src data: blob: https:; media-src data: blob: https:; worker-src blob:; connect-src 'none'; form-action 'none'; frame-ancestors 'self'; object-src 'none'; base-uri 'none'; sandbox allow-scripts allow-same-origin allow-forms allow-modals;",
        'Permissions-Policy': 'camera=(), microphone=(self), geolocation=()',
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
