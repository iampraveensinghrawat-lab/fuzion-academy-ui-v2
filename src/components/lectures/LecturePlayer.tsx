'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Info } from 'lucide-react';

export type LectureVideoProvider = 'youtube' | 'gdrive';

export interface LecturePlayerProps {
  embedUrl: string;
  provider: LectureVideoProvider;
  title?: string;
  watermarkText?: string;
  className?: string;
  compact?: boolean;
}

const SAFE_WATERMARK_POSITIONS: ReadonlyArray<React.CSSProperties> = [
  { top: '8%', left: '5%' },
  { top: '10%', right: '6%' },
  { top: '26%', right: '8%' },
  { bottom: '20%', left: '6%' },
  { bottom: '22%', right: '7%' },
  { top: '42%', left: '6%' },
  { top: '18%', left: '34%' },
  { bottom: '28%', left: '36%' },
];

function isAllowedEmbedUrl(embedUrl: string, provider: LectureVideoProvider): boolean {
  if (!embedUrl || typeof embedUrl !== 'string') return false;
  try {
    const parsed = new URL(embedUrl.trim());
    if (parsed.protocol !== 'https:') return false;
    if (provider === 'youtube') {
      return (
        parsed.hostname === 'www.youtube-nocookie.com' &&
        parsed.pathname.startsWith('/embed/') &&
        parsed.pathname.length > '/embed/'.length
      );
    }
    if (provider === 'gdrive') {
      return (
        parsed.hostname === 'drive.google.com' &&
        /^\/file\/d\/[a-zA-Z0-9_-]+\/preview\/?$/.test(parsed.pathname)
      );
    }
    return false;
  } catch {
    return false;
  }
}

export default function LecturePlayer({
  embedUrl,
  provider,
  title = 'Recorded Lecture',
  watermarkText,
  className = '',
  compact = false,
}: LecturePlayerProps) {
  const [positionIndex, setPositionIndex] = useState(0);

  const isSafe = useMemo(
    () => isAllowedEmbedUrl(embedUrl, provider),
    [embedUrl, provider]
  );

  const trimmedWatermark = watermarkText?.trim() || '';

  useEffect(() => {
    if (!trimmedWatermark) return;
    setPositionIndex(Math.floor(Math.random() * SAFE_WATERMARK_POSITIONS.length));
    const timer = window.setInterval(() => {
      setPositionIndex((prev) => {
        const next = (prev + 1 + Math.floor(Math.random() * (SAFE_WATERMARK_POSITIONS.length - 1))) % SAFE_WATERMARK_POSITIONS.length;
        return next;
      });
    }, 25_000);
    return () => window.clearInterval(timer);
  }, [trimmedWatermark]);

  const watermarkStyle = SAFE_WATERMARK_POSITIONS[positionIndex] || SAFE_WATERMARK_POSITIONS[0];

  return (
    <div className={`w-full ${className}`}>
      <div
        className="relative w-full overflow-hidden rounded-xl border bg-[#0c110e]"
        style={{
          aspectRatio: '16 / 9',
          borderColor: 'var(--fernly-border)',
        }}
      >
        {isSafe ? (
          <iframe
            src={embedUrl.trim()}
            title={title}
            className="h-full w-full border-0"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
            allowFullScreen
            loading="lazy"
            referrerPolicy="strict-origin-when-cross-origin"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 px-6 text-center text-[#dce3de]">
            <AlertCircle className="h-6 w-6 text-amber-400" />
            <p className="text-sm font-medium">
              This video source could not be loaded safely.
            </p>
            <p className="max-w-sm text-xs text-[#9aa69e]">
              Only supported YouTube Unlisted and Google Drive preview embeds are permitted.
            </p>
          </div>
        )}

        {isSafe && trimmedWatermark && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute z-10 max-w-[85%] select-none truncate rounded-md px-2.5 py-1 font-medium tracking-wide text-white/45 transition-all duration-1000 ease-out"
            style={{
              ...watermarkStyle,
              backgroundColor: 'rgba(12, 17, 14, 0.34)',
              backdropFilter: 'blur(2px)',
              fontSize: compact ? '10px' : '11px',
              textShadow: '0 1px 2px rgba(0, 0, 0, 0.55)',
            }}
          >
            {trimmedWatermark}
          </div>
        )}
      </div>

      {provider === 'gdrive' && isSafe && (
        <div
          className="mt-2 flex items-start gap-2 rounded-lg border px-3 py-2 text-xs leading-relaxed"
          style={{
            backgroundColor: 'var(--fernly-canvas)',
            borderColor: 'var(--fernly-border)',
            color: 'var(--fernly-text-muted)',
          }}
        >
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" style={{ color: 'var(--fernly-accent-text)' }} />
          <span>
            Video not loading? Ensure you&apos;re signed in or ask your teacher to check the Drive sharing link.
          </span>
        </div>
      )}
    </div>
  );
}
