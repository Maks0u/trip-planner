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

test('création POI : insertion milieu et fin, curseur après la chip, undo sans perte du texte', async ({ page }) => {
  await page.goto('./')
  const editor = page.locator('.ProseMirror')
  const insertButton = page.getByRole('button', { name: 'Insérer un POI', exact: true })

  await editor.click()
  await page.keyboard.type('AB')
  await page.keyboard.press('ArrowLeft')
  await insertButton.click()
  await expect(page.getByLabel('Libellé')).toBeFocused()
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
