import { expect, test } from './fixtures/hermetic'

test('la toolbar reste utilisable au clavier et le focus ne se perd pas dans l’historique', async ({
  page,
}) => {
  await page.goto('./')

  const paragraph = page.getByRole('button', { name: 'Paragraphe', exact: true })
  const poiButton = page.getByRole('button', { name: 'Insérer un POI', exact: true })
  const titleField = page.getByLabel('Titre du document')
  const formattingToolbar = page.getByRole('toolbar', {
    name: 'Mise en forme du document',
    exact: true,
  })

  await expect(formattingToolbar).toHaveCount(1)
  expect(await poiButton.evaluate((button) => button.closest('[role="toolbar"]') === null)).toBe(
    true,
  )

  await paragraph.focus()
  await page.keyboard.press('Shift+Tab')
  await expect(poiButton).toBeFocused()

  await paragraph.focus()
  await page.keyboard.press('End')
  await page.keyboard.press('Tab')
  await expect(titleField).toBeFocused()

  const editor = page.locator('.editor-container .tiptap')
  await editor.click()
  await page.keyboard.type('Test')

  const undo = page.getByRole('button', { name: 'Annuler', exact: true })
  const redo = page.getByRole('button', { name: 'Rétablir', exact: true })
  await expect(undo).toBeEnabled()
  await undo.focus()
  await page.keyboard.press('Enter')

  await expect(redo).toBeEnabled()
  await expect(redo).toBeFocused()
  expect(
    await formattingToolbar.evaluate((toolbar) => toolbar.contains(document.activeElement)),
  ).toBe(true)

  await page.keyboard.press('Enter')
  await expect(paragraph).toBeFocused()
  expect(
    await formattingToolbar.evaluate((toolbar) => toolbar.contains(document.activeElement)),
  ).toBe(true)
})
