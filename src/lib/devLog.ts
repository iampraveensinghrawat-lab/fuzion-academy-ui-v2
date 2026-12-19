/**
 * Development-only client warning helper.
 * Prevents non-actionable console.warn noise in production browser logs.
 */
export function devWarn(...args: unknown[]): void {
  if (process.env.NODE_ENV === 'development') {
    console.warn(...args);
  }
}
