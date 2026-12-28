import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/security/session';
import { resolveSessionAcademyId } from '@/lib/tenantContext';
import { isSupabaseServerConfigured, supabaseServer } from '@/lib/supabaseServer';
import { safeErrorResponse } from '@/lib/security/errorHandler';
import {
  PAYMENT_MODES,
  clampDateToMonth,
  getPreviousMonth,
  isValidBillingMonth,
  type AcademyExpenseRecord,
  type ExpensePaymentMode,
} from '@/lib/expenseUtils';

export const dynamic = 'force-dynamic';

const VALID_PAYMENT_MODES = new Set<string>(PAYMENT_MODES);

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

function recurringKey(title: string, category: string): string {
  return `${title.trim().toLowerCase()}\0${category.trim().toLowerCase()}`;
}

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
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

export async function POST(req: NextRequest) {
  const session = getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }
  if (session.role !== 'admin') {
    return NextResponse.json(
      { error: 'Forbidden: administrator access required' },
      { status: 403 }
    );
  }
  if (!isSupabaseServerConfigured) {
    return NextResponse.json(
      { error: 'Supabase is not configured.' },
      { status: 503 }
    );
  }

  const sessionAcademyId = resolveSessionAcademyId(session);

  try {
    const body = (await req.json().catch(() => ({}))) as { targetMonth?: unknown };
    const targetMonth =
      typeof body.targetMonth === 'string' ? body.targetMonth.trim() : '';

    if (!isValidBillingMonth(targetMonth)) {
      return NextResponse.json(
        { error: 'Valid targetMonth (YYYY-MM) is required.' },
        { status: 400 }
      );
    }

    const prevMonth = getPreviousMonth(targetMonth);

    const [prevRes, existingRes] = await Promise.all([
      supabaseServer
        .from('academy_expenses')
        .select('category, title, amount, expense_date, payment_mode, notes')
        .eq('academy_id', sessionAcademyId)
        .eq('billing_month', prevMonth)
        .eq('is_recurring', true)
        .order('expense_date', { ascending: true }),
      supabaseServer
        .from('academy_expenses')
        .select('title, category')
        .eq('academy_id', sessionAcademyId)
        .eq('billing_month', targetMonth),
    ]);

    if (prevRes.error) {
      throw prevRes.error;
    }
    if (existingRes.error) {
      throw existingRes.error;
    }

    const prevRows = (prevRes.data || []) as Array<{
      category: string;
      title: string;
      amount: number | string;
      expense_date: string;
      payment_mode: string;
      notes: string | null;
    }>;

    const existingKeys = new Set<string>();
    for (const row of (existingRes.data || []) as Array<{
      title: string;
      category: string;
    }>) {
      existingKeys.add(recurringKey(row.title, row.category));
    }

    const toInsert: Array<{
      academy_id: string;
      category: string;
      title: string;
      amount: number;
      expense_date: string;
      payment_mode: ExpensePaymentMode;
      is_recurring: boolean;
      receipt_url: null;
      notes: string | null;
      created_by: string;
    }> = [];
    let skippedCount = 0;

    for (const row of prevRows) {
      const key = recurringKey(row.title, row.category);
      if (existingKeys.has(key)) {
        skippedCount += 1;
        continue;
      }
      existingKeys.add(key);

      const paymentMode = VALID_PAYMENT_MODES.has(row.payment_mode)
        ? (row.payment_mode as ExpensePaymentMode)
        : 'UPI';

      toInsert.push({
        academy_id: sessionAcademyId,
        category: row.category,
        title: row.title,
        amount: round2(Number(row.amount ?? 0)),
        expense_date: clampDateToMonth(row.expense_date, targetMonth),
        payment_mode: paymentMode,
        is_recurring: true,
        receipt_url: null,
        notes: row.notes ?? null,
        created_by: session.email,
      });
    }

    if (toInsert.length === 0) {
      return NextResponse.json({
        importedCount: 0,
        skippedCount,
        expenses: [],
      });
    }

    const { data: inserted, error: insertError } = await supabaseServer
      .from('academy_expenses')
      .insert(toInsert)
      .select('*');

    if (insertError) {
      throw insertError;
    }

    const expenses = ((inserted || []) as ExpenseDbRow[]).map(mapExpenseRow);

    return NextResponse.json({
      importedCount: expenses.length,
      skippedCount,
      expenses,
    });
  } catch (err) {
    return safeErrorResponse(err, 'Failed to import recurring expenses');
  }
}
