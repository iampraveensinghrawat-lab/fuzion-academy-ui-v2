import { NextRequest, NextResponse } from 'next/server';
import { getSuperAdminSessionFromRequest } from '@/lib/security/superAdminSession';
import { safeErrorResponse } from '@/lib/security/errorHandler';
import { isSupabaseServerConfigured, supabaseServer } from '@/lib/supabaseServer';
import {
  SAAS_PLAN_MRR_MAP,
  getFollowUpBucket,
  getIstMonthKey,
  getStageLabel,
  isValidLeadPhone,
  isValidLeadStage,
  isValidLeadTemperature,
  isValidUuid,
  type SaasLeadRecord,
  type SaasLeadStage,
  type SaasLeadTemperature,
  type SaasLeadsSummary,
} from '@/lib/saasLeadsUtils';

export const dynamic = 'force-dynamic';

const EMAIL_CHECK_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function requireSuperAdmin(req: NextRequest) {
  const session = getSuperAdminSessionFromRequest(req);
  if (!session) {
    return {
      ok: false as const,
      response: NextResponse.json(
        { error: 'Super Admin authentication required' },
        { status: 401 }
      ),
    };
  }
  return { ok: true as const, session };
}

function mapLeadRow(row: Record<string, unknown>): SaasLeadRecord {
  const nowIso = new Date().toISOString();
  const rawStage = String(row.stage || 'new');
  const rawTemp = String(row.temperature || 'warm');

  return {
    id: String(row.id),
    ownerName: String(row.owner_name || ''),
    coachingName: String(row.coaching_name || ''),
    phone: String(row.phone || ''),
    email: row.email ? String(row.email) : null,
    city: row.city ? String(row.city) : null,
    niche: row.niche ? String(row.niche) : null,
    estimatedStudents:
      typeof row.estimated_students === 'number'
        ? row.estimated_students
        : row.estimated_students !== null && row.estimated_students !== undefined
          ? Number(row.estimated_students)
          : null,
    estimatedTeachers:
      typeof row.estimated_teachers === 'number'
        ? row.estimated_teachers
        : row.estimated_teachers !== null && row.estimated_teachers !== undefined
          ? Number(row.estimated_teachers)
          : null,
    studentSizeLabel: row.student_size_label ? String(row.student_size_label) : null,
    source: String(row.source || 'Website Demo'),
    stage: isValidLeadStage(rawStage) ? rawStage : 'new',
    temperature: isValidLeadTemperature(rawTemp) ? rawTemp : 'warm',
    targetPlan: String(row.target_plan || 'pro'),
    expectedMrrInr: Number.isFinite(Number(row.expected_mrr_inr))
      ? Number(row.expected_mrr_inr)
      : 0,
    nextFollowupAt: row.next_followup_at ? String(row.next_followup_at) : null,
    demoScheduledAt: row.demo_scheduled_at ? String(row.demo_scheduled_at) : null,
    lostReason: row.lost_reason ? String(row.lost_reason) : null,
    notes: row.notes ? String(row.notes) : null,
    convertedAcademyId: row.converted_academy_id ? String(row.converted_academy_id) : null,
    createdBy: row.created_by ? String(row.created_by) : null,
    createdAt: String(row.created_at || nowIso),
    updatedAt: String(row.updated_at || nowIso),
  };
}

function parseOptionalIsoDate(raw: unknown): { ok: true; value: string | null } | { ok: false } {
  if (raw === null || raw === undefined || raw === '') {
    return { ok: true, value: null };
  }
  if (typeof raw !== 'string') return { ok: false };
  const parsed = new Date(raw.trim());
  if (Number.isNaN(parsed.getTime())) return { ok: false };
  return { ok: true, value: parsed.toISOString() };
}

function parseOptionalNonNegInt(raw: unknown): { ok: true; value: number | null } | { ok: false } {
  if (raw === null || raw === undefined || raw === '') {
    return { ok: true, value: null };
  }
  const num = Number(raw);
  if (!Number.isFinite(num) || num < 0) return { ok: false };
  return { ok: true, value: Math.round(num) };
}

function computeSummary(allLeads: SaasLeadRecord[], now: Date): SaasLeadsSummary {
  const currentMonthKey = getIstMonthKey(now);
  let totalActive = 0;
  let overdueCount = 0;
  let dueTodayCount = 0;
  let demosScheduledCount = 0;
  let pipelineMrrInr = 0;
  let wonThisMonthCount = 0;
  let wonTotal = 0;
  let lostTotal = 0;

  for (const lead of allLeads) {
    if (lead.stage === 'won') {
      wonTotal += 1;
      const refDate = new Date(lead.updatedAt || lead.createdAt);
      if (!Number.isNaN(refDate.getTime()) && getIstMonthKey(refDate) === currentMonthKey) {
        wonThisMonthCount += 1;
      }
      continue;
    }
    if (lead.stage === 'lost') {
      lostTotal += 1;
      continue;
    }

    totalActive += 1;
    pipelineMrrInr += Number.isFinite(lead.expectedMrrInr) ? Math.max(0, lead.expectedMrrInr) : 0;

    if (lead.stage === 'demo_scheduled') {
      demosScheduledCount += 1;
    }

    const bucket = getFollowUpBucket(lead.nextFollowupAt, lead.stage, now);
    if (bucket === 'overdue') overdueCount += 1;
    if (bucket === 'today') dueTodayCount += 1;
  }

  const closedTotal = wonTotal + lostTotal;
  const conversionRatePct =
    closedTotal > 0 ? Math.round((wonTotal / closedTotal) * 1000) / 10 : 0;

  return {
    totalActive,
    overdueCount,
    dueTodayCount,
    demosScheduledCount,
    pipelineMrrInr: Math.round(pipelineMrrInr),
    wonThisMonthCount,
    conversionRatePct,
  };
}

export async function GET(req: NextRequest) {
  const auth = requireSuperAdmin(req);
  if (!auth.ok) return auth.response;

  if (!isSupabaseServerConfigured) {
    return NextResponse.json(
      { error: 'Database is not configured for Super Admin CRM.' },
      { status: 503 }
    );
  }

  try {
    const { data, error } = await supabaseServer
      .from('saas_leads')
      .select('*')
      .order('next_followup_at', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: false });

    if (error) {
      return safeErrorResponse(error, 'Failed to load leads');
    }

    const allLeads = ((data || []) as Record<string, unknown>[]).map(mapLeadRow);
    const now = new Date();
    const summary = computeSummary(allLeads, now);

    const stageParam = req.nextUrl.searchParams.get('stage')?.trim().toLowerCase() || '';
    const tempParam = req.nextUrl.searchParams.get('temperature')?.trim().toLowerCase() || '';
    const followupParam = req.nextUrl.searchParams.get('followup')?.trim().toLowerCase() || '';
    const sourceParam = req.nextUrl.searchParams.get('source')?.trim().toLowerCase() || '';
    const qParam = req.nextUrl.searchParams.get('q')?.trim().toLowerCase() || '';

    const filtered = allLeads.filter((lead) => {
      if (stageParam && stageParam !== 'all' && lead.stage !== stageParam) {
        return false;
      }
      if (tempParam && tempParam !== 'all' && lead.temperature !== tempParam) {
        return false;
      }
      if (
        followupParam &&
        followupParam !== 'all' &&
        (followupParam === 'overdue' ||
          followupParam === 'today' ||
          followupParam === 'upcoming')
      ) {
        if (getFollowUpBucket(lead.nextFollowupAt, lead.stage, now) !== followupParam) {
          return false;
        }
      }
      if (sourceParam && sourceParam !== 'all' && lead.source.toLowerCase() !== sourceParam) {
        return false;
      }
      if (qParam) {
        const haystack = [
          lead.ownerName,
          lead.coachingName,
          lead.phone,
          lead.email || '',
          lead.city || '',
          lead.niche || '',
          lead.source,
          lead.notes || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(qParam)) return false;
      }
      return true;
    });

    return NextResponse.json(
      { leads: filtered, summary },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  } catch (err) {
    return safeErrorResponse(err, 'Failed to load leads');
  }
}

export async function POST(req: NextRequest) {
  const auth = requireSuperAdmin(req);
  if (!auth.ok) return auth.response;

  if (!isSupabaseServerConfigured) {
    return NextResponse.json(
      { error: 'Database is not configured for Super Admin CRM.' },
      { status: 503 }
    );
  }

  try {
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
    }

    const ownerName = typeof body.ownerName === 'string' ? body.ownerName.trim() : '';
    const coachingName = typeof body.coachingName === 'string' ? body.coachingName.trim() : '';
    const phone = typeof body.phone === 'string' ? body.phone.trim() : '';

    if (ownerName.length < 2 || ownerName.length > 120) {
      return NextResponse.json(
        { error: 'Owner name must be between 2 and 120 characters.' },
        { status: 400 }
      );
    }
    if (coachingName.length < 2 || coachingName.length > 160) {
      return NextResponse.json(
        { error: 'Coaching center name must be between 2 and 160 characters.' },
        { status: 400 }
      );
    }
    if (!isValidLeadPhone(phone)) {
      return NextResponse.json(
        { error: 'Please enter a valid WhatsApp / phone number.' },
        { status: 400 }
      );
    }

    const rawEmail = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    if (rawEmail && (!EMAIL_CHECK_REGEX.test(rawEmail) || rawEmail.length > 160)) {
      return NextResponse.json({ error: 'Please enter a valid email address.' }, { status: 400 });
    }

    const estimatedStudents = parseOptionalNonNegInt(body.estimatedStudents);
    if (!estimatedStudents.ok) {
      return NextResponse.json(
        { error: 'Estimated students must be a non-negative number.' },
        { status: 400 }
      );
    }

    const estimatedTeachers = parseOptionalNonNegInt(body.estimatedTeachers);
    if (!estimatedTeachers.ok) {
      return NextResponse.json(
        { error: 'Estimated teachers must be a non-negative number.' },
        { status: 400 }
      );
    }

    const nextFollowupAt = parseOptionalIsoDate(body.nextFollowupAt);
    if (!nextFollowupAt.ok) {
      return NextResponse.json({ error: 'Invalid next follow-up date.' }, { status: 400 });
    }

    const demoScheduledAt = parseOptionalIsoDate(body.demoScheduledAt);
    if (!demoScheduledAt.ok) {
      return NextResponse.json({ error: 'Invalid demo scheduled date.' }, { status: 400 });
    }

    const stage: SaasLeadStage = isValidLeadStage(body.stage) ? body.stage : 'new';
    const temperature: SaasLeadTemperature = isValidLeadTemperature(body.temperature)
      ? body.temperature
      : 'warm';
    const targetPlan =
      typeof body.targetPlan === 'string' && body.targetPlan.trim()
        ? body.targetPlan.trim().toLowerCase().slice(0, 40)
        : 'pro';
    const defaultMrr = SAAS_PLAN_MRR_MAP[targetPlan] ?? 2999;
    const expectedMrrRaw =
      body.expectedMrrInr !== undefined && body.expectedMrrInr !== null && body.expectedMrrInr !== ''
        ? Number(body.expectedMrrInr)
        : defaultMrr;
    if (!Number.isFinite(expectedMrrRaw) || expectedMrrRaw < 0) {
      return NextResponse.json(
        { error: 'Expected MRR must be a non-negative number.' },
        { status: 400 }
      );
    }

    const insertPayload = {
      owner_name: ownerName,
      coaching_name: coachingName,
      phone: phone.slice(0, 40),
      email: rawEmail || null,
      city:
        typeof body.city === 'string' && body.city.trim()
          ? body.city.trim().slice(0, 100)
          : null,
      niche:
        typeof body.niche === 'string' && body.niche.trim()
          ? body.niche.trim().slice(0, 100)
          : 'Spoken English & IELTS',
      estimated_students: estimatedStudents.value,
      estimated_teachers: estimatedTeachers.value,
      student_size_label:
        typeof body.studentSizeLabel === 'string' && body.studentSizeLabel.trim()
          ? body.studentSizeLabel.trim().slice(0, 80)
          : null,
      source:
        typeof body.source === 'string' && body.source.trim()
          ? body.source.trim().slice(0, 80)
          : 'Website Demo',
      stage,
      temperature,
      target_plan: targetPlan,
      expected_mrr_inr: Math.round(expectedMrrRaw),
      next_followup_at: nextFollowupAt.value,
      demo_scheduled_at: demoScheduledAt.value,
      lost_reason:
        stage === 'lost' && typeof body.lostReason === 'string' && body.lostReason.trim()
          ? body.lostReason.trim().slice(0, 160)
          : null,
      notes:
        typeof body.notes === 'string' && body.notes.trim()
          ? body.notes.trim().slice(0, 2000)
          : null,
      created_by: auth.session.email,
    };

    const { data, error } = await supabaseServer
      .from('saas_leads')
      .insert(insertPayload)
      .select('*')
      .single();

    if (error || !data) {
      return safeErrorResponse(error || new Error('Insert failed'), 'Failed to create lead');
    }

    const lead = mapLeadRow(data as Record<string, unknown>);

    await supabaseServer.from('saas_lead_activities').insert({
      lead_id: lead.id,
      type: 'system',
      summary: `Lead added manually (${lead.source})`,
      actor_email: auth.session.email,
    });

    return NextResponse.json({ lead }, { status: 201 });
  } catch (err) {
    return safeErrorResponse(err, 'Failed to create lead');
  }
}

export async function PATCH(req: NextRequest) {
  const auth = requireSuperAdmin(req);
  if (!auth.ok) return auth.response;

  if (!isSupabaseServerConfigured) {
    return NextResponse.json(
      { error: 'Database is not configured for Super Admin CRM.' },
      { status: 503 }
    );
  }

  try {
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
    }

    const id = typeof body.id === 'string' ? body.id.trim() : '';
    if (!isValidUuid(id)) {
      return NextResponse.json({ error: 'A valid lead UUID id is required.' }, { status: 400 });
    }

    const { data: existingRow, error: fetchError } = await supabaseServer
      .from('saas_leads')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (fetchError) {
      return safeErrorResponse(fetchError, 'Failed to load existing lead');
    }
    if (!existingRow) {
      return NextResponse.json({ error: 'Lead not found.' }, { status: 404 });
    }

    const existing = mapLeadRow(existingRow as Record<string, unknown>);
    const patch: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };

    if (body.ownerName !== undefined) {
      const val = typeof body.ownerName === 'string' ? body.ownerName.trim() : '';
      if (val.length < 2 || val.length > 120) {
        return NextResponse.json(
          { error: 'Owner name must be between 2 and 120 characters.' },
          { status: 400 }
        );
      }
      patch.owner_name = val;
    }

    if (body.coachingName !== undefined) {
      const val = typeof body.coachingName === 'string' ? body.coachingName.trim() : '';
      if (val.length < 2 || val.length > 160) {
        return NextResponse.json(
          { error: 'Coaching center name must be between 2 and 160 characters.' },
          { status: 400 }
        );
      }
      patch.coaching_name = val;
    }

    if (body.phone !== undefined) {
      const val = typeof body.phone === 'string' ? body.phone.trim() : '';
      if (!isValidLeadPhone(val)) {
        return NextResponse.json(
          { error: 'Please enter a valid WhatsApp / phone number.' },
          { status: 400 }
        );
      }
      patch.phone = val.slice(0, 40);
    }

    if (body.email !== undefined) {
      const val = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      if (val && (!EMAIL_CHECK_REGEX.test(val) || val.length > 160)) {
        return NextResponse.json(
          { error: 'Please enter a valid email address.' },
          { status: 400 }
        );
      }
      patch.email = val || null;
    }

    if (body.city !== undefined) {
      patch.city =
        typeof body.city === 'string' && body.city.trim()
          ? body.city.trim().slice(0, 100)
          : null;
    }

    if (body.niche !== undefined) {
      patch.niche =
        typeof body.niche === 'string' && body.niche.trim()
          ? body.niche.trim().slice(0, 100)
          : null;
    }

    if (body.estimatedStudents !== undefined) {
      const parsed = parseOptionalNonNegInt(body.estimatedStudents);
      if (!parsed.ok) {
        return NextResponse.json(
          { error: 'Estimated students must be a non-negative number.' },
          { status: 400 }
        );
      }
      patch.estimated_students = parsed.value;
    }

    if (body.estimatedTeachers !== undefined) {
      const parsed = parseOptionalNonNegInt(body.estimatedTeachers);
      if (!parsed.ok) {
        return NextResponse.json(
          { error: 'Estimated teachers must be a non-negative number.' },
          { status: 400 }
        );
      }
      patch.estimated_teachers = parsed.value;
    }

    if (body.studentSizeLabel !== undefined) {
      patch.student_size_label =
        typeof body.studentSizeLabel === 'string' && body.studentSizeLabel.trim()
          ? body.studentSizeLabel.trim().slice(0, 80)
          : null;
    }

    if (body.source !== undefined) {
      if (typeof body.source === 'string' && body.source.trim()) {
        patch.source = body.source.trim().slice(0, 80);
      }
    }

    let nextStage: SaasLeadStage = existing.stage;
    if (body.stage !== undefined) {
      if (!isValidLeadStage(body.stage)) {
        return NextResponse.json({ error: 'Invalid lead stage.' }, { status: 400 });
      }
      nextStage = body.stage;
      patch.stage = nextStage;
    }

    if (body.temperature !== undefined) {
      if (!isValidLeadTemperature(body.temperature)) {
        return NextResponse.json({ error: 'Invalid lead temperature.' }, { status: 400 });
      }
      patch.temperature = body.temperature;
    }

    if (body.targetPlan !== undefined) {
      if (typeof body.targetPlan === 'string' && body.targetPlan.trim()) {
        patch.target_plan = body.targetPlan.trim().toLowerCase().slice(0, 40);
      }
    }

    if (body.expectedMrrInr !== undefined) {
      const val = Number(body.expectedMrrInr);
      if (!Number.isFinite(val) || val < 0) {
        return NextResponse.json(
          { error: 'Expected MRR must be a non-negative number.' },
          { status: 400 }
        );
      }
      patch.expected_mrr_inr = Math.round(val);
    }

    if (body.nextFollowupAt !== undefined) {
      const parsed = parseOptionalIsoDate(body.nextFollowupAt);
      if (!parsed.ok) {
        return NextResponse.json({ error: 'Invalid next follow-up date.' }, { status: 400 });
      }
      patch.next_followup_at = parsed.value;
    }

    if (body.demoScheduledAt !== undefined) {
      const parsed = parseOptionalIsoDate(body.demoScheduledAt);
      if (!parsed.ok) {
        return NextResponse.json({ error: 'Invalid demo scheduled date.' }, { status: 400 });
      }
      patch.demo_scheduled_at = parsed.value;
    }

    if (body.lostReason !== undefined) {
      patch.lost_reason =
        typeof body.lostReason === 'string' && body.lostReason.trim()
          ? body.lostReason.trim().slice(0, 160)
          : null;
    } else if (nextStage !== 'lost' && existing.stage === 'lost') {
      patch.lost_reason = null;
    }

    if (body.notes !== undefined) {
      patch.notes =
        typeof body.notes === 'string' && body.notes.trim()
          ? body.notes.trim().slice(0, 2000)
          : null;
    }

    let convertedNow = false;
    if (body.convertedAcademyId !== undefined) {
      if (body.convertedAcademyId === null || body.convertedAcademyId === '') {
        patch.converted_academy_id = null;
      } else if (isValidUuid(body.convertedAcademyId)) {
        const cleanAcademyId = body.convertedAcademyId.trim();
        patch.converted_academy_id = cleanAcademyId;
        if (cleanAcademyId !== existing.convertedAcademyId) {
          convertedNow = true;
        }
      } else {
        return NextResponse.json(
          { error: 'convertedAcademyId must be a valid UUID or null.' },
          { status: 400 }
        );
      }
    }

    const { data: updatedRow, error: updateError } = await supabaseServer
      .from('saas_leads')
      .update(patch)
      .eq('id', id)
      .select('*')
      .single();

    if (updateError || !updatedRow) {
      return safeErrorResponse(updateError || new Error('Update failed'), 'Failed to update lead');
    }

    const lead = mapLeadRow(updatedRow as Record<string, unknown>);

    const activityRows: Array<{
      lead_id: string;
      type: 'stage_change' | 'system';
      summary: string;
      actor_email: string;
    }> = [];

    if (nextStage !== existing.stage) {
      activityRows.push({
        lead_id: lead.id,
        type: 'stage_change',
        summary: `Moved stage: ${getStageLabel(existing.stage)} -> ${getStageLabel(nextStage)}`,
        actor_email: auth.session.email,
      });
    }

    if (convertedNow) {
      activityRows.push({
        lead_id: lead.id,
        type: 'system',
        summary: 'Converted to Coaching Center',
        actor_email: auth.session.email,
      });
    }

    if (activityRows.length > 0) {
      await supabaseServer.from('saas_lead_activities').insert(activityRows);
    }

    return NextResponse.json({ lead }, { status: 200 });
  } catch (err) {
    return safeErrorResponse(err, 'Failed to update lead');
  }
}

export async function DELETE(req: NextRequest) {
  const auth = requireSuperAdmin(req);
  if (!auth.ok) return auth.response;

  if (!isSupabaseServerConfigured) {
    return NextResponse.json(
      { error: 'Database is not configured for Super Admin CRM.' },
      { status: 503 }
    );
  }

  try {
    const id = req.nextUrl.searchParams.get('id')?.trim() || '';
    if (!isValidUuid(id)) {
      return NextResponse.json({ error: 'A valid lead UUID id is required.' }, { status: 400 });
    }

    const { data, error } = await supabaseServer
      .from('saas_leads')
      .delete()
      .eq('id', id)
      .select('id')
      .maybeSingle();

    if (error) {
      return safeErrorResponse(error, 'Failed to delete lead');
    }
    if (!data) {
      return NextResponse.json({ error: 'Lead not found.' }, { status: 404 });
    }

    return NextResponse.json({ success: true, id: String(data.id) }, { status: 200 });
  } catch (err) {
    return safeErrorResponse(err, 'Failed to delete lead');
  }
}
