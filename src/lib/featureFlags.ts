/**
 * Centralized feature toggles so modules can be temporarily hidden
 * and reactivated later with a single boolean change.
 */
export const FEATURE_FLAGS = {
  SPEAKING_LAB_ENABLED: false as boolean,
  ONLINE_CLASSES_ENABLED:
    process.env.NEXT_PUBLIC_ONLINE_CLASSES_ENABLED !== 'false',
} as const;
