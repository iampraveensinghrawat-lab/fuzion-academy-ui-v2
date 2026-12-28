import { getAcademyCodePrefix } from '@/lib/academyUserIds';

export type FeeInvoiceStatus =
  | 'unpaid'
  | 'pending_verification'
  | 'paid'
  | 'partial'
  | 'cancelled';

export type FeePaymentMethod = 'UPI' | 'Cash' | 'Bank Transfer' | 'Cheque';
export type FeePaymentVerificationStatus = 'pending_verification' | 'verified' | 'rejected';

export interface FeeInvoiceRecord {
  id: string;
  academyId: string;
  studentId: string;
  studentName: string;
  studentCode?: string | null;
  batch?: string | null;
  title: string;
  amountInr: number;
  paidAmountInr: number;
  dueDate: string; // YYYY-MM-DD
  status: FeeInvoiceStatus;
  notes?: string | null;
  createdBy?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface FeePaymentSubmissionRecord {
  id: string;
  academyId: string;
  invoiceId?: string | null;
  studentId: string;
  studentCode?: string | null;
  studentName: string;
  amountInr: number;
  method: FeePaymentMethod;
  utrReference?: string | null;
  proofUrl?: string | null;
  note?: string | null;
  status: FeePaymentVerificationStatus;
  receiptNumber?: string | null;
  submittedBy?: string | null;
  verifiedBy?: string | null;
  verifiedAt?: string | null;
  rejectionReason?: string | null;
  createdAt: string;
  updatedAt: string;
}

export const UPI_ID_RE = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z]{2,64}$/;
export const UTR_REFERENCE_RE = /^[A-Z0-9]{8,30}$/;

export function normalizeUtrReference(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().replace(/\s+/g, '').toUpperCase();
}

export function isValidUtrReference(raw: unknown): boolean {
  const clean = normalizeUtrReference(raw);
  return UTR_REFERENCE_RE.test(clean);
}

export function formatAcademyReceiptNumber(
  academyName: string | null | undefined,
  year: number,
  sequence: number
): string {
  const prefix = getAcademyCodePrefix(academyName || 'Academy');
  const padded = String(Math.max(1, Math.floor(sequence))).padStart(4, '0');
  return `${prefix}-RCP-${year}-${padded}`;
}

export function buildUpiPaymentUri(params: {
  upiId: string;
  payeeName: string;
  amountInr?: number | null;
  note?: string;
  currency?: string;
}): string {
  const cleanUpi = params.upiId.trim();
  if (!cleanUpi) return '';
  const sp = new URLSearchParams();
  sp.set('pa', cleanUpi);
  sp.set('pn', (params.payeeName || 'Academy').trim().slice(0, 60));
  if (
    typeof params.amountInr === 'number' &&
    Number.isFinite(params.amountInr) &&
    params.amountInr > 0
  ) {
    sp.set('am', params.amountInr.toFixed(2).replace(/\.00$/, ''));
  }
  if (params.note && params.note.trim()) {
    sp.set('tn', params.note.trim().slice(0, 50));
  }
  sp.set('cu', (params.currency || 'INR').toUpperCase());
  return `upi://pay?${sp.toString()}`;
}
