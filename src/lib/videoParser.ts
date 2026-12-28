/**
 * Pure TypeScript URL parser & shared types for the Recorded Video Lectures Library.
 * Supports ONLY YouTube (Unlisted/Public) and Google Drive video links.
 * Safe to import from both client components and Next.js API routes.
 */

export type LectureProvider = 'youtube' | 'gdrive';

export type ParseLectureVideoResult =
  | {
      ok: true;
      provider: LectureProvider;
      videoId: string;
      embedUrl: string;
    }
  | {
      ok: false;
      error: string;
    };

export interface StaffLectureItem {
  id: string;
  academyId: string;
  batchId: string;
  title: string;
  description: string | null;
  classDate: string;
  provider: LectureProvider;
  rawUrl: string;
  videoId: string;
  embedUrl: string;
  durationMinutes: number | null;
  notesUrl: string | null;
  isPublished: boolean;
  isExpired: boolean;
  expiresAt: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
  totalBatchStudents: number;
  watchedCount: number;
  absentCount: number;
  absentCaughtUpCount: number;
}

export interface StudentLectureItem {
  id: string;
  batchId: string;
  title: string;
  description: string | null;
  classDate: string;
  provider: LectureProvider;
  videoId: string;
  embedUrl: string;
  durationMinutes: number | null;
  notesUrl: string | null;
  expiresAt: string | null;
  watched: boolean;
  lastWatchedAt: string | null;
  wasAbsentOnClassDate: boolean;
  isMissedCatchUp: boolean;
}

export interface LectureWatchStudentItem {
  id: string;
  name: string;
  email: string;
  studentCode: string | null;
  watched: boolean;
  lastWatchedAt: string | null;
  wasAbsentOnClassDate: boolean;
}

export interface LectureWatchStatusResponse {
  lectureId: string;
  batchId: string;
  classDate: string;
  totalStudents: number;
  watchedCount: number;
  absentCount: number;
  absentCaughtUpCount: number;
  students: LectureWatchStudentItem[];
}

export const YOUTUBE_VIDEO_ID_RE = /^[a-zA-Z0-9_-]{6,20}$/;
export const GDRIVE_FILE_ID_RE = /^[a-zA-Z0-9_-]{10,80}$/;

const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
]);

const YOUTU_BE_HOSTS = new Set(['youtu.be', 'www.youtu.be']);
const GDRIVE_HOSTS = new Set(['drive.google.com']);

const UNSUPPORTED_PROVIDER_ERROR =
  'Only YouTube (Unlisted/Public) and Google Drive video links are supported. Vimeo, Bunny, Mux, S3, and other links are not allowed.';

export function buildLectureEmbedUrl(
  provider: LectureProvider,
  videoId: string
): string {
  const cleanId = typeof videoId === 'string' ? videoId.trim() : '';

  if (provider === 'youtube') {
    if (!YOUTUBE_VIDEO_ID_RE.test(cleanId)) {
      throw new Error('Invalid YouTube video ID.');
    }
    return `https://www.youtube-nocookie.com/embed/${cleanId}?rel=0&modestbranding=1&iv_load_policy=3`;
  }

  if (provider === 'gdrive') {
    if (!GDRIVE_FILE_ID_RE.test(cleanId)) {
      throw new Error('Invalid Google Drive file ID.');
    }
    return `https://drive.google.com/file/d/${cleanId}/preview`;
  }

  throw new Error('Unsupported video provider.');
}

function getPathSegments(pathname: string): string[] {
  return pathname.split('/').filter(Boolean);
}

export function parseLectureVideoUrl(rawInput: string): ParseLectureVideoResult {
  if (typeof rawInput !== 'string') {
    return {
      ok: false,
      error: 'Please paste a YouTube or Google Drive video link.',
    };
  }

  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      ok: false,
      error: 'Please paste a YouTube or Google Drive video link.',
    };
  }

  // Explicitly block dangerous schemes before URL parsing
  if (/^(javascript|data|vbscript|file|blob):/i.test(trimmed)) {
    return {
      ok: false,
      error: 'Invalid URL protocol. Please paste an https:// YouTube or Google Drive link.',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      ok: false,
      error: 'Please enter a valid https:// YouTube or Google Drive video URL.',
    };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return {
      ok: false,
      error: 'Invalid URL protocol. Only https:// and http:// links are allowed.',
    };
  }

  const host = parsed.hostname.toLowerCase();
  const segments = getPathSegments(parsed.pathname);

  // 1. youtu.be/<VIDEO_ID>
  if (YOUTU_BE_HOSTS.has(host)) {
    const candidate = segments.length === 1 ? segments[0] : '';
    if (!candidate || !YOUTUBE_VIDEO_ID_RE.test(candidate)) {
      return {
        ok: false,
        error: 'Could not extract a valid YouTube video ID from the youtu.be link.',
      };
    }
    return {
      ok: true,
      provider: 'youtube',
      videoId: candidate,
      embedUrl: buildLectureEmbedUrl('youtube', candidate),
    };
  }

  // 2. youtube.com patterns: /watch?v=, /embed/, /live/, /shorts/
  if (YOUTUBE_HOSTS.has(host)) {
    let candidate = '';

    if (segments.length === 1 && segments[0] === 'watch') {
      candidate = (parsed.searchParams.get('v') || '').trim();
    } else if (
      segments.length >= 2 &&
      (segments[0] === 'embed' ||
        segments[0] === 'live' ||
        segments[0] === 'shorts')
    ) {
      candidate = segments[1].trim();
    }

    if (!candidate || !YOUTUBE_VIDEO_ID_RE.test(candidate)) {
      return {
        ok: false,
        error:
          'Unsupported YouTube URL format. Use a watch, youtu.be, embed, live, or shorts video link.',
      };
    }

    return {
      ok: true,
      provider: 'youtube',
      videoId: candidate,
      embedUrl: buildLectureEmbedUrl('youtube', candidate),
    };
  }

  // 3. drive.google.com patterns: /file/d/<ID>/view..., /file/d/<ID>/preview, /open?id=<ID>, /uc?id=<ID>
  if (GDRIVE_HOSTS.has(host)) {
    let candidate = '';

    if (
      segments.length >= 3 &&
      segments[0] === 'file' &&
      segments[1] === 'd'
    ) {
      const action = (segments[3] || '').toLowerCase();
      if (segments.length === 3 || action === 'view' || action === 'preview') {
        candidate = segments[2].trim();
      }
    } else if (segments.length === 1 && (segments[0] === 'open' || segments[0] === 'uc')) {
      candidate = (parsed.searchParams.get('id') || '').trim();
    }

    if (!candidate || !GDRIVE_FILE_ID_RE.test(candidate)) {
      return {
        ok: false,
        error:
          'Unsupported Google Drive URL format. Use a /file/d/FILE_ID/view, /preview, /open?id=, or /uc?id= link.',
      };
    }

    return {
      ok: true,
      provider: 'gdrive',
      videoId: candidate,
      embedUrl: buildLectureEmbedUrl('gdrive', candidate),
    };
  }

  return {
    ok: false,
    error: UNSUPPORTED_PROVIDER_ERROR,
  };
}

export function validateSafeNotesUrl(
  rawInput: string | null | undefined
): { ok: true; url: string | null } | { ok: false; error: string } {
  if (rawInput === null || rawInput === undefined) {
    return { ok: true, url: null };
  }
  if (typeof rawInput !== 'string') {
    return { ok: false, error: 'Notes URL must be a string.' };
  }

  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { ok: true, url: null };
  }
  if (trimmed.length > 1000) {
    return { ok: false, error: 'Notes URL must be 1000 characters or fewer.' };
  }
  if (/[\u0000-\u001f\u007f\\]/.test(trimmed)) {
    return { ok: false, error: 'Notes URL contains invalid characters.' };
  }

  // Allow single leading slash relative paths, reject protocol-relative //
  if (trimmed.startsWith('/')) {
    if (trimmed.startsWith('//')) {
      return {
        ok: false,
        error: 'Notes URL cannot be a protocol-relative URL (//).',
      };
    }
    return { ok: true, url: trimmed };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      ok: false,
      error: 'Notes URL must start with https://, http://, or /.',
    };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return {
      ok: false,
      error: 'Notes URL must start with https://, http://, or /.',
    };
  }

  return { ok: true, url: trimmed };
}
