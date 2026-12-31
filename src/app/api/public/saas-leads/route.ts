import { NextRequest, NextResponse } from 'next/server';
import { safeErrorResponse } from '@/lib/security/errorHandler';
import {
  checkIpRateLimit,
  checkSharedRateLimit,
  createRateLimitResponse,
  getClientIp,
} from '@/lib/security/rateLimit';
import { isSupabaseServerConfigured, supabaseServer } from '@/lib/supabaseServer';
import {
  estimatePlanFromStudentSize,
  isValidLeadPhone,
} from '@/lib/saasLeadsUtils';

export const dynamic = 'force-dynamic';

const EMAIL_CHECK_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RATE_LIMIT_MAX = 10;
const RATE_LIMIT_WINDOW_SEC = 600;

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const sharedLimit = await checkSharedRateLimit(
      `public-saas-leads:${ip}`,
      RATE_LIMIT_MAX,
      RATE_LIMIT_WINDOW_SEC
    );

    if (sharedLimit.ok) {
      if (!sharedLimit.allowed) {
        return createRateLimitResponse(
          'Too many demo requests from this connection. Please wait a few minutes and try again.',
          RATE_LIMIT_MAX,
          0,
          RATE_LIMIT_WINDOW_SEC,
          sharedLimit.retryAfterSeconds
        );
      }
    } else {
      const localLimit = checkIpRateLimit(ip, 'public');
      if (!localLimit.allowed) {
        return createRateLimitResponse(
          'Too many demo requests from this connection. Please wait a few minutes and try again.',
          localLimit.limit,
          localLimit.remaining,
          localLimit.resetSeconds,
          localLimit.retryAfterSeconds
        );
      }
    }

    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
    }

    // Silent honeypot drop for bots
    if (typeof body.website === 'string' && body.website.trim().length > 0) {
      return NextResponse.json({ success: true }, { status: 200 });
    }

    const ownerName = typeof body.ownerName === 'string' ? body.ownerName.trim() : '';
    const coachingName = typeof body.coachingName === 'string' ? body.coachingName.trim() : '';
    const phone = typeof body.phone === 'string' ? body.phone.trim() : '';

    if (ownerName.length < 2 || ownerName.length > 120) {
      return NextResponse.json(
        { error: 'Please enter your full name (2–120 characters).' },
        { status: 400 }
      );
    }
    if (coachingName.length < 2 || coachingName.length > 160) {
      return NextResponse.json(
        { error: 'Please enter your institute name (2–160 characters).' },
        { status: 400 }
      );
    }
    if (!isValidLeadPhone(phone)) {
      return NextResponse.json(
        { error: 'Please enter a valid WhatsApp or phone number.' },
        { status: 400 }
      );
    }

    const rawEmail = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    if (rawEmail && (!EMAIL_CHECK_REGEX.test(rawEmail) || rawEmail.length > 160)) {
      return NextResponse.json(
        { error: 'Please enter a valid email address.' },
        { status: 400 }
      );
    }

    if (!isSupabaseServerConfigured) {
      return NextResponse.json(
        { error: 'Demo booking is temporarily unavailable. Please try again shortly.' },
        { status: 503 }
      );
    }

    const studentSizeLabel =
      typeof body.studentSizeLabel === 'string' && body.studentSizeLabel.trim()
        ? body.studentSizeLabel.trim().slice(0, 80)
        : null;
    const { targetPlan, expectedMrrInr } = estimatePlanFromStudentSize(studentSizeLabel);

    const nextFollowupAt = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();

    const { data, error } = await supabaseServer
      .from('saas_leads')
      .insert({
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
        student_size_label: studentSizeLabel,
        source: 'Website Demo',
        stage: 'new',
        temperature: 'warm',
        target_plan: targetPlan,
        expected_mrr_inr: expectedMrrInr,
        next_followup_at: nextFollowupAt,
        notes:
          typeof body.notes === 'string' && body.notes.trim()
            ? body.notes.trim().slice(0, 2000)
            : null,
        created_by: 'public:website-demo',
      })
      .select('id')
      .single();

    if (error || !data) {
      return safeErrorResponse(
        error || new Error('Insert failed'),
        'Could not submit your demo request right now. Please try again.'
      );
    }

    await supabaseServer.from('saas_lead_activities').insert({
      lead_id: data.id,
      type: 'system',
      summary: 'Inbound demo request submitted on shineyourskill.com/demo',
      actor_email: null,
    });

    return NextResponse.json({ success: true, id: String(data.id) }, { status: 201 });
  } catch (err) {
    return safeErrorResponse(
      err,
      'Could not submit your demo request right now. Please try again.'
    );
  }
}
