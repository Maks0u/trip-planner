import { expect, test } from './fixtures/hermetic'

test('chips POI : libellé seul, repli POI, title, sélection nœud, saisie et collage geo:', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('./')
  const editor = page.locator('.ProseMirror')
  await editor.click()

  await page.keyboard.type('Départ [Tour Eiffel](geo:48.8584,2.2945) fin ')
  const chip = editor.locator('[data-type="poi"]')
  await expect(chip).toHaveCount(1)
  await expect(chip).toHaveText('Tour Eiffel')
  await expect(chip).not.toContainText('48.8584')
  await expect(chip).toHaveAttribute('title', '48.8584, 2.2945')
  await expect(chip).toHaveJSProperty('tagName', 'SPAN')
  await expect(chip).toHaveAttribute('contenteditable', 'false')

  // Syntaxe incomplète au clavier : texte ordinaire sans chip supplémentaire.
  await page.keyboard.type('[Incomplet](geo:48.8')
  await expect(editor.locator('[data-type="poi"]')).toHaveCount(1)
  await expect(editor).toContainText('[Incomplet](geo:48.8')

  // Collage de plusieurs occurrences dont un libellé vide et une syntaxe incomplète.
  await page.evaluate(() =>
    navigator.clipboard.writeText(' Coller [](geo:45.76,4.83) et [Lyon](geo:45.764,4.8357) ou [Malo](geo:48.6) '),
  )
  await page.keyboard.press('Control+V')
  await expect(editor.locator('[data-type="poi"]')).toHaveCount(3)
  await expect(chip.nth(1)).toHaveText('POI')
  await expect(chip.nth(1)).toHaveAttribute('title', '45.76, 4.83')
  await expect(chip.nth(2)).toHaveText('Lyon')
  await expect(editor).toContainText('[Malo](geo:48.6)')

  // Sélection au clavier d'un nœud atomique et style visuel dédié.
  const firstChip = chip.first()
  const beforeBorder = await firstChip.evaluate((el) => getComputedStyle(el).borderColor)
  await firstChip.click()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  const nodeSelected = editor.locator('.ProseMirror-selectednode')
  if ((await nodeSelected.count()) === 0) {
    await page.keyboard.press('ArrowLeft')
  }
  await expect(editor.locator('.ProseMirror-selectednode')).toHaveCount(1)
  const selectedPill = editor.locator('.ProseMirror-selectednode').locator('[data-type="poi"]')
  await expect(selectedPill).toHaveCount(1)
  expect(await selectedPill.evaluate((el) => getComputedStyle(el).borderColor)).not.toBe(beforeBorder)

  // Navigation atomique vers la droite depuis la chip sélectionnée (prérequis Entrée ticket 07).
  await page.keyboard.press('ArrowRight')
  await expect(editor.locator('.ProseMirror-selectednode')).toHaveCount(0)
})
