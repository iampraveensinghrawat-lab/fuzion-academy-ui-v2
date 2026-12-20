import { NextResponse } from 'next/server';
import { checkSharedRateLimit } from '@/lib/security/rateLimit';
import { safeErrorResponse } from '@/lib/security/errorHandler';
import { verifyEmailOtpChallenge } from '@/lib/security/emailVerification';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => null);
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    const code = typeof body?.code === 'string' ? body.code.trim() : '';

    if (!email || !code) {
      return NextResponse.json(
        { error: 'Email address and 6-digit verification code are required.' },
        { status: 400 }
      );
    }

    const rate = await checkSharedRateLimit(`email-otp-verify:${email}`, 10, 900);
    if (rate.ok && !rate.allowed) {
      return NextResponse.json(
        {
          error: `Too many verification attempts. Please wait ${rate.retryAfterSeconds}s before retrying.`,
          retryAfterSeconds: rate.retryAfterSeconds,
        },
        {
          status: 429,
          headers: { 'Retry-After': String(rate.retryAfterSeconds) },
        }
      );
    }

    const result = await verifyEmailOtpChallenge(email, code);
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }

    return NextResponse.json({
      success: true,
      verifiedEmail: result.verifiedEmail,
      verificationToken: result.verificationToken,
    });
  } catch (err: any) {
    return safeErrorResponse(err, 'Failed to verify email code', 500);
  }
}
