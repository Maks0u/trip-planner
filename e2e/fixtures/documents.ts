import type { Page } from '@playwright/test'

type PoiCoordinates = {
  label: string
  lat: string
  lng: string
}

export function poiNode({ label, lat, lng }: PoiCoordinates) {
  return { type: 'poi', attrs: { label, lat, lng } }
}

export function poiParagraph(...pois: PoiCoordinates[]) {
  return {
    type: 'paragraph',
    content: pois.map(poiNode),
  }
}

export function routeList(steps: PoiCoordinates[]) {
  return {
    type: 'bulletList',
    content: steps.map((step) => ({
      type: 'listItem',
      content: [poiParagraph(step)],
    })),
  }
}

export function documentFile(title: string, content: unknown[]) {
  return {
    title,
    version: 1,
    doc: {
      type: 'doc',
      content,
    },
  }
}

export async function importDocument(page: Page, name: string, payload: unknown): Promise<void> {
  const chooserPromise = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Importer', exact: true }).click()
  const chooser = await chooserPromise
  await chooser.setFiles({
    name,
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(payload), 'utf8'),
  })
}
