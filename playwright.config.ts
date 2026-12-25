import { defineConfig, devices } from '@playwright/test';

// UI tests: a real browser against the production build, served by the real server with an in-memory database.
const PORT = 3210;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL: `http://127.0.0.1:${PORT}`, locale: 'en-US', trace: 'retain-on-failure' },
  projects: [
    { name: 'mobile-chrome', use: { ...devices['Pixel 7'] }, testIgnore: '**/dice3d.spec.ts' },
    // after the others: without a GPU a 3D scene takes many processor cores, and tests beside it would time out
    {
      name: '3d-dice',
      use: { ...devices['Pixel 7'] },
      testMatch: '**/dice3d.spec.ts',
      dependencies: ['mobile-chrome'],
    },
  ],
  webServer: {
    command: 'npm run build && node dist/server/server/src/index.js',
    url: `http://127.0.0.1:${PORT}/healthz`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: {
      PORT: String(PORT),
      STATIC_DIR: 'dist/client',
      DB_PATH: ':memory:',
      CLEANUP_INTERVAL_HOURS: '0',
      ROOMS_PER_MINUTE: '1000',
      JOINS_PER_MINUTE: '1000',
      // every test opens its own browsers, all from this one address
      MAX_CONNECTIONS_PER_IP: '1000',
    },
  },
});
