import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/security/session';
import { safeErrorResponse } from '@/lib/security/errorHandler';
import { isSupabaseServerConfigured, supabaseServer } from '@/lib/supabaseServer';
import { isSameAcademy, resolveSessionAcademyId } from '@/lib/tenantContext';
import { getAcademyById } from '@/lib/academiesStore';
import { getCloudRegistry, patchCloudUser } from '@/lib/serverSyncRegistry';
import { formatAcademyReceiptNumber } from '@/lib/feeStore';

export const dynamic = 'force-dynamic';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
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
      return NextResponse.json({ error: 'Database is not configured.' }, { status: 503 });
    }

    const { id } = await context.params;
    if (!UUID_RE.test(id)) {
      return NextResponse.json({ error: 'Invalid payment ID.' }, { status: 400 });
    }

    const body = (await req.json().catch(() => null)) as {
      action?: 'approve' | 'reject';
      rejectionReason?: string;
    } | null;

    const action = body?.action;
    if (action !== 'approve' && action !== 'reject') {
      return NextResponse.json(
        { error: 'Action must be either "approve" or "reject".' },
        { status: 400 }
      );
    }

    const academyId = resolveSessionAcademyId(session);
    const { data: existing, error: fetchErr } = await supabaseServer
      .from('fee_payments')
      .select('*')
      .eq('id', id)
      .eq('academy_id', academyId)
      .maybeSingle();

    if (fetchErr || !existing) {
      return NextResponse.json({ error: 'Payment submission not found.' }, { status: 404 });
    }

    if (existing.status === 'verified') {
      return NextResponse.json(
        { error: 'This payment has already been verified.' },
        { status: 409 }
      );
    }

    const nowIso = new Date().toISOString();

    if (action === 'reject') {
      const reason =
        typeof body?.rejectionReason === 'string' && body.rejectionReason.trim()
          ? body.rejectionReason.trim().slice(0, 200)
          : 'UTR could not be matched with bank statement.';

      const { data: updated, error: updErr } = await supabaseServer
        .from('fee_payments')
        .update({
          status: 'rejected',
          rejection_reason: reason,
          verified_by: session.email,
          verified_at: nowIso,
          updated_at: nowIso,
        })
        .eq('id', id)
        .eq('academy_id', academyId)
        .select('*')
        .single();

      if (updErr) {
        return safeErrorResponse(updErr, 'Failed to reject payment', 500);
      }

      if (existing.invoice_id) {
        const { data: inv } = await supabaseServer
          .from('fee_invoices')
          .select('paid_amount_inr, amount_inr')
          .eq('id', existing.invoice_id)
          .eq('academy_id', academyId)
          .maybeSingle();

        const paid = Number(inv?.paid_amount_inr || 0);
        const revertedStatus = paid > 0 ? 'partial' : 'unpaid';
        await supabaseServer
          .from('fee_invoices')
          .update({ status: revertedStatus, updated_at: nowIso })
          .eq('id', existing.invoice_id)
          .eq('academy_id', academyId);
      }

      return NextResponse.json({ success: true, payment: updated });
    }

    // APPROVE: atomically allocate sequential receipt number
    const academy = await getAcademyById(academyId).catch(() => null);
    const year = new Date().getFullYear();
    const { data: seqData, error: seqErr } = await supabaseServer.rpc(
      'next_academy_receipt_seq',
      { p_academy_id: academyId, p_year: year }
    );
    const seq = !seqErr && typeof seqData === 'number' ? seqData : Math.floor(Date.now() % 10000);
    const receiptNumber = formatAcademyReceiptNumber(academy?.name, year, seq);

    const { data: updated, error: updErr } = await supabaseServer
      .from('fee_payments')
      .update({
        status: 'verified',
        receipt_number: receiptNumber,
        rejection_reason: null,
        verified_by: session.email,
        verified_at: nowIso,
        updated_at: nowIso,
      })
      .eq('id', id)
      .eq('academy_id', academyId)
      .select('*')
      .single();

    if (updErr || !updated) {
      return safeErrorResponse(updErr ?? new Error('Update failed'), 'Failed to verify payment', 500);
    }

    let invoiceTitle = 'Tuition Fee Payment';
    let nextFeeStatus: 'Paid' | 'Partial' = 'Paid';

    if (existing.invoice_id) {
      const { data: inv } = await supabaseServer
        .from('fee_invoices')
        .select('*')
        .eq('id', existing.invoice_id)
        .eq('academy_id', academyId)
        .maybeSingle();

      if (inv) {
        invoiceTitle = String(inv.title || invoiceTitle);
        const nextPaid = Number(inv.paid_amount_inr || 0) + Number(existing.amount_inr || 0);
        const total = Number(inv.amount_inr || 0);
        const nextInvStatus = nextPaid >= total ? 'paid' : 'partial';
        nextFeeStatus = nextInvStatus === 'paid' ? 'Paid' : 'Partial';
        await supabaseServer
          .from('fee_invoices')
          .update({
            paid_amount_inr: Math.round(nextPaid * 100) / 100,
            status: nextInvStatus,
            updated_at: nowIso,
          })
          .eq('id', existing.invoice_id)
          .eq('academy_id', academyId);
      }
    }

    // Sync into student's feeHistory so existing Parent/Student/Admin views stay consistent
    const cloud = await getCloudRegistry(true);
    const student = cloud.users.find(
      (u) =>
        u.role === 'student' &&
        isSameAcademy(u.academyId, academyId) &&
        (u.id === String(existing.student_id) ||
          (existing.student_code &&
            u.studentCode?.toUpperCase() === String(existing.student_code).toUpperCase()))
    );

    if (student) {
      const existingHistory = Array.isArray(student.feeHistory) ? student.feeHistory : [];
      const amountNum = Number(existing.amount_inr || 0);
      const dateStr = new Date().toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
      const methodLabel = existing.utr_reference
        ? `${existing.method || 'UPI'} • UTR ${existing.utr_reference}`
        : String(existing.method || 'UPI');
      const newEntry = {
        id: String(existing.id),
        title: invoiceTitle,
        amount: `₹${amountNum.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`,
        date: dateStr,
        method: methodLabel,
        status: 'Paid' as const,
        receiptNumber,
      };
      const filteredHistory = existingHistory.filter((h: any) => h?.id !== String(existing.id));
      await patchCloudUser(
        { id: student.id, email: student.email },
        {
          feeStatus: nextFeeStatus,
          feeHistory: [newEntry, ...filteredHistory].slice(0, 50),
        }
      ).catch(() => {});
    }

    return NextResponse.json({
      success: true,
      receiptNumber,
      payment: updated,
    });
  } catch (err) {
    return safeErrorResponse(err, 'Failed to verify payment', 500);
  }
}
