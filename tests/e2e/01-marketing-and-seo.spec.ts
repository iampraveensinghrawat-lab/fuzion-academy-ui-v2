import { expect, test } from '@playwright/test';

const MARKETING_ROUTES = [
  '/',
  '/products',
  '/white-label',
  '/games',
  '/ai-crm-whatsapp-leads',
  '/admin-profit-tracker',
  '/institutes',
  '/customers',
  '/why-shine-your-skill',
  '/resources',
  '/security',
  '/about',
  '/contact',
  '/demo',
  '/privacy-policy',
  '/terms',
];

test.describe('Marketing & SEO Health', () => {
  test('all 16 public marketing routes load cleanly with SEO tags and zero JS errors', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
    });

    for (const route of MARKETING_ROUTES) {
      const res = await page.goto(route, { waitUntil: 'domcontentloaded' });
      expect(res?.status(), `${route} HTTP status`).toBe(200);

      const title = await page.title();
      expect(title.trim().length, `${route} title`).toBeGreaterThan(0);

      const description = await page
        .locator('meta[name="description"]')
        .first()
        .getAttribute('content');
      expect(description?.trim().length ?? 0, `${route} meta description`).toBeGreaterThan(10);

      const canonical = await page
        .locator('link[rel="canonical"]')
        .first()
        .getAttribute('href');
      expect(canonical?.trim().length ?? 0, `${route} canonical`).toBeGreaterThan(0);

      await expect(page.locator('h1').first(), `${route} h1 visible`).toBeVisible();
    }

    expect(errors, 'Zero JS/console errors across marketing routes').toEqual([]);
  });

  test('home Products dropdown closes on same-page /#modules link and shows 7-module copy', async ({ page }) => {
    await page.goto('/', { waitUntil: 'load' });

    await expect(page.getByText('THE 7-MODULE ECOSYSTEM')).toBeVisible();

    const productsBtn = page.getByRole('button', { name: 'Products' });
    await expect(async () => {
      await productsBtn.click();
      await expect(productsBtn).toHaveAttribute('aria-expanded', 'true', { timeout: 1_500 });
    }).toPass();

    await page.locator('#products-dropdown a[href="/#modules"]').first().click();
    await expect(productsBtn).toHaveAttribute('aria-expanded', 'false');
  });

  test('/about links CEFR Level Test CTA to /level-test and displays hello@ email', async ({ page }) => {
    await page.goto('/about', { waitUntil: 'domcontentloaded' });

    const levelTestCta = page.getByRole('link', { name: /Try Free CEFR Level Test/i });
    await expect(levelTestCta).toHaveAttribute('href', '/level-test');
    await expect(page.getByText('hello@shineyourskill.com')).toBeVisible();
  });

  test('/contact and /demo reject short phone numbers client-side with zero POSTs', async ({ page }) => {
    const postUrls: string[] = [];
    page.on('request', (req) => {
      if (req.method() === 'POST' && req.url().includes('/api/')) {
        postUrls.push(req.url());
      }
    });

    // /contact
    await page.goto('/contact', { waitUntil: 'load' });
    await page.waitForLoadState('networkidle').catch(() => {});
    await page.fill('#contact-name', 'QA Check');
    await page.fill('#contact-email', 'qa@example.com');
    await page.fill('#contact-phone', '123');
    await page.fill('#contact-message', 'Testing phone validation only.');
    await page.getByRole('button', { name: /Send Message/i }).click();
    await expect(page.locator('form [role="alert"]').first()).toContainText('10-digit');

    // /demo
    await page.goto('/demo', { waitUntil: 'load' });
    await page.waitForLoadState('networkidle').catch(() => {});
    await page.fill('#demo-name', 'QA Check');
    await page.fill('#demo-email', 'qa@example.com');
    await page.fill('#demo-phone', '123');
    await page.fill('#demo-institute', 'QA Test Institute');
    await page.getByRole('button', { name: /Book My Personalised Demo/i }).click();
    await expect(page.locator('#demo-form [role="alert"]')).toContainText('10-digit');

    expect(postUrls, 'No invalid lead POST requests should fire').toEqual([]);
  });

  test('legacy fuzion-academy-ui-v2.vercel.app redirects permanently to shineyourskill.com', async ({ request, baseURL }) => {
    test.skip(!baseURL?.includes('shineyourskill.com'), 'Only runs against production domain');
    const res = await request.get('https://fuzion-academy-ui-v2.vercel.app/', {
      maxRedirects: 0,
    });
    expect([301, 308]).toContain(res.status());
    const location = res.headers()['location'] || '';
    expect(location).toContain('https://shineyourskill.com');
  });
});
