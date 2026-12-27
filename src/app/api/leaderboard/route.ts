import { NextRequest, NextResponse } from 'next/server';
import { getCloudRegistry } from '@/lib/serverSyncRegistry';
import { getSessionFromRequest } from '@/lib/security/session';
import {
  computeEarnedXp,
  findMatchingActivity,
  readActivityMapFresh,
} from '@/lib/xpEngine';
import { isSameAcademy, resolveSessionAcademyId } from '@/lib/tenantContext';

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

    const sessionAcademyId = resolveSessionAcademyId(session);
    const isStaff = session.role === 'admin' || session.role === 'teacher';
    const [cloud, activityMap] = await Promise.all([
      getCloudRegistry(),
      readActivityMapFresh(),
    ]);
    const deletedSet = new Set(cloud.deletedKeys);

    const enriched = cloud.users
      .filter((u) => u.role === 'student')
      .filter((u) => isSameAcademy(u.academyId, sessionAcademyId))
      .filter((u) => !deletedSet.has(u.id) && !(u.email && deletedSet.has(u.email.toLowerCase())))
      .map((u) => {
        const matched = findMatchingActivity(activityMap, {
          id: u.id,
          email: u.email,
          studentCode: u.studentCode,
        });
        return { user: u, realXp: computeEarnedXp(matched) };
      })
      .sort((a, b) => b.realXp - a.realXp);

    const entries: LeaderboardEntry[] = enriched.map(({ user: u, realXp }, idx) => {
      if (isStaff) {
        return {
          id: u.id,
          rank: idx + 1,
          name: u.name || 'Student',
          batch: u.batch || 'B1-Evening',
          cefrLevel: u.cefrLevel || 'B1 Intermediate',
          xp: realXp,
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
        xp: realXp,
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
      { students: entries, totalStudents: entries.length },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  } catch (error) {
    console.error('[api/leaderboard] GET failed:', error);
    return NextResponse.json({ students: [], totalStudents: 0 }, { status: 200 });
  }
}
