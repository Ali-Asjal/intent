import { defineConfig, devices } from '@playwright/test';
import { outbox } from './tests/e2e/mail';

const port = 3100;
const baseURL = `http://localhost:${String(port)}`;
const isCI = Boolean(process.env.CI);
const guestState = 'test-results/.auth/guest.json';

// CI installs Playwright's own Chromium. Locally, the installed Chrome saves a download.
const chrome = { ...devices['Desktop Chrome'], ...(isCI ? {} : { channel: 'chrome' }) };

export default defineConfig({
  testDir: './tests/e2e',
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  reporter: isCI ? [['list'], ['html', { open: 'never' }]] : 'list',
  // Without motion, so that nothing is checked half faded in.
  use: { baseURL, trace: 'on-first-retry', contextOptions: { reducedMotion: 'reduce' } },
  projects: [
    // Signs in once. Tests that change data sign in as a guest of their own.
    { name: 'setup', testMatch: /.*\.setup\.ts/, use: chrome },
    {
      name: 'chromium',
      dependencies: ['setup'],
      use: { ...chrome, storageState: guestState },
    },
  ],
  webServer: {
    command: `npm run build && npm run start -- --port ${String(port)}`,
    url: baseURL,
    reuseExistingServer: false,
    timeout: 180_000,
    // The database and secret come from `.env`, or from the environment in CI.
    // The limits are raised because every test signs in from the same address. The other sites are
    // never reached, so any ID shows their buttons.
    env: {
      BETTER_AUTH_URL: baseURL,
      AUTH_GUEST_LIMIT: '1000',
      API_CHANGE_LIMIT: '1000',
      AUTH_EMAIL_LIMIT: '1000',
      MAIL_OUTBOX: outbox,
      GOOGLE_CLIENT_ID: 'google-test-id',
      GOOGLE_CLIENT_SECRET: 'not-a-secret',
      GITHUB_CLIENT_ID: 'github-test-id',
      GITHUB_CLIENT_SECRET: 'not-a-secret',
    },
  },
});
