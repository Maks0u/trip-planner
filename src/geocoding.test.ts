import { afterEach, describe, expect, it, vi } from 'vitest'
import { mountApp } from './app'
import {
  DEFAULT_NOMINATIM_URL,
  createGeocodingService,
  type GeocodingResult,
} from './geocoding'

function createFakeClock(start = 0) {
  let current = start
  const sleeps: number[] = []
  return {
    now: () => current,
    sleep: async (ms: number) => {
      sleeps.push(ms)
      current += ms
    },
    sleeps,
  }
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

describe('createGeocodingService', () => {
  it('utilise Nominatim public par défaut', () => {
    const service = createGeocodingService({
      fetchImpl: vi.fn<typeof fetch>(),
    })
    expect(service.getBaseUrl()).toBe(DEFAULT_NOMINATIM_URL)
  })

  it('applique un throttle global d’au moins 1 seconde entre deux requêtes réseau', async () => {
    const clock = createFakeClock(1000)
    const fetchImpl = vi.fn<typeof fetch>().mockImplementation(async () =>
      jsonResponse([{ display_name: 'Lyon, France', lat: '45.7578', lon: '4.8320' }]),
    )
    const service = createGeocodingService({
      fetchImpl,
      now: clock.now,
      sleep: clock.sleep,
    })

    const first = await service.search('Lyon')
    const second = await service.search('Paris')

    expect(first.ok).toBe(true)
    expect(second.ok).toBe(true)
    expect(fetchImpl).toHaveBeenCalledTimes(2)
    expect(clock.sleeps).toEqual([1000])
  })

  it('réutilise le cache de session pour une même requête et isole le cache par URL de service', async () => {
    const clock = createFakeClock(0)
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse([{ display_name: 'Lyon, France', lat: '45.7578', lon: '4.8320' }]),
      )
      .mockResolvedValueOnce(
        jsonResponse([{ display_name: 'Lyon (miroir)', lat: '45.7600', lon: '4.8400' }]),
      )

    const service = createGeocodingService({
      fetchImpl,
      now: clock.now,
      sleep: clock.sleep,
    })

    const first = await service.search('  Lyon  ')
    const cached = await service.search('lyon')

    expect(fetchImpl).toHaveBeenCalledTimes(1)
    expect(first).toEqual({
      ok: true,
      fromCache: false,
      results: [{ displayName: 'Lyon, France', lat: '45.7578', lng: '4.8320' } satisfies GeocodingResult],
    })
    expect(cached).toEqual({
      ok: true,
      fromCache: true,
      results: [{ displayName: 'Lyon, France', lat: '45.7578', lng: '4.8320' } satisfies GeocodingResult],
    })

    service.setBaseUrl('https://nominatim.example.org/search')
    const afterUrlChange = await service.search('Lyon')

    expect(fetchImpl).toHaveBeenCalledTimes(2)
    expect(String(fetchImpl.mock.calls[1]?.[0])).toContain('https://nominatim.example.org/search')
    expect(afterUrlChange).toEqual({
      ok: true,
      fromCache: false,
      results: [{ displayName: 'Lyon (miroir)', lat: '45.7600', lng: '4.8400' } satisfies GeocodingResult],
    })
  })

  it('signale les erreurs réseau, HTTP 429 et HTTP 5xx sans nouvelle tentative automatique', async () => {
    const clock = createFakeClock(0)
    const networkFetch = vi.fn<typeof fetch>().mockRejectedValueOnce(new TypeError('Failed to fetch'))
    const networkService = createGeocodingService({
      fetchImpl: networkFetch,
      now: clock.now,
      sleep: clock.sleep,
    })
    const networkResult = await networkService.search('Lyon')
    expect(networkFetch).toHaveBeenCalledTimes(1)
    expect(networkResult.ok).toBe(false)
    if (!networkResult.ok) {
      expect(networkResult.kind).toBe('network')
    }

    const rateLimitFetch = vi.fn<typeof fetch>().mockResolvedValueOnce(jsonResponse({}, 429))
    const rateLimitService = createGeocodingService({
      fetchImpl: rateLimitFetch,
      now: clock.now,
      sleep: clock.sleep,
    })
    const rateLimitResult = await rateLimitService.search('Lyon')
    expect(rateLimitFetch).toHaveBeenCalledTimes(1)
    expect(rateLimitResult.ok).toBe(false)
    if (!rateLimitResult.ok) {
      expect(rateLimitResult.kind).toBe('rate-limit')
      expect(rateLimitResult.message).toContain('429')
    }

    const serverErrorFetch = vi.fn<typeof fetch>().mockResolvedValueOnce(jsonResponse({}, 503))
    const serverErrorService = createGeocodingService({
      fetchImpl: serverErrorFetch,
      now: clock.now,
      sleep: clock.sleep,
    })
    const serverErrorResult = await serverErrorService.search('Lyon')
    expect(serverErrorFetch).toHaveBeenCalledTimes(1)
    expect(serverErrorResult.ok).toBe(false)
    if (!serverErrorResult.ok) {
      expect(serverErrorResult.kind).toBe('http')
      expect(serverErrorResult.message).toContain('503')
    }
  })
})

describe('Recherche de lieu dans le formulaire POI', () => {
  let root: HTMLDivElement | undefined
  let destroy: (() => void) | undefined

  afterEach(() => {
    destroy?.()
    destroy = undefined
    root?.remove()
    root = undefined
  })

  function setup(fetchImpl: typeof fetch) {
    const clock = createFakeClock(0)
    root = document.createElement('div')
    document.body.appendChild(root)
    const app = mountApp(root, {
      geocoding: {
        fetchImpl,
        now: clock.now,
        sleep: clock.sleep,
      },
    })
    destroy = app.destroy
    const openButton = root.querySelector<HTMLButtonElement>('button[type="button"]')!
    openButton.click()
    const form = root.querySelector<HTMLFormElement>('form.poi-form')!
    return { root, editor: app.editor, form, clock }
  }

  function clickSearch(form: HTMLFormElement) {
    const button = Array.from(form.querySelectorAll<HTMLButtonElement>('button')).find(
      (btn) => btn.textContent?.trim() === 'Rechercher',
    )
    expect(button).toBeDefined()
    button!.click()
  }

  async function flushAsync() {
    await new Promise((resolve) => setTimeout(resolve, 0))
  }

  it('n’envoie aucune requête pendant la frappe et déclenche uniquement au clic sur Rechercher', async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(
      jsonResponse([
        { display_name: 'Gare de Lyon, Paris', lat: '48.8443', lon: '2.3744' },
      ]),
    )
    const { form, editor } = setup(fetchImpl)

    const searchInput = form.querySelector<HTMLInputElement>('input[name="search"]')!
    searchInput.value = 'Gare'
    searchInput.dispatchEvent(new Event('input', { bubbles: true }))
    searchInput.value = 'Gare de Lyon'
    searchInput.dispatchEvent(new Event('input', { bubbles: true }))

    expect(fetchImpl).not.toHaveBeenCalled()

    clickSearch(form)
    await flushAsync()

    expect(fetchImpl).toHaveBeenCalledTimes(1)

    const resultButton = form.querySelector<HTMLButtonElement>('.poi-search-result')
    expect(resultButton).not.toBeNull()
    expect(resultButton?.textContent).toContain('Gare de Lyon, Paris')
    resultButton!.click()

    const labelInput = form.querySelector<HTMLInputElement>('input[name="label"]')!
    const latInput = form.querySelector<HTMLInputElement>('input[name="lat"]')!
    const lngInput = form.querySelector<HTMLInputElement>('input[name="lng"]')!

    expect(labelInput.value).toBe('Gare de Lyon, Paris')
    expect(latInput.value).toBe('48.8443')
    expect(lngInput.value).toBe('2.3744')

    // Modifiable avant insertion
    labelInput.value = 'Ma gare'
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))

    const doc = editor.getJSON()
    const poi = doc.content?.[0]?.content?.find((node) => node.type === 'poi')
    expect(poi).toEqual({
      type: 'poi',
      attrs: { label: 'Ma gare', lat: '48.8443', lng: '2.3744' },
    })
  })

  it('signale l’absence de résultat, une erreur réseau et HTTP 429 sans modifier le document et garde la saisie manuelle disponible', async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse([]))
      .mockRejectedValueOnce(new TypeError('Network down'))
      .mockResolvedValueOnce(jsonResponse({}, 429))

    const { form, editor } = setup(fetchImpl)
    const initialDoc = editor.getJSON()
    const searchInput = form.querySelector<HTMLInputElement>('input[name="search"]')!
    const status = form.querySelector<HTMLElement>('.poi-search-status')!

    // Aucun résultat
    searchInput.value = 'Inconnu'
    clickSearch(form)
    await flushAsync()
    expect(status.textContent).toMatch(/aucun résultat/i)
    expect(editor.getJSON()).toEqual(initialDoc)

    // Erreur réseau
    searchInput.value = 'Lyon'
    clickSearch(form)
    await flushAsync()
    expect(status.textContent).toMatch(/joindre|réseau|connexion/i)
    expect(editor.getJSON()).toEqual(initialDoc)

    // HTTP 429
    searchInput.value = 'Paris'
    clickSearch(form)
    await flushAsync()
    expect(status.textContent).toContain('429')
    expect(editor.getJSON()).toEqual(initialDoc)

    // Pas de retry automatique
    expect(fetchImpl).toHaveBeenCalledTimes(3)

    // Saisie manuelle toujours possible
    form.querySelector<HTMLInputElement>('input[name="label"]')!.value = 'Lieu manuel'
    form.querySelector<HTMLInputElement>('input[name="lat"]')!.value = '45.0'
    form.querySelector<HTMLInputElement>('input[name="lng"]')!.value = '4.0'
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))

    const poi = editor.getJSON().content?.[0]?.content?.find((node) => node.type === 'poi')
    expect(poi).toEqual({
      type: 'poi',
      attrs: { label: 'Lieu manuel', lat: '45.0', lng: '4.0' },
    })
  })

  it('affiche le crédit OpenStreetMap avec le lien vers la licence', () => {
    const { form } = setup(vi.fn<typeof fetch>())
    const link = form.querySelector<HTMLAnchorElement>(
      'a[href="https://www.openstreetmap.org/copyright"]',
    )
    expect(link).not.toBeNull()
    expect(form.textContent).toContain('© OpenStreetMap')
  })

  it('permet de changer l’URL du service depuis les paramètres sans réutiliser le cache', async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse([{ display_name: 'Lyon (public)', lat: '45.7578', lon: '4.8320' }]),
      )
      .mockResolvedValueOnce(
        jsonResponse([{ display_name: 'Lyon (custom)', lat: '45.7600', lon: '4.8400' }]),
      )
    const { form } = setup(fetchImpl)

    const searchInput = form.querySelector<HTMLInputElement>('input[name="search"]')!
    const urlInput = form.querySelector<HTMLInputElement>('input[name="geocodingUrl"]')!
    expect(urlInput.value).toBe(DEFAULT_NOMINATIM_URL)

    searchInput.value = 'Lyon'
    clickSearch(form)
    await flushAsync()
    expect(fetchImpl).toHaveBeenCalledTimes(1)

    urlInput.value = 'https://custom-nominatim.example/search'
    urlInput.dispatchEvent(new Event('change', { bubbles: true }))

    clickSearch(form)
    await flushAsync()
    expect(fetchImpl).toHaveBeenCalledTimes(2)
    expect(String(fetchImpl.mock.calls[1]?.[0])).toContain('https://custom-nominatim.example/search')
  })
})
