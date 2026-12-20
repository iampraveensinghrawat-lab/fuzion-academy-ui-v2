'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useAppStore } from '@/lib/store';
import { useAuthStore } from '@/lib/authStore';
import { useModalEscape } from '@/lib/useModalEscape';
import { devWarn } from '@/lib/devLog';
import { X, Trophy, Maximize2, Minimize2, CheckCircle2, Loader2 } from 'lucide-react';

export default function GameModal() {
  const { activePlayingGame, closeGame, addXp } = useAppStore();
  const { currentUser } = useAuthStore();
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [claimed, setClaimed] = useState(false);
  const [htmlDoc, setHtmlDoc] = useState<string | null>(null);
  const [loadingGame, setLoadingGame] = useState<boolean>(false);
  const loggedSessionRef = useRef<string | null>(null);

  useModalEscape(Boolean(activePlayingGame), closeGame);

  const recordGamePlayed = (game: NonNullable<typeof activePlayingGame>) => {
    if (!currentUser || currentUser.role !== 'student') return;
    if (loggedSessionRef.current === game.id) return;
    loggedSessionRef.current = game.id;

    fetch('/api/student-activity', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        type: 'game_played',
        studentId: currentUser.id,
        studentCode: currentUser.studentCode,
        studentEmail: currentUser.email,
        studentName: currentUser.name,
        gameId: game.id,
        gameTitle: game.title,
        xpEarned: game.xpReward,
      }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.activity && typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('fuzion-activity-updated', { detail: data.activity }));
        }
      })
      .catch(() => {});
  };

  useEffect(() => {
    loggedSessionRef.current = null;
    if (!activePlayingGame) {
      setHtmlDoc(null);
      return;
    }

    // Automatically log game play if student keeps the game open for 8+ seconds
    const gameTimer = setTimeout(() => {
      recordGamePlayed(activePlayingGame);
    }, 8000);

    const path = activePlayingGame.filePath;

    // 1. If it's a Data URL, decode it directly for srcDoc
    if (path.startsWith('data:text/html')) {
      try {
        if (path.includes('base64,')) {
          const b64 = path.split('base64,')[1];
          const decoded = atob(b64);
          setHtmlDoc(decoded);
          return () => clearTimeout(gameTimer);
        } else {
          const raw = decodeURIComponent(path.split(',')[1] || '');
          setHtmlDoc(raw);
          return () => clearTimeout(gameTimer);
        }
      } catch (e) {
        devWarn('Data URL decode notice:', e);
      }
    }

    // 2. Load remote http(s) and local /games/*.html games via dedicated CSP-sandboxed iframe src
    setHtmlDoc(null);
    setLoadingGame(false);

    return () => clearTimeout(gameTimer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activePlayingGame]);

  if (!activePlayingGame) return null;

  const handleClaim = () => {
    recordGamePlayed(activePlayingGame);
    addXp(activePlayingGame.xpReward);
    setClaimed(true);
    setTimeout(() => {
      setClaimed(false);
      closeGame();
    }, 1200);
  };

  const getEffectiveSrc = () => {
    if (htmlDoc) return undefined;
    const path = activePlayingGame.filePath;
    if (path.startsWith('http')) {
      return `/api/game-runner?url=${encodeURIComponent(path)}`;
    }
    return path;
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) closeGame();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4 animate-fade-in"
    >
      <div
        className={`bg-white shadow-2xl flex flex-col overflow-hidden transition-all duration-300 ${
          isFullscreen
            ? 'w-full h-[100dvh] rounded-none'
            : 'w-full h-[100dvh] rounded-none sm:max-w-6xl sm:h-[90vh] sm:rounded-2xl'
        }`}
      >
        {/* Modal Header */}
        <div className="bg-[#1a2b6b] text-white px-3 sm:px-4 py-2.5 sm:py-3 flex items-center justify-between gap-2 border-b border-indigo-950 shrink-0">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-indigo-500/30 flex items-center justify-center text-pink-400 font-bold shrink-0 text-sm sm:text-base">
              🎮
            </span>
            <div className="min-w-0">
              <h3 className="font-bold text-xs sm:text-base leading-tight truncate">
                {activePlayingGame.title}
              </h3>
              <p className="hidden sm:block text-[11px] text-indigo-200 truncate">
                Play actively to reinforce fluency and vocabulary
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Claim XP Button */}
            <button
              onClick={handleClaim}
              disabled={claimed}
              className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                claimed
                  ? 'bg-emerald-500 text-white'
                  : 'bg-gradient-to-r from-pink-500 to-purple-600 hover:from-pink-600 hover:to-purple-700 text-white shadow-md'
              }`}
            >
              {claimed ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span className="sm:hidden">Claimed!</span>
                  <span className="hidden sm:inline">+{activePlayingGame.xpReward} XP Claimed!</span>
                </>
              ) : (
                <>
                  <Trophy className="w-3.5 h-3.5 text-yellow-300 shrink-0" />
                  <span className="sm:hidden">+{activePlayingGame.xpReward} XP</span>
                  <span className="hidden sm:inline">Finish &amp; Claim +{activePlayingGame.xpReward} XP</span>
                </>
              )}
            </button>

            {/* Toggle Fullscreen (desktop/tablet only; mobile is already 100dvh) */}
            <button
              onClick={() => setIsFullscreen(!isFullscreen)}
              className="hidden sm:inline-flex p-1.5 rounded-lg hover:bg-white/10 text-indigo-200 cursor-pointer"
              title="Toggle Fullscreen"
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>

            {/* Close */}
            <button
              onClick={closeGame}
              className="p-2 sm:p-1.5 rounded-lg hover:bg-red-500/20 text-red-300 transition-colors cursor-pointer"
              title="Close Game"
              aria-label="Close Game"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Sandboxed Game Iframe */}
        <div className="flex-1 min-h-0 w-full bg-slate-900 relative">
          {loadingGame && !htmlDoc && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-900 text-white z-10 gap-3">
              <Loader2 className="w-8 h-8 animate-spin text-indigo-400" />
              <p className="text-xs font-semibold text-indigo-200">
                Initializing interactive game engine...
              </p>
            </div>
          )}

          <iframe
            key={activePlayingGame.id + (htmlDoc ? '-doc' : '-src')}
            srcDoc={htmlDoc || undefined}
            src={getEffectiveSrc()}
            title={activePlayingGame.title}
            className="w-full h-full border-0"
            sandbox="allow-scripts allow-forms allow-modals"
            loading="lazy"
          />
        </div>
      </div>
    </div>
  );
}
