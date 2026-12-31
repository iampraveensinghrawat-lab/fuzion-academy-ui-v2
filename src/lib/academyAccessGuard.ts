import { getAcademyById, getAcademyBySlug } from '@/lib/academiesStore';
import {
  getAcademyFeatureFlags,
  type PlanFeatureDefaults,
} from '@/lib/saasPlatformStore';

export type AcademyBlockReason =
  | 'paused'
  | 'portal_disabled'
  | 'subscription_expired'
  | 'archived'
  | 'not_found';

export type AcademyAccessEvaluation = {
  allowed: boolean;
  reason: Exclude<AcademyBlockReason, 'not_found'> | null;
};

export type AcademyAccessCheckResult = {
  allowed: boolean;
  reason: AcademyBlockReason | null;
  academyId?: string;
  academySlug?: string;
  academyName?: string;
  helpline?: string;
  features?: PlanFeatureDefaults;
};

const MS_PER_DAY = 86_400_000;
const DEFAULT_GRACE_PERIOD_DAYS = 5;

export function evaluateAcademyAccess(input: {
  status?: string | null;
  deletedAt?: string | null;
  portalAccessEnabled?: boolean | null;
  subscriptionEndsAt?: string | null;
  gracePeriodDays?: number | null;
  nowMs?: number;
}): AcademyAccessEvaluation {
  if (input.deletedAt && input.deletedAt.trim() !== '') {
    return { allowed: false, reason: 'archived' };
  }

  if ((input.status || '').trim().toLowerCase() === 'paused') {
    return { allowed: false, reason: 'paused' };
  }

  if (input.portalAccessEnabled === false) {
    return { allowed: false, reason: 'portal_disabled' };
  }

  const rawEnd = typeof input.subscriptionEndsAt === 'string' ? input.subscriptionEndsAt.trim() : '';
  if (rawEnd) {
    const endMs = Date.parse(rawEnd);
    if (!Number.isNaN(endMs)) {
      const graceDays =
        typeof input.gracePeriodDays === 'number' &&
        Number.isFinite(input.gracePeriodDays) &&
        input.gracePeriodDays >= 0
          ? input.gracePeriodDays
          : DEFAULT_GRACE_PERIOD_DAYS;
      const deadlineMs = endMs + graceDays * MS_PER_DAY;
      const nowMs = typeof input.nowMs === 'number' ? input.nowMs : Date.now();
      if (nowMs > deadlineMs) {
        return { allowed: false, reason: 'subscription_expired' };
      }
    }
  }

  return { allowed: true, reason: null };
}

export function formatAcademyBlockMessage(
  reason: AcademyBlockReason | null,
  academyName?: string
): string {
  const cleanName = academyName?.trim();
  const centerLabel = cleanName ? `${cleanName}` : 'this coaching center';
  const centerPossessive = cleanName ? `${cleanName}'s` : 'this coaching center’s';

  switch (reason) {
    case 'archived':
      return `The portal for ${centerLabel} has been archived and is no longer accessible. Please contact your center administrator if you believe this is an error.`;
    case 'paused':
      return `${centerPossessive} portal is temporarily paused. Please reach out to your center administrator for assistance.`;
    case 'portal_disabled':
      return `Portal access for ${centerLabel} is currently disabled. Please contact your center administrator to restore access.`;
    case 'subscription_expired':
      return `${centerPossessive} subscription has expired and portal access is temporarily suspended. Please contact your center administrator to renew and restore access.`;
    case 'not_found':
      return 'We could not find this coaching center portal. Please double-check the URL or contact your center administrator.';
    default:
      return `${centerPossessive} portal is currently unavailable. Please contact your center administrator for assistance.`;
  }
}

async function buildAcademyAccessResult(
  academy: Awaited<ReturnType<typeof getAcademyById>>
): Promise<AcademyAccessCheckResult> {
  if (!academy) {
    return { allowed: false, reason: 'not_found' };
  }

  const features = await getAcademyFeatureFlags(academy.id);
  const evaluation = evaluateAcademyAccess({
    status: academy.status,
    deletedAt: academy.deletedAt,
    portalAccessEnabled: features.portal_access_enabled,
    subscriptionEndsAt: academy.subscriptionEndsAt,
    gracePeriodDays: academy.gracePeriodDays,
  });

  return {
    allowed: evaluation.allowed,
    reason: evaluation.reason,
    academyId: academy.id,
    academySlug: academy.slug,
    academyName: academy.name,
    ...(academy.helpline ? { helpline: academy.helpline } : {}),
    features,
  };
}

export async function checkAcademyAccessById(
  academyId: string
): Promise<AcademyAccessCheckResult> {
  const cleanId = typeof academyId === 'string' ? academyId.trim() : '';
  if (!cleanId) {
    return { allowed: false, reason: 'not_found' };
  }
  const academy = await getAcademyById(cleanId);
  return buildAcademyAccessResult(academy);
}

export async function checkAcademyAccessBySlug(
  slug: string
): Promise<AcademyAccessCheckResult> {
  const cleanSlug = typeof slug === 'string' ? slug.trim() : '';
  if (!cleanSlug) {
    return { allowed: false, reason: 'not_found' };
  }
  const academy = await getAcademyBySlug(cleanSlug);
  return buildAcademyAccessResult(academy);
}

export async function checkAcademyServiceEnabled(
  academyId: string,
  featureKey: keyof PlanFeatureDefaults
): Promise<{
  allowed: boolean;
  reason: AcademyBlockReason | 'service_disabled' | null;
  academyName?: string;
}> {
  const access = await checkAcademyAccessById(academyId);
  if (!access.allowed) {
    return {
      allowed: false,
      reason: access.reason,
      ...(access.academyName ? { academyName: access.academyName } : {}),
    };
  }

  if (access.features && access.features[featureKey] === false) {
    return {
      allowed: false,
      reason: 'service_disabled',
      ...(access.academyName ? { academyName: access.academyName } : {}),
    };
  }

  return {
    allowed: true,
    reason: null,
    ...(access.academyName ? { academyName: access.academyName } : {}),
  };
}
