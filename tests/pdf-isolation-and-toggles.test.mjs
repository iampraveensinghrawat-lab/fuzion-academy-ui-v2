import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  sanitizeAcademyStorageKey,
  buildCenterPdfStoragePath,
  isPathOwnedByAcademy,
  extractStoragePathFromUrl,
  getVisibleMasterToggleKeys,
  resolveStudyLibraryAccess,
} from '../src/lib/studyLibraryAccess.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

function readRepoFile(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

test('Master Feature Toggles visibility: English shows both, General hides shared_pdf_library_enabled', () => {
  const allKeys = [
    'portal_access_enabled',
    'ai_speaking_coach_enabled',
    'shared_pdf_library_enabled',
    'pdf_uploader_enabled',
    'fee_collection_enabled',
  ];

  const englishVisible = getVisibleMasterToggleKeys('english', allKeys);
  assert.ok(englishVisible.includes('shared_pdf_library_enabled'));
  assert.ok(englishVisible.includes('pdf_uploader_enabled'));
  assert.deepEqual(englishVisible, allKeys);

  const generalVisible = getVisibleMasterToggleKeys('general', allKeys);
  assert.equal(generalVisible.includes('shared_pdf_library_enabled'), false);
  assert.equal(generalVisible.includes('pdf_uploader_enabled'), true);
  assert.deepEqual(generalVisible, [
    'portal_access_enabled',
    'ai_speaking_coach_enabled',
    'pdf_uploader_enabled',
    'fee_collection_enabled',
  ]);
});

test('resolveStudyLibraryAccess handles all English and Non-English flag combinations', () => {
  const cases = [
    {
      input: { academyCategory: 'english', sharedPdfLibrary: true, pdfUploader: true },
      expected: { canViewSharedEnglishPdfs: true, canUploadPdfs: true, hasStudyLibrary: true },
    },
    {
      input: { academyCategory: 'english', sharedPdfLibrary: true, pdfUploader: false },
      expected: { canViewSharedEnglishPdfs: true, canUploadPdfs: false, hasStudyLibrary: true },
    },
    {
      input: { academyCategory: 'english', sharedPdfLibrary: false, pdfUploader: true },
      expected: { canViewSharedEnglishPdfs: false, canUploadPdfs: true, hasStudyLibrary: true },
    },
    {
      input: { academyCategory: 'english', sharedPdfLibrary: false, pdfUploader: false },
      expected: { canViewSharedEnglishPdfs: false, canUploadPdfs: false, hasStudyLibrary: false },
    },
    {
      input: { academyCategory: 'general', sharedPdfLibrary: true, pdfUploader: true },
      expected: { canViewSharedEnglishPdfs: false, canUploadPdfs: true, hasStudyLibrary: true },
    },
    {
      input: { academyCategory: 'general', sharedPdfLibrary: true, pdfUploader: false },
      expected: { canViewSharedEnglishPdfs: false, canUploadPdfs: false, hasStudyLibrary: false },
    },
    {
      input: { academyCategory: 'general', sharedPdfLibrary: false, pdfUploader: true },
      expected: { canViewSharedEnglishPdfs: false, canUploadPdfs: true, hasStudyLibrary: true },
    },
    {
      input: { academyCategory: 'general', sharedPdfLibrary: false, pdfUploader: false },
      expected: { canViewSharedEnglishPdfs: false, canUploadPdfs: false, hasStudyLibrary: false },
    },
  ];

  for (const tc of cases) {
    assert.deepEqual(
      resolveStudyLibraryAccess(tc.input),
      tc.expected,
      `Failed for ${JSON.stringify(tc.input)}`
    );
  }
});

test('sanitizeAcademyStorageKey strictly accepts safe keys and rejects traversal', () => {
  assert.equal(
    sanitizeAcademyStorageKey('00000000-0000-4000-8000-000000000001'),
    '00000000-0000-4000-8000-000000000001'
  );
  assert.equal(sanitizeAcademyStorageKey('center_alpha-2027'), 'center_alpha-2027');

  const invalidKeys = [
    '',
    '   ',
    '../other',
    '..',
    'center-a/center-b',
    'center-a\\center-b',
    'center-a\0evil',
    '.hidden',
    'center a',
    'center$a',
  ];
  for (const bad of invalidKeys) {
    assert.throws(() => sanitizeAcademyStorageKey(bad), `Expected throw for "${bad}"`);
  }
});

test('buildCenterPdfStoragePath and isPathOwnedByAcademy enforce strict center-ID isolation', () => {
  const centerA = '11111111-1111-4111-8111-111111111111';
  const centerB = '22222222-2222-4222-8222-222222222222';

  const centerAPath = buildCenterPdfStoragePath(centerA, '1700000000_Algebra_Notes.pdf');
  assert.equal(centerAPath, `${centerA}/1700000000_Algebra_Notes.pdf`);

  // Directory prefixes & Windows backslashes stripped cleanly to center-owned basename
  assert.equal(
    buildCenterPdfStoragePath(centerA, '../../secret/Chapter 1.pdf'),
    `${centerA}/Chapter_1.pdf`
  );
  assert.equal(
    buildCenterPdfStoragePath(centerA, 'folder\\sub\\Worksheet.pdf'),
    `${centerA}/Worksheet.pdf`
  );

  // Invalid filenames or traversal academy IDs rejected
  assert.throws(() => buildCenterPdfStoragePath('../evil', 'notes.pdf'));
  assert.throws(() => buildCenterPdfStoragePath(centerA, '../'));
  assert.throws(() => buildCenterPdfStoragePath(centerA, 'malware.exe'));
  assert.throws(() => buildCenterPdfStoragePath(centerA, '..'));

  // Ownership checks
  assert.equal(isPathOwnedByAcademy(centerAPath, centerA), true);
  assert.equal(isPathOwnedByAcademy(`/${centerAPath}`, centerA), true);
  assert.equal(isPathOwnedByAcademy(centerAPath, centerB), false);

  // Traversal, backslash, encoded traversal, flat root, prefix collision rejected
  assert.equal(isPathOwnedByAcademy(`${centerA}/../${centerB}/notes.pdf`, centerA), false);
  assert.equal(isPathOwnedByAcademy(`${centerA}\\notes.pdf`, centerA), false);
  assert.equal(isPathOwnedByAcademy(`${centerA}/%2e%2e/${centerB}/notes.pdf`, centerA), false);
  assert.equal(isPathOwnedByAcademy(`${centerA}%2f..%2f${centerB}%2fnotes.pdf`, centerA), false);
  assert.equal(isPathOwnedByAcademy('notes.pdf', centerA), false);
  assert.equal(isPathOwnedByAcademy(`${centerA}-copy/notes.pdf`, centerA), false);
  assert.equal(isPathOwnedByAcademy(`${centerA}//notes.pdf`, centerA), false);
  assert.equal(isPathOwnedByAcademy(`${centerA}/notes.pdf`, '../evil'), false);

  // Supabase URL extraction
  assert.equal(
    extractStoragePathFromUrl(
      `https://example.supabase.co/storage/v1/object/public/study-materials/${centerA}/My%20File.pdf`
    ),
    `${centerA}/My File.pdf`
  );
  assert.equal(extractStoragePathFromUrl('/api/pdf?file=notes.pdf'), null);
});

test('Static audit: /api/materials enforces pdf_uploader_enabled and center-ID storage folders', () => {
  const src = readRepoFile('src/app/api/materials/route.ts');

  assert.match(src, /checkAcademyServiceEnabled\(sessionAcademyId,\s*'pdf_uploader_enabled'\)/);
  assert.match(src, /PDF Uploader is disabled for this coaching center\./);
  assert.match(src, /buildCenterPdfStoragePath\(sessionAcademyId,\s*cleanName\)/);
  assert.match(src, /'\.uploads',\s*'materials',\s*safeAcademyId/);
  assert.match(src, /isPathOwnedByAcademy\(/);
  assert.match(src, /isSameAcademy\(/);
  assert.match(src, /\.eq\('academy_id',\s*sessionAcademyId\)/);
  assert.match(src, /isStorageUrlOwnedByAcademy\(/);

  // POST, PUT, and DELETE must each invoke the pdf_uploader_enabled guard
  const guardCalls = src.match(/enforcePdfUploaderEnabled\(sessionAcademyId\)/g) || [];
  assert.ok(guardCalls.length >= 3, `Expected >=3 enforcePdfUploaderEnabled calls, got ${guardCalls.length}`);
});

test('Static audit: /api/pdf enforces academy access, strict center scoping, and shared English gating', () => {
  const src = readRepoFile('src/app/api/pdf/route.ts');

  assert.match(src, /checkAcademyAccessById\(sessionAcademyId\)/);
  assert.match(src, /sanitizeAcademyStorageKey\(sessionAcademyId\)/);
  assert.match(src, /'\.uploads',\s*'materials',\s*safeAcademyId/);
  assert.match(src, /\.eq\('academy_id',\s*sessionAcademyId\)/);
  assert.match(src, /\.list\(safeAcademyId\)/);
  assert.doesNotMatch(src, /\.list\(\s*\)/, 'Must never list study-materials bucket root');
  assert.match(src, /resolveStudyLibraryAccess\(/);
  assert.match(src, /Shared English PDF library is disabled for this center\./);
  assert.match(src, /status:\s*403/);
  assert.match(src, /isPathOwnedByAcademy\(/);
});

test('Static audit: Super Admin hides shared_pdf_library_enabled for general centers and forces false server-side', () => {
  const superAdminPage = readRepoFile('src/app/super-admin/page.tsx');
  assert.match(superAdminPage, /pdf_uploader_enabled/);
  assert.match(
    superAdminPage,
    /form\.academyCategory === 'general'\s*&&\s*item\.key === 'shared_pdf_library_enabled'/
  );
  assert.match(superAdminPage, /shared_pdf_library_enabled:\s*false/);
  assert.match(superAdminPage, /visibleFeatureItems/);

  const academiesApi = readRepoFile('src/app/api/super-admin/academies/route.ts');
  assert.match(academiesApi, /shared_pdf_library_enabled:\s*false/);
});

test('Static audit: MaterialsTab never merges global Zustand customMaterials across centers', () => {
  const materialsTab = readRepoFile('src/components/MaterialsTab.tsx');
  assert.doesNotMatch(
    materialsTab,
    /\bcustomMaterials\b/,
    'MaterialsTab.tsx must rely on server-scoped cloudMaterials only and never merge global browser customMaterials'
  );
  assert.match(materialsTab, /pdfUploader/);
  assert.match(materialsTab, /canViewSharedEnglishPdfs/);
});
