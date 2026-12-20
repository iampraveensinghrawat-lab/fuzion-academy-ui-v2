import { flushSync } from 'react-dom';

type ViewTransitionInstance = {
  ready: Promise<void>;
  finished: Promise<void>;
};

type ViewTransitionDoc = Document & {
  startViewTransition?: (callback: () => void) => ViewTransitionInstance;
};

let fadeTimer: number | null = null;

export function animateThemeChange(
  nextTheme: 'light' | 'dark',
  applyTheme: (theme: 'light' | 'dark') => void,
  originEl?: HTMLElement | null
): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    applyTheme(nextTheme);
    return;
  }

  const root = document.documentElement;
  const isDark = nextTheme === 'dark';
  const prefersReducedMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (prefersReducedMotion) {
    root.classList.toggle('dark', isDark);
    applyTheme(nextTheme);
    return;
  }

  const vtDoc = document as ViewTransitionDoc;
  if (typeof vtDoc.startViewTransition !== 'function') {
    if (fadeTimer !== null) {
      window.clearTimeout(fadeTimer);
    }
    root.classList.add('theme-fade-transitioning');
    root.classList.toggle('dark', isDark);
    applyTheme(nextTheme);
    fadeTimer = window.setTimeout(() => {
      root.classList.remove('theme-fade-transitioning');
      fadeTimer = null;
    }, 380);
    return;
  }

  const rect = originEl?.getBoundingClientRect();
  const x = rect ? rect.left + rect.width / 2 : window.innerWidth - 48;
  const y = rect ? rect.top + rect.height / 2 : 32;
  const endRadius = Math.hypot(
    Math.max(x, window.innerWidth - x),
    Math.max(y, window.innerHeight - y)
  );

  root.classList.add('theme-view-transitioning');

  try {
    const transition = vtDoc.startViewTransition(() => {
      root.classList.toggle('dark', isDark);
      flushSync(() => {
        applyTheme(nextTheme);
      });
    });

    transition.ready
      .then(() => {
        root.animate(
          {
            clipPath: [
              `circle(0px at ${x}px ${y}px)`,
              `circle(${endRadius}px at ${x}px ${y}px)`,
            ],
          },
          {
            duration: 520,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            pseudoElement: '::view-transition-new(root)',
          }
        );
      })
      .catch(() => {
        // Ignore aborted or interrupted view transitions cleanly
      });

    transition.finished
      .catch(() => {
        // Ignore aborted view transitions cleanly
      })
      .finally(() => {
        root.classList.remove('theme-view-transitioning');
      });
  } catch {
    root.classList.remove('theme-view-transitioning');
    root.classList.toggle('dark', isDark);
    applyTheme(nextTheme);
  }
}
