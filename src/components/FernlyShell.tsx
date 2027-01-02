'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { useAppStore } from '@/lib/store';
import { useAuthStore } from '@/lib/authStore';
import NotificationBell from '@/components/NotificationBell';
import ProfilePhotoPicker from '@/components/ProfilePhotoPicker';
import PwaInstallPrompt from '@/components/PwaInstallPrompt';
import { FEATURE_FLAGS } from '@/lib/featureFlags';
import {
  getAcademyInitials,
  useTenantBranding,
} from '@/lib/useTenantBranding';
import { animateThemeChange } from '@/lib/themeTransition';
import {
  LayoutDashboard,
  Gamepad2,
  Mic,
  BookOpen,
  Trophy,
  ShieldCheck,
  Settings,
  HelpCircle,
  Search,
  Sun,
  Moon,
  LogIn,
  LogOut,
  Phone,
  Sparkles,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  User,
  Bell,
  Palette,
  Check,
  MapPin,
  MoreHorizontal,
  X,
  ExternalLink,
  ClipboardCheck,
  Copy,
  Video,
  PlayCircle,
  Calendar,
  PanelLeftClose,
  PanelLeftOpen,
  Download,
  Smartphone,
  Share,
} from 'lucide-react';

interface SidebarBeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt(): Promise<void>;
}

const SIDEBAR_COLLAPSE_KEY = 'sys_sidebar_collapsed';
const PWA_DISMISS_KEY = 'fuzion_pwa_install_dismissed';

function isCompactCountBadge(pill: string | number): boolean {
  if (typeof pill === 'number') return true;
  const trimmed = pill.trim();
  return /^\d{1,3}$/.test(trimmed) || trimmed.length <= 2;
}

type ShellView = 'tab' | 'quizzes' | 'settings' | 'help';
type SettingsSubTab = 'profile' | 'notifications' | 'appearance';
type AccentId =
  | 'forest'
  | 'ocean'
  | 'teal'
  | 'ember'
  | 'indigo'
  | 'amber'
  | 'sapphire'
  | 'crimson'
  | 'gold'
  | 'slate'
  | 'olive'
  | 'burgundy';

interface AccentOption {
  id: AccentId;
  label: string;
  hex: string;
  description: string;
}

const VALID_ACCENT_IDS: readonly AccentId[] = [
  'forest',
  'ocean',
  'teal',
  'ember',
  'indigo',
  'amber',
  'sapphire',
  'crimson',
  'gold',
  'slate',
  'olive',
  'burgundy',
];

const ACCENT_OPTIONS: AccentOption[] = [
  { id: 'indigo', label: 'Midnight Indigo', hex: '#18224D', description: 'Shine Your Skill flagship' },
  { id: 'amber', label: 'Solar Amber', hex: '#D97706', description: 'Energetic warm gold' },
  { id: 'forest', label: 'Forest', hex: '#0F5132', description: 'Calm botanical emerald' },
  { id: 'ocean', label: 'Ocean', hex: '#1D4ED8', description: 'Crisp academic cobalt' },
  { id: 'teal', label: 'Teal', hex: '#0F766E', description: 'Balanced studio cyan' },
  { id: 'ember', label: 'Ember', hex: '#9A3412', description: 'Warm terracotta clay' },
  { id: 'sapphire', label: 'Sapphire', hex: '#0369A1', description: 'Bright sky authority' },
  { id: 'crimson', label: 'Crimson', hex: '#B91C1C', description: 'Bold coaching red' },
  { id: 'gold', label: 'Ochre Gold', hex: '#A16207', description: 'Classic medal brass' },
  { id: 'slate', label: 'Slate Ink', hex: '#1E293B', description: 'Executive charcoal' },
  { id: 'olive', label: 'Olive', hex: '#3F6212', description: 'Natural campus green' },
  { id: 'burgundy', label: 'Burgundy', hex: '#881337', description: 'Deep academic maroon' },
];

const CUSTOM_HEX_RE = /^#[0-9a-fA-F]{6}$/;

export interface ShellNotificationPrefItem {
  key: string;
  title: string;
  desc: string;
  defaultEnabled?: boolean;
}

const ACADEMY_FAQS = [
  {
    q: 'How does the AI Speaking Lab evaluate my fluency?',
    a: 'Record any prompt in the Speaking Lab to receive instant CEFR-aligned scoring across fluency, grammar, vocabulary, and pronunciation, along with actionable corrections.',
  },
  {
    q: 'How do XP, streaks, and 200+ Games work?',
    a: 'Every completed game, speaking session, and homework task awards XP. Maintain your daily streak to climb your academy Leaderboard and unlock certificates.',
  },
  {
    q: 'Where can I download Study Library PDFs?',
    a: 'Open Study Library from the left menu to browse 120+ curated grammar sheets, IELTS cue cards, and vocabulary packs filtered by your CEFR level.',
  },
  {
    q: 'How do I join Live Hybrid Batches?',
    a: 'Call your academy helpline or click Book Free Demo in the sidebar to schedule a free assessment online or on campus.',
  },
];

interface QuickJumpItem {
  id: string;
  label: string;
  category: string;
  action: () => void;
}

export interface FernlyCustomNavItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  pill?: string | number;
}

export interface FernlyShellProps {
  children: React.ReactNode;
  customNavItems?: FernlyCustomNavItem[];
  activeCustomNavId?: string;
  onCustomNavSelect?: (id: string) => void;
  brandSubtitle?: string;
  brandOverride?: {
    name: string;
    logoUrl?: string;
    darkLogoUrl?: string;
    noLogoFilter?: boolean;
  };
  menuLabel?: string;
  searchPlaceholder?: string;
  onSearchChange?: (query: string) => void;
  hideQuizzesItem?: boolean;
  customNotificationBell?: React.ReactNode;
  customProfilePanel?: React.ReactNode;
  customAppearanceExtras?: React.ReactNode;
  customNotificationPrefs?: ShellNotificationPrefItem[];
  notificationStorageKey?: string;
  notificationUpdateEvent?: string;
  customUserBadge?: {
    name: string;
    roleLabel: string;
    onLogout: () => void;
  };
  promoCard?: {
    badge: string;
    description: string;
    ctaLabel: string;
    ctaUrl?: string;
    onCtaClick?: () => void;
  };
}

export default function FernlyShell({
  children,
  customNavItems,
  activeCustomNavId,
  onCustomNavSelect,
  brandSubtitle = 'English Learning Hub',
  brandOverride,
  menuLabel = 'Menu',
  searchPlaceholder = 'Search...',
  onSearchChange,
  hideQuizzesItem = false,
  customNotificationBell,
  customProfilePanel,
  customAppearanceExtras,
  customNotificationPrefs,
  notificationStorageKey,
  notificationUpdateEvent,
  customUserBadge,
  promoCard,
}: FernlyShellProps) {
  const {
    activeTab,
    setActiveTab,
    theme,
    setTheme,
    studentName,
    studentLevel,
    studentBatch,
    studentCefr,
    studentXp,
    studentStreak,
  } = useAppStore();
  const { currentUser, logout } = useAuthStore();
  const brand = useTenantBranding();
  const shellBrandName = brandOverride?.name || brand.name;
  const shellLogoUrl = brandOverride?.logoUrl ?? brand.logoUrl ?? undefined;
  const shellDarkLogoUrl = brandOverride?.darkLogoUrl || shellLogoUrl;
  const shellNoLogoFilter = Boolean(brandOverride?.noLogoFilter);

  useEffect(() => {
    if (typeof document === 'undefined' || brandOverride || brand.isDefault) return;
    const targetTitle = `${brandSubtitle || 'Learning Portal'} | ${brand.name}`;
    document.title = targetTitle;
    const rafId = window.requestAnimationFrame(() => {
      document.title = targetTitle;
    });
    const timerId = window.setTimeout(() => {
      document.title = targetTitle;
    }, 60);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
    };
  }, [brandOverride, brand.isDefault, brand.name, brandSubtitle]);

  const [shellView, setShellView] = useState<ShellView>('tab');
  const prevCustomNavIdRef = useRef(activeCustomNavId);
  useEffect(() => {
    if (prevCustomNavIdRef.current !== activeCustomNavId) {
      prevCustomNavIdRef.current = activeCustomNavId;
      setShellView('tab');
    }
  }, [activeCustomNavId]);

  // Reset scroll to top when switching tabs or shell views so the sticky top bar
  // never overlaps the top of the newly displayed view.
  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, left: 0 });
    }
  }, [activeTab, shellView, activeCustomNavId]);
  const [settingsSubTab, setSettingsSubTab] = useState<SettingsSubTab>('appearance');
  const [accent, setAccent] = useState<AccentId>('forest');
  const [customHex, setCustomHex] = useState<string>('#18224D');
  const [customHexActive, setCustomHexActive] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  const [liveQuizzes, setLiveQuizzes] = useState<any[]>([]);
  const [quizzesLoading, setQuizzesLoading] = useState(false);
  const [loggingQuizId, setLoggingQuizId] = useState<string | null>(null);
  const [quizScoreInput, setQuizScoreInput] = useState('');
  const [quizSubmitting, setQuizSubmitting] = useState(false);
  const [loggedQuizMap, setLoggedQuizMap] = useState<Record<string, { score: number; total: number }>>({});
  const [notifPrefs, setNotifPrefs] = useState({
    sessionReminders: true,
    homeworkAlerts: true,
    batchAnnouncements: true,
  });
  const [customNotifState, setCustomNotifState] = useState<Record<string, boolean>>({});
  const [dynamicPromoCard, setDynamicPromoCard] = useState<{
    enabled: boolean;
    badge: string;
    description: string;
    ctaLabel: string;
    ctaUrl?: string;
  } | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [deferredInstallPrompt, setDeferredInstallPrompt] =
    useState<SidebarBeforeInstallPromptEvent | null>(null);
  const [pwaMode, setPwaMode] = useState<'native' | 'ios' | 'generic' | null>(null);
  const [pwaInstalling, setPwaInstalling] = useState(false);
  const [showInstallTip, setShowInstallTip] = useState(false);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchBoxRef = useRef<HTMLDivElement>(null);

  // Hydrate persisted desktop sidebar collapse state
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const saved = window.localStorage.getItem(SIDEBAR_COLLAPSE_KEY);
      if (saved === '1' || saved === 'true') {
        setSidebarCollapsed(true);
      }
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const toggleSidebarCollapsed = useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_COLLAPSE_KEY, next ? '1' : '0');
      } catch {
        // Ignore storage access errors
      }
      return next;
    });
  }, []);

  // Track installability for the compact sidebar install card (zero duplicate floating prompts)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const isCapacitorNative =
      (window as Window & { Capacitor?: { isNativePlatform?: () => boolean } })
        .Capacitor?.isNativePlatform?.() === true;
    const nav = window.navigator as Navigator & { standalone?: boolean };
    const isStandalone =
      nav.standalone === true ||
      (typeof window.matchMedia === 'function' &&
        window.matchMedia('(display-mode: standalone)').matches);
    let dismissed = false;
    try {
      dismissed = window.localStorage.getItem(PWA_DISMISS_KEY) === '1';
    } catch {
      dismissed = false;
    }

    if (isCapacitorNative || isStandalone || dismissed) {
      setPwaMode(null);
      return;
    }

    const ua = window.navigator.userAgent || '';
    const isIosDevice =
      /iPad|iPhone|iPod/i.test(ua) ||
      (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1);
    const isIosSafari =
      isIosDevice && /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua);

    setPwaMode(isIosSafari ? 'ios' : 'generic');

    const handleBeforeInstall = (event: Event) => {
      event.preventDefault();
      setDeferredInstallPrompt(event as SidebarBeforeInstallPromptEvent);
      setPwaMode('native');
    };

    const handleAppInstalled = () => {
      setDeferredInstallPrompt(null);
      setPwaMode(null);
      setShowInstallTip(false);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const handleSidebarInstallClick = useCallback(async () => {
    if (pwaMode === 'native' && deferredInstallPrompt) {
      if (pwaInstalling) return;
      setPwaInstalling(true);
      try {
        await deferredInstallPrompt.prompt();
        const { outcome } = await deferredInstallPrompt.userChoice;
        if (outcome === 'accepted') {
          setDeferredInstallPrompt(null);
          setPwaMode(null);
          setShowInstallTip(false);
        }
      } catch {
        // Ignore user cancellation
      } finally {
        setPwaInstalling(false);
      }
      return;
    }
    setShowInstallTip((prev) => !prev);
  }, [pwaMode, deferredInstallPrompt, pwaInstalling]);

  const handleSidebarInstallDismiss = useCallback(() => {
    try {
      window.localStorage.setItem(PWA_DISMISS_KEY, '1');
    } catch {
      // Ignore storage errors
    }
    setDeferredInstallPrompt(null);
    setPwaMode(null);
    setShowInstallTip(false);
  }, []);

  const handleThemeSwitch = (
    nextTheme: 'light' | 'dark',
    e?: React.MouseEvent<HTMLButtonElement>
  ) => {
    if (nextTheme === theme) return;
    animateThemeChange(nextTheme, setTheme, e?.currentTarget ?? null);
  };

  // Sync dark mode class on <html>
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', theme === 'dark');
    }
  }, [theme]);

  // Accurate wall-clock active time tracker for signed-in students
  // - Tracks real elapsed active seconds (never loses time on tab switch, XP claim, or page exit)
  // - Flushes every 15s of active time and immediately on visibilitychange / pagehide (keepalive)
  // - Pauses when idle (>3 min without interaction) unless a game iframe is actively open
  const trackerUserId = currentUser?.role === 'student' ? currentUser.id : '';
  const trackerEmail = currentUser?.role === 'student' ? currentUser.email : '';
  const trackerCode = currentUser?.role === 'student' ? currentUser.studentCode || '' : '';
  const trackerName = currentUser?.role === 'student' ? currentUser.name : '';

  useEffect(() => {
    if (!trackerUserId && !trackerEmail) return;

    const ACTIVE_LEARNING_IDLE_TIMEOUT_MS = 10 * 60 * 1000; // 10 minutes on passive/iframe study tabs
    const DEFAULT_IDLE_TIMEOUT_MS = 3 * 60 * 1000; // 3 minutes elsewhere
    const FLUSH_THRESHOLD_SEC = 15;
    const UNSENT_KEY = `sys_unsent_study_seconds_${trackerUserId || trackerEmail}`;

    let lastTickMs = Date.now();
    let lastInteractionMs = Date.now();
    let accumulatedSec = 0;
    let flushing = false;
    let lastPointerMoveAt = 0;

    try {
      const savedUnsent = Number(window.localStorage.getItem(UNSENT_KEY) || '0');
      if (Number.isFinite(savedUnsent) && savedUnsent > 0) {
        accumulatedSec = Math.min(3600, savedUnsent);
      }
    } catch {
      // ignore storage errors
    }

    const persistUnsent = (val: number) => {
      try {
        if (val >= 1) {
          window.localStorage.setItem(UNSENT_KEY, String(Math.min(3600, Math.round(val))));
        } else {
          window.localStorage.removeItem(UNSENT_KEY);
        }
        window.dispatchEvent(
          new CustomEvent('fuzion-unsent-seconds', { detail: Math.max(0, Math.round(val)) })
        );
      } catch {
        // ignore storage errors
      }
    };

    const markActive = () => {
      lastInteractionMs = Date.now();
    };

    const onPointerMove = () => {
      const now = Date.now();
      if (now - lastPointerMoveAt > 2000) {
        lastPointerMoveAt = now;
        lastInteractionMs = now;
      }
    };

    const tick = () => {
      const now = Date.now();
      const rawGapSec = Math.max(0, (now - lastTickMs) / 1000);
      lastTickMs = now;

      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
        return;
      }

      const state = useAppStore.getState();
      const isPlayingGame = Boolean(state.activePlayingGame);
      const isIframeFocused =
        typeof document !== 'undefined' && document.activeElement?.tagName === 'IFRAME';
      const activeTabNow = state.activeTab;
      const isActiveLearningTab =
        activeTabNow === 'recorded-classes' ||
        activeTabNow === 'speaking' ||
        activeTabNow === 'materials' ||
        activeTabNow === 'online-classes' ||
        activeTabNow === 'games';
      const idleLimitMs = isActiveLearningTab
        ? ACTIVE_LEARNING_IDLE_TIMEOUT_MS
        : DEFAULT_IDLE_TIMEOUT_MS;
      const isIdle = !isPlayingGame && !isIframeFocused && now - lastInteractionMs > idleLimitMs;
      if (isIdle) return;

      // Cap single tick jump to 30s so mobile/battery-saver throttling does not discard real study time
      accumulatedSec += Math.min(rawGapSec, 30);
      persistUnsent(accumulatedSec);
    };

    const flush = (useKeepalive = false) => {
      tick();
      const delta = Math.round(accumulatedSec);
      if (delta < 1) return;
      if (flushing && !useKeepalive) return;

      // Clamp to server max per request (120s) and keep any remainder
      const sendDelta = Math.min(120, delta);
      const remainingBeforeSend = Math.max(0, accumulatedSec - sendDelta);
      const payloadObj = {
        type: 'heartbeat',
        deltaSeconds: sendDelta,
        studentId: trackerUserId,
        studentCode: trackerCode || undefined,
        studentEmail: trackerEmail,
        studentName: trackerName,
      };
      const payloadStr = JSON.stringify(payloadObj);

      if (useKeepalive && typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
        const sent = navigator.sendBeacon(
          '/api/student-activity',
          new Blob([payloadStr], { type: 'application/json' })
        );
        if (sent) {
          accumulatedSec = remainingBeforeSend;
          persistUnsent(accumulatedSec);
          return;
        }
        // Beacon rejected — keep seconds locally so next load/flush sends them
        persistUnsent(accumulatedSec);
        return;
      }

      accumulatedSec = remainingBeforeSend;
      persistUnsent(accumulatedSec);
      flushing = true;

      fetch('/api/student-activity', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        keepalive: useKeepalive,
        body: payloadStr,
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data?.activity && typeof window !== 'undefined') {
            try {
              window.sessionStorage.setItem(
                'fuzion_latest_student_activity',
                JSON.stringify({
                  userKey: trackerCode || trackerEmail || trackerUserId,
                  activity: data.activity,
                  profile: data.profile || null,
                })
              );
            } catch {
              // ignore storage errors
            }
            window.dispatchEvent(
              new CustomEvent('fuzion-activity-updated', {
                detail: { activity: data.activity, profile: data.profile || null },
              })
            );
          } else if (!data) {
            accumulatedSec += sendDelta;
            persistUnsent(accumulatedSec);
          }
        })
        .catch(() => {
          // Restore unsent seconds on network failure so real study time is never lost
          accumulatedSec += sendDelta;
          persistUnsent(accumulatedSec);
        })
        .finally(() => {
          flushing = false;
        });
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flush(true);
      } else {
        lastTickMs = Date.now();
        lastInteractionMs = Date.now();
      }
    };

    const onPageHide = () => {
      flush(true);
    };

    const tickInterval = window.setInterval(() => {
      tick();
      if (accumulatedSec >= FLUSH_THRESHOLD_SEC) {
        flush(false);
      }
    }, 1000);

    // Immediately flush any unsent seconds carried over from previous tab/session
    if (accumulatedSec >= 1) {
      flush(false);
    }

    window.addEventListener('pointerdown', markActive, { passive: true });
    window.addEventListener('keydown', markActive, { passive: true });
    window.addEventListener('scroll', markActive, { passive: true });
    window.addEventListener('touchstart', markActive, { passive: true });
    window.addEventListener('mousemove', onPointerMove, { passive: true });
    window.addEventListener('focus', markActive);
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', onPageHide);

    return () => {
      window.clearInterval(tickInterval);
      window.removeEventListener('pointerdown', markActive);
      window.removeEventListener('keydown', markActive);
      window.removeEventListener('scroll', markActive);
      window.removeEventListener('touchstart', markActive);
      window.removeEventListener('mousemove', onPointerMove);
      window.removeEventListener('focus', markActive);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', onPageHide);
      flush(true);
    };
  }, [trackerUserId, trackerEmail, trackerCode, trackerName]);

  const handleLogQuizScore = async (quiz: any) => {
    if (!currentUser) return;
    const total = Math.max(1, Number(quiz.questions) || 15);
    const parsedScore = Math.max(0, Math.min(total, Number(quizScoreInput)));
    if (quizScoreInput === '' || Number.isNaN(parsedScore)) return;

    setQuizSubmitting(true);
    try {
      const res = await fetch('/api/student-activity', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          type: 'quiz_completed',
          studentId: currentUser.id,
          studentCode: currentUser.studentCode,
          studentEmail: currentUser.email,
          studentName: currentUser.name,
          quizId: quiz.id || quiz.title,
          quizTitle: quiz.title,
          score: parsedScore,
          total,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.activity) {
        setLoggedQuizMap((prev) => ({ ...prev, [quiz.id]: { score: parsedScore, total } }));
        setLoggingQuizId(null);
        setQuizScoreInput('');
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('fuzion-activity-updated', { detail: data.activity }));
        }
      }
    } catch {
      // ignore transient errors
    } finally {
      setQuizSubmitting(false);
    }
  };

  const applyCustomBrandHex = useCallback((hex: string) => {
    if (typeof document === 'undefined' || !CUSTOM_HEX_RE.test(hex)) return;
    const root = document.documentElement;
    root.style.setProperty('--accent', hex);
    root.style.setProperty('--fernly-accent', hex);
    root.style.setProperty('--fernly-accent-hover', hex);
    root.style.setProperty('--fernly-accent-text', hex);
    root.style.setProperty('--fernly-accent-soft', `color-mix(in srgb, ${hex} 14%, transparent)`);
    root.style.setProperty('--fernly-accent-border', `color-mix(in srgb, ${hex} 34%, transparent)`);
  }, []);

  const clearCustomBrandHex = useCallback(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    root.style.removeProperty('--accent');
    root.style.removeProperty('--fernly-accent');
    root.style.removeProperty('--fernly-accent-hover');
    root.style.removeProperty('--fernly-accent-text');
    root.style.removeProperty('--fernly-accent-soft');
    root.style.removeProperty('--fernly-accent-border');
  }, []);

  // Hydrate accent & notification preferences on mount (respect saved user choice across all centers)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const isDefaultOrOverride = brandOverride || (brand.isDefault && brand.slug === 'fuzion-academy');
    const accentKey = brandOverride
      ? 'fuzion_accent'
      : `fuzion_accent:${brand.slug || 'default'}`;
    const hexKey = brandOverride
      ? 'sys_custom_accent_hex'
      : `sys_custom_accent_hex:${brand.slug || 'default'}`;

    const savedAccent = (window.localStorage.getItem(accentKey) ||
      (brandOverride ? window.localStorage.getItem('fuzion_accent') : null)) as AccentId | null;
    const savedHex = window.localStorage.getItem(hexKey);

    if (savedHex && CUSTOM_HEX_RE.test(savedHex)) {
      setCustomHex(savedHex);
      setCustomHexActive(true);
      applyCustomBrandHex(savedHex);
    } else if (savedAccent && VALID_ACCENT_IDS.includes(savedAccent)) {
      setCustomHexActive(false);
      clearCustomBrandHex();
      setAccent(savedAccent);
      document.documentElement.setAttribute('data-accent', savedAccent);
    } else if (isDefaultOrOverride) {
      const fallbackAccent: AccentId = brandOverride ? 'indigo' : 'forest';
      setAccent(fallbackAccent);
      document.documentElement.setAttribute('data-accent', fallbackAccent);
    } else if (brand.slug) {
      const tenantAccent: AccentId = VALID_ACCENT_IDS.includes(brand.accentColor as AccentId)
        ? (brand.accentColor as AccentId)
        : 'forest';
      setAccent(tenantAccent);
      document.documentElement.setAttribute('data-accent', tenantAccent);
    }

    try {
      const tenantPrefsKey = `fuzion_notification_prefs:${brand.slug || 'default'}`;
      const savedPrefs =
        window.localStorage.getItem(tenantPrefsKey) ||
        window.localStorage.getItem('fuzion_notification_prefs');
      if (savedPrefs) {
        const parsed = JSON.parse(savedPrefs);
        setNotifPrefs({
          sessionReminders:
            typeof parsed.sessionReminders === 'boolean' ? parsed.sessionReminders : true,
          homeworkAlerts:
            typeof parsed.homeworkAlerts === 'boolean' ? parsed.homeworkAlerts : true,
          batchAnnouncements:
            typeof parsed.batchAnnouncements === 'boolean' ? parsed.batchAnnouncements : true,
        });
      }
    } catch {
      // Ignore malformed localStorage
    }
  }, [applyCustomBrandHex, clearCustomBrandHex, brand.isDefault, brand.slug, brand.accentColor, brandOverride]);

  // Hydrate DB-persisted notification preferences for logged-in users
  useEffect(() => {
    if (typeof window === 'undefined' || customNotificationPrefs || !currentUser) return;
    let active = true;
    const tenantPrefsKey = `fuzion_notification_prefs:${brand.slug || 'default'}`;

    fetch('/api/notifications/preferences', {
      cache: 'no-store',
      credentials: 'include',
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data?.preferences) return;
        const nextPrefs = {
          sessionReminders:
            typeof data.preferences.sessionReminders === 'boolean'
              ? data.preferences.sessionReminders
              : true,
          homeworkAlerts:
            typeof data.preferences.homeworkAlerts === 'boolean'
              ? data.preferences.homeworkAlerts
              : true,
          batchAnnouncements:
            typeof data.preferences.batchAnnouncements === 'boolean'
              ? data.preferences.batchAnnouncements
              : true,
        };
        setNotifPrefs(nextPrefs);
        try {
          window.localStorage.setItem(tenantPrefsKey, JSON.stringify(nextPrefs));
          window.localStorage.setItem('fuzion_notification_prefs', JSON.stringify(nextPrefs));
        } catch {
          // Ignore storage quota errors
        }
        window.dispatchEvent(
          new CustomEvent('sys-student-notif-prefs-updated', { detail: nextPrefs })
        );
      })
      .catch(() => {
        // Keep localStorage fallback
      });

    return () => {
      active = false;
    };
  }, [currentUser, customNotificationPrefs, brand.slug]);

  // Hydrate custom notification toggles when provided (Admin / Teacher / Parent / Super Admin)
  useEffect(() => {
    if (typeof window === 'undefined' || !customNotificationPrefs || !notificationStorageKey) return;
    const defaults: Record<string, boolean> = {};
    for (const item of customNotificationPrefs) {
      defaults[item.key] = item.defaultEnabled !== false;
    }
    let localMerged = { ...defaults };
    try {
      const raw = window.localStorage.getItem(notificationStorageKey);
      if (raw) {
        localMerged = { ...defaults, ...JSON.parse(raw) };
      }
    } catch {
      // Ignore malformed localStorage
    }
    setCustomNotifState(localMerged);

    if (!currentUser) return;
    let active = true;
    fetch('/api/notifications/preferences', {
      cache: 'no-store',
      credentials: 'include',
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data?.rolePrefs || typeof data.rolePrefs !== 'object') return;
        const filtered: Record<string, boolean> = {};
        for (const item of customNotificationPrefs) {
          if (typeof data.rolePrefs[item.key] === 'boolean') {
            filtered[item.key] = data.rolePrefs[item.key];
          }
        }
        if (Object.keys(filtered).length === 0) return;
        const nextMerged = { ...defaults, ...filtered };
        setCustomNotifState(nextMerged);
        try {
          window.localStorage.setItem(notificationStorageKey, JSON.stringify(nextMerged));
          if (notificationUpdateEvent) {
            window.dispatchEvent(new CustomEvent(notificationUpdateEvent, { detail: nextMerged }));
          }
        } catch {
          // ignore storage errors
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [customNotificationPrefs, notificationStorageKey, notificationUpdateEvent, currentUser]);

  // Fetch dynamic academy promo card when no explicit promoCard prop is passed
  useEffect(() => {
    if (typeof window === 'undefined' || promoCard) {
      setDynamicPromoCard(null);
      return;
    }
    if (!brand.slug) return;
    let active = true;
    const loadPromo = () => {
      fetch(`/api/admin/promo-card?academy=${encodeURIComponent(brand.slug)}&t=${Date.now()}`, {
        cache: 'no-store',
        credentials: 'include',
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!active) return;
          const card = data?.promoCard;
          if (card && card.enabled && card.badge && card.ctaLabel) {
            setDynamicPromoCard({
              enabled: true,
              badge: String(card.badge),
              description: String(card.description || ''),
              ctaLabel: String(card.ctaLabel),
              ctaUrl: typeof card.ctaUrl === 'string' ? card.ctaUrl : '',
            });
          } else {
            setDynamicPromoCard(null);
          }
        })
        .catch(() => {});
    };
    loadPromo();
    const handleUpdated = () => loadPromo();
    window.addEventListener('sys-promo-card-updated', handleUpdated);
    return () => {
      active = false;
      window.removeEventListener('sys-promo-card-updated', handleUpdated);
    };
  }, [promoCard, brand.slug]);

  // Keyboard shortcut: Cmd+F / Ctrl+F focuses top search bar
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'Escape') {
        setSearchFocused(false);
        searchInputRef.current?.blur();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Close search dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    window.dispatchEvent(new CustomEvent('fuzion-mobile-drawer', { detail: { open: mobileMoreOpen } }));
    return () => {
      window.dispatchEvent(new CustomEvent('fuzion-mobile-drawer', { detail: { open: false } }));
    };
  }, [mobileMoreOpen]);

  const accentStorageKey = brandOverride
    ? 'fuzion_accent'
    : `fuzion_accent:${brand.slug || 'default'}`;
  const customHexStorageKey = brandOverride
    ? 'sys_custom_accent_hex'
    : `sys_custom_accent_hex:${brand.slug || 'default'}`;

  const handleSelectAccent = (nextAccent: AccentId) => {
    setAccent(nextAccent);
    setCustomHexActive(false);
    clearCustomBrandHex();
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-accent', nextAccent);
    }
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(accentStorageKey, nextAccent);
      window.localStorage.removeItem(customHexStorageKey);
    }
  };

  const handleApplyCustomHex = (rawHex?: string) => {
    const candidate = (rawHex ?? customHex).trim();
    if (!CUSTOM_HEX_RE.test(candidate)) return;
    const upper = candidate.toUpperCase();
    setCustomHex(upper);
    setCustomHexActive(true);
    applyCustomBrandHex(upper);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(customHexStorageKey, upper);
    }
  };

  const handleResetCustomHex = () => {
    setCustomHexActive(false);
    clearCustomBrandHex();
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(customHexStorageKey);
    }
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-accent', accent);
    }
  };

  const handleToggleCustomNotifPref = (key: string) => {
    setCustomNotifState((prev) => {
      const updated = { ...prev, [key]: !(prev[key] !== false) };
      if (typeof window !== 'undefined' && notificationStorageKey) {
        try {
          window.localStorage.setItem(notificationStorageKey, JSON.stringify(updated));
        } catch {
          // ignore storage errors
        }
        if (notificationUpdateEvent) {
          window.dispatchEvent(new CustomEvent(notificationUpdateEvent, { detail: updated }));
        }
      }
      if (currentUser) {
        fetch('/api/notifications/preferences', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ rolePrefs: updated }),
        }).catch(() => {});
      }
      return updated;
    });
  };

  const handleToggleNotifPref = (key: keyof typeof notifPrefs) => {
    const updated = { ...notifPrefs, [key]: !notifPrefs[key] };
    setNotifPrefs(updated);

    if (typeof window !== 'undefined') {
      const tenantPrefsKey = `fuzion_notification_prefs:${brand.slug || 'default'}`;
      try {
        window.localStorage.setItem(tenantPrefsKey, JSON.stringify(updated));
        window.localStorage.setItem('fuzion_notification_prefs', JSON.stringify(updated));
      } catch {
        // Ignore storage errors
      }
      window.dispatchEvent(
        new CustomEvent('sys-student-notif-prefs-updated', { detail: updated })
      );
    }

    if (currentUser) {
      fetch('/api/notifications/preferences', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(updated),
      }).catch(() => {
        // Keep optimistic state + localStorage fallback on transient network error
      });
    }
  };

  const navigateToTab = useCallback(
    (tab: 'dashboard' | 'games' | 'speaking' | 'materials' | 'leaderboard' | 'profile' | 'faculty' | 'online-classes' | 'recorded-classes' | 'activities') => {
      setShellView('tab');
      setActiveTab(tab);
      setMobileMoreOpen(false);
      setSearchFocused(false);
    },
    [setActiveTab]
  );

  const openShellView = useCallback((view: 'quizzes' | 'settings' | 'help', subTab?: SettingsSubTab) => {
    if (subTab) setSettingsSubTab(subTab);
    setShellView(view);
    setMobileMoreOpen(false);
    setSearchFocused(false);
  }, []);

  useEffect(() => {
    if (!currentUser) {
      setLiveQuizzes([]);
      setQuizzesLoading(false);
      return;
    }
    let active = true;
    setQuizzesLoading(true);
    fetch('/api/quizzes', { cache: 'no-store', credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data || !Array.isArray(data.quizzes)) return;
        const activeBatch = currentUser?.batch || studentBatch;
        const relevant = data.quizzes.filter(
          (q: any) => !q.batch || q.batch === 'All Batches' || q.batch === activeBatch
        );
        setLiveQuizzes(relevant);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setQuizzesLoading(false);
      });
    return () => {
      active = false;
    };
  }, [currentUser, studentBatch]);

  const showFacultyPortal =
    currentUser?.role === 'teacher' || currentUser?.role === 'admin';
  const canViewSharedEnglishPdfs =
    brand.academyCategory !== 'general' && brand.features.sharedPdfLibrary;
  const canUploadPdfs = brand.features.pdfUploader;
  const hasStudyLibrary = canViewSharedEnglishPdfs || canUploadPdfs;
  const canViewSharedEslGames =
    brand.academyCategory !== 'general' && brand.features.gamesLibrary;
  const canUploadHtmlGames = brand.features.htmlGameUploader;
  const hasGamesArcade = canViewSharedEslGames || canUploadHtmlGames;

  const menuItems = useMemo(
    () => [
      { id: 'dashboard' as const, label: 'Dashboard', icon: LayoutDashboard },
      ...(hasGamesArcade
        ? [
            {
              id: 'games' as const,
              label: canViewSharedEslGames ? '200+ Games' : 'Games Arcade',
              icon: Gamepad2,
              ...(canViewSharedEslGames ? { pill: '200+' } : {}),
            },
          ]
        : []),
      ...(FEATURE_FLAGS.ONLINE_CLASSES_ENABLED && brand.features.onlineClasses
        ? [{ id: 'online-classes' as const, label: 'Online Classes', icon: Video, pill: 'Live' }]
        : []),
      ...(brand.features.recordedLectures
        ? [{ id: 'recorded-classes' as const, label: 'Recorded Classes', icon: PlayCircle }]
        : []),
      ...(brand.features.activityPlanner
        ? [{ id: 'activities' as const, label: 'Activities & Gallery', icon: Calendar }]
        : []),
      ...(FEATURE_FLAGS.SPEAKING_LAB_ENABLED && brand.features.aiSpeakingCoach
        ? [{ id: 'speaking' as const, label: 'Speaking Lab', icon: Mic }]
        : []),
      ...(hasStudyLibrary
        ? [{ id: 'materials' as const, label: 'Study Library', icon: BookOpen }]
        : []),
      { id: 'leaderboard' as const, label: 'Leaderboard', icon: Trophy },
      ...(showFacultyPortal
        ? [{ id: 'faculty' as const, label: 'Faculty Portal', icon: ShieldCheck }]
        : []),
    ],
    [
      showFacultyPortal,
      hasStudyLibrary,
      hasGamesArcade,
      canViewSharedEslGames,
      brand.features.onlineClasses,
      brand.features.recordedLectures,
      brand.features.activityPlanner,
      brand.features.aiSpeakingCoach,
    ]
  );

  const quickJumpItems: QuickJumpItem[] = useMemo(
    () => [
      { id: 'dashboard', label: 'Dashboard Overview', category: 'Menu', action: () => navigateToTab('dashboard') },
      ...(hasGamesArcade
        ? [
            {
              id: 'games',
              label: canViewSharedEslGames
                ? '200+ Interactive English Games'
                : 'Games Arcade (Center Games)',
              category: 'Games',
              action: () => navigateToTab('games'),
            },
          ]
        : []),
      ...(FEATURE_FLAGS.ONLINE_CLASSES_ENABLED && brand.features.onlineClasses
        ? [{ id: 'online-classes', label: 'Online Classes (Google Meet & Zoom)', category: 'Live', action: () => navigateToTab('online-classes') }]
        : []),
      ...(brand.features.recordedLectures
        ? [{ id: 'recorded-classes', label: 'Recorded Classes & Catch-Up', category: 'Videos', action: () => navigateToTab('recorded-classes') }]
        : []),
      ...(brand.features.activityPlanner
        ? [{ id: 'activities', label: 'Activities & Center Gallery', category: 'Events', action: () => navigateToTab('activities') }]
        : []),
      { id: 'quizzes', label: 'Batch Quizzes & Mastery Tests', category: 'Quizzes', action: () => openShellView('quizzes') },
      ...(FEATURE_FLAGS.SPEAKING_LAB_ENABLED && brand.features.aiSpeakingCoach
        ? [{ id: 'speaking', label: 'AI Speaking Lab & Pronunciation', category: 'Practice', action: () => navigateToTab('speaking') }]
        : []),
      ...(hasStudyLibrary
        ? [{
            id: 'materials',
            label: canViewSharedEnglishPdfs ? 'Study Library (120+ PDFs & Lessons)' : 'Study Library (Center PDFs)',
            category: 'PDFs',
            action: () => navigateToTab('materials'),
          }]
        : []),
      { id: 'leaderboard', label: 'Batch & Academy Leaderboard', category: 'Rankings', action: () => navigateToTab('leaderboard') },
      { id: 'profile', label: 'Profile & Certificates', category: 'Account', action: () => navigateToTab('profile') },
      ...(showFacultyPortal
        ? [{ id: 'faculty', label: 'Faculty Portal', category: 'Staff', action: () => navigateToTab('faculty') }]
        : []),
      { id: 'settings', label: 'Settings & Theme Appearance', category: 'General', action: () => openShellView('settings', 'appearance') },
      { id: 'help', label: 'Help & Academy Helpline', category: 'General', action: () => openShellView('help') },
    ],
    [
      showFacultyPortal,
      hasStudyLibrary,
      canViewSharedEnglishPdfs,
      hasGamesArcade,
      canViewSharedEslGames,
      brand.features.onlineClasses,
      brand.features.recordedLectures,
      brand.features.activityPlanner,
      brand.features.aiSpeakingCoach,
      navigateToTab,
      openShellView,
    ]
  );

  const filteredQuickJumps = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return quickJumpItems.slice(0, 5);
    return quickJumpItems.filter(
      (item) => item.label.toLowerCase().includes(q) || item.category.toLowerCase().includes(q)
    );
  }, [quickJumpItems, searchQuery]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (filteredQuickJumps.length > 0) {
      filteredQuickJumps[0].action();
      setSearchQuery('');
    }
  };

  const portalUrl = currentUser
    ? currentUser.role === 'admin'
      ? '/admin/dashboard'
      : currentUser.role === 'teacher'
      ? '/teacher/dashboard'
      : currentUser.role === 'parent'
      ? '/parent/dashboard'
      : '/student/dashboard'
    : '/auth';

  const displayName = currentUser?.name || studentName;
  const displayBatch = currentUser?.batch || studentBatch;
  const displayCefr = currentUser?.cefrLevel || studentCefr;
  const displayLevel = currentUser?.level ?? studentLevel;
  const displayXp = currentUser?.xp ?? studentXp;
  const displayStreak = currentUser?.streak ?? studentStreak;

  const activePromo = promoCard ?? dynamicPromoCard;
  const hasActivePromo = Boolean(activePromo && activePromo.badge && activePromo.ctaLabel);
  const showSidebarInstallCard = !sidebarCollapsed && !hasActivePromo && Boolean(pwaMode);

  const renderBadge = (pill: string | number, isActive: boolean) => {
    const isCircle = isCompactCountBadge(pill);
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center rounded-full text-[10px] font-bold leading-none tabular-nums ${
          isCircle ? 'h-5 min-w-[20px] px-1' : 'h-5 px-2'
        }`}
        style={
          isActive
            ? {
                backgroundColor: 'var(--fernly-accent)',
                color: 'var(--fernly-accent-contrast)',
              }
            : {
                backgroundColor: 'var(--fernly-surface-muted)',
                color: 'var(--fernly-accent-text)',
              }
        }
      >
        {pill}
      </span>
    );
  };

  return (
    <MotionConfig reducedMotion="user">
    <div
      className="min-h-screen w-full flex flex-col lg:flex-row lg:p-3.5 transition-colors bg-[#EAEAE6] dark:bg-[#060A08]"
      style={{ color: 'var(--fernly-text)' }}
    >
      {/* DESKTOP FIXED CURVED LEFT SIDEBAR (collapsible w-64 <-> w-[76px]) */}
      <motion.aside
        initial={{ opacity: 0, x: -24 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
        className={`liquid-glass-surface hidden lg:flex fixed top-3.5 bottom-3.5 left-3.5 z-30 flex-col justify-between rounded-3xl border py-4 shadow-xs transition-[width,padding,background-color,border-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] no-print ${
          sidebarCollapsed ? 'w-[76px] px-2.5' : 'w-64 px-3.5'
        }`}
        style={{
          backgroundColor: 'var(--fernly-surface)',
          borderColor: 'var(--fernly-border)',
        }}
      >
        <div className="space-y-5 overflow-y-auto overflow-x-hidden pr-0.5">
          {/* Brand Header + Desktop Collapse Toggle */}
          <div
            className={`flex ${
              sidebarCollapsed ? 'flex-col items-center gap-2.5' : 'items-center justify-between gap-2'
            }`}
          >
            <button
              type="button"
              onClick={() => navigateToTab('dashboard')}
              title={sidebarCollapsed ? shellBrandName : undefined}
              className={`flex items-center gap-2.5 py-1 text-left group cursor-pointer ${
                sidebarCollapsed ? 'justify-center px-0' : 'min-w-0 flex-1 px-1.5'
              }`}
            >
              <div
                className="w-9 h-9 rounded-xl border p-1 flex items-center justify-center shrink-0 overflow-hidden shadow-sm group-hover:scale-105 transition-transform font-extrabold text-xs"
                style={{
                  backgroundColor: shellLogoUrl ? 'var(--fernly-surface-muted)' : brand.primaryHex,
                  borderColor: 'var(--fernly-border)',
                  color: shellLogoUrl ? undefined : '#FFFFFF',
                }}
              >
                {shellLogoUrl ? (
                  shellNoLogoFilter ? (
                    <>
                      <img
                        src={shellLogoUrl}
                        alt={shellBrandName}
                        className="w-full h-full object-contain dark:hidden"
                      />
                      <img
                        src={shellDarkLogoUrl}
                        alt={shellBrandName}
                        className="w-full h-full object-contain hidden dark:block"
                      />
                    </>
                  ) : (
                    <img
                      src={shellLogoUrl}
                      alt={shellBrandName}
                      className="w-full h-full object-contain mix-blend-multiply dark:invert dark:mix-blend-screen"
                    />
                  )
                ) : (
                  getAcademyInitials(shellBrandName)
                )}
              </div>
              {!sidebarCollapsed && (
                <div className="min-w-0">
                  <p className="text-[15px] font-semibold tracking-tight truncate">
                    {shellBrandName}
                  </p>
                  <p
                    className="text-[10px] font-semibold truncate"
                    style={{ color: 'var(--fernly-accent-text)' }}
                  >
                    {brandSubtitle}
                  </p>
                </div>
              )}
            </button>

            <button
              type="button"
              onClick={toggleSidebarCollapsed}
              title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-expanded={!sidebarCollapsed}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border transition-colors hover:opacity-85 cursor-pointer"
              style={{
                backgroundColor: 'var(--fernly-canvas)',
                borderColor: 'var(--fernly-border)',
                color: 'var(--fernly-text-muted)',
              }}
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="w-4 h-4" />
              ) : (
                <PanelLeftClose className="w-4 h-4" />
              )}
            </button>
          </div>

          {/* MENU */}
          <div className="space-y-1.5">
            {!sidebarCollapsed ? (
              <p
                className="px-2.5 text-[11px] font-semibold uppercase tracking-wider"
                style={{ color: 'var(--fernly-text-muted)' }}
              >
                {menuLabel}
              </p>
            ) : (
              <div
                className="mx-2 border-t"
                style={{ borderColor: 'var(--fernly-border)' }}
              />
            )}
            <nav className="space-y-1" aria-label="Main Menu">
              {(customNavItems || menuItems).map((item) => {
                const Icon = item.icon;
                const isActive = customNavItems
                  ? shellView === 'tab' && activeCustomNavId === item.id
                  : shellView === 'tab' && activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    title={sidebarCollapsed ? item.label : undefined}
                    aria-label={item.label}
                    onClick={() => {
                      if (customNavItems && onCustomNavSelect) {
                        setShellView('tab');
                        onCustomNavSelect(item.id);
                        setMobileMoreOpen(false);
                        setSearchFocused(false);
                      } else {
                        navigateToTab(item.id as any);
                      }
                    }}
                    className={`relative w-full flex items-center rounded-xl text-sm font-medium transition-all cursor-pointer ${
                      sidebarCollapsed
                        ? 'justify-center px-0 py-2.5'
                        : 'justify-between gap-2 px-2.5 py-2 text-left'
                    }`}
                    style={
                      isActive
                        ? {
                            backgroundColor: 'var(--fernly-accent-soft)',
                            color: 'var(--fernly-accent-text)',
                            fontWeight: 700,
                          }
                        : {
                            color: 'var(--fernly-text-muted)',
                            fontWeight: 500,
                          }
                    }
                  >
                    {isActive && (
                      <motion.span
                        layoutId="fy-sidebar-rail"
                        className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r-full"
                        style={{ backgroundColor: 'var(--fernly-accent)' }}
                        transition={{ type: 'spring', bounce: 0, duration: 0.45 }}
                      />
                    )}
                    <span className={`flex items-center min-w-0 ${sidebarCollapsed ? 'justify-center' : 'gap-2.5'}`}>
                      <Icon className="w-4 h-4 shrink-0" />
                      {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                    </span>
                    {!sidebarCollapsed && item.pill !== undefined && item.pill !== '' &&
                      renderBadge(item.pill, isActive)}
                  </button>
                );
              })}

              {/* Quizzes */}
              {!hideQuizzesItem && (
                <button
                  type="button"
                  title={sidebarCollapsed ? 'Quizzes' : undefined}
                  aria-label="Quizzes"
                  onClick={() => openShellView('quizzes')}
                  className={`relative w-full flex items-center rounded-xl text-sm font-medium transition-all cursor-pointer ${
                    sidebarCollapsed
                      ? 'justify-center px-0 py-2.5'
                      : 'justify-between gap-2 px-2.5 py-2 text-left'
                  }`}
                  style={
                    shellView === 'quizzes'
                      ? {
                          backgroundColor: 'var(--fernly-accent-soft)',
                          color: 'var(--fernly-accent-text)',
                          fontWeight: 700,
                        }
                      : {
                          color: 'var(--fernly-text-muted)',
                          fontWeight: 500,
                        }
                  }
                >
                  <span className={`flex items-center min-w-0 ${sidebarCollapsed ? 'justify-center' : 'gap-2.5'}`}>
                    <ClipboardCheck className="w-4 h-4 shrink-0" />
                    {!sidebarCollapsed && <span className="truncate">Quizzes</span>}
                  </span>
                  {!sidebarCollapsed && liveQuizzes.length > 0 &&
                    renderBadge(liveQuizzes.length, shellView === 'quizzes')}
                </button>
              )}
            </nav>
          </div>

          {/* GENERAL */}
          <div className="space-y-1.5">
            {!sidebarCollapsed ? (
              <p
                className="px-2.5 text-[11px] font-semibold uppercase tracking-wider"
                style={{ color: 'var(--fernly-text-muted)' }}
              >
                General
              </p>
            ) : (
              <div
                className="mx-2 border-t"
                style={{ borderColor: 'var(--fernly-border)' }}
              />
            )}
            <nav className="space-y-1" aria-label="General">
              <button
                type="button"
                title={sidebarCollapsed ? 'Settings' : undefined}
                aria-label="Settings"
                onClick={() => openShellView('settings')}
                className={`w-full flex items-center rounded-xl text-sm font-medium transition-all cursor-pointer ${
                  sidebarCollapsed
                    ? 'justify-center px-0 py-2.5'
                    : 'gap-2.5 px-2.5 py-2 text-left'
                }`}
                style={
                  shellView === 'settings'
                    ? {
                        backgroundColor: 'var(--fernly-accent-soft)',
                        color: 'var(--fernly-accent-text)',
                        fontWeight: 700,
                      }
                    : {
                        color: 'var(--fernly-text-muted)',
                        fontWeight: 500,
                      }
                }
              >
                <Settings className="w-4 h-4 shrink-0" />
                {!sidebarCollapsed && <span>Settings</span>}
              </button>
              <button
                type="button"
                title={sidebarCollapsed ? 'Help' : undefined}
                aria-label="Help"
                onClick={() => openShellView('help')}
                className={`w-full flex items-center rounded-xl text-sm font-medium transition-all cursor-pointer ${
                  sidebarCollapsed
                    ? 'justify-center px-0 py-2.5'
                    : 'gap-2.5 px-2.5 py-2 text-left'
                }`}
                style={
                  shellView === 'help'
                    ? {
                        backgroundColor: 'var(--fernly-accent-soft)',
                        color: 'var(--fernly-accent-text)',
                        fontWeight: 700,
                      }
                    : {
                        color: 'var(--fernly-text-muted)',
                        fontWeight: 500,
                      }
                }
              >
                <HelpCircle className="w-4 h-4 shrink-0" />
                {!sidebarCollapsed && <span>Help</span>}
              </button>
            </nav>
          </div>
        </div>

        {/* Bottom Card: Promo Card (when active) OR Compact PWA App Install Card */}
        {!sidebarCollapsed && (() => {
          if (hasActivePromo && activePromo) {
            const promoUrl = 'ctaUrl' in activePromo ? activePromo.ctaUrl : undefined;
            const isExternalUrl = Boolean(promoUrl && /^https?:\/\//i.test(promoUrl));
            return (
              <div className="pt-3">
                <div className="relative overflow-hidden rounded-2xl bg-[#111614] text-white p-3.5 border border-white/10 shadow-sm">
                  <div
                    className="absolute inset-0 opacity-30 pointer-events-none"
                    style={{
                      backgroundImage:
                        'repeating-linear-gradient(-45deg, rgba(255,255,255,0.08), rgba(255,255,255,0.08) 6px, transparent 6px, transparent 12px)',
                    }}
                  />
                  <div
                    className="absolute -right-6 -top-6 w-20 h-20 rounded-full opacity-35 blur-xl pointer-events-none"
                    style={{ backgroundColor: 'var(--fernly-accent)' }}
                  />
                  <div className="relative z-10 space-y-2">
                    <div
                      className="inline-flex items-center gap-1.5 text-[11px] font-extrabold"
                      style={{ color: 'var(--fernly-accent-text)' }}
                    >
                      <Sparkles className="w-3.5 h-3.5 shrink-0" />
                      <span className="text-white">{activePromo.badge}</span>
                    </div>
                    {activePromo.description && (
                      <p className="text-[11px] text-zinc-300 leading-snug">
                        {activePromo.description}
                      </p>
                    )}
                    {'onCtaClick' in activePromo && activePromo.onCtaClick ? (
                      <button
                        type="button"
                        onClick={activePromo.onCtaClick}
                        className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-sm font-medium text-white transition-opacity hover:opacity-95 cursor-pointer"
                        style={{ backgroundColor: 'var(--fernly-accent)' }}
                      >
                        <span>{activePromo.ctaLabel}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    ) : promoUrl ? (
                      <a
                        href={promoUrl}
                        target={isExternalUrl ? '_blank' : undefined}
                        rel={isExternalUrl ? 'noopener noreferrer' : undefined}
                        className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-sm font-medium text-white transition-opacity hover:opacity-95 cursor-pointer"
                        style={{ backgroundColor: 'var(--fernly-accent)' }}
                      >
                        <span>{activePromo.ctaLabel}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </a>
                    ) : (
                      <div
                        className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-sm font-medium text-white"
                        style={{ backgroundColor: 'var(--fernly-accent)' }}
                      >
                        <span>{activePromo.ctaLabel}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          }

          if (!pwaMode) return null;

          return (
            <div className="pt-3">
              <div
                className="relative overflow-hidden rounded-2xl border p-3.5 space-y-2.5 transition-colors"
                style={{
                  backgroundColor: 'var(--fernly-canvas)',
                  borderColor: 'var(--fernly-border)',
                  color: 'var(--fernly-text)',
                }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border"
                      style={{
                        backgroundColor: 'var(--fernly-accent-soft)',
                        borderColor: 'var(--fernly-accent-border)',
                        color: 'var(--fernly-accent-text)',
                      }}
                    >
                      <Smartphone className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold truncate">Get the App</p>
                      <p
                        className="text-[10px] leading-snug truncate"
                        style={{ color: 'var(--fernly-text-muted)' }}
                      >
                        One-tap home screen access
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleSidebarInstallDismiss}
                    aria-label="Dismiss install app card"
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg transition-opacity hover:opacity-75 cursor-pointer"
                    style={{ color: 'var(--fernly-text-muted)' }}
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>

                {showInstallTip && pwaMode !== 'native' && (
                  <div
                    className="flex items-start gap-1.5 rounded-xl border px-2.5 py-2 text-[10px] leading-snug"
                    style={{
                      backgroundColor: 'var(--fernly-surface)',
                      borderColor: 'var(--fernly-border)',
                      color: 'var(--fernly-text-muted)',
                    }}
                  >
                    <Share className="h-3 w-3 shrink-0 mt-0.5" style={{ color: 'var(--fernly-accent-text)' }} />
                    <span>
                      {pwaMode === 'ios'
                        ? 'Tap Share in Safari, then choose Add to Home Screen.'
                        : 'Open your browser menu and select Install App or Add to Home Screen.'}
                    </span>
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleSidebarInstallClick}
                  disabled={pwaInstalling}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition-opacity hover:opacity-90 disabled:opacity-60 cursor-pointer"
                  style={{
                    backgroundColor: 'var(--fernly-accent)',
                    color: 'var(--fernly-accent-contrast)',
                  }}
                >
                  <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{pwaInstalling ? 'Installing...' : 'Install App'}</span>
                </button>
              </div>
            </div>
          );
        })()}
      </motion.aside>

      {/* MAIN WORKSPACE COLUMN (matches expanded w-64 or collapsed w-[76px] sidebar + gap) */}
      <div
        className={`flex-1 min-w-0 flex flex-col gap-3.5 sm:gap-4 p-2 sm:p-3 lg:p-0 pb-24 lg:pb-0 transition-[padding] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          sidebarCollapsed ? 'lg:pl-[90px]' : 'lg:pl-[270px]'
        }`}
      >
        {/* FLOATING CURVED TOP UTILITY BAR */}
        <motion.header
          initial={{ opacity: 0, y: -14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1], delay: 0.06 }}
          className="liquid-glass-surface sticky top-2 sm:top-3 lg:top-3.5 z-30 shrink-0 h-14 sm:h-16 rounded-2xl sm:rounded-3xl border px-2 sm:px-6 flex items-center justify-between gap-1.5 sm:gap-3 shadow-2xs transition-colors no-print"
          style={{
            backgroundColor: 'var(--fernly-surface)',
            borderColor: 'var(--fernly-border)',
          }}
        >
          {/* Mobile Brand Mark */}
          <button
            type="button"
            onClick={() => navigateToTab('dashboard')}
            className="flex lg:hidden items-center gap-2 shrink-0"
            aria-label={`${shellBrandName} Home`}
          >
            <div
              className="w-8 h-8 rounded-lg border p-0.5 overflow-hidden flex items-center justify-center font-extrabold text-[10px]"
              style={{
                backgroundColor: shellLogoUrl ? 'var(--fernly-surface-muted)' : brand.primaryHex,
                borderColor: 'var(--fernly-border)',
                color: shellLogoUrl ? undefined : '#FFFFFF',
              }}
            >
              {shellLogoUrl ? (
                shellNoLogoFilter ? (
                  <>
                    <img
                      src={shellLogoUrl}
                      alt={shellBrandName}
                      className="w-full h-full object-contain dark:hidden"
                    />
                    <img
                      src={shellDarkLogoUrl}
                      alt={shellBrandName}
                      className="w-full h-full object-contain hidden dark:block"
                    />
                  </>
                ) : (
                  <img
                    src={shellLogoUrl}
                    alt={shellBrandName}
                    className="w-full h-full object-contain mix-blend-multiply dark:invert dark:mix-blend-screen"
                  />
                )
              ) : (
                getAcademyInitials(shellBrandName)
              )}
            </div>
          </button>

          {/* Search Input with Cmd+F badge */}
          <div ref={searchBoxRef} className="relative flex-1 min-w-[96px] max-w-md">
            <form onSubmit={handleSearchSubmit}>
              <Search
                className="w-3.5 h-3.5 sm:w-4 sm:h-4 absolute left-2.5 sm:left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                style={{ color: 'var(--fernly-text-muted)' }}
              />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchFocused(true);
                  onSearchChange?.(e.target.value);
                }}
                onFocus={() => setSearchFocused(true)}
                placeholder={searchPlaceholder}
                className="w-full pl-7 sm:pl-9 pr-2 sm:pr-14 py-1.5 sm:py-2 rounded-xl border text-xs sm:text-sm font-normal focus:outline-none transition-colors"
                style={{
                  backgroundColor: 'var(--fernly-canvas)',
                  borderColor: 'var(--fernly-border)',
                  color: 'var(--fernly-text)',
                }}
              />
              <kbd
                className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded-md border text-[10px] font-semibold absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                style={{
                  backgroundColor: 'var(--fernly-surface)',
                  borderColor: 'var(--fernly-border)',
                  color: 'var(--fernly-text-muted)',
                }}
              >
                ⌘F
              </kbd>
            </form>

            {searchFocused && filteredQuickJumps.length > 0 && (
              <div
                className="absolute left-0 right-0 mt-1.5 rounded-2xl border shadow-lg p-1.5 z-50"
                style={{
                  backgroundColor: 'var(--fernly-surface)',
                  borderColor: 'var(--fernly-border)',
                }}
              >
                {filteredQuickJumps.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      item.action();
                      setSearchQuery('');
                    }}
                    className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs hover:opacity-90 transition-colors text-left"
                    style={{ color: 'var(--fernly-text)' }}
                  >
                    <span className="font-medium truncate">{item.label}</span>
                    <span
                      className="text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0"
                      style={{
                        backgroundColor: 'var(--fernly-accent-soft)',
                        color: 'var(--fernly-accent-text)',
                      }}
                    >
                      {item.category}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right Controls: Theme Toggle, NotificationBell, User Profile Pill */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <button
              type="button"
              onClick={(e) => handleThemeSwitch(theme === 'dark' ? 'light' : 'dark', e)}
              className="relative w-8 h-8 sm:w-9 sm:h-9 rounded-xl border flex items-center justify-center overflow-hidden transition-transform active:scale-90 cursor-pointer"
              style={{
                backgroundColor: 'var(--fernly-canvas)',
                borderColor: 'var(--fernly-border)',
                color: 'var(--fernly-text)',
              }}
              title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              aria-label={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            >
              <AnimatePresence mode="wait" initial={false}>
                <motion.span
                  key={theme}
                  initial={{ rotate: -90, scale: 0.5, opacity: 0 }}
                  animate={{ rotate: 0, scale: 1, opacity: 1 }}
                  exit={{ rotate: 90, scale: 0.5, opacity: 0 }}
                  transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                  className="flex items-center justify-center"
                >
                  {theme === 'dark' ? (
                    <Sun className="w-4 h-4 text-amber-400" />
                  ) : (
                    <Moon className="w-4 h-4" />
                  )}
                </motion.span>
              </AnimatePresence>
            </button>

            {customNotificationBell ?? <NotificationBell />}

            {customUserBadge ? (
              <div
                className="flex items-center gap-1 sm:gap-1.5 pl-1.5 sm:pl-2 border-l"
                style={{ borderColor: 'var(--fernly-border)' }}
              >
                <div
                  className="flex items-center gap-2 p-1 sm:px-2.5 sm:py-1.5 rounded-full border transition-colors"
                  style={{
                    backgroundColor: 'var(--fernly-canvas)',
                    borderColor: 'var(--fernly-border)',
                  }}
                >
                  <div
                    className="w-7 h-7 rounded-full overflow-hidden flex items-center justify-center font-bold text-[11px] shrink-0"
                    style={{
                      backgroundColor: 'var(--fernly-accent)',
                      color: 'var(--fernly-accent-contrast)',
                    }}
                  >
                    {customUserBadge.name
                      .trim()
                      .split(/\s+/)
                      .filter(Boolean)
                      .slice(0, 2)
                      .map((part) => part[0])
                      .join('')
                      .toUpperCase() || 'FA'}
                  </div>
                  <div className="hidden sm:block text-left leading-tight max-w-[130px]">
                    <p className="text-xs font-bold truncate">{customUserBadge.name}</p>
                    <p
                      className="text-[10px] uppercase font-semibold truncate"
                      style={{ color: 'var(--fernly-accent-text)' }}
                    >
                      {customUserBadge.roleLabel}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={customUserBadge.onLogout}
                  className="p-2 rounded-xl border text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors cursor-pointer"
                  style={{ borderColor: 'var(--fernly-border)' }}
                  title="Sign Out"
                  aria-label="Sign Out"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : currentUser ? (
              <div
                className="flex items-center gap-1 sm:gap-1.5 pl-1.5 sm:pl-2 border-l"
                style={{ borderColor: 'var(--fernly-border)' }}
              >
                <Link
                  href={portalUrl}
                  className="flex items-center gap-2 p-1 sm:px-2.5 sm:py-1.5 rounded-full border transition-colors"
                  style={{
                    backgroundColor: 'var(--fernly-canvas)',
                    borderColor: 'var(--fernly-border)',
                  }}
                >
                  <div
                    className="w-7 h-7 rounded-full overflow-hidden flex items-center justify-center font-bold text-[11px] shrink-0"
                    style={{
                      backgroundColor: 'var(--fernly-accent)',
                      color: 'var(--fernly-accent-contrast)',
                    }}
                  >
                    {currentUser.avatar ? (
                      <img
                        src={currentUser.avatar}
                        alt={currentUser.name || 'User'}
                        className="w-full h-full object-cover"
                      />
                    ) : currentUser.name ? (
                      currentUser.name.slice(0, 2).toUpperCase()
                    ) : (
                      'FA'
                    )}
                  </div>
                  <div className="hidden sm:block text-left leading-tight max-w-[130px]">
                    <p className="text-xs font-bold truncate">{currentUser.name}</p>
                    <p
                      className="text-[10px] uppercase font-semibold truncate"
                      style={{ color: 'var(--fernly-accent-text)' }}
                    >
                      {currentUser.role}
                      {currentUser.studentCode
                        ? ` • ${currentUser.studentCode}`
                        : currentUser.teacherCode
                          ? ` • ${currentUser.teacherCode}`
                          : ''}
                    </p>
                  </div>
                </Link>
                <button
                  type="button"
                  onClick={async () => {
                    await logout();
                  }}
                  className="p-2 rounded-xl border text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
                  style={{ borderColor: 'var(--fernly-border)' }}
                  title="Sign Out"
                  aria-label="Sign Out"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <Link
                href="/auth"
                className="inline-flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-full text-[11px] sm:text-xs font-bold text-white shadow-sm transition-opacity hover:opacity-95 whitespace-nowrap shrink-0"
                style={{ backgroundColor: 'var(--fernly-accent)' }}
              >
                <LogIn className="w-3.5 h-3.5 shrink-0" />
                <span className="sm:hidden">Portals</span>
                <span className="hidden sm:inline">Login / Portals</span>
              </Link>
            )}
          </div>
        </motion.header>

        {/* FLOATING CURVED MAIN CONTENT AREA */}
        <main
          className="relative z-10 flex-1 w-full rounded-2xl sm:rounded-3xl border px-3 sm:px-6 lg:px-7 pt-5 sm:pt-7 pb-6 sm:pb-8 scroll-mt-24 shadow-2xs transition-colors"
          style={{
            backgroundColor: 'var(--fernly-canvas)',
            borderColor: 'var(--fernly-border)',
          }}
        >
          <motion.div
            key={shellView === 'tab' ? activeTab : shellView}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.14, ease: 'easeOut' }}
          >
          {shellView === 'quizzes' ? (
            <section className="max-w-5xl mx-auto space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-2xl font-extrabold tracking-tight">Batch Quizzes &amp; Mastery Tests</h1>
                  <p className="text-xs mt-0.5" style={{ color: 'var(--fernly-text-muted)' }}>
                    Active quizzes for {currentUser?.batch || studentBatch} and All Batches.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigateToTab('dashboard')}
                  className="px-3.5 py-1.5 rounded-xl border text-xs font-semibold transition-colors"
                  style={{
                    backgroundColor: 'var(--fernly-surface)',
                    borderColor: 'var(--fernly-border)',
                  }}
                >
                  &larr; Back to Dashboard
                </button>
              </div>

              {quizzesLoading && liveQuizzes.length === 0 ? (
                <div
                  className="rounded-2xl border p-8 text-center text-xs"
                  style={{
                    backgroundColor: 'var(--fernly-surface)',
                    borderColor: 'var(--fernly-border)',
                    color: 'var(--fernly-text-muted)',
                  }}
                >
                  Loading active quizzes...
                </div>
              ) : liveQuizzes.length === 0 ? (
                <div
                  className="rounded-2xl border p-8 text-center text-xs"
                  style={{
                    backgroundColor: 'var(--fernly-surface)',
                    borderColor: 'var(--fernly-border)',
                    color: 'var(--fernly-text-muted)',
                  }}
                >
                  No quizzes assigned for your batch right now.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {liveQuizzes.map((quiz: any) => (
                    <div
                      key={quiz.id}
                      className="rounded-2xl border p-5 flex flex-col justify-between gap-4"
                      style={{
                        backgroundColor: 'var(--fernly-surface)',
                        borderColor: 'var(--fernly-border)',
                      }}
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className="text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full"
                            style={{
                              backgroundColor: 'var(--fernly-accent-soft)',
                              color: 'var(--fernly-accent-text)',
                            }}
                          >
                            {quiz.batch || 'All Batches'}
                          </span>
                          <span className="text-[11px] font-semibold" style={{ color: 'var(--fernly-text-muted)' }}>
                            {quiz.questions || 15} Questions
                          </span>
                        </div>
                        <h3 className="text-sm font-extrabold leading-snug">{quiz.title}</h3>
                      </div>

                      <div className="space-y-3 pt-2 border-t" style={{ borderColor: 'var(--fernly-border)' }}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <a
                              href={
                                typeof quiz.url === 'string' && quiz.url.startsWith('https://')
                                  ? quiz.url
                                  : '#'
                              }
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold transition-opacity hover:opacity-90"
                              style={{
                                backgroundColor: 'var(--fernly-accent)',
                                color: 'var(--fernly-accent-contrast)',
                              }}
                            >
                              <span>Start Quiz</span>
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>

                            {currentUser?.role === 'student' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setLoggingQuizId(loggingQuizId === quiz.id ? null : quiz.id);
                                  setQuizScoreInput('');
                                }}
                                className="inline-flex items-center gap-1 px-3.5 py-2 rounded-full border text-xs font-semibold hover:opacity-85 transition-opacity cursor-pointer"
                                style={{
                                  backgroundColor: 'var(--fernly-canvas)',
                                  borderColor: 'var(--fernly-border)',
                                }}
                              >
                                <Check className="w-3.5 h-3.5" style={{ color: 'var(--fernly-accent-text)' }} />
                                <span>
                                  {loggedQuizMap[quiz.id]
                                    ? `Saved: ${loggedQuizMap[quiz.id].score}/${loggedQuizMap[quiz.id].total}`
                                    : 'Log Score'}
                                </span>
                              </button>
                            )}
                          </div>

                          {showFacultyPortal && (
                            <button
                              type="button"
                              onClick={() => navigateToTab('faculty')}
                              className="text-[11px] font-semibold hover:underline"
                              style={{ color: 'var(--fernly-accent-text)' }}
                            >
                              Manage in Faculty Portal
                            </button>
                          )}
                        </div>

                        {loggingQuizId === quiz.id && currentUser?.role === 'student' && (
                          <div
                            className="p-3 rounded-xl border flex flex-wrap items-center gap-2 text-xs"
                            style={{
                              backgroundColor: 'var(--fernly-canvas)',
                              borderColor: 'var(--fernly-border)',
                            }}
                          >
                            <label className="font-semibold" style={{ color: 'var(--fernly-text-muted)' }}>
                              Your Score:
                            </label>
                            <input
                              type="number"
                              min={0}
                              max={Number(quiz.questions) || 15}
                              placeholder={`0–${Number(quiz.questions) || 15}`}
                              value={quizScoreInput}
                              onChange={(e) => setQuizScoreInput(e.target.value)}
                              className="w-20 px-2.5 py-1.5 rounded-lg border text-xs font-bold tabular-nums focus:outline-none"
                              style={{
                                backgroundColor: 'var(--fernly-surface)',
                                borderColor: 'var(--fernly-border)',
                              }}
                            />
                            <span className="font-semibold" style={{ color: 'var(--fernly-text-muted)' }}>
                              / {Number(quiz.questions) || 15}
                            </span>
                            <button
                              type="button"
                              disabled={quizSubmitting || quizScoreInput === ''}
                              onClick={() => handleLogQuizScore(quiz)}
                              className="ml-auto px-3.5 py-1.5 rounded-lg text-white font-bold text-xs disabled:opacity-45 cursor-pointer"
                              style={{ backgroundColor: 'var(--fernly-accent)' }}
                            >
                              {quizSubmitting ? 'Saving...' : 'Save Score'}
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          ) : shellView === 'settings' ? (
            <section className="max-w-4xl mx-auto space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-2xl font-extrabold tracking-tight">Settings</h1>
                  <p className="text-xs mt-0.5" style={{ color: 'var(--fernly-text-muted)' }}>
                    Manage your profile, notification preferences, and workspace appearance.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShellView('tab')}
                  className="px-3.5 py-1.5 rounded-xl border text-xs font-semibold transition-colors"
                  style={{
                    backgroundColor: 'var(--fernly-surface)',
                    borderColor: 'var(--fernly-border)',
                  }}
                >
                  Back to Workspace
                </button>
              </div>

              {/* Settings Sub-tabs */}
              <div
                className="inline-flex items-center gap-1 p-1 rounded-2xl border"
                style={{
                  backgroundColor: 'var(--fernly-surface)',
                  borderColor: 'var(--fernly-border)',
                }}
              >
                {(
                  [
                    { id: 'profile', label: 'Profile', icon: User },
                    { id: 'notifications', label: 'Notifications', icon: Bell },
                    { id: 'appearance', label: 'Appearance', icon: Palette },
                  ] as const
                ).map((sub) => {
                  const Icon = sub.icon;
                  const active = settingsSubTab === sub.id;
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => setSettingsSubTab(sub.id)}
                      className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-all"
                      style={
                        active
                          ? {
                              backgroundColor: 'var(--fernly-accent)',
                              color: 'var(--fernly-accent-contrast)',
                            }
                          : { color: 'var(--fernly-text-muted)' }
                      }
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{sub.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Sub-tab 1: Profile */}
              {settingsSubTab === 'profile' &&
                (customProfilePanel ? (
                  customProfilePanel
                ) : currentUser && currentUser.role !== 'student' ? (
                  <div
                    className="rounded-2xl border p-6 space-y-5"
                    style={{
                      backgroundColor: 'var(--fernly-surface)',
                      borderColor: 'var(--fernly-border)',
                    }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div className="flex items-center gap-3.5">
                        <ProfilePhotoPicker name={displayName} size="lg" showButton />
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className="text-base font-extrabold">{displayName}</h2>
                            <span
                              className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider"
                              style={{
                                backgroundColor: 'var(--fernly-accent-soft)',
                                color: 'var(--fernly-accent-text)',
                              }}
                            >
                              {currentUser.role}
                            </span>
                            {(currentUser.role === 'teacher' || currentUser.teacherCode) && (
                              <button
                                type="button"
                                onClick={() => {
                                  if (currentUser.teacherCode) {
                                    navigator.clipboard?.writeText(currentUser.teacherCode).catch(() => {});
                                  }
                                }}
                                title="Copy Teacher ID"
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold font-mono cursor-pointer"
                                style={{
                                  backgroundColor: 'var(--fernly-accent-soft)',
                                  color: 'var(--fernly-accent-text)',
                                }}
                              >
                                <span>{currentUser.teacherCode || 'Assigning Code...'}</span>
                                {currentUser.teacherCode && <Copy className="w-3 h-3" />}
                              </button>
                            )}
                          </div>
                          <p className="text-xs mt-0.5" style={{ color: 'var(--fernly-text-muted)' }}>
                            {currentUser.email}
                          </p>
                        </div>
                      </div>
                      <Link
                        href={portalUrl}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white"
                        style={{ backgroundColor: 'var(--fernly-accent)' }}
                      >
                        <span>Open Portal</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </Link>
                    </div>

                    <div
                      className={`grid grid-cols-1 ${
                        currentUser.role === 'teacher' || currentUser.teacherCode
                          ? 'sm:grid-cols-4'
                          : 'sm:grid-cols-3'
                      } gap-3 pt-1`}
                    >
                      {[
                        ...(currentUser.role === 'teacher' || currentUser.teacherCode
                          ? [
                              {
                                label: 'Teacher ID',
                                value: currentUser.teacherCode || 'Assigning...',
                              },
                            ]
                          : []),
                        { label: 'Academy', value: brand.name },
                        { label: 'Role Access', value: currentUser.role.toUpperCase() },
                        { label: 'Account Status', value: (currentUser.status || 'active').toUpperCase() },
                      ].map((stat) => (
                        <div
                          key={stat.label}
                          className="rounded-xl border p-3.5"
                          style={{
                            backgroundColor: 'var(--fernly-canvas)',
                            borderColor: 'var(--fernly-border)',
                          }}
                        >
                          <p className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
                            {stat.label}
                          </p>
                          <p className="text-sm font-extrabold mt-0.5 truncate">{stat.value}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                <div
                  className="rounded-2xl border p-6 space-y-5"
                  style={{
                    backgroundColor: 'var(--fernly-surface)',
                    borderColor: 'var(--fernly-border)',
                  }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                      <ProfilePhotoPicker name={displayName} size="lg" showButton />
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-base font-extrabold">{displayName}</h2>
                          {(currentUser?.role === 'student' || currentUser?.studentCode) && (
                            <button
                              type="button"
                              onClick={() => {
                                if (currentUser?.studentCode) {
                                  navigator.clipboard?.writeText(currentUser.studentCode).catch(() => {});
                                }
                              }}
                              title="Copy Student Code"
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold cursor-pointer"
                              style={{
                                backgroundColor: 'var(--fernly-accent-soft)',
                                color: 'var(--fernly-accent-text)',
                              }}
                            >
                              <span>{currentUser?.studentCode || 'Assigning Code...'}</span>
                              {currentUser?.studentCode && <Copy className="w-3 h-3" />}
                            </button>
                          )}
                        </div>
                        <p className="text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
                          {currentUser?.email || `${displayBatch} • CEFR ${displayCefr}`}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => navigateToTab('profile')}
                        className="px-3.5 py-2 rounded-xl text-xs font-bold text-white"
                        style={{ backgroundColor: 'var(--fernly-accent)' }}
                      >
                        View Certificates &amp; Stats
                      </button>
                      <Link
                        href={portalUrl}
                        className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl border text-xs font-semibold"
                        style={{ borderColor: 'var(--fernly-border)' }}
                      >
                        <span>{currentUser ? 'Open Portal' : 'Login / Portals'}</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-2">
                    {[
                      ...(currentUser?.role === 'student' || currentUser?.studentCode
                        ? [
                            {
                              label: 'Student Code',
                              value: currentUser?.studentCode || 'Assigning...',
                            },
                          ]
                        : []),
                      { label: 'Level', value: `Lv ${displayLevel}` },
                      { label: 'CEFR Track', value: displayCefr },
                      { label: 'Total XP', value: `${displayXp.toLocaleString()} XP` },
                      { label: 'Streak', value: `${displayStreak} Days` },
                    ].map((stat) => (
                      <div
                        key={stat.label}
                        className="rounded-xl border p-3"
                        style={{
                          backgroundColor: 'var(--fernly-canvas)',
                          borderColor: 'var(--fernly-border)',
                        }}
                      >
                        <p className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
                          {stat.label}
                        </p>
                        <p className="text-sm font-extrabold mt-0.5">{stat.value}</p>
                      </div>
                    ))}
                  </div>
                </div>
                ))}

              {/* Sub-tab 2: Notifications */}
              {settingsSubTab === 'notifications' && (
                <div
                  className="rounded-2xl border p-6 space-y-4"
                  style={{
                    backgroundColor: 'var(--fernly-surface)',
                    borderColor: 'var(--fernly-border)',
                  }}
                >
                  {customNotificationPrefs
                    ? customNotificationPrefs.map((pref) => {
                        const enabled = customNotifState[pref.key] !== false;
                        return (
                          <div
                            key={pref.key}
                            className="flex items-center justify-between gap-4 py-2.5 border-b last:border-b-0"
                            style={{ borderColor: 'var(--fernly-border)' }}
                          >
                            <div>
                              <p className="text-sm font-bold">{pref.title}</p>
                              <p className="text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
                                {pref.desc}
                              </p>
                            </div>
                            <button
                              type="button"
                              role="switch"
                              aria-checked={enabled}
                              onClick={() => handleToggleCustomNotifPref(pref.key)}
                              className="w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 cursor-pointer"
                              style={{
                                backgroundColor: enabled
                                  ? 'var(--fernly-accent)'
                                  : 'var(--fernly-border)',
                              }}
                            >
                              <span
                                className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                                  enabled ? 'translate-x-5' : 'translate-x-0'
                                }`}
                              />
                            </button>
                          </div>
                        );
                      })
                    : (
                    [
                      {
                        key: 'sessionReminders',
                        title: 'Daily Practice Reminders',
                        desc: 'Daily nudge to complete your practice session and maintain your streak.',
                      },
                      {
                        key: 'homeworkAlerts',
                        title: 'Homework & Quiz Alerts',
                        desc: 'Notify when faculty assigns new homework tasks or quizzes.',
                      },
                      {
                        key: 'batchAnnouncements',
                        title: 'Online Meetings & Live Class Reminders',
                        desc: 'Reminders for upcoming online classes, meetings, and batch updates.',
                      },
                    ] as Array<{ key: keyof typeof notifPrefs; title: string; desc: string }>
                  ).map((pref) => {
                    const enabled = notifPrefs[pref.key];
                    return (
                      <div
                        key={pref.key}
                        className="flex items-center justify-between gap-4 py-2.5 border-b last:border-b-0"
                        style={{ borderColor: 'var(--fernly-border)' }}
                      >
                        <div>
                          <p className="text-sm font-bold">{pref.title}</p>
                          <p className="text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
                            {pref.desc}
                          </p>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={enabled}
                          onClick={() => handleToggleNotifPref(pref.key)}
                          className="w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 cursor-pointer"
                          style={{
                            backgroundColor: enabled
                              ? 'var(--fernly-accent)'
                              : 'var(--fernly-border)',
                          }}
                        >
                          <span
                            className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                              enabled ? 'translate-x-5' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Sub-tab 3: Appearance */}
              {settingsSubTab === 'appearance' && (
                <div className="space-y-5">
                  <div
                    className="rounded-2xl border p-6 space-y-4"
                    style={{
                      backgroundColor: 'var(--fernly-surface)',
                      borderColor: 'var(--fernly-border)',
                    }}
                  >
                    <div>
                      <h2 className="text-sm font-extrabold">Theme Mode</h2>
                      <p className="text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
                        Switch between Warm Calm Light (#F7F6F3) and Deep Obsidian Dark (#0B0E0D).
                      </p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={(e) => handleThemeSwitch('light', e)}
                        className="flex items-center justify-between p-4 rounded-2xl border text-left transition-all active:scale-[0.98] cursor-pointer"
                        style={{
                          backgroundColor: '#F7F6F3',
                          color: '#141816',
                          borderColor:
                            theme === 'light' ? 'var(--fernly-accent)' : '#E6E4DD',
                          boxShadow:
                            theme === 'light'
                              ? '0 0 0 2px var(--fernly-accent-soft)'
                              : 'none',
                        }}
                      >
                        <div className="flex items-center gap-3">
                          <Sun className="w-5 h-5 text-amber-600" />
                          <div>
                            <p className="text-xs font-extrabold">Light Mode</p>
                            <p className="text-[11px] text-zinc-600">Warm calm canvas</p>
                          </div>
                        </div>
                        {theme === 'light' && (
                          <Check className="w-4 h-4" style={{ color: 'var(--fernly-accent)' }} />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={(e) => handleThemeSwitch('dark', e)}
                        className="flex items-center justify-between p-4 rounded-2xl border text-left transition-all active:scale-[0.98] cursor-pointer"
                        style={{
                          backgroundColor: '#0B0E0D',
                          color: '#F1F5F3',
                          borderColor:
                            theme === 'dark' ? 'var(--fernly-accent)' : '#242B28',
                          boxShadow:
                            theme === 'dark'
                              ? '0 0 0 2px var(--fernly-accent-soft)'
                              : 'none',
                        }}
                      >
                        <div className="flex items-center gap-3">
                          <Moon className="w-5 h-5 text-amber-300" />
                          <div>
                            <p className="text-xs font-extrabold">Dark Mode</p>
                            <p className="text-[11px] text-zinc-400">Low-glare studio dark</p>
                          </div>
                        </div>
                        {theme === 'dark' && (
                          <Check className="w-4 h-4" style={{ color: 'var(--fernly-accent-text)' }} />
                        )}
                      </button>
                    </div>
                  </div>

                  <div
                    className="rounded-2xl border p-6 space-y-5"
                    style={{
                      backgroundColor: 'var(--fernly-surface)',
                      borderColor: 'var(--fernly-border)',
                    }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="text-sm font-extrabold">Brand Accent Palette</h2>
                        <p className="text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
                          Personalize active pills, progress indicators, and highlights to match your academy brand color.
                        </p>
                      </div>
                      {customHexActive && (
                        <span
                          className="px-2.5 py-1 rounded-full text-[10px] font-bold font-mono border"
                          style={{
                            backgroundColor: 'var(--fernly-accent-soft)',
                            borderColor: 'var(--fernly-accent-border)',
                            color: 'var(--fernly-accent-text)',
                          }}
                        >
                          Custom: {customHex}
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                      {ACCENT_OPTIONS.map((opt) => {
                        const selected = !customHexActive && accent === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => handleSelectAccent(opt.id)}
                            className="p-3.5 rounded-2xl border text-left transition-all space-y-2 cursor-pointer"
                            style={{
                              backgroundColor: 'var(--fernly-canvas)',
                              borderColor: selected ? opt.hex : 'var(--fernly-border)',
                              boxShadow: selected ? `0 0 0 1px ${opt.hex}` : 'none',
                            }}
                          >
                            <div className="flex items-center justify-between">
                              <span
                                className="w-6 h-6 rounded-full inline-block shadow-sm"
                                style={{ backgroundColor: opt.hex }}
                              />
                              {selected ? (
                                <Check className="w-4 h-4" style={{ color: opt.hex }} />
                              ) : (
                                <span
                                  className="text-[10px] font-mono"
                                  style={{ color: 'var(--fernly-text-muted)' }}
                                >
                                  {opt.hex}
                                </span>
                              )}
                            </div>
                            <div>
                              <p className="text-xs font-extrabold">{opt.label}</p>
                              <p
                                className="text-[10px]"
                                style={{ color: 'var(--fernly-text-muted)' }}
                              >
                                {opt.description}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {/* Custom Hex Picker + Live Preview Strip */}
                    <div
                      className="rounded-2xl border p-4 space-y-4"
                      style={{
                        backgroundColor: 'var(--fernly-canvas)',
                        borderColor: 'var(--fernly-border)',
                      }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <p className="text-xs font-extrabold">Custom Brand Hex Color</p>
                          <p className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
                            Enter any academy brand hex code to preview instantly across pills, buttons &amp; bars.
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            aria-label="Pick custom brand color"
                            value={CUSTOM_HEX_RE.test(customHex) ? customHex : '#18224D'}
                            onChange={(e) => handleApplyCustomHex(e.target.value)}
                            className="w-9 h-9 rounded-lg border cursor-pointer bg-transparent p-0.5"
                            style={{ borderColor: 'var(--fernly-border)' }}
                          />
                          <input
                            type="text"
                            value={customHex}
                            onChange={(e) => setCustomHex(e.target.value)}
                            placeholder="#18224D"
                            maxLength={7}
                            className="w-24 px-2.5 py-2 rounded-lg border text-xs font-mono uppercase focus:outline-none"
                            style={{
                              backgroundColor: 'var(--fernly-surface)',
                              borderColor: 'var(--fernly-border)',
                              color: 'var(--fernly-text)',
                            }}
                          />
                          <button
                            type="button"
                            onClick={() => handleApplyCustomHex()}
                            className="px-3 py-2 rounded-lg text-xs font-bold text-white cursor-pointer"
                            style={{ backgroundColor: 'var(--fernly-accent)' }}
                          >
                            Apply
                          </button>
                          {customHexActive && (
                            <button
                              type="button"
                              onClick={handleResetCustomHex}
                              className="px-2.5 py-2 rounded-lg border text-xs font-semibold cursor-pointer"
                              style={{ borderColor: 'var(--fernly-border)' }}
                            >
                              Reset
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Live Preview Bar */}
                      <div
                        className="pt-3 border-t flex flex-wrap items-center gap-4"
                        style={{ borderColor: 'var(--fernly-border)' }}
                      >
                        <span
                          className="px-3 py-1.5 rounded-full text-[11px] font-bold text-white"
                          style={{ backgroundColor: 'var(--fernly-accent)' }}
                        >
                          Active Pill Preview
                        </span>
                        <span
                          className="px-3 py-1.5 rounded-full text-[11px] font-bold border"
                          style={{
                            backgroundColor: 'var(--fernly-accent-soft)',
                            borderColor: 'var(--fernly-accent-border)',
                            color: 'var(--fernly-accent-text)',
                          }}
                        >
                          Highlight Badge
                        </span>
                        <div className="flex-1 min-w-[140px] space-y-1">
                          <div className="flex items-center justify-between text-[10px] font-semibold">
                            <span style={{ color: 'var(--fernly-text-muted)' }}>Progress Indicator</span>
                            <span style={{ color: 'var(--fernly-accent-text)' }}>78%</span>
                          </div>
                          <div
                            className="h-2 rounded-full overflow-hidden"
                            style={{ backgroundColor: 'var(--fernly-border)' }}
                          >
                            <div
                              className="h-full w-[78%] rounded-full transition-all"
                              style={{ backgroundColor: 'var(--fernly-accent)' }}
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                  {customAppearanceExtras}
                </div>
              )}
            </section>
          ) : shellView === 'help' ? (
            <section className="max-w-4xl mx-auto space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-2xl font-extrabold tracking-tight">Help &amp; Support</h1>
                  <p className="text-xs mt-0.5" style={{ color: 'var(--fernly-text-muted)' }}>
                    {brand.name} FAQ and direct academic helpline.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShellView('tab')}
                  className="px-3.5 py-1.5 rounded-xl border text-xs font-semibold transition-colors"
                  style={{
                    backgroundColor: 'var(--fernly-surface)',
                    borderColor: 'var(--fernly-border)',
                  }}
                >
                  Back to Workspace
                </button>
              </div>

              {/* Helpline Banner */}
              <div className="relative overflow-hidden rounded-2xl bg-[#111614] text-white p-6 border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="fernly-stripes absolute inset-0 opacity-30 pointer-events-none" />
                <div className="relative z-10 space-y-1.5">
                  <p className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                    {brand.name} Helpline
                  </p>
                  <h2 className="text-lg font-extrabold">
                    Need batch guidance or demo scheduling?
                  </h2>
                  <p className="text-xs text-zinc-300 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span>
                      {brand.location || brand.name}
                      {brand.founderName ? ` • Directed by ${brand.founderName}` : ''}
                    </span>
                  </p>
                </div>
                {brand.helpline && (
                  <a
                    href={brand.helplineTel}
                    className="relative z-10 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-xs font-extrabold text-white shrink-0 shadow-sm hover:opacity-95"
                    style={{ backgroundColor: 'var(--fernly-accent)' }}
                  >
                    <Phone className="w-4 h-4" />
                    <span>Call {brand.helpline}</span>
                  </a>
                )}
              </div>

              {/* FAQ Accordion */}
              <div
                className="rounded-2xl border divide-y"
                style={{
                  backgroundColor: 'var(--fernly-surface)',
                  borderColor: 'var(--fernly-border)',
                }}
              >
                {ACADEMY_FAQS.map((faq, idx) => {
                  const isOpen = openFaqIndex === idx;
                  return (
                    <div
                      key={faq.q}
                      className="p-4 sm:p-5"
                      style={{ borderColor: 'var(--fernly-border)' }}
                    >
                      <button
                        type="button"
                        onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                        className="w-full flex items-center justify-between gap-3 text-left"
                      >
                        <span className="text-sm font-bold">{faq.q}</span>
                        {isOpen ? (
                          <ChevronUp className="w-4 h-4 shrink-0" />
                        ) : (
                          <ChevronDown className="w-4 h-4 shrink-0" />
                        )}
                      </button>
                      {isOpen && (
                        <p
                          className="text-xs leading-relaxed mt-2.5"
                          style={{ color: 'var(--fernly-text-muted)' }}
                        >
                          {faq.a}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          ) : (
            children
          )}
          </motion.div>
        </main>
      </div>

      {/* MOBILE & TABLET COLLAPSIBLE BOTTOM NAV (<1024px) */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-40 no-print">
        {mobileMoreOpen && (
          <div
            className="liquid-glass-surface mx-3 mb-2 rounded-2xl border p-3 shadow-xl space-y-2"
            style={{
              backgroundColor: 'var(--fernly-surface)',
              borderColor: 'var(--fernly-border)',
            }}
          >
            <div className="flex items-center justify-between px-1 pb-1">
              <span
                className="text-[11px] font-bold uppercase tracking-wider"
                style={{ color: 'var(--fernly-text-muted)' }}
              >
                More Menu
              </span>
              <button
                type="button"
                onClick={() => setMobileMoreOpen(false)}
                className="p-1 rounded-lg"
                aria-label="Close menu"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => navigateToTab('leaderboard')}
                className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold border"
                style={{ borderColor: 'var(--fernly-border)' }}
              >
                <Trophy className="w-4 h-4" />
                <span>Leaderboard</span>
              </button>
              {FEATURE_FLAGS.ONLINE_CLASSES_ENABLED && brand.features.onlineClasses && (
                <button
                  type="button"
                  onClick={() => navigateToTab('online-classes')}
                  className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold border"
                  style={{ borderColor: 'var(--fernly-border)' }}
                >
                  <Video className="w-4 h-4" />
                  <span>Online Classes</span>
                </button>
              )}
              {brand.features.recordedLectures && (
                <button
                  type="button"
                  onClick={() => navigateToTab('recorded-classes')}
                  className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold border"
                  style={{ borderColor: 'var(--fernly-border)' }}
                >
                  <PlayCircle className="w-4 h-4" />
                  <span>Recorded Classes</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => openShellView('quizzes')}
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-semibold border"
                style={{ borderColor: 'var(--fernly-border)' }}
              >
                <span className="flex items-center gap-2">
                  <ClipboardCheck className="w-4 h-4" />
                  <span>Quizzes</span>
                </span>
                {liveQuizzes.length > 0 && (
                  <span
                    className="text-[10px] font-bold px-1.5 py-0.5 rounded-full"
                    style={{
                      backgroundColor: 'var(--fernly-accent-soft)',
                      color: 'var(--fernly-accent-text)',
                    }}
                  >
                    {liveQuizzes.length}
                  </span>
                )}
              </button>
              {showFacultyPortal && (
                <button
                  type="button"
                  onClick={() => navigateToTab('faculty')}
                  className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold border"
                  style={{ borderColor: 'var(--fernly-border)' }}
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>Faculty Portal</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => openShellView('settings')}
                className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold border"
                style={{ borderColor: 'var(--fernly-border)' }}
              >
                <Settings className="w-4 h-4" />
                <span>Settings</span>
              </button>
              <button
                type="button"
                onClick={() => openShellView('help')}
                className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold border"
                style={{ borderColor: 'var(--fernly-border)' }}
              >
                <HelpCircle className="w-4 h-4" />
                <span>Help</span>
              </button>
            </div>
            {promoCard && (
              promoCard.onCtaClick ? (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMoreOpen(false);
                    promoCard.onCtaClick?.();
                  }}
                  className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl bg-[#111614] text-white text-xs font-bold cursor-pointer"
                >
                  <span className="flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" style={{ color: 'var(--fernly-accent-text)' }} />
                    {promoCard.badge}
                  </span>
                  <span
                    className="px-2.5 py-1 rounded-lg text-[11px]"
                    style={{ backgroundColor: 'var(--fernly-accent)' }}
                  >
                    {promoCard.ctaLabel}
                  </span>
                </button>
              ) : (
                <div className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl bg-[#111614] text-white text-xs font-bold">
                  <span className="flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" style={{ color: 'var(--fernly-accent-text)' }} />
                    {promoCard.badge}
                  </span>
                  <span
                    className="px-2.5 py-1 rounded-lg text-[11px]"
                    style={{ backgroundColor: 'var(--fernly-accent)' }}
                  >
                    {promoCard.ctaLabel}
                  </span>
                </div>
              )
            )}
          </div>
        )}

        <nav
          className="liquid-glass-surface border-t px-2 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] flex items-center justify-around backdrop-blur-md"
          style={{
            backgroundColor: 'var(--fernly-surface)',
            borderColor: 'var(--fernly-border)',
          }}
          aria-label="Mobile Navigation"
        >
          {(customNavItems
            ? customNavItems.slice(0, 4).map((it) => ({
                id: it.id,
                label: it.label.split(' ')[0],
                icon: it.icon,
              }))
            : [
                { id: 'dashboard' as const, label: 'Home', icon: LayoutDashboard },
                ...(hasGamesArcade
                  ? [{ id: 'games' as const, label: 'Games', icon: Gamepad2 }]
                  : []),
                ...(FEATURE_FLAGS.SPEAKING_LAB_ENABLED && brand.features.aiSpeakingCoach
                  ? [{ id: 'speaking' as const, label: 'Speaking', icon: Mic }]
                  : [{ id: 'leaderboard' as const, label: 'Ranks', icon: Trophy }]),
                ...(hasStudyLibrary
                  ? [{ id: 'materials' as const, label: 'Library', icon: BookOpen }]
                  : []),
              ]
          ).map((item) => {
            const Icon = item.icon;
            const active = customNavItems
              ? shellView === 'tab' && activeCustomNavId === item.id
              : shellView === 'tab' && activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (customNavItems && onCustomNavSelect) {
                    setShellView('tab');
                    onCustomNavSelect(item.id);
                    setMobileMoreOpen(false);
                  } else {
                    navigateToTab(item.id as any);
                  }
                }}
                className="flex flex-col items-center gap-0.5 px-2.5 py-1 rounded-xl text-[10px] font-semibold"
                style={{
                  color: active ? 'var(--fernly-accent-text)' : 'var(--fernly-text-muted)',
                }}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setMobileMoreOpen((v) => !v)}
            className="flex flex-col items-center gap-0.5 px-2.5 py-1 rounded-xl text-[10px] font-semibold"
            style={{
              color:
                mobileMoreOpen || shellView !== 'tab'
                  ? 'var(--fernly-accent-text)'
                  : 'var(--fernly-text-muted)',
            }}
          >
            <MoreHorizontal className="w-4 h-4" />
            <span>More</span>
          </button>
        </nav>
      </div>
      <div className={showSidebarInstallCard ? 'lg:hidden' : undefined}>
        <PwaInstallPrompt />
      </div>
    </div>
    </MotionConfig>
  );
}
