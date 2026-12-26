import { expect, test } from './fixtures/hermetic'

test('shell en thème clair, grille 2 colonnes pleine largeur puis empilée sous 900 px, sans extensions retirées', async ({
  page,
}) => {
  await page.goto('./')

  const banner = page.getByLabel('Barre de document')
  const workspace = page.locator('.workspace')
  const editorPane = page.locator('.editor-pane')
  const mapPane = page.locator('.map-pane')

  await expect(banner).toBeVisible()
  await expect(page.getByRole('region', { name: 'Carte des POIs' })).toBeVisible()
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme)).toBe('light')
  await expect(page.getByRole('button', { name: /thème|sombre/i })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /Liste numérotée|Liste de tâches/i })).toHaveCount(0)

  const bannerBox = (await banner.boundingBox())!
  const workspaceBox = (await workspace.boundingBox())!
  const leftBox = (await editorPane.boundingBox())!
  const rightBox = (await mapPane.boundingBox())!
  expect(bannerBox.y).toBeLessThan(workspaceBox.y)
  expect(Math.abs(leftBox.width - rightBox.width)).toBeLessThan(2)
  expect(leftBox.x + leftBox.width).toBeLessThanOrEqual(rightBox.x + 1)
  expect(workspaceBox.width).toBeGreaterThan(1100)

  await page.setViewportSize({ width: 800, height: 900 })
  const narrowLeft = (await editorPane.boundingBox())!
  const narrowRight = (await mapPane.boundingBox())!
  expect(narrowRight.y).toBeGreaterThanOrEqual(narrowLeft.y + narrowLeft.height - 2)
  expect(Math.abs(narrowLeft.width - narrowRight.width)).toBeLessThan(2)
})

test('liste à puces unique non imbriquée (Entrée et Tab) et historique annuler/rétablir', async ({
  page,
}) => {
  await page.goto('./')
  const editor = page.locator('.ProseMirror')
  await editor.click()

  const listButton = page.getByRole('button', { name: 'Liste à puces', exact: true })
  await listButton.click()
  await expect(listButton).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.type('Première étape')
  await page.keyboard.press('Enter')
  await page.keyboard.type('Deuxième étape')

  await page.keyboard.press('Tab')
  await expect(editor.locator('ul')).toHaveCount(1)
  await expect(editor.locator('ul ul')).toHaveCount(0)
  await expect(editor.locator('li')).toHaveCount(2)
  await expect(editor.locator('li').first()).toHaveText('Première étape')

  // Tentative de raccourci de sous-liste après repositionnement dans la première puce.
  await editor.locator('li').first().click()
  await page.keyboard.press('Tab')
  await expect(editor.locator('ul ul')).toHaveCount(0)

  // Raccourci natif de liste et undo/redo via les boutons francisés.
  await page.getByRole('button', { name: 'Annuler', exact: true }).click()
  await expect(editor).toBeFocused()
  await expect(page.getByRole('button', { name: 'Rétablir', exact: true })).toBeEnabled()
  await page.getByRole('button', { name: 'Rétablir', exact: true }).click()
  await expect(editor).toBeFocused()

  // La liste reste limitée à des paragraphes simples, sans liste enfant.
  const items = await editor.locator('li').allInnerTexts()
  expect(items).toEqual(['Première étape', 'Deuxième étape'])
})
