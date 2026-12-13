import { NextRequest, NextResponse } from 'next/server';
import { getCloudRegistry } from '@/lib/serverSyncRegistry';
import { getSessionFromRequest } from '@/lib/security/session';

export const dynamic = 'force-dynamic';

export interface LeaderboardEntry {
  id?: string;
  rank?: number;
  name: string;
  batch: string;
  cefrLevel: string;
  xp: number;
  attendance?: number;
  testMarks?: string;
  status?: string;
  isCurrentUser?: boolean;
}

export async function GET(req: NextRequest) {
  try {
    const session = getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const isStaff = session.role === 'admin' || session.role === 'teacher';
    const cloud = await getCloudRegistry();
    const deletedSet = new Set(cloud.deletedKeys);

    const sorted = cloud.users
      .filter((u) => u.role === 'student')
      .filter((u) => !deletedSet.has(u.id) && !(u.email && deletedSet.has(u.email.toLowerCase())))
      .sort((a, b) => (typeof b.xp === 'number' ? b.xp : 200) - (typeof a.xp === 'number' ? a.xp : 200));

    const entries: LeaderboardEntry[] = sorted.map((u, idx) => {
      if (isStaff) {
        return {
          id: u.id,
          rank: idx + 1,
          name: u.name || 'Student',
          batch: u.batch || 'B1-Evening',
          cefrLevel: u.cefrLevel || 'B1 Intermediate',
          xp: typeof u.xp === 'number' ? u.xp : 200,
          attendance:
            typeof u.attendance === 'number'
              ? u.attendance
              : typeof u.attendanceRate === 'number'
                ? u.attendanceRate
                : 100,
          testMarks: u.testMarks || 'Pending',
          status: u.status || 'active',
        };
      }

      const isSelf =
        u.id === session.userId ||
        (u.email && u.email.toLowerCase() === session.email.toLowerCase());

      return {
        rank: idx + 1,
        name: u.name || 'Student',
        batch: u.batch || 'B1-Evening',
        cefrLevel: u.cefrLevel || 'B1 Intermediate',
        xp: typeof u.xp === 'number' ? u.xp : 200,
        ...(isSelf
          ? {
              isCurrentUser: true,
              attendance:
                typeof u.attendance === 'number'
                  ? u.attendance
                  : typeof u.attendanceRate === 'number'
                    ? u.attendanceRate
                    : 100,
              testMarks: u.testMarks || 'Pending',
            }
          : {}),
      };
    });

    return NextResponse.json(
      { students: entries },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  } catch (error) {
    console.error('[api/leaderboard] GET failed:', error);
    return NextResponse.json({ students: [] }, { status: 200 });
  }
}
