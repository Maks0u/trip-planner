import { getDefaultBrowserStorage } from './browser-storage'
import { createGeocodingCache } from './geocoding/cache'
import {
  DEFAULT_CACHE_TTL_MS,
  DEFAULT_MIN_INTERVAL_MS,
  DEFAULT_NOMINATIM_URL,
} from './geocoding/constants'
import { parseNominatimResponse } from './geocoding/nominatim'
import { createRequestThrottle } from './geocoding/throttle'
import type {
  GeocodingSearchOutcome,
  GeocodingService,
  GeocodingServiceOptions,
} from './geocoding/types'
import { createGeocodingRequestTarget, loadBaseUrl, persistBaseUrl } from './geocoding/url'

export {
  DEFAULT_CACHE_TTL_MS,
  DEFAULT_MIN_INTERVAL_MS,
  DEFAULT_NOMINATIM_URL,
  GEOCODING_CACHE_STORAGE_KEY,
  GEOCODING_BASE_URL_STORAGE_KEY,
} from './geocoding/constants'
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

  const cache = createGeocodingCache({ storage, now, ttlMs: cacheTtlMs })
  const throttle = createRequestThrottle({ now, sleep, minIntervalMs })
  const inFlightRequests = new Map<string, Promise<GeocodingSearchOutcome>>()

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

      const request = (async (): Promise<GeocodingSearchOutcome> => {
        await throttle.wait()

        let response: Response
        try {
          response = await fetchImpl(target.url.toString(), {
            method: 'GET',
            headers: {
              Accept: 'application/json',
            },
          })
        } catch {
          return {
            ok: false,
            kind: 'network',
            message:
              'Impossible de joindre le service de recherche. Vérifiez votre connexion ou saisissez les coordonnées manuellement.',
          }
        }

        const parsed = await parseNominatimResponse(response)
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

      inFlightRequests.set(target.cacheKey, request)
      try {
        return await request
      } finally {
        if (inFlightRequests.get(target.cacheKey) === request) {
          inFlightRequests.delete(target.cacheKey)
        }
      }
    },
  }
}
