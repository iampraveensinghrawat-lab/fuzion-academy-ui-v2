import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/security/session';
import { safeErrorResponse } from '@/lib/security/errorHandler';
import { isSupabaseServerConfigured, supabaseServer } from '@/lib/supabaseServer';
import { isSameAcademy, resolveSessionAcademyId } from '@/lib/tenantContext';
import { getAcademyFeatureFlags } from '@/lib/saasPlatformStore';
import { getCloudRegistry } from '@/lib/serverSyncRegistry';
import type { FeeInvoiceRecord, FeeInvoiceStatus } from '@/lib/feeStore';

export const dynamic = 'force-dynamic';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function mapInvoiceRow(row: Record<string, unknown>): FeeInvoiceRecord {
  return {
    id: String(row.id),
    academyId: String(row.academy_id),
    studentId: String(row.student_id),
    studentName: String(row.student_name || ''),
    studentCode: row.student_code ? String(row.student_code) : null,
    batch: row.batch ? String(row.batch) : null,
    title: String(row.title || 'Tuition Fee'),
    amountInr: Number(row.amount_inr ?? 0),
    paidAmountInr: Number(row.paid_amount_inr ?? 0),
    dueDate: String(row.due_date || ''),
    status: (String(row.status || 'unpaid') as FeeInvoiceStatus),
    notes: row.notes ? String(row.notes) : null,
    createdBy: row.created_by ? String(row.created_by) : null,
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
      return NextResponse.json({ invoices: [] });
    }

    const academyId = resolveSessionAcademyId(session);
    const statusFilter = req.nextUrl.searchParams.get('status')?.trim().toLowerCase() || '';
    const studentIdFilter = req.nextUrl.searchParams.get('studentId')?.trim() || '';

    let query = supabaseServer
      .from('fee_invoices')
      .select('*')
      .eq('academy_id', academyId)
      .order('due_date', { ascending: true })
      .order('created_at', { ascending: false })
      .limit(300);

    if (statusFilter) {
      query = query.eq('status', statusFilter);
    }

    const { data, error } = await query;
    if (error) {
      return safeErrorResponse(error, 'Failed to load fee invoices', 500);
    }

    let invoices = (data || []).map((row) => mapInvoiceRow(row as Record<string, unknown>));

    if (session.role === 'admin' || session.role === 'teacher') {
      if (studentIdFilter) {
        invoices = invoices.filter(
          (inv) =>
            inv.studentId === studentIdFilter ||
            inv.studentCode?.toUpperCase() === studentIdFilter.toUpperCase()
        );
      }
      return NextResponse.json(
        { invoices },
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
      invoices = invoices.filter(
        (inv) =>
          allowedIds.has(inv.studentId) ||
          (allowedCode && inv.studentCode?.trim().toUpperCase() === allowedCode)
      );
      return NextResponse.json(
        { invoices },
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
        return NextResponse.json(
          { invoices: [] },
          { headers: { 'Cache-Control': 'no-store, max-age=0' } }
        );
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
      invoices = invoices.filter(
        (inv) =>
          linkedStudentIds.has(inv.studentId) ||
          (inv.studentCode && linkedCodes.has(inv.studentCode.trim().toUpperCase()))
      );
      return NextResponse.json(
        { invoices },
        { headers: { 'Cache-Control': 'no-store, max-age=0' } }
      );
    }

    return NextResponse.json({ invoices: [] });
  } catch (err) {
    return safeErrorResponse(err, 'Failed to fetch fee invoices', 500);
  }
}

export async function POST(req: NextRequest) {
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

    const academyId = resolveSessionAcademyId(session);
    const flags = await getAcademyFeatureFlags(academyId);
    if (!flags.fee_collection_enabled) {
      return NextResponse.json(
        { error: 'Online Fee Collection is disabled for this coaching center.' },
        { status: 403 }
      );
    }

    const body = (await req.json().catch(() => null)) as {
      studentId?: string;
      batch?: string;
      title?: string;
      amountInr?: number | string;
      dueDate?: string;
      notes?: string;
    } | null;

    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid JSON request body' }, { status: 400 });
    }

    const title = typeof body.title === 'string' ? body.title.trim().slice(0, 120) : '';
    const amountInr = Number(body.amountInr);
    const dueDate = typeof body.dueDate === 'string' ? body.dueDate.trim() : '';
    const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 300) : null;

    if (!title) {
      return NextResponse.json({ error: 'Invoice title is required.' }, { status: 400 });
    }
    if (!Number.isFinite(amountInr) || amountInr <= 0 || amountInr > 10_000_000) {
      return NextResponse.json(
        { error: 'Amount must be a valid positive number.' },
        { status: 400 }
      );
    }
    if (!DATE_RE.test(dueDate)) {
      return NextResponse.json(
        { error: 'Due date must be in YYYY-MM-DD format.' },
        { status: 400 }
      );
    }

    const cloud = await getCloudRegistry(true);
    const academyStudents = cloud.users.filter(
      (u) => u.role === 'student' && isSameAcademy(u.academyId, academyId)
    );

    const targetStudents =
      body.studentId && body.studentId !== 'ALL_BATCH'
        ? academyStudents.filter(
            (s) =>
              s.id === body.studentId ||
              s.studentCode?.toUpperCase() === body.studentId?.toUpperCase()
          )
        : body.batch && body.batch !== 'All Batches'
          ? academyStudents.filter(
              (s) => (s.batch || '').toLowerCase() === body.batch!.trim().toLowerCase()
            )
          : academyStudents;

    if (targetStudents.length === 0) {
      return NextResponse.json(
        { error: 'No matching students found in your coaching center.' },
        { status: 404 }
      );
    }

    const rows = targetStudents.map((s) => ({
      academy_id: academyId,
      student_id: s.id,
      student_name: s.name || s.email,
      student_code: s.studentCode || null,
      batch: s.batch || null,
      title,
      amount_inr: Math.round(amountInr * 100) / 100,
      paid_amount_inr: 0,
      due_date: dueDate,
      status: 'unpaid',
      notes,
      created_by: session.email,
    }));

    const { data, error } = await supabaseServer
      .from('fee_invoices')
      .insert(rows)
      .select('*');

    if (error) {
      return safeErrorResponse(error, 'Failed to create fee invoice(s)', 500);
    }

    return NextResponse.json(
      {
        success: true,
        count: (data || []).length,
        invoices: (data || []).map((r) => mapInvoiceRow(r as Record<string, unknown>)),
      },
      { status: 201 }
    );
  } catch (err) {
    return safeErrorResponse(err, 'Failed to create fee invoice', 500);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const session = getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }
    if (session.role !== 'admin') {
      return NextResponse.json({ error: 'Forbidden: administrator access required' }, { status: 403 });
    }
    const id = req.nextUrl.searchParams.get('id')?.trim() || '';
    if (!UUID_RE.test(id)) {
      return NextResponse.json({ error: 'Valid invoice ID is required.' }, { status: 400 });
    }

    const academyId = resolveSessionAcademyId(session);
    const { error } = await supabaseServer
      .from('fee_invoices')
      .delete()
      .eq('id', id)
      .eq('academy_id', academyId);

    if (error) {
      return safeErrorResponse(error, 'Failed to delete invoice', 500);
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    return safeErrorResponse(err, 'Failed to delete invoice', 500);
  }
}
