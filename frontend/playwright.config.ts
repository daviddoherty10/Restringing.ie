import { defineConfig, devices } from '@playwright/test'
export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  use: { baseURL: 'http://127.0.0.1:4173', trace: 'retain-on-failure' },
  projects: [
    {
      name: 'desktop',
      // Tests tagged mobile-only already exercise an explicit phone viewport.
      grepInvert: /(?:^|\s)@mobile-only(?:\s|$)/,
      use: { ...devices['Desktop Chrome'] },
    },
    { name: 'mobile', use: { ...devices['iPhone 13'], browserName: 'chromium' } },
  ],
  webServer: {
    command: 'npm run dev -- --host 127.0.0.1 --port 4173 --strictPort',
    url: 'http://127.0.0.1:4173',
    env: { VITE_API_BASE_URL: 'http://127.0.0.1:4173/api/v1' },
    reuseExistingServer: false,
  },
})
