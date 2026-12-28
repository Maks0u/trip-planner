import { isJsonObject } from '../json'
import { DEFAULT_MAX_CACHE_ENTRIES, GEOCODING_CACHE_STORAGE_KEY } from './constants'
import type {
  GeocodingCacheEntry,
  GeocodingCacheStorage,
  GeocodingResult,
} from './types'

export interface GeocodingCacheOptions {
  storage: GeocodingCacheStorage | null
  now: () => number
  ttlMs: number
  maxEntries?: number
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

function loadCache(
  storage: GeocodingCacheStorage | null,
  currentTime: number,
  ttlMs: number,
): { entries: Map<string, GeocodingCacheEntry>; dirty: boolean } {
  const entries = new Map<string, GeocodingCacheEntry>()
  if (storage === null) {
    return { entries, dirty: false }
  }
  let raw: string | null
  try {
    raw = storage.getItem(GEOCODING_CACHE_STORAGE_KEY)
  } catch {
    return { entries, dirty: false }
  }
  if (!raw) {
    return { entries, dirty: false }
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    safeRemoveCacheKey(storage)
    return { entries, dirty: false }
  }
  if (!isJsonObject(parsed)) {
    safeRemoveCacheKey(storage)
    return { entries, dirty: false }
  }
  let dirty = false
  for (const [key, value] of Object.entries(parsed)) {
    const entry = parseCacheEntry(value)
    if (entry === null) {
      dirty = true
      continue
    }
    if (currentTime - entry.cachedAt >= ttlMs) {
      dirty = true
      continue
    }
    entries.set(key, entry)
  }
  return { entries, dirty }
}

export function createGeocodingCache(options: GeocodingCacheOptions): GeocodingCache {
  const maxEntries = Math.max(1, options.maxEntries ?? DEFAULT_MAX_CACHE_ENTRIES)
  const loaded = loadCache(options.storage, options.now(), options.ttlMs)
  const entries = loaded.entries

  function isExpired(entry: GeocodingCacheEntry, currentTime: number): boolean {
    return currentTime - entry.cachedAt >= options.ttlMs
  }

  function prune(currentTime: number): boolean {
    let changed = false
    for (const [key, entry] of entries.entries()) {
      if (isExpired(entry, currentTime)) {
        entries.delete(key)
        changed = true
      }
    }
    while (entries.size > maxEntries) {
      const oldestKey = entries.keys().next().value
      if (oldestKey === undefined) {
        break
      }
      entries.delete(oldestKey)
      changed = true
    }
    return changed
  }

  function persist(): void {
    if (options.storage === null) {
      return
    }
    prune(options.now())
    const payload: Record<string, GeocodingCacheEntry> = {}
    for (const [key, entry] of entries.entries()) {
      payload[key] = entry
    }
    try {
      options.storage.setItem(GEOCODING_CACHE_STORAGE_KEY, JSON.stringify(payload))
    } catch {
      // Ignorer les erreurs de stockage (ex. QuotaExceededError)
    }
  }

  if (loaded.dirty) {
    persist()
  }

  return {
    get(key) {
      const entry = entries.get(key)
      if (entry === undefined) {
        return undefined
      }
      if (isExpired(entry, options.now())) {
        entries.delete(key)
        return undefined
      }
      // Lecture = utilisation récente pour la politique LRU.
      entries.delete(key)
      entries.set(key, entry)
      return entry.results
    },

    set(key, results) {
      entries.delete(key)
      entries.set(key, {
        results,
        cachedAt: options.now(),
      })
      persist()
    },
  }
}
