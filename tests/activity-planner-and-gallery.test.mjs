import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  requiresWinnersPhoto,
  validateActivityClosure,
  buildCenterGalleryStoragePath,
  isPathOwnedByAcademy,
  ACTIVITY_XP_REWARDS,
} from '../src/lib/activityPlannerRules.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

function readRepoFile(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

test('Smart photo gate requires winners photo only for competition, test, and mock_interview', () => {
  assert.equal(requiresWinnersPhoto('competition'), true);
  assert.equal(requiresWinnersPhoto('test'), true);
  assert.equal(requiresWinnersPhoto('mock_interview'), true);

  assert.equal(requiresWinnersPhoto('exam_prep'), false);
  assert.equal(requiresWinnersPhoto('extra_class'), false);
  assert.equal(requiresWinnersPhoto('workshop'), false);
});

test('validateActivityClosure enforces mandatory Participants photo on all types and Winners photo on competitive types', () => {
  // Missing both on competition -> blocked
  const compNone = validateActivityClosure({
    activityType: 'competition',
    participantPhotoCount: 0,
    winnersPhotoCount: 0,
  });
  assert.equal(compNone.ok, false);
  assert.deepEqual(compNone.missing, ['participants', 'winners']);

  // Only participants on competition -> blocked
  const compOnlyPart = validateActivityClosure({
    activityType: 'competition',
    participantPhotoCount: 2,
    winnersPhotoCount: 0,
  });
  assert.equal(compOnlyPart.ok, false);
  assert.deepEqual(compOnlyPart.missing, ['winners']);

  // Both present on competition/test/mock_interview -> allowed
  for (const t of ['competition', 'test', 'mock_interview']) {
    const ok = validateActivityClosure({
      activityType: t,
      participantPhotoCount: 1,
      winnersPhotoCount: 1,
    });
    assert.equal(ok.ok, true, `Expected ${t} to close with both photos`);
  }

  // Non-competitive types require participants, allow 0 winners
  for (const t of ['extra_class', 'exam_prep', 'workshop']) {
    const missingPart = validateActivityClosure({
      activityType: t,
      participantPhotoCount: 0,
      winnersPhotoCount: 1,
    });
    assert.equal(missingPart.ok, false, `Expected ${t} to fail without participants photo`);

    const okWithoutWinners = validateActivityClosure({
      activityType: t,
      participantPhotoCount: 1,
      winnersPhotoCount: 0,
    });
    assert.equal(okWithoutWinners.ok, true, `Expected ${t} to close without winners photo`);
  }

  assert.equal(ACTIVITY_XP_REWARDS.firstPlace, 100);
  assert.equal(ACTIVITY_XP_REWARDS.secondPlace, 60);
  assert.equal(ACTIVITY_XP_REWARDS.attended, 25);
});

test('buildCenterGalleryStoragePath & isPathOwnedByAcademy enforce strict center-ID isolation', () => {
  const pathA = buildCenterGalleryStoragePath('center-aaa', 'activity_winners', 'photo 1.jpg');
  assert.equal(pathA, 'center-aaa/activity_winners/photo_1.jpg');
  assert.equal(isPathOwnedByAcademy(pathA, 'center-aaa'), true);
  assert.equal(isPathOwnedByAcademy(pathA, 'center-bbb'), false);
  assert.equal(isPathOwnedByAcademy(pathA, 'center-aa'), false);

  assert.throws(() => buildCenterGalleryStoragePath('../evil', 'promotion', 'a.jpg'));
  assert.throws(() => buildCenterGalleryStoragePath('center-aaa', 'promotion', '../secret.jpg'));
  assert.equal(isPathOwnedByAcademy('../center-aaa/promotion/a.jpg', 'center-aaa'), false);
  assert.equal(isPathOwnedByAcademy('center-aaa/%2e%2e/a.jpg', 'center-aaa'), false);
  assert.equal(isPathOwnedByAcademy('center-aaa\\promotion\\a.jpg', 'center-aaa'), false);
});

test('Static security audit: /api/activities enforces academy access, feature flag, photo gate & same-academy checks', () => {
  const src = readRepoFile('src/app/api/activities/route.ts');
  assert.match(src, /checkAcademyAccessById/);
  assert.match(src, /activity_planner_enabled/);
  assert.match(src, /validateActivityClosure/);
  assert.match(src, /isSameAcademy/);
  assert.match(src, /\.eq\('academy_id',\s*sessionAcademyId\)/);
});

test('Static security audit: /api/gallery isolates center uploads and strictly limits publicSlug to promotion posters', () => {
  const src = readRepoFile('src/app/api/gallery/route.ts');
  assert.match(src, /checkAcademyAccessById/);
  assert.match(src, /activity_planner_enabled/);
  assert.match(src, /buildCenterGalleryStoragePath/);
  assert.match(src, /isPathOwnedByAcademy/);
  assert.match(src, /\.eq\('album_category',\s*'promotion'\)/);
  assert.match(src, /\.eq\('is_public_promo',\s*true\)/);
});

test('Static audit: activity_planner_enabled wired across Super Admin, proxy, and all portals', () => {
  assert.match(readRepoFile('src/lib/saasPlatformStore.ts'), /activity_planner_enabled/);
  assert.match(readRepoFile('src/proxy.ts'), /activity_planner_enabled/);
  assert.match(readRepoFile('src/app/super-admin/page.tsx'), /activity_planner_enabled/);
  assert.match(readRepoFile('src/app/admin/dashboard/page.tsx'), /ActivitiesAndGalleryTab/);
  assert.match(readRepoFile('src/app/teacher/dashboard/page.tsx'), /ActivitiesAndGalleryTab/);
  assert.match(readRepoFile('src/app/student/dashboard/page.tsx'), /ActivitiesAndGalleryTab/);
  assert.match(readRepoFile('src/app/c/[slug]/TenantPortalClient.tsx'), /publicSlug=/);
});
