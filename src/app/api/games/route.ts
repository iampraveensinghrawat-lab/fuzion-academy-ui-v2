import fs from 'node:fs';
import path from 'node:path';
import { NextRequest, NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabaseServer';
import { validateGameInput } from '@/lib/security/validator';
import { safeErrorResponse } from '@/lib/security/errorHandler';
import {
  FILE_UPLOAD_LIMITS,
  validateHtmlGameContent,
  sanitizeUploadFilename,
} from '@/lib/security/fileUploadSecurity';
import { getSessionFromRequest } from '@/lib/security/session';
import { GAMES_CATALOG } from '@/lib/gamesData';
import {
  deleteCloudGame,
  getCloudGamesRegistry,
  SyncedGameRecord,
  upsertCloudGame,
} from '@/lib/gamesSyncRegistry';
import {
  DEFAULT_ACADEMY_ID,
  isSameAcademy,
  resolveSessionAcademyId,
} from '@/lib/tenantContext';

export const dynamic = 'force-dynamic';

function isMissingAcademyIdColumn(error: { message?: string } | null | undefined): boolean {
  return Boolean(error?.message?.toLowerCase().includes('academy_id'));
}

async function uploadGameHtmlToStorage(
  buffer: Buffer,
  fileName: string
): Promise<string> {
  const timestamp = Date.now();
  const safeBase = sanitizeUploadFilename(fileName, 'html');
  const storagePath = `${timestamp}_${safeBase}`;

  // Try 'games' bucket first (auto-creating if missing), fallback cleanly to 'study-materials/games/...'
  const primary = await supabaseServer.storage
    .from('games')
    .upload(storagePath, buffer, { contentType: 'text/html', upsert: true });

  if (!primary.error) {
    const { data } = supabaseServer.storage.from('games').getPublicUrl(storagePath);
    return data.publicUrl;
  }

  await supabaseServer.storage.createBucket('games', { public: true }).catch(() => {});
  const retryPrimary = await supabaseServer.storage
    .from('games')
    .upload(storagePath, buffer, { contentType: 'text/html', upsert: true });

  if (!retryPrimary.error) {
    const { data } = supabaseServer.storage.from('games').getPublicUrl(storagePath);
    return data.publicUrl;
  }

  const fallbackPath = `games/${storagePath}`;
  const fallback = await supabaseServer.storage
    .from('study-materials')
    .upload(fallbackPath, buffer, { contentType: 'text/html', upsert: true });

  if (!fallback.error) {
    const { data } = supabaseServer.storage
      .from('study-materials')
      .getPublicUrl(fallbackPath);
    return data.publicUrl;
  }

  throw new Error(
    retryPrimary.error?.message || primary.error?.message || fallback.error?.message || 'Cloud storage upload failed'
  );
}

export async function GET(req: NextRequest) {
  try {
    const session = getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const sessionAcademyId = resolveSessionAcademyId(session);
    const isDefault = sessionAcademyId === DEFAULT_ACADEMY_ID;

    const dbRes = await supabaseServer
      .from('games')
      .select('*')
      .eq('academy_id', sessionAcademyId)
      .order('created_at', { ascending: false });

    let dbData: any[] | null = dbRes.data;
    let dbError: { message?: string } | null = dbRes.error;

    if (isMissingAcademyIdColumn(dbError)) {
      if (isDefault) {
        const legacy = await supabaseServer
          .from('games')
          .select('*')
          .order('created_at', { ascending: false });
        dbData = legacy.data;
        dbError = legacy.error;
      } else {
        dbData = [];
        dbError = null;
      }
    }

    const cloudRegistry = await getCloudGamesRegistry();

    const deletedSet = new Set(cloudRegistry.deletedIds);
    const mergedMap = new Map<string, SyncedGameRecord>();

    if (!dbError && Array.isArray(dbData)) {
      for (const g of dbData) {
        if (!g?.id || deletedSet.has(g.id)) continue;
        if (!isSameAcademy(g.academy_id, sessionAcademyId)) continue;
        mergedMap.set(g.id, {
          id: g.id,
          academyId: g.academy_id || sessionAcademyId,
          title: g.title,
          category: g.category,
          cefrLevel: g.cefr_level || 'B1 Intermediate',
          description: g.description,
          questionsCount: g.questions_count || 50,
          xpReward: g.xp_reward || 50,
          filePath: g.file_url,
          isCustom: true,
          isPopular: true,
        });
      }
    }

    // Cloud storage overrides/additions take precedence (strictly scoped to caller's academy)
    for (const cg of cloudRegistry.games) {
      if (!cg?.id || deletedSet.has(cg.id)) continue;
      if (!isSameAcademy(cg.academyId, sessionAcademyId)) continue;
      mergedMap.set(cg.id, cg);
    }

    // Auto-discover any local HTML files in public/games/ not already in GAMES_CATALOG or cloud
    try {
      const publicGamesDir = path.join(process.cwd(), 'public', 'games');
      if (fs.existsSync(publicGamesDir)) {
        const knownPaths = new Set<string>([
          ...GAMES_CATALOG.map((g) => g.filePath),
          ...Array.from(mergedMap.values()).map((g) => g.filePath),
        ]);
        const files = fs.readdirSync(publicGamesDir).filter((f) => f.toLowerCase().endsWith('.html'));
        for (const file of files) {
          const filePath = `/games/${file}`;
          if (knownPaths.has(filePath)) continue;
          const id = `local-${file.replace(/\.html$/i, '').replace(/[^a-z0-9]+/gi, '-').toLowerCase()}`;
          if (deletedSet.has(id) || mergedMap.has(id)) continue;
          const cleanTitle = file
            .replace(/\.html$/i, '')
            .replace(/[_-]+/g, ' ')
            .replace(/\s+/g, ' ')
            .trim()
            .replace(/\b\w/g, (c) => c.toUpperCase());
          mergedMap.set(id, {
            id,
            title: cleanTitle,
            category: 'Speaking',
            cefrLevel: 'B1 Intermediate',
            description: `Interactive English learning game: ${cleanTitle}`,
            questionsCount: 50,
            xpReward: 50,
            filePath,
            isCustom: true,
            isPopular: false,
          });
        }
      }
    } catch {
      // Ignore fs read errors in serverless environments
    }

    return NextResponse.json(
      {
        games: Array.from(mergedMap.values()),
        deletedIds: cloudRegistry.deletedIds,
      },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  } catch (err: any) {
    return safeErrorResponse(err, 'Failed to fetch games catalog', 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }
    if (session.role !== 'teacher' && session.role !== 'admin') {
      return NextResponse.json(
        { error: 'Forbidden: teacher or admin access required' },
        { status: 403 }
      );
    }

    const contentType = req.headers.get('content-type') || '';

    // A. Direct JSON Metadata Registration
    if (contentType.includes('application/json')) {
      const body = await req.json();
      const validation = validateGameInput(body, false);
      if (!validation.success || !validation.data) {
        return NextResponse.json(
          { error: 'Invalid input schema', details: validation.errors },
          { status: 400 }
        );
      }

      const { title, category, cefrLevel, description, questionsCount, xpReward, fileUrl } =
        validation.data;

      const sessionAcademyId = resolveSessionAcademyId(session);
      const gameId = `game-${Date.now()}`;
      const newGame: SyncedGameRecord = {
        id: gameId,
        academyId: sessionAcademyId,
        title,
        category,
        cefrLevel,
        description: description || `Custom interactive game added by faculty: ${title}`,
        questionsCount,
        xpReward,
        filePath: fileUrl,
        isCustom: true,
        isPopular: true,
      };

      await upsertCloudGame(newGame);

      const { error: insertErr } = await supabaseServer.from('games').insert([
        {
          id: gameId,
          academy_id: sessionAcademyId,
          title,
          category,
          cefr_level: cefrLevel,
          description: newGame.description,
          questions_count: questionsCount,
          xp_reward: xpReward,
          file_url: fileUrl,
          is_custom: true,
        },
      ]);
      if (isMissingAcademyIdColumn(insertErr) && sessionAcademyId === DEFAULT_ACADEMY_ID) {
        await supabaseServer.from('games').insert([
          {
            id: gameId,
            title,
            category,
            cefr_level: cefrLevel,
            description: newGame.description,
            questions_count: questionsCount,
            xp_reward: xpReward,
            file_url: fileUrl,
            is_custom: true,
          },
        ]);
      }

      return NextResponse.json({
        success: true,
        game: newGame,
        message: 'Game successfully registered in cloud catalog!',
      });
    }

    // B. FormData Upload via Server
    const contentLengthHeader = req.headers.get('content-length');
    if (contentLengthHeader) {
      const declaredBytes = Number(contentLengthHeader);
      if (
        Number.isFinite(declaredBytes) &&
        declaredBytes > FILE_UPLOAD_LIMITS.htmlMaxBytes + 64 * 1024
      ) {
        return NextResponse.json(
          { error: 'Payload too large: exceeds maximum allowed HTML game size' },
          { status: 413 }
        );
      }
    }

    const formData = await req.formData();
    const file = formData.get('file') as File | null;
    const rawTitle = (formData.get('title') as string) || '';
    const rawCategory = (formData.get('category') as string) || 'Speaking';
    const rawCefrLevel = (formData.get('cefrLevel') as string) || 'B1 Intermediate';
    const rawDescription = (formData.get('description') as string) || '';
    const rawXpReward = formData.get('xpReward') ?? '50';
    const rawQuestionsCount = formData.get('questionsCount') ?? '50';

    if (!file) {
      return NextResponse.json({ error: 'No HTML file provided' }, { status: 400 });
    }

    if (file.size <= 0 || file.size > FILE_UPLOAD_LIMITS.htmlMaxBytes) {
      return NextResponse.json(
        { error: 'Payload too large: exceeds maximum allowed HTML game size' },
        { status: 413 }
      );
    }

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    const contentCheck = validateHtmlGameContent(buffer, file.name);
    if (!contentCheck.valid) {
      return NextResponse.json({ error: contentCheck.error }, { status: 400 });
    }

    const cleanFallbackTitle = file.name.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' ').slice(0, 120);
    const metaValidation = validateGameInput(
      {
        title: rawTitle.trim() || cleanFallbackTitle,
        category: rawCategory,
        cefrLevel: rawCefrLevel,
        description:
          rawDescription.trim() ||
          `Custom interactive game added by faculty: ${rawTitle.trim() || cleanFallbackTitle}`,
        questionsCount: rawQuestionsCount,
        xpReward: rawXpReward,
        fileUrl: '/games/placeholder.html',
      },
      false
    );

    if (!metaValidation.success || !metaValidation.data) {
      return NextResponse.json(
        { error: metaValidation.errors?.[0] || 'Invalid game metadata', details: metaValidation.errors },
        { status: 400 }
      );
    }

    const sessionAcademyId = resolveSessionAcademyId(session);
    const publicUrl = await uploadGameHtmlToStorage(buffer, file.name);
    const gameId = `game-${Date.now()}`;

    const newGame: SyncedGameRecord = {
      id: gameId,
      academyId: sessionAcademyId,
      title: metaValidation.data.title,
      category: metaValidation.data.category,
      cefrLevel: metaValidation.data.cefrLevel,
      description: metaValidation.data.description,
      questionsCount: metaValidation.data.questionsCount,
      xpReward: metaValidation.data.xpReward,
      filePath: publicUrl,
      isCustom: true,
      isPopular: true,
    };

    await upsertCloudGame(newGame);

    const { error: insertErr } = await supabaseServer.from('games').insert([
      {
        id: gameId,
        academy_id: sessionAcademyId,
        title: newGame.title,
        category: newGame.category,
        cefr_level: newGame.cefrLevel,
        description: newGame.description,
        questions_count: newGame.questionsCount,
        xp_reward: newGame.xpReward,
        file_url: publicUrl,
        is_custom: true,
      },
    ]);
    if (isMissingAcademyIdColumn(insertErr) && sessionAcademyId === DEFAULT_ACADEMY_ID) {
      await supabaseServer.from('games').insert([
        {
          id: gameId,
          title: newGame.title,
          category: newGame.category,
          cefr_level: newGame.cefrLevel,
          description: newGame.description,
          questions_count: newGame.questionsCount,
          xp_reward: newGame.xpReward,
          file_url: publicUrl,
          is_custom: true,
        },
      ]);
    }

    return NextResponse.json({
      success: true,
      game: newGame,
      message: 'HTML Game successfully uploaded to cloud storage and registered across all devices!',
    });
  } catch (error: any) {
    return safeErrorResponse(error, 'Failed to process HTML game upload', 500);
  }
}

export async function PUT(req: NextRequest) {
  try {
    const session = getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }
    if (session.role !== 'teacher' && session.role !== 'admin') {
      return NextResponse.json(
        { error: 'Forbidden: teacher or admin access required' },
        { status: 403 }
      );
    }

    const contentType = req.headers.get('content-type') || '';
    let payloadBody: Record<string, any> = {};

    if (contentType.includes('multipart/form-data')) {
      const contentLengthHeader = req.headers.get('content-length');
      if (contentLengthHeader) {
        const declaredBytes = Number(contentLengthHeader);
        if (
          Number.isFinite(declaredBytes) &&
          declaredBytes > FILE_UPLOAD_LIMITS.htmlMaxBytes + 64 * 1024
        ) {
          return NextResponse.json(
            { error: 'Payload too large: exceeds maximum allowed HTML game size' },
            { status: 413 }
          );
        }
      }

      const formData = await req.formData();
      const file = formData.get('file') as File | null;
      const existingFileUrl = ((formData.get('fileUrl') as string) || '').trim();
      let resolvedFileUrl = existingFileUrl;

      if (file) {
        if (file.size <= 0 || file.size > FILE_UPLOAD_LIMITS.htmlMaxBytes) {
          return NextResponse.json(
            { error: 'Payload too large: exceeds maximum allowed HTML game size' },
            { status: 413 }
          );
        }
        const bytes = await file.arrayBuffer();
        const buffer = Buffer.from(bytes);
        const contentCheck = validateHtmlGameContent(buffer, file.name);
        if (!contentCheck.valid) {
          return NextResponse.json({ error: contentCheck.error }, { status: 400 });
        }
        resolvedFileUrl = await uploadGameHtmlToStorage(buffer, file.name);
      }

      payloadBody = {
        id: formData.get('id'),
        title: formData.get('title'),
        category: formData.get('category'),
        cefrLevel: formData.get('cefrLevel'),
        description: formData.get('description'),
        questionsCount: formData.get('questionsCount'),
        xpReward: formData.get('xpReward'),
        fileUrl: resolvedFileUrl,
      };
    } else {
      payloadBody = await req.json();
    }

    const validation = validateGameInput(payloadBody, true);
    if (!validation.success || !validation.data) {
      return NextResponse.json(
        { error: validation.errors?.[0] || 'Invalid input schema', details: validation.errors },
        { status: 400 }
      );
    }

    const sessionAcademyId = resolveSessionAcademyId(session);
    const { id, title, category, cefrLevel, description, questionsCount, xpReward, fileUrl } =
      validation.data;

    // Prevent cross-academy overwrite of another academy's custom game
    const existingRegistry = await getCloudGamesRegistry();
    const existingCloud = existingRegistry.games.find((g) => g.id === id!);
    if (existingCloud && !isSameAcademy(existingCloud.academyId, sessionAcademyId)) {
      return NextResponse.json(
        { error: 'Forbidden: cross-academy access denied' },
        { status: 403 }
      );
    }

    const updatedGame: SyncedGameRecord = {
      id: id!,
      academyId: sessionAcademyId,
      title,
      category,
      cefrLevel,
      description,
      questionsCount,
      xpReward,
      filePath: fileUrl,
      isCustom: true,
      isPopular: true,
    };

    await upsertCloudGame(updatedGame);

    const { error: upsertErr } = await supabaseServer
      .from('games')
      .upsert([
        {
          id: id!,
          academy_id: sessionAcademyId,
          title,
          category,
          cefr_level: cefrLevel,
          description,
          questions_count: questionsCount,
          xp_reward: xpReward,
          file_url: fileUrl,
          is_custom: true,
        },
      ]);
    if (isMissingAcademyIdColumn(upsertErr) && sessionAcademyId === DEFAULT_ACADEMY_ID) {
      await supabaseServer
        .from('games')
        .upsert([
          {
            id: id!,
            title,
            category,
            cefr_level: cefrLevel,
            description,
            questions_count: questionsCount,
            xp_reward: xpReward,
            file_url: fileUrl,
            is_custom: true,
          },
        ]);
    }

    return NextResponse.json({
      success: true,
      game: updatedGame,
      message: 'Activity / Game updated successfully!',
    });
  } catch (err: any) {
    return safeErrorResponse(err, 'Failed to update game', 500);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const session = getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }
    if (session.role !== 'teacher' && session.role !== 'admin') {
      return NextResponse.json(
        { error: 'Forbidden: teacher or admin access required' },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id')?.trim();

    if (!id || id.length > 100) {
      return NextResponse.json({ error: 'Valid Game ID required' }, { status: 400 });
    }

    const sessionAcademyId = resolveSessionAcademyId(session);
    const existingRegistry = await getCloudGamesRegistry();
    const existingCloud = existingRegistry.games.find((g) => g.id === id);
    if (existingCloud && !isSameAcademy(existingCloud.academyId, sessionAcademyId)) {
      return NextResponse.json(
        { error: 'Forbidden: cross-academy access denied' },
        { status: 403 }
      );
    }

    const { data: existingDb, error: dbLookupErr } = await supabaseServer
      .from('games')
      .select('id, academy_id')
      .eq('id', id)
      .maybeSingle();

    if (!isMissingAcademyIdColumn(dbLookupErr) && existingDb) {
      if (!isSameAcademy((existingDb as { academy_id?: string | null }).academy_id, sessionAcademyId)) {
        return NextResponse.json(
          { error: 'Forbidden: cross-academy access denied' },
          { status: 403 }
        );
      }
    }

    const next = await deleteCloudGame(id);
    if (isMissingAcademyIdColumn(dbLookupErr)) {
      if (sessionAcademyId === DEFAULT_ACADEMY_ID) {
        await supabaseServer.from('games').delete().eq('id', id);
      }
    } else {
      await supabaseServer.from('games').delete().eq('id', id).eq('academy_id', sessionAcademyId);
    }

    return NextResponse.json({
      success: true,
      deletedIds: next.deletedIds,
      message: 'Game removed from cloud catalog',
    });
  } catch (err: any) {
    return safeErrorResponse(err, 'Failed to remove game', 500);
  }
}
