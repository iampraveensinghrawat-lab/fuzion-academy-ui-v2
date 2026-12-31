import { defineConfig, devices } from '@playwright/test';

const useLocal = process.env.PLAYWRIGHT_LOCAL === '1';
const baseURL =
  process.env.PLAYWRIGHT_BASE_URL ||
  (useLocal ? 'http://127.0.0.1:3000' : 'https://shineyourskill.com');

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 2,
  timeout: 45_000,
  expect: {
    timeout: 10_000,
  },
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    actionTimeout: 10_000,
    navigationTimeout: 20_000,
    launchOptions: {
      args: ['--disable-quic', '--disable-http2'],
    },
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1440, height: 900 },
      },
    },
  ],
  ...(useLocal
    ? {
        webServer: {
          command: 'npm run start',
          url: 'http://127.0.0.1:3000',
          reuseExistingServer: true,
          timeout: 120_000,
        },
      }
    : {}),
});
