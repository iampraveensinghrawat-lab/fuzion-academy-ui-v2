import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { validateResetPasswordInput } from '@/lib/security/validator';
import { safeErrorResponse } from '@/lib/security/errorHandler';
import { getCloudRegistry, patchCloudUser } from '@/lib/serverSyncRegistry';
import { hashPassword } from '@/lib/security/password';
import { computePasswordTag, verifyPasswordResetToken } from '@/lib/security/resetToken';

function timingSafeTagEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export async function POST(req: Request) {
  try {
    let body: any;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: 'Invalid JSON request payload' }, { status: 400 });
    }

    const validation = validateResetPasswordInput(body);
    if (!validation.success || !validation.data) {
      return NextResponse.json(
        { error: 'Invalid password reset request.', details: validation.errors },
        { status: 400 }
      );
    }

    const { token, newPassword } = validation.data;
    const confirmPassword = body.confirmPassword;

    if (confirmPassword && newPassword !== confirmPassword) {
      return NextResponse.json(
        { error: 'New password and confirmation password do not match.' },
        { status: 400 }
      );
    }

    const hmacPayload = verifyPasswordResetToken(token);
    if (!hmacPayload) {
      return NextResponse.json(
        { error: 'Invalid or expired password reset token. Please request a fresh link.' },
        { status: 400 }
      );
    }

    const cloud = await getCloudRegistry(true);
    const user = cloud.users.find(
      (u) =>
        u.email.toLowerCase() === hmacPayload.email.toLowerCase() &&
        u.role === hmacPayload.role
    );
    if (!user) {
      return NextResponse.json(
        { error: 'Invalid or expired password reset token. Please request a fresh link.' },
        { status: 400 }
      );
    }
    if ((user.status || 'active').trim().toLowerCase() !== 'active') {
      return NextResponse.json(
        { error: 'Password reset is unavailable for inactive accounts.' },
        { status: 403 }
      );
    }

    const currentPwTag = computePasswordTag(user.passwordHash, user.sessionVersion);
    if (!timingSafeTagEqual(currentPwTag, hmacPayload.pwTag)) {
      return NextResponse.json(
        {
          error:
            'This password reset link has already been used. Please request a fresh link if needed.',
        },
        { status: 400 }
      );
    }

    const passwordHash = hashPassword(newPassword);
    const updated = await patchCloudUser({ id: user.id, email: user.email }, { passwordHash });

    if (!updated.user) {
      return NextResponse.json(
        { error: 'Associated user account could not be found.' },
        { status: 404 }
      );
    }

    if (!updated.persisted) {
      return NextResponse.json(
        { error: 'Unable to persist password update. Please try again.' },
        { status: 503 }
      );
    }

    return NextResponse.json({
      success: true,
      role: updated.user.role,
      message: 'Password successfully updated! You may now log in with your new password.',
    });
  } catch (error: any) {
    return safeErrorResponse(error, 'Password update failed', 500);
  }
}
