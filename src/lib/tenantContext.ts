import { getAcademyBySlug, listAcademies } from '@/lib/academiesStore';

export const DEFAULT_ACADEMY_ID = '00000000-0000-4000-8000-000000000001';
export const DEFAULT_ACADEMY_SLUG = 'fuzion-academy';

const CACHE_TTL_MS = 60_000;
const globalForTenantCache = globalThis as unknown as {
  __sysAcademyCache?: {
    byId: Map<string, { academyId: string; academySlug: string }>;
    bySlug: Map<string, { academyId: string; academySlug: string }>;
    at: number;
  };
};

async function getAcademyLookupCache() {
  const cached = globalForTenantCache.__sysAcademyCache;
  if (cached && Date.now() - cached.at < CACHE_TTL_MS && cached.byId.size > 0) {
    return cached;
  }
  const { academies } = await listAcademies();
  const byId = new Map<string, { academyId: string; academySlug: string }>();
  const bySlug = new Map<string, { academyId: string; academySlug: string }>();
  for (const a of academies) {
    const entry = { academyId: a.id, academySlug: a.slug };
    byId.set(a.id, entry);
    bySlug.set(a.slug.toLowerCase(), entry);
  }
  const next = { byId, bySlug, at: Date.now() };
  // Only overwrite cache with a richer result or if empty (prevents transient fallback wiping known tenants)
  if (!cached || byId.size >= cached.byId.size || byId.size > 1) {
    globalForTenantCache.__sysAcademyCache = next;
    return next;
  }
  return cached;
}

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
  const rawSlug = typeof input?.academySlug === 'string' ? input.academySlug.trim().toLowerCase() : '';
  const rawId = typeof input?.academyId === 'string' ? input.academyId.trim() : '';

  try {
    const cache = await getAcademyLookupCache();
    // Prefer authoritative non-default academyId over a potentially stale slug
    if (rawId && rawId !== DEFAULT_ACADEMY_ID) {
      const byIdHit = cache.byId.get(rawId);
      if (byIdHit) return byIdHit;
    }
    if (rawSlug) {
      const bySlugHit = cache.bySlug.get(rawSlug);
      if (bySlugHit) return bySlugHit;
    }
    if (rawId) {
      const byIdHit = cache.byId.get(rawId);
      if (byIdHit) return byIdHit;
    }
  } catch {
    // Fall through to direct slug lookup below
  }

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
    const cachedHit = globalForTenantCache.__sysAcademyCache?.byId.get(rawId);
    if (cachedHit) return cachedHit;
    // Never silently rewrite a non-default academyId to Fuzion Academy on transient DB errors
    if (rawId !== DEFAULT_ACADEMY_ID) {
      return {
        academyId: rawId,
        academySlug: rawSlug && rawSlug !== DEFAULT_ACADEMY_SLUG ? rawSlug : '',
      };
    }
  }

  return {
    academyId: DEFAULT_ACADEMY_ID,
    academySlug: DEFAULT_ACADEMY_SLUG,
  };
}
