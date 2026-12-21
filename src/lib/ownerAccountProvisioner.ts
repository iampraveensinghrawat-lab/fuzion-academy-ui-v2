import crypto from 'node:crypto';
import type { AcademyRecord } from '@/lib/academiesStore';
import { hashPassword } from '@/lib/security/password';
import {
  getCloudRegistry,
  saveCloudRegistry,
  type SyncedUserRecord,
} from '@/lib/serverSyncRegistry';
import { isSupabaseServerConfigured, supabaseServer } from '@/lib/supabaseServer';

export interface OwnerAccountProvisionResult {
  created: boolean;
  alreadyExists: boolean;
  email: string;
  name: string;
  loginUrl: string;
  temporaryPassword?: string;
}

const UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const LOWER = 'abcdefghijkmnopqrstuvwxyz';
const DIGITS = '23456789';
const ALL_CHARS = UPPER + LOWER + DIGITS;

function randomChar(charset: string): string {
  const idx = crypto.randomBytes(1)[0] % charset.length;
  return charset[idx];
}

function generateTemporaryPassword(): string {
  // Guarantee at least one uppercase, lowercase, and digit across 4 groups of 4 chars
  const chars: string[] = [
    randomChar(UPPER),
    randomChar(LOWER),
    randomChar(DIGITS),
  ];
  while (chars.length < 16) {
    chars.push(randomChar(ALL_CHARS));
  }
  // Fisher-Yates shuffle with crypto.randomBytes
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomBytes(1)[0] % (i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }
  return [
    chars.slice(0, 4).join(''),
    chars.slice(4, 8).join(''),
    chars.slice(8, 12).join(''),
    chars.slice(12, 16).join(''),
  ].join('-');
}

export async function provisionAcademyOwnerAccount(
  academy: AcademyRecord
): Promise<OwnerAccountProvisionResult> {
  const email = academy.ownerEmail.trim().toLowerCase();
  const loginUrl = `/auth/admin/login?academy=${encodeURIComponent(academy.slug)}`;
  const ownerName = academy.founderName?.trim() || `${academy.name} Admin`;

  const registry = await getCloudRegistry(true);
  const existingIdx = registry.users.findIndex(
    (u) => u.role === 'admin' && u.email.trim().toLowerCase() === email
  );

  if (existingIdx >= 0) {
    const existing = registry.users[existingIdx];
    if (!existing.academyId) {
      const updatedUsers = [...registry.users];
      updatedUsers[existingIdx] = {
        ...existing,
        academyId: academy.id,
        academySlug: academy.slug,
      };
      await saveCloudRegistry(updatedUsers, registry.deletedKeys);
    }

    return {
      created: false,
      alreadyExists: true,
      email,
      name: existing.name || ownerName,
      loginUrl,
    };
  }

  const temporaryPassword = generateTemporaryPassword();
  const passwordHash = hashPassword(temporaryPassword);
  const newUserId = crypto.randomUUID();
  const createdDate = new Date().toISOString().slice(0, 10);

  const newOwner: SyncedUserRecord = {
    id: newUserId,
    name: ownerName,
    email,
    mobile: academy.helpline || undefined,
    phone: academy.helpline || undefined,
    role: 'admin',
    status: 'active',
    passwordHash,
    sessionVersion: 1,
    academyId: academy.id,
    academySlug: academy.slug,
    createdDate,
  };

  const nextDeleted = registry.deletedKeys.filter(
    (key) => key.trim().toLowerCase() !== email && key.trim() !== newUserId
  );
  const nextUsers = [...registry.users, newOwner];

  await saveCloudRegistry(nextUsers, nextDeleted);

  if (isSupabaseServerConfigured) {
    try {
      const baseRow = {
        id: newUserId,
        full_name: ownerName,
        email,
        mobile: academy.helpline || null,
        password_hash: passwordHash,
        role: 'admin',
        status: 'active',
        avatar_url: null,
        session_version: 1,
      };
      const { error: withAcademyErr } = await supabaseServer
        .from('user_accounts')
        .upsert([{ ...baseRow, academy_id: academy.id }], { onConflict: 'email' });

      if (withAcademyErr) {
        await supabaseServer
          .from('user_accounts')
          .upsert([baseRow], { onConflict: 'email' });
      }
    } catch {
      // Registry save already completed above
    }
  }

  return {
    created: true,
    alreadyExists: false,
    email,
    name: ownerName,
    loginUrl,
    temporaryPassword,
  };
}
