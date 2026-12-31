'use client';

import { useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Download,
  IndianRupee,
  Megaphone,
  TrendingUp,
  UserCheck,
} from 'lucide-react';
import { Badge } from '@/components/marketing/ui/Badge';
import { FinalCtaBanner } from '@/components/marketing/ui/FinalCtaBanner';

type MonthKey = 'dec' | 'nov' | 'oct';

const MONTHS: Record<
  MonthKey,
  {
    label: string;
    rev: number;
    exp: number;
    revSub: string;
    breakdown: { label: string; amount: number; pct: number }[];
  }
> = {
  dec: {
    label: 'December 2026',
    rev: 482500,
    exp: 194800,
    revSub: '+14.2% vs previous month',
    breakdown: [
      { label: 'Faculty Salaries', amount: 112000, pct: 57 },
      { label: 'Center Rent', amount: 48500, pct: 25 },
      { label: 'Marketing & Ads', amount: 19300, pct: 10 },
      { label: 'Software & Utilities', amount: 15000, pct: 8 },
    ],
  },
  nov: {
    label: 'November 2026',
    rev: 422500,
    exp: 192400,
    revSub: '+6.7% vs previous month',
    breakdown: [
      { label: 'Faculty Salaries', amount: 112000, pct: 58 },
      { label: 'Center Rent', amount: 48500, pct: 25 },
      { label: 'Marketing & Ads', amount: 17400, pct: 9 },
      { label: 'Software & Utilities', amount: 14500, pct: 8 },
    ],
  },
  oct: {
    label: 'October 2026',
    rev: 396000,
    exp: 188200,
    revSub: '-2.2% vs previous month',
    breakdown: [
      { label: 'Faculty Salaries', amount: 110000, pct: 58 },
      { label: 'Center Rent', amount: 48500, pct: 26 },
      { label: 'Marketing & Ads', amount: 15700, pct: 8 },
      { label: 'Software & Utilities', amount: 14000, pct: 8 },
    ],
  },
};

const TREND = [
  { m: 'Jul', rev: 62, exp: 34 },
  { m: 'Aug', rev: 70, exp: 36 },
  { m: 'Sep', rev: 78, exp: 38 },
  { m: 'Oct', rev: 82, exp: 39 },
  { m: 'Nov', rev: 88, exp: 40 },
  { m: 'Dec', rev: 100, exp: 40 },
];

function fmtINR(n: number) {
  return '₹' + Math.round(n).toLocaleString('en-IN');
}

export function AdminProfitTrackerPage() {
  const [monthKey, setMonthKey] = useState<MonthKey>('dec');
  const [approvedUtrs, setApprovedUtrs] = useState<string[]>([]);
  const [extraExp, setExtraExp] = useState(0);
  const [expLabel, setExpLabel] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [toast, setToast] = useState('');

  const data = MONTHS[monthKey];
  const pendingUtrs = [
    { id: 'UTR42198011234', student: 'Aarav Sharma (WA-STU_118)', amount: 4500 },
    { id: 'UTR42198055678', student: 'Priya Nair (WA-STU_124)', amount: 3200 },
  ];

  const addedRev = pendingUtrs
    .filter((u) => approvedUtrs.includes(u.id))
    .reduce((acc, u) => acc + u.amount, 0);

  const totalRev = data.rev + addedRev;
  const totalExp = data.exp + extraExp;
  const netProfit = totalRev - totalExp;
  const margin = totalRev > 0 ? ((netProfit / totalRev) * 100).toFixed(1) : '0.0';

  function approveUtr(id: string, amount: number) {
    if (approvedUtrs.includes(id)) return;
    setApprovedUtrs((prev) => [...prev, id]);
    setToast(`Approved ${id} (+${fmtINR(amount)}) — PDF receipt queued.`);
  }

  function addExpense(e: FormEvent) {
    e.preventDefault();
    const val = Number(expAmount);
    if (!val || val <= 0) return;
    setExtraExp((prev) => prev + val);
    setToast(`Logged "${expLabel || 'Center expense'}" (${fmtINR(val)}).`);
    setExpLabel('');
    setExpAmount('');
  }

  return (
    <>
      <section className="bg-sys-surface-alt border-b border-sys-outline-variant py-section-md">
        <div className="max-w-7xl mx-auto px-page-margin grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-center">
          <div className="lg:col-span-6 flex flex-col gap-gutter-md items-start">
            <Badge variant="surface">ADMIN &amp; PROFIT TRACKER</Badge>
            <h1 className="font-headline text-headline-lg-mobile md:text-display-lg text-sys-on-surface text-balance">
              Know your exact net profit, down to the last rupee and batch.
            </h1>
            <p className="font-body text-body-lg text-sys-on-surface-variant text-pretty">
              Stop guessing from raw fee totals. Shine Your Skill auto-syncs every verified UPI and cash receipt against faculty salaries, rent, and recurring center bills in one owner command room.
            </p>
            <ul className="flex flex-col gap-2">
              {[
                '1-tap UTR fee verification with automatic ledger sync',
                '1-click recurring bill import for rent, salaries & utilities',
                'CA-ready monthly P&L CSV export in one click',
              ].map((b) => (
                <li key={b} className="flex items-center gap-2 font-body text-body-md text-sys-on-surface">
                  <CheckCircle2 className="w-5 h-5 text-sys-module-admin shrink-0" aria-hidden="true" />
                  {b}
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-6">
            <div className="bg-sys-surface-card border border-sys-outline-variant rounded-2xl p-gutter-xs shadow-ambient">
              <img
                src="/marketing/images/room_admin_portal.jpg"
                alt="Admin Control Room & Profit Tracker diorama"
                decoding="async"
                className="w-full rounded-xl object-cover aspect-[4/3] block"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Profit Calculator / Sandbox */}
      <section id="profit-calculator" className="bg-sys-surface py-section-md">
        <div className="max-w-7xl mx-auto px-page-margin flex flex-col gap-gutter-xl">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-gutter-md">
            <div className="max-w-2xl flex flex-col gap-gutter-xs">
              <Badge variant="primary">LIVE INTERACTIVE SANDBOX</Badge>
              <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-sys-on-surface">
                Owner P&amp;L Command Center
              </h2>
              <p className="font-body text-body-md text-sys-on-surface-variant">
                Switch months, approve a pending student UTR receipt, or log a new center expense to see your net margin update in real time.
              </p>
            </div>

            <div className="inline-flex bg-sys-surface-alt border border-sys-outline-variant rounded-lg p-1 self-start">
              {(['oct', 'nov', 'dec'] as MonthKey[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMonthKey(m)}
                  className={`px-4 py-2 min-h-[44px] rounded-md font-label text-label-md capitalize transition-colors ${
                    monthKey === m
                      ? 'bg-sys-primary text-sys-on-primary'
                      : 'text-sys-on-surface-variant hover:text-sys-on-surface'
                  }`}
                >
                  {m} 2026
                </button>
              ))}
            </div>
          </div>

          {toast && (
            <div
              role="status"
              className="animate-panel-in bg-sys-success/10 border border-sys-success/30 text-sys-on-surface rounded-xl px-4 py-3 flex items-center justify-between gap-4 font-body text-body-sm"
            >
              <span className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-sys-success shrink-0" aria-hidden="true" />
                {toast}
              </span>
              <button
                type="button"
                onClick={() => setToast('')}
                className="font-label text-label-sm text-sys-primary"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* KPI Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md">
            <div className="bg-sys-surface-card border border-sys-outline-variant rounded-2xl p-gutter-lg shadow-sm">
              <span className="font-label text-label-sm text-sys-on-surface-variant">
                Fees Collected ({data.label})
              </span>
              <p className="font-headline text-headline-lg text-sys-on-surface tabular-nums mt-1">
                {fmtINR(totalRev)}
              </p>
              <span className="font-body text-body-sm text-sys-success">{data.revSub}</span>
            </div>
            <div className="bg-sys-surface-card border border-sys-outline-variant rounded-2xl p-gutter-lg shadow-sm">
              <span className="font-label text-label-sm text-sys-on-surface-variant">
                Total Expenses
              </span>
              <p className="font-headline text-headline-lg text-sys-on-surface tabular-nums mt-1">
                {fmtINR(totalExp)}
              </p>
              <span className="font-body text-body-sm text-sys-on-surface-variant">
                Salaries, rent, ads &amp; bills
              </span>
            </div>
            <div className="bg-sys-primary text-sys-on-primary rounded-2xl p-gutter-lg shadow-ambient">
              <span className="font-label text-label-sm text-sys-on-primary/85">
                Live Net Profit
              </span>
              <p className="font-headline text-headline-lg text-sys-on-primary tabular-nums mt-1">
                {fmtINR(netProfit)}
              </p>
              <span className="font-label text-label-md text-sys-on-primary tabular-nums">
                {margin}% Net Margin
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg">
            {/* UTR Queue + Add Expense */}
            <div className="lg:col-span-5 flex flex-col gap-gutter-lg">
              <div className="bg-sys-surface-card border border-sys-outline-variant rounded-2xl p-gutter-lg flex flex-col gap-gutter-md shadow-sm">
                <div>
                  <h3 className="font-headline text-headline-sm text-sys-on-surface">
                    1-Tap UTR Fee Verification
                  </h3>
                  <p className="font-body text-body-sm text-sys-on-surface-variant">
                    Approve direct UPI transfers to auto-credit revenue &amp; issue PDF receipts
                  </p>
                </div>
                <div className="flex flex-col gap-gutter-sm">
                  {pendingUtrs.map((utr) => {
                    const done = approvedUtrs.includes(utr.id);
                    return (
                      <div
                        key={utr.id}
                        className="bg-sys-surface-alt border border-sys-outline-variant rounded-xl p-gutter-md flex items-center justify-between gap-gutter-sm"
                      >
                        <div className="min-w-0">
                          <p className="font-label text-label-md text-sys-on-surface truncate">
                            {utr.student}
                          </p>
                          <p className="font-body text-body-sm text-sys-on-surface-variant tabular-nums">
                            {utr.id} · {fmtINR(utr.amount)}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={done}
                          onClick={() => approveUtr(utr.id, utr.amount)}
                          className={`px-3 py-2 min-h-[44px] rounded-lg font-label text-label-sm shrink-0 transition-colors ${
                            done
                              ? 'bg-sys-success/15 text-sys-success cursor-default'
                              : 'bg-sys-primary text-sys-on-primary hover:bg-sys-primary-hover'
                          }`}
                        >
                          {done ? 'Verified ✓' : 'Approve'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              <form
                onSubmit={addExpense}
                className="bg-sys-surface-card border border-sys-outline-variant rounded-2xl p-gutter-lg flex flex-col gap-gutter-sm shadow-sm"
              >
                <h3 className="font-headline text-headline-sm text-sys-on-surface">
                  Log New Expense
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor="expense-label"
                      className="font-label text-label-sm text-sys-on-surface"
                    >
                      Expense description
                    </label>
                    <input
                      id="expense-label"
                      type="text"
                      value={expLabel}
                      onChange={(e) => setExpLabel(e.target.value)}
                      placeholder="e.g. Printing Notes"
                      className="min-h-[44px] px-3 rounded-lg bg-sys-surface border border-sys-outline-variant text-sys-on-surface font-body text-body-sm"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor="expense-amount"
                      className="font-label text-label-sm text-sys-on-surface"
                    >
                      Amount (₹)
                    </label>
                    <input
                      id="expense-amount"
                      type="number"
                      min="1"
                      value={expAmount}
                      onChange={(e) => setExpAmount(e.target.value)}
                      placeholder="Amount (₹)"
                      className="min-h-[44px] px-3 rounded-lg bg-sys-surface border border-sys-outline-variant text-sys-on-surface font-body text-body-sm"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="min-h-[44px] rounded-lg bg-sys-surface-alt border border-sys-outline-variant hover:border-sys-primary text-sys-on-surface font-label text-label-md transition-colors"
                >
                  + Add to {data.label}
                </button>
              </form>
            </div>

            {/* 6-Month Trend + Breakdown */}
            <div className="lg:col-span-7 flex flex-col gap-gutter-lg">
              <div className="bg-sys-surface-card border border-sys-outline-variant rounded-2xl p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
                <div className="flex items-center justify-between">
                  <h3 className="font-headline text-headline-sm text-sys-on-surface">
                    6-Month Revenue vs. Expenses
                  </h3>
                  <span className="inline-flex items-center gap-1 font-label text-label-sm text-sys-primary">
                    <Download className="w-4 h-4" aria-hidden="true" />
                    CSV Ready
                  </span>
                </div>
                <div className="h-44 flex items-end justify-between gap-3 pt-4 border-b border-sys-outline-variant">
                  {TREND.map((t) => (
                    <div key={t.m} className="flex-1 flex flex-col items-center gap-2 h-full justify-end">
                      <div className="flex items-end gap-1.5 w-full justify-center h-full">
                        <div
                          className="w-3.5 sm:w-5 rounded-t bg-sys-primary transition-colors"
                          style={{ height: `${t.rev}%` }}
                          title={`Revenue ${t.m}`}
                        />
                        <div
                          className="w-3.5 sm:w-5 rounded-t bg-sys-outline-variant transition-colors"
                          style={{ height: `${t.exp}%` }}
                          title={`Expenses ${t.m}`}
                        />
                      </div>
                      <span className="font-body text-body-sm text-sys-on-surface-variant pb-1">
                        {t.m}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-sys-surface-card border border-sys-outline-variant rounded-2xl p-gutter-lg shadow-sm flex flex-col gap-gutter-sm">
                <h3 className="font-headline text-headline-sm text-sys-on-surface">
                  Expense Breakdown
                </h3>
                {data.breakdown.map((row) => (
                  <div key={row.label} className="flex flex-col gap-1">
                    <div className="flex justify-between font-body text-body-sm">
                      <span className="text-sys-on-surface">{row.label}</span>
                      <span className="font-label text-sys-on-surface tabular-nums">
                        {fmtINR(row.amount)} ({row.pct}%)
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-sys-surface-alt overflow-hidden">
                      <div
                        className="h-full rounded-full bg-sys-module-admin transition-[width] duration-surface-enter ease-surface-enter"
                        style={{ width: `${row.pct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="bg-sys-surface-alt border-t border-sys-outline-variant py-section-md">
        <div className="max-w-7xl mx-auto px-page-margin flex flex-col gap-gutter-xl">
          <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-sys-on-surface text-center">
            Built for coaching owners who outgrew Excel.
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-gutter-lg">
            {[
              {
                icon: IndianRupee,
                title: 'Fee-to-Profit Auto-Sync',
                desc: 'Every verified UPI, QR, or cash receipt updates your monthly revenue ledger automatically, with no duplicate data entry.',
              },
              {
                icon: UserCheck,
                title: 'Faculty Approvals & Quotas',
                desc: 'Approve new teacher logins, monitor active student seat quotas in real time, and control branch permissions.',
              },
              {
                icon: TrendingUp,
                title: 'Batch Profitability',
                desc: 'Compare collections and faculty cost across Spoken English, IELTS, and Foundation batches to see top margins.',
              },
              {
                icon: Megaphone,
                title: 'Dynamic Promo Builder',
                desc: 'Publish scholarship announcements, referral offers, or workshop banners inside Student & Parent portals.',
              },
            ].map((f) => (
              <div
                key={f.title}
                className="bg-sys-surface-card border border-sys-outline-variant rounded-2xl p-gutter-lg flex flex-col gap-gutter-sm shadow-sm"
              >
                <div className="w-10 h-10 rounded-lg bg-sys-module-admin/10 text-sys-module-admin flex items-center justify-center">
                  <f.icon className="w-5 h-5" aria-hidden="true" />
                </div>
                <h3 className="font-headline text-headline-sm text-sys-on-surface">
                  {f.title}
                </h3>
                <p className="font-body text-body-sm text-sys-on-surface-variant">
                  {f.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <FinalCtaBanner
        title="Ready to replace your fee register and Excel P&L sheet?"
        subtitle="Book a 15-minute live walkthrough of the Admin Control Room with our onboarding team."
      />
    </>
  );
}
