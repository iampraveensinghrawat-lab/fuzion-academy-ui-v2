import { expect, test } from '@playwright/test';

const PROTECTED_REDIRECTS: Array<{ path: string; expectedLoginPart: string }> = [
  { path: '/admin/dashboard', expectedLoginPart: '/auth/admin/login' },
  { path: '/admin/expenses', expectedLoginPart: '/auth/admin/login' },
  { path: '/teacher/dashboard', expectedLoginPart: '/auth/teacher/login' },
  { path: '/student/dashboard', expectedLoginPart: '/auth/student/login' },
  { path: '/parent/dashboard', expectedLoginPart: '/auth/parent/login' },
  { path: '/crm/dashboard', expectedLoginPart: '/auth/crm/login' },
  { path: '/super-admin', expectedLoginPart: '/super-admin/login' },
];

const PROTECTED_APIS = [
  '/api/admin/expenses',
  '/api/super-admin/academies',
  '/api/super-admin/leads',
  '/api/fees/invoices',
  '/api/lectures',
  '/api/auth/me',
];

test.describe('RBAC, Security Headers & Auth A11y', () => {
  test('unauthenticated visits to all 7 protected routes redirect to login', async ({ page }) => {
    for (const { path, expectedLoginPart } of PROTECTED_REDIRECTS) {
      await page.goto(path, { waitUntil: 'domcontentloaded' });
      expect(page.url(), `${path} should redirect to ${expectedLoginPart}`).toContain(
        expectedLoginPart
      );
    }
  });

  test('unauthenticated requests to protected APIs return 401', async ({ request }) => {
    for (const endpoint of PROTECTED_APIS) {
      const res = await request.get(endpoint);
      expect(res.status(), `${endpoint} should return 401`).toBe(401);
    }
  });

  test('production response includes hardened security headers', async ({ request }) => {
    const res = await request.get('/');
    const headers = res.headers();
    expect(headers['content-security-policy']).toBeTruthy();
    expect(headers['strict-transport-security']).toBeTruthy();
    expect(headers['x-frame-options']).toBeTruthy();
    expect(headers['x-content-type-options']).toBe('nosniff');
  });

  test('/auth/crm/login has zero 404 prefetch errors and shows Forgot password link', async ({ page }) => {
    const notFoundUrls: string[] = [];
    page.on('response', (res) => {
      if (res.status() === 404) notFoundUrls.push(res.url());
    });

    await page.goto('/auth/crm/login', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('link', { name: /Forgot password\?/i })).toBeVisible();
    await page.waitForLoadState('networkidle').catch(() => {});
    expect(notFoundUrls, 'Zero 404 requests on /auth/crm/login').toEqual([]);
  });

  test('auth pages keep h1 before h2 and clean white-label meta descriptions', async ({ page }) => {
    const authRoutes = [
      '/auth/admin/login',
      '/auth/forgot-password',
      '/auth/reset-password',
      '/auth/student/login',
    ];

    for (const route of authRoutes) {
      await page.goto(route, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('h1').first(), `${route} h1 visible`).toBeVisible();

      const description = await page
        .locator('meta[name="description"]')
        .first()
        .getAttribute('content');
      expect(description ?? '', `${route} meta description`).not.toMatch(/Fuzion Academy/i);

      const headingOrderOk = await page.evaluate(() => {
        const headings = Array.from(document.querySelectorAll('h1, h2, h3'));
        if (headings.length === 0) return false;
        return headings[0].tagName === 'H1';
      });
      expect(headingOrderOk, `${route} first heading should be H1`).toBe(true);
    }
  });
});
