import { defineConfig, devices } from '@playwright/test';

const port = 3100;
const baseURL = `http://localhost:${String(port)}`;
const isCI = Boolean(process.env.CI);

export default defineConfig({
  testDir: './tests/e2e',
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  reporter: isCI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL, trace: 'on-first-retry' },
  projects: [
    {
      name: 'chromium',
      // CI installs Playwright's own Chromium. Locally, the installed Chrome saves a download.
      use: { ...devices['Desktop Chrome'], ...(isCI ? {} : { channel: 'chrome' }) },
    },
  ],
  webServer: {
    command: `npm run build && npm run start -- --port ${String(port)}`,
    url: baseURL,
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
