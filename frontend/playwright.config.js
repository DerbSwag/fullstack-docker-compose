import { defineConfig, devices } from '@playwright/test'

if (process.env.E2E_DISPOSABLE_PROJECT !== 'fullstack-frontend-e2e' || !process.env.E2E_BASE_URL) {
  throw new Error('Use bash scripts/test-e2e.sh to run against the isolated disposable stack.')
}

export default defineConfig({
  testDir: './e2e',
  workers: 1,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  timeout: 30000,
  outputDir: process.env.E2E_ARTIFACT_DIR || '../test-results/e2e',
  reporter: 'list',
  use: {
    ...devices['Desktop Chrome'],
    baseURL: process.env.E2E_BASE_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    launchOptions: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } : {},
  },
  projects: [
    { name: 'chromium', testIgnore: '**/db-down.spec.js' },
    { name: 'db-down', testMatch: '**/db-down.spec.js', timeout: 60000 },
  ],
})
