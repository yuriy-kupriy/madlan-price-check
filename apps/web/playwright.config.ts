import { defineConfig, devices } from '@playwright/test';

const PORT = process.env.E2E_PORT ?? '5175';
const WEB = `http://localhost:${PORT}`;

export default defineConfig({
  forbidOnly: !!process.env.CI,
  fullyParallel: true,
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  reporter: process.env.CI ? 'github' : 'list',
  retries: process.env.CI ? 1 : 0,
  testDir: 'e2e',
  use: { baseURL: WEB, locale: 'he-IL', trace: 'retain-on-failure' },
  // Real API + Postgres (seeded by `npm run ingest`); LLM_PROVIDER=null keeps runs deterministic and free.
  webServer: [
    {
      // Own port, so a dev API on :3000 (with production rate limits) is never reused by mistake.
      // .env supplies DATABASE_URL; the overrides come after it so they win.
      command:
        'sh -c "set -a; [ -f ../../.env ] && . ../../.env; set +a; PORT=3100 LLM_PROVIDER=null THROTTLE_LIMIT=10000 CHECK_THROTTLE_LIMIT=10000 node ../api/dist/main.js"',
      reuseExistingServer: false,
      url: 'http://localhost:3100/api/health',
    },
    // Production build, not the dev server: Vite's on-demand dependency optimizer reloads the page mid-test.
    {
      command: `npx vite build && npx vite preview --port ${PORT} --strictPort`,
      env: { API_PROXY: 'http://localhost:3100' },
      reuseExistingServer: false,
      timeout: 120_000,
      url: WEB,
    },
  ],
});
