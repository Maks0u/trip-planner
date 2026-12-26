import { expect, test } from './fixtures/hermetic'
import { documentFile, importDocument, poiParagraph } from './fixtures/documents'

const PARIS = { label: 'Paris', lat: '48.8566', lng: '2.3522' }

async function mockNominatim(page: import('@playwright/test').Page) {
  await page.route('https://nominatim.openstreetmap.org/search**', async (route) => {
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

test('édition au clic : préremplissage, recherche, mise à jour chip/title/carte, NodeSelection focalisée et undo isolé', async ({
  page,
}) => {
  await mockNominatim(page)
  await page.goto('./')
  const editor = page.locator('.ProseMirror')
  await editor.click()
  await page.keyboard.type('Note ')
  await page.getByRole('button', { name: 'Insérer un POI', exact: true }).click()
  await page.getByLabel('Libellé').fill(PARIS.label)
  await page.getByLabel('Latitude').fill(PARIS.lat)
  await page.getByLabel('Longitude').fill(PARIS.lng)
  await page.getByRole('button', { name: 'Insérer', exact: true }).click()
  await expect(editor.locator('p')).toContainText('Note Paris')

  const chip = editor.locator('[data-type="poi"]')
  await chip.click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await expect(page.getByLabel('Rechercher un lieu')).toBeFocused()
  await expect(page.getByLabel('Libellé')).toHaveValue('Paris')
  await expect(page.getByLabel('Latitude')).toHaveValue('48.8566')
  await expect(page.getByRole('button', { name: 'Supprimer le POI' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Supprimer le POI' })).toHaveCount(1)

  // Modalité : la frappe ne modifie pas le document derrière.
  await page.keyboard.type('X')
  await expect(editor).not.toContainText('X')

  // Recherche Nominatim simulée depuis l’édition.
  await page.getByLabel('Rechercher un lieu').fill('Lyon')
  await page.getByLabel('Rechercher un lieu').press('Enter')
  await expect(page.getByRole('status')).toContainText('1 résultat')
  await page.getByRole('button', { name: 'Gare de Lyon, Paris' }).click()
  await expect(page.getByLabel('Libellé')).toHaveValue('Gare de Lyon, Paris')

  await page.getByRole('button', { name: 'Enregistrer', exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(chip).toHaveText('Gare de Lyon, Paris')
  await expect(chip).toHaveAttribute('title', '48.844, 2.374')
  await expect(editor).toBeFocused()
  await expect(editor.locator('.ProseMirror-selectednode [data-type="poi"]')).toHaveText('Gare de Lyon, Paris')

  // Carte mise à jour : recadrer puis cliquer au centre ouvre le popup du lieu renommé.
  await page.getByRole('button', { name: 'Recadrer les POIs' }).click()
  await expect(page.locator('.map-container')).toHaveAttribute('data-map-idle', 'true')
  const canvas = page.locator('.maplibregl-canvas')
  const box = (await canvas.boundingBox())!
  await canvas.click({ position: { x: box.width / 2, y: box.height / 2 } })
  await expect(page.locator('.poi-popup-label')).toHaveText('Gare de Lyon, Paris')
  await expect(page.locator('.poi-popup-coords')).toHaveText('48.844, 2.374')

  // Undo de l’édition (sans toucher au texte « Note » saisi avant).
  await page.getByRole('button', { name: 'Annuler', exact: true }).click()
  await expect(chip).toHaveText('Paris')
  await expect(editor).toContainText('Note ')
})

test('ouverture par Entrée sur sélection clavier, indépendance de deux chips identiques, abandon Échap', async ({
  page,
}) => {
  await page.goto('./')
  await importDocument(
    page,
    'deux.json',
    documentFile('Deux Paris', [
      {
        type: 'paragraph',
        content: [
          { type: 'poi', attrs: PARIS },
          { type: 'text', text: ' et ' },
          { type: 'poi', attrs: PARIS },
        ],
      },
    ]),
  )
  const chips = page.locator('.ProseMirror [data-type="poi"]')
  const editor = page.locator('.ProseMirror')
  await editor.click()
  await page.keyboard.press('End')
  for (let i = 0; i < 20 && (await editor.locator('.ProseMirror-selectednode').count()) === 0; i += 1) {
    await page.keyboard.press('ArrowLeft')
  }
  await expect(editor.locator('.ProseMirror-selectednode')).toHaveCount(1)
  await page.keyboard.press('Enter')

  await expect(page.getByRole('dialog')).toBeVisible()
  await expect(page.getByLabel('Libellé')).toHaveValue('Paris')
  await page.getByLabel('Libellé').fill('Premier seul')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(editor).toBeFocused()
  await expect(chips.first()).toHaveText('Paris')

  // Réouverture et modification de la première seulement.
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.getByLabel('Libellé').fill('Premier seul')
  await page.getByRole('button', { name: 'Enregistrer', exact: true }).click()
  // La navigation depuis End sélectionne la 2e chip identique : seule celle-ci change.
  await expect(chips.nth(1)).toHaveText('Premier seul')
  await expect(chips.first()).toHaveText('Paris')

  // Clic extérieur abandonne sans modifier la première chip.
  await chips.first().click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.getByLabel('Libellé').fill('Jamais appliqué')
  await page.mouse.click(4, 4)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(chips.first()).toHaveText('Paris')
  await expect(chips.nth(1)).toHaveText('Premier seul')
  await expect(editor).toBeFocused()
})

test('suppression immédiate sans confirm, focus curseur et undo par bouton et Ctrl+Z ; bouton absent en création', async ({
  page,
}) => {
  await page.goto('./')
  await importDocument(page, 'sup.json', documentFile('À supprimer', [poiParagraph(PARIS)]))
  const editor = page.locator('.ProseMirror')
  const chip = editor.locator('[data-type="poi"]')

  await page.getByRole('button', { name: 'Insérer un POI', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Supprimer le POI' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Annuler', exact: true }).last().click()

  let dialogs = 0
  page.on('dialog', async (d) => {
    dialogs += 1
    await d.dismiss()
  })
  await chip.click()
  await page.getByRole('button', { name: 'Supprimer le POI' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(chip).toHaveCount(0)
  await expect(editor).toBeFocused()
  expect(dialogs).toBe(0)

  await page.getByRole('button', { name: 'Annuler', exact: true }).first().click()
  await expect(chip).toHaveCount(1)
  await chip.click()
  await page.getByRole('button', { name: 'Supprimer le POI' }).click()
  await expect(chip).toHaveCount(0)
  await editor.click()
  await page.keyboard.press('Control+z')
  await expect(chip).toHaveCount(1)
})

test('fermeture du popover d’édition lors d’un Nouveau document confirmé', async ({ page }) => {
  await page.goto('./')
  await importDocument(page, 'n.json', documentFile('Fermeture', [poiParagraph(PARIS)]))
  await page.locator('.ProseMirror [data-type="poi"]').click()
  await expect(page.getByRole('dialog')).toBeVisible()

  page.once('dialog', (dialog) => void dialog.accept())
  await page.locator('button', { hasText: 'Nouveau document' }).dispatchEvent('click')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.locator('.ProseMirror [data-type="poi"]')).toHaveCount(0)
})
