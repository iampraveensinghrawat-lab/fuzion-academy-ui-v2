'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2, RefreshCw, Search, ShieldAlert } from 'lucide-react';

interface AuditLogItem {
  id: string;
  actorEmail: string;
  academyId: string | null;
  academyName: string | null;
  academySlug: string | null;
  action: string;
  details: Record<string, unknown>;
  ipAddress: string | null;
  createdAt: string;
}

type ActionFilter =
  | 'ALL'
  | 'IMPERSONATION'
  | 'RESET_OWNER_PASSWORD'
  | 'UPDATE_FEATURE_FLAGS'
  | 'RECORD_PAYMENT'
  | 'DELETE'
  | 'INSPECT_CENTER';

const FILTER_PILLS: Array<{ id: ActionFilter; label: string }> = [
  { id: 'ALL', label: 'All' },
  { id: 'IMPERSONATION', label: 'Impersonation' },
  { id: 'RESET_OWNER_PASSWORD', label: 'Password Reset' },
  { id: 'UPDATE_FEATURE_FLAGS', label: 'Feature Flags' },
  { id: 'RECORD_PAYMENT', label: 'Payments' },
  { id: 'DELETE', label: 'Delete' },
  { id: 'INSPECT_CENTER', label: 'Inspector' },
];

function actionBadgeClass(action: string): string {
  if (action.includes('IMPERSONATION')) {
    return 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-500/30';
  }
  if (action.includes('DELETE')) {
    return 'bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-500/30';
  }
  if (action.includes('RESET')) {
    return 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-500/30';
  }
  if (action.includes('PAYMENT')) {
    return 'bg-teal-100 text-teal-800 border-teal-200 dark:bg-teal-950/50 dark:text-teal-300 dark:border-teal-500/30';
  }
  return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-white/10 dark:text-slate-200 dark:border-white/15';
}

function summarizeDetails(details: Record<string, unknown>): string {
  const entries = Object.entries(details || {}).filter(
    ([, value]) => value !== null && value !== undefined && value !== ''
  );
  if (entries.length === 0) return '—';
  return entries
    .map(([k, v]) => {
      if (typeof v === 'object') return `${k}: ${JSON.stringify(v)}`;
      return `${k}: ${String(v)}`;
    })
    .join(' • ')
    .slice(0, 140);
}

export default function AuditLogsPanel() {
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<ActionFilter>('ALL');
  const [search, setSearch] = useState('');

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/super-admin/audit-logs?limit=150&t=${Date.now()}`, {
        credentials: 'include',
        cache: 'no-store',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || 'Could not load audit logs.');
        return;
      }
      setLogs(Array.isArray(data.logs) ? data.logs : []);
    } catch {
      setError('Network error while loading audit logs.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((log) => {
      if (filter === 'IMPERSONATION' && !log.action.includes('IMPERSONATION')) return false;
      if (filter === 'DELETE' && !log.action.includes('DELETE')) return false;
      if (
        filter !== 'ALL' &&
        filter !== 'IMPERSONATION' &&
        filter !== 'DELETE' &&
        log.action !== filter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        log.actorEmail.toLowerCase().includes(q) ||
        log.action.toLowerCase().includes(q) ||
        (log.academyName || '').toLowerCase().includes(q) ||
        (log.academySlug || '').toLowerCase().includes(q) ||
        JSON.stringify(log.details || {}).toLowerCase().includes(q)
      );
    });
  }, [logs, filter, search]);

  return (
    <section
      className="liquid-glass-surface rounded-3xl border overflow-hidden shadow-2xs"
      style={{
        backgroundColor: 'var(--fernly-surface)',
        borderColor: 'var(--fernly-border)',
        color: 'var(--fernly-text)',
      }}
    >
      <div
        className="px-4 sm:px-5 py-4 border-b space-y-3"
        style={{ borderColor: 'var(--fernly-border)' }}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span
              className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 text-white"
              style={{ backgroundColor: 'var(--fernly-accent)' }}
            >
              <ShieldAlert className="w-4 h-4" />
            </span>
            <div>
              <h2 className="text-sm sm:text-base font-extrabold">Super Admin Audit Logs</h2>
              <p className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
                Immutable ledger of impersonations, inspections, resets, flag toggles &amp; billing events.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={fetchLogs}
            disabled={loading}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-full border text-xs font-bold cursor-pointer disabled:opacity-60 self-start sm:self-auto"
            style={{
              backgroundColor: 'var(--fernly-canvas)',
              borderColor: 'var(--fernly-border)',
            }}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {FILTER_PILLS.map((pill) => {
              const active = filter === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setFilter(pill.id)}
                  className="px-3 py-1 rounded-full text-[11px] font-bold cursor-pointer transition-colors"
                  style={
                    active
                      ? { backgroundColor: 'var(--fernly-accent)', color: '#FFFFFF' }
                      : {
                          backgroundColor: 'var(--fernly-canvas)',
                          color: 'var(--fernly-text-muted)',
                        }
                  }
                >
                  {pill.label}
                </button>
              );
            })}
          </div>

          <div className="relative w-full lg:w-72">
            <Search
              className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2"
              style={{ color: 'var(--fernly-text-muted)' }}
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search actor, center, action..."
              className="w-full rounded-full border pl-8 pr-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-[var(--fernly-accent)]"
              style={{
                backgroundColor: 'var(--fernly-canvas)',
                borderColor: 'var(--fernly-border)',
                color: 'var(--fernly-text)',
              }}
            />
          </div>
        </div>
      </div>

      {error && (
        <div className="m-4 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-200 px-4 py-3 text-xs font-semibold">
          {error}
        </div>
      )}

      {loading ? (
        <div className="py-12 text-center text-xs space-y-2" style={{ color: 'var(--fernly-text-muted)' }}>
          <Loader2 className="w-5 h-5 animate-spin mx-auto" style={{ color: 'var(--fernly-accent-text)' }} />
          <p>Loading audit history...</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="py-12 text-center text-xs font-semibold" style={{ color: 'var(--fernly-text-muted)' }}>
          No matching audit events found.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[680px]">
            <thead>
              <tr
                className="border-b text-[10px] font-bold uppercase tracking-wider"
                style={{
                  borderColor: 'var(--fernly-border)',
                  color: 'var(--fernly-text-muted)',
                  backgroundColor: 'var(--fernly-canvas)',
                }}
              >
                <th className="py-3 px-4">Timestamp</th>
                <th className="py-3 px-4">Actor</th>
                <th className="py-3 px-4">Target Center</th>
                <th className="py-3 px-4">Action</th>
                <th className="py-3 px-4">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--fernly-border)' }}>
              {filtered.map((log) => (
                <tr key={log.id} className="hover:bg-black/2 dark:hover:bg-white/3">
                  <td className="py-3 px-4 whitespace-nowrap font-mono text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
                    {new Date(log.createdAt).toLocaleString('en-IN', {
                      dateStyle: 'short',
                      timeStyle: 'short',
                    })}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap font-semibold">
                    {log.actorEmail}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    {log.academyName ? (
                      <div>
                        <p className="font-bold">{log.academyName}</p>
                        {log.academySlug && (
                          <p className="text-[10px] font-mono" style={{ color: 'var(--fernly-text-muted)' }}>
                            /c/{log.academySlug}
                          </p>
                        )}
                      </div>
                    ) : (
                      <span style={{ color: 'var(--fernly-text-muted)' }}>Platform</span>
                    )}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <span
                      className={`inline-flex px-2.5 py-0.5 rounded-full border text-[10px] font-bold ${actionBadgeClass(
                        log.action
                      )}`}
                    >
                      {log.action}
                    </span>
                  </td>
                  <td className="py-3 px-4 max-w-xs truncate font-mono text-[10px]" style={{ color: 'var(--fernly-text-muted)' }}>
                    {summarizeDetails(log.details)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
