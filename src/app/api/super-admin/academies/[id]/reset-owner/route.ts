import { NextRequest, NextResponse } from 'next/server';
import { getSuperAdminSessionFromRequest } from '@/lib/security/superAdminSession';
import { safeErrorResponse } from '@/lib/security/errorHandler';
import { getAcademyById, updateAcademy } from '@/lib/academiesStore';
import { resetAcademyOwnerCredentials } from '@/lib/ownerAccountProvisioner';
import { writeSuperAdminAuditLog } from '@/lib/saasPlatformStore';

export const dynamic = 'force-dynamic';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = getSuperAdminSessionFromRequest(req);
  if (!session) {
    return NextResponse.json(
      { error: 'Super Admin authentication required' },
      { status: 401 }
    );
  }

  try {
    const { id } = await context.params;
    const academy = await getAcademyById(id);
    if (!academy) {
      return NextResponse.json({ error: 'Academy not found.' }, { status: 404 });
    }

    const body = await req.json().catch(() => ({}));
    const newEmail =
      typeof body?.newEmail === 'string' && body.newEmail.trim().includes('@')
        ? body.newEmail.trim().toLowerCase()
        : undefined;

    const ownerAccount = await resetAcademyOwnerCredentials(academy, newEmail);

    if (newEmail && newEmail !== academy.ownerEmail.toLowerCase()) {
      await updateAcademy({ id: academy.id, ownerEmail: newEmail }).catch(() => {});
    }

    await writeSuperAdminAuditLog({
      actorEmail: session.email,
      academyId: academy.id,
      action: 'RESET_OWNER_PASSWORD',
      details: {
        slug: academy.slug,
        ownerEmail: ownerAccount.email,
        emailChanged: Boolean(newEmail && newEmail !== academy.ownerEmail.toLowerCase()),
      },
    });

    return NextResponse.json({ ownerAccount });
  } catch (err) {
    return safeErrorResponse(err, 'Failed to reset owner credentials');
  }
}
