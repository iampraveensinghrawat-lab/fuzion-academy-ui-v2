'use client';

import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useAppStore, NotificationItem } from '@/lib/store';
import { useAuthStore } from '@/lib/authStore';
import { useTenantBranding } from '@/lib/useTenantBranding';
import {
  Bell,
  Check,
  Globe,
  Building2,
  Sparkles,
  Plus,
  Trash2,
  Clock,
  X,
  Phone,
} from 'lucide-react';
import toast from 'react-hot-toast';

const READ_STORAGE_KEY = 'fuzion_read_notification_ids';

export default function NotificationBell() {
  const {
    notifications: storeNotifications = [],
    addNotification,
    markNotificationRead,
    markAllNotificationsRead,
    deleteNotification,
  } = useAppStore();
  const { currentUser } = useAuthStore();
  const brand = useTenantBranding();
  const readStorageKey = `${READ_STORAGE_KEY}:${brand.slug || 'default'}`;

  const [isOpen, setIsOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [filterMode, setFilterMode] = useState<'all' | 'online' | 'offline'>('all');
  const [showPostForm, setShowPostForm] = useState(false);
  const [cloudNotifications, setCloudNotifications] = useState<NotificationItem[] | null>(null);
  const [readIds, setReadIds] = useState<string[]>([]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const raw = window.localStorage.getItem(readStorageKey);
      const parsed = raw ? JSON.parse(raw) : [];
      setReadIds(Array.isArray(parsed) ? parsed.map(String) : []);
    } catch {
      setReadIds([]);
    }
  }, [readStorageKey]);

  // New notification form state
  const [title, setTitle] = useState('');
  const [mode, setMode] = useState<'online' | 'offline' | 'hybrid'>('online');
  const [timing, setTiming] = useState('');
  const [message, setMessage] = useState('');

  const dropdownRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(max-width: 639px)');
    const sync = () => setIsMobile(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const isStaff =
    currentUser?.role === 'teacher' ||
    currentUser?.role === 'admin';

  useEffect(() => {
    setCloudNotifications(null);
  }, [brand.slug]);

  useEffect(() => {
    let active = true;
    const load = () => {
      fetch(
        `/api/notifications?academy=${encodeURIComponent(brand.slug)}&t=${Date.now()}`,
        { cache: 'no-store', credentials: 'include' }
      )
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!active || !data || !Array.isArray(data.notifications)) return;
          setCloudNotifications(data.notifications);
        })
        .catch(() => {});
    };
    load();
    return () => {
      active = false;
    };
  }, [isOpen, brand.slug]);

  const rawNotifications =
    cloudNotifications ?? (brand.isDefault ? storeNotifications : []);
  const readSet = new Set(readIds);
  const notifications: NotificationItem[] = rawNotifications.map((n) => ({
    ...n,
    read: Boolean(n.read) || readSet.has(n.id),
  }));

  const unreadCount = notifications.filter((n) => !n.read).length;

  const persistReadIds = (ids: string[]) => {
    setReadIds(ids);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(readStorageKey, JSON.stringify(ids));
      } catch {}
    }
  };

  const handleMarkOneRead = (id: string) => {
    if (!readSet.has(id)) {
      persistReadIds([...readIds, id]);
    }
    markNotificationRead(id);
  };

  const handleMarkAllRead = () => {
    const allIds = Array.from(new Set([...readIds, ...notifications.map((n) => n.id)]));
    persistReadIds(allIds);
    markAllNotificationsRead();
  };

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      const target = event.target as Node;
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(target) &&
        (!panelRef.current || !panelRef.current.contains(target))
      ) {
        setIsOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const filteredNotifications = notifications.filter((n) => {
    if (filterMode === 'all') return true;
    if (filterMode === 'online') return n.mode === 'online' || n.mode === 'hybrid';
    if (filterMode === 'offline') return n.mode === 'offline' || n.mode === 'hybrid';
    return true;
  });

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !message.trim()) {
      toast.error('Please enter both a title and update message.');
      return;
    }

    const payload = {
      title: title.trim(),
      message: message.trim(),
      mode,
      timing: timing.trim() || undefined,
    };

    try {
      const res = await fetch('/api/notifications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.notifications)) {
          setCloudNotifications(data.notifications);
        }
      }
    } catch {}

    if (brand.isDefault) {
      addNotification(payload);
    }
    toast.success('Batch update published to notifications!');
    setTitle('');
    setTiming('');
    setMessage('');
    setShowPostForm(false);
  };

  const getModeBadge = (itemMode: NotificationItem['mode']) => {
    if (itemMode === 'online') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
          Online Batch
        </span>
      );
    }
    if (itemMode === 'offline') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
          Offline Batch
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-300">
        Online + Offline
      </span>
    );
  };

  const panelStyle: React.CSSProperties = {
    backgroundColor: 'var(--fernly-surface, #FDFDFC)',
    borderColor: 'var(--fernly-border, #E3E7E4)',
    color: 'var(--fernly-text, #131A15)',
  };

  const panelContent = (
    <>
          {/* Botanical Accent Header with Concentric Contour Rings */}
          <div
            className="relative overflow-hidden text-white px-4 sm:px-5 py-3.5 sm:py-4 flex items-center justify-between gap-2 sm:gap-3 shrink-0"
            style={{
              background:
                'linear-gradient(135deg, var(--accent, #0F5132) 0%, var(--accent-dark, #072819) 100%)',
            }}
          >
            <svg
              className="pointer-events-none absolute inset-0 w-full h-full opacity-[0.14]"
              viewBox="0 0 400 120"
              fill="none"
              aria-hidden="true"
            >
              <circle cx="350" cy="40" r="42" stroke="white" strokeWidth="1.2" />
              <circle cx="350" cy="40" r="72" stroke="white" strokeWidth="1.2" />
              <circle cx="350" cy="40" r="102" stroke="white" strokeWidth="1" />
            </svg>

            <div className="relative z-10 min-w-0">
              <h3 className="text-[15px] font-bold tracking-tight truncate">
                Batch &amp; Academy Updates
              </h3>
              <p className="text-xs text-white/80 mt-0.5">
                {unreadCount > 0
                  ? `${unreadCount} unread announcement${unreadCount > 1 ? 's' : ''}`
                  : 'All caught up!'}
              </p>
            </div>

            <div className="relative z-10 flex items-center gap-1.5 shrink-0">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    handleMarkAllRead();
                    toast.success('All notifications marked as read');
                  }}
                  className="text-[11px] bg-white/15 hover:bg-white/25 border border-white/20 px-3 py-1.5 rounded-full font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  title="Mark all as read"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Mark all read</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="p-1.5 hover:bg-white/15 rounded-full text-white/80 hover:text-white transition-colors cursor-pointer"
                aria-label="Close notifications"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Segmented Filter Bar + Staff Post Button */}
          <div
            className="px-3.5 sm:px-4 py-3 border-b flex items-center justify-between gap-2 shrink-0"
            style={{ borderColor: 'var(--fernly-border, #E3E7E4)' }}
          >
            <div
              className="flex-1 grid grid-cols-3 gap-1 p-1 rounded-xl border"
              style={{
                backgroundColor: 'var(--fernly-canvas, #F5F6F5)',
                borderColor: 'var(--fernly-border, #E3E7E4)',
              }}
            >
              {[
                { id: 'all' as const, label: 'All Updates', icon: null },
                { id: 'online' as const, label: 'Online', icon: Globe },
                { id: 'offline' as const, label: 'Offline', icon: Building2 },
              ].map((tab) => {
                const Icon = tab.icon;
                const active = filterMode === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilterMode(tab.id)}
                    className="py-1.5 px-2 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                    style={
                      active
                        ? {
                            backgroundColor: 'var(--accent, #0F5132)',
                            color: '#ffffff',
                          }
                        : {
                            color: 'var(--fernly-text-muted, #646D67)',
                          }
                    }
                  >
                    {Icon && <Icon className="w-3.5 h-3.5 shrink-0" />}
                    <span className="truncate">{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {isStaff && (
              <button
                type="button"
                onClick={() => setShowPostForm((prev) => !prev)}
                className="px-2.5 py-2 rounded-xl text-white text-[11px] font-bold flex items-center gap-1 shrink-0 transition-opacity hover:opacity-95 cursor-pointer"
                style={{ backgroundColor: 'var(--accent, #0F5132)' }}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{showPostForm ? 'Cancel' : 'New'}</span>
              </button>
            )}
          </div>

          {/* Staff: Post New Online/Offline Batch Update Form */}
          {isStaff && showPostForm && (
            <form
              onSubmit={handlePublish}
              className="p-4 border-b space-y-2.5"
              style={{
                backgroundColor: 'var(--fernly-canvas, #F5F6F5)',
                borderColor: 'var(--fernly-border, #E3E7E4)',
              }}
            >
              <div className="text-xs font-bold">Publish New Batch / Academy Update</div>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Title (e.g., New IELTS Evening Batch)"
                className="w-full px-3 py-2 text-xs rounded-xl border focus:outline-none"
                style={{
                  backgroundColor: 'var(--fernly-surface, #FFFFFF)',
                  borderColor: 'var(--fernly-border, #E3E7E4)',
                }}
                required
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={mode}
                  onChange={(e) => setMode(e.target.value as 'online' | 'offline' | 'hybrid')}
                  className="px-2.5 py-2 text-xs rounded-xl border font-medium focus:outline-none"
                  style={{
                    backgroundColor: 'var(--fernly-surface, #FFFFFF)',
                    borderColor: 'var(--fernly-border, #E3E7E4)',
                  }}
                >
                  <option value="online">Online Batch</option>
                  <option value="offline">Offline Batch</option>
                  <option value="hybrid">Online + Offline</option>
                </select>
                <input
                  type="text"
                  value={timing}
                  onChange={(e) => setTiming(e.target.value)}
                  placeholder="Timing (e.g., 7:00 PM IST)"
                  className="px-2.5 py-2 text-xs rounded-xl border focus:outline-none"
                  style={{
                    backgroundColor: 'var(--fernly-surface, #FFFFFF)',
                    borderColor: 'var(--fernly-border, #E3E7E4)',
                  }}
                />
              </div>
              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Batch details, starting date, or seat info..."
                rows={2}
                className="w-full px-3 py-2 text-xs rounded-xl border focus:outline-none resize-none"
                style={{
                  backgroundColor: 'var(--fernly-surface, #FFFFFF)',
                  borderColor: 'var(--fernly-border, #E3E7E4)',
                }}
                required
              />
              <button
                type="submit"
                className="w-full py-2 text-white text-xs font-bold rounded-xl transition-opacity hover:opacity-95 cursor-pointer"
                style={{ backgroundColor: 'var(--accent, #0F5132)' }}
              >
                Publish Notification
              </button>
            </form>
          )}

          {/* Notifications List */}
          <div
            className="flex-1 min-h-0 max-h-[340px] sm:max-h-none overflow-y-auto divide-y"
            style={{ borderColor: 'var(--fernly-border, #E3E7E4)' }}
          >
            {filteredNotifications.length === 0 ? (
              <div
                className="py-10 px-4 text-center"
                style={{ color: 'var(--fernly-text-muted, #646D67)' }}
              >
                <Bell className="w-8 h-8 mx-auto mb-2 opacity-30" />
                <p className="text-xs font-medium">No updates in this category right now.</p>
              </div>
            ) : (
              filteredNotifications.map((item) => (
                <div
                  key={item.id}
                  onClick={() => !item.read && handleMarkOneRead(item.id)}
                  className="px-4 py-3.5 transition-colors cursor-pointer relative group hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"
                  style={
                    !item.read
                      ? { backgroundColor: 'var(--accent-soft, rgba(15, 81, 50, 0.04))' }
                      : undefined
                  }
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      {!item.read && (
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: 'var(--accent, #0F5132)' }}
                          title="Unread"
                        />
                      )}
                      {getModeBadge(item.mode)}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className="text-[11px] font-medium"
                        style={{ color: 'var(--fernly-text-muted, #646D67)' }}
                      >
                        {item.createdAt}
                      </span>
                      {isStaff && (
                        <button
                          type="button"
                          onClick={async (e) => {
                            e.stopPropagation();
                            deleteNotification(item.id);
                            setCloudNotifications((prev) =>
                              prev ? prev.filter((n) => n.id !== item.id) : prev
                            );
                            fetch(`/api/notifications?id=${encodeURIComponent(item.id)}`, {
                              method: 'DELETE',
                              credentials: 'include',
                            }).catch(() => {});
                            toast.success('Update removed');
                          }}
                          className="p-1 text-slate-400 hover:text-rose-500 rounded transition-colors opacity-0 group-hover:opacity-100"
                          title="Delete update"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <h4 className="text-[13px] font-bold leading-snug mb-1">{item.title}</h4>

                  <p
                    className="text-xs leading-relaxed mb-2"
                    style={{ color: 'var(--fernly-text-muted, #646D67)' }}
                  >
                    {item.message}
                  </p>

                  {item.timing && (
                    <div
                      className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-1 rounded-full border"
                      style={{
                        backgroundColor: 'var(--fernly-canvas, #F5F6F5)',
                        borderColor: 'var(--fernly-border, #E3E7E4)',
                        color: 'var(--fernly-text-muted, #646D67)',
                      }}
                    >
                      <Clock className="w-3 h-3 shrink-0" />
                      <span>{item.timing}</span>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          {/* Footer CTA */}
          <div
            className="px-4 py-3 border-t flex items-center justify-between text-xs shrink-0"
            style={{
              backgroundColor: 'var(--fernly-canvas, #F5F6F5)',
              borderColor: 'var(--fernly-border, #E3E7E4)',
            }}
          >
            <span style={{ color: 'var(--fernly-text-muted, #646D67)' }}>
              Need batch admission details?
            </span>
            {brand.helpline ? (
              <a
                href={brand.helplineTel || `tel:${brand.helpline}`}
                className="inline-flex items-center gap-1.5 font-bold hover:opacity-80 transition-opacity"
                style={{ color: 'var(--accent, #0F5132)' }}
              >
                <Phone className="w-3.5 h-3.5" />
                <span>{brand.helpline}</span>
              </a>
            ) : (
              <span
                className="font-bold truncate"
                style={{ color: 'var(--accent, #0F5132)' }}
              >
                {brand.name}
              </span>
            )}
          </div>
    </>
  );

  return (
    <div className="relative" ref={dropdownRef}>
      {/* Bell Trigger Button */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-label="Notifications and Batch Updates"
        aria-expanded={isOpen}
        className="relative p-1.5 sm:p-2 rounded-xl border transition-colors cursor-pointer"
        style={
          isOpen
            ? {
                backgroundColor: 'var(--accent, #0F5132)',
                borderColor: 'var(--accent, #0F5132)',
                color: '#ffffff',
              }
            : {
                backgroundColor: 'var(--fernly-canvas, #F5F6F5)',
                borderColor: 'var(--fernly-border, #E3E7E4)',
                color: 'var(--fernly-text, #131A15)',
              }
        }
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span
            className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 text-white text-[10px] font-bold rounded-full flex items-center justify-center ring-2 ring-white dark:ring-[#141A18]"
            style={{ backgroundColor: 'var(--accent, #0F5132)' }}
          >
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {/* Notifications Dropdown Panel — Direction 1: Fernly Botanical Header */}
      {isOpen &&
        (isMobile && typeof document !== 'undefined' ? (
          createPortal(
            <>
              <div
                className="fixed inset-0 z-[60] bg-black/40 backdrop-blur-[1px]"
                onClick={() => setIsOpen(false)}
                aria-hidden="true"
              />
              <div
                ref={panelRef}
                className="fixed inset-x-3 top-[4.25rem] z-[61] max-h-[calc(100dvh-5.5rem)] flex flex-col rounded-3xl shadow-2xl border overflow-hidden"
                style={panelStyle}
              >
                {panelContent}
              </div>
            </>,
            document.body
          )
        ) : (
          <div
            ref={panelRef}
            className="absolute right-0 mt-2.5 w-[400px] max-h-[min(80vh,620px)] flex flex-col rounded-3xl shadow-2xl border overflow-hidden z-50"
            style={panelStyle}
          >
            {panelContent}
          </div>
        ))}
    </div>
  );
}
