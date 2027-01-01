import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  buildCenterGameStoragePath,
  extractGameStoragePathFromUrl,
  getVisibleMasterToggleKeys,
  isPathOwnedByAcademy,
  resolveGamesAccess,
} from '../src/lib/studyLibraryAccess.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

function readRepoFile(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

test('Master Feature Toggles visibility: English shows both shared libraries & uploaders, General hides both shared libraries', () => {
  const allKeys = [
    'portal_access_enabled',
    'ai_speaking_coach_enabled',
    'games_library_enabled',
    'html_game_uploader_enabled',
    'shared_pdf_library_enabled',
    'pdf_uploader_enabled',
    'fee_collection_enabled',
  ];

  const englishVisible = getVisibleMasterToggleKeys('english', allKeys);
  assert.ok(englishVisible.includes('shared_pdf_library_enabled'));
  assert.ok(englishVisible.includes('games_library_enabled'));
  assert.ok(englishVisible.includes('pdf_uploader_enabled'));
  assert.ok(englishVisible.includes('html_game_uploader_enabled'));
  assert.deepEqual(englishVisible, allKeys);

  const generalVisible = getVisibleMasterToggleKeys('general', allKeys);
  assert.equal(generalVisible.includes('shared_pdf_library_enabled'), false);
  assert.equal(generalVisible.includes('games_library_enabled'), false);
  assert.equal(generalVisible.includes('pdf_uploader_enabled'), true);
  assert.equal(generalVisible.includes('html_game_uploader_enabled'), true);
  assert.deepEqual(generalVisible, [
    'portal_access_enabled',
    'ai_speaking_coach_enabled',
    'html_game_uploader_enabled',
    'pdf_uploader_enabled',
    'fee_collection_enabled',
  ]);
});

test('resolveGamesAccess handles all 8 English and Non-English flag combinations', () => {
  const cases = [
    {
      input: { academyCategory: 'english', gamesLibrary: true, htmlGameUploader: true },
      expected: { canViewSharedEslGames: true, canUploadHtmlGames: true, hasGamesArcade: true },
    },
    {
      input: { academyCategory: 'english', gamesLibrary: true, htmlGameUploader: false },
      expected: { canViewSharedEslGames: true, canUploadHtmlGames: false, hasGamesArcade: true },
    },
    {
      input: { academyCategory: 'english', gamesLibrary: false, htmlGameUploader: true },
      expected: { canViewSharedEslGames: false, canUploadHtmlGames: true, hasGamesArcade: true },
    },
    {
      input: { academyCategory: 'english', gamesLibrary: false, htmlGameUploader: false },
      expected: { canViewSharedEslGames: false, canUploadHtmlGames: false, hasGamesArcade: false },
    },
    {
      input: { academyCategory: 'general', gamesLibrary: true, htmlGameUploader: true },
      expected: { canViewSharedEslGames: false, canUploadHtmlGames: true, hasGamesArcade: true },
    },
    {
      input: { academyCategory: 'general', gamesLibrary: true, htmlGameUploader: false },
      expected: { canViewSharedEslGames: false, canUploadHtmlGames: false, hasGamesArcade: false },
    },
    {
      input: { academyCategory: 'general', gamesLibrary: false, htmlGameUploader: true },
      expected: { canViewSharedEslGames: false, canUploadHtmlGames: true, hasGamesArcade: true },
    },
    {
      input: { academyCategory: 'general', gamesLibrary: false, htmlGameUploader: false },
      expected: { canViewSharedEslGames: false, canUploadHtmlGames: false, hasGamesArcade: false },
    },
  ];

  for (const tc of cases) {
    assert.deepEqual(
      resolveGamesAccess(tc.input),
      tc.expected,
      `Failed for ${JSON.stringify(tc.input)}`
    );
  }
});

test('buildCenterGameStoragePath, isPathOwnedByAcademy, and extractGameStoragePathFromUrl enforce strict center-ID isolation', () => {
  const centerA = '11111111-1111-4111-8111-111111111111';
  const centerB = '22222222-2222-4222-8222-222222222222';

  const centerAPath = buildCenterGameStoragePath(centerA, '1700000000_Math_Quiz.html');
  assert.equal(centerAPath, `${centerA}/1700000000_Math_Quiz.html`);
  assert.equal(
    buildCenterGameStoragePath(centerA, 'Physics Lab.htm'),
    `${centerA}/Physics_Lab.htm`
  );

  // Directory prefixes & Windows backslashes stripped cleanly to center-owned basename
  assert.equal(
    buildCenterGameStoragePath(centerA, '../../secret/Quiz Game.html'),
    `${centerA}/Quiz_Game.html`
  );
  assert.equal(
    buildCenterGameStoragePath(centerA, 'folder\\sub\\Drill.html'),
    `${centerA}/Drill.html`
  );

  // Invalid filenames or traversal academy IDs rejected
  assert.throws(() => buildCenterGameStoragePath('../evil', 'quiz.html'));
  assert.throws(() => buildCenterGameStoragePath(centerA, '../'));
  assert.throws(() => buildCenterGameStoragePath(centerA, 'notes.pdf'));
  assert.throws(() => buildCenterGameStoragePath(centerA, 'payload.js'));
  assert.throws(() => buildCenterGameStoragePath(centerA, '..'));

  // Cross-tenant & traversal ownership denials
  assert.equal(isPathOwnedByAcademy(centerAPath, centerA), true);
  assert.equal(isPathOwnedByAcademy(`/${centerAPath}`, centerA), true);
  assert.equal(isPathOwnedByAcademy(centerAPath, centerB), false);
  assert.equal(isPathOwnedByAcademy(`${centerA}/../${centerB}/quiz.html`, centerA), false);
  assert.equal(isPathOwnedByAcademy(`${centerA}\\quiz.html`, centerA), false);
  assert.equal(isPathOwnedByAcademy(`${centerA}/%2e%2e/${centerB}/quiz.html`, centerA), false);
  assert.equal(isPathOwnedByAcademy(`${centerA}%2f..%2f${centerB}%2fquiz.html`, centerA), false);
  assert.equal(isPathOwnedByAcademy('flat_game.html', centerA), false);
  assert.equal(isPathOwnedByAcademy(`${centerA}-copy/quiz.html`, centerA), false);
  assert.equal(isPathOwnedByAcademy(`${centerA}//quiz.html`, centerA), false);
  assert.equal(isPathOwnedByAcademy(`${centerA}/quiz.html`, '../evil'), false);

  // Cloud storage URL extraction for both 'games' bucket and 'study-materials/games/' prefix
  const gamesBucketUrl = `https://example.supabase.co/storage/v1/object/public/games/${centerA}/My%20Quiz.html`;
  assert.equal(extractGameStoragePathFromUrl(gamesBucketUrl), `${centerA}/My Quiz.html`);

  const fallbackBucketUrl = `https://example.supabase.co/storage/v1/object/public/study-materials/games/${centerB}/Science_Quiz.html`;
  assert.equal(extractGameStoragePathFromUrl(fallbackBucketUrl), `${centerB}/Science_Quiz.html`);

  const encodedTraversalUrl = `https://example.supabase.co/storage/v1/object/public/games/${centerA}/%2e%2e/${centerB}/Secret.html`;
  const extractedTraversal = extractGameStoragePathFromUrl(encodedTraversalUrl);
  assert.ok(extractedTraversal !== null);
  assert.equal(isPathOwnedByAcademy(extractedTraversal, centerA), false);

  // Non-game cloud URLs and local paths return null
  assert.equal(
    extractGameStoragePathFromUrl(
      `https://example.supabase.co/storage/v1/object/public/study-materials/${centerA}/notes.pdf`
    ),
    null
  );
  assert.equal(
    extractGameStoragePathFromUrl(
      'https://example.supabase.co/storage/v1/object/public/study-materials/games/'
    ),
    null
  );
  assert.equal(extractGameStoragePathFromUrl('/games/grammar_galaxy_the_alien_ambassador.html'), null);
});

test('Static audit: /api/games enforces html_game_uploader_enabled, academy access, center-ID folders, and shared ESL gating', () => {
  const src = readRepoFile('src/app/api/games/route.ts');

  assert.match(src, /checkAcademyAccessById\(sessionAcademyId\)/);
  assert.match(src, /checkAcademyServiceEnabled\(\s*sessionAcademyId,\s*'html_game_uploader_enabled'/);
  assert.match(src, /HTML Game Uploader is disabled for this coaching center\./);
  assert.match(src, /resolveGamesAccess\(/);
  assert.match(src, /if \(!gamesAccess\.hasGamesArcade\)/);
  assert.match(src, /if \(gamesAccess\.canViewSharedEslGames\)/);
  assert.match(src, /buildCenterGameStoragePath\(/);
  assert.match(src, /`games\/\$\{centerScopedPath\}`/);
  assert.match(src, /isGameStorageUrlOwnedByAcademy\(/);
  assert.match(src, /isPathOwnedByAcademy\(/);
  assert.match(src, /isSameAcademy\(/);
  assert.match(src, /\.eq\('academy_id',\s*sessionAcademyId\)/);

  // POST, PUT, and DELETE must each invoke the html_game_uploader_enabled guard
  const guardCalls = src.match(/enforceHtmlGameUploaderEnabled\(sessionAcademyId\)/g) || [];
  assert.ok(
    guardCalls.length >= 3,
    `Expected >=3 enforceHtmlGameUploaderEnabled calls, got ${guardCalls.length}`
  );
});

test('Static audit: /api/game-runner enforces academy access, games access, traversal denial, and isPathOwnedByAcademy', () => {
  const src = readRepoFile('src/app/api/game-runner/route.ts');

  assert.match(src, /resolveSessionAcademyId\(session\)/);
  assert.match(src, /checkAcademyAccessById\(sessionAcademyId\)/);
  assert.match(src, /resolveGamesAccess\(/);
  assert.match(src, /if \(!gamesAccess\.hasGamesArcade\)/);
  assert.match(src, /extractGameStoragePathFromUrl\(/);
  assert.match(src, /isPathOwnedByAcademy\(storagePath,\s*sessionAcademyId\)/);
  assert.match(src, /Forbidden: cross-academy game access denied/);
  assert.match(src, /%2e/);
});

test('Static audit: Super Admin hides games_library_enabled for general centers and forces false server-side', () => {
  const superAdminPage = readRepoFile('src/app/super-admin/page.tsx');
  assert.match(superAdminPage, /html_game_uploader_enabled/);
  assert.match(superAdminPage, /item\.key === 'games_library_enabled'/);
  assert.match(superAdminPage, /games_library_enabled:\s*false/);
  assert.match(superAdminPage, /visibleFeatureItems/);

  const academiesApi = readRepoFile('src/app/api/super-admin/academies/route.ts');
  assert.match(academiesApi, /games_library_enabled:\s*false/);
});

test('Static audit: FacultyPortalTab & GamesHubTab never merge global customGames and gate uploader & GAMES_CATALOG', () => {
  const facultyTab = readRepoFile('src/components/FacultyPortalTab.tsx');
  assert.doesNotMatch(
    facultyTab,
    /\bcustomGames\b/,
    'FacultyPortalTab.tsx must rely on server-scoped /api/games only and never merge global browser customGames'
  );
  assert.match(facultyTab, /canUploadHtmlGames/);
  assert.match(facultyTab, /canViewSharedEslGames/);

  const gamesHubTab = readRepoFile('src/components/GamesHubTab.tsx');
  assert.doesNotMatch(
    gamesHubTab,
    /\bcustomGames\b/,
    'GamesHubTab.tsx must rely on server-scoped /api/games only and never merge global browser customGames'
  );
  assert.match(gamesHubTab, /canUploadHtmlGames/);
  assert.match(gamesHubTab, /canViewSharedEslGames/);
});
