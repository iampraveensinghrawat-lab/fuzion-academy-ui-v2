import { expect, test } from '@playwright/test';

test.describe('Center Pause & Subscription Locks', () => {
  test('paused state shows center branding, dynamic title, and hides Back to Portal', async ({ page }) => {
    await page.goto('/portal-paused?academy=wisdom-academy&reason=paused', {
      waitUntil: 'domcontentloaded',
    });

    await expect(page.getByRole('heading', { name: /Portal Temporarily Paused/i })).toBeVisible();
    await expect(page).toHaveTitle(/Portal Paused \| Wisdom Academy/i);
    await expect(page.getByRole('link', { name: /Back to Portal/i })).toHaveCount(0);

    const bodyText = await page.locator('body').innerText();
    expect(bodyText).not.toMatch(/Fuzion Academy/i);
    expect(await page.locator('a[href*="super-admin"]').count()).toBe(0);
  });

  test('subscription_expired state shows renewal heading and dynamic title', async ({ page }) => {
    await page.goto('/portal-paused?academy=wisdom-academy&reason=subscription_expired', {
      waitUntil: 'domcontentloaded',
    });

    await expect(page.getByRole('heading', { name: /Subscription Renewal Required/i })).toBeVisible();
    await expect(page).toHaveTitle(/Renewal Required \| Wisdom Academy/i);
    await expect(page.getByRole('link', { name: /Back to Portal/i })).toHaveCount(0);
  });

  test('service_disabled state shows service title and Back to Portal link', async ({ page }) => {
    await page.goto(
      '/portal-paused?academy=wisdom-academy&reason=service_disabled&service=online_classes',
      { waitUntil: 'domcontentloaded' }
    );

    await expect(page.getByRole('heading', { name: /Service Temporarily Paused/i })).toBeVisible();
    await expect(page).toHaveTitle(/Online Classes Paused \| Wisdom Academy/i);

    const backLink = page.getByRole('link', { name: /Back to Portal/i });
    await expect(backLink).toBeVisible();
    await expect(backLink).toHaveAttribute('href', '/c/wisdom-academy');
  });
});
