const ACADEMY_STORAGE_KEY_RE = /^[a-zA-Z0-9_-]{1,80}$/;

export function sanitizeAcademyStorageKey(academyId: string): string {
  const clean = String(academyId || '').trim();
  if (!clean || clean.includes('..') || clean.includes('/') || clean.includes('\\')) {
    throw new Error('Invalid academy storage key.');
  }
  if (!ACADEMY_STORAGE_KEY_RE.test(clean)) {
    throw new Error('Invalid academy storage key.');
  }
  return clean;
}

export function isPathOwnedByAcademy(storagePath: string, academyId: string): boolean {
  if (!storagePath || typeof storagePath !== 'string') return false;
  if (
    storagePath.includes('..') ||
    storagePath.includes('\\') ||
    storagePath.includes('\0') ||
    /%2e/i.test(storagePath) ||
    /%5c/i.test(storagePath)
  ) {
    return false;
  }
  let safeKey: string;
  try {
    safeKey = sanitizeAcademyStorageKey(academyId);
  } catch {
    return false;
  }
  const normalized = storagePath.replace(/^\/+/, '');
  const segments = normalized.split('/');
  return segments.length >= 2 && segments[0] === safeKey;
}

export type ActivityType =
  | 'competition'
  | 'test'
  | 'mock_interview'
  | 'exam_prep'
  | 'extra_class'
  | 'workshop';

export type ActivityStatus = 'scheduled' | 'closed' | 'cancelled';

export type GalleryAlbumCategory =
  | 'activity_participants'
  | 'activity_winners'
  | 'internal_event'
  | 'promotion';

export const ACTIVITY_TYPE_OPTIONS: Array<{
  value: ActivityType;
  label: string;
  requiresWinnersPhoto: boolean;
}> = [
  { value: 'competition', label: 'Competition', requiresWinnersPhoto: true },
  { value: 'test', label: 'Test / Assessment', requiresWinnersPhoto: true },
  { value: 'mock_interview', label: 'Mock Interview', requiresWinnersPhoto: true },
  { value: 'exam_prep', label: 'Exam Prep', requiresWinnersPhoto: false },
  { value: 'extra_class', label: 'Extra Class', requiresWinnersPhoto: false },
  { value: 'workshop', label: 'Workshop / Seminar', requiresWinnersPhoto: false },
];

export const WINNERS_PHOTO_REQUIRED_TYPES = new Set<ActivityType>([
  'competition',
  'test',
  'mock_interview',
]);

export const VALID_ACTIVITY_TYPES = new Set<ActivityType>([
  'competition',
  'test',
  'mock_interview',
  'exam_prep',
  'extra_class',
  'workshop',
]);

export const VALID_GALLERY_CATEGORIES = new Set<GalleryAlbumCategory>([
  'activity_participants',
  'activity_winners',
  'internal_event',
  'promotion',
]);

export const ACTIVITY_XP_REWARDS = {
  attended: 25,
  secondPlace: 60,
  firstPlace: 100,
} as const;

const ALLOWED_IMAGE_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp']);

export function requiresWinnersPhoto(activityType: ActivityType | string): boolean {
  return WINNERS_PHOTO_REQUIRED_TYPES.has(activityType as ActivityType);
}

export function validateActivityClosure(input: {
  activityType: ActivityType | string;
  participantPhotoCount: number;
  winnersPhotoCount: number;
}): { ok: true } | { ok: false; missing: Array<'participants' | 'winners'>; error: string } {
  const missing: Array<'participants' | 'winners'> = [];
  const participants = Math.max(0, Number(input.participantPhotoCount) || 0);
  const winners = Math.max(0, Number(input.winnersPhotoCount) || 0);

  if (participants < 1) {
    missing.push('participants');
  }
  if (requiresWinnersPhoto(input.activityType) && winners < 1) {
    missing.push('winners');
  }

  if (missing.length === 0) {
    return { ok: true };
  }

  if (missing.length === 2) {
    return {
      ok: false,
      missing,
      error:
        'Upload both a Participants / Group Photo and a Winners Photo (1st & 2nd place) before closing this activity.',
    };
  }
  if (missing[0] === 'participants') {
    return {
      ok: false,
      missing,
      error: 'Upload at least one Participants / Group Photo before closing this activity.',
    };
  }
  return {
    ok: false,
    missing,
    error: 'Upload at least one Winners Photo (1st & 2nd place) before closing this activity.',
  };
}

export function buildCenterGalleryStoragePath(
  academyId: string,
  albumCategory: GalleryAlbumCategory,
  fileName: string
): string {
  const safeAcademyId = sanitizeAcademyStorageKey(academyId);
  if (!VALID_GALLERY_CATEGORIES.has(albumCategory)) {
    throw new Error('Invalid gallery album category.');
  }

  const rawName = String(fileName || '').trim();
  if (!rawName || rawName.includes('..') || rawName.includes('\\') || rawName.includes('\0')) {
    throw new Error('Invalid image filename.');
  }
  const baseName = rawName.split('/').pop() || '';
  const dotIdx = baseName.lastIndexOf('.');
  const rawExt = dotIdx > 0 ? baseName.slice(dotIdx + 1).toLowerCase() : '';
  const safeExt = ALLOWED_IMAGE_EXTENSIONS.has(rawExt) ? rawExt : 'webp';
  const rawStem = dotIdx > 0 ? baseName.slice(0, dotIdx) : baseName;
  const safeStem = rawStem
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 80);

  if (!safeStem) {
    throw new Error('Invalid image filename.');
  }

  return `${safeAcademyId}/${albumCategory}/${safeStem}.${safeExt}`;
}
