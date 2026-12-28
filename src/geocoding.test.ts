import { beforeEach, describe, expect, it, vi } from 'vitest'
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

  it('ne coupe pas la requête partagée lorsqu’un appelant abandonne sa recherche', async () => {
    let resolveFetch: ((response: Response) => void) | undefined
    let capturedSignal: AbortSignal | undefined
    const fetchImpl = vi.fn<typeof fetch>((_input, init) => {
      capturedSignal = init?.signal ?? undefined
      return new Promise<Response>((resolve) => {
        resolveFetch = resolve
      })
    })
    const service = createGeocodingService({
      fetchImpl,
      storage: null,
      now: () => 0,
      sleep: async () => {},
      minIntervalMs: 0,
      requestTimeoutMs: 10_000,
    })

    const abandoned = service.search('Lyon')
    void abandoned
    const active = service.search('lyon')
    await new Promise((resolve) => setTimeout(resolve, 0))

    expect(fetchImpl).toHaveBeenCalledTimes(1)
    expect(capturedSignal).toBeDefined()
    expect(capturedSignal?.aborted).toBe(false)

    resolveFetch?.(
      jsonResponse([{ display_name: 'Lyon, France', lat: '45.7578', lon: '4.8320' }]),
    )
    const outcome = await active

    expect(outcome).toEqual({
      ok: true,
      fromCache: false,
      results: [{ displayName: 'Lyon, France', lat: '45.7578', lng: '4.8320' }],
    })
    expect(capturedSignal?.aborted).toBe(false)
    expect(fetchImpl).toHaveBeenCalledTimes(1)
    expect(await abandoned).toEqual(outcome)
  })

  it('applique un timeout à la requête partagée, renvoie une issue dédiée et nettoie les requêtes en vol pour permettre un nouvel essai', async () => {
    vi.useFakeTimers()
    try {
      let callCount = 0
      const signals: Array<AbortSignal | undefined> = []
      const fetchImpl = vi.fn<typeof fetch>((_input, init) => {
        callCount += 1
        signals.push(init?.signal ?? undefined)
        if (callCount === 1) {
          return new Promise<Response>(() => {})
        }
        return Promise.resolve(
          jsonResponse([{ display_name: 'Lyon, France', lat: '45.7578', lon: '4.8320' }]),
        )
      })
      const service = createGeocodingService({
        fetchImpl,
        storage: null,
        now: () => 0,
        sleep: async () => {},
        minIntervalMs: 0,
        requestTimeoutMs: 250,
      })

      const timedOut = service.search('Lyon')
      await vi.advanceTimersByTimeAsync(250)
      const outcome = await timedOut

      expect(outcome).toEqual({
        ok: false,
        kind: 'timeout',
        message: expect.stringContaining('délai imparti'),
      })
      expect(fetchImpl).toHaveBeenCalledTimes(1)
      expect(signals[0]?.aborted).toBe(true)

      const retry = await service.search('Lyon')
      expect(retry).toEqual({
        ok: true,
        fromCache: false,
        results: [{ displayName: 'Lyon, France', lat: '45.7578', lng: '4.8320' }],
      })
      expect(fetchImpl).toHaveBeenCalledTimes(2)
      expect(signals[1]?.aborted).toBe(false)

      const cached = await service.search('Lyon')
      expect(cached).toEqual({
        ok: true,
        fromCache: true,
        results: [{ displayName: 'Lyon, France', lat: '45.7578', lng: '4.8320' }],
      })
      expect(fetchImpl).toHaveBeenCalledTimes(2)
    } finally {
      vi.useRealTimers()
    }
  })

  it('ignore une réponse tardive après timeout sans empoisonner le cache', async () => {
    vi.useFakeTimers()
    try {
      let callCount = 0
      let resolveFirst: ((response: Response) => void) | undefined
      const fetchImpl = vi.fn<typeof fetch>(() => {
        callCount += 1
        if (callCount === 1) {
          return new Promise<Response>((resolve) => {
            resolveFirst = resolve
          })
        }
        return Promise.resolve(
          jsonResponse([{ display_name: 'Lyon frais', lat: '45.7578', lon: '4.8320' }]),
        )
      })
      const service = createGeocodingService({
        fetchImpl,
        storage: null,
        now: () => 0,
        sleep: async () => {},
        minIntervalMs: 0,
        requestTimeoutMs: 100,
      })

      const timedOut = service.search('Lyon')
      await vi.advanceTimersByTimeAsync(100)
      expect(await timedOut).toMatchObject({ ok: false, kind: 'timeout' })

      resolveFirst?.(
        jsonResponse([{ display_name: 'Lyon périmé', lat: '0', lon: '0' }]),
      )
      await Promise.resolve()
      await Promise.resolve()
      await Promise.resolve()

      const retry = await service.search('Lyon')
      expect(fetchImpl).toHaveBeenCalledTimes(2)
      expect(retry).toEqual({
        ok: true,
        fromCache: false,
        results: [{ displayName: 'Lyon frais', lat: '45.7578', lng: '4.8320' }],
      })

      const cached = await service.search('Lyon')
      expect(cached).toEqual({
        ok: true,
        fromCache: true,
        results: [{ displayName: 'Lyon frais', lat: '45.7578', lng: '4.8320' }],
      })
      expect(fetchImpl).toHaveBeenCalledTimes(2)
    } finally {
      vi.useRealTimers()
    }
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

  it('purge les entrées expirées et invalides au chargement du cache persistant', async () => {
    const storage = createMemoryStorage()
    const expiredKey = `${DEFAULT_NOMINATIM_URL}::ancien`
    const recentKey = `${DEFAULT_NOMINATIM_URL}::recent`
    storage.setItem(
      GEOCODING_CACHE_STORAGE_KEY,
      JSON.stringify({
        [expiredKey]: {
          results: [{ displayName: 'Ancien', lat: '1', lng: '2' }],
          cachedAt: 2000,
        },
        [recentKey]: {
          results: [{ displayName: 'Récent', lat: '3', lng: '4' }],
          cachedAt: 4500,
        },
        [`${DEFAULT_NOMINATIM_URL}::corrompu`]: {
          results: [{ displayName: 123 }],
          cachedAt: 4500,
        },
      }),
    )
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse([{ display_name: 'Ancien rafraîchi', lat: '1', lon: '2' }]),
      )
    const service = createGeocodingService({
      storage,
      fetchImpl,
      now: () => 5000,
      sleep: async () => {},
      minIntervalMs: 0,
      cacheTtlMs: 1000,
    })

    const persisted = JSON.parse(storage.getItem(GEOCODING_CACHE_STORAGE_KEY)!) as Record<
      string,
      unknown
    >
    expect(Object.keys(persisted)).toEqual([recentKey])

    expect(await service.search('recent')).toEqual({
      ok: true,
      fromCache: true,
      results: [{ displayName: 'Récent', lat: '3', lng: '4' }],
    })
    expect(fetchImpl).not.toHaveBeenCalled()

    expect(await service.search('ancien')).toEqual({
      ok: true,
      fromCache: false,
      results: [{ displayName: 'Ancien rafraîchi', lat: '1', lng: '2' }],
    })
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })

  it('borne le nombre d’entrées du cache persistant et évince les entrées les moins récemment utilisées', async () => {
    const storage = createMemoryStorage()
    const fetchImpl = vi.fn<typeof fetch>(async (input) => {
      const url = new URL(String(input))
      const query = url.searchParams.get('q') ?? ''
      return jsonResponse([{ display_name: query, lat: '1', lon: '2' }])
    })
    const service = createGeocodingService({
      storage,
      fetchImpl,
      now: () => 0,
      sleep: async () => {},
      minIntervalMs: 0,
      cacheMaxEntries: 3,
    })

    for (const query of ['a', 'b', 'c']) {
      expect((await service.search(query)).ok).toBe(true)
    }
    // Utilisation récente de « a » : « b » devient la plus ancienne entrée.
    expect(await service.search('a')).toMatchObject({ ok: true, fromCache: true })
    expect(await service.search('d')).toMatchObject({ ok: true, fromCache: false })
    expect(fetchImpl).toHaveBeenCalledTimes(4)

    const persisted = JSON.parse(storage.getItem(GEOCODING_CACHE_STORAGE_KEY)!) as Record<
      string,
      unknown
    >
    expect(Object.keys(persisted)).toHaveLength(3)
    expect(Object.keys(persisted)).toEqual([
      `${DEFAULT_NOMINATIM_URL}::c`,
      `${DEFAULT_NOMINATIM_URL}::a`,
      `${DEFAULT_NOMINATIM_URL}::d`,
    ])

    // « b » a été évincé : une nouvelle recherche repasse par le réseau.
    expect(await service.search('b')).toMatchObject({ ok: true, fromCache: false })
    expect(fetchImpl).toHaveBeenCalledTimes(5)
    const capped = JSON.parse(storage.getItem(GEOCODING_CACHE_STORAGE_KEY)!) as Record<
      string,
      unknown
    >
    expect(Object.keys(capped)).toHaveLength(3)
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

