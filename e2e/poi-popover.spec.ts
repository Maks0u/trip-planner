import { expect, test } from './fixtures/hermetic'

const NOMINATIM_GLOB = 'https://nominatim.openstreetmap.org/search**'

async function mockNominatim(page: import('@playwright/test').Page) {
  await page.route(NOMINATIM_GLOB, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify([
        { display_name: 'Gare de Lyon, Paris', lat: '48.844', lon: '2.374' },
      ]),
    })
  })
}

async function expectOpaquePopover(dialog: import('@playwright/test').Locator) {
  // L’animation d’ouverture passe temporairement par opacity: 0.
  await expect(dialog).toHaveCSS('opacity', '1')
  const backgroundColor = await dialog.evaluate(
    (element) => getComputedStyle(element).backgroundColor,
  )
  const alphaMatch =
    backgroundColor.match(/^rgba\(.*,\s*([\d.]+)(%)?\)$/) ??
    backgroundColor.match(/\/\s*([\d.]+)(%)?\s*\)$/)
  const alpha =
    backgroundColor === 'transparent'
      ? 0
      : alphaMatch
        ? Number(alphaMatch[1]) / (alphaMatch[2] ? 100 : 1)
        : 1

  expect(backgroundColor).not.toBe('transparent')
  expect(backgroundColor).not.toBe('rgba(0, 0, 0, 0)')
  expect(alpha).toBe(1)
}

async function expectResultInPopover(result: import('@playwright/test').Locator) {
  await expect(result).toBeVisible()
  await result.scrollIntoViewIfNeeded()
  const geometry = await result.evaluate((element) => {
    const dialog = element.closest<HTMLElement>('[role="dialog"]')
    if (!dialog) throw new Error('Le résultat n’est pas dans un popover')
    const resultRect = element.getBoundingClientRect()
    const dialogRect = dialog.getBoundingClientRect()
    return {
      result: {
        top: resultRect.top,
        right: resultRect.right,
        bottom: resultRect.bottom,
        left: resultRect.left,
      },
      dialog: {
        top: dialogRect.top,
        right: dialogRect.right,
        bottom: dialogRect.bottom,
        left: dialogRect.left,
      },
      viewport: { width: window.innerWidth, height: window.innerHeight },
    }
  })
  const tolerance = 1

  expect(geometry.result.top).toBeGreaterThanOrEqual(geometry.dialog.top - tolerance)
  expect(geometry.result.bottom).toBeLessThanOrEqual(geometry.dialog.bottom + tolerance)
  expect(geometry.result.left).toBeGreaterThanOrEqual(geometry.dialog.left - tolerance)
  expect(geometry.result.right).toBeLessThanOrEqual(geometry.dialog.right + tolerance)
  expect(geometry.result.top).toBeGreaterThanOrEqual(-tolerance)
  expect(geometry.result.bottom).toBeLessThanOrEqual(geometry.viewport.height + tolerance)
  expect(geometry.result.left).toBeGreaterThanOrEqual(-tolerance)
  expect(geometry.result.right).toBeLessThanOrEqual(geometry.viewport.width + tolerance)
}

test('création POI : insertion milieu et fin, curseur après la chip, undo sans perte du texte', async ({ page }) => {
  await page.goto('./')
  const editor = page.locator('.ProseMirror')
  const insertButton = page.getByRole('button', { name: 'Insérer un POI', exact: true })

  await editor.click()
  await page.keyboard.type('AB')
  await page.keyboard.press('ArrowLeft')
  await insertButton.click()
  await expect(page.getByLabel('Rechercher un lieu')).toBeFocused()
  await page.getByLabel('Libellé').fill('X')
  await page.getByLabel('Latitude').fill('48')
  await page.getByLabel('Longitude').fill('2')
  await page.getByRole('button', { name: 'Insérer', exact: true }).click()

  await expect(page.getByLabel('Libellé')).toHaveCount(0)
  await expect(editor).toBeFocused()
  await expect(editor.locator('p')).toHaveText('AXB')
  await page.keyboard.type('!')
  await expect(editor.locator('p')).toHaveText('AX!B')

  // Un undo retire le POI sans supprimer le texte adjacent.
  await page.keyboard.press('Control+z')
  await expect(editor.locator('p')).toHaveText('AXB')
  await page.getByRole('button', { name: 'Annuler', exact: true }).click()
  await expect(editor.locator('[data-type="poi"]')).toHaveCount(0)
  await expect(editor.locator('p')).toHaveText('AB')

  // Insertion en fin de texte.
  await editor.click()
  await page.keyboard.press('End')
  await page.keyboard.type('Fin')
  await insertButton.click()
  await page.getByLabel('Libellé').fill('Marseille')
  await page.getByRole('button', { name: 'Insérer', exact: true }).click()
  await expect(editor.locator('p').last()).toContainText('Fin')
  await expect(editor.locator('p').last().locator('[data-type="poi"]')).toHaveText('Marseille')
  await page.keyboard.type('?')
  await expect(editor.locator('p').last()).toHaveText(/FinMarseille\?/)
})

test('recherche hermétique, préremplissage, Entrée et coordonnées hors limites', async ({ page }) => {
  let requests = 0
  await mockNominatim(page)
  page.on('request', (request) => {
    if (request.url().startsWith('https://nominatim.openstreetmap.org/search')) requests += 1
  })
  await page.goto('./')
  await page.getByRole('button', { name: 'Insérer un POI', exact: true }).click()

  await expect(page.getByText('OpenStreetMap', { exact: true })).toBeVisible()
  await page.getByText('Paramètres du service de recherche').click()
  await expect(page.getByLabel('URL du service de recherche')).toHaveValue(
    'https://nominatim.openstreetmap.org/search',
  )

  await page.getByLabel('Rechercher un lieu').fill('Lyon')
  await page.getByLabel('Rechercher un lieu').press('Enter')
  await expect(page.getByRole('status')).toContainText('1 résultat')
  expect(requests).toBe(1)
  await expect(page.getByLabel('Libellé')).toHaveValue('')

  await page.getByRole('button', { name: 'Gare de Lyon, Paris' }).click()
  await expect(page.getByLabel('Libellé')).toHaveValue('Gare de Lyon, Paris')
  await expect(page.getByLabel('Latitude')).toHaveValue('48.844')
  await expect(page.getByLabel('Longitude')).toHaveValue('2.374')

  await page.getByLabel('Latitude').fill('91')
  await page.getByRole('button', { name: 'Insérer', exact: true }).click()
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('latitude')
  await expect(page.getByLabel('Latitude')).toHaveValue('91')
  await expect(page.getByLabel('Libellé')).toHaveValue('Gare de Lyon, Paris')
  await expect(page.locator('[data-type="poi"]')).toHaveCount(0)
})

test('le popover de recherche a un fond opaque', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('button', { name: 'Insérer un POI', exact: true }).click()

  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await expectOpaquePopover(dialog)
})

test('trois résultats de recherche restent visibles et sélectionnables dans une fenêtre peu haute', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 360 })
  await page.route(NOMINATIM_GLOB, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify([
        { display_name: 'Paris, France', lat: '48.8566', lon: '2.3522' },
        { display_name: 'Paris, Texas', lat: '33.6609', lon: '-95.5555' },
        { display_name: 'Paris, Ontario', lat: '43.2', lon: '-80.3833' },
      ]),
    })
  })
  await page.goto('./')
  await page.getByRole('button', { name: 'Insérer un POI', exact: true }).click()
  await page.getByLabel('Rechercher un lieu').fill('Paris')
  await page.getByRole('button', { name: 'Rechercher', exact: true }).click()

  await expect(page.getByRole('status')).toContainText('3 résultats trouvés')
  const results = page.locator('.poi-search-results')
  await expect(results).toBeVisible()
  await expect(results.getByRole('button')).toHaveCount(3)
  const firstResult = results.getByRole('button', { name: 'Paris, France', exact: true })
  const middleResult = results.getByRole('button', { name: 'Paris, Texas', exact: true })
  const lastResult = results.getByRole('button', { name: 'Paris, Ontario', exact: true })

  await expectResultInPopover(firstResult)
  await firstResult.click()
  await expect(page.getByLabel('Libellé')).toHaveValue('Paris, France')
  await expect(page.getByLabel('Latitude')).toHaveValue('48.8566')
  await expect(page.getByLabel('Longitude')).toHaveValue('2.3522')

  await expectResultInPopover(lastResult)
  await lastResult.click()
  await expect(page.getByLabel('Libellé')).toHaveValue('Paris, Ontario')
  await expect(page.getByLabel('Latitude')).toHaveValue('43.2')
  await expect(page.getByLabel('Longitude')).toHaveValue('-80.3833')

  await expectResultInPopover(middleResult)
  await middleResult.click()
  await expect(page.getByLabel('Libellé')).toHaveValue('Paris, Texas')
  await expect(page.getByLabel('Latitude')).toHaveValue('33.6609')
  await expect(page.getByLabel('Longitude')).toHaveValue('-95.5555')
  await page.getByRole('button', { name: 'Insérer', exact: true }).click()
  await expect(page.locator('[data-type="poi"]')).toHaveText('Paris, Texas')
})

test('abandon Échap, Annuler et clic extérieur, modalité et retour du focus', async ({ page }) => {
  await page.goto('./')
  const editor = page.locator('.ProseMirror')
  const insertButton = page.getByRole('button', { name: 'Insérer un POI', exact: true })
  await editor.click()
  await page.keyboard.type('Intact')

  await insertButton.click()
  await page.getByLabel('Libellé').fill('Brouillon')
  await page.keyboard.type('modifié')
  await expect(page.locator('.ProseMirror')).toHaveText('Intact')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(editor).toBeFocused()

  await insertButton.click()
  await page.getByRole('button', { name: 'Annuler', exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(editor).toBeFocused()

  await insertButton.click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.mouse.click(4, 4)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(editor).toBeFocused()
  await expect(editor).toHaveText('Intact')
  await expect(page.locator('[data-type="poi"]')).toHaveCount(0)
})
