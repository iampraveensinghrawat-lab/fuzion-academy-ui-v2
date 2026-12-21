import { NextRequest, NextResponse } from 'next/server';
import {
  SUPER_ADMIN_COOKIE_NAME,
  createSuperAdminToken,
  getSuperAdminSessionFromRequest,
  isSuperAdminConfigured,
  revokeSuperAdminTokenPersistent,
  verifySuperAdminCredentials,
} from '@/lib/security/superAdminSession';
import { safeErrorResponse } from '@/lib/security/errorHandler';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const session = getSuperAdminSessionFromRequest(req);
  if (!session) {
    return NextResponse.json(
      { authenticated: false, configured: isSuperAdminConfigured() },
      { status: 401 }
    );
  }
  return NextResponse.json({
    authenticated: true,
    email: session.email,
    role: session.role,
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { email?: string; password?: string };
    const email = typeof body?.email === 'string' ? body.email.trim() : '';
    const password = typeof body?.password === 'string' ? body.password : '';

    if (!email || !password) {
      return NextResponse.json(
        { error: 'Super Admin email and password are required.' },
        { status: 400 }
      );
    }

    const result = verifySuperAdminCredentials(email, password);
    if (!result.ok) {
      if (result.reason === 'not_configured') {
        return NextResponse.json(
          {
            error:
              'Super Admin credentials are not configured yet. Set SUPER_ADMIN_EMAIL and SUPER_ADMIN_PASSWORD in Vercel Environment Variables.',
          },
          { status: 503 }
        );
      }
      return NextResponse.json(
        { error: 'Invalid Super Admin credentials.' },
        { status: 401 }
      );
    }

    const token = createSuperAdminToken(result.email);
    const res = NextResponse.json({
      authenticated: true,
      email: result.email,
      role: 'super_admin',
    });

    res.cookies.set(SUPER_ADMIN_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 60 * 60 * 24,
    });

    return res;
  } catch (err) {
    return safeErrorResponse(err, 'Failed to authenticate Super Admin');
  }
}

export async function DELETE(req: NextRequest) {
  const token = req.cookies.get(SUPER_ADMIN_COOKIE_NAME)?.value;
  await revokeSuperAdminTokenPersistent(token);

  const res = NextResponse.json({ authenticated: false });
  res.cookies.set(SUPER_ADMIN_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 0,
  });
  return res;
}
