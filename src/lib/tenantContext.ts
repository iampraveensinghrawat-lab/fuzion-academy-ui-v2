import { getAcademyBySlug, listAcademies } from '@/lib/academiesStore';

export const DEFAULT_ACADEMY_ID = '00000000-0000-4000-8000-000000000001';
export const DEFAULT_ACADEMY_SLUG = 'fuzion-academy';

export function resolveEffectiveAcademyId(academyId?: string | null): string {
  const clean = typeof academyId === 'string' ? academyId.trim() : '';
  return clean || DEFAULT_ACADEMY_ID;
}

export function resolveSessionAcademyId(
  session?: { academyId?: string | null } | null
): string {
  return resolveEffectiveAcademyId(session?.academyId);
}

export function isSameAcademy(
  recordAcademyId: string | null | undefined,
  targetAcademyId: string | null | undefined
): boolean {
  return (
    resolveEffectiveAcademyId(recordAcademyId) ===
    resolveEffectiveAcademyId(targetAcademyId)
  );
}

export async function resolveAcademyBySlugOrId(input?: {
  academyId?: string | null;
  academySlug?: string | null;
}): Promise<{ academyId: string; academySlug: string }> {
  const rawSlug = typeof input?.academySlug === 'string' ? input.academySlug.trim() : '';
  const rawId = typeof input?.academyId === 'string' ? input.academyId.trim() : '';

  if (rawSlug) {
    try {
      const matched = await getAcademyBySlug(rawSlug);
      if (matched) {
        return { academyId: matched.id, academySlug: matched.slug };
      }
    } catch {
      // Safe fallback below
    }
  }

  if (rawId) {
    try {
      const { academies } = await listAcademies();
      const matched = academies.find((a) => a.id === rawId);
      if (matched) {
        return { academyId: matched.id, academySlug: matched.slug };
      }
    } catch {
      // Safe fallback below
    }
  }

  return {
    academyId: DEFAULT_ACADEMY_ID,
    academySlug: DEFAULT_ACADEMY_SLUG,
  };
}
