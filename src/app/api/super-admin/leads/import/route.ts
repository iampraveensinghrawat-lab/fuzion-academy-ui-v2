import { NextRequest, NextResponse } from 'next/server';
import { getSuperAdminSessionFromRequest } from '@/lib/security/superAdminSession';
import { safeErrorResponse } from '@/lib/security/errorHandler';
import { isSupabaseServerConfigured, supabaseServer } from '@/lib/supabaseServer';
import {
  SAAS_PLAN_MRR_MAP,
  estimatePlanFromStudentSize,
  isValidLeadPhone,
  isValidLeadStage,
  isValidLeadTemperature,
  normalizeLeadPhoneDigits,
  type SaasLeadStage,
  type SaasLeadTemperature,
} from '@/lib/saasLeadsUtils';
import {
  MAX_LEAD_IMPORT_ROWS,
  isValidLeadEmail,
  normalizeTargetPlanCode,
  studentCountToSizeLabel,
  type InvalidLeadRow,
  type LeadImportApiResponse,
} from '@/lib/saasLeadsImport';

export const dynamic = 'force-dynamic';

const INSERT_CHUNK_SIZE = 100;
const DB_PHONE_PAGE_SIZE = 1000;
const MAX_SAMPLE_ERRORS = 20;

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

function asTrimmedString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

async function fetchExistingNormalizedPhones(): Promise<
  { ok: true; phones: Set<string> } | { ok: false; error: unknown }
> {
  const phones = new Set<string>();
  let offset = 0;

  while (true) {
    const { data, error } = await supabaseServer
      .from('saas_leads')
      .select('phone')
      .range(offset, offset + DB_PHONE_PAGE_SIZE - 1);

    if (error) {
      return { ok: false, error };
    }

    const rows = (data || []) as Array<{ phone?: unknown }>;
    for (const row of rows) {
      if (typeof row.phone === 'string') {
        const normalized = normalizeLeadPhoneDigits(row.phone);
        if (normalized) {
          phones.add(normalized);
        }
      }
    }

    if (rows.length < DB_PHONE_PAGE_SIZE) {
      break;
    }
    offset += DB_PHONE_PAGE_SIZE;
  }

  return { ok: true, phones };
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

    const rawLeads = body.leads;
    if (!Array.isArray(rawLeads) || rawLeads.length === 0) {
      return NextResponse.json(
        { error: 'Please provide a non-empty array of leads to import.' },
        { status: 400 }
      );
    }

    if (rawLeads.length > MAX_LEAD_IMPORT_ROWS) {
      return NextResponse.json(
        {
          error: `Maximum ${MAX_LEAD_IMPORT_ROWS} leads can be imported per request.`,
        },
        { status: 400 }
      );
    }

    const skipDuplicates = body.skipDuplicates !== false;
    const defaultSource =
      asTrimmedString(body.defaultSource, 80) || 'Excel Import';
    const defaultTemperature: SaasLeadTemperature = isValidLeadTemperature(
      body.defaultTemperature
    )
      ? body.defaultTemperature
      : 'warm';
    const defaultStage: SaasLeadStage = isValidLeadStage(body.defaultStage)
      ? body.defaultStage
      : 'new';

    const existingDbPhones = new Set<string>();
    if (skipDuplicates) {
      const dbResult = await fetchExistingNormalizedPhones();
      if (!dbResult.ok) {
        return safeErrorResponse(dbResult.error, 'Failed to check existing leads');
      }
      for (const phone of dbResult.phones) {
        existingDbPhones.add(phone);
      }
    }

    const seenInBatch = new Set<string>();
    const sampleErrors: InvalidLeadRow[] = [];
    let invalidCount = 0;
    let skippedDuplicatesCount = 0;

    const recordError = (err: InvalidLeadRow) => {
      invalidCount += 1;
      if (sampleErrors.length < MAX_SAMPLE_ERRORS) {
        sampleErrors.push(err);
      }
    };

    const nextFollowupDefault = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

    const rowsToInsert: Array<Record<string, unknown>> = [];

    for (let i = 0; i < rawLeads.length; i++) {
      const item = rawLeads[i];
      if (!item || typeof item !== 'object') {
        recordError({
          rowIndex: i + 2,
          reason: 'Malformed lead row payload',
        });
        continue;
      }

      const candidate = item as Record<string, unknown>;
      const rowIndex =
        typeof candidate.rowIndex === 'number' &&
        Number.isInteger(candidate.rowIndex) &&
        candidate.rowIndex > 0
          ? candidate.rowIndex
          : i + 2;

      const rawPhone =
        typeof candidate.phone === 'string'
          ? candidate.phone.trim()
          : typeof candidate.phone === 'number' && Number.isFinite(candidate.phone)
            ? candidate.phone.toFixed(0)
            : '';
      const rawOwner = asTrimmedString(candidate.ownerName, 120);
      const rawCoaching = asTrimmedString(candidate.coachingName, 160);

      if (!rawPhone || !isValidLeadPhone(rawPhone)) {
        recordError({
          rowIndex,
          reason: rawPhone ? 'Invalid phone number' : 'Missing phone number',
          rawPhone: rawPhone || undefined,
          rawName: rawOwner || rawCoaching || undefined,
        });
        continue;
      }

      if (!rawOwner && !rawCoaching) {
        recordError({
          rowIndex,
          reason: 'Missing owner and coaching center name',
          rawPhone,
        });
        continue;
      }

      const ownerName = (rawOwner || rawCoaching).slice(0, 120);
      const coachingName = (rawCoaching || `${rawOwner} Academy`).slice(0, 160);

      if (ownerName.length < 2 || coachingName.length < 2) {
        recordError({
          rowIndex,
          reason: 'Owner / coaching name must be at least 2 characters',
          rawPhone,
          rawName: rawOwner || rawCoaching,
        });
        continue;
      }

      const normalizedPhone = normalizeLeadPhoneDigits(rawPhone).slice(0, 40);

      if (skipDuplicates) {
        if (existingDbPhones.has(normalizedPhone) || seenInBatch.has(normalizedPhone)) {
          skippedDuplicatesCount += 1;
          continue;
        }
        seenInBatch.add(normalizedPhone);
      }

      const rawEmail =
        typeof candidate.email === 'string' ? candidate.email.trim().toLowerCase() : '';
      const email = rawEmail && isValidLeadEmail(rawEmail) ? rawEmail : null;

      let estimatedStudents: number | null = null;
      if (
        candidate.estimatedStudents !== null &&
        candidate.estimatedStudents !== undefined &&
        candidate.estimatedStudents !== ''
      ) {
        const parsed = Number(candidate.estimatedStudents);
        if (Number.isFinite(parsed) && parsed >= 0) {
          estimatedStudents = Math.round(parsed);
        }
      }

      const rawSizeLabel = asTrimmedString(candidate.studentSizeLabel, 80);
      const studentSizeLabel =
        rawSizeLabel || studentCountToSizeLabel(estimatedStudents);

      const estimated =
        studentSizeLabel !== null ? estimatePlanFromStudentSize(studentSizeLabel) : null;

      const rawPlan = asTrimmedString(candidate.targetPlan, 40);
      const normalizedPlan = normalizeTargetPlanCode(rawPlan);
      const targetPlan = normalizedPlan ?? estimated?.targetPlan ?? 'pro';

      let expectedMrrInr =
        normalizedPlan !== null
          ? SAAS_PLAN_MRR_MAP[normalizedPlan] ?? 2999
          : estimated?.expectedMrrInr ?? SAAS_PLAN_MRR_MAP[targetPlan] ?? 2999;

      if (
        candidate.expectedMrrInr !== null &&
        candidate.expectedMrrInr !== undefined &&
        candidate.expectedMrrInr !== ''
      ) {
        const parsedMrr = Number(candidate.expectedMrrInr);
        if (Number.isFinite(parsedMrr) && parsedMrr >= 0) {
          expectedMrrInr = Math.round(parsedMrr);
        }
      }

      const stage: SaasLeadStage = isValidLeadStage(candidate.stage)
        ? candidate.stage
        : defaultStage;
      const temperature: SaasLeadTemperature = isValidLeadTemperature(
        candidate.temperature
      )
        ? candidate.temperature
        : defaultTemperature;

      const city = asTrimmedString(candidate.city, 100) || null;
      const niche =
        asTrimmedString(candidate.niche, 100) || 'Spoken English & IELTS';
      const source = asTrimmedString(candidate.source, 80) || defaultSource;
      const notes = asTrimmedString(candidate.notes, 2000) || null;

      rowsToInsert.push({
        owner_name: ownerName,
        coaching_name: coachingName,
        phone: normalizedPhone,
        email,
        city,
        niche,
        estimated_students: estimatedStudents,
        student_size_label: studentSizeLabel,
        source,
        stage,
        temperature,
        target_plan: targetPlan,
        expected_mrr_inr: expectedMrrInr,
        next_followup_at: stage === 'new' ? nextFollowupDefault : null,
        notes,
        created_by: auth.session.email,
      });
    }

    const insertedIds: string[] = [];

    for (let offset = 0; offset < rowsToInsert.length; offset += INSERT_CHUNK_SIZE) {
      const chunk = rowsToInsert.slice(offset, offset + INSERT_CHUNK_SIZE);
      const { data: insertedRows, error: insertError } = await supabaseServer
        .from('saas_leads')
        .insert(chunk)
        .select('id');

      if (insertError) {
        return safeErrorResponse(insertError, 'Failed to bulk import leads');
      }

      for (const row of (insertedRows || []) as Array<{ id?: unknown }>) {
        if (row.id) {
          insertedIds.push(String(row.id));
        }
      }
    }

    if (insertedIds.length > 0) {
      for (let offset = 0; offset < insertedIds.length; offset += INSERT_CHUNK_SIZE) {
        const chunkIds = insertedIds.slice(offset, offset + INSERT_CHUNK_SIZE);
        const activityRows = chunkIds.map((leadId) => ({
          lead_id: leadId,
          type: 'system',
          summary: 'Imported via Excel/CSV bulk upload',
          actor_email: auth.session.email,
        }));

        const { error: activityError } = await supabaseServer
          .from('saas_lead_activities')
          .insert(activityRows);

        if (activityError) {
          console.error(
            '[super-admin/leads/import] Activity log insert failed:',
            activityError.message
          );
        }
      }
    }

    const response: LeadImportApiResponse = {
      importedCount: insertedIds.length,
      skippedDuplicatesCount,
      invalidCount,
      sampleErrors,
    };

    return NextResponse.json(response, { status: 201 });
  } catch (err) {
    return safeErrorResponse(err, 'Failed to bulk import leads');
  }
}
