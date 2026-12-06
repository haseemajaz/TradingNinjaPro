import { defineConfig } from '@playwright/test';

// Production smoke suite (v44 F2): the main e2e suite runs against the Vite
// dev server, so production-only behaviour — the service worker, hashed
// chunk loading, the built shell — was exercised by no test. This config
// builds the real artifact and serves it with `vite preview`.
// v51 D: the suite runs on two engines — Chromium and WebKit (Safari's
// engine; the closest available evidence for the Safari behaviour the
// Chromium-only suite could never observe).
export default defineConfig({
  testDir: './e2e-prod',
  timeout: 60_000,
  retries: process.env.CI ? 2 : 0,
  use: {
    trace: process.env.CI ? 'on-first-retry' : 'off',
    baseURL: 'http://localhost:4181',
    viewport: { width: 390, height: 844 },
  },
  projects: [
    {
      name: 'chromium',
      use: {
        browserName: 'chromium',
        launchOptions: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
          ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE }
          : {},
      },
    },
    {
      name: 'webkit',
      use: { browserName: 'webkit' },
    },
  ],
  webServer: { command: 'npm run build && npx vite preview --port 4181 --strictPort', url: 'http://localhost:4181', reuseExistingServer: false, timeout: 180_000 },
});
