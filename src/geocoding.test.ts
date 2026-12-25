import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mountApp } from './app'
import {
  DEFAULT_CACHE_TTL_MS,
  DEFAULT_NOMINATIM_URL,
  GEOCODING_CACHE_STORAGE_KEY,
  createGeocodingService,
  type GeocodingCacheStorage,
  type GeocodingResult,
} from './geocoding'

function createFakeClock(start = 0) {
  let current = start
  const sleeps: number[] = []
  return {
    now: () => current,
    advance: (ms: number) => {
      current += ms
    },
    sleep: async (ms: number) => {
      sleeps.push(ms)
      current += ms
    },
    sleeps,
  }
}

function createMemoryStorage(): GeocodingCacheStorage & { data: Map<string, string> } {
  const data = new Map<string, string>()
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value)
    },
    removeItem: (key) => {
      data.delete(key)
    },
  }
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

describe('createGeocodingService', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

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

  it('partage la requête en vol de deux recherches identiques rapprochées', async () => {
    const clock = createFakeClock(0)
    const fetchImpl = vi.fn<typeof fetch>().mockImplementation(async () =>
      jsonResponse([{ display_name: 'Lyon, France', lat: '45.7578', lon: '4.8320' }]),
    )
    const service = createGeocodingService({
      fetchImpl,
      now: clock.now,
      sleep: clock.sleep,
      storage: null,
    })

    const [first, second] = await Promise.all([service.search('Lyon'), service.search('lyon')])

    expect(fetchImpl).toHaveBeenCalledTimes(1)
    expect(first).toEqual(second)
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

  it('produit la même erreur pour une réponse JSON invalide ou non tableau', async () => {
    const malformedFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response('{invalide', {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    )
    const malformedService = createGeocodingService({
      fetchImpl: malformedFetch,
      storage: null,
      minIntervalMs: 0,
    })
    const nonArrayFetch = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({}))
    const nonArrayService = createGeocodingService({
      fetchImpl: nonArrayFetch,
      storage: null,
      minIntervalMs: 0,
    })

    const malformed = await malformedService.search('Lyon')
    const nonArray = await nonArrayService.search('Lyon')

    expect(malformed).toEqual(nonArray)
    expect(malformed).toEqual({
      ok: false,
      kind: 'invalid-response',
      message:
        'La réponse du service de recherche est invalide. Vous pouvez saisir les coordonnées manuellement.',
    })
  })

  it('persiste et réutilise les résultats après recréation du service sans requête réseau ni attente de throttle', async () => {
    const storage = createMemoryStorage()
    const clock1 = createFakeClock(1000)
    const fetch1 = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse([{ display_name: 'Lyon, France', lat: '45.7578', lon: '4.8320' }]),
      )

    const service1 = createGeocodingService({
      fetchImpl: fetch1,
      now: clock1.now,
      sleep: clock1.sleep,
      storage,
    })

    const first = await service1.search('  Lyon  ')
    expect(fetch1).toHaveBeenCalledTimes(1)
    expect(first).toEqual({
      ok: true,
      fromCache: false,
      results: [{ displayName: 'Lyon, France', lat: '45.7578', lng: '4.8320' }],
    })

    expect(GEOCODING_CACHE_STORAGE_KEY).toBe('trip-planner:geocoding-cache:v1')
    expect(DEFAULT_CACHE_TTL_MS).toBe(24 * 60 * 60 * 1000)
    const raw = storage.getItem(GEOCODING_CACHE_STORAGE_KEY)
    expect(raw).not.toBeNull()
    const parsed = JSON.parse(raw!) as Record<string, { results: GeocodingResult[]; cachedAt: number }>
    expect(parsed[`${DEFAULT_NOMINATIM_URL}::lyon`]).toEqual({
      results: [{ displayName: 'Lyon, France', lat: '45.7578', lng: '4.8320' }],
      cachedAt: 1000,
    })

    // Simulation d'une fermeture/réouverture : nouvelle instance partageant le même storage
    const clock2 = createFakeClock(1500)
    const fetch2 = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse([{ display_name: 'Paris, France', lat: '48.8566', lon: '2.3522' }]),
      )

    const service2 = createGeocodingService({
      fetchImpl: fetch2,
      now: clock2.now,
      sleep: clock2.sleep,
      storage,
    })

    const reused = await service2.search('lyon')
    expect(fetch2).not.toHaveBeenCalled()
    expect(clock2.sleeps).toEqual([])
    expect(reused).toEqual({
      ok: true,
      fromCache: true,
      results: [{ displayName: 'Lyon, France', lat: '45.7578', lng: '4.8320' }],
    })

    // La lecture en cache ne consomme pas le throttle pour la requête suivante
    const miss = await service2.search('Paris')
    expect(fetch2).toHaveBeenCalledTimes(1)
    expect(clock2.sleeps).toEqual([])
    expect(miss).toEqual({
      ok: true,
      fromCache: false,
      results: [{ displayName: 'Paris, France', lat: '48.8566', lng: '2.3522' }],
    })
  })

  it('utilise window.localStorage par défaut pour réutiliser les résultats entre instances', async () => {
    const clock1 = createFakeClock(100)
    const fetch1 = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse([{ display_name: 'Bordeaux, France', lat: '44.8378', lon: '-0.5792' }]),
      )
    const service1 = createGeocodingService({
      fetchImpl: fetch1,
      now: clock1.now,
      sleep: clock1.sleep,
    })
    await service1.search('Bordeaux')
    expect(fetch1).toHaveBeenCalledTimes(1)

    const clock2 = createFakeClock(200)
    const fetch2 = vi.fn<typeof fetch>()
    const service2 = createGeocodingService({
      fetchImpl: fetch2,
      now: clock2.now,
      sleep: clock2.sleep,
    })
    const outcome = await service2.search('bordeaux')
    expect(fetch2).not.toHaveBeenCalled()
    expect(clock2.sleeps).toEqual([])
    expect(outcome).toEqual({
      ok: true,
      fromCache: true,
      results: [{ displayName: 'Bordeaux, France', lat: '44.8378', lng: '-0.5792' }],
    })
  })

  it('isole strictement le cache persistant entre deux URLs de service après réouverture', async () => {
    const storage = createMemoryStorage()
    const urlA = 'https://service-a.example/search'
    const urlB = 'https://service-b.example/search'
    const clock = createFakeClock(0)

    const fetchA = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse([{ display_name: 'Lyon (service A)', lat: '45.7500', lon: '4.8300' }]),
      )
    const serviceA = createGeocodingService({
      baseUrl: urlA,
      fetchImpl: fetchA,
      now: clock.now,
      sleep: clock.sleep,
      storage,
    })
    expect(await serviceA.search('Lyon')).toEqual({
      ok: true,
      fromCache: false,
      results: [{ displayName: 'Lyon (service A)', lat: '45.7500', lng: '4.8300' }],
    })

    // Réouverture sur service B : ne doit pas réutiliser le résultat de service A
    const fetchB = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse([{ display_name: 'Lyon (service B)', lat: '45.7600', lon: '4.8400' }]),
      )
    const serviceB = createGeocodingService({
      baseUrl: urlB,
      fetchImpl: fetchB,
      now: clock.now,
      sleep: clock.sleep,
      storage,
    })
    expect(await serviceB.search('Lyon')).toEqual({
      ok: true,
      fromCache: false,
      results: [{ displayName: 'Lyon (service B)', lat: '45.7600', lng: '4.8400' }],
    })
    expect(fetchB).toHaveBeenCalledTimes(1)
    expect(String(fetchB.mock.calls[0]?.[0])).toContain(urlB)

    // Réouverture sur service A puis service B : chacun retrouve ses propres résultats sans réseau
    const noopFetch = vi.fn<typeof fetch>()
    const reopenedA = createGeocodingService({
      baseUrl: urlA,
      fetchImpl: noopFetch,
      now: clock.now,
      sleep: clock.sleep,
      storage,
    })
    expect(await reopenedA.search('lyon')).toEqual({
      ok: true,
      fromCache: true,
      results: [{ displayName: 'Lyon (service A)', lat: '45.7500', lng: '4.8300' }],
    })

    const reopenedB = createGeocodingService({
      baseUrl: urlB,
      fetchImpl: noopFetch,
      now: clock.now,
      sleep: clock.sleep,
      storage,
    })
    expect(await reopenedB.search('lyon')).toEqual({
      ok: true,
      fromCache: true,
      results: [{ displayName: 'Lyon (service B)', lat: '45.7600', lng: '4.8400' }],
    })
    expect(noopFetch).not.toHaveBeenCalled()
  })

  it('ignore une entrée expirée après dépassement de cacheTtlMs et rafraîchit le cache', async () => {
    const storage = createMemoryStorage()
    const clock = createFakeClock(1000)
    const ttl = 5000

    const fetch1 = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse([{ display_name: 'Lyon (v1)', lat: '45.7578', lon: '4.8320' }]),
      )
    const service1 = createGeocodingService({
      fetchImpl: fetch1,
      now: clock.now,
      sleep: clock.sleep,
      storage,
      cacheTtlMs: ttl,
    })
    await service1.search('Lyon')
    expect(fetch1).toHaveBeenCalledTimes(1)

    // Avant expiration : toujours servi depuis le cache
    clock.advance(ttl - 1)
    const fetch2 = vi.fn<typeof fetch>()
    const service2 = createGeocodingService({
      fetchImpl: fetch2,
      now: clock.now,
      sleep: clock.sleep,
      storage,
      cacheTtlMs: ttl,
    })
    expect(await service2.search('Lyon')).toEqual({
      ok: true,
      fromCache: true,
      results: [{ displayName: 'Lyon (v1)', lat: '45.7578', lng: '4.8320' }],
    })
    expect(fetch2).not.toHaveBeenCalled()

    // À expiration : nouvelle requête réseau et rafraîchissement de cachedAt
    clock.advance(1)
    const fetch3 = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse([{ display_name: 'Lyon (v2)', lat: '45.7590', lon: '4.8350' }]),
      )
    const service3 = createGeocodingService({
      fetchImpl: fetch3,
      now: clock.now,
      sleep: clock.sleep,
      storage,
      cacheTtlMs: ttl,
    })
    expect(await service3.search('Lyon')).toEqual({
      ok: true,
      fromCache: false,
      results: [{ displayName: 'Lyon (v2)', lat: '45.7590', lng: '4.8350' }],
    })
    expect(fetch3).toHaveBeenCalledTimes(1)

    const updated = JSON.parse(storage.getItem(GEOCODING_CACHE_STORAGE_KEY)!) as Record<
      string,
      { results: GeocodingResult[]; cachedAt: number }
    >
    expect(updated[`${DEFAULT_NOMINATIM_URL}::lyon`]).toEqual({
      results: [{ displayName: 'Lyon (v2)', lat: '45.7590', lng: '4.8350' }],
      cachedAt: 6000,
    })

    // Après rafraîchissement : la nouvelle entrée est réutilisée sans requête réseau
    clock.advance(500)
    const fetch4 = vi.fn<typeof fetch>()
    const service4 = createGeocodingService({
      fetchImpl: fetch4,
      now: clock.now,
      sleep: clock.sleep,
      storage,
      cacheTtlMs: ttl,
    })
    expect(await service4.search('Lyon')).toEqual({
      ok: true,
      fromCache: true,
      results: [{ displayName: 'Lyon (v2)', lat: '45.7590', lng: '4.8350' }],
    })
    expect(fetch4).not.toHaveBeenCalled()
  })

  it('conserve le changement d’URL en mémoire quand le stockage est indisponible', () => {
    const unavailableStorage: GeocodingCacheStorage = {
      getItem: () => {
        throw new DOMException('Blocked', 'SecurityError')
      },
      setItem: () => {
        throw new DOMException('Blocked', 'SecurityError')
      },
      removeItem: () => {
        throw new DOMException('Blocked', 'SecurityError')
      },
    }
    const service = createGeocodingService({
      fetchImpl: vi.fn<typeof fetch>(),
      storage: unavailableStorage,
    })
    const customUrl = 'https://custom-nominatim.example/search'

    expect(() => service.setBaseUrl(customUrl)).not.toThrow()
    expect(service.getBaseUrl()).toBe(customUrl)
  })

  it('tolère un storage corrompu, invalide, plein ou indisponible sans bloquer la recherche', async () => {
    const clock = createFakeClock(0)

    // JSON corrompu
    const corruptedStorage = createMemoryStorage()
    corruptedStorage.setItem(GEOCODING_CACHE_STORAGE_KEY, '{invalid-json')
    const corruptedFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse([{ display_name: 'Nantes, France', lat: '47.2184', lon: '-1.5536' }]),
      )
    const corruptedService = createGeocodingService({
      fetchImpl: corruptedFetch,
      now: clock.now,
      sleep: clock.sleep,
      storage: corruptedStorage,
    })
    expect(await corruptedService.search('Nantes')).toEqual({
      ok: true,
      fromCache: false,
      results: [{ displayName: 'Nantes, France', lat: '47.2184', lng: '-1.5536' }],
    })
    expect(corruptedFetch).toHaveBeenCalledTimes(1)

    // Structure invalide ou entrée malformée
    const malformedStorage = createMemoryStorage()
    malformedStorage.setItem(
      GEOCODING_CACHE_STORAGE_KEY,
      JSON.stringify({
        [`${DEFAULT_NOMINATIM_URL}::nantes`]: { cachedAt: 'nope', results: [] },
        [`${DEFAULT_NOMINATIM_URL}::lille`]: { cachedAt: 0, results: [{ displayName: 123 }] },
      }),
    )
    const malformedFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse([{ display_name: 'Nantes, France', lat: '47.2184', lon: '-1.5536' }]),
      )
    const malformedService = createGeocodingService({
      fetchImpl: malformedFetch,
      now: clock.now,
      sleep: clock.sleep,
      storage: malformedStorage,
    })
    expect(await malformedService.search('Nantes')).toEqual({
      ok: true,
      fromCache: false,
      results: [{ displayName: 'Nantes, France', lat: '47.2184', lng: '-1.5536' }],
    })

    // QuotaExceededError lors de setItem
    const quotaStorage: GeocodingCacheStorage = {
      getItem: () => null,
      setItem: () => {
        throw new DOMException('Quota exceeded', 'QuotaExceededError')
      },
      removeItem: () => {},
    }
    const quotaFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse([{ display_name: 'Lille, France', lat: '50.6292', lon: '3.0573' }]),
      )
    const quotaService = createGeocodingService({
      fetchImpl: quotaFetch,
      now: clock.now,
      sleep: clock.sleep,
      storage: quotaStorage,
    })
    expect(await quotaService.search('Lille')).toEqual({
      ok: true,
      fromCache: false,
      results: [{ displayName: 'Lille, France', lat: '50.6292', lng: '3.0573' }],
    })
    // Le cache mémoire reste opérationnel pour la session
    expect(await quotaService.search('Lille')).toEqual({
      ok: true,
      fromCache: true,
      results: [{ displayName: 'Lille, France', lat: '50.6292', lng: '3.0573' }],
    })
    expect(quotaFetch).toHaveBeenCalledTimes(1)

    // Storage qui lève sur getItem / setItem / removeItem
    const unavailableStorage: GeocodingCacheStorage = {
      getItem: () => {
        throw new Error('SecurityError')
      },
      setItem: () => {
        throw new Error('SecurityError')
      },
      removeItem: () => {
        throw new Error('SecurityError')
      },
    }
    const unavailableFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse([{ display_name: 'Nice, France', lat: '43.7102', lon: '7.2620' }]),
      )
    const unavailableService = createGeocodingService({
      fetchImpl: unavailableFetch,
      now: clock.now,
      sleep: clock.sleep,
      storage: unavailableStorage,
    })
    expect(await unavailableService.search('Nice')).toEqual({
      ok: true,
      fromCache: false,
      results: [{ displayName: 'Nice, France', lat: '43.7102', lng: '7.2620' }],
    })

    // storage: null désactive la persistance
    const nullFetch1 = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse([{ display_name: 'Marseille, France', lat: '43.2965', lon: '5.3698' }]),
      )
    const nullService1 = createGeocodingService({
      fetchImpl: nullFetch1,
      now: clock.now,
      sleep: clock.sleep,
      storage: null,
    })
    await nullService1.search('Marseille')
    expect(window.localStorage.getItem(GEOCODING_CACHE_STORAGE_KEY)).toBeNull()

    const nullFetch2 = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse([{ display_name: 'Marseille, France', lat: '43.2965', lon: '5.3698' }]),
      )
    const nullService2 = createGeocodingService({
      fetchImpl: nullFetch2,
      now: clock.now,
      sleep: clock.sleep,
      storage: null,
    })
    expect((await nullService2.search('Marseille')).ok).toBe(true)
    expect(nullFetch2).toHaveBeenCalledTimes(1)
  })
})

describe('Recherche de lieu dans le formulaire POI', () => {
  let root: HTMLDivElement | undefined
  let destroy: (() => void) | undefined

  beforeEach(() => {
    window.localStorage.clear()
  })

  afterEach(() => {
    destroy?.()
    destroy = undefined
    root?.remove()
    root = undefined
    window.localStorage.clear()
  })

  function setup(fetchImpl: typeof fetch, storage?: GeocodingCacheStorage | null) {
    destroy?.()
    destroy = undefined
    root?.remove()
    root = undefined
    const clock = createFakeClock(0)
    root = document.createElement('div')
    document.body.appendChild(root)
    const app = mountApp(root, {
      geocoding: {
        fetchImpl,
        now: clock.now,
        sleep: clock.sleep,
        storage,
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
    expect(form.textContent).toContain('licence ODbL')
  })

  it('restaure l’URL personnalisée après un nouveau montage avec le stockage injecté', () => {
    const storage = createMemoryStorage()
    const customUrl = 'https://custom-nominatim.example/search'
    const first = setup(vi.fn<typeof fetch>(), storage)
    const firstUrlInput = first.form.querySelector<HTMLInputElement>('input[name="geocodingUrl"]')!

    firstUrlInput.value = customUrl
    firstUrlInput.dispatchEvent(new Event('change', { bubbles: true }))

    const second = setup(vi.fn<typeof fetch>(), storage)
    expect(second.form.querySelector<HTMLInputElement>('input[name="geocodingUrl"]')!.value).toBe(
      customUrl,
    )
  })

  it.each([
    {
      state: 'résultats',
      body: [{ display_name: 'Lyon (public)', lat: '45.7578', lon: '4.8320' }],
    },
    { state: 'message', body: [] },
  ])('efface les $state de recherche quand l’URL du service change', async ({ body }) => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse(body))
    const { form } = setup(fetchImpl)
    const searchInput = form.querySelector<HTMLInputElement>('input[name="search"]')!
    const urlInput = form.querySelector<HTMLInputElement>('input[name="geocodingUrl"]')!
    const results = form.querySelector<HTMLElement>('.poi-search-results')!
    const status = form.querySelector<HTMLElement>('.poi-search-status')!

    searchInput.value = 'Lyon'
    clickSearch(form)
    await flushAsync()
    if (body.length > 0) {
      expect(results.hidden).toBe(false)
      expect(results.children).toHaveLength(1)
    } else {
      expect(status.hidden).toBe(false)
      expect(status.textContent).toMatch(/aucun résultat/i)
    }

    urlInput.value = 'https://custom-nominatim.example/search'
    urlInput.dispatchEvent(new Event('change', { bubbles: true }))

    expect(results.hidden).toBe(true)
    expect(results.children).toHaveLength(0)
    expect(status.hidden).toBe(true)
    expect(status.textContent).toBe('')
  })

  it('ignore les résultats d’une recherche précédente après un changement d’URL', async () => {
    let resolveFetch: ((response: Response) => void) | undefined
    const fetchImpl = vi.fn<typeof fetch>().mockImplementation(
      () =>
        new Promise<Response>((resolve) => {
          resolveFetch = resolve
        }),
    )
    const { form } = setup(fetchImpl)
    const searchInput = form.querySelector<HTMLInputElement>('input[name="search"]')!
    const urlInput = form.querySelector<HTMLInputElement>('input[name="geocodingUrl"]')!
    const results = form.querySelector<HTMLElement>('.poi-search-results')!
    const status = form.querySelector<HTMLElement>('.poi-search-status')!

    searchInput.value = 'Lyon'
    clickSearch(form)
    await flushAsync()
    expect(fetchImpl).toHaveBeenCalledTimes(1)

    urlInput.value = 'https://custom-nominatim.example/search'
    urlInput.dispatchEvent(new Event('input', { bubbles: true }))

    expect(results.hidden).toBe(true)
    expect(results.children).toHaveLength(0)
    expect(status.hidden).toBe(true)
    expect(status.textContent).toBe('')

    resolveFetch?.(
      jsonResponse([{ display_name: 'Ancien service', lat: '45.7578', lon: '4.8320' }]),
    )
    await flushAsync()

    expect(results.hidden).toBe(true)
    expect(results.children).toHaveLength(0)
    expect(status.hidden).toBe(true)
    expect(status.textContent).toBe('')
  })

  it('ignore une réponse tardive après une nouvelle recherche', async () => {
    const resolvers: Array<(response: Response) => void> = []
    const fetchImpl = vi.fn<typeof fetch>().mockImplementation(
      () =>
        new Promise<Response>((resolve) => {
          resolvers.push(resolve)
        }),
    )
    const { form } = setup(fetchImpl)
    const searchInput = form.querySelector<HTMLInputElement>('input[name="search"]')!
    const results = form.querySelector<HTMLElement>('.poi-search-results')!
    const status = form.querySelector<HTMLElement>('.poi-search-status')!

    searchInput.value = 'Lyon'
    clickSearch(form)
    await flushAsync()
    expect(fetchImpl).toHaveBeenCalledTimes(1)

    searchInput.value = 'Paris'
    clickSearch(form)
    await flushAsync()
    expect(fetchImpl).toHaveBeenCalledTimes(2)
    expect(status.textContent).toBe('Recherche en cours…')

    resolvers[0]?.(
      jsonResponse([{ display_name: 'Ancien résultat', lat: '45.7578', lon: '4.8320' }]),
    )
    await flushAsync()

    expect(status.textContent).toBe('Recherche en cours…')
    expect(results.hidden).toBe(true)
    expect(results.children).toHaveLength(0)

    resolvers[1]?.(
      jsonResponse([{ display_name: 'Paris actuel', lat: '48.8566', lon: '2.3522' }]),
    )
    await flushAsync()

    expect(status.hidden).toBe(true)
    expect(results.hidden).toBe(false)
    expect(results.textContent).toContain('Paris actuel')
    expect(results.textContent).not.toContain('Ancien résultat')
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

  it('garde le cache distinct du document et ne supprime aucun POI lors de la perte ou de l’expiration du cache', async () => {
    const storage = createMemoryStorage()
    const clock = createFakeClock(1000)
    const fetch1 = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse([{ display_name: 'Gare de Lyon, Paris', lat: '48.8443', lon: '2.3744' }]),
      )

    const root1 = document.createElement('div')
    document.body.appendChild(root1)
    const app1 = mountApp(root1, {
      geocoding: {
        fetchImpl: fetch1,
        now: clock.now,
        sleep: clock.sleep,
        storage,
        cacheTtlMs: 2000,
      },
    })

    root1.querySelector<HTMLButtonElement>('button[type="button"]')!.click()
    const form1 = root1.querySelector<HTMLFormElement>('form.poi-form')!
    form1.querySelector<HTMLInputElement>('input[name="search"]')!.value = 'Gare de Lyon'
    clickSearch(form1)
    await flushAsync()
    form1.querySelector<HTMLButtonElement>('.poi-search-result')!.click()
    form1.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))

    const docWithPoi = app1.editor.getJSON()
    expect(docWithPoi.content?.[0]?.content?.find((node) => node.type === 'poi')).toEqual({
      type: 'poi',
      attrs: { label: 'Gare de Lyon, Paris', lat: '48.8443', lng: '2.3744' },
    })
    // Seule la clé dédiée au cache de recherche est écrite dans storage
    expect(Array.from(storage.data.keys())).toEqual([GEOCODING_CACHE_STORAGE_KEY])

    // Expiration et perte du cache : le POI déjà inséré reste intact
    clock.advance(3000)
    storage.removeItem(GEOCODING_CACHE_STORAGE_KEY)
    expect(app1.editor.getJSON()).toEqual(docWithPoi)

    app1.destroy()
    root1.remove()

    // Réouverture avec un cache corrompu : le document contenant le POI n'est pas affecté
    storage.setItem(GEOCODING_CACHE_STORAGE_KEY, '{corrupted')
    const fetch2 = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse([{ display_name: 'Gare de Lyon, Paris (MAJ)', lat: '48.8443', lon: '2.3744' }]),
      )
    root = document.createElement('div')
    document.body.appendChild(root)
    const app2 = mountApp(root, {
      geocoding: {
        fetchImpl: fetch2,
        now: clock.now,
        sleep: clock.sleep,
        storage,
        cacheTtlMs: 2000,
      },
    })
    destroy = app2.destroy
    app2.editor.commands.setContent(docWithPoi)

    root.querySelector<HTMLButtonElement>('button[type="button"]')!.click()
    const form2 = root.querySelector<HTMLFormElement>('form.poi-form')!
    form2.querySelector<HTMLInputElement>('input[name="search"]')!.value = 'Gare de Lyon'
    clickSearch(form2)
    await flushAsync()

    expect(fetch2).toHaveBeenCalledTimes(1)
    expect(app2.editor.getJSON()).toEqual(docWithPoi)
  })
})
