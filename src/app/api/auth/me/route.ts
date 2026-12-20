import { NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/security/session';
import { getCloudRegistry, sanitizeUserRecord } from '@/lib/serverSyncRegistry';
import { safeErrorResponse } from '@/lib/security/errorHandler';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const session = getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ authenticated: false }, { status: 401 });
    }

    const registry = await getCloudRegistry(true);
    const matched = registry.users.find(
      (u) =>
        (u.id === session.userId ||
          u.email.trim().toLowerCase() === session.email.trim().toLowerCase()) &&
        u.role === session.role
    );

    if (!matched) {
      return NextResponse.json({ authenticated: false }, { status: 401 });
    }

    return NextResponse.json(
      { authenticated: true, user: sanitizeUserRecord(matched) },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  } catch (err: any) {
    return safeErrorResponse(err, 'Failed to read current session', 500);
  }
}
