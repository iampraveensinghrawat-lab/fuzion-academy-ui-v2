'use client';

import React, { useEffect, useState } from 'react';
import { useAppStore } from '@/lib/store';
import { useAuthStore } from '@/lib/authStore';
import { useStudentRealtimeSync } from '@/lib/useStudentRealtimeSync';
import {
  Trophy,
  Medal,
  TrendingUp,
  Sparkles,
  BarChart2,
  Flame,
  Award,
  CheckCircle,
} from 'lucide-react';

interface LeaderboardRow {
  id?: string;
  rank?: number;
  name: string;
  batch: string;
  cefrLevel?: string;
  xp: number;
  attendance?: number;
  testMarks?: string;
  isCurrentUser?: boolean;
}

export default function LeaderboardTab() {
  const { students, studentName } = useAppStore();
  const { currentUser } = useAuthStore();
  const activeName = currentUser?.name || studentName;
  const [leaderboardStudents, setLeaderboardStudents] = useState<LeaderboardRow[]>([]);

  useStudentRealtimeSync();

  useEffect(() => {
    if (!currentUser) {
      setLeaderboardStudents([]);
      return;
    }
    let active = true;
    const loadLeaderboard = async () => {
      try {
        const res = await fetch(`/api/leaderboard?t=${Date.now()}`, {
          cache: 'no-store',
          credentials: 'include',
        });
        if (!res.ok) return;
        const data = await res.json();
        if (active && Array.isArray(data.students)) {
          setLeaderboardStudents(data.students);
        }
      } catch {
        // Keep current list on transient network error
      }
    };

    loadLeaderboard();
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') loadLeaderboard();
    }, 30000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [currentUser]);

  const baseStudents: LeaderboardRow[] =
    leaderboardStudents.length > 0
      ? leaderboardStudents
      : students.map((s) => ({
          id: s.id,
          name: s.name,
          batch: s.batch,
          xp: s.xp ?? 0,
          attendance: s.attendance ?? 100,
          testMarks: s.testMarks || 'Pending',
        }));

  // Ensure the currently signed-in student appears even if newly registered locally
  const hasActiveStudent =
    currentUser?.role === 'student' &&
    baseStudents.some((s) => s.id === currentUser.id || s.name === currentUser.name);

  const mergedStudents: LeaderboardRow[] =
    currentUser?.role === 'student' && !hasActiveStudent
      ? [
          ...baseStudents,
          {
            id: currentUser.id,
            name: currentUser.name,
            batch: currentUser.batch || 'B1-Evening',
            xp: currentUser.xp ?? 200,
            attendance: currentUser.attendanceRate ?? 100,
            testMarks: 'Pending',
          },
        ]
      : baseStudents;

  const sortedStudents = [...mergedStudents].sort((a, b) => (b.xp ?? 0) - (a.xp ?? 0));

  return (
    <div className="space-y-6 animate-fade-in pb-16">
      {/* 1. Header */}
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Trophy className="w-6 h-6 text-amber-500" />
            <h1 className="text-xl sm:text-2xl font-extrabold fy-text-accent tracking-tight">
              Academy Performance &amp; Leaderboard
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Real-time rankings calculated from game scores, speaking studio drills, and homework completion.
          </p>
        </div>

        <div className="flex items-center gap-2 fy-badge-accent px-4 py-2 rounded-2xl border text-xs font-bold">
          <Sparkles className="w-4 h-4 fy-text-accent" />
          <span>Weekly Reset: Every Sunday midnight</span>
        </div>
      </div>

      {/* 2. Top 3 Podium */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {sortedStudents.slice(0, 3).map((std, idx) => {
          const rankBadges = ['🥇 1st Place', '🥈 2nd Place', '🥉 3rd Place'];

          return (
            <div
              key={std.id || `podium-${idx}-${std.name}`}
              className={`p-6 rounded-3xl bg-white border shadow-xs flex flex-col items-center text-center relative overflow-hidden ${
                std.isCurrentUser || std.name === activeName ? 'fy-selected-card' : 'border-slate-200/80'
              }`}
            >
              <span className="text-xs font-extrabold uppercase px-3 py-1 rounded-full fy-badge-accent border mb-3">
                {rankBadges[idx]}
              </span>
              <div className="w-16 h-16 rounded-2xl fy-hero-accent flex items-center justify-center font-black text-xl shadow-sm my-2">
                {std.name.split(' ').map((n) => n[0]).join('')}
              </div>
              <h3 className="font-extrabold text-base text-slate-900 mt-1">{std.name}</h3>
              <p className="text-xs text-slate-500">{std.batch}</p>

              <div className="mt-4 pt-4 border-t border-slate-100 w-full flex items-center justify-around">
                <div>
                  <span className="text-[10px] text-slate-400 font-bold uppercase block">Total XP</span>
                  <span className="text-lg font-black fy-text-accent">{std.xp} XP</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 font-bold uppercase block">
                    {std.testMarks ? 'Test Mark' : 'Level'}
                  </span>
                  <span className="text-lg font-black fy-text-accent">
                    {std.testMarks || std.cefrLevel || 'B1'}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* 3. Full Leaderboard Table */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <h2 className="font-bold text-sm sm:text-base text-slate-900">
            Academy-Wide Student Standings
          </h2>
          <span className="text-xs text-slate-500">{sortedStudents.length} Students Enrolled</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F8FAFC] text-slate-500 uppercase tracking-wider font-semibold border-b border-slate-200">
              <tr>
                <th className="py-3 px-5">Rank</th>
                <th className="py-3 px-5">Student</th>
                <th className="py-3 px-5">Batch</th>
                <th className="py-3 px-5">Attendance</th>
                <th className="py-3 px-5">Test Marks</th>
                <th className="py-3 px-5">Total XP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium">
              {sortedStudents.map((std, index) => {
                const isCurrent = Boolean(std.isCurrentUser) || std.name === activeName;
                return (
                  <tr
                    key={std.id || `row-${index}-${std.name}`}
                    className={`transition-colors ${
                      isCurrent ? 'fy-selected-card font-bold' : 'hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <td className="py-3.5 px-5">
                      <span className="font-black text-slate-700">#{std.rank ?? index + 1}</span>
                    </td>
                    <td className="py-3.5 px-5">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-xl fy-btn-accent flex items-center justify-center font-bold text-xs">
                          {std.name.split(' ').map((n) => n[0]).join('')}
                        </div>
                        <div>
                          <span className="text-slate-900 block">{std.name}</span>
                          {isCurrent && (
                            <span className="text-[10px] fy-text-accent font-bold">(You)</span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-5">
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                        {std.batch}
                      </span>
                    </td>
                    <td className="py-3.5 px-5">
                      <span className="fy-text-accent font-bold">
                        {typeof std.attendance === 'number' ? `${std.attendance}%` : '—'}
                      </span>
                    </td>
                    <td className="py-3.5 px-5 text-slate-700 font-semibold">
                      {std.testMarks || std.cefrLevel || '—'}
                    </td>
                    <td className="py-3.5 px-5">
                      <span className="fy-text-accent font-black">{std.xp} XP</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
