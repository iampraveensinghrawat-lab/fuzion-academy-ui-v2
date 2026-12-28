import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/security/session';
import { safeErrorResponse } from '@/lib/security/errorHandler';
import { isSupabaseServerConfigured, supabaseServer } from '@/lib/supabaseServer';
import { isSameAcademy, resolveSessionAcademyId } from '@/lib/tenantContext';
import { getAcademyById } from '@/lib/academiesStore';
import { getAcademyFeatureFlags } from '@/lib/saasPlatformStore';
import { getCloudRegistry, patchCloudUser } from '@/lib/serverSyncRegistry';
import {
  formatAcademyReceiptNumber,
  isValidUtrReference,
  normalizeUtrReference,
  type FeePaymentMethod,
  type FeePaymentSubmissionRecord,
  type FeePaymentVerificationStatus,
} from '@/lib/feeStore';

export const dynamic = 'force-dynamic';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const VALID_METHODS = new Set<FeePaymentMethod>(['UPI', 'Cash', 'Bank Transfer', 'Cheque']);

function mapPaymentRow(row: Record<string, unknown>): FeePaymentSubmissionRecord {
  return {
    id: String(row.id),
    academyId: String(row.academy_id),
    invoiceId: row.invoice_id ? String(row.invoice_id) : null,
    studentId: String(row.student_id),
    studentCode: row.student_code ? String(row.student_code) : null,
    studentName: String(row.student_name || ''),
    amountInr: Number(row.amount_inr ?? 0),
    method: (VALID_METHODS.has(String(row.method) as FeePaymentMethod)
      ? String(row.method)
      : 'UPI') as FeePaymentMethod,
    utrReference: row.utr_reference ? String(row.utr_reference) : null,
    proofUrl: row.proof_url ? String(row.proof_url) : null,
    note: row.note ? String(row.note) : null,
    status: String(row.status || 'pending_verification') as FeePaymentVerificationStatus,
    receiptNumber: row.receipt_number ? String(row.receipt_number) : null,
    submittedBy: row.submitted_by ? String(row.submitted_by) : null,
    verifiedBy: row.verified_by ? String(row.verified_by) : null,
    verifiedAt: row.verified_at ? String(row.verified_at) : null,
    rejectionReason: row.rejection_reason ? String(row.rejection_reason) : null,
    createdAt: String(row.created_at || ''),
    updatedAt: String(row.updated_at || ''),
  };
}

export async function GET(req: NextRequest) {
  try {
    const session = getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }
    if (!isSupabaseServerConfigured) {
      return NextResponse.json({ payments: [] });
    }

    const academyId = resolveSessionAcademyId(session);
    const statusFilter = req.nextUrl.searchParams.get('status')?.trim().toLowerCase() || '';

    let query = supabaseServer
      .from('fee_payments')
      .select('*')
      .eq('academy_id', academyId)
      .order('created_at', { ascending: false })
      .limit(300);

    if (statusFilter) {
      query = query.eq('status', statusFilter);
    }

    const { data, error } = await query;
    if (error) {
      return safeErrorResponse(error, 'Failed to load fee payments', 500);
    }

    let payments = (data || []).map((row) => mapPaymentRow(row as Record<string, unknown>));

    if (session.role === 'admin' || session.role === 'teacher') {
      return NextResponse.json(
        { payments },
        { headers: { 'Cache-Control': 'no-store, max-age=0' } }
      );
    }

    const cloud = await getCloudRegistry();

    if (session.role === 'student') {
      const ownAccount = cloud.users.find(
        (u) =>
          u.role === 'student' &&
          isSameAcademy(u.academyId, academyId) &&
          (u.id === session.userId || u.email.toLowerCase() === session.email.toLowerCase())
      );
      const allowedIds = new Set(
        [session.userId, ownAccount?.id].filter(Boolean).map((v) => String(v))
      );
      const allowedCode = ownAccount?.studentCode?.trim().toUpperCase() || '';
      payments = payments.filter(
        (p) =>
          allowedIds.has(p.studentId) ||
          (allowedCode && p.studentCode?.trim().toUpperCase() === allowedCode)
      );
      return NextResponse.json(
        { payments },
        { headers: { 'Cache-Control': 'no-store, max-age=0' } }
      );
    }

    if (session.role === 'parent') {
      const parentAccount = cloud.users.find(
        (u) =>
          u.role === 'parent' &&
          isSameAcademy(u.academyId, academyId) &&
          u.email.toLowerCase() === session.email.toLowerCase()
      );
      const linkedCodes = new Set(
        (parentAccount?.linkedStudentCodes || [])
          .map((c) => c.trim().toUpperCase())
          .filter(Boolean)
      );
      if (linkedCodes.size === 0) {
        return NextResponse.json({ payments: [] });
      }
      const linkedStudentIds = new Set(
        cloud.users
          .filter(
            (u) =>
              u.role === 'student' &&
              isSameAcademy(u.academyId, academyId) &&
              u.studentCode &&
              linkedCodes.has(u.studentCode.trim().toUpperCase())
          )
          .map((u) => u.id)
      );
      payments = payments.filter(
        (p) =>
          linkedStudentIds.has(p.studentId) ||
          (p.studentCode && linkedCodes.has(p.studentCode.trim().toUpperCase()))
      );
      return NextResponse.json(
        { payments },
        { headers: { 'Cache-Control': 'no-store, max-age=0' } }
      );
    }

    return NextResponse.json({ payments: [] });
  } catch (err) {
    return safeErrorResponse(err, 'Failed to fetch fee payments', 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }
    if (!['admin', 'parent', 'student'].includes(session.role)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    if (!isSupabaseServerConfigured) {
      return NextResponse.json({ error: 'Database is not configured.' }, { status: 503 });
    }

    const academyId = resolveSessionAcademyId(session);
    const flags = await getAcademyFeatureFlags(academyId);
    if (!flags.fee_collection_enabled) {
      return NextResponse.json(
        { error: 'Online Fee Collection is disabled for this coaching center.' },
        { status: 403 }
      );
    }

    const body = (await req.json().catch(() => null)) as {
      invoiceId?: string;
      studentId?: string;
      amountInr?: number | string;
      method?: string;
      utrReference?: string;
      proofUrl?: string;
      note?: string;
      title?: string;
    } | null;

    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid JSON request body' }, { status: 400 });
    }

    const isAdminDirect = session.role === 'admin';
    const method: FeePaymentMethod =
      isAdminDirect && VALID_METHODS.has(body.method as FeePaymentMethod)
        ? (body.method as FeePaymentMethod)
        : 'UPI';

    const rawUtr = normalizeUtrReference(body.utrReference);
    if (!isAdminDirect || method === 'UPI') {
      if (!isAdminDirect && !isValidUtrReference(rawUtr)) {
        return NextResponse.json(
          { error: 'Please enter a valid 8–30 character UPI UTR / Transaction Reference ID.' },
          { status: 400 }
        );
      }
      if (rawUtr && !isValidUtrReference(rawUtr)) {
        return NextResponse.json(
          { error: 'UTR reference must be 8–30 alphanumeric characters.' },
          { status: 400 }
        );
      }
    }

    const amountInr = Number(body.amountInr);
    if (!Number.isFinite(amountInr) || amountInr <= 0 || amountInr > 10_000_000) {
      return NextResponse.json(
        { error: 'Amount must be a valid positive number.' },
        { status: 400 }
      );
    }

    let invoiceRow: Record<string, unknown> | null = null;
    if (body.invoiceId && UUID_RE.test(body.invoiceId)) {
      const { data } = await supabaseServer
        .from('fee_invoices')
        .select('*')
        .eq('id', body.invoiceId)
        .eq('academy_id', academyId)
        .maybeSingle();
      if (!data) {
        return NextResponse.json({ error: 'Invoice not found in your academy.' }, { status: 404 });
      }
      invoiceRow = data as Record<string, unknown>;
    }

    const cloud = await getCloudRegistry(true);
    let targetStudent = invoiceRow
      ? cloud.users.find(
          (u) =>
            u.role === 'student' &&
            isSameAcademy(u.academyId, academyId) &&
            u.id === String(invoiceRow!.student_id)
        )
      : undefined;

    if (!targetStudent && session.role === 'student') {
      targetStudent = cloud.users.find(
        (u) =>
          u.role === 'student' &&
          isSameAcademy(u.academyId, academyId) &&
          (u.id === session.userId || u.email.toLowerCase() === session.email.toLowerCase())
      );
    } else if (!targetStudent && session.role === 'parent') {
      const parentAccount = cloud.users.find(
        (u) =>
          u.role === 'parent' &&
          isSameAcademy(u.academyId, academyId) &&
          u.email.toLowerCase() === session.email.toLowerCase()
      );
      const linkedCodes = new Set(
        (parentAccount?.linkedStudentCodes || []).map((c) => c.trim().toUpperCase())
      );
      targetStudent = cloud.users.find(
        (u) =>
          u.role === 'student' &&
          isSameAcademy(u.academyId, academyId) &&
          u.studentCode &&
          linkedCodes.has(u.studentCode.trim().toUpperCase()) &&
          (!body.studentId ||
            u.id === body.studentId ||
            u.studentCode.toUpperCase() === body.studentId.toUpperCase())
      );
    } else if (!targetStudent && isAdminDirect && body.studentId) {
      targetStudent = cloud.users.find(
        (u) =>
          u.role === 'student' &&
          isSameAcademy(u.academyId, academyId) &&
          (u.id === body.studentId ||
            u.studentCode?.toUpperCase() === body.studentId?.toUpperCase())
      );
    }

    if (!targetStudent && !invoiceRow) {
      return NextResponse.json(
        { error: 'Unable to identify student record for this payment.' },
        { status: 404 }
      );
    }

    // Verify Parent/Student owns this invoice
    if (!isAdminDirect && invoiceRow && targetStudent && String(invoiceRow.student_id) !== targetStudent.id) {
      return NextResponse.json(
        { error: 'Forbidden: you can only submit payment proof for your own student account.' },
        { status: 403 }
      );
    }

    // Check duplicate UTR within this academy
    if (rawUtr) {
      const { data: dup } = await supabaseServer
        .from('fee_payments')
        .select('id, status')
        .eq('academy_id', academyId)
        .ilike('utr_reference', rawUtr)
        .neq('status', 'rejected')
        .limit(1);

      if (dup && dup.length > 0) {
        return NextResponse.json(
          { error: 'This UTR / Transaction Reference has already been submitted.' },
          { status: 409 }
        );
      }
    }

    const safeProofUrl =
      typeof body.proofUrl === 'string' &&
      /^https?:\/\//i.test(body.proofUrl.trim())
        ? body.proofUrl.trim().slice(0, 500)
        : null;
    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 240) : null;
    const studentId = targetStudent?.id || String(invoiceRow!.student_id);
    const studentName = targetStudent?.name || String(invoiceRow?.student_name || 'Student');
    const studentCode = targetStudent?.studentCode || (invoiceRow?.student_code ? String(invoiceRow.student_code) : null);

    let receiptNumber: string | null = null;
    const nowIso = new Date().toISOString();

    if (isAdminDirect) {
      const academy = await getAcademyById(academyId).catch(() => null);
      const year = new Date().getFullYear();
      const { data: seqData, error: seqErr } = await supabaseServer.rpc(
        'next_academy_receipt_seq',
        { p_academy_id: academyId, p_year: year }
      );
      const seq = !seqErr && typeof seqData === 'number' ? seqData : Math.floor(Date.now() % 10000);
      receiptNumber = formatAcademyReceiptNumber(academy?.name, year, seq);
    }

    const { data: inserted, error: insertErr } = await supabaseServer
      .from('fee_payments')
      .insert({
        academy_id: academyId,
        invoice_id: invoiceRow ? String(invoiceRow.id) : null,
        student_id: studentId,
        student_code: studentCode,
        student_name: studentName,
        amount_inr: Math.round(amountInr * 100) / 100,
        method,
        utr_reference: rawUtr || null,
        proof_url: safeProofUrl,
        note,
        status: isAdminDirect ? 'verified' : 'pending_verification',
        receipt_number: receiptNumber,
        submitted_by: session.email,
        verified_by: isAdminDirect ? session.email : null,
        verified_at: isAdminDirect ? nowIso : null,
      })
      .select('*')
      .single();

    if (insertErr || !inserted) {
      if (insertErr?.code === '23505') {
        return NextResponse.json(
          { error: 'This UTR / Transaction Reference has already been submitted.' },
          { status: 409 }
        );
      }
      return safeErrorResponse(insertErr ?? new Error('Insert failed'), 'Failed to submit payment', 500);
    }

    // Update linked invoice status
    if (invoiceRow) {
      if (isAdminDirect) {
        const nextPaid = Number(invoiceRow.paid_amount_inr || 0) + amountInr;
        const total = Number(invoiceRow.amount_inr || 0);
        const nextStatus = nextPaid >= total ? 'paid' : 'partial';
        await supabaseServer
          .from('fee_invoices')
          .update({
            paid_amount_inr: Math.round(nextPaid * 100) / 100,
            status: nextStatus,
            updated_at: nowIso,
          })
          .eq('id', String(invoiceRow.id))
          .eq('academy_id', academyId);
      } else {
        await supabaseServer
          .from('fee_invoices')
          .update({
            status: 'pending_verification',
            updated_at: nowIso,
          })
          .eq('id', String(invoiceRow.id))
          .eq('academy_id', academyId);
      }
    }

    // If admin directly recorded a verified payment, sync into student's feeHistory
    if (isAdminDirect && targetStudent) {
      const existingHistory = Array.isArray(targetStudent.feeHistory)
        ? targetStudent.feeHistory
        : [];
      const feeTitle =
        (invoiceRow?.title ? String(invoiceRow.title) : body.title?.trim()) ||
        'Tuition Fee Payment';
      const dateStr = new Date().toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
      const newEntry = {
        id: String(inserted.id),
        title: feeTitle,
        amount: `₹${amountInr.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`,
        date: dateStr,
        method: rawUtr ? `${method} • UTR ${rawUtr}` : method,
        status: 'Paid' as const,
        receiptNumber: receiptNumber || undefined,
      };
      await patchCloudUser(
        { id: targetStudent.id, email: targetStudent.email },
        {
          feeStatus: 'Paid',
          feeHistory: [newEntry, ...existingHistory].slice(0, 50),
        }
      ).catch(() => {});
    }

    return NextResponse.json(
      {
        success: true,
        payment: mapPaymentRow(inserted as Record<string, unknown>),
      },
      { status: 201 }
    );
  } catch (err) {
    return safeErrorResponse(err, 'Failed to process fee payment', 500);
  }
}
