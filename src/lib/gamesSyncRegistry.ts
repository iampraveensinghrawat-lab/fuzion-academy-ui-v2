import { readPrivateJson, writePrivateJson } from '@/lib/security/privateStorage';

export interface SyncedGameRecord {
  id: string;
  academyId?: string;
  title: string;
  category: string;
  cefrLevel: string;
  description: string;
  questionsCount: number;
  xpReward: number;
  filePath: string;
  isCustom?: boolean;
  isPopular?: boolean;
}

export interface CloudGamesPayload {
  games: SyncedGameRecord[];
  deletedIds: string[];
}

const GAMES_SYNC_PATH = 'system/fuzion-games-sync.json';

const globalForGames = globalThis as typeof globalThis & {
  __fuzionGamesCache?: CloudGamesPayload;
  __fuzionGamesLock?: Promise<void>;
};

async function withGamesLock<T>(fn: () => Promise<T>): Promise<T> {
  const prev = globalForGames.__fuzionGamesLock ?? Promise.resolve();
  let release!: () => void;
  const next = new Promise<void>((resolve) => {
    release = resolve;
  });
  globalForGames.__fuzionGamesLock = prev.then(() => next);
  await prev;
  try {
    return await fn();
  } finally {
    release();
  }
}

export async function getCloudGamesRegistry(failOnError = false): Promise<CloudGamesPayload> {
  const res = await readPrivateJson<Partial<CloudGamesPayload>>(GAMES_SYNC_PATH);
  if (res.ok) {
    const payload: CloudGamesPayload = {
      games: Array.isArray(res.data?.games) ? res.data.games : [],
      deletedIds: Array.isArray(res.data?.deletedIds) ? res.data.deletedIds : [],
    };
    globalForGames.__fuzionGamesCache = payload;
    return payload;
  }
  if (!res.ok && res.notFound) {
    const empty: CloudGamesPayload = { games: [], deletedIds: [] };
    globalForGames.__fuzionGamesCache = empty;
    return empty;
  }
  if (failOnError) {
    throw new Error(res.error || 'Failed to load cloud games registry');
  }
  return globalForGames.__fuzionGamesCache || { games: [], deletedIds: [] };
}

async function saveCloudGamesRegistry(payload: CloudGamesPayload): Promise<boolean> {
  const deletedSet = new Set(payload.deletedIds.map((id) => id.trim()).filter(Boolean));
  const cleanPayload: CloudGamesPayload = {
    games: payload.games.filter((g) => !deletedSet.has(g.id)),
    deletedIds: Array.from(deletedSet),
  };
  const res = await writePrivateJson(GAMES_SYNC_PATH, cleanPayload);
  if (res.ok) {
    globalForGames.__fuzionGamesCache = cleanPayload;
    return true;
  }
  return false;
}

export async function upsertCloudGame(
  game: SyncedGameRecord
): Promise<CloudGamesPayload> {
  return withGamesLock(async () => {
    const current = await getCloudGamesRegistry(true);
    const deletedIds = current.deletedIds.filter((id) => id !== game.id);
    const exists = current.games.some((g) => g.id === game.id);
    const games = exists
      ? current.games.map((g) => (g.id === game.id ? { ...g, ...game } : g))
      : [game, ...current.games];
    const next = { games, deletedIds };
    await saveCloudGamesRegistry(next);
    return next;
  });
}

export async function deleteCloudGame(id: string): Promise<CloudGamesPayload> {
  return withGamesLock(async () => {
    const current = await getCloudGamesRegistry(true);
    const deletedIds = Array.from(new Set([...current.deletedIds, id]));
    const games = current.games.filter((g) => g.id !== id);
    const next = { games, deletedIds };
    await saveCloudGamesRegistry(next);
    return next;
  });
}
