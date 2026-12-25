import { expect, test } from './fixtures/hermetic'

test('un POI créé dans le formulaire apparaît sur la carte', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('button', { name: 'Insérer un POI' }).click()
  await page.getByLabel('Libellé').fill('Tour Eiffel')
  await page.getByLabel('Latitude').fill('48.8584')
  await page.getByLabel('Longitude').fill('2.2945')
  await page.getByRole('button', { name: 'Insérer', exact: true }).click()

  await expect(page.locator('.editor-container [data-type="poi"]')).toContainText('Tour Eiffel')
  await expect(page.locator('.map-container')).toHaveAttribute('data-map-status', 'ready')

  await page.getByRole('button', { name: 'Recadrer les POIs' }).click()
  await expect(page.locator('.map-container')).toHaveAttribute('data-map-idle', 'true')

  const canvas = page.locator('.map-container .maplibregl-canvas')
  const box = await canvas.boundingBox()
  expect(box).not.toBeNull()
  await canvas.click({ position: { x: box!.width / 2, y: box!.height / 2 } })

  await expect(page.locator('.poi-popup-label')).toHaveText('Tour Eiffel')
  await expect(page.locator('.poi-popup-coords')).toHaveText('48.8584, 2.2945')
})
