import type { BrowserStorage } from '../browser-storage'

export interface GeocodingResult {
  displayName: string
  lat: string
  lng: string
}

export type GeocodingCacheStorage = BrowserStorage

export interface GeocodingCacheEntry {
  results: GeocodingResult[]
  cachedAt: number
}

export type GeocodingErrorKind =
  | 'empty-query'
  | 'invalid-url'
  | 'network'
  | 'timeout'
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
  storage?: GeocodingCacheStorage | null
  cacheTtlMs?: number
  cacheMaxEntries?: number
  requestTimeoutMs?: number
}

export interface GeocodingService {
  getBaseUrl: () => string
  setBaseUrl: (url: string) => void
  search: (query: string) => Promise<GeocodingSearchOutcome>
}
