import { NextRequest, NextResponse } from 'next/server';
import { getSuperAdminSessionFromRequest } from '@/lib/security/superAdminSession';
import { safeErrorResponse } from '@/lib/security/errorHandler';
import { isSupabaseServerConfigured, supabaseServer } from '@/lib/supabaseServer';
import {
  isValidLeadActivityType,
  isValidUuid,
  type SaasLeadActivityRecord,
} from '@/lib/saasLeadsUtils';

export const dynamic = 'force-dynamic';

const ALLOWED_MANUAL_TYPES = new Set(['call', 'whatsapp', 'demo', 'note']);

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

function mapActivityRow(row: Record<string, unknown>): SaasLeadActivityRecord {
  const rawType = String(row.type || 'note');
  return {
    id: String(row.id),
    leadId: String(row.lead_id),
    type: isValidLeadActivityType(rawType) ? rawType : 'note',
    summary: String(row.summary || ''),
    actorEmail: row.actor_email ? String(row.actor_email) : null,
    createdAt: String(row.created_at || new Date().toISOString()),
  };
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = requireSuperAdmin(req);
  if (!auth.ok) return auth.response;

  if (!isSupabaseServerConfigured) {
    return NextResponse.json(
      { error: 'Database is not configured for Super Admin CRM.' },
      { status: 503 }
    );
  }

  try {
    const { id } = await context.params;
    const cleanId = id?.trim() || '';
    if (!isValidUuid(cleanId)) {
      return NextResponse.json({ error: 'A valid lead UUID id is required.' }, { status: 400 });
    }

    const { data, error } = await supabaseServer
      .from('saas_lead_activities')
      .select('*')
      .eq('lead_id', cleanId)
      .order('created_at', { ascending: false });

    if (error) {
      return safeErrorResponse(error, 'Failed to load lead activities');
    }

    const activities = ((data || []) as Record<string, unknown>[]).map(mapActivityRow);
    return NextResponse.json(
      { activities },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  } catch (err) {
    return safeErrorResponse(err, 'Failed to load lead activities');
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = requireSuperAdmin(req);
  if (!auth.ok) return auth.response;

  if (!isSupabaseServerConfigured) {
    return NextResponse.json(
      { error: 'Database is not configured for Super Admin CRM.' },
      { status: 503 }
    );
  }

  try {
    const { id } = await context.params;
    const cleanId = id?.trim() || '';
    if (!isValidUuid(cleanId)) {
      return NextResponse.json({ error: 'A valid lead UUID id is required.' }, { status: 400 });
    }

    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
    }

    const type = typeof body.type === 'string' ? body.type.trim().toLowerCase() : '';
    if (!ALLOWED_MANUAL_TYPES.has(type)) {
      return NextResponse.json(
        { error: 'Activity type must be one of: call, whatsapp, demo, note.' },
        { status: 400 }
      );
    }

    const summary = typeof body.summary === 'string' ? body.summary.trim() : '';
    if (summary.length < 1 || summary.length > 1000) {
      return NextResponse.json(
        { error: 'Activity summary must be between 1 and 1000 characters.' },
        { status: 400 }
      );
    }

    let nextFollowupIso: string | undefined;
    if (
      body.nextFollowupAt !== undefined &&
      body.nextFollowupAt !== null &&
      body.nextFollowupAt !== ''
    ) {
      if (typeof body.nextFollowupAt !== 'string') {
        return NextResponse.json({ error: 'Invalid nextFollowupAt date.' }, { status: 400 });
      }
      const parsed = new Date(body.nextFollowupAt.trim());
      if (Number.isNaN(parsed.getTime())) {
        return NextResponse.json({ error: 'Invalid nextFollowupAt date.' }, { status: 400 });
      }
      nextFollowupIso = parsed.toISOString();
    }

    const { data: leadExists, error: leadCheckError } = await supabaseServer
      .from('saas_leads')
      .select('id')
      .eq('id', cleanId)
      .maybeSingle();

    if (leadCheckError) {
      return safeErrorResponse(leadCheckError, 'Failed to verify lead');
    }
    if (!leadExists) {
      return NextResponse.json({ error: 'Lead not found.' }, { status: 404 });
    }

    const { data: activityRow, error: insertError } = await supabaseServer
      .from('saas_lead_activities')
      .insert({
        lead_id: cleanId,
        type,
        summary,
        actor_email: auth.session.email,
      })
      .select('*')
      .single();

    if (insertError || !activityRow) {
      return safeErrorResponse(
        insertError || new Error('Insert failed'),
        'Failed to log lead activity'
      );
    }

    const leadUpdate: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };
    if (nextFollowupIso) {
      leadUpdate.next_followup_at = nextFollowupIso;
    }

    await supabaseServer.from('saas_leads').update(leadUpdate).eq('id', cleanId);

    const activity = mapActivityRow(activityRow as Record<string, unknown>);
    return NextResponse.json(
      nextFollowupIso ? { activity, nextFollowupAt: nextFollowupIso } : { activity },
      { status: 201 }
    );
  } catch (err) {
    return safeErrorResponse(err, 'Failed to log lead activity');
  }
}
