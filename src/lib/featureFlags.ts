/**
 * Centralized feature toggles so modules can be temporarily hidden
 * and reactivated later with a single boolean change.
 */
export const FEATURE_FLAGS = {
  SPEAKING_LAB_ENABLED: false as boolean,
} as const;
