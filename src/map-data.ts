import type { JSONContent } from '@tiptap/core'

export interface PoiFeatureProperties {
  label: string
  lat: string
  lng: string
}

export interface PoiFeature {
  type: 'Feature'
  geometry: {
    type: 'Point'
    coordinates: [number, number]
  }
  properties: PoiFeatureProperties
}

export interface PoiFeatureCollection {
  type: 'FeatureCollection'
  features: PoiFeature[]
}

const NUMERIC_PATTERN = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i

function parseCoordinate(raw: unknown, min: number, max: number): number | null {
  if (typeof raw !== 'string') return null
  const trimmed = raw.trim()
  if (trimmed === '' || !NUMERIC_PATTERN.test(trimmed)) return null
  const value = Number(trimmed)
  if (!Number.isFinite(value) || value < min || value > max) return null
  return value
}

function collectPoiFeatures(node: JSONContent | undefined, features: PoiFeature[]): void {
  if (!node) return

  if (node.type === 'poi') {
    const rawLat = typeof node.attrs?.lat === 'string' ? node.attrs.lat : ''
    const rawLng = typeof node.attrs?.lng === 'string' ? node.attrs.lng : ''
    const lat = parseCoordinate(rawLat, -90, 90)
    const lng = parseCoordinate(rawLng, -180, 180)
    if (lat !== null && lng !== null) {
      features.push({
        type: 'Feature',
        geometry: {
          type: 'Point',
          coordinates: [lng, lat],
        },
        properties: {
          label: typeof node.attrs?.label === 'string' ? node.attrs.label : '',
          lat: rawLat,
          lng: rawLng,
        },
      })
    }
    return
  }

  if (Array.isArray(node.content)) {
    for (const child of node.content) {
      collectPoiFeatures(child, features)
    }
  }
}

export function derivePoiFeatureCollection(doc: JSONContent): PoiFeatureCollection {
  const features: PoiFeature[] = []
  collectPoiFeatures(doc, features)
  return {
    type: 'FeatureCollection',
    features,
  }
}
