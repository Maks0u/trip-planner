import { readFile } from 'node:fs/promises'
import { expect, test } from './fixtures/hermetic'

test('retrouve le titre et le POI après rechargement', async ({ page }) => {
  await page.goto('./')
  await page.getByLabel('Titre du document').fill('Voyage en France')

  await page.getByRole('button', { name: 'Insérer un POI' }).click()
  await page.getByLabel('Libellé').fill('Tour Eiffel')
  await page.getByLabel('Latitude').fill('48.8584')
  await page.getByLabel('Longitude').fill('2.2945')
  await page.getByRole('button', { name: 'Insérer', exact: true }).click()

  await page.reload()

  await expect(page.getByLabel('Titre du document')).toHaveValue('Voyage en France')
  await expect(page.locator('.editor-container [data-type="poi"]')).toContainText('Tour Eiffel')
  await expect(page.locator('.map-container')).toHaveAttribute('data-map-status', 'ready')
  await expect(page.locator('.map-container')).toHaveAttribute('data-map-idle', 'true')

  const canvas = page.locator('.map-container .maplibregl-canvas')
  const box = await canvas.boundingBox()
  expect(box).not.toBeNull()
  await canvas.click({ position: { x: box!.width / 2, y: box!.height / 2 } })
  await expect(page.locator('.poi-popup-label')).toHaveText('Tour Eiffel')
})

test("exporte puis réimporte fidèlement le document de voyage", async ({ page }) => {
  await page.goto('./')
  await page.getByLabel('Titre du document').fill('Escapade')

  await page.getByRole('button', { name: 'Insérer un POI' }).click()
  await page.getByLabel('Libellé').fill('Tour Eiffel')
  await page.getByLabel('Latitude').fill('48.8584')
  await page.getByLabel('Longitude').fill('2.2945')
  await page.getByRole('button', { name: 'Insérer', exact: true }).click()

  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Exporter' }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toBe('document.json')
  const downloadedPath = await download.path()
  expect(downloadedPath).not.toBeNull()
  const exportedText = await readFile(downloadedPath!, 'utf8')
  const exported = JSON.parse(exportedText) as {
    title: string
    version: number
    doc: unknown
  }
  expect(exported.title).toBe('Escapade')
  expect(exported.version).toBe(1)
  expect(JSON.stringify(exported.doc)).toContain('Tour Eiffel')

  page.once('dialog', async (dialog) => {
    await dialog.accept()
  })
  await page.getByRole('button', { name: 'Nouveau document' }).click()
  await expect(page.getByLabel('Titre du document')).toHaveValue('')
  await expect(page.locator('.editor-container [data-type="poi"]')).toHaveCount(0)

  const chooserPromise = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Importer' }).click()
  const chooser = await chooserPromise
  await chooser.setFiles({
    name: 'document.json',
    mimeType: 'application/json',
    buffer: Buffer.from(exportedText, 'utf8'),
  })

  await expect(page.getByLabel('Titre du document')).toHaveValue('Escapade')
  await expect(page.locator('.editor-container [data-type="poi"]')).toContainText('Tour Eiffel')
})
