import { expect, test } from './fixtures/hermetic'
import { documentFile, importDocument, poiParagraph, routeList } from './fixtures/documents'

const PARIS = { label: 'Paris', lat: '48.8566', lng: '2.3522' }
const LYON = { label: 'Lyon', lat: '45.764', lng: '4.8357' }
const MARSEILLE = { label: 'Marseille', lat: '43.2965', lng: '5.3698' }
const BORDEAUX = { label: 'Bordeaux', lat: '44.8378', lng: '-0.5792' }
const NANTES = { label: 'Nantes', lat: '47.2184', lng: '-1.5536' }

test('affiche un POI sur la carte et le recadre au clic sur « Recadrer les POIs »', async ({ page }) => {
  await page.goto('./')
  await importDocument(page, 'poi.json', documentFile('Escapade', [poiParagraph(PARIS)]))

  await expect(page.locator('.ProseMirror [data-type="poi"]')).toContainText('Paris')
  const map = page.locator('.map-container')
  await expect(map).toHaveAttribute('data-map-status', 'ready')

  await page.getByRole('button', { name: 'Recadrer les POIs' }).click()
  await expect(map).toHaveAttribute('data-map-idle', 'true')

  const canvas = map.locator('.maplibregl-canvas')
  const box = (await canvas.boundingBox())!
  await canvas.click({ position: { x: box.width / 2, y: box.height / 2 } })

  await expect(page.locator('.poi-popup-label')).toHaveText('Paris')
  await expect(page.locator('.poi-popup-coords')).toHaveText('48.8566, 2.3522')
})

test('trace des Itinéraires indépendants, respecte l’ordre dans une puce mixte et distingue les orphelins', async ({
  page,
}) => {
  await page.goto('./')
  const mixedList = {
    type: 'bulletList',
    content: [
      {
        type: 'listItem',
        content: [
          {
            type: 'paragraph',
            content: [
              { type: 'text', text: 'Départ ' },
              { type: 'poi', attrs: PARIS },
              { type: 'text', text: ' direction ' },
              { type: 'poi', attrs: LYON },
            ],
          },
        ],
      },
      {
        type: 'listItem',
        content: [
          {
            type: 'paragraph',
            content: [{ type: 'text', text: 'Arrivée ' }, { type: 'poi', attrs: MARSEILLE }],
          },
        ],
      },
    ],
  }
  const secondList = routeList([BORDEAUX, PARIS])
  await importDocument(
    page,
    'routes.json',
    documentFile('Grand tour', [
      poiParagraph(NANTES),
      mixedList,
      { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Retour' }] },
      secondList,
    ]),
  )

  await expect(page.locator('.ProseMirror [data-type="poi"]')).toHaveCount(6)
  const map = page.locator('.map-container')
  await expect(map).toHaveAttribute('data-map-status', 'ready')
  await page.getByRole('button', { name: 'Recadrer les POIs' }).click()
  await expect(map).toHaveAttribute('data-map-idle', 'true')

  const canvas = map.locator('.maplibregl-canvas')
  await expect(canvas).toHaveScreenshot('itineraires-separes-et-orphelin.png', { animations: 'disabled' })

  // Même ensemble de POIs mais regroupés en une seule liste : le tracé change.
  page.on('dialog', (dialog) => void dialog.accept())
  await importDocument(
    page,
    'fusion.json',
    documentFile('Tour unique', [
      poiParagraph(NANTES),
      routeList([PARIS, LYON, MARSEILLE, BORDEAUX]),
    ]),
  )
  await expect(page.locator('.ProseMirror [data-type="poi"]')).toHaveCount(5)
  await expect(map).toHaveAttribute('data-map-idle', 'true')
  await expect(canvas).toHaveScreenshot('itineraire-fusionne.png', { animations: 'disabled' })
})

test('le panneau carte est sticky sur grand écran et non sticky sous 900 px', async ({ page }) => {
  await page.goto('./')
  const mapPane = page.locator('.map-pane')
  expect(await mapPane.evaluate((el) => getComputedStyle(el).position)).toBe('sticky')
  await page.setViewportSize({ width: 800, height: 900 })
  expect(await mapPane.evaluate((el) => getComputedStyle(el).position)).toBe('static')
})
