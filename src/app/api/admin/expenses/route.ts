import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/security/session';
import { resolveSessionAcademyId } from '@/lib/tenantContext';
import { isSupabaseServerConfigured, supabaseServer } from '@/lib/supabaseServer';
import { safeErrorResponse } from '@/lib/security/errorHandler';
import {
  DEFAULT_EXPENSE_CATEGORIES,
  PAYMENT_MODES,
  formatMonthLabel,
  formatPeriodLabel,
  getCurrentIstDate,
  getCurrentIstMonth,
  getMonthsForRange,
  getPreviousMonth,
  isValidBillingMonth,
  isValidExpenseDate,
  shiftMonth,
  type AcademyExpenseRecord,
  type CategoryBreakdownItem,
  type ExpenseApiResponse,
  type ExpensePaymentMode,
  type ExpenseRangeKey,
  type MonthlyTrendPoint,
  type ProfitSummaryMetrics,
  type RecurringImportPreview,
} from '@/lib/expenseUtils';

export const dynamic = 'force-dynamic';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VALID_RANGES = new Set<ExpenseRangeKey>([
  'this_month',
  'last_month',
  'last_6_months',
  'fy',
  'custom',
]);
const VALID_PAYMENT_MODES = new Set<string>(PAYMENT_MODES);
const DEFAULT_CATEGORIES_LOWER = new Set<string>(
  DEFAULT_EXPENSE_CATEGORIES.map((c) => c.toLowerCase())
);
const MAX_AMOUNT = 9_999_999_999.99;

interface ExpenseDbRow {
  id: string;
  academy_id: string;
  category: string;
  title: string;
  amount: number | string;
  expense_date: string;
  billing_month: string;
  payment_mode: string;
  is_recurring: boolean;
  receipt_url: string | null;
  notes: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

interface ProfitRpcRow {
  total_fees_collected: number | string | null;
  total_expenses: number | string | null;
  net_profit: number | string | null;
  profit_margin_pct: number | string | null;
}

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

function isSafeReceiptUrl(raw: string): boolean {
  if (!raw) return true;
  if (raw.startsWith('//')) return false;
  return (
    raw.startsWith('https://') ||
    raw.startsWith('http://') ||
    raw.startsWith('/')
  );
}

function mapExpenseRow(row: ExpenseDbRow): AcademyExpenseRecord {
  const mode = VALID_PAYMENT_MODES.has(row.payment_mode)
    ? (row.payment_mode as ExpensePaymentMode)
    : 'UPI';
  return {
    id: row.id,
    academyId: row.academy_id,
    category: row.category,
    title: row.title,
    amount: round2(Number(row.amount ?? 0)),
    expenseDate: row.expense_date,
    billingMonth: row.billing_month,
    paymentMode: mode,
    isRecurring: Boolean(row.is_recurring),
    receiptUrl: row.receipt_url ?? null,
    notes: row.notes ?? null,
    createdBy: row.created_by ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function recurringKey(title: string, category: string): string {
  return `${title.trim().toLowerCase()}\0${category.trim().toLowerCase()}`;
}

async function fetchMonthSummary(
  academyId: string,
  billingMonth: string
): Promise<ProfitSummaryMetrics> {
  const { data, error } = await supabaseServer.rpc('get_monthly_profit_summary', {
    p_academy_id: academyId,
    p_billing_month: billingMonth,
  });
  if (error) {
    throw error;
  }
  const row = (Array.isArray(data) ? data[0] : data) as ProfitRpcRow | undefined;
  return {
    totalFeesCollected: round2(Number(row?.total_fees_collected ?? 0)),
    totalExpenses: round2(Number(row?.total_expenses ?? 0)),
    netProfit: round2(Number(row?.net_profit ?? 0)),
    profitMarginPct: round2(Number(row?.profit_margin_pct ?? 0)),
  };
}

function aggregateSummaries(
  months: string[],
  byMonth: Map<string, ProfitSummaryMetrics>
): ProfitSummaryMetrics {
  let fees = 0;
  let expenses = 0;
  for (const m of months) {
    const s = byMonth.get(m);
    if (s) {
      fees += s.totalFeesCollected;
      expenses += s.totalExpenses;
    }
  }
  fees = round2(fees);
  expenses = round2(expenses);
  const netProfit = round2(fees - expenses);
  const profitMarginPct = fees > 0 ? round2((netProfit / fees) * 100) : 0;
  return {
    totalFeesCollected: fees,
    totalExpenses: expenses,
    netProfit,
    profitMarginPct,
  };
}

function requireAdminSession(req: NextRequest) {
  const session = getSessionFromRequest(req);
  if (!session) {
    return {
      error: NextResponse.json({ error: 'Authentication required' }, { status: 401 }),
    };
  }
  if (session.role !== 'admin') {
    return {
      error: NextResponse.json(
        { error: 'Forbidden: administrator access required' },
        { status: 403 }
      ),
    };
  }
  return { session, academyId: resolveSessionAcademyId(session) };
}

export async function GET(req: NextRequest) {
  const auth = requireAdminSession(req);
  if (auth.error) return auth.error;
  if (!isSupabaseServerConfigured) {
    return NextResponse.json(
      { error: 'Supabase is not configured.' },
      { status: 503 }
    );
  }

  try {
    const params = req.nextUrl.searchParams;
    const rawRange = (params.get('range') || 'this_month').trim();
    const range: ExpenseRangeKey = VALID_RANGES.has(rawRange as ExpenseRangeKey)
      ? (rawRange as ExpenseRangeKey)
      : 'this_month';

    const rawMonth = (params.get('month') || '').trim();
    const anchorMonth = isValidBillingMonth(rawMonth)
      ? rawMonth
      : getCurrentIstMonth();

    const categoryFilter = (params.get('category') || '').trim();
    const paymentModeFilter = (params.get('paymentMode') || '').trim();
    const queryFilter = (params.get('q') || '').trim().toLowerCase();

    const months = getMonthsForRange(range, anchorMonth);
    const isSingleMonth =
      range === 'this_month' || range === 'last_month' || range === 'custom';
    const selectedMonth = range === 'fy' ? anchorMonth : months[months.length - 1];

    // Previous comparison month (for single-month views, prior month; for multi-month views, prior month of selectedMonth)
    const comparisonPrevMonth = isSingleMonth
      ? getPreviousMonth(months[0])
      : getPreviousMonth(selectedMonth);

    // 6-month trend ending at selectedMonth
    const trendMonths: string[] = [];
    for (let i = -5; i <= 0; i += 1) {
      trendMonths.push(shiftMonth(selectedMonth, i));
    }

    // Fetch each unique month summary via RPC only once
    const uniqueMonths = Array.from(
      new Set<string>([...months, ...trendMonths, comparisonPrevMonth, selectedMonth])
    );

    const summaryEntries = await Promise.all(
      uniqueMonths.map(async (m) => [m, await fetchMonthSummary(auth.academyId, m)] as const)
    );
    const summaryByMonth = new Map<string, ProfitSummaryMetrics>(summaryEntries);

    const summary = aggregateSummaries(months, summaryByMonth);
    const previousSummary = summaryByMonth.get(comparisonPrevMonth) ?? {
      totalFeesCollected: 0,
      totalExpenses: 0,
      netProfit: 0,
      profitMarginPct: 0,
    };

    // MoM % delta: for single-month views compare summary vs previous month;
    // for multi-month views compare selectedMonth vs its previous month so units match.
    const currentMomProfit = isSingleMonth
      ? summary.netProfit
      : (summaryByMonth.get(selectedMonth)?.netProfit ?? 0);
    const netProfitDeltaPct =
      previousSummary.netProfit !== 0
        ? round2(
            ((currentMomProfit - previousSummary.netProfit) /
              Math.abs(previousSummary.netProfit)) *
              100
          )
        : null;

    const trend6Months: MonthlyTrendPoint[] = trendMonths.map((m) => {
      const s = summaryByMonth.get(m);
      return {
        month: m,
        label: formatMonthLabel(m, 'short'),
        feesCollected: s?.totalFeesCollected ?? 0,
        expenses: s?.totalExpenses ?? 0,
        netProfit: s?.netProfit ?? 0,
      };
    });

    // Fetch range expenses and all distinct custom categories in parallel
    const [rangeExpensesRes, allCategoriesRes] = await Promise.all([
      supabaseServer
        .from('academy_expenses')
        .select('*')
        .eq('academy_id', auth.academyId)
        .in('billing_month', months)
        .order('expense_date', { ascending: false })
        .order('created_at', { ascending: false }),
      supabaseServer
        .from('academy_expenses')
        .select('category')
        .eq('academy_id', auth.academyId),
    ]);

    if (rangeExpensesRes.error) {
      throw rangeExpensesRes.error;
    }
    if (allCategoriesRes.error) {
      throw allCategoriesRes.error;
    }

    const allRangeExpenses = ((rangeExpensesRes.data || []) as ExpenseDbRow[]).map(
      mapExpenseRow
    );

    // Build category breakdown across ALL unfiltered range expenses
    const breakdownMap = new Map<string, { amount: number; count: number }>();
    let totalRangeExpenseAmount = 0;
    for (const exp of allRangeExpenses) {
      totalRangeExpenseAmount += exp.amount;
      const existing = breakdownMap.get(exp.category);
      if (existing) {
        existing.amount += exp.amount;
        existing.count += 1;
      } else {
        breakdownMap.set(exp.category, { amount: exp.amount, count: 1 });
      }
    }
    const categoryBreakdown: CategoryBreakdownItem[] = Array.from(
      breakdownMap.entries()
    )
      .map(([category, info]) => ({
        category,
        amount: round2(info.amount),
        percentage:
          totalRangeExpenseAmount > 0
            ? round2((info.amount / totalRangeExpenseAmount) * 100)
            : 0,
        count: info.count,
      }))
      .sort((a, b) => b.amount - a.amount);

    // Extract non-default custom categories present in DB for this academy
    const customCategorySet = new Map<string, string>();
    for (const row of (allCategoriesRes.data || []) as Array<{ category: string }>) {
      const cat = typeof row.category === 'string' ? row.category.trim() : '';
      if (!cat) continue;
      const lower = cat.toLowerCase();
      if (!DEFAULT_CATEGORIES_LOWER.has(lower) && !customCategorySet.has(lower)) {
        customCategorySet.set(lower, cat);
      }
    }
    const customCategories = Array.from(customCategorySet.values()).sort((a, b) =>
      a.localeCompare(b)
    );

    // Apply filters to ledger expenses only
    const filteredExpenses = allRangeExpenses.filter((exp) => {
      if (categoryFilter && exp.category.toLowerCase() !== categoryFilter.toLowerCase()) {
        return false;
      }
      if (
        paymentModeFilter &&
        exp.paymentMode.toLowerCase() !== paymentModeFilter.toLowerCase()
      ) {
        return false;
      }
      if (queryFilter) {
        const haystack = [exp.title, exp.notes || '', exp.category, exp.paymentMode]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(queryFilter)) return false;
      }
      return true;
    });

    // Check recurring import preview for single-month views
    let recurringImportPreview: RecurringImportPreview | null = null;
    if (isSingleMonth) {
      const targetMonth = months[0];
      const prevMonth = getPreviousMonth(targetMonth);
      const { data: prevRecurringData, error: prevErr } = await supabaseServer
        .from('academy_expenses')
        .select('id, title, category, amount, payment_mode, expense_date')
        .eq('academy_id', auth.academyId)
        .eq('billing_month', prevMonth)
        .eq('is_recurring', true)
        .order('expense_date', { ascending: true });

      if (prevErr) {
        throw prevErr;
      }

      const existingKeys = new Set<string>();
      for (const exp of allRangeExpenses) {
        existingKeys.add(recurringKey(exp.title, exp.category));
      }

      const missingItems = (
        (prevRecurringData || []) as Array<{
          id: string;
          title: string;
          category: string;
          amount: number | string;
          payment_mode: string;
          expense_date: string;
        }>
      )
        .filter((row) => !existingKeys.has(recurringKey(row.title, row.category)))
        .map((row) => ({
          id: row.id,
          title: row.title,
          category: row.category,
          amount: round2(Number(row.amount ?? 0)),
          paymentMode: VALID_PAYMENT_MODES.has(row.payment_mode)
            ? (row.payment_mode as ExpensePaymentMode)
            : 'UPI',
          expenseDate: row.expense_date,
        }));

      recurringImportPreview = {
        prevMonth,
        count: missingItems.length,
        totalAmount: round2(missingItems.reduce((acc, item) => acc + item.amount, 0)),
        items: missingItems,
      };
    }

    const payload: ExpenseApiResponse = {
      range,
      selectedMonth,
      months,
      periodLabel: formatPeriodLabel(range, months),
      summary,
      previousSummary,
      netProfitDeltaPct,
      trend6Months,
      categoryBreakdown,
      customCategories,
      expenses: filteredExpenses,
      recurringImportPreview,
    };

    return NextResponse.json(payload, {
      headers: { 'Cache-Control': 'no-store, max-age=0' },
    });
  } catch (err) {
    return safeErrorResponse(err, 'Failed to load expenses and profit summary');
  }
}

export async function POST(req: NextRequest) {
  const auth = requireAdminSession(req);
  if (auth.error) return auth.error;
  if (!isSupabaseServerConfigured) {
    return NextResponse.json(
      { error: 'Supabase is not configured.' },
      { status: 503 }
    );
  }

  try {
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
    }

    const title = typeof body.title === 'string' ? body.title.trim() : '';
    if (!title || title.length > 160) {
      return NextResponse.json(
        { error: 'Title is required and must be 160 characters or fewer.' },
        { status: 400 }
      );
    }

    const category = typeof body.category === 'string' ? body.category.trim() : '';
    if (!category || category.length > 80) {
      return NextResponse.json(
        { error: 'Category is required and must be 80 characters or fewer.' },
        { status: 400 }
      );
    }

    const rawAmount = typeof body.amount === 'string' ? Number(body.amount) : body.amount;
    if (
      typeof rawAmount !== 'number' ||
      !Number.isFinite(rawAmount) ||
      rawAmount < 0 ||
      rawAmount > MAX_AMOUNT
    ) {
      return NextResponse.json(
        { error: 'Amount must be a valid non-negative number.' },
        { status: 400 }
      );
    }
    const amount = round2(rawAmount);

    const rawDate =
      typeof body.expenseDate === 'string' && body.expenseDate.trim()
        ? body.expenseDate.trim()
        : getCurrentIstDate();
    if (!isValidExpenseDate(rawDate)) {
      return NextResponse.json(
        { error: 'Expense date must be a valid YYYY-MM-DD date.' },
        { status: 400 }
      );
    }

    const paymentMode =
      typeof body.paymentMode === 'string' ? body.paymentMode.trim() : '';
    if (!VALID_PAYMENT_MODES.has(paymentMode)) {
      return NextResponse.json(
        { error: 'Payment mode must be UPI, Cash, Bank Transfer, or Card.' },
        { status: 400 }
      );
    }

    const isRecurring = Boolean(body.isRecurring);

    const rawReceiptUrl =
      typeof body.receiptUrl === 'string' ? body.receiptUrl.trim() : '';
    if (rawReceiptUrl && !isSafeReceiptUrl(rawReceiptUrl)) {
      return NextResponse.json(
        { error: 'Receipt URL must start with https://, http://, or /.' },
        { status: 400 }
      );
    }
    const receiptUrl = rawReceiptUrl ? rawReceiptUrl.slice(0, 1000) : null;

    const rawNotes = typeof body.notes === 'string' ? body.notes.trim() : '';
    const notes = rawNotes ? rawNotes.slice(0, 1000) : null;

    const { data, error } = await supabaseServer
      .from('academy_expenses')
      .insert({
        academy_id: auth.academyId,
        title,
        category,
        amount,
        expense_date: rawDate,
        payment_mode: paymentMode,
        is_recurring: isRecurring,
        receipt_url: receiptUrl,
        notes,
        created_by: auth.session.email,
      })
      .select('*')
      .single();

    if (error) {
      throw error;
    }

    return NextResponse.json(
      { expense: mapExpenseRow(data as ExpenseDbRow) },
      { status: 201 }
    );
  } catch (err) {
    return safeErrorResponse(err, 'Failed to create expense');
  }
}

export async function PATCH(req: NextRequest) {
  const auth = requireAdminSession(req);
  if (auth.error) return auth.error;
  if (!isSupabaseServerConfigured) {
    return NextResponse.json(
      { error: 'Supabase is not configured.' },
      { status: 503 }
    );
  }

  try {
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
    }

    const id = typeof body.id === 'string' ? body.id.trim() : '';
    if (!UUID_RE.test(id)) {
      return NextResponse.json({ error: 'Valid expense ID is required.' }, { status: 400 });
    }

    const updates: Record<string, unknown> = {};

    if (body.title !== undefined) {
      const title = typeof body.title === 'string' ? body.title.trim() : '';
      if (!title || title.length > 160) {
        return NextResponse.json(
          { error: 'Title is required and must be 160 characters or fewer.' },
          { status: 400 }
        );
      }
      updates.title = title;
    }

    if (body.category !== undefined) {
      const category = typeof body.category === 'string' ? body.category.trim() : '';
      if (!category || category.length > 80) {
        return NextResponse.json(
          { error: 'Category is required and must be 80 characters or fewer.' },
          { status: 400 }
        );
      }
      updates.category = category;
    }

    if (body.amount !== undefined) {
      const rawAmount =
        typeof body.amount === 'string' ? Number(body.amount) : body.amount;
      if (
        typeof rawAmount !== 'number' ||
        !Number.isFinite(rawAmount) ||
        rawAmount < 0 ||
        rawAmount > MAX_AMOUNT
      ) {
        return NextResponse.json(
          { error: 'Amount must be a valid non-negative number.' },
          { status: 400 }
        );
      }
      updates.amount = round2(rawAmount);
    }

    if (body.expenseDate !== undefined) {
      const rawDate =
        typeof body.expenseDate === 'string' ? body.expenseDate.trim() : '';
      if (!isValidExpenseDate(rawDate)) {
        return NextResponse.json(
          { error: 'Expense date must be a valid YYYY-MM-DD date.' },
          { status: 400 }
        );
      }
      updates.expense_date = rawDate;
    }

    if (body.paymentMode !== undefined) {
      const paymentMode =
        typeof body.paymentMode === 'string' ? body.paymentMode.trim() : '';
      if (!VALID_PAYMENT_MODES.has(paymentMode)) {
        return NextResponse.json(
          { error: 'Payment mode must be UPI, Cash, Bank Transfer, or Card.' },
          { status: 400 }
        );
      }
      updates.payment_mode = paymentMode;
    }

    if (body.isRecurring !== undefined) {
      updates.is_recurring = Boolean(body.isRecurring);
    }

    if (body.receiptUrl !== undefined) {
      const rawReceiptUrl =
        typeof body.receiptUrl === 'string' ? body.receiptUrl.trim() : '';
      if (rawReceiptUrl && !isSafeReceiptUrl(rawReceiptUrl)) {
        return NextResponse.json(
          { error: 'Receipt URL must start with https://, http://, or /.' },
          { status: 400 }
        );
      }
      updates.receipt_url = rawReceiptUrl ? rawReceiptUrl.slice(0, 1000) : null;
    }

    if (body.notes !== undefined) {
      const rawNotes = typeof body.notes === 'string' ? body.notes.trim() : '';
      updates.notes = rawNotes ? rawNotes.slice(0, 1000) : null;
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        { error: 'No valid fields provided for update.' },
        { status: 400 }
      );
    }

    updates.updated_at = new Date().toISOString();

    const { data, error } = await supabaseServer
      .from('academy_expenses')
      .update(updates)
      .eq('id', id)
      .eq('academy_id', auth.academyId)
      .select('*')
      .maybeSingle();

    if (error) {
      throw error;
    }
    if (!data) {
      return NextResponse.json({ error: 'Expense not found.' }, { status: 404 });
    }

    return NextResponse.json({ expense: mapExpenseRow(data as ExpenseDbRow) });
  } catch (err) {
    return safeErrorResponse(err, 'Failed to update expense');
  }
}

export async function DELETE(req: NextRequest) {
  const auth = requireAdminSession(req);
  if (auth.error) return auth.error;
  if (!isSupabaseServerConfigured) {
    return NextResponse.json(
      { error: 'Supabase is not configured.' },
      { status: 503 }
    );
  }

  try {
    const id = (req.nextUrl.searchParams.get('id') || '').trim();
    if (!UUID_RE.test(id)) {
      return NextResponse.json({ error: 'Valid expense ID is required.' }, { status: 400 });
    }

    const { data, error } = await supabaseServer
      .from('academy_expenses')
      .delete()
      .eq('id', id)
      .eq('academy_id', auth.academyId)
      .select('id')
      .maybeSingle();

    if (error) {
      throw error;
    }
    if (!data) {
      return NextResponse.json({ error: 'Expense not found.' }, { status: 404 });
    }

    return NextResponse.json({ success: true, id: data.id });
  } catch (err) {
    return safeErrorResponse(err, 'Failed to delete expense');
  }
}
