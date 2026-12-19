import { NextResponse } from 'next/server';
import { validateForgotPasswordInput } from '@/lib/security/validator';
import { safeErrorResponse } from '@/lib/security/errorHandler';
import { getCloudRegistry } from '@/lib/serverSyncRegistry';
import { checkAccountBackoff, recordAuthAttempt } from '@/lib/security/rateLimit';
import { isEmailDeliveryConfigured, sendPasswordResetEmail } from '@/lib/emailSender';
import { computePasswordTag, signPasswordResetToken } from '@/lib/security/resetToken';
import { ACADEMY_CONFIG } from '@/lib/academyConfig';

const GENERIC_RESET_RESPONSE =
  'If an active account exists for this email, a password reset link has been sent. Please check your Inbox and Spam folder.';

const DEFAULT_APP_ORIGIN = 'https://fuzion-academy.vercel.app';

function getAllowedAppHosts(): Set<string> {
  const hosts = new Set<string>(['fuzion-academy.vercel.app']);
  const envHosts = [process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL];
  for (const raw of envHosts) {
    if (!raw?.trim()) continue;
    hosts.add(raw.trim().replace(/^https?:\/\//i, '').split('/')[0].toLowerCase());
  }
  const configuredUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configuredUrl) {
    try {
      const parsed = new URL(configuredUrl);
      if (parsed.host) hosts.add(parsed.host.toLowerCase());
    } catch {
      // Ignore malformed env URL
    }
  }
  if (process.env.NODE_ENV !== 'production') {
    hosts.add('localhost:3000');
    hosts.add('127.0.0.1:3000');
    hosts.add('localhost');
    hosts.add('127.0.0.1');
  }
  return hosts;
}

function resolveAppOrigin(req: Request): string {
  const configuredUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configuredUrl) {
    try {
      const parsed = new URL(configuredUrl);
      if (parsed.protocol === 'https:' || (process.env.NODE_ENV !== 'production' && parsed.protocol === 'http:')) {
        return parsed.origin;
      }
    } catch {
      // Fall through to allowlisted header check
    }
  }

  const allowedHosts = getAllowedAppHosts();
  const originHeader = req.headers.get('origin')?.trim();
  if (originHeader) {
    try {
      const parsed = new URL(originHeader);
      const isValidProtocol =
        parsed.protocol === 'https:' ||
        (process.env.NODE_ENV !== 'production' &&
          parsed.protocol === 'http:' &&
          (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1'));
      if (isValidProtocol && allowedHosts.has(parsed.host.toLowerCase())) {
        return parsed.origin;
      }
    } catch {
      // Ignore malformed origin header
    }
  }

  const host = (req.headers.get('x-forwarded-host') || req.headers.get('host'))?.trim().toLowerCase();
  if (host && allowedHosts.has(host)) {
    const isLocalHost = host.startsWith('localhost') || host.startsWith('127.0.0.1');
    const proto = process.env.NODE_ENV !== 'production' && isLocalHost ? 'http' : 'https';
    return `${proto}://${host}`;
  }

  return DEFAULT_APP_ORIGIN;
}

export async function POST(req: Request) {
  try {
    let body: any;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: 'Invalid JSON request payload' }, { status: 400 });
    }

    const validation = validateForgotPasswordInput(body);
    if (!validation.success || !validation.data) {
      return NextResponse.json(
        { error: 'Please enter a valid registered email address.', details: validation.errors },
        { status: 400 }
      );
    }

    if (!isEmailDeliveryConfigured()) {
      console.error(
        '[forgot-password] Mail transport not configured: set GMAIL_USER & GMAIL_APP_PASSWORD (or RESEND_API_KEY) in environment variables.'
      );
      return NextResponse.json(
        {
          error:
            `Automated password reset emails are currently unavailable while email service setup is pending. Please contact ${ACADEMY_CONFIG.name} Helpline at ${ACADEMY_CONFIG.helpline} for instant assistance.`,
          needsEmailConfig: true,
        },
        { status: 503 }
      );
    }

    const { email, role } = validation.data;
    const backoffKey = `reset:${email.toLowerCase()}`;
    const backoff = checkAccountBackoff(backoffKey);
    if (!backoff.allowed) {
      return NextResponse.json(
        {
          error: `Too many password reset requests. Please wait ${backoff.retryAfterSeconds}s before trying again.`,
        },
        { status: 429, headers: { 'Retry-After': String(backoff.retryAfterSeconds) } }
      );
    }
    // Count each reset request toward cooldown regardless of whether account exists
    recordAuthAttempt(backoffKey, false);

    const cloud = await getCloudRegistry(true);

    const matchedUser =
      (role
        ? cloud.users.find((u) => u.email.toLowerCase() === email && u.role === role)
        : undefined) || cloud.users.find((u) => u.email.toLowerCase() === email);

    if (!matchedUser || (matchedUser.status || 'active').trim().toLowerCase() !== 'active') {
      return NextResponse.json({
        success: true,
        message: GENERIC_RESET_RESPONSE,
      });
    }

    const signedToken = signPasswordResetToken({
      email: matchedUser.email.toLowerCase(),
      role: matchedUser.role,
      pwTag: computePasswordTag(matchedUser.passwordHash, matchedUser.sessionVersion),
    });

    const origin = resolveAppOrigin(req);
    const resetUrl = `${origin}/auth/reset-password?token=${encodeURIComponent(
      signedToken
    )}&email=${encodeURIComponent(matchedUser.email)}&role=${encodeURIComponent(
      matchedUser.role
    )}`;

    const mailResult = await sendPasswordResetEmail({
      to: matchedUser.email,
      name: matchedUser.name,
      resetUrl,
      role: matchedUser.role,
    });

    if (!mailResult.sent) {
      console.error('[forgot-password] Mail dispatch failed:', mailResult.error);
    }

    return NextResponse.json({
      success: true,
      message: GENERIC_RESET_RESPONSE,
    });
  } catch (error: any) {
    return safeErrorResponse(error, 'Password reset request failed', 500);
  }
}
