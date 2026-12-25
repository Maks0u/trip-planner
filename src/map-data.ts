import type { JSONContent } from '@tiptap/core'
import {
  LATITUDE_MAX,
  LATITUDE_MIN,
  LONGITUDE_MAX,
  LONGITUDE_MIN,
  parseCoordinate,
} from './coordinates'
import { collectDocumentNodes } from './document-traversal'
import type { PoiAttrs } from './poi'

export type PoiFeatureProperties = PoiAttrs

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

function extractPoiCoordinates(node: JSONContent): [number, number] | null {
  const lat = parseCoordinate(node.attrs?.lat, LATITUDE_MIN, LATITUDE_MAX)
  const lng = parseCoordinate(node.attrs?.lng, LONGITUDE_MIN, LONGITUDE_MAX)
  if (lat === null || lng === null) return null
  return [lng, lat]
}

export function derivePoiFeatureCollection(doc: JSONContent): PoiFeatureCollection {
  const features: PoiFeature[] = []
  for (const node of collectDocumentNodes(doc, 'poi')) {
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
  }
  return {
    type: 'FeatureCollection',
    features,
  }
}

export function deriveRouteFeatureCollection(doc: JSONContent): RouteFeatureCollection {
  const lists = collectDocumentNodes(doc, 'bulletList')

  const features: RouteFeature[] = []
  let routeIndex = 0

  for (const list of lists) {
    const pois = collectDocumentNodes(list, 'poi')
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
