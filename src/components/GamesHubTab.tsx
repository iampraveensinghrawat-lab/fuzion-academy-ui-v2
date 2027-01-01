'use client';

import React, { useState, useEffect } from 'react';
import { useAppStore } from '@/lib/store';
import { useAuthStore } from '@/lib/authStore';
import { useTenantBranding } from '@/lib/useTenantBranding';
import { devWarn } from '@/lib/devLog';
import {
  GAMES_CATALOG,
  GAME_CATEGORIES,
  GameItem,
} from '@/lib/gamesData';
import { Search, ListChecks, Play, Gamepad2 } from 'lucide-react';

export default function GamesHubTab() {
  const { openGame } = useAppStore();
  const { currentUser } = useAuthStore();
  const brand = useTenantBranding();
  const canViewSharedEslGames =
    brand.academyCategory !== 'general' && brand.features.gamesLibrary;
  const canUploadHtmlGames = brand.features.htmlGameUploader;
  const hasGamesArcade = canViewSharedEslGames || canUploadHtmlGames;

  const [cloudGames, setCloudGames] = useState<GameItem[]>([]);
  const [cloudDeletedGameIds, setCloudDeletedGameIds] = useState<string[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('All Categories');
  const [searchQuery, setSearchQuery] = useState<string>('');

  useEffect(() => {
    setCloudGames([]);
    setCloudDeletedGameIds([]);
    if (!currentUser || !hasGamesArcade) {
      return;
    }
    let active = true;
    // Fetch live center-scoped games + deletions
    fetch(`/api/games?t=${Date.now()}`, { cache: 'no-store', credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        if (Array.isArray(data.deletedIds)) {
          setCloudDeletedGameIds(data.deletedIds);
        }
        if (Array.isArray(data.games)) {
          setCloudGames(data.games);
        }
      })
      .catch((err) => {
        if (!active) return;
        devWarn('Cloud games fetch notice:', err);
        setCloudGames([]);
        setCloudDeletedGameIds([]);
      });
    return () => {
      active = false;
    };
  }, [currentUser, hasGamesArcade, brand.slug]);

  if (!hasGamesArcade) {
    return (
      <div className="py-16 px-4 animate-fade-in">
        <div className="max-w-lg mx-auto bg-white rounded-3xl p-8 sm:p-10 border border-slate-200/80 shadow-xs text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
            <Gamepad2 className="w-6 h-6" />
          </div>
          <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight">
            Games Arcade is currently disabled for your center
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
            Contact your coaching center administrator if you would like interactive games or custom HTML5 activities enabled for your account.
          </p>
        </div>
      </div>
    );
  }

  // Merge: Server-scoped center games first, plus shared ESL catalog only when enabled
  const uniqueCustom = Array.from(new Map(cloudGames.map((g) => [g.id, g])).values());
  const customIds = new Set(uniqueCustom.map((g) => g.id));
  const allGames = [
    ...uniqueCustom,
    ...(canViewSharedEslGames ? GAMES_CATALOG.filter((g) => !customIds.has(g.id)) : []),
  ].filter((g) => !cloudDeletedGameIds.includes(g.id));

  const filteredGames = allGames.filter((game) => {
    const matchesCategory =
      selectedCategory === 'All Categories' ||
      selectedCategory === 'All Categories (200+)' ||
      game.category === selectedCategory;
    const matchesSearch =
      game.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      game.description.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  return (
    <div className="space-y-6 animate-fade-in pb-16">
      {/* 1. Header & Filters Card */}
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-extrabold fy-text-accent tracking-tight">
                {canViewSharedEslGames
                  ? `200+ ${brand.name} English Games Hub`
                  : `${brand.name} Games Arcade`}
              </h1>
              <span className="hidden sm:inline-flex px-2.5 py-0.5 rounded-full fy-badge-accent border text-[10px] font-bold uppercase">
                Interactive
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              {canViewSharedEslGames
                ? 'Every game features 50 unique non-repeating questions, instant feedback, scoring, timer, and XP rewards.'
                : 'Play interactive HTML5 games uploaded by your center with instant scoring and XP rewards.'}
            </p>
          </div>

          {/* Controls: Dropdown & Search */}
          <div className="flex flex-col sm:flex-row items-center gap-3 w-full md:w-auto">
            {/* Category Dropdown */}
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="w-full sm:w-48 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-[#F8FAFC] text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-[#059669]"
            >
              {GAME_CATEGORIES.map((cat) => {
                const isAll = cat === 'All Categories (200+)';
                const val = isAll && !canViewSharedEslGames ? 'All Categories' : cat;
                const label = isAll && !canViewSharedEslGames ? 'All Categories' : cat;
                return (
                  <option key={cat} value={val}>
                    {label}
                  </option>
                );
              })}
            </select>

            {/* Search Input */}
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search game by title..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-[#F8FAFC] text-xs font-medium placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-[#059669]"
              />
            </div>
          </div>
        </div>
      </div>

      {/* 2. Grid of Game Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {filteredGames.map((game) => (
          <div
            key={game.id}
            className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs hover:border-[var(--fernly-accent)] hover:shadow-md transition-all flex flex-col justify-between group"
          >
            <div>
              {/* Top Row: Category pill & CEFR level */}
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-bold tracking-wider uppercase px-2.5 py-1 rounded-full bg-slate-100 text-slate-700">
                    {game.category}
                  </span>
                  {(game as any).isCustom && (
                    <span className="text-[9px] font-bold tracking-wider uppercase px-2 py-0.5 rounded-full fy-badge-accent border">
                      Faculty Game
                    </span>
                  )}
                </div>
                <span className="text-[11px] font-bold fy-badge-accent px-2 py-0.5 rounded-full">
                  {game.cefrLevel}
                </span>
              </div>

              {/* Title */}
              <h3 className="font-extrabold text-base text-slate-900 group-hover:text-[var(--fernly-accent-text)] transition-colors line-clamp-1">
                {game.title}
              </h3>

              {/* Description */}
              <p className="text-xs text-slate-600 mt-2 line-clamp-2 leading-relaxed">
                {game.description}
              </p>

              {/* Questions indicator */}
              <div className="flex items-center gap-1.5 text-[11px] fy-text-accent font-semibold mt-4">
                <ListChecks className="w-3.5 h-3.5" />
                <span>{game.questionsCount} Unique Questions</span>
              </div>
            </div>

            {/* Action Button */}
            <div className="mt-5">
              <button
                onClick={() => openGame(game)}
                className="w-full py-2.5 px-4 rounded-xl fy-btn-accent text-xs font-bold flex items-center justify-center gap-2 shadow-xs"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Play &amp; Earn XP</span>
              </button>
            </div>
          </div>
        ))}
      </div>

      {filteredGames.length === 0 && (
        <div className="text-center py-12 px-4 bg-white rounded-3xl border border-slate-200/80 space-y-2">
          <p className="text-slate-700 font-semibold text-sm">
            {allGames.length === 0 && !canViewSharedEslGames
              ? 'No custom games uploaded yet for your center.'
              : 'No games found matching your search.'}
          </p>
          {allGames.length === 0 && !canViewSharedEslGames && (
            <p className="text-slate-500 text-xs">
              {canUploadHtmlGames && (currentUser?.role === 'teacher' || currentUser?.role === 'admin')
                ? 'Open the Faculty Portal and use HTML Game Uploader to publish your first activity.'
                : 'Games uploaded by your faculty will appear here automatically.'}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
