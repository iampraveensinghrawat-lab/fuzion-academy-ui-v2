import { NextResponse } from 'next/server';
import { isSupabaseServerConfigured, supabaseServer } from '@/lib/supabaseServer';
import { getCloudRegistry } from '@/lib/serverSyncRegistry';
import { checkSharedRateLimit } from '@/lib/security/rateLimit';
import { safeErrorResponse } from '@/lib/security/errorHandler';
import {
  isEmailDeliveryConfigured,
  sendEmailVerificationOtp,
} from '@/lib/emailSender';
import {
  createEmailOtpChallenge,
  validateDeliverableEmail,
} from '@/lib/security/emailVerification';
import { ACADEMY_CONFIG } from '@/lib/academyConfig';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => null);
    const rawEmail = typeof body?.email === 'string' ? body.email : '';
    const name = typeof body?.name === 'string' ? body.name.trim().slice(0, 100) : '';
    const role =
      body?.role === 'teacher' || body?.role === 'parent' ? body.role : 'student';

    // 1. Strict syntax, disposable/test blocklist, and DNS MX check
    const emailCheck = await validateDeliverableEmail(rawEmail);
    if (!emailCheck.valid) {
      return NextResponse.json({ error: emailCheck.error }, { status: 400 });
    }
    const email = emailCheck.email;

    // 2. Per-email rate limit (max 5 sends / 15 min)
    const rate = await checkSharedRateLimit(`email-otp-send:${email}`, 5, 900);
    if (rate.ok && !rate.allowed) {
      return NextResponse.json(
        {
          error: `Too many verification code requests for this email. Please wait ${rate.retryAfterSeconds}s before trying again.`,
          retryAfterSeconds: rate.retryAfterSeconds,
        },
        {
          status: 429,
          headers: { 'Retry-After': String(rate.retryAfterSeconds) },
        }
      );
    }

    // 3. Reject already-registered emails early before sending OTP
    const registry = await getCloudRegistry(true);
    if (registry.users.some((u) => u.email.toLowerCase() === email)) {
      return NextResponse.json(
        { error: 'This email is already registered. Please log in instead.' },
        { status: 409 }
      );
    }

    if (isSupabaseServerConfigured) {
      const [uaRes, stRes] = await Promise.all([
        supabaseServer.from('user_accounts').select('id').eq('email', email).limit(1),
        supabaseServer.from('students').select('id').eq('email', email).limit(1),
      ]);
      if (
        (!uaRes.error && Array.isArray(uaRes.data) && uaRes.data.length > 0) ||
        (!stRes.error && Array.isArray(stRes.data) && stRes.data.length > 0)
      ) {
        return NextResponse.json(
          { error: 'This email is already registered. Please log in instead.' },
          { status: 409 }
        );
      }
    }

    // 4. Confirm outbound email delivery service is configured
    if (!isEmailDeliveryConfigured()) {
      return NextResponse.json(
        {
          error: `Email verification service is currently unavailable. Please contact ${ACADEMY_CONFIG.name} Helpline at ${ACADEMY_CONFIG.helpline}.`,
          needsEmailConfig: true,
        },
        { status: 503 }
      );
    }

    // 5. Create hashed OTP challenge (with 30s resend cooldown)
    const challenge = await createEmailOtpChallenge(email);
    if (!challenge.ok) {
      return NextResponse.json(
        {
          error: challenge.error,
          retryAfterSeconds: challenge.retryAfterSeconds,
        },
        {
          status: 429,
          headers: { 'Retry-After': String(challenge.retryAfterSeconds) },
        }
      );
    }

    // 6. Send real 6-digit OTP email
    const delivery = await sendEmailVerificationOtp({
      to: email,
      name,
      otpCode: challenge.otpCode,
      role,
    });

    if (!delivery.sent) {
      return NextResponse.json(
        {
          error:
            'Unable to deliver verification email to this address. Please double-check your email address and try again.',
        },
        { status: 503 }
      );
    }

    return NextResponse.json({
      success: true,
      message:
        'A 6-digit verification code has been sent to your email. Please check your Inbox and Spam folder.',
      expiresInSeconds: challenge.expiresInSeconds,
      cooldownSeconds: challenge.cooldownSeconds,
    });
  } catch (err: any) {
    return safeErrorResponse(err, 'Failed to send email verification code', 500);
  }
}
