import { readFile } from 'node:fs/promises'
import type { Download } from '@playwright/test'
import { expect, test } from './fixtures/hermetic'

const LEGACY_V1 = {
  title: 'Circuit Normandie (ancien)',
  version: 1,
  doc: {
    type: 'doc',
    content: [
      { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Côte d’Albâtre' }] },
      { type: 'heading', attrs: { level: 3 }, content: [{ type: 'text', text: 'Jour 1' }] },
      {
        type: 'paragraph',
        content: [
          { type: 'text', text: 'Départ ', marks: [{ type: 'bold' }] },
          { type: 'text', text: 'matinal', marks: [{ type: 'italic' }] },
          { type: 'text', text: ' ' },
          { type: 'poi', attrs: { label: 'Étretat', lat: '49.707', lng: '0.205' } },
        ],
      },
    ],
  },
}

const RICH_V1 = {
  title: 'Grand tour des Alpes',
  version: 1,
  doc: {
    type: 'doc',
    content: [
      ...[1, 2, 3, 4, 5, 6].map((level) => ({
        type: 'heading',
        attrs: { level },
        content: [{ type: 'text', text: `Section niveau ${level}` }],
      })),
      {
        type: 'paragraph',
        content: [
          { type: 'text', text: 'Texte en gras', marks: [{ type: 'bold' }] },
          { type: 'text', text: ' et ' },
          { type: 'text', text: 'italique', marks: [{ type: 'italic' }] },
        ],
      },
      {
        type: 'bulletList',
        content: [
          {
            type: 'listItem',
            content: [
              {
                type: 'paragraph',
                content: [
                  { type: 'poi', attrs: { label: 'Chamonix', lat: '45.9237', lng: '6.8694' } },
                ],
              },
            ],
          },
          {
            type: 'listItem',
            content: [
              { type: 'paragraph', content: [{ type: 'text', text: 'Étape non POI' }] },
            ],
          },
        ],
      },
      { type: 'paragraph', content: [{ type: 'text', text: 'Interlude' }] },
      {
        type: 'bulletList',
        content: [
          {
            type: 'listItem',
            content: [
              {
                type: 'paragraph',
                content: [
                  { type: 'poi', attrs: { label: 'Annecy', lat: '45.8992', lng: '6.1294' } },
                ],
              },
            ],
          },
        ],
      },
    ],
  },
}

async function downloadPayload(page: import('@playwright/test').Page): Promise<{ download: Download; json: string }> {
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Exporter', exact: true }).click()
  const download = await downloadPromise
  const path = await download.path()
  return { download, json: await readFile(path!, 'utf-8') }
}

test('persistance après rechargement et Nouveau document avec dialog accepté/refusé', async ({
  page,
}) => {
  await page.goto('./')
  const titleInput = page.getByLabel('Titre du document')
  await expect(titleInput).toHaveAttribute('placeholder', 'Sans titre')

  await titleInput.fill('Escapade à Lille')
  const editor = page.locator('.ProseMirror')
  await editor.click()
  await page.keyboard.type('Visiter la Grand Place')

  await expect
    .poll(async () => {
      const raw = await page.evaluate(() =>
        window.localStorage.getItem('trip-planner:document:v1'),
      )
      return raw ?? ''
    })
    .toContain('Escapade à Lille')

  await page.reload()
  await expect(titleInput).toHaveValue('Escapade à Lille')
  await expect(editor).toContainText('Visiter la Grand Place')

  // Refus natif : rien ne change.
  page.once('dialog', (dialog) => {
    expect(dialog.type()).toBe('confirm')
    void dialog.dismiss()
  })
  await page.getByRole('button', { name: 'Nouveau document', exact: true }).click()
  await expect(titleInput).toHaveValue('Escapade à Lille')
  await expect(editor).toContainText('Visiter la Grand Place')

  // Acceptation native : document vierge et historique vide.
  page.once('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: 'Nouveau document', exact: true }).click()
  await expect(titleInput).toHaveValue('')
  await expect(editor.locator('h1, p')).not.toContainText('Visiter la Grand Place')
  await expect(page.getByRole('button', { name: 'Annuler', exact: true })).toBeDisabled()

  await page.keyboard.press('Control+z')
  await expect(editor).not.toContainText('Visiter la Grand Place')
})

test('import d’un ancien JSON v1 (H2/H3) et refus d’un JSON invalide sans perte', async ({
  page,
}) => {
  await page.goto('./')
  const fileInput = page.getByLabel('Fichier JSON à importer')

  await fileInput.setInputFiles({
    name: 'ancien-v1.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(LEGACY_V1)),
  })
  await expect(page.getByLabel('Titre du document')).toHaveValue('Circuit Normandie (ancien)')
  const editor = page.locator('.ProseMirror')
  await expect(editor.locator('h2')).toHaveText('Côte d’Albâtre')
  await expect(editor.locator('h3')).toHaveText('Jour 1')
  await expect(editor.locator('strong')).toHaveText('Départ ')
  await expect(editor.locator('em')).toHaveText('matinal')
  await expect(editor.locator('[data-type="poi"]')).toHaveCount(1)

  // JSON invalide (nœud codeBlock hors liste blanche) : refusé sans dialog ni altération.
  let dialogSeen = false
  page.on('dialog', (dialog) => {
    dialogSeen = true
    void dialog.accept()
  })
  await fileInput.setInputFiles({
    name: 'invalide.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({
        title: 'Invalide',
        version: 1,
        doc: { type: 'doc', content: [{ type: 'codeBlock' }] },
      }),
    ),
  })
  const alert = page.getByRole('alert')
  await expect(alert).toBeVisible()
  await expect(alert).toContainText(/non pris en charge/i)
  expect(dialogSeen).toBe(false)
  await expect(page.getByLabel('Titre du document')).toHaveValue('Circuit Normandie (ancien)')
  await expect(editor.locator('h2')).toHaveText('Côte d’Albâtre')
  await expect(editor.locator('[data-type="poi"]')).toHaveCount(1)

  // Import d'un JSON mal formé également refusé.
  await fileInput.setInputFiles({
    name: 'corrompu.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{ pas du json'),
  })
  await expect(page.getByRole('alert')).toContainText(/JSON valide/i)
})

test('round-trip complet export → Nouveau document → Import (H1–H6, marques, listes, POIs) et refus d’import confirmé', async ({
  page,
}) => {
  await page.goto('./')
  const fileInput = page.getByLabel('Fichier JSON à importer')
  await fileInput.setInputFiles({
    name: 'riche.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(RICH_V1)),
  })

  const editor = page.locator('.ProseMirror')
  for (const level of [1, 2, 3, 4, 5, 6]) {
    await expect(editor.locator(`h${level}`)).toHaveText(`Section niveau ${level}`)
  }
  await expect(editor.locator('ul')).toHaveCount(2)
  await expect(editor.locator('ul ul')).toHaveCount(0)
  await expect(editor.locator('[data-type="poi"]')).toHaveCount(2)

  const { download, json } = await downloadPayload(page)
  expect(download.suggestedFilename()).toMatch(/\.json$/)
  const parsed = JSON.parse(json)
  expect(parsed.version).toBe(1)
  expect(parsed.title).toBe('Grand tour des Alpes')

  // Nouveau document vide le contenu (confirmation native acceptée).
  page.once('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: 'Nouveau document', exact: true }).click()
  await expect(page.getByLabel('Titre du document')).toHaveValue('')
  await expect(editor.locator('[data-type="poi"]')).toHaveCount(0)

  // Re-import du fichier exporté : round-trip fidèle.
  await fileInput.setInputFiles({
    name: download.suggestedFilename(),
    mimeType: 'application/json',
    buffer: Buffer.from(json),
  })
  await expect(page.getByLabel('Titre du document')).toHaveValue('Grand tour des Alpes')
  for (const level of [1, 2, 3, 4, 5, 6]) {
    await expect(editor.locator(`h${level}`)).toHaveText(`Section niveau ${level}`)
  }
  await expect(editor.locator('strong')).toHaveText('Texte en gras')
  await expect(editor.locator('em')).toHaveText('italique')
  await expect(editor.locator('ul')).toHaveCount(2)
  await expect(editor.locator('ul ul')).toHaveCount(0)
  await expect(editor.locator('[data-type="poi"]')).toHaveCount(2)
  await expect(page.getByRole('button', { name: 'Annuler', exact: true })).toBeDisabled()

  // Import refusé au niveau du confirm natif sur document non vierge.
  page.once('dialog', (dialog) => dialog.dismiss())
  await fileInput.setInputFiles({
    name: 'autre.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(LEGACY_V1)),
  })
  await expect(page.getByLabel('Titre du document')).toHaveValue('Grand tour des Alpes')
  await expect(editor.locator('h1')).toHaveText('Section niveau 1')
})
