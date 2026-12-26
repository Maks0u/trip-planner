import { expect, test } from './fixtures/hermetic'

test('toolbar francisée : H1–H6, paragraphe, gras, italique, focus et navigation clavier', async ({
  page,
}) => {
  await page.goto('./')

  const toolbar = page.getByRole('toolbar', { name: 'Mise en forme du document' })
  await expect(toolbar).toHaveCount(1)
  for (const label of ['Titres', 'Paragraphe', 'Gras', 'Italique', 'Liste à puces', 'Annuler', 'Rétablir']) {
    await expect(page.getByRole('button', { name: label, exact: true })).toBeVisible()
  }

  const editor = page.locator('.ProseMirror')
  await editor.click()
  await page.keyboard.type('Titre de voyage')

  await page.getByRole('button', { name: 'Titres', exact: true }).click()
  await expect(page.getByText('Titre 6', { exact: true })).toBeVisible()
  await page.getByText('Titre 1', { exact: true }).click()
  await expect(editor.locator('h1')).toHaveText('Titre de voyage')
  await expect(editor).toBeFocused()

  await page.keyboard.press('Control+Alt+5')
  await expect(editor.locator('h5')).toHaveText('Titre de voyage')
  await page.keyboard.press('Control+Alt+6')
  await expect(editor.locator('h6')).toHaveText('Titre de voyage')

  await page.getByRole('button', { name: 'Paragraphe', exact: true }).click()
  await expect(editor.locator('p')).toHaveText('Titre de voyage')
  await expect(editor).toBeFocused()

  await page.keyboard.press('Control+A')
  const bold = page.getByRole('button', { name: 'Gras', exact: true })
  await bold.click()
  await expect(editor.locator('strong')).toHaveText('Titre de voyage')
  await expect(bold).toHaveAttribute('aria-pressed', 'true')
  await expect(editor).toBeFocused()

  const italic = page.getByRole('button', { name: 'Italique', exact: true })
  await italic.click()
  await expect(editor.locator('em')).toHaveText('Titre de voyage')
  await expect(italic).toHaveAttribute('aria-pressed', 'true')
  await expect(editor).toBeFocused()

  // Navigation aux flèches et retour du focus à l’éditeur après une commande.
  const titles = page.getByRole('button', { name: 'Titres', exact: true })
  await titles.focus()
  await page.keyboard.press('ArrowRight')
  await expect(page.getByRole('button', { name: 'Paragraphe', exact: true })).toBeFocused()
  await page.keyboard.press('ArrowLeft')
  await expect(titles).toBeFocused()

  // Menu déroulant complet de H1 à H6.
  await titles.click()
  for (const level of [1, 2, 3, 4, 5, 6]) {
    await expect(page.getByText(`Titre ${level}`, { exact: true })).toBeVisible()
  }
  await page.keyboard.press('Escape')
})
