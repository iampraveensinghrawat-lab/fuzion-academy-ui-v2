import { expect, test } from '@playwright/test';

test.describe('Multi-Tenant Isolation', () => {
  test('/c/wisdom-academy renders zero Fuzion Academy text, logo, or preloads', async ({ page }) => {
    const errors: string[] = [];
    const fuzionLogoRequests: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('request', (req) => {
      if (req.url().includes('/fuzion-logo.jpg')) {
        fuzionLogoRequests.push(req.url());
      }
    });

    await page.goto('/c/wisdom-academy', { waitUntil: 'networkidle' });
    const bodyText = await page.locator('body').innerText();
    expect(bodyText).toContain('Wisdom Academy');
    expect(bodyText).not.toMatch(/Fuzion Academy/i);
    expect(fuzionLogoRequests).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('nonexistent center slug does not pollute sessionStorage or cause /auth 404', async ({ page }) => {
    const auth404s: string[] = [];
    page.on('response', (res) => {
      if (res.status() === 404 && res.url().includes('/api/academies/nonexistent')) {
        auth404s.push(res.url());
      }
    });

    await page.goto('/c/nonexistent-qa-test-center', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText(/Coaching Center Not Found/i)).toBeVisible();

    const storedSlug = await page.evaluate(() =>
      window.sessionStorage.getItem('fa_active_academy_slug')
    );
    expect(storedSlug).not.toBe('nonexistent-qa-test-center');

    await page.goto('/auth', { waitUntil: 'networkidle' });
    expect(auth404s).toEqual([]);
  });

  test('/auth and /level-test preserve Wisdom Academy branding and neutral Q4 copy', async ({ page }) => {
    await page.goto('/auth?academy=wisdom-academy', { waitUntil: 'networkidle' });
    const authText = await page.locator('body').innerText();
    expect(authText).toContain('Wisdom Academy');
    expect(authText).not.toMatch(/Fuzion Academy/i);

    await page.goto('/level-test?academy=wisdom-academy', { waitUntil: 'networkidle' });
    const ltText = await page.locator('body').innerText();
    expect(ltText).toContain('Wisdom Academy');
    expect(ltText).not.toMatch(/Fuzion Academy/i);

    // Start test and advance reliably through Q1 -> Q4 to verify neutral city copy
    const startBtn = page.getByRole('button', { name: /Start/i }).first();
    await startBtn.click();
    for (let q = 1; q < 4; q++) {
      await expect(page.getByText(`Question ${q} of 10`)).toBeVisible();
      await page
        .locator('main button')
        .filter({ has: page.locator('span', { hasText: /^A$/ }) })
        .first()
        .click();
      await page.getByRole('button', { name: /Next Question/i }).click();
    }
    await expect(page.getByText('Question 4 of 10')).toBeVisible();
    const q4Text = await page.locator('body').innerText();
    expect(q4Text).toContain('this city');
    expect(q4Text).not.toMatch(/Ghaziabad/i);
  });

  test('public academy API strips private ownerEmail and returns 404 for unknown slug', async ({ request }) => {
    const okRes = await request.get('/api/academies/wisdom-academy');
    expect(okRes.status()).toBe(200);
    const okJson = await okRes.json();
    expect(okJson?.academy?.slug).toBe('wisdom-academy');
    expect(okJson?.academy?.ownerEmail).toBeUndefined();

    const missRes = await request.get('/api/academies/nonexistent-qa-test-center');
    expect(missRes.status()).toBe(404);
  });
});
