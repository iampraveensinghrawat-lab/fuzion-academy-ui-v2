'use client';

import React, { useEffect, useState } from 'react';
import { Download, Share, X } from 'lucide-react';

const DISMISS_KEY = 'fuzion_pwa_install_dismissed';

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt(): Promise<void>;
}

interface NavigatorWithStandalone extends Navigator {
  standalone?: boolean;
}

interface WindowWithCapacitor extends Window {
  Capacitor?: {
    isNativePlatform?: () => boolean;
  };
}

type PromptMode = 'native' | 'ios' | null;

function isDismissed(): boolean {
  try {
    return window.localStorage.getItem(DISMISS_KEY) === '1';
  } catch {
    return false;
  }
}

function persistDismissal(): void {
  try {
    window.localStorage.setItem(DISMISS_KEY, '1');
  } catch {
    // Ignore storage errors in restricted/private browsing contexts
  }
}

function isStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as NavigatorWithStandalone;
  if (nav.standalone === true) return true;
  return (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches
  );
}

function isIosSafari(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent || '';
  const isIosDevice =
    /iPad|iPhone|iPod/i.test(ua) ||
    (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1);
  if (!isIosDevice) return false;
  return /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua);
}

export default function PwaInstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [mode, setMode] = useState<PromptMode>(null);
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const isCapacitorNative =
      (window as WindowWithCapacitor).Capacitor?.isNativePlatform?.() === true;
    if (isCapacitorNative) return;

    // Register service worker safely on HTTPS or localhost
    const isSecureLocal =
      window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1';
    if (
      'serviceWorker' in window.navigator &&
      (window.location.protocol === 'https:' || isSecureLocal)
    ) {
      window.navigator.serviceWorker
        .register('/sw.js', { scope: '/' })
        .catch(() => {});
    }

    if (isStandaloneMode() || isDismissed()) return;

    if (isIosSafari()) {
      setMode('ios');
    }

    const handleBeforeInstallPrompt = (event: Event) => {
      if (isStandaloneMode() || isDismissed()) return;
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
      setMode('native');
    };

    const handleAppInstalled = () => {
      setDeferredPrompt(null);
      setMode(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const handleDismiss = () => {
    persistDismissal();
    setDeferredPrompt(null);
    setMode(null);
  };

  const handleInstall = async () => {
    if (!deferredPrompt || installing) return;
    setInstalling(true);
    try {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setDeferredPrompt(null);
        setMode(null);
      }
    } catch {
      // Ignore user cancellation / prompt errors
    } finally {
      setInstalling(false);
    }
  };

  if (!mode) return null;

  return (
    <div
      role="region"
      aria-label="Install learning portal app"
      className="no-print fixed bottom-[4.75rem] lg:bottom-5 right-3 sm:right-5 z-40 max-w-[calc(100vw-1.5rem)]"
    >
      <div
        className="flex items-center gap-2 rounded-full border pl-2 pr-1.5 py-1.5 shadow-lg backdrop-blur-md transition-colors"
        style={{
          backgroundColor: 'var(--fernly-surface)',
          borderColor: 'var(--fernly-border)',
          color: 'var(--fernly-text)',
        }}
      >
        {mode === 'native' ? (
          <button
            type="button"
            onClick={handleInstall}
            disabled={installing}
            className="inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold transition-opacity hover:opacity-90 disabled:opacity-60 cursor-pointer"
            style={{
              backgroundColor: 'var(--fernly-accent)',
              color: 'var(--fernly-accent-contrast)',
            }}
          >
            <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{installing ? 'Installing...' : 'Install App'}</span>
          </button>
        ) : (
          <div className="flex items-center gap-2 pl-1.5 pr-1 text-xs font-medium">
            <span
              className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full"
              style={{
                backgroundColor: 'var(--fernly-accent-soft)',
                color: 'var(--fernly-accent-text)',
              }}
            >
              <Share className="w-3.5 h-3.5" aria-hidden="true" />
            </span>
            <span className="leading-snug" style={{ color: 'var(--fernly-text)' }}>
              Tap Share &rarr; Add to Home Screen
            </span>
          </div>
        )}

        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dismiss install prompt"
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition-colors hover:opacity-80 cursor-pointer"
          style={{
            backgroundColor: 'var(--fernly-surface-muted)',
            color: 'var(--fernly-text-muted)',
          }}
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
