import { expect, test } from '@playwright/test'

test('le site publié monte l’éditeur React et sa toolbar francisée', async ({ page }, testInfo) => {
  test.setTimeout(60_000)
  const baseUrl = testInfo.project.use.baseURL
  if (typeof baseUrl !== 'string') {
    throw new Error('baseURL du projet Pages manquante.')
  }
  const pageErrors: string[] = []
  page.on('pageerror', (error) => pageErrors.push(error.message))

  await page.goto('./')
  await expect(page.getByRole('toolbar', { name: 'Mise en forme du document' })).toBeVisible()
  const editor = page.locator('.ProseMirror')
  await editor.click()
  await page.keyboard.type('Voyage publié')
  await page.getByRole('button', { name: 'Titres', exact: true }).click()
  await page.getByText('Titre 1', { exact: true }).click()
  await expect(editor.locator('h1')).toHaveText('Voyage publié')
  expect(pageErrors).toEqual([])
})
