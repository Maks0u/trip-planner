import { defineConfig, devices } from '@playwright/test'

const pagesTarget = process.env.E2E_TARGET === 'pages'
const port = Number(process.env.E2E_PORT ?? '4173')
const localBaseUrl = `http://127.0.0.1:${port}/trip-planner/`
const pagesUrl = process.env.PAGES_URL ?? 'https://maks0u.github.io/trip-planner/'

export default defineConfig({
  testDir: './e2e',
  globalSetup: pagesTarget ? undefined : './e2e/global-setup.ts',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  reporter: [
    ['list'],
    ['html', { outputFolder: 'playwright-report', open: 'never' }],
    ['junit', { outputFile: 'test-results/junit.xml' }],
  ],
  use: {
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    video: 'retain-on-failure',
  },
  projects: pagesTarget
    ? [
        {
          name: 'pages',
          testMatch: 'pages-smoke.spec.ts',
          use: {
            ...devices['Desktop Chrome'],
            baseURL: pagesUrl,
          },
        },
      ]
    : [
        {
          name: 'chromium',
          testIgnore: 'pages-smoke.spec.ts',
          use: {
            ...devices['Desktop Chrome'],
            baseURL: localBaseUrl,
            viewport: { width: 1280, height: 900 },
          },
        },
      ],
})
