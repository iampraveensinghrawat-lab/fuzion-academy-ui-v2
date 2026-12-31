'use client';

import { useState } from 'react';
import { Gamepad2, Timer, Trophy, Volume2 } from 'lucide-react';
import { Badge } from '@/components/marketing/ui/Badge';
import { FinalCtaBanner } from '@/components/marketing/ui/FinalCtaBanner';

type GameCategory = 'all' | 'phonics' | 'grammar' | 'speaking' | 'vocabulary';

const TABS: { id: GameCategory; label: string }[] = [
  { id: 'all', label: 'All Games' },
  { id: 'phonics', label: 'Phonics' },
  { id: 'grammar', label: 'Grammar' },
  { id: 'speaking', label: 'Speaking' },
  { id: 'vocabulary', label: 'Vocabulary' },
];

const GAMES: {
  id: string;
  cat: Exclude<GameCategory, 'all'>;
  level: string;
  xp: string;
  duration: string;
  title: string;
  desc: string;
  badgeBg: string;
}[] = [
  {
    id: 'sound-blend',
    cat: 'phonics',
    level: 'A1 Starter',
    xp: '+40 XP',
    duration: '5 min',
    title: 'Sound Blend Builder',
    desc: 'Tap-and-listen consonant blend challenges with instant audio feedback for early learners.',
    badgeBg: 'bg-sys-module-student text-sys-on-primary',
  },
  {
    id: 'tense-sprint',
    cat: 'grammar',
    level: 'A2–B1',
    xp: '+60 XP',
    duration: '60 sec',
    title: 'Tense Sprint Arena',
    desc: '60-second rapid sentence correction rounds covering past, present, and future forms.',
    badgeBg: 'bg-sys-module-admin text-sys-on-primary',
  },
  {
    id: 'dialogue-mirror',
    cat: 'speaking',
    level: 'B1–B2',
    xp: '+80 XP',
    duration: '8 min',
    title: 'Daily Dialogue Mirror',
    desc: 'Guided interview and real-life conversation prompts students record and submit to teachers.',
    badgeBg: 'bg-sys-module-teacher text-sys-on-primary',
  },
  {
    id: 'preposition-bridge',
    cat: 'grammar',
    level: 'A2–B1',
    xp: '+50 XP',
    duration: '4 min',
    title: 'Preposition Bridge',
    desc: 'Visual drag-and-drop sentence building that fixes common Indian-English preposition traps.',
    badgeBg: 'bg-sys-module-classes text-sys-on-primary',
  },
  {
    id: 'sight-word',
    cat: 'vocabulary',
    level: 'A1–A2',
    xp: '+35 XP',
    duration: '3 min',
    title: 'Sight Word Flashdash',
    desc: 'Timed high-frequency word recognition that builds reading speed and spelling recall.',
    badgeBg: 'bg-sys-module-fees text-sys-on-warning',
  },
  {
    id: 'ielts-cue',
    cat: 'speaking',
    level: 'B2–C1',
    xp: '+100 XP',
    duration: '3 min',
    title: 'IELTS Cue Card Timer',
    desc: '1-minute prep + 2-minute speaking timer with vocabulary hints and teacher rubric scoring.',
    badgeBg: 'bg-sys-module-parent text-sys-on-primary',
  },
];

export function GamesPage() {
  const [activeCat, setActiveCat] = useState<GameCategory>('all');
  const visible =
    activeCat === 'all' ? GAMES : GAMES.filter((g) => g.cat === activeCat);

  return (
    <>
      <section className="bg-sys-surface-alt border-b border-sys-outline-variant py-section-md">
        <div className="max-w-7xl mx-auto px-page-margin grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-center">
          <div className="lg:col-span-6 flex flex-col gap-gutter-md items-start">
            <Badge variant="surface">
              <Gamepad2 className="w-3.5 h-3.5" aria-hidden="true" />
              200+ INTERACTIVE GAMES LIBRARY
            </Badge>
            <h1 className="font-headline text-headline-lg-mobile md:text-display-lg text-sys-on-surface text-balance">
              Homework students actually finish.
            </h1>
            <p className="font-body text-body-lg text-sys-on-surface-variant text-pretty">
              Built-in phonics, grammar, vocabulary, and speaking challenges with instant XP rewards, daily streaks, and isolated batch leaderboards.
            </p>
            <div className="flex flex-wrap gap-gutter-md pt-1">
              <div className="bg-sys-surface-card border border-sys-outline-variant rounded-xl px-4 py-2.5 flex items-center gap-2">
                <Trophy className="w-4 h-4 text-sys-primary" aria-hidden="true" />
                <span className="font-label text-label-md text-sys-on-surface tabular-nums">
                  200+ Games
                </span>
              </div>
              <div className="bg-sys-surface-card border border-sys-outline-variant rounded-xl px-4 py-2.5 flex items-center gap-2">
                <Volume2 className="w-4 h-4 text-sys-module-teacher" aria-hidden="true" />
                <span className="font-label text-label-md text-sys-on-surface">
                  Audio &amp; Speaking Ready
                </span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="bg-sys-surface-card border border-sys-outline-variant rounded-2xl p-gutter-xs shadow-ambient">
              <img
                src="/marketing/images/room_student_portal.jpg"
                alt="Student portal showing 200+ interactive learning games"
                decoding="async"
                className="w-full rounded-xl object-cover aspect-[4/3] block"
              />
            </div>
          </div>
        </div>
      </section>

      <section className="bg-sys-surface py-section-md">
        <div className="max-w-7xl mx-auto px-page-margin flex flex-col gap-gutter-xl">
          <div
            role="tablist"
            aria-label="Filter games by category"
            className="flex flex-wrap items-center justify-center gap-gutter-sm"
          >
            {TABS.map((tab) => {
              const active = activeCat === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveCat(tab.id)}
                  className={`px-gutter-lg py-2.5 min-h-[44px] rounded-full font-label text-label-md transition-colors ${
                    active
                      ? 'bg-sys-primary text-sys-on-primary'
                      : 'bg-sys-surface-alt border border-sys-outline-variant text-sys-on-surface hover:border-sys-primary/50'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-lg">
            {visible.map((game) => (
              <article
                key={game.id}
                className="bg-sys-surface-card border border-sys-outline-variant rounded-2xl p-gutter-lg flex flex-col justify-between gap-gutter-md shadow-sm hover:border-sys-primary/40 transition-colors"
              >
                <div className="flex flex-col gap-gutter-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`px-2.5 py-1 rounded-full font-label text-label-sm ${game.badgeBg}`}
                    >
                      {game.cat}
                    </span>
                    <span className="font-label text-label-sm text-sys-primary tabular-nums">
                      {game.xp}
                    </span>
                  </div>
                  <h2 className="font-headline text-headline-sm text-sys-on-surface">
                    {game.title}
                  </h2>
                  <p className="font-body text-body-md text-sys-on-surface-variant">
                    {game.desc}
                  </p>
                </div>

                <div className="pt-gutter-sm border-t border-sys-outline-variant flex items-center justify-between font-body text-body-sm text-sys-on-surface-variant">
                  <span>{game.level}</span>
                  <span className="inline-flex items-center gap-1">
                    <Timer className="w-3.5 h-3.5" aria-hidden="true" />
                    {game.duration}
                  </span>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <FinalCtaBanner />
    </>
  );
}
