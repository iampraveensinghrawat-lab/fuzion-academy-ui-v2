import crypto from 'node:crypto';
import { isSupabaseServerConfigured, supabaseServer } from '@/lib/supabaseServer';
import { readPrivateJson, writePrivateJson } from '@/lib/security/privateStorage';
import { decryptSecret, encryptSecret } from '@/lib/security/oauthCrypto';
import {
  DEFAULT_ACADEMY_ID,
  isSameAcademy,
  resolveEffectiveAcademyId,
} from '@/lib/tenantContext';

function isMissingAcademyIdColumn(err: { message?: string } | null | undefined): boolean {
  return Boolean(err?.message?.toLowerCase().includes('academy_id'));
}

export type MeetingProvider = 'google_meet' | 'zoom';
export type MeetingStatus = 'scheduled' | 'live' | 'ended' | 'cancelled';
export type MeetingSource = 'oauth_sync' | 'manual' | 'webhook';
export type IntegrationStatus = 'connected' | 'expired' | 'disconnected';
export type OnlineClassesStorageMode = 'postgres' | 'private_storage' | 'memory';

export interface TeacherIntegrationRecord {
  id: string;
  academyId?: string;
  teacherId: string;
  teacherEmail: string;
  teacherName: string;
  provider: MeetingProvider;
  providerAccountId: string | null;
  providerEmail: string | null;
  accessTokenEnc: string;
  refreshTokenEnc: string | null;
  tokenExpiresAt: string | null;
  scopes: string | null;
  webhookChannelId: string | null;
  webhookResourceId: string | null;
  webhookExpiresAt: string | null;
  status: IntegrationStatus;
  lastSyncedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TeacherIntegrationPublicDTO {
  id: string;
  teacherId: string;
  teacherEmail: string;
  teacherName: string;
  provider: MeetingProvider;
  providerEmail: string | null;
  status: IntegrationStatus;
  lastSyncedAt: string | null;
  updatedAt: string;
}

export interface MeetingParticipantRecord {
  id: string;
  meetingId: string;
  targetType: 'student' | 'batch';
  studentId: string | null;
  studentEmail: string | null;
  studentCode: string | null;
  studentName: string | null;
  batchName: string | null;
  assignedBy: string;
  createdAt: string;
}

export interface MeetingParticipantInput {
  studentId?: string | null;
  studentEmail?: string | null;
  studentCode?: string | null;
  studentName?: string | null;
}

interface StoredMeetingRow {
  id: string;
  academyId?: string;
  teacherId: string;
  teacherEmail: string;
  teacherName: string;
  provider: MeetingProvider;
  externalMeetingId: string;
  title: string;
  description: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  timezone: string;
  joinUrl: string;
  hostUrlEnc: string | null;
  status: MeetingStatus;
  source: MeetingSource;
  syncedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface StaffOnlineMeetingDTO {
  id: string;
  teacherId: string;
  teacherEmail: string;
  teacherName: string;
  provider: MeetingProvider;
  externalMeetingId: string;
  title: string;
  description: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  timezone: string;
  joinUrl: string;
  hostUrl?: string;
  status: MeetingStatus;
  source: MeetingSource;
  syncedAt: string;
  createdAt: string;
  updatedAt: string;
  participants: MeetingParticipantRecord[];
  sharedBatches: string[];
  sharedStudentCount: number;
}

/**
 * Strictly student-safe meeting projection.
 * NEVER includes hostUrl/start_url or other students' PII.
 */
export interface StudentOnlineMeetingDTO {
  id: string;
  provider: MeetingProvider;
  title: string;
  description: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  timezone: string;
  joinUrl: string;
  status: MeetingStatus;
  teacherName: string;
  teacherEmail: string;
  sharedViaBatch?: string;
}

interface FallbackPayload {
  integrations: TeacherIntegrationRecord[];
  meetings: StoredMeetingRow[];
  participants: MeetingParticipantRecord[];
}

const FALLBACK_STORAGE_PATH = 'system/fuzion-online-classes.json';
const EMPTY_PAYLOAD: FallbackPayload = {
  integrations: [],
  meetings: [],
  participants: [],
};

const globalForOnlineClasses = globalThis as unknown as {
  __fuzionOnlineClassesFallback?: FallbackPayload;
  __fuzionOnlineClassesLock?: Promise<void>;
  __fuzionOnlineClassesPgMissingUntil?: number;
};

async function withFallbackLock<T>(fn: () => Promise<T>): Promise<T> {
  const prev = globalForOnlineClasses.__fuzionOnlineClassesLock ?? Promise.resolve();
  let release!: () => void;
  const next = new Promise<void>((resolve) => {
    release = resolve;
  });
  globalForOnlineClasses.__fuzionOnlineClassesLock = prev.then(() => next);
  await prev;
  try {
    return await fn();
  } finally {
    release();
  }
}

function isTableMissingError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  if (err.code === '42P01' || err.code === 'PGRST205') return true;
  const msg = (err.message || '').toLowerCase();
  return msg.includes('does not exist') || msg.includes('schema cache') || msg.includes('could not find the table');
}

function shouldTryPostgres(): boolean {
  if (!isSupabaseServerConfigured) return false;
  const missingUntil = globalForOnlineClasses.__fuzionOnlineClassesPgMissingUntil ?? 0;
  return Date.now() >= missingUntil;
}

function markPostgresTablesMissing(): void {
  // Retry Postgres lookup every 60s so once the user runs the SQL migration it upgrades automatically
  globalForOnlineClasses.__fuzionOnlineClassesPgMissingUntil = Date.now() + 60_000;
}

async function readFallback(): Promise<{ data: FallbackPayload; mode: OnlineClassesStorageMode }> {
  if (isSupabaseServerConfigured) {
    const res = await readPrivateJson<FallbackPayload>(FALLBACK_STORAGE_PATH);
    if (res.ok && res.data) {
      const normalized: FallbackPayload = {
        integrations: Array.isArray(res.data.integrations) ? res.data.integrations : [],
        meetings: Array.isArray(res.data.meetings) ? res.data.meetings : [],
        participants: Array.isArray(res.data.participants) ? res.data.participants : [],
      };
      globalForOnlineClasses.__fuzionOnlineClassesFallback = normalized;
      return { data: normalized, mode: 'private_storage' };
    }
    if (!res.ok && res.notFound) {
      return { data: { ...EMPTY_PAYLOAD }, mode: 'private_storage' };
    }
  }
  const mem = globalForOnlineClasses.__fuzionOnlineClassesFallback ?? {
    integrations: [],
    meetings: [],
    participants: [],
  };
  globalForOnlineClasses.__fuzionOnlineClassesFallback = mem;
  return { data: mem, mode: isSupabaseServerConfigured ? 'private_storage' : 'memory' };
}

async function writeFallback(payload: FallbackPayload): Promise<void> {
  globalForOnlineClasses.__fuzionOnlineClassesFallback = payload;
  if (isSupabaseServerConfigured) {
    await writePrivateJson(FALLBACK_STORAGE_PATH, payload);
  }
}

export function toPublicIntegrationDTO(rec: TeacherIntegrationRecord): TeacherIntegrationPublicDTO {
  return {
    id: rec.id,
    teacherId: rec.teacherId,
    teacherEmail: rec.teacherEmail,
    teacherName: rec.teacherName,
    provider: rec.provider,
    providerEmail: rec.providerEmail,
    status: rec.status,
    lastSyncedAt: rec.lastSyncedAt,
    updatedAt: rec.updatedAt,
  };
}

function computeEffectiveStatus(status: MeetingStatus, startTime: string, endTime: string): MeetingStatus {
  if (status === 'cancelled' || status === 'ended') return status;
  if (status === 'live') return 'live';
  const now = Date.now();
  const startMs = Date.parse(startTime);
  const endMs = Date.parse(endTime);
  if (Number.isFinite(startMs) && Number.isFinite(endMs)) {
    if (now >= startMs && now <= endMs) return 'live';
    if (now > endMs) return 'ended';
  }
  return 'scheduled';
}

function mapPgIntegration(row: Record<string, any>): TeacherIntegrationRecord {
  return {
    id: String(row.id),
    academyId: row.academy_id ? String(row.academy_id) : undefined,
    teacherId: String(row.teacher_id),
    teacherEmail: String(row.teacher_email),
    teacherName: String(row.teacher_name || ''),
    provider: row.provider as MeetingProvider,
    providerAccountId: row.provider_account_id ? String(row.provider_account_id) : null,
    providerEmail: row.provider_email ? String(row.provider_email) : null,
    accessTokenEnc: String(row.access_token_enc || ''),
    refreshTokenEnc: row.refresh_token_enc ? String(row.refresh_token_enc) : null,
    tokenExpiresAt: row.token_expires_at ? String(row.token_expires_at) : null,
    scopes: row.scopes ? String(row.scopes) : null,
    webhookChannelId: row.webhook_channel_id ? String(row.webhook_channel_id) : null,
    webhookResourceId: row.webhook_resource_id ? String(row.webhook_resource_id) : null,
    webhookExpiresAt: row.webhook_expires_at ? String(row.webhook_expires_at) : null,
    status: (row.status || 'connected') as IntegrationStatus,
    lastSyncedAt: row.last_synced_at ? String(row.last_synced_at) : null,
    createdAt: String(row.created_at || new Date().toISOString()),
    updatedAt: String(row.updated_at || new Date().toISOString()),
  };
}

function mapPgMeeting(row: Record<string, any>): StoredMeetingRow {
  return {
    id: String(row.id),
    academyId: row.academy_id ? String(row.academy_id) : undefined,
    teacherId: String(row.teacher_id),
    teacherEmail: String(row.teacher_email),
    teacherName: String(row.teacher_name || 'Faculty'),
    provider: row.provider as MeetingProvider,
    externalMeetingId: String(row.external_meeting_id),
    title: String(row.title),
    description: String(row.description || ''),
    startTime: String(row.start_time),
    endTime: String(row.end_time),
    durationMinutes: Number(row.duration_minutes) || 60,
    timezone: String(row.timezone || 'Asia/Kolkata'),
    joinUrl: String(row.join_url),
    hostUrlEnc: row.host_url ? String(row.host_url) : null,
    status: (row.status || 'scheduled') as MeetingStatus,
    source: (row.source || 'oauth_sync') as MeetingSource,
    syncedAt: String(row.synced_at || row.updated_at || new Date().toISOString()),
    createdAt: String(row.created_at || new Date().toISOString()),
    updatedAt: String(row.updated_at || new Date().toISOString()),
  };
}

function mapPgParticipant(row: Record<string, any>): MeetingParticipantRecord {
  return {
    id: String(row.id),
    meetingId: String(row.meeting_id),
    targetType: row.target_type as 'student' | 'batch',
    studentId: row.student_id ? String(row.student_id) : null,
    studentEmail: row.student_email ? String(row.student_email) : null,
    studentCode: row.student_code ? String(row.student_code) : null,
    studentName: row.student_name ? String(row.student_name) : null,
    batchName: row.batch_name ? String(row.batch_name) : null,
    assignedBy: String(row.assigned_by || ''),
    createdAt: String(row.created_at || new Date().toISOString()),
  };
}

function matchesOwner(
  ownerTeacherId: string,
  ownerTeacherEmail: string,
  userId?: string,
  email?: string
): boolean {
  if (userId && ownerTeacherId === userId) return true;
  if (email && ownerTeacherEmail.trim().toLowerCase() === email.trim().toLowerCase()) return true;
  return false;
}

function toStaffDTO(
  row: StoredMeetingRow,
  participants: MeetingParticipantRecord[]
): StaffOnlineMeetingDTO {
  const decryptedHost = row.hostUrlEnc ? decryptSecret(row.hostUrlEnc) : null;
  const sharedBatches = Array.from(
    new Set(
      participants
        .filter((p) => p.targetType === 'batch' && p.batchName)
        .map((p) => p.batchName as string)
    )
  ).sort((a, b) => a.localeCompare(b));
  const sharedStudentCount = participants.filter((p) => p.targetType === 'student').length;

  return {
    id: row.id,
    teacherId: row.teacherId,
    teacherEmail: row.teacherEmail,
    teacherName: row.teacherName,
    provider: row.provider,
    externalMeetingId: row.externalMeetingId,
    title: row.title,
    description: row.description,
    startTime: row.startTime,
    endTime: row.endTime,
    durationMinutes: row.durationMinutes,
    timezone: row.timezone,
    joinUrl: row.joinUrl,
    ...(decryptedHost ? { hostUrl: decryptedHost } : {}),
    status: computeEffectiveStatus(row.status, row.startTime, row.endTime),
    source: row.source,
    syncedAt: row.syncedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    participants,
    sharedBatches,
    sharedStudentCount,
  };
}

function buildParticipantRows(
  meetingId: string,
  assignedBy: string,
  batches?: string[],
  students?: MeetingParticipantInput[]
): MeetingParticipantRecord[] {
  const now = new Date().toISOString();
  const rows: MeetingParticipantRecord[] = [];
  const seenBatches = new Set<string>();
  const seenStudents = new Set<string>();

  for (const rawBatch of batches || []) {
    const clean = typeof rawBatch === 'string' ? rawBatch.trim().slice(0, 80) : '';
    const key = clean.toLowerCase();
    if (!clean || seenBatches.has(key)) continue;
    seenBatches.add(key);
    rows.push({
      id: crypto.randomUUID(),
      meetingId,
      targetType: 'batch',
      studentId: null,
      studentEmail: null,
      studentCode: null,
      studentName: null,
      batchName: clean,
      assignedBy,
      createdAt: now,
    });
  }

  for (const st of students || []) {
    const studentId = st.studentId?.trim() || null;
    const studentEmail = st.studentEmail?.trim().toLowerCase() || null;
    const studentCode = st.studentCode?.trim().toUpperCase() || null;
    const studentName = st.studentName?.trim().slice(0, 120) || null;
    if (!studentId && !studentEmail && !studentCode) continue;
    const dedupeKey = studentEmail || studentCode || studentId || '';
    if (seenStudents.has(dedupeKey)) continue;
    seenStudents.add(dedupeKey);
    rows.push({
      id: crypto.randomUUID(),
      meetingId,
      targetType: 'student',
      studentId,
      studentEmail,
      studentCode,
      studentName,
      batchName: null,
      assignedBy,
      createdAt: now,
    });
  }

  return rows;
}

function matchStudentParticipant(
  participants: MeetingParticipantRecord[],
  student: { userId: string; email: string; studentCode?: string; batch?: string }
): { matched: boolean; viaBatch?: string } {
  const sId = student.userId.trim();
  const sEmail = student.email.trim().toLowerCase();
  const sCode = student.studentCode?.trim().toUpperCase() || '';
  const sBatch = student.batch?.trim().toLowerCase() || '';

  for (const p of participants) {
    if (p.targetType === 'student') {
      if (p.studentId && p.studentId === sId) return { matched: true };
      if (p.studentEmail && p.studentEmail.trim().toLowerCase() === sEmail) return { matched: true };
      if (sCode && p.studentCode && p.studentCode.trim().toUpperCase() === sCode) {
        return { matched: true };
      }
    }
  }
  if (sBatch) {
    for (const p of participants) {
      if (p.targetType === 'batch' && p.batchName && p.batchName.trim().toLowerCase() === sBatch) {
        return { matched: true, viaBatch: p.batchName };
      }
    }
  }
  return { matched: false };
}

export async function listTeacherIntegrations(filter?: {
  academyId?: string;
  teacherId?: string;
  teacherEmail?: string;
}): Promise<{ integrations: TeacherIntegrationRecord[]; storageMode: OnlineClassesStorageMode }> {
  const targetAcademyId = filter?.academyId ? resolveEffectiveAcademyId(filter.academyId) : undefined;
  if (shouldTryPostgres()) {
    let query = supabaseServer
      .from('teacher_integrations')
      .select('*')
      .order('updated_at', { ascending: false });
    if (targetAcademyId) {
      query = query.eq('academy_id', targetAcademyId);
    }
    let { data, error } = await query;
    if (isMissingAcademyIdColumn(error)) {
      if (!targetAcademyId || targetAcademyId === DEFAULT_ACADEMY_ID) {
        const legacy = await supabaseServer
          .from('teacher_integrations')
          .select('*')
          .order('updated_at', { ascending: false });
        data = legacy.data;
        error = legacy.error;
      } else {
        data = [];
        error = null;
      }
    }
    if (!error && Array.isArray(data)) {
      const mapped = data.map(mapPgIntegration);
      const academyScoped = targetAcademyId
        ? mapped.filter((i) => isSameAcademy(i.academyId, targetAcademyId))
        : mapped;
      const filtered =
        filter?.teacherId || filter?.teacherEmail
          ? academyScoped.filter((i) =>
              matchesOwner(i.teacherId, i.teacherEmail, filter.teacherId, filter.teacherEmail)
            )
          : academyScoped;
      return { integrations: filtered, storageMode: 'postgres' };
    }
    if (isTableMissingError(error)) {
      markPostgresTablesMissing();
    }
  }

  const fb = await readFallback();
  const academyScoped = targetAcademyId
    ? fb.data.integrations.filter((i) => isSameAcademy(i.academyId, targetAcademyId))
    : fb.data.integrations;
  const filtered =
    filter?.teacherId || filter?.teacherEmail
      ? academyScoped.filter((i) =>
          matchesOwner(i.teacherId, i.teacherEmail, filter.teacherId, filter.teacherEmail)
        )
      : academyScoped;
  return { integrations: filtered, storageMode: fb.mode };
}

export async function upsertTeacherIntegration(input: {
  academyId?: string;
  teacherId: string;
  teacherEmail: string;
  teacherName: string;
  provider: MeetingProvider;
  providerAccountId?: string | null;
  providerEmail?: string | null;
  accessToken: string;
  refreshToken?: string | null;
  tokenExpiresAt?: string | null;
  scopes?: string | null;
  webhookChannelId?: string | null;
  webhookResourceId?: string | null;
  webhookExpiresAt?: string | null;
  status?: IntegrationStatus;
  lastSyncedAt?: string | null;
}): Promise<TeacherIntegrationRecord> {
  const now = new Date().toISOString();
  const effectiveAcademyId = resolveEffectiveAcademyId(input.academyId);
  const accessTokenEnc = encryptSecret(input.accessToken);
  const refreshTokenEnc =
    typeof input.refreshToken === 'string' && input.refreshToken
      ? encryptSecret(input.refreshToken)
      : null;

  if (shouldTryPostgres()) {
    const rowPayload: Record<string, any> = {
      academy_id: effectiveAcademyId,
      teacher_id: input.teacherId,
      teacher_email: input.teacherEmail.toLowerCase(),
      teacher_name: input.teacherName,
      provider: input.provider,
      provider_account_id: input.providerAccountId ?? null,
      provider_email: input.providerEmail ?? null,
      access_token_enc: accessTokenEnc,
      token_expires_at: input.tokenExpiresAt ?? null,
      scopes: input.scopes ?? null,
      status: input.status ?? 'connected',
      updated_at: now,
    };
    if (refreshTokenEnc !== null) rowPayload.refresh_token_enc = refreshTokenEnc;
    if (input.webhookChannelId !== undefined) rowPayload.webhook_channel_id = input.webhookChannelId;
    if (input.webhookResourceId !== undefined) rowPayload.webhook_resource_id = input.webhookResourceId;
    if (input.webhookExpiresAt !== undefined) rowPayload.webhook_expires_at = input.webhookExpiresAt;
    if (input.lastSyncedAt !== undefined) rowPayload.last_synced_at = input.lastSyncedAt;

    let { data, error } = await supabaseServer
      .from('teacher_integrations')
      .upsert(rowPayload, { onConflict: 'teacher_id,provider' })
      .select('*')
      .single();

    if (isMissingAcademyIdColumn(error) && effectiveAcademyId === DEFAULT_ACADEMY_ID) {
      const { academy_id: _omit, ...legacyRow } = rowPayload;
      void _omit;
      const legacy = await supabaseServer
        .from('teacher_integrations')
        .upsert(legacyRow, { onConflict: 'teacher_id,provider' })
        .select('*')
        .single();
      data = legacy.data;
      error = legacy.error;
    }

    if (!error && data) {
      return mapPgIntegration(data);
    }
    if (isTableMissingError(error)) {
      markPostgresTablesMissing();
    }
  }

  return withFallbackLock(async () => {
    const fb = await readFallback();
    const idx = fb.data.integrations.findIndex(
      (i) => i.teacherId === input.teacherId && i.provider === input.provider
    );
    const prev = idx >= 0 ? fb.data.integrations[idx] : null;
    const saved: TeacherIntegrationRecord = {
      id: prev?.id || crypto.randomUUID(),
      academyId: effectiveAcademyId,
      teacherId: input.teacherId,
      teacherEmail: input.teacherEmail.toLowerCase(),
      teacherName: input.teacherName,
      provider: input.provider,
      providerAccountId: input.providerAccountId ?? prev?.providerAccountId ?? null,
      providerEmail: input.providerEmail ?? prev?.providerEmail ?? null,
      accessTokenEnc,
      refreshTokenEnc: refreshTokenEnc ?? prev?.refreshTokenEnc ?? null,
      tokenExpiresAt: input.tokenExpiresAt ?? prev?.tokenExpiresAt ?? null,
      scopes: input.scopes ?? prev?.scopes ?? null,
      webhookChannelId:
        input.webhookChannelId !== undefined
          ? input.webhookChannelId
          : prev?.webhookChannelId ?? null,
      webhookResourceId:
        input.webhookResourceId !== undefined
          ? input.webhookResourceId
          : prev?.webhookResourceId ?? null,
      webhookExpiresAt:
        input.webhookExpiresAt !== undefined
          ? input.webhookExpiresAt
          : prev?.webhookExpiresAt ?? null,
      status: input.status ?? 'connected',
      lastSyncedAt: input.lastSyncedAt !== undefined ? input.lastSyncedAt : prev?.lastSyncedAt ?? null,
      createdAt: prev?.createdAt || now,
      updatedAt: now,
    };

    const nextIntegrations = [...fb.data.integrations];
    if (idx >= 0) nextIntegrations[idx] = saved;
    else nextIntegrations.push(saved);

    await writeFallback({ ...fb.data, integrations: nextIntegrations });
    return saved;
  });
}

export async function updateIntegrationSyncMeta(
  integrationId: string,
  patch: {
    accessToken?: string;
    refreshToken?: string | null;
    tokenExpiresAt?: string | null;
    status?: IntegrationStatus;
    lastSyncedAt?: string | null;
  }
): Promise<void> {
  const now = new Date().toISOString();
  if (shouldTryPostgres()) {
    const updatePayload: Record<string, any> = { updated_at: now };
    if (patch.accessToken) updatePayload.access_token_enc = encryptSecret(patch.accessToken);
    if (typeof patch.refreshToken === 'string' && patch.refreshToken) {
      updatePayload.refresh_token_enc = encryptSecret(patch.refreshToken);
    }
    if (patch.tokenExpiresAt !== undefined) updatePayload.token_expires_at = patch.tokenExpiresAt;
    if (patch.status) updatePayload.status = patch.status;
    if (patch.lastSyncedAt !== undefined) updatePayload.last_synced_at = patch.lastSyncedAt;

    const { error } = await supabaseServer
      .from('teacher_integrations')
      .update(updatePayload)
      .eq('id', integrationId);
    if (!error) return;
    if (isTableMissingError(error)) markPostgresTablesMissing();
  }

  await withFallbackLock(async () => {
    const fb = await readFallback();
    const idx = fb.data.integrations.findIndex((i) => i.id === integrationId);
    if (idx === -1) return;
    const prev = fb.data.integrations[idx];
    const next = [...fb.data.integrations];
    next[idx] = {
      ...prev,
      accessTokenEnc: patch.accessToken ? encryptSecret(patch.accessToken) : prev.accessTokenEnc,
      refreshTokenEnc:
        typeof patch.refreshToken === 'string' && patch.refreshToken
          ? encryptSecret(patch.refreshToken)
          : prev.refreshTokenEnc,
      tokenExpiresAt: patch.tokenExpiresAt !== undefined ? patch.tokenExpiresAt : prev.tokenExpiresAt,
      status: patch.status ?? prev.status,
      lastSyncedAt: patch.lastSyncedAt !== undefined ? patch.lastSyncedAt : prev.lastSyncedAt,
      updatedAt: now,
    };
    await writeFallback({ ...fb.data, integrations: next });
  });
}

export async function disconnectTeacherIntegration(
  teacherId: string,
  teacherEmail: string,
  provider: MeetingProvider,
  academyId?: string
): Promise<boolean> {
  const targetAcademyId = academyId ? resolveEffectiveAcademyId(academyId) : undefined;
  if (shouldTryPostgres()) {
    let query = supabaseServer
      .from('teacher_integrations')
      .delete()
      .eq('teacher_id', teacherId)
      .eq('provider', provider);
    if (targetAcademyId) {
      query = query.eq('academy_id', targetAcademyId);
    }
    let { error } = await query;
    if (isMissingAcademyIdColumn(error)) {
      if (!targetAcademyId || targetAcademyId === DEFAULT_ACADEMY_ID) {
        const legacy = await supabaseServer
          .from('teacher_integrations')
          .delete()
          .eq('teacher_id', teacherId)
          .eq('provider', provider);
        error = legacy.error;
      } else {
        return false;
      }
    }
    if (!error) return true;
    if (isTableMissingError(error)) markPostgresTablesMissing();
  }

  return withFallbackLock(async () => {
    const fb = await readFallback();
    const filtered = fb.data.integrations.filter(
      (i) =>
        !(
          i.provider === provider &&
          (!targetAcademyId || isSameAcademy(i.academyId, targetAcademyId)) &&
          matchesOwner(i.teacherId, i.teacherEmail, teacherId, teacherEmail)
        )
    );
    const changed = filtered.length !== fb.data.integrations.length;
    if (changed) {
      await writeFallback({ ...fb.data, integrations: filtered });
    }
    return changed;
  });
}

export async function findTeacherIntegrationByProviderAccount(
  provider: MeetingProvider,
  accountId?: string | null,
  email?: string | null
): Promise<TeacherIntegrationRecord | null> {
  const { integrations } = await listTeacherIntegrations();
  const cleanEmail = email?.trim().toLowerCase() || '';
  return (
    integrations.find((i) => {
      if (i.provider !== provider || i.status === 'disconnected') return false;
      if (accountId && i.providerAccountId && i.providerAccountId === accountId) return true;
      if (cleanEmail && i.providerEmail && i.providerEmail.toLowerCase() === cleanEmail) return true;
      if (cleanEmail && i.teacherEmail.toLowerCase() === cleanEmail) return true;
      return false;
    }) || null
  );
}

export async function findTeacherIntegrationByWebhookChannel(
  channelId: string
): Promise<TeacherIntegrationRecord | null> {
  const { integrations } = await listTeacherIntegrations();
  return (
    integrations.find(
      (i) => i.webhookChannelId === channelId && i.status !== 'disconnected'
    ) || null
  );
}

export async function listMeetingsForStaff(session: {
  userId: string;
  email: string;
  role: 'teacher' | 'admin';
  academyId: string;
}): Promise<{ meetings: StaffOnlineMeetingDTO[]; storageMode: OnlineClassesStorageMode }> {
  const sessionAcademyId = resolveEffectiveAcademyId(session.academyId);
  if (shouldTryPostgres()) {
    let { data: meetingRows, error: mErr } = await supabaseServer
      .from('online_meetings')
      .select('*')
      .eq('academy_id', sessionAcademyId)
      .order('start_time', { ascending: true });

    if (isMissingAcademyIdColumn(mErr)) {
      if (sessionAcademyId === DEFAULT_ACADEMY_ID) {
        const legacy = await supabaseServer
          .from('online_meetings')
          .select('*')
          .order('start_time', { ascending: true });
        meetingRows = legacy.data;
        mErr = legacy.error;
      } else {
        meetingRows = [];
        mErr = null;
      }
    }

    if (!mErr && Array.isArray(meetingRows)) {
      const mappedMeetings = meetingRows
        .map(mapPgMeeting)
        .filter((m) => isSameAcademy(m.academyId, sessionAcademyId))
        .filter((m) =>
          session.role === 'admin'
            ? true
            : matchesOwner(m.teacherId, m.teacherEmail, session.userId, session.email)
        );
      const ids = mappedMeetings.map((m) => m.id);
      let participantsByMeeting = new Map<string, MeetingParticipantRecord[]>();
      if (ids.length > 0) {
        const { data: partRows, error: pErr } = await supabaseServer
          .from('meeting_participants')
          .select('*')
          .in('meeting_id', ids);
        if (!pErr && Array.isArray(partRows)) {
          participantsByMeeting = new Map<string, MeetingParticipantRecord[]>();
          for (const raw of partRows) {
            const p = mapPgParticipant(raw);
            const list = participantsByMeeting.get(p.meetingId) || [];
            list.push(p);
            participantsByMeeting.set(p.meetingId, list);
          }
        }
      }
      return {
        meetings: mappedMeetings.map((m) => toStaffDTO(m, participantsByMeeting.get(m.id) || [])),
        storageMode: 'postgres',
      };
    }
    if (isTableMissingError(mErr)) markPostgresTablesMissing();
  }

  const fb = await readFallback();
  const visible = fb.data.meetings
    .filter((m) => isSameAcademy(m.academyId, sessionAcademyId))
    .filter((m) =>
      session.role === 'admin'
        ? true
        : matchesOwner(m.teacherId, m.teacherEmail, session.userId, session.email)
    )
    .sort((a, b) => Date.parse(a.startTime) - Date.parse(b.startTime));

  const meetings = visible.map((m) =>
    toStaffDTO(
      m,
      fb.data.participants.filter((p) => p.meetingId === m.id)
    )
  );
  return { meetings, storageMode: fb.mode };
}

/**
 * Returns ONLY meetings explicitly shared with the given student (direct or via batch) within the same academy.
 * Strictly omits host_url and never calls decryptSecret().
 */
export async function listMeetingsForStudent(studentIdentity: {
  userId: string;
  email: string;
  academyId: string;
  studentCode?: string;
  batch?: string;
}): Promise<{ meetings: StudentOnlineMeetingDTO[]; storageMode: OnlineClassesStorageMode }> {
  const sessionAcademyId = resolveEffectiveAcademyId(studentIdentity.academyId);
  const projectStudentMeeting = (
    m: StoredMeetingRow,
    viaBatch?: string
  ): StudentOnlineMeetingDTO => ({
    id: m.id,
    provider: m.provider,
    title: m.title,
    description: m.description,
    startTime: m.startTime,
    endTime: m.endTime,
    durationMinutes: m.durationMinutes,
    timezone: m.timezone,
    joinUrl: m.joinUrl,
    status: computeEffectiveStatus(m.status, m.startTime, m.endTime),
    teacherName: m.teacherName,
    teacherEmail: m.teacherEmail,
    ...(viaBatch ? { sharedViaBatch: viaBatch } : {}),
  });

  if (shouldTryPostgres()) {
    // Explicit column list — host_url is NEVER selected for student queries
    let { data: meetingRows, error: mErr } = await supabaseServer
      .from('online_meetings')
      .select(
        'id, academy_id, teacher_id, teacher_email, teacher_name, provider, external_meeting_id, title, description, start_time, end_time, duration_minutes, timezone, join_url, status, source, synced_at, created_at, updated_at'
      )
      .eq('academy_id', sessionAcademyId)
      .neq('status', 'cancelled')
      .order('start_time', { ascending: true });

    if (isMissingAcademyIdColumn(mErr)) {
      if (sessionAcademyId === DEFAULT_ACADEMY_ID) {
        const legacy = await supabaseServer
          .from('online_meetings')
          .select(
            'id, teacher_id, teacher_email, teacher_name, provider, external_meeting_id, title, description, start_time, end_time, duration_minutes, timezone, join_url, status, source, synced_at, created_at, updated_at'
          )
          .neq('status', 'cancelled')
          .order('start_time', { ascending: true });
        meetingRows = legacy.data as typeof meetingRows;
        mErr = legacy.error;
      } else {
        meetingRows = [];
        mErr = null;
      }
    }

    if (!mErr && Array.isArray(meetingRows)) {
      const ids = meetingRows.map((r) => String(r.id));
      const participantsByMeeting = new Map<string, MeetingParticipantRecord[]>();
      if (ids.length > 0) {
        const { data: partRows, error: pErr } = await supabaseServer
          .from('meeting_participants')
          .select('*')
          .in('meeting_id', ids);
        if (!pErr && Array.isArray(partRows)) {
          for (const raw of partRows) {
            const p = mapPgParticipant(raw);
            const list = participantsByMeeting.get(p.meetingId) || [];
            list.push(p);
            participantsByMeeting.set(p.meetingId, list);
          }
        }
      }

      const result: StudentOnlineMeetingDTO[] = [];
      for (const raw of meetingRows) {
        const m = mapPgMeeting(raw);
        if (!isSameAcademy(m.academyId, sessionAcademyId)) continue;
        const match = matchStudentParticipant(
          participantsByMeeting.get(m.id) || [],
          studentIdentity
        );
        if (match.matched) {
          result.push(projectStudentMeeting(m, match.viaBatch));
        }
      }
      return { meetings: result, storageMode: 'postgres' };
    }
    if (isTableMissingError(mErr)) markPostgresTablesMissing();
  }

  const fb = await readFallback();
  const sorted = [...fb.data.meetings]
    .filter((m) => m.status !== 'cancelled' && isSameAcademy(m.academyId, sessionAcademyId))
    .sort((a, b) => Date.parse(a.startTime) - Date.parse(b.startTime));

  const result: StudentOnlineMeetingDTO[] = [];
  for (const m of sorted) {
    const parts = fb.data.participants.filter((p) => p.meetingId === m.id);
    const match = matchStudentParticipant(parts, studentIdentity);
    if (match.matched) {
      result.push(projectStudentMeeting(m, match.viaBatch));
    }
  }
  return { meetings: result, storageMode: fb.mode };
}

export async function createOrUpsertMeeting(input: {
  academyId?: string;
  teacherId: string;
  teacherEmail: string;
  teacherName: string;
  provider: MeetingProvider;
  externalMeetingId: string;
  title: string;
  description?: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  timezone?: string;
  joinUrl: string;
  hostUrl?: string | null;
  status?: MeetingStatus;
  source: MeetingSource;
  batches?: string[];
  students?: MeetingParticipantInput[];
  assignedBy?: string;
  replaceParticipantsOnConflict?: boolean;
}): Promise<StaffOnlineMeetingDTO> {
  const now = new Date().toISOString();
  const effectiveAcademyId = resolveEffectiveAcademyId(input.academyId);
  const hostUrlEnc =
    typeof input.hostUrl === 'string' && input.hostUrl.trim()
      ? encryptSecret(input.hostUrl.trim())
      : null;

  if (shouldTryPostgres()) {
    const upsertRow: Record<string, any> = {
      academy_id: effectiveAcademyId,
      teacher_id: input.teacherId,
      teacher_email: input.teacherEmail.toLowerCase(),
      teacher_name: input.teacherName,
      provider: input.provider,
      external_meeting_id: input.externalMeetingId,
      title: input.title.trim().slice(0, 180),
      description: (input.description || '').trim().slice(0, 2000),
      start_time: input.startTime,
      end_time: input.endTime,
      duration_minutes: Math.max(1, Math.min(1440, Math.round(input.durationMinutes))),
      timezone: input.timezone || 'Asia/Kolkata',
      join_url: input.joinUrl,
      status: input.status || 'scheduled',
      source: input.source,
      synced_at: now,
      updated_at: now,
    };
    if (hostUrlEnc !== null) upsertRow.host_url = hostUrlEnc;

    let { data: savedRow, error: mErr } = await supabaseServer
      .from('online_meetings')
      .upsert(upsertRow, { onConflict: 'teacher_id,provider,external_meeting_id' })
      .select('*')
      .single();

    if (isMissingAcademyIdColumn(mErr) && effectiveAcademyId === DEFAULT_ACADEMY_ID) {
      const { academy_id: _omit, ...legacyRow } = upsertRow;
      void _omit;
      const legacy = await supabaseServer
        .from('online_meetings')
        .upsert(legacyRow, { onConflict: 'teacher_id,provider,external_meeting_id' })
        .select('*')
        .single();
      savedRow = legacy.data;
      mErr = legacy.error;
    }

    if (!mErr && savedRow) {
      const meeting = mapPgMeeting(savedRow);
      if (input.replaceParticipantsOnConflict || (input.batches?.length || 0) > 0 || (input.students?.length || 0) > 0) {
        if (input.replaceParticipantsOnConflict) {
          await supabaseServer.from('meeting_participants').delete().eq('meeting_id', meeting.id);
        }
        const newParts = buildParticipantRows(
          meeting.id,
          input.assignedBy || input.teacherEmail,
          input.batches,
          input.students
        );
        if (newParts.length > 0) {
          await supabaseServer.from('meeting_participants').insert(
            newParts.map((p) => ({
              id: p.id,
              meeting_id: p.meetingId,
              target_type: p.targetType,
              student_id: p.studentId,
              student_email: p.studentEmail,
              student_code: p.studentCode,
              student_name: p.studentName,
              batch_name: p.batchName,
              assigned_by: p.assignedBy,
              created_at: p.createdAt,
            }))
          );
        }
      }

      const { data: partRows } = await supabaseServer
        .from('meeting_participants')
        .select('*')
        .eq('meeting_id', meeting.id);
      return toStaffDTO(
        meeting,
        Array.isArray(partRows) ? partRows.map(mapPgParticipant) : []
      );
    }
    if (isTableMissingError(mErr)) markPostgresTablesMissing();
  }

  return withFallbackLock(async () => {
    const fb = await readFallback();
    const idx = fb.data.meetings.findIndex(
      (m) =>
        m.teacherId === input.teacherId &&
        m.provider === input.provider &&
        m.externalMeetingId === input.externalMeetingId
    );
    const prev = idx >= 0 ? fb.data.meetings[idx] : null;
    const saved: StoredMeetingRow = {
      id: prev?.id || crypto.randomUUID(),
      academyId: effectiveAcademyId,
      teacherId: input.teacherId,
      teacherEmail: input.teacherEmail.toLowerCase(),
      teacherName: input.teacherName,
      provider: input.provider,
      externalMeetingId: input.externalMeetingId,
      title: input.title.trim().slice(0, 180),
      description: (input.description || '').trim().slice(0, 2000),
      startTime: input.startTime,
      endTime: input.endTime,
      durationMinutes: Math.max(1, Math.min(1440, Math.round(input.durationMinutes))),
      timezone: input.timezone || 'Asia/Kolkata',
      joinUrl: input.joinUrl,
      hostUrlEnc: hostUrlEnc ?? prev?.hostUrlEnc ?? null,
      status: input.status || prev?.status || 'scheduled',
      source: input.source,
      syncedAt: now,
      createdAt: prev?.createdAt || now,
      updatedAt: now,
    };

    const nextMeetings = [...fb.data.meetings];
    if (idx >= 0) nextMeetings[idx] = saved;
    else nextMeetings.push(saved);

    let nextParticipants = [...fb.data.participants];
    const hasNewSharing = (input.batches?.length || 0) > 0 || (input.students?.length || 0) > 0;
    if (input.replaceParticipantsOnConflict) {
      nextParticipants = nextParticipants.filter((p) => p.meetingId !== saved.id);
    }
    if (input.replaceParticipantsOnConflict || (!prev && hasNewSharing)) {
      const createdParts = buildParticipantRows(
        saved.id,
        input.assignedBy || input.teacherEmail,
        input.batches,
        input.students
      );
      nextParticipants.push(...createdParts);
    }

    await writeFallback({
      ...fb.data,
      meetings: nextMeetings,
      participants: nextParticipants,
    });
    return toStaffDTO(
      saved,
      nextParticipants.filter((p) => p.meetingId === saved.id)
    );
  });
}

export async function updateMeetingById(
  id: string,
  session: { userId: string; email: string; role: 'teacher' | 'admin'; academyId: string },
  patch: {
    title?: string;
    description?: string;
    startTime?: string;
    endTime?: string;
    durationMinutes?: number;
    joinUrl?: string;
    hostUrl?: string | null;
    status?: MeetingStatus;
    sharing?: {
      batches?: string[];
      students?: MeetingParticipantInput[];
    };
  }
): Promise<{ status: 'ok'; meeting: StaffOnlineMeetingDTO } | { status: 'not_found' | 'forbidden' }> {
  const now = new Date().toISOString();
  const sessionAcademyId = resolveEffectiveAcademyId(session.academyId);

  if (shouldTryPostgres()) {
    const { data: existingRaw, error: getErr } = await supabaseServer
      .from('online_meetings')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (!getErr) {
      if (!existingRaw) return { status: 'not_found' };
      const existing = mapPgMeeting(existingRaw);
      if (!isSameAcademy(existing.academyId, sessionAcademyId)) {
        return { status: 'forbidden' };
      }
      if (
        session.role !== 'admin' &&
        !matchesOwner(existing.teacherId, existing.teacherEmail, session.userId, session.email)
      ) {
        return { status: 'forbidden' };
      }

      const updateFields: Record<string, any> = { updated_at: now };
      if (patch.title !== undefined) updateFields.title = patch.title.trim().slice(0, 180);
      if (patch.description !== undefined) updateFields.description = patch.description.trim().slice(0, 2000);
      if (patch.startTime !== undefined) updateFields.start_time = patch.startTime;
      if (patch.endTime !== undefined) updateFields.end_time = patch.endTime;
      if (patch.durationMinutes !== undefined) {
        updateFields.duration_minutes = Math.max(1, Math.min(1440, Math.round(patch.durationMinutes)));
      }
      if (patch.joinUrl !== undefined) updateFields.join_url = patch.joinUrl;
      if (patch.hostUrl !== undefined) {
        updateFields.host_url =
          patch.hostUrl && patch.hostUrl.trim() ? encryptSecret(patch.hostUrl.trim()) : null;
      }
      if (patch.status !== undefined) updateFields.status = patch.status;

      const { data: updatedRaw } = await supabaseServer
        .from('online_meetings')
        .update(updateFields)
        .eq('id', id)
        .select('*')
        .single();

      if (patch.sharing) {
        await supabaseServer.from('meeting_participants').delete().eq('meeting_id', id);
        const newParts = buildParticipantRows(
          id,
          session.email,
          patch.sharing.batches,
          patch.sharing.students
        );
        if (newParts.length > 0) {
          await supabaseServer.from('meeting_participants').insert(
            newParts.map((p) => ({
              id: p.id,
              meeting_id: p.meetingId,
              target_type: p.targetType,
              student_id: p.studentId,
              student_email: p.studentEmail,
              student_code: p.studentCode,
              student_name: p.studentName,
              batch_name: p.batchName,
              assigned_by: p.assignedBy,
              created_at: p.createdAt,
            }))
          );
        }
      }

      const { data: partRows } = await supabaseServer
        .from('meeting_participants')
        .select('*')
        .eq('meeting_id', id);

      const finalMeeting = updatedRaw ? mapPgMeeting(updatedRaw) : existing;
      return {
        status: 'ok',
        meeting: toStaffDTO(
          finalMeeting,
          Array.isArray(partRows) ? partRows.map(mapPgParticipant) : []
        ),
      };
    }
    if (isTableMissingError(getErr)) markPostgresTablesMissing();
  }

  return withFallbackLock(async () => {
    const fb = await readFallback();
    const idx = fb.data.meetings.findIndex((m) => m.id === id);
    if (idx === -1) return { status: 'not_found' as const };
    const existing = fb.data.meetings[idx];
    if (!isSameAcademy(existing.academyId, sessionAcademyId)) {
      return { status: 'forbidden' as const };
    }
    if (
      session.role !== 'admin' &&
      !matchesOwner(existing.teacherId, existing.teacherEmail, session.userId, session.email)
    ) {
      return { status: 'forbidden' as const };
    }

    const updated: StoredMeetingRow = {
      ...existing,
      title: patch.title !== undefined ? patch.title.trim().slice(0, 180) : existing.title,
      description:
        patch.description !== undefined
          ? patch.description.trim().slice(0, 2000)
          : existing.description,
      startTime: patch.startTime ?? existing.startTime,
      endTime: patch.endTime ?? existing.endTime,
      durationMinutes:
        patch.durationMinutes !== undefined
          ? Math.max(1, Math.min(1440, Math.round(patch.durationMinutes)))
          : existing.durationMinutes,
      joinUrl: patch.joinUrl ?? existing.joinUrl,
      hostUrlEnc:
        patch.hostUrl !== undefined
          ? patch.hostUrl && patch.hostUrl.trim()
            ? encryptSecret(patch.hostUrl.trim())
            : null
          : existing.hostUrlEnc,
      status: patch.status ?? existing.status,
      updatedAt: now,
    };

    const nextMeetings = [...fb.data.meetings];
    nextMeetings[idx] = updated;

    let nextParticipants = [...fb.data.participants];
    if (patch.sharing) {
      nextParticipants = nextParticipants.filter((p) => p.meetingId !== id);
      nextParticipants.push(
        ...buildParticipantRows(id, session.email, patch.sharing.batches, patch.sharing.students)
      );
    }

    await writeFallback({
      ...fb.data,
      meetings: nextMeetings,
      participants: nextParticipants,
    });
    return {
      status: 'ok' as const,
      meeting: toStaffDTO(
        updated,
        nextParticipants.filter((p) => p.meetingId === id)
      ),
    };
  });
}

export async function deleteMeetingById(
  id: string,
  session: { userId: string; email: string; role: 'teacher' | 'admin'; academyId: string }
): Promise<'ok' | 'not_found' | 'forbidden'> {
  const sessionAcademyId = resolveEffectiveAcademyId(session.academyId);
  if (shouldTryPostgres()) {
    let { data: existingRaw, error: getErr } = await supabaseServer
      .from('online_meetings')
      .select('id, academy_id, teacher_id, teacher_email')
      .eq('id', id)
      .maybeSingle();

    if (isMissingAcademyIdColumn(getErr)) {
      if (sessionAcademyId !== DEFAULT_ACADEMY_ID) {
        return 'forbidden';
      }
      const legacy = await supabaseServer
        .from('online_meetings')
        .select('id, teacher_id, teacher_email')
        .eq('id', id)
        .maybeSingle();
      existingRaw = legacy.data as typeof existingRaw;
      getErr = legacy.error;
    }

    if (!getErr) {
      if (!existingRaw) return 'not_found';
      if (!isSameAcademy((existingRaw as { academy_id?: string | null }).academy_id, sessionAcademyId)) {
        return 'forbidden';
      }
      if (
        session.role !== 'admin' &&
        !matchesOwner(
          String(existingRaw.teacher_id),
          String(existingRaw.teacher_email),
          session.userId,
          session.email
        )
      ) {
        return 'forbidden';
      }
      await supabaseServer.from('online_meetings').delete().eq('id', id);
      return 'ok';
    }
    if (isTableMissingError(getErr)) markPostgresTablesMissing();
  }

  return withFallbackLock(async () => {
    const fb = await readFallback();
    const existing = fb.data.meetings.find((m) => m.id === id);
    if (!existing) return 'not_found' as const;
    if (!isSameAcademy(existing.academyId, sessionAcademyId)) {
      return 'forbidden' as const;
    }
    if (
      session.role !== 'admin' &&
      !matchesOwner(existing.teacherId, existing.teacherEmail, session.userId, session.email)
    ) {
      return 'forbidden' as const;
    }
    await writeFallback({
      ...fb.data,
      meetings: fb.data.meetings.filter((m) => m.id !== id),
      participants: fb.data.participants.filter((p) => p.meetingId !== id),
    });
    return 'ok' as const;
  });
}

export async function applyWebhookMeetingStatus(
  provider: MeetingProvider,
  externalMeetingId: string,
  status: MeetingStatus
): Promise<boolean> {
  const now = new Date().toISOString();
  if (shouldTryPostgres()) {
    const { error } = await supabaseServer
      .from('online_meetings')
      .update({ status, source: 'webhook', synced_at: now, updated_at: now })
      .eq('provider', provider)
      .eq('external_meeting_id', externalMeetingId);
    if (!error) return true;
    if (isTableMissingError(error)) markPostgresTablesMissing();
  }

  return withFallbackLock(async () => {
    const fb = await readFallback();
    let changed = false;
    const nextMeetings = fb.data.meetings.map((m) => {
      if (m.provider === provider && m.externalMeetingId === externalMeetingId) {
        changed = true;
        return { ...m, status, source: 'webhook' as const, syncedAt: now, updatedAt: now };
      }
      return m;
    });
    if (changed) {
      await writeFallback({ ...fb.data, meetings: nextMeetings });
    }
    return changed;
  });
}

export async function deleteMeetingByExternalId(
  provider: MeetingProvider,
  externalMeetingId: string
): Promise<boolean> {
  if (shouldTryPostgres()) {
    const { error } = await supabaseServer
      .from('online_meetings')
      .delete()
      .eq('provider', provider)
      .eq('external_meeting_id', externalMeetingId);
    if (!error) return true;
    if (isTableMissingError(error)) markPostgresTablesMissing();
  }

  return withFallbackLock(async () => {
    const fb = await readFallback();
    const removedIds = new Set(
      fb.data.meetings
        .filter((m) => m.provider === provider && m.externalMeetingId === externalMeetingId)
        .map((m) => m.id)
    );
    if (removedIds.size === 0) return false;
    await writeFallback({
      ...fb.data,
      meetings: fb.data.meetings.filter((m) => !removedIds.has(m.id)),
      participants: fb.data.participants.filter((p) => !removedIds.has(p.meetingId)),
    });
    return true;
  });
}
