import { expect, test } from './fixtures/hermetic'
import { documentFile, importDocument, poiParagraph, routeList } from './fixtures/documents'

test('affiche le tracé d’un itinéraire dans l’ordre de ses étapes', async ({ page }) => {
  await page.goto('./')
  await importDocument(
    page,
    'itineraire.json',
    documentFile('Itinéraire', [
      routeList([
        { label: 'Paris', lat: '48.8566', lng: '2.3522' },
        { label: 'Lyon', lat: '45.764', lng: '4.8357' },
        { label: 'Marseille', lat: '43.2965', lng: '5.3698' },
      ]),
    ]),
  )

  await expect(page.locator('.editor-container [data-type="poi"]')).toHaveCount(3)
  await expect(page.locator('.map-container')).toHaveAttribute('data-map-status', 'ready')
  await expect(page.locator('.map-container')).toHaveAttribute('data-map-idle', 'true')

  await expect(page.locator('.map-container .maplibregl-canvas')).toHaveScreenshot(
    'itineraire.png',
    { animations: 'disabled' },
  )
})

test('regroupe des POIs proches en cluster et zoome au clic', async ({ page }) => {
  await page.goto('./')
  await importDocument(
    page,
    'cluster.json',
    documentFile('Lieux proches', [
      poiParagraph(
        { label: 'Point A', lat: '48.8566', lng: '2.293' },
        { label: 'Point B', lat: '48.8566', lng: '2.294' },
      ),
    ]),
  )

  await expect(page.locator('.editor-container [data-type="poi"]')).toHaveCount(2)
  await expect(page.locator('.map-container')).toHaveAttribute('data-map-status', 'ready')
  await expect(page.locator('.map-container')).toHaveAttribute('data-map-idle', 'true')

  const canvas = page.locator('.map-container .maplibregl-canvas')
  await expect(canvas).toHaveScreenshot('cluster.png', { animations: 'disabled' })

  const box = await canvas.boundingBox()
  expect(box).not.toBeNull()
  await canvas.click({ position: { x: box!.width / 2, y: box!.height / 2 } })

  await expect(page.locator('.map-container')).toHaveAttribute('data-map-idle', 'false')
  await expect(page.locator('.map-container')).toHaveAttribute('data-map-idle', 'true')
  await expect(canvas).toHaveScreenshot('cluster-zoome.png', { animations: 'disabled' })
})
