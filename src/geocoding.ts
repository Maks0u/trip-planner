export const DEFAULT_NOMINATIM_URL = 'https://nominatim.openstreetmap.org/search'
export const DEFAULT_MIN_INTERVAL_MS = 1000

export interface GeocodingResult {
  displayName: string
  lat: string
  lng: string
}

export type GeocodingErrorKind =
  | 'empty-query'
  | 'invalid-url'
  | 'network'
  | 'rate-limit'
  | 'http'
  | 'invalid-response'

export type GeocodingSearchOutcome =
  | {
      ok: true
      results: GeocodingResult[]
      fromCache: boolean
    }
  | {
      ok: false
      kind: GeocodingErrorKind
      message: string
    }

export interface GeocodingServiceOptions {
  baseUrl?: string
  fetchImpl?: typeof fetch
  now?: () => number
  sleep?: (ms: number) => Promise<void>
  minIntervalMs?: number
}

export interface GeocodingService {
  getBaseUrl: () => string
  setBaseUrl: (url: string) => void
  search: (query: string) => Promise<GeocodingSearchOutcome>
}

interface NominatimItem {
  display_name?: unknown
  lat?: unknown
  lon?: unknown
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms)
  })
}

function normalizeQuery(query: string): string {
  return query.trim().toLowerCase().replace(/\s+/g, ' ')
}

function normalizeBaseUrl(raw: string): string | null {
  const trimmed = raw.trim()
  if (trimmed === '') {
    return null
  }
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null
    }
    const normalizedPath =
      parsed.pathname.length > 1 ? parsed.pathname.replace(/\/+$/, '') : parsed.pathname
    return `${parsed.origin}${normalizedPath}${parsed.search}`
  } catch {
    return null
  }
}

export function createGeocodingService(
  options: GeocodingServiceOptions = {},
): GeocodingService {
  let baseUrl = options.baseUrl?.trim() || DEFAULT_NOMINATIM_URL
  const fetchImpl = options.fetchImpl ?? fetch
  const now = options.now ?? (() => Date.now())
  const sleep = options.sleep ?? defaultSleep
  const minIntervalMs = options.minIntervalMs ?? DEFAULT_MIN_INTERVAL_MS

  const cache = new Map<string, GeocodingResult[]>()
  let lastRequestAt: number | null = null
  let throttleQueue: Promise<void> = Promise.resolve()

  function waitForThrottle(): Promise<void> {
    const next = throttleQueue.then(async () => {
      if (lastRequestAt !== null) {
        const elapsed = now() - lastRequestAt
        const waitMs = minIntervalMs - elapsed
        if (waitMs > 0) {
          await sleep(waitMs)
        }
      }
      lastRequestAt = now()
    })
    throttleQueue = next.catch(() => {})
    return next
  }

  return {
    getBaseUrl() {
      return baseUrl
    },

    setBaseUrl(url: string) {
      baseUrl = url.trim() || DEFAULT_NOMINATIM_URL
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

      const normalizedUrl = normalizeBaseUrl(baseUrl)
      if (normalizedUrl === null) {
        return {
          ok: false,
          kind: 'invalid-url',
          message: 'L’URL du service de recherche est invalide.',
        }
      }

      const cacheKey = `${normalizedUrl}::${normalizeQuery(trimmedQuery)}`
      const cached = cache.get(cacheKey)
      if (cached !== undefined) {
        return {
          ok: true,
          results: cached,
          fromCache: true,
        }
      }

      const requestUrl = new URL(normalizedUrl)
      requestUrl.searchParams.set('q', trimmedQuery)
      requestUrl.searchParams.set('format', 'json')

      await waitForThrottle()

      let response: Response
      try {
        response = await fetchImpl(requestUrl.toString(), {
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

      if (response.status === 429) {
        return {
          ok: false,
          kind: 'rate-limit',
          message:
            'Le service de recherche limite temporairement les requêtes (HTTP 429). Réessayez plus tard ou saisissez les coordonnées manuellement.',
        }
      }

      if (!response.ok) {
        return {
          ok: false,
          kind: 'http',
          message: `Le service de recherche a renvoyé une erreur (HTTP ${response.status}). Vous pouvez saisir les coordonnées manuellement.`,
        }
      }

      let data: unknown
      try {
        data = await response.json()
      } catch {
        return {
          ok: false,
          kind: 'invalid-response',
          message:
            'La réponse du service de recherche est invalide. Vous pouvez saisir les coordonnées manuellement.',
        }
      }

      if (!Array.isArray(data)) {
        return {
          ok: false,
          kind: 'invalid-response',
          message:
            'La réponse du service de recherche est invalide. Vous pouvez saisir les coordonnées manuellement.',
        }
      }

      const results: GeocodingResult[] = []
      for (const item of data as NominatimItem[]) {
        if (
          typeof item?.display_name === 'string' &&
          (typeof item.lat === 'string' || typeof item.lat === 'number') &&
          (typeof item.lon === 'string' || typeof item.lon === 'number')
        ) {
          results.push({
            displayName: item.display_name,
            lat: String(item.lat),
            lng: String(item.lon),
          })
        }
      }

      cache.set(cacheKey, results)

      return {
        ok: true,
        results,
        fromCache: false,
      }
    },
  }
}
