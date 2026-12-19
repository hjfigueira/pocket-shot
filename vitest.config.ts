import { defineConfig } from 'vitest/config';

// Two kinds of tests: unit (pure functions, fast) and integration (the real server over HTTP and WebSocket).
// UI tests run in a browser with Playwright (playwright.config.ts).
export default defineConfig({
  test: {
    projects: [
      { test: { name: 'unit', include: ['test/unit/**/*.test.ts'], environment: 'node' } },
      { test: { name: 'integration', include: ['test/integration/**/*.test.ts'], environment: 'node' } },
    ],
    coverage: {
      provider: 'v8',
      include: ['server/src/**', 'shared/**'],
      exclude: ['server/src/index.ts', 'server/src/cleanup.ts'],
      reporter: ['text-summary', 'html'],
    },
  },
});
