import { GEOCODING_BASE_URL_STORAGE_KEY } from './constants'
import type { GeocodingCacheStorage } from './types'

export interface GeocodingRequestTarget {
  cacheKey: string
  url: URL
}

function normalizeQuery(query: string): string {
  return query.trim().toLowerCase().replace(/\s+/g, ' ')
}

export function normalizeGeocodingBaseUrl(raw: string): string | null {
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

export function createGeocodingRequestTarget(
  baseUrl: string,
  query: string,
): GeocodingRequestTarget | null {
  const normalizedBaseUrl = normalizeGeocodingBaseUrl(baseUrl)
  if (normalizedBaseUrl === null) {
    return null
  }

  const requestUrl = new URL(normalizedBaseUrl)
  requestUrl.searchParams.set('q', query)
  requestUrl.searchParams.set('format', 'json')

  return {
    cacheKey: `${normalizedBaseUrl}::${normalizeQuery(query)}`,
    url: requestUrl,
  }
}

export function loadBaseUrl(storage: GeocodingCacheStorage | null): string | null {
  if (storage === null) {
    return null
  }
  try {
    const savedUrl = storage.getItem(GEOCODING_BASE_URL_STORAGE_KEY)
    return savedUrl?.trim() || null
  } catch {
    return null
  }
}

export function persistBaseUrl(storage: GeocodingCacheStorage | null, url: string): void {
  if (storage === null) {
    return
  }
  try {
    storage.setItem(GEOCODING_BASE_URL_STORAGE_KEY, url)
  } catch {
    // Le choix reste utilisable pour la session si le stockage est indisponible.
  }
}
