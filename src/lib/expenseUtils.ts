export const DEFAULT_EXPENSE_CATEGORIES = [
  'Rent & Lease',
  'Salaries & Payouts',
  'Electricity & Utilities',
  'Marketing & Ads',
  'Operations & Supplies',
  'Software & Subscriptions',
  'Miscellaneous',
] as const;

export const PAYMENT_MODES = ['UPI', 'Cash', 'Bank Transfer', 'Card'] as const;

export type ExpensePaymentMode = (typeof PAYMENT_MODES)[number];

export type ExpenseRangeKey =
  | 'this_month'
  | 'last_month'
  | 'last_6_months'
  | 'fy'
  | 'custom';

export interface AcademyExpenseRecord {
  id: string;
  academyId: string;
  category: string;
  title: string;
  amount: number;
  expenseDate: string; // YYYY-MM-DD
  billingMonth: string; // YYYY-MM
  paymentMode: ExpensePaymentMode;
  isRecurring: boolean;
  receiptUrl: string | null;
  notes: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ProfitSummaryMetrics {
  totalFeesCollected: number;
  totalExpenses: number;
  netProfit: number;
  profitMarginPct: number;
}

export interface MonthlyTrendPoint {
  month: string; // YYYY-MM
  label: string; // e.g. 'Dec 2026'
  feesCollected: number;
  expenses: number;
  netProfit: number;
}

export interface CategoryBreakdownItem {
  category: string;
  amount: number;
  percentage: number;
  count: number;
}

export interface RecurringImportPreviewItem {
  id: string;
  title: string;
  category: string;
  amount: number;
  paymentMode: ExpensePaymentMode;
  expenseDate: string;
}

export interface RecurringImportPreview {
  prevMonth: string;
  count: number;
  totalAmount: number;
  items: RecurringImportPreviewItem[];
}

export interface ExpenseApiResponse {
  range: ExpenseRangeKey;
  selectedMonth: string;
  months: string[];
  periodLabel: string;
  summary: ProfitSummaryMetrics;
  previousSummary: ProfitSummaryMetrics;
  netProfitDeltaPct: number | null;
  trend6Months: MonthlyTrendPoint[];
  categoryBreakdown: CategoryBreakdownItem[];
  customCategories: string[];
  expenses: AcademyExpenseRecord[];
  recurringImportPreview: RecurringImportPreview | null;
}

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const DATE_RE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

const SHORT_MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

const LONG_MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
});

export function formatInr(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return inrFormatter.format(safe);
}

export function isValidBillingMonth(ym?: string | null): ym is string {
  return typeof ym === 'string' && MONTH_RE.test(ym.trim());
}

export function isValidExpenseDate(dateStr?: string | null): dateStr is string {
  if (typeof dateStr !== 'string') return false;
  const trimmed = dateStr.trim();
  if (!DATE_RE.test(trimmed)) return false;
  const [y, m, d] = trimmed.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function getCurrentIstMonth(): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(new Date());
  const year = parts.find((p) => p.type === 'year')?.value;
  const month = parts.find((p) => p.type === 'month')?.value;
  if (year && month && MONTH_RE.test(`${year}-${month}`)) {
    return `${year}-${month}`;
  }
  const now = new Date();
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function getCurrentIstDate(): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const year = parts.find((p) => p.type === 'year')?.value;
  const month = parts.find((p) => p.type === 'month')?.value;
  const day = parts.find((p) => p.type === 'day')?.value;
  if (year && month && day) {
    return `${year}-${month}-${day}`;
  }
  return new Date().toISOString().slice(0, 10);
}

export function shiftMonth(ym: string, delta: number): string {
  const base = isValidBillingMonth(ym) ? ym.trim() : getCurrentIstMonth();
  const [year, month] = base.split('-').map(Number);
  const total = year * 12 + (month - 1) + Math.trunc(delta);
  const nextYear = Math.floor(total / 12);
  const nextMonth = (total % 12 + 12) % 12 + 1;
  return `${nextYear}-${String(nextMonth).padStart(2, '0')}`;
}

export function getPreviousMonth(ym: string): string {
  return shiftMonth(ym, -1);
}

/**
 * Returns sorted ascending YYYY-MM billing months for the requested range.
 * Indian Financial Year runs April (04) through March (03).
 */
export function getMonthsForRange(
  range: ExpenseRangeKey,
  selectedMonth: string
): string[] {
  const anchor = isValidBillingMonth(selectedMonth)
    ? selectedMonth.trim()
    : getCurrentIstMonth();

  switch (range) {
    case 'this_month':
    case 'custom':
      return [anchor];
    case 'last_month':
      return [getPreviousMonth(anchor)];
    case 'last_6_months': {
      const months: string[] = [];
      for (let i = -5; i <= 0; i += 1) {
        months.push(shiftMonth(anchor, i));
      }
      return months;
    }
    case 'fy': {
      const [year, month] = anchor.split('-').map(Number);
      const fyStartYear = month >= 4 ? year : year - 1;
      const months: string[] = [];
      for (let i = 0; i < 12; i += 1) {
        months.push(shiftMonth(`${fyStartYear}-04`, i));
      }
      return months;
    }
    default:
      return [anchor];
  }
}

export function formatMonthLabel(
  ym: string,
  style: 'short' | 'long' = 'short'
): string {
  if (!isValidBillingMonth(ym)) return ym;
  const [year, month] = ym.trim().split('-').map(Number);
  const name =
    style === 'long'
      ? LONG_MONTH_NAMES[month - 1]
      : SHORT_MONTH_NAMES[month - 1];
  return `${name} ${year}`;
}

export function formatPeriodLabel(
  range: ExpenseRangeKey,
  months: string[]
): string {
  if (months.length === 0) return '';
  if (months.length === 1) return formatMonthLabel(months[0], 'long');
  if (range === 'fy') {
    const startYear = months[0].slice(0, 4);
    const endYearShort = months[months.length - 1].slice(2, 4);
    return `FY ${startYear}-${endYearShort}`;
  }
  return `${formatMonthLabel(months[0], 'short')} - ${formatMonthLabel(months[months.length - 1], 'short')}`;
}

export function clampDateToMonth(
  sourceDate: string,
  targetMonth: string
): string {
  const safeTarget = isValidBillingMonth(targetMonth)
    ? targetMonth.trim()
    : getCurrentIstMonth();
  const [targetYear, targetMonthNum] = safeTarget.split('-').map(Number);
  const maxDay = new Date(Date.UTC(targetYear, targetMonthNum, 0)).getUTCDate();

  let sourceDay = 1;
  if (typeof sourceDate === 'string' && /^\d{4}-\d{2}-\d{2}/.test(sourceDate.trim())) {
    const parsedDay = Number(sourceDate.trim().slice(8, 10));
    if (Number.isFinite(parsedDay) && parsedDay >= 1) {
      sourceDay = parsedDay;
    }
  }
  const clampedDay = Math.min(sourceDay, maxDay);
  return `${targetYear}-${String(targetMonthNum).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}

function escapeCsvCell(value: string | number | boolean | null | undefined, isNumeric = false): string {
  if (value === null || value === undefined) return '';
  let str = String(value);
  // Neutralize spreadsheet formula injection on text cells
  if (!isNumeric && str.length > 0 && /^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export interface BuildMonthlyPnlCsvInput {
  academyName: string;
  periodLabel: string;
  summary: ProfitSummaryMetrics;
  expenses: AcademyExpenseRecord[];
}

export function buildMonthlyPnlCsv({
  academyName,
  periodLabel,
  summary,
  expenses,
}: BuildMonthlyPnlCsvInput): string {
  const lines: string[] = [];

  lines.push(
    [escapeCsvCell('Academy'), escapeCsvCell(academyName || 'Coaching Center')].join(',')
  );
  lines.push([escapeCsvCell('Period'), escapeCsvCell(periodLabel)].join(','));
  lines.push(['Metric', 'Value'].join(','));
  lines.push(
    [escapeCsvCell('Fees Collected'), escapeCsvCell(summary.totalFeesCollected.toFixed(2), true)].join(',')
  );
  lines.push(
    [escapeCsvCell('Total Expenses'), escapeCsvCell(summary.totalExpenses.toFixed(2), true)].join(',')
  );
  lines.push(
    [escapeCsvCell('Net Profit'), escapeCsvCell(summary.netProfit.toFixed(2), true)].join(',')
  );
  lines.push(
    [escapeCsvCell('Profit Margin %'), escapeCsvCell(`${summary.profitMarginPct.toFixed(2)}%`)].join(',')
  );

  // Blank separator row before itemized ledger
  lines.push('');

  lines.push(
    [
      'Date',
      'Billing Month',
      'Category',
      'Title',
      'Payment Mode',
      'Amount (INR)',
      'Recurring',
      'Receipt URL',
      'Notes',
    ].join(',')
  );

  for (const exp of expenses) {
    lines.push(
      [
        escapeCsvCell(exp.expenseDate),
        escapeCsvCell(exp.billingMonth),
        escapeCsvCell(exp.category),
        escapeCsvCell(exp.title),
        escapeCsvCell(exp.paymentMode),
        escapeCsvCell(Number(exp.amount || 0).toFixed(2), true),
        escapeCsvCell(exp.isRecurring ? 'Yes' : 'No'),
        escapeCsvCell(exp.receiptUrl || ''),
        escapeCsvCell(exp.notes || ''),
      ].join(',')
    );
  }

  return lines.join('\r\n');
}
