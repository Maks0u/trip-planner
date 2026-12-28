import { getDefaultBrowserStorage } from './browser-storage'
import { createGeocodingCache } from './geocoding/cache'
import {
  DEFAULT_CACHE_TTL_MS,
  DEFAULT_MAX_CACHE_ENTRIES,
  DEFAULT_MIN_INTERVAL_MS,
  DEFAULT_NOMINATIM_URL,
  DEFAULT_REQUEST_TIMEOUT_MS,
} from './geocoding/constants'
import { parseNominatimResponse } from './geocoding/nominatim'
import { createRequestThrottle } from './geocoding/throttle'
import type {
  GeocodingSearchOutcome,
  GeocodingService,
  GeocodingServiceOptions,
} from './geocoding/types'
import {
  createGeocodingRequestTarget,
  loadBaseUrl,
  persistBaseUrl,
  type GeocodingRequestTarget,
} from './geocoding/url'

export {
  DEFAULT_CACHE_TTL_MS,
  DEFAULT_MAX_CACHE_ENTRIES,
  DEFAULT_MIN_INTERVAL_MS,
  DEFAULT_NOMINATIM_URL,
  DEFAULT_REQUEST_TIMEOUT_MS,
  GEOCODING_CACHE_STORAGE_KEY,
  GEOCODING_BASE_URL_STORAGE_KEY,
} from './geocoding/constants'
export { normalizeGeocodingBaseUrl } from './geocoding/url'
export type {
  GeocodingCacheEntry,
  GeocodingCacheStorage,
  GeocodingErrorKind,
  GeocodingResult,
  GeocodingSearchOutcome,
  GeocodingService,
  GeocodingServiceOptions,
} from './geocoding/types'

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms)
  })
}

export function createGeocodingService(
  options: GeocodingServiceOptions = {},
): GeocodingService {
  const storage = options.storage === undefined ? getDefaultBrowserStorage() : options.storage
  let baseUrl = options.baseUrl?.trim() || loadBaseUrl(storage) || DEFAULT_NOMINATIM_URL
  const fetchImpl = options.fetchImpl ?? fetch
  const now = options.now ?? (() => Date.now())
  const sleep = options.sleep ?? defaultSleep
  const minIntervalMs = options.minIntervalMs ?? DEFAULT_MIN_INTERVAL_MS
  const cacheTtlMs = options.cacheTtlMs ?? DEFAULT_CACHE_TTL_MS
  const cacheMaxEntries = options.cacheMaxEntries ?? DEFAULT_MAX_CACHE_ENTRIES
  const requestTimeoutMs = options.requestTimeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS

  const cache = createGeocodingCache({
    storage,
    now,
    ttlMs: cacheTtlMs,
    maxEntries: cacheMaxEntries,
  })
  const throttle = createRequestThrottle({ now, sleep, minIntervalMs })
  const inFlightRequests = new Map<string, Promise<GeocodingSearchOutcome>>()

  function createTimeoutOutcome(): GeocodingSearchOutcome {
    return {
      ok: false,
      kind: 'timeout',
      message:
        'Le service de recherche ne répond pas dans le délai imparti. Réessayez plus tard ou saisissez les coordonnées manuellement.',
    }
  }

  async function performRequest(target: GeocodingRequestTarget): Promise<GeocodingSearchOutcome> {
    const controller = new AbortController()
    let timedOut = false
    let timeoutId: ReturnType<typeof setTimeout> | undefined

    const operation = (async (): Promise<GeocodingSearchOutcome> => {
      await throttle.wait()
      if (timedOut) return createTimeoutOutcome()

      let response: Response
      try {
        response = await fetchImpl(target.url.toString(), {
          method: 'GET',
          headers: {
            Accept: 'application/json',
          },
          signal: controller.signal,
        })
      } catch {
        if (timedOut) return createTimeoutOutcome()
        return {
          ok: false,
          kind: 'network',
          message:
            'Impossible de joindre le service de recherche. Vérifiez votre connexion ou saisissez les coordonnées manuellement.',
        }
      }

      if (timedOut) return createTimeoutOutcome()

      const parsed = await parseNominatimResponse(response)
      if (timedOut) return createTimeoutOutcome()
      if (!parsed.ok) {
        return parsed
      }

      cache.set(target.cacheKey, parsed.results)

      return {
        ok: true,
        results: parsed.results,
        fromCache: false,
      }
    })()

    const timeout = new Promise<GeocodingSearchOutcome>((resolve) => {
      timeoutId = setTimeout(() => {
        timedOut = true
        controller.abort()
        resolve(createTimeoutOutcome())
      }, requestTimeoutMs)
    })

    try {
      return await Promise.race([operation, timeout])
    } finally {
      if (timeoutId !== undefined) {
        clearTimeout(timeoutId)
      }
    }
  }

  return {
    getBaseUrl() {
      return baseUrl
    },

    setBaseUrl(url: string) {
      const nextBaseUrl = url.trim() || DEFAULT_NOMINATIM_URL
      if (nextBaseUrl === baseUrl) {
        return
      }
      baseUrl = nextBaseUrl
      persistBaseUrl(storage, baseUrl)
    },

    async search(query: string): Promise<GeocodingSearchOutcome> {
      const trimmedQuery = query.trim()
      if (trimmedQuery === '') {
        return {
          ok: false,
          kind: 'empty-query',
          message: 'Saisissez un lieu à rechercher.',
        }
      }

      const target = createGeocodingRequestTarget(baseUrl, trimmedQuery)
      if (target === null) {
        return {
          ok: false,
          kind: 'invalid-url',
          message: 'L’URL du service de recherche est invalide.',
        }
      }

      const cachedResults = cache.get(target.cacheKey)
      if (cachedResults !== undefined) {
        return {
          ok: true,
          results: cachedResults,
          fromCache: true,
        }
      }

      const pendingRequest = inFlightRequests.get(target.cacheKey)
      if (pendingRequest !== undefined) {
        return pendingRequest
      }

      let request: Promise<GeocodingSearchOutcome>
      request = performRequest(target).finally(() => {
        if (inFlightRequests.get(target.cacheKey) === request) {
          inFlightRequests.delete(target.cacheKey)
        }
      })
      inFlightRequests.set(target.cacheKey, request)
      return request
    },
  }
}
