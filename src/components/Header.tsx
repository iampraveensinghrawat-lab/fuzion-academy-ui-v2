'use client';

import React, { useEffect } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useAppStore, UserRole } from '@/lib/store';
import { useAuthStore } from '@/lib/authStore';
import NotificationBell from '@/components/NotificationBell';
import { FEATURE_FLAGS } from '@/lib/featureFlags';
import {
  MapPin,
  Phone,
  Moon,
  Sun,
  LayoutDashboard,
  Gamepad2,
  Mic,
  BarChart3,
  UserCheck,
  FileText,
  ShieldCheck,
  LogIn,
  LogOut,
  ExternalLink,
} from 'lucide-react';

export default function Header() {
  const {
    currentRole,
    setRole,
    activeTab,
    setActiveTab,
    studentName,
    studentLevel,
    studentBatch,
    theme,
    toggleTheme,
  } = useAppStore();
  const { currentUser, logout } = useAuthStore();

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', theme === 'dark');
    }
  }, [theme]);

  const portalUrl = currentUser
    ? currentUser.role === 'admin'
      ? '/admin/dashboard'
      : currentUser.role === 'teacher'
      ? '/teacher/dashboard'
      : currentUser.role === 'parent'
      ? '/parent/dashboard'
      : '/student/dashboard'
    : '/auth';

  return (
    <header className="w-full sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-gray-200/80 transition-colors">
      {/* 1. Top Announcement Bar */}
      <div className="bg-[#141517] text-white text-[11px] py-1.5 px-4 sm:px-8 flex flex-wrap items-center justify-between gap-2 font-medium">
        <div className="flex items-center gap-2 tracking-wide">
          <MapPin className="w-3.5 h-3.5 text-emerald-400" />
          <span className="text-gray-200">Sector-11, Pratap Vihar, Ghaziabad</span>
          <span className="opacity-30">|</span>
          <span className="text-gray-400">
            Founded by Praveen Singh Rawat — Spoken English, IELTS &amp; Soft Skills
          </span>
        </div>

        <div className="flex items-center gap-3">
          <Link
            href="/auth"
            className="hidden md:inline-flex items-center gap-1 text-[11px] bg-white/10 hover:bg-white/15 px-2.5 py-0.5 rounded-full transition-colors text-emerald-300"
          >
            <span>Multi-Portal ERP: Student | Faculty | Admin | Parent</span>
          </Link>
          <div className="flex items-center gap-1.5 hover:text-emerald-300 transition-colors">
            <Phone className="w-3.5 h-3.5 text-emerald-400" />
            <a href="tel:9582774387" className="font-semibold text-gray-200">
              Helpline: 9582774387
            </a>
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            className="p-1 rounded-full hover:bg-white/15 transition-colors text-gray-300 hover:text-white"
            title={theme === 'dark' ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
            aria-label={theme === 'dark' ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
          >
            {theme === 'dark' ? (
              <Sun className="w-3.5 h-3.5 text-amber-300" />
            ) : (
              <Moon className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* 2. Main Branding, Obsidian Pill Nav & Profile Section */}
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex items-center justify-between gap-4">
        {/* Logo */}
        <div className="flex items-center gap-3 cursor-pointer group shrink-0" onClick={() => setActiveTab('dashboard')}>
          <div className="relative w-10 h-10 rounded-2xl bg-white border border-slate-200 p-1 flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform overflow-hidden">
            <img src="/fuzion-logo.jpg" alt="Fuzion Academy" className="w-full h-full object-contain" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-lg font-extrabold text-[#111827] tracking-tight">
                Fuzion Academy
              </span>
            </div>
            <p className="text-[11px] text-emerald-600 font-semibold tracking-wide">
              English Learning Hub &amp; LMS
            </p>
          </div>
        </div>

        {/* User Controls */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <Link
            href="/auth"
            className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-gray-200 bg-gray-50 hover:bg-gray-100 text-gray-700 text-xs font-semibold transition-all"
          >
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>Portals Hub</span>
          </Link>

          {/* User Widget / Auth State */}
          {currentUser ? (
            <div className="flex items-center gap-2.5 pl-2 border-l border-gray-200">
              <Link href={portalUrl} className="flex items-center gap-2.5 group">
                <div className="w-9 h-9 rounded-full overflow-hidden bg-[#141517] text-emerald-400 flex items-center justify-center font-bold text-xs shadow-sm">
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
                <div className="hidden sm:block text-left leading-tight">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold text-[#111827] group-hover:text-emerald-600 transition-colors">
                      {currentUser.name}
                    </span>
                    <span className="text-[9px] uppercase font-bold bg-emerald-100 text-emerald-700 px-1.5 py-0.5 rounded-full">
                      {currentUser.role}
                    </span>
                  </div>
                  <span className="text-[11px] text-gray-500">
                    {currentUser.email}
                  </span>
                </div>
              </Link>
              <button
                onClick={async () => {
                  await logout();
                }}
                className="p-1.5 rounded-full text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                title="Sign Out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                href="/auth"
                className="flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-full shadow-sm transition-all"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Login / Register</span>
              </Link>
            </div>
          )}

          {/* Notification Bell */}
          <NotificationBell />
        </div>
      </div>

      {/* 3. Obsidian Pill Navigation Bar */}
      <div className="bg-[#F8FAFC] border-t border-slate-200/70 py-2">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 flex items-center">
          <div className="inline-flex flex-wrap items-center gap-1 bg-[#141517] p-1 rounded-2xl sm:rounded-full max-w-full shadow-sm">
          {currentRole === 'student' || currentRole === 'parent' ? (
            <>
              <button
                onClick={() => setActiveTab('dashboard')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all ${
                  activeTab === 'dashboard'
                    ? 'bg-white text-[#111827] shadow-sm'
                    : 'text-gray-300 hover:text-white'
                }`}
              >
                <LayoutDashboard className="w-3.5 h-3.5" />
                <span>Dashboard</span>
              </button>

              <button
                onClick={() => setActiveTab('games')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all ${
                  activeTab === 'games'
                    ? 'bg-white text-[#111827] shadow-sm'
                    : 'text-gray-300 hover:text-white'
                }`}
              >
                <Gamepad2 className="w-3.5 h-3.5" />
                <span>100+ Games Hub</span>
              </button>

              {FEATURE_FLAGS.SPEAKING_LAB_ENABLED && (
                <button
                  onClick={() => setActiveTab('speaking')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all ${
                    activeTab === 'speaking'
                      ? 'bg-white text-[#111827] shadow-sm'
                      : 'text-gray-300 hover:text-white'
                  }`}
                >
                  <Mic className="w-3.5 h-3.5" />
                  <span>AI Speaking Coach</span>
                </button>
              )}

              <button
                onClick={() => setActiveTab('materials')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all ${
                  activeTab === 'materials'
                    ? 'bg-white text-[#111827] shadow-sm'
                    : 'text-gray-300 hover:text-white'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Study Materials (120+ PDFs)</span>
              </button>

              <button
                onClick={() => setActiveTab('leaderboard')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all ${
                  activeTab === 'leaderboard'
                    ? 'bg-white text-[#111827] shadow-sm'
                    : 'text-gray-300 hover:text-white'
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span>Leaderboard</span>
              </button>

              <button
                onClick={() => setActiveTab('profile')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all ${
                  activeTab === 'profile'
                    ? 'bg-white text-[#111827] shadow-sm'
                    : 'text-gray-300 hover:text-white'
                }`}
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span>Profile &amp; Certificates</span>
              </button>
            </>
          ) : (
            <>
              <button
                onClick={() => setActiveTab('faculty')}
                className={`flex items-center gap-2 px-4 py-1.5 rounded-full text-xs sm:text-sm font-semibold whitespace-nowrap transition-all ${
                  activeTab === 'faculty'
                    ? 'bg-white text-[#111827] shadow-sm'
                    : 'text-gray-300 hover:text-white'
                }`}
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Fuzion Academy Faculty Portal</span>
              </button>

              <button
                onClick={() => setActiveTab('games')}
                className={`flex items-center gap-2 px-4 py-1.5 rounded-full text-xs sm:text-sm font-semibold whitespace-nowrap transition-all ${
                  activeTab === 'games'
                    ? 'bg-white text-[#111827] shadow-sm'
                    : 'text-gray-300 hover:text-white'
                }`}
              >
                <Gamepad2 className="w-4 h-4" />
                <span>Browse Games Library</span>
              </button>

              <button
                onClick={() => setActiveTab('materials')}
                className={`flex items-center gap-2 px-4 py-1.5 rounded-full text-xs sm:text-sm font-semibold whitespace-nowrap transition-all ${
                  activeTab === 'materials'
                    ? 'bg-white text-[#111827] shadow-sm'
                    : 'text-gray-300 hover:text-white'
                }`}
              >
                <FileText className="w-4 h-4" />
                <span>Materials Management</span>
              </button>
            </>
          )}
          </div>
        </div>
      </div>
    </header>
  );
}
