import { supabaseServer, isSupabaseServerConfigured } from '@/lib/supabaseServer';

export const PRIVATE_STATE_BUCKET = 'fuzion-private-state';
export const LEGACY_PUBLIC_BUCKET = 'study-materials';

const globalForPrivateStorage = globalThis as unknown as {
  __fuzionPrivateBucketReady?: Promise<boolean>;
};

function isNotFoundError(err: { message?: string; statusCode?: string | number; status?: number } | null | undefined): boolean {
  if (!err) return false;
  const code = Number(err.statusCode ?? err.status ?? 0);
  if (code === 400 || code === 404) {
    // Supabase Storage often returns HTTP 400 with "Object not found" for missing objects
    if (code === 404) return true;
  }
  const msg = (err.message || '').toLowerCase();
  return (
    msg.includes('not found') ||
    msg.includes('no such key') ||
    msg.includes('does not exist') ||
    msg.includes('object not found')
  );
}

/**
 * Ensures the non-public `fuzion-private-state` storage bucket exists.
 * Note: Fails gracefully when Supabase is not configured in local dev.
 */
export async function ensurePrivateStateBucket(): Promise<boolean> {
  if (!isSupabaseServerConfigured) {
    return false;
  }
  if (!globalForPrivateStorage.__fuzionPrivateBucketReady) {
    globalForPrivateStorage.__fuzionPrivateBucketReady = (async () => {
      try {
        const { data: existing, error: getErr } = await supabaseServer.storage.getBucket(
          PRIVATE_STATE_BUCKET
        );
        if (existing && !getErr) {
          if (existing.public) {
            await supabaseServer.storage.updateBucket(PRIVATE_STATE_BUCKET, { public: false });
          }
          return true;
        }

        const { error: createErr } = await supabaseServer.storage.createBucket(
          PRIVATE_STATE_BUCKET,
          { public: false }
        );
        if (createErr && !createErr.message?.toLowerCase().includes('already exists')) {
          console.error('[privateStorage] Failed to create private bucket:', createErr.message);
          return false;
        }
        return true;
      } catch (err: any) {
        console.error('[privateStorage] Bucket initialization error:', err?.message || err);
        return false;
      }
    })();
  }

  const ready = await globalForPrivateStorage.__fuzionPrivateBucketReady;
  if (!ready) {
    // Allow retry on next call if bucket setup failed transiently
    globalForPrivateStorage.__fuzionPrivateBucketReady = undefined;
  }
  return ready;
}

export type PrivateJsonReadResult<T> =
  | { ok: true; data: T }
  | { ok: false; notFound: boolean; error?: string };

/**
 * Reads JSON state strictly from `fuzion-private-state`.
 * Performs a one-time automatic migration if legacy data still exists in `study-materials`,
 * and immediately deletes the legacy public object after migrating.
 */
export async function readPrivateJson<T>(objectPath: string): Promise<PrivateJsonReadResult<T>> {
  if (!isSupabaseServerConfigured) {
    return { ok: false, notFound: true, error: 'Supabase server is not configured' };
  }

  const bucketReady = await ensurePrivateStateBucket();
  if (!bucketReady) {
    return { ok: false, notFound: false, error: 'Private storage bucket unavailable' };
  }

  try {
    const { data: privateBlob, error: privateErr } = await supabaseServer.storage
      .from(PRIVATE_STATE_BUCKET)
      .download(objectPath);

    if (privateBlob && !privateErr) {
      const text = await privateBlob.text();
      return { ok: true, data: JSON.parse(text) as T };
    }

    if (privateErr && !isNotFoundError(privateErr)) {
      return { ok: false, notFound: false, error: privateErr.message };
    }

    // One-time migration from legacy public bucket if present
    const { data: legacyBlob, error: legacyErr } = await supabaseServer.storage
      .from(LEGACY_PUBLIC_BUCKET)
      .download(objectPath);

    if (legacyBlob && !legacyErr) {
      const text = await legacyBlob.text();
      const parsed = JSON.parse(text) as T;

      const { error: migrateUploadErr } = await supabaseServer.storage
        .from(PRIVATE_STATE_BUCKET)
        .upload(objectPath, text, {
          contentType: 'application/json',
          upsert: true,
        });

      if (!migrateUploadErr) {
        await supabaseServer.storage
          .from(LEGACY_PUBLIC_BUCKET)
          .remove([objectPath])
          .catch(() => {});
      }

      return { ok: true, data: parsed };
    }

    if (legacyErr && !isNotFoundError(legacyErr)) {
      return { ok: false, notFound: false, error: legacyErr.message };
    }

    return { ok: false, notFound: true };
  } catch (err: any) {
    return { ok: false, notFound: false, error: err?.message || 'Failed to read private JSON' };
  }
}

/**
 * Writes JSON state to `fuzion-private-state` and cleans up any legacy copy in `study-materials`.
 */
export async function writePrivateJson(
  objectPath: string,
  data: unknown
): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseServerConfigured) {
    return { ok: false, error: 'Supabase server is not configured' };
  }

  const bucketReady = await ensurePrivateStateBucket();
  if (!bucketReady) {
    return { ok: false, error: 'Private storage bucket unavailable' };
  }

  try {
    const payload = JSON.stringify(data);
    const { error } = await supabaseServer.storage
      .from(PRIVATE_STATE_BUCKET)
      .upload(objectPath, payload, {
        contentType: 'application/json',
        upsert: true,
      });

    if (error) {
      return { ok: false, error: error.message };
    }

    // Best-effort cleanup of any legacy public object
    await supabaseServer.storage
      .from(LEGACY_PUBLIC_BUCKET)
      .remove([objectPath])
      .catch(() => {});

    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Failed to write private JSON' };
  }
}
