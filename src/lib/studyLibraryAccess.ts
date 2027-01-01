export type StudyLibraryCategory = 'english' | 'general';

export interface StudyLibraryAccessInput {
  academyCategory: StudyLibraryCategory;
  sharedPdfLibrary: boolean;
  pdfUploader: boolean;
}

export interface StudyLibraryAccessResult {
  canViewSharedEnglishPdfs: boolean;
  canUploadPdfs: boolean;
  hasStudyLibrary: boolean;
}

export interface GamesAccessInput {
  academyCategory: StudyLibraryCategory;
  gamesLibrary: boolean;
  htmlGameUploader: boolean;
}

export interface GamesAccessResult {
  canViewSharedEslGames: boolean;
  canUploadHtmlGames: boolean;
  hasGamesArcade: boolean;
}

const SAFE_ACADEMY_KEY_RE = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,127}$/;

/**
 * Strictly validates and returns a safe folder key for a coaching center.
 * Throws on empty values, traversal sequences, slashes, backslashes, or
 * characters outside [a-zA-Z0-9_-].
 */
export function sanitizeAcademyStorageKey(academyId: string): string {
  if (typeof academyId !== 'string') {
    throw new Error('Invalid academy storage key: expected a string.');
  }
  const trimmed = academyId.trim();
  if (
    !trimmed ||
    trimmed.includes('..') ||
    trimmed.includes('/') ||
    trimmed.includes('\\') ||
    trimmed.includes('\0') ||
    !SAFE_ACADEMY_KEY_RE.test(trimmed)
  ) {
    throw new Error(`Invalid academy storage key: "${trimmed}"`);
  }
  return trimmed;
}

function sanitizePdfBaseName(fileName: string): string {
  if (typeof fileName !== 'string') {
    throw new Error('Invalid PDF file name: expected a string.');
  }
  const normalized = fileName.trim().replace(/\\/g, '/');
  if (!normalized || normalized.includes('\0')) {
    throw new Error('Invalid PDF file name.');
  }
  const parts = normalized.split('/');
  const rawBase = parts[parts.length - 1] || '';
  if (!rawBase || rawBase === '.' || rawBase === '..') {
    throw new Error('Invalid PDF file name.');
  }
  const cleaned = rawBase
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/\.{2,}/g, '.')
    .replace(/^[._]+/, '');
  if (!cleaned || !cleaned.toLowerCase().endsWith('.pdf')) {
    throw new Error(`Only .pdf file names are allowed: "${rawBase}"`);
  }
  const baseWithoutExt = cleaned.slice(0, -4).replace(/[._]+$/, '');
  if (!baseWithoutExt) {
    throw new Error(`Invalid PDF file name: "${rawBase}"`);
  }
  const cappedStem = baseWithoutExt.slice(0, 180);
  return `${cappedStem}.pdf`;
}

/**
 * Builds a strict per-center PDF storage path: `<safeAcademyId>/<safeBaseName>`.
 * Strips any directory prefixes or traversal segments from `fileName`.
 */
export function buildCenterPdfStoragePath(academyId: string, fileName: string): string {
  const safeAcademyId = sanitizeAcademyStorageKey(academyId);
  const safeBaseName = sanitizePdfBaseName(fileName);
  return `${safeAcademyId}/${safeBaseName}`;
}

/**
 * Strictly checks whether a storage path belongs to the specified academy folder.
 * Rejects backslashes, null bytes, `..` traversal (raw or URL-encoded), flat root
 * files, empty/dot segments, and prefix collisions.
 */
export function isPathOwnedByAcademy(storagePath: string, academyId: string): boolean {
  if (typeof storagePath !== 'string' || !storagePath.trim()) {
    return false;
  }

  let safeAcademyId: string;
  try {
    safeAcademyId = sanitizeAcademyStorageKey(academyId);
  } catch {
    return false;
  }

  let decoded: string;
  try {
    decoded = decodeURIComponent(storagePath);
  } catch {
    return false;
  }

  for (const candidate of [storagePath, decoded]) {
    if (
      candidate.includes('\\') ||
      candidate.includes('\0') ||
      candidate.includes('..')
    ) {
      return false;
    }

    const trimmed = candidate.trim().replace(/^\/+/, '');
    if (!trimmed) return false;

    const segments = trimmed.split('/');
    if (segments.length < 2) return false;
    if (segments.some((seg) => !seg || seg === '.' || seg === '..')) {
      return false;
    }
    if (segments[0] !== safeAcademyId) {
      return false;
    }
  }

  return true;
}

/**
 * Extracts the bucket-relative object path from a Supabase Storage URL for the
 * given bucket, or returns null if the URL does not reference that bucket.
 */
export function extractStoragePathFromUrl(
  fileUrl: string,
  bucketName = 'study-materials'
): string | null {
  if (typeof fileUrl !== 'string' || !fileUrl.trim()) {
    return null;
  }
  try {
    const parsed = new URL(fileUrl.trim());
    const markers = [
      `/storage/v1/object/public/${bucketName}/`,
      `/storage/v1/object/sign/${bucketName}/`,
      `/storage/v1/object/authenticated/${bucketName}/`,
      `/storage/v1/object/${bucketName}/`,
    ];
    for (const marker of markers) {
      const idx = parsed.pathname.indexOf(marker);
      if (idx >= 0) {
        const rawRel = parsed.pathname.slice(idx + marker.length);
        if (!rawRel) return null;
        return decodeURIComponent(rawRel);
      }
    }
    return null;
  } catch {
    return null;
  }
}

function sanitizeHtmlGameBaseName(fileName: string): string {
  if (typeof fileName !== 'string') {
    throw new Error('Invalid HTML game file name: expected a string.');
  }
  const normalized = fileName.trim().replace(/\\/g, '/');
  if (!normalized || normalized.includes('\0')) {
    throw new Error('Invalid HTML game file name.');
  }
  const parts = normalized.split('/');
  const rawBase = parts[parts.length - 1] || '';
  if (!rawBase || rawBase === '.' || rawBase === '..') {
    throw new Error('Invalid HTML game file name.');
  }
  const cleaned = rawBase
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/\.{2,}/g, '.')
    .replace(/^[._]+/, '');
  const lower = cleaned.toLowerCase();
  const ext = lower.endsWith('.html') ? '.html' : lower.endsWith('.htm') ? '.htm' : '';
  if (!cleaned || !ext) {
    throw new Error(`Only .html or .htm game file names are allowed: "${rawBase}"`);
  }
  const baseWithoutExt = cleaned.slice(0, -ext.length).replace(/[._]+$/, '');
  if (!baseWithoutExt) {
    throw new Error(`Invalid HTML game file name: "${rawBase}"`);
  }
  const cappedStem = baseWithoutExt.slice(0, 180);
  return `${cappedStem}${ext}`;
}

/**
 * Builds a strict per-center HTML game storage path: `<safeAcademyId>/<safeBaseName>`.
 * Strips any directory prefixes or traversal segments from `fileName`.
 */
export function buildCenterGameStoragePath(academyId: string, fileName: string): string {
  const safeAcademyId = sanitizeAcademyStorageKey(academyId);
  const safeBaseName = sanitizeHtmlGameBaseName(fileName);
  return `${safeAcademyId}/${safeBaseName}`;
}

/**
 * Extracts the center-relative game object path from a Supabase Storage URL
 * referencing either the `games` bucket or `study-materials/games/` prefix.
 * Returns null if the URL is not a cloud storage game URL.
 */
export function extractGameStoragePathFromUrl(fileUrl: string): string | null {
  const fromGamesBucket = extractStoragePathFromUrl(fileUrl, 'games');
  if (fromGamesBucket) {
    return fromGamesBucket;
  }
  const fromStudyMaterials = extractStoragePathFromUrl(fileUrl, 'study-materials');
  if (fromStudyMaterials && fromStudyMaterials.toLowerCase().startsWith('games/')) {
    const stripped = fromStudyMaterials.slice('games/'.length);
    return stripped || null;
  }
  return null;
}

/**
 * Returns the visible Super Admin Master Feature Toggle keys for an academy category.
 * Non-English (`general`) coaching centers hide both `shared_pdf_library_enabled` and
 * `games_library_enabled` while keeping `pdf_uploader_enabled`, `html_game_uploader_enabled`,
 * and all other toggles.
 */
export function getVisibleMasterToggleKeys(
  academyCategory: StudyLibraryCategory,
  allKeys: string[]
): string[] {
  if (academyCategory === 'general') {
    return allKeys.filter(
      (key) => key !== 'shared_pdf_library_enabled' && key !== 'games_library_enabled'
    );
  }
  return [...allKeys];
}

/**
 * Resolves effective Study Library permissions for a coaching center.
 */
export function resolveStudyLibraryAccess(
  input: StudyLibraryAccessInput
): StudyLibraryAccessResult {
  const canViewSharedEnglishPdfs =
    input.academyCategory !== 'general' && Boolean(input.sharedPdfLibrary);
  const canUploadPdfs = Boolean(input.pdfUploader);
  const hasStudyLibrary = canViewSharedEnglishPdfs || canUploadPdfs;

  return {
    canViewSharedEnglishPdfs,
    canUploadPdfs,
    hasStudyLibrary,
  };
}

/**
 * Resolves effective Games Arcade permissions for a coaching center.
 */
export function resolveGamesAccess(input: GamesAccessInput): GamesAccessResult {
  const canViewSharedEslGames =
    input.academyCategory !== 'general' && Boolean(input.gamesLibrary);
  const canUploadHtmlGames = Boolean(input.htmlGameUploader);
  const hasGamesArcade = canViewSharedEslGames || canUploadHtmlGames;

  return {
    canViewSharedEslGames,
    canUploadHtmlGames,
    hasGamesArcade,
  };
}
