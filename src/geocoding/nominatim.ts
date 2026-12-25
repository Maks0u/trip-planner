import type { GeocodingResult } from './types'

interface NominatimItem {
  display_name?: unknown
  lat?: unknown
  lon?: unknown
}

export type NominatimResponseOutcome =
  | { ok: true; results: GeocodingResult[] }
  | {
      ok: false
      kind: 'rate-limit' | 'http' | 'invalid-response'
      message: string
    }

function createInvalidResponseOutcome(): NominatimResponseOutcome {
  return {
    ok: false,
    kind: 'invalid-response',
    message:
      'La réponse du service de recherche est invalide. Vous pouvez saisir les coordonnées manuellement.',
  }
}

export async function parseNominatimResponse(
  response: Response,
): Promise<NominatimResponseOutcome> {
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
    return createInvalidResponseOutcome()
  }

  if (!Array.isArray(data)) {
    return createInvalidResponseOutcome()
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

  return { ok: true, results }
}
