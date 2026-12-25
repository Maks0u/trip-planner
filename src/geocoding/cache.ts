import { isJsonObject } from '../json'
import { GEOCODING_CACHE_STORAGE_KEY } from './constants'
import type {
  GeocodingCacheEntry,
  GeocodingCacheStorage,
  GeocodingResult,
} from './types'

export interface GeocodingCacheOptions {
  storage: GeocodingCacheStorage | null
  now: () => number
  ttlMs: number
}

export interface GeocodingCache {
  get: (key: string) => GeocodingResult[] | undefined
  set: (key: string, results: GeocodingResult[]) => void
}

function parseCacheEntry(value: unknown): GeocodingCacheEntry | null {
  if (!isJsonObject(value)) {
    return null
  }
  const record = value as { results?: unknown; cachedAt?: unknown }
  if (typeof record.cachedAt !== 'number' || !Number.isFinite(record.cachedAt)) {
    return null
  }
  if (!Array.isArray(record.results)) {
    return null
  }
  const results: GeocodingResult[] = []
  for (const item of record.results) {
    if (!isJsonObject(item)) {
      return null
    }
    const candidate = item as { displayName?: unknown; lat?: unknown; lng?: unknown }
    if (
      typeof candidate.displayName !== 'string' ||
      typeof candidate.lat !== 'string' ||
      typeof candidate.lng !== 'string'
    ) {
      return null
    }
    results.push({
      displayName: candidate.displayName,
      lat: candidate.lat,
      lng: candidate.lng,
    })
  }
  return {
    results,
    cachedAt: record.cachedAt,
  }
}

function safeRemoveCacheKey(storage: GeocodingCacheStorage): void {
  try {
    storage.removeItem(GEOCODING_CACHE_STORAGE_KEY)
  } catch {
    // Ignorer les erreurs de stockage (indisponible, sécurité, etc.)
  }
}

function loadCache(storage: GeocodingCacheStorage | null): Map<string, GeocodingCacheEntry> {
  const cache = new Map<string, GeocodingCacheEntry>()
  if (storage === null) {
    return cache
  }
  let raw: string | null
  try {
    raw = storage.getItem(GEOCODING_CACHE_STORAGE_KEY)
  } catch {
    return cache
  }
  if (!raw) {
    return cache
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    safeRemoveCacheKey(storage)
    return cache
  }
  if (!isJsonObject(parsed)) {
    safeRemoveCacheKey(storage)
    return cache
  }
  for (const [key, value] of Object.entries(parsed)) {
    const entry = parseCacheEntry(value)
    if (entry !== null) {
      cache.set(key, entry)
    }
  }
  return cache
}

export function createGeocodingCache(options: GeocodingCacheOptions): GeocodingCache {
  const entries = loadCache(options.storage)

  function isExpired(entry: GeocodingCacheEntry, currentTime: number): boolean {
    return currentTime - entry.cachedAt >= options.ttlMs
  }

  function persist(): void {
    if (options.storage === null) {
      return
    }
    const currentTime = options.now()
    const payload: Record<string, GeocodingCacheEntry> = {}
    for (const [key, entry] of entries.entries()) {
      if (isExpired(entry, currentTime)) {
        entries.delete(key)
      } else {
        payload[key] = entry
      }
    }
    try {
      options.storage.setItem(GEOCODING_CACHE_STORAGE_KEY, JSON.stringify(payload))
    } catch {
      // Ignorer les erreurs de stockage (ex. QuotaExceededError)
    }
  }

  return {
    get(key) {
      const entry = entries.get(key)
      if (entry === undefined) {
        return undefined
      }
      if (!isExpired(entry, options.now())) {
        return entry.results
      }
      entries.delete(key)
      return undefined
    },

    set(key, results) {
      entries.set(key, {
        results,
        cachedAt: options.now(),
      })
      persist()
    },
  }
}
