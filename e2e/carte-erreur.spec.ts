import { expect, test } from '@playwright/test'
import { TEST_MAP_STYLE_URL } from './fixtures/map-style'

test('affiche un message visible et accessible lorsque le fond de carte ne peut pas être chargé', async ({
  page,
}) => {
  await page.route(TEST_MAP_STYLE_URL, async (route) => {
    await route.fulfill({
      status: 503,
      contentType: 'text/plain',
      body: 'Service indisponible',
      headers: { 'access-control-allow-origin': '*' },
    })
  })

  await page.goto('./')

  const mapPane = page.getByRole('region', { name: 'Carte des POIs' })
  await expect(mapPane.getByRole('alert')).toHaveText(
    'Impossible de charger la carte. Vérifiez votre connexion puis rechargez la page.',
  )
  await expect(page.locator('.map-container')).toHaveAttribute('data-map-status', 'error')
  await expect(page.getByLabel('Contenu du voyage')).toBeVisible()
  await page.getByRole('button', { name: 'Recadrer les POIs' }).click()
})
