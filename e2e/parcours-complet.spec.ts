import { readFile } from 'node:fs/promises'
import { expect, test } from './fixtures/hermetic'
import { importDocument } from './fixtures/documents'

const LEGACY_V1 = {
  title: 'Ancien voyage v1',
  version: 1,
  doc: {
    type: 'doc',
    content: [
      { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Ancien H2' }] },
      { type: 'heading', attrs: { level: 3 }, content: [{ type: 'text', text: 'Ancien H3' }] },
      {
        type: 'paragraph',
        content: [{ type: 'poi', attrs: { label: 'Étretat', lat: '49.707', lng: '0.205' } }],
      },
    ],
  },
}

test('parcours de bout en bout complet : rédaction, POIs, carte, export, nouveau, réimport et ancien JSON v1', async ({
  page,
}) => {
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
  await page.goto('./')
  const editor = page.locator('.ProseMirror')

  await page.getByLabel('Titre du document').fill('Grand tour complet')

  // Titres H1–H6 via raccourcis natifs.
  await editor.click()
  for (const level of [1, 2, 3, 4, 5, 6]) {
    await page.keyboard.press(`Control+Alt+${level}`)
    await page.keyboard.type(`Titre niveau ${level}`)
    await page.keyboard.press('Enter')
  }
  for (const level of [1, 2, 3, 4, 5, 6]) {
    await expect(editor.locator(`h${level}`)).toHaveText(`Titre niveau ${level}`)
  }

  // Gras et italique via la toolbar (retour du focus à l’éditeur).
  await page.keyboard.type('Hors titre ')
  const boldButton = page.getByRole('button', { name: 'Gras', exact: true })
  const italicButton = page.getByRole('button', { name: 'Italique', exact: true })
  await boldButton.click()
  await expect(boldButton).toHaveAttribute('aria-pressed', 'true')
  await expect(editor).toBeFocused()
  await page.keyboard.type('Gras')
  await expect(editor.locator('strong').last()).toHaveText('Gras')
  await italicButton.click()
  await expect(italicButton).toHaveAttribute('aria-pressed', 'true')
  await expect(editor).toBeFocused()
  await page.keyboard.type('Italique')
  await expect(editor.locator('em').last()).toContainText('Italique')

  // Liste à puces non imbriquée contenant POI par recherche Nominatim et texte libre.
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: 'Liste à puces', exact: true }).click()
  await page.keyboard.type('Départ ')
  await page.getByRole('button', { name: 'Insérer un POI', exact: true }).click()
  await page.getByLabel('Rechercher un lieu').fill('Lyon')
  await page.getByLabel('Rechercher un lieu').press('Enter')
  await expect(page.getByRole('status')).toContainText('1 résultat')
  await page.getByRole('button', { name: 'Gare de Lyon, Paris' }).click()
  await page.getByRole('button', { name: 'Insérer', exact: true }).click()
  await expect(editor.locator('li').first().locator('[data-type="poi"]')).toHaveText('Gare de Lyon, Paris')

  await page.keyboard.type(' puis ')
  await page.keyboard.type('[Marseille](geo:43.2965,5.3698)')
  await expect(editor.locator('li').first().locator('[data-type="poi"]').nth(1)).toHaveText('Marseille')
  await page.keyboard.press('Tab')
  await expect(editor.locator('ul ul')).toHaveCount(0)
  await page.keyboard.press('Enter')
  await page.keyboard.type('Étape libre')
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: 'Paragraphe', exact: true }).click()

  // POI orphelin hors liste via syntaxe geo: puis édition de ce POI.
  await page.keyboard.type('Orphelin : [Bordeaux](geo:44.8378,-0.5792)')
  await expect(editor.locator('[data-type="poi"]')).toHaveCount(3)
  await editor.locator('[data-type="poi"]').nth(2).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.getByLabel('Libellé').fill('Bordeaux centre')
  await page.getByRole('button', { name: 'Enregistrer', exact: true }).click()
  await expect(editor.locator('[data-type="poi"]').nth(2)).toHaveText('Bordeaux centre')
  await expect(editor.locator('[data-type="poi"]').nth(2)).toHaveAttribute('title', '44.8378, -0.5792')

  // Carte : état prêt, Itinéraires et orphelins visibles via recadrage.
  await expect(page.locator('.map-container')).toHaveAttribute('data-map-status', 'ready')
  await page.getByRole('button', { name: 'Recadrer les POIs' }).click()
  await expect(page.locator('.map-container')).toHaveAttribute('data-map-idle', 'true')
  await expect(editor.locator('ul ul')).toHaveCount(0)
  await expect(editor.locator('ul')).toHaveCount(1)

  // Export JSON v1.
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Exporter', exact: true }).click()
  const download = await downloadPromise
  const jsonText = await readFile((await download.path())!, 'utf-8')
  const exported = JSON.parse(jsonText)
  expect(exported.version).toBe(1)
  expect(exported.title).toBe('Grand tour complet')
  const exportedStr = JSON.stringify(exported)
  for (let level = 1; level <= 6; level += 1) {
    expect(exportedStr).toContain(`"level":${level}`)
  }
  expect(exportedStr).toContain('"bold"')
  expect(exportedStr).toContain('"italic"')
  expect(exportedStr).toContain('Bordeaux centre')
  expect(exportedStr).toContain('Gare de Lyon, Paris')

  // Nouveau document avec confirmation native acceptée.
  page.once('dialog', (d) => void d.accept())
  await page.getByRole('button', { name: 'Nouveau document', exact: true }).click()
  await expect(page.getByLabel('Titre du document')).toHaveValue('')
  await expect(editor.locator('[data-type="poi"]')).toHaveCount(0)
  await expect(editor.locator('h1')).toHaveCount(0)

  // Le bouton Annuler / Ctrl+Z ne restaure pas l’ancien voyage.
  await expect(page.getByRole('button', { name: 'Annuler', exact: true })).toBeDisabled()
  await editor.click()
  await page.keyboard.type('Repère nouveau')
  await page.getByRole('button', { name: 'Annuler', exact: true }).click()
  await expect(editor).not.toContainText('Repère nouveau')
  await expect(editor).not.toContainText('Titre niveau 1')
  await expect(page.getByRole('button', { name: 'Annuler', exact: true })).toBeDisabled()

  // Réimport du fichier exporté (confirmation native acceptée car titre éventuel).
  page.on('dialog', (d) => void d.accept())
  await importDocument(page, 'export.json', exported)
  await expect(page.getByLabel('Titre du document')).toHaveValue('Grand tour complet')
  for (let level = 1; level <= 6; level += 1) {
    await expect(editor.locator(`h${level}`)).toHaveText(`Titre niveau ${level}`)
  }
  await expect(editor.locator('[data-type="poi"]')).toHaveCount(3)
  await expect(editor.locator('ul ul')).toHaveCount(0)
  await expect(editor.locator('[data-type="poi"]').nth(2)).toHaveText('Bordeaux centre')

  // Import d’un ancien JSON v1 (H2/H3).
  await importDocument(page, 'legacy.json', LEGACY_V1)
  await expect(page.getByLabel('Titre du document')).toHaveValue('Ancien voyage v1')
  await expect(editor.locator('h2')).toHaveText('Ancien H2')
  await expect(editor.locator('h3')).toHaveText('Ancien H3')
  await expect(editor.locator('[data-type="poi"]')).toHaveText('Étretat')
})
