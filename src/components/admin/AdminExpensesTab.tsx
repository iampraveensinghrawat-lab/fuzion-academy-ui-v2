'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  Filter,
  Loader2,
  Pencil,
  PieChart as PieChartIcon,
  Plus,
  RefreshCw,
  Repeat,
  Search,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
  Upload,
  Wallet,
  X,
} from 'lucide-react';
import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useModalEscape } from '@/lib/useModalEscape';
import {
  AcademyExpenseRecord,
  DEFAULT_EXPENSE_CATEGORIES,
  ExpenseApiResponse,
  ExpensePaymentMode,
  ExpenseRangeKey,
  PAYMENT_MODES,
  buildMonthlyPnlCsv,
  formatInr,
  getCurrentIstDate,
  getCurrentIstMonth,
  getPreviousMonth,
} from '@/lib/expenseUtils';

const CHART_PALETTE = [
  '#059669', // emerald
  '#0D9488', // teal
  '#D97706', // amber
  '#0284C7', // cobalt
  '#475569', // slate
  '#C2410C', // terracotta
  '#4D7C0F', // olive
  '#0F766E', // deep teal
];

const RANGE_OPTIONS: Array<{ key: ExpenseRangeKey; label: string }> = [
  { key: 'this_month', label: 'This Month' },
  { key: 'last_month', label: 'Last Month' },
  { key: 'last_6_months', label: 'Last 6 Months' },
  { key: 'fy', label: 'FY (Apr–Mar)' },
];

const CUSTOM_CATEGORY_SENTINEL = '__custom__';
const ALLOWED_RECEIPT_ACCEPT = 'image/png,image/jpeg,image/webp,application/pdf';
const MAX_RECEIPT_BYTES = 5 * 1024 * 1024;

function getDefaultDateForMonth(monthKey: string): string {
  const currentMonth = getCurrentIstMonth();
  if (monthKey === currentMonth) {
    return getCurrentIstDate();
  }
  return `${monthKey}-01`;
}

function formatCompactInr(val: number): string {
  const abs = Math.abs(val);
  const sign = val < 0 ? '-' : '';
  if (abs >= 100000) return `${sign}₹${(abs / 100000).toFixed(1)}L`;
  if (abs >= 1000) return `${sign}₹${(abs / 1000).toFixed(0)}k`;
  return `${sign}₹${Math.round(abs)}`;
}

function formatShortDate(dateStr: string): string {
  if (!dateStr) return '—';
  const parsed = new Date(`${dateStr.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function isSafeReceiptUrl(rawUrl?: string | null): boolean {
  if (!rawUrl) return false;
  const trimmed = rawUrl.trim();
  if (trimmed.startsWith('//')) return false;
  if (trimmed.startsWith('/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

interface ExpenseFormState {
  title: string;
  categorySelect: string;
  customCategory: string;
  amount: string;
  expenseDate: string;
  paymentMode: ExpensePaymentMode;
  isRecurring: boolean;
  receiptUrl: string;
  notes: string;
}

const createInitialForm = (monthKey: string): ExpenseFormState => ({
  title: '',
  categorySelect: DEFAULT_EXPENSE_CATEGORIES[0] || 'Rent & Lease',
  customCategory: '',
  amount: '',
  expenseDate: getDefaultDateForMonth(monthKey),
  paymentMode: 'UPI',
  isRecurring: false,
  receiptUrl: '',
  notes: '',
});

interface AdminExpensesTabProps {
  academyName?: string;
}

export default function AdminExpensesTab({ academyName }: AdminExpensesTabProps) {
  const currentIstMonth = useMemo(() => getCurrentIstMonth(), []);
  const [selectedMonth, setSelectedMonth] = useState<string>(currentIstMonth);
  const [rangeKey, setRangeKey] = useState<ExpenseRangeKey>('this_month');

  const [data, setData] = useState<ExpenseApiResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [paymentModeFilter, setPaymentModeFilter] = useState<string>('ALL');

  // Banner state
  const [dismissedBannerMonth, setDismissedBannerMonth] = useState<string | null>(null);
  const [importingRecurring, setImportingRecurring] = useState<boolean>(false);

  // Drawer state
  const [drawerOpen, setDrawerOpen] = useState<boolean>(false);
  const [editingExpense, setEditingExpense] = useState<AcademyExpenseRecord | null>(null);
  const [form, setForm] = useState<ExpenseFormState>(() => createInitialForm(currentIstMonth));
  const [formError, setFormError] = useState<string>('');
  const [saving, setSaving] = useState<boolean>(false);
  const [uploadingReceipt, setUploadingReceipt] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Delete inline confirm
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useModalEscape(drawerOpen, () => {
    if (!saving && !uploadingReceipt) {
      setDrawerOpen(false);
    }
  });

  const showToast = useCallback((type: 'ok' | 'err', text: string) => {
    setToast({ type, text });
    window.setTimeout(() => {
      setToast((curr) => (curr?.text === text ? null : curr));
    }, 3500);
  }, []);

  const loadExpenses = useCallback(
    async (opts?: { silent?: boolean }) => {
      if (opts?.silent) setRefreshing(true);
      else setLoading(true);
      setError('');
      try {
        const params = new URLSearchParams({
          month: selectedMonth,
          range: rangeKey,
          t: String(Date.now()),
        });
        const res = await fetch(`/api/admin/expenses?${params.toString()}`, {
          cache: 'no-store',
          credentials: 'include',
        });
        const json = await res.json().catch(() => null);
        if (!res.ok) {
          setError((json && json.error) || 'Failed to load expense & profit data.');
          return;
        }
        setData(json as ExpenseApiResponse);
      } catch {
        setError('Network error while loading expense & profit data.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [selectedMonth, rangeKey]
  );

  useEffect(() => {
    loadExpenses();
  }, [loadExpenses]);

  const handleRangeSelect = (nextRange: ExpenseRangeKey) => {
    setRangeKey(nextRange);
    if (nextRange === 'this_month' || nextRange === 'last_month') {
      setSelectedMonth(currentIstMonth);
    }
  };

  const handleMonthChange = (nextMonth: string) => {
    if (!nextMonth) return;
    setSelectedMonth(nextMonth);
    if (nextMonth === currentIstMonth) {
      setRangeKey('this_month');
    } else if (nextMonth === getPreviousMonth(currentIstMonth)) {
      setRangeKey('last_month');
      setSelectedMonth(currentIstMonth);
    } else {
      setRangeKey('custom');
    }
  };

  const effectiveMonth =
    data?.selectedMonth ||
    (rangeKey === 'last_month' ? getPreviousMonth(selectedMonth) : selectedMonth);

  const expenses = useMemo(() => data?.expenses ?? [], [data?.expenses]);

  const customCategories = useMemo(() => data?.customCategories ?? [], [data?.customCategories]);

  const allCategories = useMemo(() => {
    const set = new Set<string>(DEFAULT_EXPENSE_CATEGORIES);
    for (const cat of customCategories) {
      if (cat?.trim()) set.add(cat.trim());
    }
    for (const item of expenses) {
      if (item.category?.trim()) set.add(item.category.trim());
    }
    for (const slice of data?.categoryBreakdown ?? []) {
      if (slice.category?.trim()) set.add(slice.category.trim());
    }
    return Array.from(set);
  }, [customCategories, expenses, data?.categoryBreakdown]);

  const categoryColorMap = useMemo(() => {
    const map = new Map<string, string>();
    allCategories.forEach((cat, idx) => {
      map.set(cat, CHART_PALETTE[idx % CHART_PALETTE.length]);
    });
    return map;
  }, [allCategories]);

  const filteredExpenses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return expenses.filter((item) => {
      if (categoryFilter !== 'ALL' && item.category !== categoryFilter) return false;
      if (paymentModeFilter !== 'ALL' && item.paymentMode !== paymentModeFilter) return false;
      if (q) {
        const hay = `${item.title} ${item.category} ${item.notes || ''} ${item.paymentMode}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [expenses, searchQuery, categoryFilter, paymentModeFilter]);

  const hasActiveFilters =
    Boolean(searchQuery.trim()) || categoryFilter !== 'ALL' || paymentModeFilter !== 'ALL';

  const clearFilters = () => {
    setSearchQuery('');
    setCategoryFilter('ALL');
    setPaymentModeFilter('ALL');
  };

  const handleToggleCategorySlice = (cat: string) => {
    setCategoryFilter((curr) => (curr === cat ? 'ALL' : cat));
  };

  const openAddDrawer = () => {
    setEditingExpense(null);
    setForm(createInitialForm(effectiveMonth));
    setFormError('');
    setDrawerOpen(true);
  };

  const openEditDrawer = (expense: AcademyExpenseRecord) => {
    const isKnownCategory = allCategories.includes(expense.category);
    setEditingExpense(expense);
    setForm({
      title: expense.title,
      categorySelect: isKnownCategory ? expense.category : CUSTOM_CATEGORY_SENTINEL,
      customCategory: isKnownCategory ? '' : expense.category,
      amount: String(expense.amount),
      expenseDate: expense.expenseDate.slice(0, 10),
      paymentMode: expense.paymentMode,
      isRecurring: Boolean(expense.isRecurring),
      receiptUrl: expense.receiptUrl || '',
      notes: expense.notes || '',
    });
    setFormError('');
    setDrawerOpen(true);
  };

  const handleReceiptFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';

    const allowedTypes = new Set(['image/png', 'image/jpeg', 'image/webp', 'application/pdf']);
    if (!allowedTypes.has(file.type)) {
      setFormError('Invalid receipt file type. Allowed: PNG, JPG, WEBP, or PDF.');
      return;
    }
    if (file.size > MAX_RECEIPT_BYTES) {
      setFormError('Receipt file exceeds the 5 MB limit.');
      return;
    }

    setUploadingReceipt(true);
    setFormError('');
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/admin/expenses/receipt', {
        method: 'POST',
        credentials: 'include',
        body: fd,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.url) {
        setFormError(json.error || 'Failed to upload receipt.');
        return;
      }
      setForm((prev) => ({ ...prev, receiptUrl: String(json.url) }));
      showToast('ok', 'Receipt uploaded and attached.');
    } catch {
      setFormError('Network error while uploading receipt.');
    } finally {
      setUploadingReceipt(false);
    }
  };

  const handleSaveExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const resolvedCategory =
      form.categorySelect === CUSTOM_CATEGORY_SENTINEL
        ? form.customCategory.trim()
        : form.categorySelect.trim();
    const numericAmount = Number(form.amount);

    if (!form.title.trim()) {
      setFormError('Please enter an expense title.');
      return;
    }
    if (!resolvedCategory) {
      setFormError('Please choose or enter a category.');
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setFormError('Please enter a valid positive amount in ₹.');
      return;
    }
    if (!form.expenseDate) {
      setFormError('Please select a date.');
      return;
    }
    if (form.receiptUrl.trim() && !isSafeReceiptUrl(form.receiptUrl.trim())) {
      setFormError('Receipt URL must start with https://, http://, or /.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        ...(editingExpense ? { id: editingExpense.id } : {}),
        title: form.title.trim(),
        category: resolvedCategory,
        amount: numericAmount,
        expenseDate: form.expenseDate,
        paymentMode: form.paymentMode,
        isRecurring: form.isRecurring,
        receiptUrl: form.receiptUrl.trim() || null,
        notes: form.notes.trim() || null,
      };
      const res = await fetch('/api/admin/expenses', {
        method: editingExpense ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFormError(json.error || 'Failed to save expense.');
        return;
      }
      setDrawerOpen(false);
      showToast('ok', editingExpense ? 'Expense updated.' : 'Expense added to ledger.');
      await loadExpenses({ silent: true });
    } catch {
      setFormError('Network error while saving expense.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteExpense = async (id: string) => {
    setDeletingId(id);
    try {
      const res = await fetch(`/api/admin/expenses?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast('err', json.error || 'Failed to delete expense.');
        return;
      }
      setConfirmDeleteId(null);
      showToast('ok', 'Expense deleted.');
      await loadExpenses({ silent: true });
    } catch {
      showToast('err', 'Network error while deleting expense.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleImportRecurring = async () => {
    setImportingRecurring(true);
    try {
      const res = await fetch('/api/admin/expenses/import-recurring', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ targetMonth: effectiveMonth }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast('err', json.error || 'Failed to import recurring expenses.');
        return;
      }
      const importedCount = Number(json.importedCount ?? 0);
      setDismissedBannerMonth(effectiveMonth);
      showToast(
        'ok',
        importedCount > 0
          ? `Imported ${importedCount} recurring expense${importedCount === 1 ? '' : 's'}.`
          : 'No new recurring expenses to import.'
      );
      await loadExpenses({ silent: true });
    } catch {
      showToast('err', 'Network error while importing recurring expenses.');
    } finally {
      setImportingRecurring(false);
    }
  };

  const handleExportCsv = () => {
    if (!data) return;
    const csv = buildMonthlyPnlCsv({
      academyName: academyName || 'Coaching Center',
      periodLabel: data.periodLabel || effectiveMonth,
      summary: data.summary,
      expenses: filteredExpenses,
    });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `pnl-expenses-${effectiveMonth}-${rangeKey}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('ok', `Exported ${filteredExpenses.length} expense rows to CSV.`);
  };

  const summary = data?.summary;
  const feesCollected = summary?.totalFeesCollected ?? 0;
  const totalExpenses = summary?.totalExpenses ?? 0;
  const netProfit = summary?.netProfit ?? feesCollected - totalExpenses;
  const profitMarginPct = summary?.profitMarginPct ?? 0;
  const momDeltaPct = data?.netProfitDeltaPct ?? null;
  const isProfitable = netProfit >= 0;

  const recurringPreview = data?.recurringImportPreview;
  const showRecurringBanner =
    Boolean(recurringPreview && recurringPreview.count > 0) &&
    dismissedBannerMonth !== effectiveMonth;

  const trendSeries = data?.trend6Months ?? [];
  const breakdownSeries = data?.categoryBreakdown ?? [];

  return (
    <div className="space-y-6">
      {/* Toast feedback */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 flex items-center gap-2 px-4 py-2.5 rounded-2xl border shadow-lg text-xs font-semibold backdrop-blur-md ${
            toast.type === 'ok'
              ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
              : 'bg-rose-500/15 border-rose-500/35 text-rose-700 dark:text-rose-300'
          }`}
        >
          {toast.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{toast.text}</span>
        </div>
      )}

      {/* A. Header & Period Filter Bar */}
      <div
        className="rounded-3xl border p-4 sm:p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-4 shadow-2xs"
        style={{
          backgroundColor: 'var(--fernly-surface)',
          borderColor: 'var(--fernly-border)',
        }}
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2">
            <label
              htmlFor="expense-month-picker"
              className="text-[11px] font-bold uppercase tracking-wider shrink-0"
              style={{ color: 'var(--fernly-text-muted)' }}
            >
              Month
            </label>
            <input
              id="expense-month-picker"
              type="month"
              value={rangeKey === 'last_month' ? getPreviousMonth(selectedMonth) : selectedMonth}
              onChange={(e) => handleMonthChange(e.target.value)}
              className="px-3 py-2 rounded-xl border text-xs font-semibold focus:outline-none tabular-nums"
              style={{
                backgroundColor: 'var(--fernly-canvas)',
                borderColor: 'var(--fernly-border)',
                color: 'var(--fernly-text)',
              }}
            />
          </div>

          <div
            className="h-5 w-px hidden sm:block"
            style={{ backgroundColor: 'var(--fernly-border)' }}
          />

          <div className="flex flex-wrap items-center gap-1.5">
            {RANGE_OPTIONS.map((opt) => {
              const active = rangeKey === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => handleRangeSelect(opt.key)}
                  className="px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer"
                  style={
                    active
                      ? {
                          backgroundColor: 'var(--fernly-accent-soft)',
                          borderColor: 'var(--fernly-accent)',
                          color: 'var(--fernly-accent-text)',
                        }
                      : {
                          backgroundColor: 'var(--fernly-canvas)',
                          borderColor: 'var(--fernly-border)',
                          color: 'var(--fernly-text-muted)',
                        }
                  }
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => loadExpenses({ silent: true })}
            disabled={refreshing || loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full border text-xs font-semibold cursor-pointer disabled:opacity-60"
            style={{
              backgroundColor: 'var(--fernly-canvas)',
              borderColor: 'var(--fernly-border)',
              color: 'var(--fernly-text)',
            }}
            title="Refresh P&L data"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={!data || loading}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border text-xs font-semibold cursor-pointer hover:opacity-90 disabled:opacity-50"
            style={{
              backgroundColor: 'var(--fernly-canvas)',
              borderColor: 'var(--fernly-border)',
              color: 'var(--fernly-text)',
            }}
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            onClick={openAddDrawer}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold text-white shadow-xs hover:opacity-95 transition-opacity cursor-pointer"
            style={{ backgroundColor: 'var(--fernly-accent)' }}
          >
            <Plus className="w-4 h-4" />
            <span>Add Expense</span>
          </button>
        </div>
      </div>

      {/* Error banner */}
      {error && (
        <div className="rounded-2xl border border-rose-500/35 bg-rose-500/10 p-4 flex items-center justify-between gap-3 text-xs font-semibold text-rose-700 dark:text-rose-300">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => loadExpenses()}
            className="px-3 py-1 rounded-lg border border-rose-500/40 hover:bg-rose-500/15 cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* C. Dismissible 1-Click Recurring Expense Import Banner */}
      {showRecurringBanner && recurringPreview && (
        <div
          className="rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs"
          style={{
            backgroundColor: 'var(--fernly-accent-soft)',
            borderColor: 'var(--fernly-accent)',
          }}
        >
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
              style={{
                backgroundColor: 'var(--fernly-accent)',
                color: '#FFFFFF',
              }}
            >
              <Repeat className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-bold" style={{ color: 'var(--fernly-text)' }}>
                {recurringPreview.count} recurring expense
                {recurringPreview.count === 1 ? '' : 's'} from last month (
                {formatInr(recurringPreview.totalAmount)}) — Import with 1 click?
              </p>
              <p className="text-[11px] truncate" style={{ color: 'var(--fernly-text-muted)' }}>
                Quickly carry over fixed monthly costs (rent, salaries, internet) into {effectiveMonth}.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleImportRecurring}
              disabled={importingRecurring}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold text-white cursor-pointer hover:opacity-95 disabled:opacity-60"
              style={{ backgroundColor: 'var(--fernly-accent)' }}
            >
              {importingRecurring ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              <span>{importingRecurring ? 'Importing...' : 'Import'}</span>
            </button>
            <button
              type="button"
              onClick={() => setDismissedBannerMonth(effectiveMonth)}
              className="p-1.5 rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
              style={{ color: 'var(--fernly-text-muted)' }}
              aria-label="Dismiss recurring import banner"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* B. 4 KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        {/* 1. Fees Collected */}
        <div
          className="rounded-3xl border p-5 flex flex-col justify-between gap-3 shadow-2xs"
          style={{
            backgroundColor: 'var(--fernly-surface)',
            borderColor: 'var(--fernly-border)',
          }}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-medium" style={{ color: 'var(--fernly-text-muted)' }}>
                Fees Collected
              </p>
              <span
                className="inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-bold"
                style={{
                  backgroundColor: 'var(--fernly-accent-soft)',
                  color: 'var(--fernly-accent-text)',
                }}
              >
                Auto-synced
              </span>
            </div>
            <div className="w-9 h-9 rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <div>
            <p className="text-2xl sm:text-3xl font-bold tabular-nums">
              {loading ? '—' : formatInr(feesCollected)}
            </p>
            <p className="text-[11px] mt-0.5" style={{ color: 'var(--fernly-text-muted)' }}>
              Verified fee_payments (read-only)
            </p>
          </div>
        </div>

        {/* 2. Total Expenses */}
        <div
          className="rounded-3xl border p-5 flex flex-col justify-between gap-3 shadow-2xs"
          style={{
            backgroundColor: 'var(--fernly-surface)',
            borderColor: 'var(--fernly-border)',
          }}
        >
          <div className="flex items-start justify-between gap-2">
            <p className="text-xs font-medium" style={{ color: 'var(--fernly-text-muted)' }}>
              Total Expenses
            </p>
            <div className="w-9 h-9 rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <TrendingDown className="w-4 h-4" />
            </div>
          </div>
          <div>
            <p className="text-2xl sm:text-3xl font-bold tabular-nums">
              {loading ? '—' : formatInr(totalExpenses)}
            </p>
            <p className="text-[11px] mt-0.5" style={{ color: 'var(--fernly-text-muted)' }}>
              {expenses.length} recorded entr{expenses.length === 1 ? 'y' : 'ies'} in period
            </p>
          </div>
        </div>

        {/* 3. Net Profit / Loss */}
        <div
          className="rounded-3xl border p-5 flex flex-col justify-between gap-3 shadow-2xs"
          style={{
            backgroundColor: 'var(--fernly-surface)',
            borderColor: 'var(--fernly-border)',
          }}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-1">
              <p className="text-xs font-medium" style={{ color: 'var(--fernly-text-muted)' }}>
                Net {isProfitable ? 'Profit' : 'Loss'}
              </p>
              {!loading && momDeltaPct !== null && (
                <span
                  className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                    momDeltaPct >= 0
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                  }`}
                >
                  {momDeltaPct >= 0 ? (
                    <ArrowUpRight className="w-3 h-3" />
                  ) : (
                    <ArrowDownRight className="w-3 h-3" />
                  )}
                  {momDeltaPct >= 0 ? '+' : ''}
                  {momDeltaPct.toFixed(1)}% MoM
                </span>
              )}
            </div>
            <div
              className={`w-9 h-9 rounded-2xl flex items-center justify-center shrink-0 ${
                isProfitable
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                  : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
              }`}
            >
              {isProfitable ? (
                <TrendingUp className="w-4 h-4" />
              ) : (
                <TrendingDown className="w-4 h-4" />
              )}
            </div>
          </div>
          <div>
            <p
              className={`text-2xl sm:text-3xl font-bold tabular-nums ${
                isProfitable
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {loading ? '—' : formatInr(netProfit)}
            </p>
            <p className="text-[11px] mt-0.5" style={{ color: 'var(--fernly-text-muted)' }}>
              {data?.periodLabel || effectiveMonth}
            </p>
          </div>
        </div>

        {/* 4. Profit Margin % */}
        <div
          className="rounded-3xl border p-5 flex flex-col justify-between gap-3 shadow-2xs"
          style={{
            backgroundColor: 'var(--fernly-surface)',
            borderColor: 'var(--fernly-border)',
          }}
        >
          <div className="flex items-start justify-between gap-2">
            <p className="text-xs font-medium" style={{ color: 'var(--fernly-text-muted)' }}>
              Profit Margin
            </p>
            <div className="w-9 h-9 rounded-2xl bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
              <PieChartIcon className="w-4 h-4" />
            </div>
          </div>
          <div className="space-y-2">
            <p
              className={`text-2xl sm:text-3xl font-bold tabular-nums ${
                profitMarginPct >= 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {loading ? '—' : `${profitMarginPct.toFixed(1)}%`}
            </p>
            <div
              className="h-1.5 w-full rounded-full overflow-hidden"
              style={{ backgroundColor: 'var(--fernly-canvas)' }}
            >
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  profitMarginPct >= 25
                    ? 'bg-emerald-500'
                    : profitMarginPct >= 0
                      ? 'bg-amber-500'
                      : 'bg-rose-500'
                }`}
                style={{
                  width: `${Math.min(100, Math.max(0, Math.abs(profitMarginPct)))}%`,
                }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* D. 2 Recharts Analytics Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* 1. 6-Month Revenue vs. Expenses ComposedChart */}
        <div
          className="lg:col-span-7 rounded-3xl border p-5 sm:p-6 shadow-2xs space-y-4"
          style={{
            backgroundColor: 'var(--fernly-surface)',
            borderColor: 'var(--fernly-border)',
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold">6-Month Revenue vs. Expenses</h2>
              <p className="text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
                Grouped cash inflows &amp; outflows with Net Profit trajectory
              </p>
            </div>
            <span
              className="px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider"
              style={{
                backgroundColor: 'var(--fernly-canvas)',
                color: 'var(--fernly-text-muted)',
              }}
            >
              Last 6 Months
            </span>
          </div>

          {loading ? (
            <div className="h-[280px] flex items-center justify-center text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
              <Loader2 className="w-5 h-5 animate-spin mr-2" />
              Loading financial trend...
            </div>
          ) : trendSeries.length === 0 ? (
            <div className="h-[280px] flex items-center justify-center text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
              No monthly trend records yet.
            </div>
          ) : (
            <div className="h-[280px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={trendSeries}
                  margin={{ top: 10, right: 12, left: -6, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.22)" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: 'var(--fernly-text-muted)' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tickFormatter={formatCompactInr}
                    tick={{ fontSize: 11, fill: 'var(--fernly-text-muted)' }}
                    axisLine={false}
                    tickLine={false}
                    width={54}
                  />
                  <Tooltip
                    formatter={(value: number, name: string) => [formatInr(Number(value) || 0), name]}
                    contentStyle={{
                      backgroundColor: 'var(--fernly-surface)',
                      borderColor: 'var(--fernly-border)',
                      borderRadius: '14px',
                      fontSize: '12px',
                      color: 'var(--fernly-text)',
                      backdropFilter: 'blur(12px)',
                    }}
                    labelStyle={{ fontWeight: 700, marginBottom: 4, color: 'var(--fernly-text)' }}
                  />
                  <Legend
                    iconType="circle"
                    wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }}
                  />
                  <Bar
                    dataKey="feesCollected"
                    name="Fees Collected"
                    fill="#059669"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={26}
                  />
                  <Bar
                    dataKey="expenses"
                    name="Total Expenses"
                    fill="#D97706"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={26}
                  />
                  <Line
                    type="monotone"
                    dataKey="netProfit"
                    name="Net Profit"
                    stroke="#0284C7"
                    strokeWidth={2.5}
                    dot={{ r: 3.5, fill: '#0284C7', strokeWidth: 0 }}
                    activeDot={{ r: 5 }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* 2. Expense Share Breakdown Donut PieChart */}
        <div
          className="lg:col-span-5 rounded-3xl border p-5 sm:p-6 shadow-2xs space-y-4 flex flex-col"
          style={{
            backgroundColor: 'var(--fernly-surface)',
            borderColor: 'var(--fernly-border)',
          }}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-bold">Expense Share Breakdown</h2>
              <p className="text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
                Click any slice to filter the ledger below
              </p>
            </div>
            {categoryFilter !== 'ALL' && (
              <button
                type="button"
                onClick={() => setCategoryFilter('ALL')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border cursor-pointer"
                style={{
                  backgroundColor: 'var(--fernly-accent-soft)',
                  borderColor: 'var(--fernly-accent)',
                  color: 'var(--fernly-accent-text)',
                }}
              >
                <span>{categoryFilter}</span>
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          {loading ? (
            <div className="h-[280px] flex items-center justify-center text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
              <Loader2 className="w-5 h-5 animate-spin mr-2" />
              Loading breakdown...
            </div>
          ) : breakdownSeries.length === 0 ? (
            <div className="h-[280px] flex flex-col items-center justify-center text-center text-xs gap-2" style={{ color: 'var(--fernly-text-muted)' }}>
              <PieChartIcon className="w-8 h-8 opacity-40" />
              <span>No expenses logged for this period yet.</span>
            </div>
          ) : (
            <div className="flex-1 flex flex-col gap-3">
              <div className="h-[195px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={breakdownSeries}
                      dataKey="amount"
                      nameKey="category"
                      cx="50%"
                      cy="50%"
                      innerRadius={54}
                      outerRadius={82}
                      paddingAngle={2}
                      onClick={(entry) => {
                        if (entry?.category) handleToggleCategorySlice(String(entry.category));
                      }}
                      className="cursor-pointer outline-none"
                    >
                      {breakdownSeries.map((entry, idx) => {
                        const isSelected = categoryFilter === entry.category;
                        const isDimmed = categoryFilter !== 'ALL' && !isSelected;
                        const fill = categoryColorMap.get(entry.category) || CHART_PALETTE[idx % CHART_PALETTE.length];
                        return (
                          <Cell
                            key={entry.category}
                            fill={fill}
                            fillOpacity={isDimmed ? 0.3 : 1}
                            stroke={isSelected ? 'var(--fernly-text)' : 'var(--fernly-surface)'}
                            strokeWidth={isSelected ? 2 : 1.5}
                          />
                        );
                      })}
                    </Pie>
                    <Tooltip
                      formatter={(value: number, name: string) => [formatInr(Number(value) || 0), name]}
                      contentStyle={{
                        backgroundColor: 'var(--fernly-surface)',
                        borderColor: 'var(--fernly-border)',
                        borderRadius: '14px',
                        fontSize: '12px',
                        color: 'var(--fernly-text)',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {breakdownSeries.map((item, idx) => {
                  const color = categoryColorMap.get(item.category) || CHART_PALETTE[idx % CHART_PALETTE.length];
                  const active = categoryFilter === item.category;
                  return (
                    <button
                      key={item.category}
                      type="button"
                      onClick={() => handleToggleCategorySlice(item.category)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-semibold transition-opacity cursor-pointer"
                      style={{
                        backgroundColor: active ? 'var(--fernly-accent-soft)' : 'var(--fernly-canvas)',
                        borderColor: active ? 'var(--fernly-accent)' : 'var(--fernly-border)',
                        opacity: categoryFilter !== 'ALL' && !active ? 0.55 : 1,
                      }}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: color }}
                      />
                      <span>{item.category}</span>
                      <span className="tabular-nums" style={{ color: 'var(--fernly-text-muted)' }}>
                        {item.percentage.toFixed(0)}%
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* E. Expense Ledger Table & Filters */}
      <div
        className="rounded-3xl border overflow-hidden shadow-2xs"
        style={{
          backgroundColor: 'var(--fernly-surface)',
          borderColor: 'var(--fernly-border)',
        }}
      >
        <div
          className="p-5 border-b flex flex-col lg:flex-row lg:items-center justify-between gap-3"
          style={{ borderColor: 'var(--fernly-border)' }}
        >
          <div className="flex items-center gap-2.5">
            <h2 className="text-base font-bold">Expense Ledger</h2>
            <span
              className="px-2.5 py-0.5 rounded-full text-[11px] font-bold tabular-nums"
              style={{
                backgroundColor: 'var(--fernly-canvas)',
                color: 'var(--fernly-text-muted)',
              }}
            >
              {filteredExpenses.length} / {expenses.length}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:flex-none sm:w-56">
              <Search
                className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                style={{ color: 'var(--fernly-text-muted)' }}
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search title, notes..."
                className="w-full pl-8 pr-3 py-2 rounded-xl border text-xs focus:outline-none"
                style={{
                  backgroundColor: 'var(--fernly-canvas)',
                  borderColor: 'var(--fernly-border)',
                  color: 'var(--fernly-text)',
                }}
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border text-xs font-semibold focus:outline-none"
              style={{
                backgroundColor: 'var(--fernly-canvas)',
                borderColor: 'var(--fernly-border)',
                color: 'var(--fernly-text)',
              }}
              aria-label="Filter by category"
            >
              <option value="ALL">All Categories</option>
              {allCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <select
              value={paymentModeFilter}
              onChange={(e) => setPaymentModeFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border text-xs font-semibold focus:outline-none"
              style={{
                backgroundColor: 'var(--fernly-canvas)',
                borderColor: 'var(--fernly-border)',
                color: 'var(--fernly-text)',
              }}
              aria-label="Filter by payment mode"
            >
              <option value="ALL">All Modes</option>
              {PAYMENT_MODES.map((mode) => (
                <option key={mode} value={mode}>
                  {mode}
                </option>
              ))}
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer hover:opacity-85"
                style={{
                  borderColor: 'var(--fernly-border)',
                  color: 'var(--fernly-text-muted)',
                }}
              >
                <Filter className="w-3 h-3" />
                <span>Clear Filters</span>
              </button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[780px]">
            <thead>
              <tr
                className="border-b"
                style={{
                  backgroundColor: 'var(--fernly-canvas)',
                  borderColor: 'var(--fernly-border)',
                  color: 'var(--fernly-text-muted)',
                }}
              >
                <th className="py-3 px-4 font-semibold">Date</th>
                <th className="py-3 px-4 font-semibold">Category</th>
                <th className="py-3 px-4 font-semibold">Title / Notes</th>
                <th className="py-3 px-4 font-semibold">Payment Mode</th>
                <th className="py-3 px-4 font-semibold">Recurring</th>
                <th className="py-3 px-4 font-semibold">Receipt</th>
                <th className="py-3 px-4 font-semibold text-right">Amount (₹)</th>
                <th className="py-3 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--fernly-border)' }}>
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center" style={{ color: 'var(--fernly-text-muted)' }}>
                    <Loader2 className="w-5 h-5 animate-spin inline-block mr-2" />
                    Loading expense ledger...
                  </td>
                </tr>
              ) : filteredExpenses.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center space-y-2" style={{ color: 'var(--fernly-text-muted)' }}>
                    <p className="font-semibold">
                      {hasActiveFilters
                        ? 'No expenses match your current filters.'
                        : 'No expenses recorded for this period.'}
                    </p>
                    {!hasActiveFilters && (
                      <button
                        type="button"
                        onClick={openAddDrawer}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold text-white cursor-pointer"
                        style={{ backgroundColor: 'var(--fernly-accent)' }}
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add First Expense</span>
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                filteredExpenses.map((item) => {
                  const catColor = categoryColorMap.get(item.category) || CHART_PALETTE[4];
                  const hasValidReceipt = isSafeReceiptUrl(item.receiptUrl);
                  return (
                    <tr
                      key={item.id}
                      className="transition-colors hover:bg-black/[0.02] dark:hover:bg-white/[0.02]"
                    >
                      <td className="py-3.5 px-4 whitespace-nowrap tabular-nums">
                        {formatShortDate(item.expenseDate)}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border"
                          style={{
                            borderColor: `${catColor}55`,
                            backgroundColor: `${catColor}18`,
                            color: catColor,
                          }}
                        >
                          <span
                            className="w-1.5 h-1.5 rounded-full shrink-0"
                            style={{ backgroundColor: catColor }}
                          />
                          {item.category}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 max-w-[260px]">
                        <p className="font-semibold truncate">{item.title}</p>
                        {item.notes && (
                          <p
                            className="text-[11px] truncate mt-0.5"
                            style={{ color: 'var(--fernly-text-muted)' }}
                          >
                            {item.notes}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className="px-2 py-0.5 rounded-lg border text-[11px] font-medium"
                          style={{
                            backgroundColor: 'var(--fernly-canvas)',
                            borderColor: 'var(--fernly-border)',
                          }}
                        >
                          {item.paymentMode}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {item.isRecurring ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-teal-500/15 text-teal-700 dark:text-teal-300 text-[10px] font-bold">
                            <Repeat className="w-3 h-3" />
                            Monthly
                          </span>
                        ) : (
                          <span className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
                            One-time
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {hasValidReceipt && item.receiptUrl ? (
                          <a
                            href={item.receiptUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-semibold hover:opacity-85"
                            style={{
                              borderColor: 'var(--fernly-border)',
                              color: 'var(--fernly-accent-text)',
                            }}
                          >
                            <FileText className="w-3 h-3" />
                            <span>View</span>
                            <ExternalLink className="w-2.5 h-2.5" />
                          </a>
                        ) : (
                          <span className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
                            —
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right font-bold tabular-nums whitespace-nowrap">
                        {formatInr(item.amount)}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        {confirmDeleteId === item.id ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleDeleteExpense(item.id)}
                              disabled={deletingId === item.id}
                              className="px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer disabled:opacity-60"
                            >
                              {deletingId === item.id ? '...' : 'Confirm'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer"
                              style={{ borderColor: 'var(--fernly-border)' }}
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditDrawer(item)}
                              className="p-1.5 rounded-lg border hover:opacity-85 cursor-pointer"
                              style={{ borderColor: 'var(--fernly-border)' }}
                              title="Edit expense"
                              aria-label="Edit expense"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(item.id)}
                              className="p-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 cursor-pointer"
                              title="Delete expense"
                              aria-label="Delete expense"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* F. Slide-Over Add / Edit Expense Drawer (portaled to body above sticky header/sidebar) */}
      {drawerOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={(e) => {
              if (e.target === e.currentTarget && !saving && !uploadingReceipt) {
                setDrawerOpen(false);
              }
            }}
            className="fixed inset-0 z-[999] bg-black/55 backdrop-blur-xs flex justify-end"
            role="dialog"
            aria-modal="true"
            aria-label={editingExpense ? 'Edit Expense' : 'Add Expense'}
          >
          <div
            className="w-full max-w-md h-full border-l shadow-2xl flex flex-col"
            style={{
              backgroundColor: 'var(--fernly-surface)',
              borderColor: 'var(--fernly-border)',
              color: 'var(--fernly-text)',
            }}
          >
            {/* Drawer Header */}
            <div
              className="p-5 border-b flex items-center justify-between shrink-0"
              style={{ borderColor: 'var(--fernly-border)' }}
            >
              <div>
                <h2 className="text-lg font-extrabold">
                  {editingExpense ? 'Edit Expense' : 'Add Expense'}
                </h2>
                <p className="text-xs" style={{ color: 'var(--fernly-text-muted)' }}>
                  {editingExpense
                    ? 'Update ledger details or attach a receipt.'
                    : 'Record an academy operating expense for P&L tracking.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                disabled={saving || uploadingReceipt}
                className="p-2 rounded-full hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer disabled:opacity-50"
                aria-label="Close drawer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Drawer Body */}
            <form
              id="expense-drawer-form"
              onSubmit={handleSaveExpense}
              className="flex-1 overflow-y-auto p-5 space-y-4 text-xs"
            >
              {formError && (
                <div className="p-3 rounded-xl border border-rose-500/35 bg-rose-500/10 text-rose-600 dark:text-rose-300 font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div>
                <label className="font-semibold block mb-1.5" htmlFor="exp-title">
                  Title *
                </label>
                <input
                  id="exp-title"
                  type="text"
                  required
                  maxLength={140}
                  value={form.title}
                  onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                  placeholder="e.g. Monthly Classroom Rent"
                  className="w-full px-3.5 py-2.5 rounded-xl border focus:outline-none"
                  style={{
                    backgroundColor: 'var(--fernly-canvas)',
                    borderColor: 'var(--fernly-border)',
                  }}
                />
              </div>

              <div>
                <label className="font-semibold block mb-1.5" htmlFor="exp-category">
                  Category *
                </label>
                <select
                  id="exp-category"
                  value={form.categorySelect}
                  onChange={(e) => setForm((p) => ({ ...p, categorySelect: e.target.value }))}
                  className="w-full px-3.5 py-2.5 rounded-xl border focus:outline-none"
                  style={{
                    backgroundColor: 'var(--fernly-canvas)',
                    borderColor: 'var(--fernly-border)',
                  }}
                >
                  {allCategories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                  <option value={CUSTOM_CATEGORY_SENTINEL}>+ Custom Category...</option>
                </select>
                {form.categorySelect === CUSTOM_CATEGORY_SENTINEL && (
                  <input
                    type="text"
                    required
                    maxLength={60}
                    value={form.customCategory}
                    onChange={(e) => setForm((p) => ({ ...p, customCategory: e.target.value }))}
                    placeholder="Type custom category name"
                    className="w-full mt-2 px-3.5 py-2.5 rounded-xl border focus:outline-none"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                    }}
                  />
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold block mb-1.5" htmlFor="exp-amount">
                    Amount (₹) *
                  </label>
                  <input
                    id="exp-amount"
                    type="number"
                    required
                    min="0.01"
                    step="0.01"
                    value={form.amount}
                    onChange={(e) => setForm((p) => ({ ...p, amount: e.target.value }))}
                    placeholder="0.00"
                    className="w-full px-3.5 py-2.5 rounded-xl border focus:outline-none tabular-nums"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                    }}
                  />
                </div>
                <div>
                  <label className="font-semibold block mb-1.5" htmlFor="exp-date">
                    Date *
                  </label>
                  <input
                    id="exp-date"
                    type="date"
                    required
                    value={form.expenseDate}
                    onChange={(e) => setForm((p) => ({ ...p, expenseDate: e.target.value }))}
                    className="w-full px-3.5 py-2.5 rounded-xl border focus:outline-none tabular-nums"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                    }}
                  />
                </div>
              </div>

              <div>
                <span className="font-semibold block mb-1.5">Payment Mode *</span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {PAYMENT_MODES.map((mode) => {
                    const active = form.paymentMode === mode;
                    return (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setForm((p) => ({ ...p, paymentMode: mode }))}
                        className="px-2.5 py-2 rounded-xl border text-[11px] font-bold transition-colors cursor-pointer"
                        style={
                          active
                            ? {
                                backgroundColor: 'var(--fernly-accent-soft)',
                                borderColor: 'var(--fernly-accent)',
                                color: 'var(--fernly-accent-text)',
                              }
                            : {
                                backgroundColor: 'var(--fernly-canvas)',
                                borderColor: 'var(--fernly-border)',
                                color: 'var(--fernly-text-muted)',
                              }
                        }
                      >
                        {mode}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Recurring Toggle */}
              <div
                className="rounded-2xl border p-3.5 flex items-center justify-between gap-3"
                style={{
                  backgroundColor: 'var(--fernly-canvas)',
                  borderColor: 'var(--fernly-border)',
                }}
              >
                <div className="min-w-0">
                  <p className="font-semibold flex items-center gap-1.5">
                    <Repeat className="w-3.5 h-3.5" style={{ color: 'var(--fernly-accent-text)' }} />
                    <span>Mark as Recurring Monthly Expense</span>
                  </p>
                  <p className="text-[11px] mt-0.5" style={{ color: 'var(--fernly-text-muted)' }}>
                    Enables 1-click import at the start of future months.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={form.isRecurring}
                  onClick={() => setForm((p) => ({ ...p, isRecurring: !p.isRecurring }))}
                  className="w-10 h-5 rounded-full p-0.5 transition-colors inline-flex items-center shrink-0 cursor-pointer"
                  style={{
                    backgroundColor: form.isRecurring ? 'var(--fernly-accent)' : 'var(--fernly-border)',
                  }}
                >
                  <span
                    className={`w-4 h-4 rounded-full bg-white shadow transition-transform ${
                      form.isRecurring ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {/* Receipt URL + Upload */}
              <div className="space-y-2">
                <label className="font-semibold block" htmlFor="exp-receipt-url">
                  Receipt / Bill (Optional)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="exp-receipt-url"
                    type="text"
                    value={form.receiptUrl}
                    onChange={(e) => setForm((p) => ({ ...p, receiptUrl: e.target.value }))}
                    placeholder="https://... or upload below"
                    className="flex-1 min-w-0 px-3 py-2.5 rounded-xl border focus:outline-none text-[11px]"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                    }}
                  />
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept={ALLOWED_RECEIPT_ACCEPT}
                    onChange={handleReceiptFileChange}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploadingReceipt}
                    className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl border font-bold shrink-0 cursor-pointer hover:opacity-90 disabled:opacity-60"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                    }}
                  >
                    {uploadingReceipt ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5" />
                    )}
                    <span>{uploadingReceipt ? 'Uploading...' : 'Upload'}</span>
                  </button>
                </div>
                <p className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
                  Supports PNG, JPG, WEBP, or PDF up to 5 MB.
                </p>
              </div>

              <div>
                <label className="font-semibold block mb-1.5" htmlFor="exp-notes">
                  Notes (Optional)
                </label>
                <textarea
                  id="exp-notes"
                  rows={3}
                  maxLength={600}
                  value={form.notes}
                  onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                  placeholder="Vendor name, invoice number, or extra remarks..."
                  className="w-full px-3.5 py-2.5 rounded-xl border focus:outline-none resize-none"
                  style={{
                    backgroundColor: 'var(--fernly-canvas)',
                    borderColor: 'var(--fernly-border)',
                  }}
                />
              </div>
            </form>

            {/* Drawer Footer */}
            <div
              className="p-4 border-t flex items-center justify-end gap-2 shrink-0"
              style={{ borderColor: 'var(--fernly-border)' }}
            >
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                disabled={saving || uploadingReceipt}
                className="px-4 py-2 rounded-full border text-xs font-semibold cursor-pointer disabled:opacity-50"
                style={{ borderColor: 'var(--fernly-border)' }}
              >
                Cancel
              </button>
              <button
                type="submit"
                form="expense-drawer-form"
                disabled={saving || uploadingReceipt}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full text-xs font-bold text-white cursor-pointer hover:opacity-95 disabled:opacity-60"
                style={{ backgroundColor: 'var(--fernly-accent)' }}
              >
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>
                  {saving
                    ? 'Saving...'
                    : editingExpense
                      ? 'Save Changes'
                      : 'Add Expense'}
                </span>
              </button>
            </div>
          </div>
        </div>,
          document.body
        )}
    </div>
  );
}
