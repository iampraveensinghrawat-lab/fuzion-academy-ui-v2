import { expect, test } from '@playwright/test';

const RESPONSIVE_ROUTES = [
  '/',
  '/demo',
  '/auth?academy=wisdom-academy',
  '/c/fuzion-academy',
  '/level-test?academy=wisdom-academy',
  '/portal-paused?academy=wisdom-academy&reason=paused',
];

const VIEWPORTS = [
  { label: 'mobile-390x844', width: 390, height: 844 },
  { label: 'tablet-768x1024', width: 768, height: 1024 },
];

test.describe('Responsive Mobile & Tablet Layout', () => {
  for (const vp of VIEWPORTS) {
    test(`zero horizontal overflow, broken images, or JS errors at ${vp.label}`, async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      const pageErrors: string[] = [];
      page.on('pageerror', (err) => pageErrors.push(err.message));

      for (const route of RESPONSIVE_ROUTES) {
        await page.goto(route, { waitUntil: 'domcontentloaded' });
        await page.waitForLoadState('networkidle').catch(() => {});

        // Scroll once to trigger lazy images
        await page.evaluate(() => {
          window.scrollTo(0, document.body.scrollHeight);
          window.scrollTo(0, 0);
        });
        await page.waitForTimeout(300);

        const metrics = await page.evaluate(() => {
          const overflowPx = document.documentElement.scrollWidth - window.innerWidth;
          const brokenImages = Array.from(document.querySelectorAll('img'))
            .filter((img) => img.complete && img.naturalWidth === 0)
            .map((img) => img.getAttribute('src') || 'unknown');
          return { overflowPx, brokenImages };
        });

        expect(metrics.overflowPx, `${route} overflow at ${vp.label}`).toBeLessThanOrEqual(1);
        expect(metrics.brokenImages, `${route} broken images at ${vp.label}`).toEqual([]);
      }

      expect(pageErrors, `Zero JS errors at ${vp.label}`).toEqual([]);
    });
  }

  test('mobile hamburger menu opens and closes cleanly on /', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/', { waitUntil: 'load' });

    const openBtn = page.getByRole('button', { name: /Open navigation menu/i });
    await expect(openBtn).toBeVisible();
    await expect(async () => {
      await openBtn.click();
      await expect(page.getByRole('button', { name: /Close navigation menu/i })).toBeVisible({
        timeout: 1_500,
      });
    }).toPass();

    await expect(page.getByRole('link', { name: 'Customers' }).first()).toBeVisible();

    await page.getByRole('button', { name: /Close navigation menu/i }).click();
    await expect(openBtn).toBeVisible();
  });
});
