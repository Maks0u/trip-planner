import { expect, test as base, type Page } from '@playwright/test'
import {
  buildEmptyGlyphPbf,
  TEST_GLYPH_URL_PREFIX,
  TEST_MAP_STYLE,
  TEST_MAP_STYLE_URL,
} from './map-style'

interface Diagnostics {
  pageErrors: string[]
  consoleErrors: string[]
  failedRequests: string[]
}

function trackDiagnostics(page: Page): Diagnostics {
  const diagnostics: Diagnostics = {
    pageErrors: [],
    consoleErrors: [],
    failedRequests: [],
  }
  page.on('pageerror', (error) => diagnostics.pageErrors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') diagnostics.consoleErrors.push(message.text())
  })
  page.on('requestfailed', (request) => {
    diagnostics.failedRequests.push(
      `${request.method()} ${request.url()} (${request.failure()?.errorText ?? 'unknown error'})`,
    )
  })
  return diagnostics
}

function formatDiagnostics(diagnostics: Diagnostics): string {
  return [
    ...diagnostics.pageErrors.map((error) => `[pageerror] ${error}`),
    ...diagnostics.consoleErrors.map((error) => `[console.error] ${error}`),
    ...diagnostics.failedRequests.map((request) => `[requestfailed] ${request}`),
  ].join('\n')
}

async function installOfflineMap(page: Page): Promise<void> {
  await page.route(/^https?:\/\/(?!127\.0\.0\.1(?::\d+)?\/)/, async (route) => {
    if (route.request().url() === TEST_MAP_STYLE_URL) {
      await route.fulfill({
        body: JSON.stringify(TEST_MAP_STYLE),
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' },
      })
      return
    }
    await route.abort()
  })

  await page.route(`${TEST_GLYPH_URL_PREFIX}**`, async (route) => {
    const url = new URL(route.request().url())
    const segments = url.pathname.split('/')
    const range = decodeURIComponent(segments.at(-1) ?? '').replace(/\.pbf$/, '')
    const fontstack = decodeURIComponent(segments.at(-2) ?? '')
    await route.fulfill({
      body: buildEmptyGlyphPbf(fontstack, range),
      contentType: 'application/x-protobuf',
      headers: { 'access-control-allow-origin': '*' },
    })
  })
}

interface HermeticFixtures {
  _hermetic: void
}

export const test = base.extend<HermeticFixtures>({
  _hermetic: [
    async ({ page }, use, testInfo) => {
      const diagnostics = trackDiagnostics(page)
      await installOfflineMap(page)
      await use()

      const failures = formatDiagnostics(diagnostics)
      if (failures !== '') {
        await testInfo.attach('browser-diagnostics.txt', {
          body: failures,
          contentType: 'text/plain',
        })
      }
      expect(diagnostics.pageErrors, failures).toEqual([])
      expect(diagnostics.consoleErrors, failures).toEqual([])
      expect(diagnostics.failedRequests, failures).toEqual([])
    },
    { auto: true },
  ],
})

export { expect }
export type { Diagnostics }
