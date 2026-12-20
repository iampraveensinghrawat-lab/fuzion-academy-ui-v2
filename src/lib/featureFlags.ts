/**
 * Centralized feature toggles so modules can be temporarily hidden
 * and reactivated later with a single boolean change.
 */
export const FEATURE_FLAGS = {
  SPEAKING_LAB_ENABLED: false as boolean,
  ONLINE_CLASSES_ENABLED:
    process.env.NEXT_PUBLIC_ONLINE_CLASSES_ENABLED !== 'false',
  // Set to true when ready to re-enable Google Meet & Zoom OAuth + Sync Now
  ONLINE_CLASSES_OAUTH_ENABLED: false as boolean,
} as const;
