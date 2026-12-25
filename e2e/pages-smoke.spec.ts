import { expect, test } from '@playwright/test'

test('le site publié crée un POI et l’affiche sur la carte OpenFreeMap', async ({
  page,
}, testInfo) => {
  test.setTimeout(60_000)
  const baseUrl = testInfo.project.use.baseURL
  if (typeof baseUrl !== 'string') {
    throw new Error('baseURL du projet Pages manquante.')
  }
  const publishedPrefix = new URL('.', baseUrl).href
  const pageErrors: string[] = []
  const failedRequests: string[] = []
  const publishedErrors: string[] = []
  page.on('pageerror', (error) => pageErrors.push(error.message))
  page.on('requestfailed', (request) => {
    const errorText = request.failure()?.errorText
    if (errorText !== 'net::ERR_ABORTED') {
      failedRequests.push(`${request.method()} ${request.url()} (${errorText})`)
    }
  })
  page.on('response', (response) => {
    if (response.status() >= 400 && response.url().startsWith(publishedPrefix)) {
      publishedErrors.push(`HTTP ${response.status()} ${response.url()}`)
    }
  })

  await page.goto('./')
  await page.getByRole('button', { name: 'Insérer un POI' }).click()
  await page.getByLabel('Libellé').fill('Tour Eiffel')
  await page.getByLabel('Latitude').fill('48.8584')
  await page.getByLabel('Longitude').fill('2.2945')
  await page.getByRole('button', { name: 'Insérer', exact: true }).click()

  await expect(page.locator('.editor-container [data-type="poi"]')).toContainText('Tour Eiffel')
  await expect(page.locator('.map-container')).toHaveAttribute('data-map-status', 'ready', {
    timeout: 30_000,
  })

  await page.getByRole('button', { name: 'Recadrer les POIs' }).click()
  await expect(page.locator('.map-container')).toHaveAttribute('data-map-idle', 'true', {
    timeout: 30_000,
  })

  const canvas = page.locator('.map-container .maplibregl-canvas')
  const box = await canvas.boundingBox()
  expect(box).not.toBeNull()
  await canvas.click({ position: { x: box!.width / 2, y: box!.height / 2 } })

  await expect(page.locator('.poi-popup-label')).toHaveText('Tour Eiffel')
  await expect(page.locator('.poi-popup-coords')).toHaveText('48.8584, 2.2945')
  expect(pageErrors).toEqual([])
  expect(failedRequests).toEqual([])
  expect(publishedErrors).toEqual([])
})
