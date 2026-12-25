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

export type LngLatBoundsTuple = [[number, number], [number, number]]

export function computePoiBounds(pois: PoiFeatureCollection): LngLatBoundsTuple | null {
  if (pois.features.length === 0) return null

  let minLng = Infinity
  let minLat = Infinity
  let maxLng = -Infinity
  let maxLat = -Infinity

  for (const feature of pois.features) {
    const [lng, lat] = feature.geometry.coordinates
    if (lng < minLng) minLng = lng
    if (lat < minLat) minLat = lat
    if (lng > maxLng) maxLng = lng
    if (lat > maxLat) maxLat = lat
  }

  return [
    [minLng, minLat],
    [maxLng, maxLat],
  ]
}

export interface RouteFeatureProperties {
  routeIndex: number
}

export interface RouteFeature {
  type: 'Feature'
  geometry: {
    type: 'LineString'
    coordinates: Array<[number, number]>
  }
  properties: RouteFeatureProperties
}

export interface RouteFeatureCollection {
  type: 'FeatureCollection'
  features: RouteFeature[]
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

function extractPoiCoordinates(node: JSONContent): [number, number] | null {
  const lat = parseCoordinate(node.attrs?.lat, -90, 90)
  const lng = parseCoordinate(node.attrs?.lng, -180, 180)
  if (lat === null || lng === null) return null
  return [lng, lat]
}

function collectPoiFeatures(node: JSONContent | undefined, features: PoiFeature[]): void {
  if (!node) return

  if (node.type === 'poi') {
    const rawLat = typeof node.attrs?.lat === 'string' ? node.attrs.lat : ''
    const rawLng = typeof node.attrs?.lng === 'string' ? node.attrs.lng : ''
    const coordinates = extractPoiCoordinates(node)
    if (coordinates !== null) {
      features.push({
        type: 'Feature',
        geometry: {
          type: 'Point',
          coordinates,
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

function collectPoiNodes(node: JSONContent | undefined, pois: JSONContent[]): void {
  if (!node) return

  if (node.type === 'poi') {
    pois.push(node)
    return
  }

  if (Array.isArray(node.content)) {
    for (const child of node.content) {
      collectPoiNodes(child, pois)
    }
  }
}

function collectBulletLists(node: JSONContent | undefined, lists: JSONContent[]): void {
  if (!node) return

  if (node.type === 'bulletList') {
    lists.push(node)
    return
  }

  if (Array.isArray(node.content)) {
    for (const child of node.content) {
      collectBulletLists(child, lists)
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

export function deriveRouteFeatureCollection(doc: JSONContent): RouteFeatureCollection {
  const lists: JSONContent[] = []
  collectBulletLists(doc, lists)

  const features: RouteFeature[] = []
  let routeIndex = 0

  for (const list of lists) {
    const pois: JSONContent[] = []
    collectPoiNodes(list, pois)
    if (pois.length === 0) continue

    const currentRouteIndex = routeIndex++
    let segment: Array<[number, number]> = []

    const flushSegment = () => {
      if (segment.length >= 2) {
        features.push({
          type: 'Feature',
          geometry: {
            type: 'LineString',
            coordinates: segment,
          },
          properties: {
            routeIndex: currentRouteIndex,
          },
        })
      }
      segment = []
    }

    for (const poiNode of pois) {
      const coordinates = extractPoiCoordinates(poiNode)
      if (coordinates === null) {
        flushSegment()
      } else {
        segment.push(coordinates)
      }
    }

    flushSegment()
  }

  return {
    type: 'FeatureCollection',
    features,
  }
}
