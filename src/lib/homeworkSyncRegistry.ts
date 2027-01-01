import { readPrivateJson, writePrivateJson } from '@/lib/security/privateStorage';

export interface CloudHomeworkItem {
  id: string;
  academyId?: string;
  title: string;
  description?: string;
  batch: string;
  studentCode?: string; // 'ALL' or specific e.g. 'FA-STU-107'
  studentName?: string;
  dueDate: string;
  assignedBy: string;
  createdAt: string;
  completedByCodes: string[];
  attachmentUrl?: string;
  attachmentTitle?: string;
  attachmentFileName?: string;
  materialId?: string;
}

const HOMEWORK_PATH = 'system/fuzion-homework-sync.json';

const globalForHw = globalThis as typeof globalThis & {
  __fuzionHomeworkCache?: CloudHomeworkItem[];
  __fuzionHomeworkLock?: Promise<void>;
};

async function withHomeworkLock<T>(fn: () => Promise<T>): Promise<T> {
  const prev = globalForHw.__fuzionHomeworkLock ?? Promise.resolve();
  let release!: () => void;
  const next = new Promise<void>((resolve) => {
    release = resolve;
  });
  globalForHw.__fuzionHomeworkLock = prev.then(() => next);
  await prev;
  try {
    return await fn();
  } finally {
    release();
  }
}

export async function getCloudHomeworks(failOnError = false): Promise<CloudHomeworkItem[]> {
  const res = await readPrivateJson<{ homeworks?: CloudHomeworkItem[] }>(HOMEWORK_PATH);
  if (res.ok && Array.isArray(res.data?.homeworks)) {
    globalForHw.__fuzionHomeworkCache = res.data.homeworks;
    return res.data.homeworks;
  }
  if (!res.ok && res.notFound) {
    globalForHw.__fuzionHomeworkCache = [];
    return [];
  }
  if (!res.ok && failOnError) {
    throw new Error(res.error || 'Failed to load cloud homework registry');
  }
  return globalForHw.__fuzionHomeworkCache || [];
}

async function saveCloudHomeworks(homeworks: CloudHomeworkItem[]): Promise<boolean> {
  const res = await writePrivateJson(HOMEWORK_PATH, { homeworks });
  if (res.ok) {
    globalForHw.__fuzionHomeworkCache = homeworks;
    return true;
  }
  return false;
}

export async function createCloudHomework(
  item: CloudHomeworkItem
): Promise<{ homeworks: CloudHomeworkItem[]; saved: boolean }> {
  return withHomeworkLock(async () => {
    const current = await getCloudHomeworks(true);
    const updated = [item, ...current];
    const saved = await saveCloudHomeworks(updated);
    return { homeworks: updated, saved };
  });
}

export async function toggleCloudHomeworkCompletion(params: {
  id: string;
  studentKey: string;
  completed?: boolean;
}): Promise<{ item: CloudHomeworkItem | null; homeworks: CloudHomeworkItem[] }> {
  return withHomeworkLock(async () => {
    const current = await getCloudHomeworks(true);
    const cleanKey = params.studentKey.trim().toUpperCase();
    let updatedItem: CloudHomeworkItem | null = null;

    const updated = current.map((hw) => {
      if (hw.id !== params.id) return hw;
      const existingSet = new Set(
        (hw.completedByCodes || []).map((k) => k.trim().toUpperCase()).filter(Boolean)
      );
      const nextCompleted =
        typeof params.completed === 'boolean' ? params.completed : !existingSet.has(cleanKey);

      if (nextCompleted) {
        existingSet.add(cleanKey);
      } else {
        existingSet.delete(cleanKey);
      }

      updatedItem = {
        ...hw,
        completedByCodes: Array.from(existingSet),
      };
      return updatedItem;
    });

    if (updatedItem) {
      await saveCloudHomeworks(updated);
    }
    return { item: updatedItem, homeworks: updated };
  });
}

export async function deleteCloudHomework(
  id: string
): Promise<{ homeworks: CloudHomeworkItem[]; deleted: boolean }> {
  return withHomeworkLock(async () => {
    const current = await getCloudHomeworks(true);
    const remaining = current.filter((hw) => hw.id !== id);
    const deleted = remaining.length !== current.length;
    if (deleted) {
      await saveCloudHomeworks(remaining);
    }
    return { homeworks: remaining, deleted };
  });
}
