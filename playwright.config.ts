import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests of the main paths in DEMO MODE (no keys, no sign-in, no cost):
 * `npm run e2e`. Uses the installed Google Chrome (no browser download).
 * A production build (dist-e2e) served on port 5175, with every key emptied so a real .env.local never reaches
 * these tests – the tests check what ships, not the dev server.
 */
const PORT = 5175;

export default defineConfig({
  testDir: 'e2e',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  // Several Chromes at once starve a home PC (demo heroes take seconds to "draw") – a few at a time is faster overall.
  workers: 3,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    channel: 'chrome',
    locale: 'he-IL',
    timezoneId: 'Asia/Jerusalem',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], channel: 'chrome' } },
    { name: 'phone', use: { ...devices['Pixel 7'], channel: 'chrome' } },
  ],
  webServer: {
    command: `npx vite build --outDir dist-e2e --emptyOutDir --logLevel warn && npx vite preview --outDir dist-e2e --port ${PORT} --strictPort`,
    port: PORT,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    env: {
      VITE_AI_PROVIDER: 'mock',
      VITE_SUPABASE_URL: '',
      VITE_SUPABASE_ANON_KEY: '',
      VITE_GEMINI_API_KEY: '',
      VITE_OPENAI_API_KEY: '',
      GEMINI_API_KEY: '',
    },
  },
});
