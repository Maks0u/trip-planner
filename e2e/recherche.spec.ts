import { expect, test } from './fixtures/hermetic'

test('insère un POI à partir d’un résultat de recherche de lieu', async ({ page }) => {
  await page.route('https://nominatim.openstreetmap.org/search?**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify([
        {
          display_name: 'Gare de Lyon, Paris, France',
          lat: '48.8443',
          lon: '2.3744',
        },
      ]),
    })
  })

  await page.goto('./')
  await page.getByRole('button', { name: 'Insérer un POI' }).click()
  await page.getByLabel('Rechercher un lieu').fill('Gare de Lyon')
  await page.getByRole('button', { name: 'Rechercher' }).click()

  await page.getByRole('button', { name: 'Gare de Lyon, Paris, France' }).click()
  await expect(page.getByLabel('Libellé')).toHaveValue('Gare de Lyon, Paris, France')
  await expect(page.getByLabel('Latitude')).toHaveValue('48.8443')
  await expect(page.getByLabel('Longitude')).toHaveValue('2.3744')

  await page.getByRole('button', { name: 'Insérer', exact: true }).click()
  await expect(page.locator('.editor-container [data-type="poi"]')).toContainText(
    'Gare de Lyon, Paris, France',
  )

  await expect(page.locator('.map-container')).toHaveAttribute('data-map-status', 'ready')
  await page.getByRole('button', { name: 'Recadrer les POIs' }).click()
  await expect(page.locator('.map-container')).toHaveAttribute('data-map-idle', 'true')

  const canvas = page.locator('.map-container .maplibregl-canvas')
  const box = await canvas.boundingBox()
  expect(box).not.toBeNull()
  await canvas.click({ position: { x: box!.width / 2, y: box!.height / 2 } })
  await expect(page.locator('.poi-popup-label')).toHaveText('Gare de Lyon, Paris, France')
})
