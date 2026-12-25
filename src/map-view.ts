import type { JSONContent } from '@tiptap/core'
import { AttributionControl, Map as MapLibreMap, NavigationControl } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import {
  derivePoiFeatureCollection,
  deriveRouteFeatureCollection,
  type PoiFeatureCollection,
  type RouteFeatureCollection,
} from './map-data'

export const DEFAULT_MAP_STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty'
export const ROUTE_SOURCE_ID = 'routes'
export const ROUTE_LAYER_ID = 'routes-line'
export const POI_SOURCE_ID = 'pois'
export const POI_LAYER_ID = 'pois-circle'

export type MapGeoJSONData = PoiFeatureCollection | RouteFeatureCollection

export interface GeoJSONSourceLike {
  setData(data: MapGeoJSONData): void
}

export interface MapInstanceLike {
  on(event: string, handler: (event?: unknown) => void): void
  addSource(id: string, source: { type: 'geojson'; data: MapGeoJSONData }): void
  getSource(id: string): GeoJSONSourceLike | undefined
  addLayer(layer: {
    id: string
    type: 'circle' | 'line'
    source: string
    paint?: Record<string, unknown>
  }): void
  addControl(control: unknown, position?: string): void
  remove(): void
}

export type MapViewFactory = (container: HTMLElement, styleUrl: string) => MapInstanceLike

export interface MapViewOptions {
  styleUrl?: string
  mapFactory?: MapViewFactory
}

export interface MapView {
  update(doc: JSONContent): void
  destroy(): void
}

const defaultMapFactory: MapViewFactory = (container, styleUrl) => {
  const map = new MapLibreMap({
    container,
    style: styleUrl,
    center: [2.3522, 48.8566],
    zoom: 5,
    attributionControl: false,
  })
  map.addControl(new NavigationControl(), 'top-right')
  map.addControl(new AttributionControl({ compact: false }), 'bottom-right')
  return map as unknown as MapInstanceLike
}

export function createMapView(container: HTMLElement, options: MapViewOptions = {}): MapView {
  const styleUrl = options.styleUrl ?? DEFAULT_MAP_STYLE_URL
  const factory = options.mapFactory ?? defaultMapFactory

  let map: MapInstanceLike | null = null
  try {
    map = factory(container, styleUrl)
  } catch {
    return {
      update() {},
      destroy() {},
    }
  }

  let loaded = false
  let pendingPoiData: PoiFeatureCollection = {
    type: 'FeatureCollection',
    features: [],
  }
  let pendingRouteData: RouteFeatureCollection = {
    type: 'FeatureCollection',
    features: [],
  }

  const syncSources = () => {
    const routeSource = map?.getSource(ROUTE_SOURCE_ID)
    if (routeSource) {
      routeSource.setData(pendingRouteData)
    }
    const poiSource = map?.getSource(POI_SOURCE_ID)
    if (poiSource) {
      poiSource.setData(pendingPoiData)
    }
  }

  map.on('error', () => {
    // Une panne du fond de carte ne doit ni lever d'exception ni altérer le document.
  })

  map.on('load', () => {
    loaded = true
    if (!map) return
    if (!map.getSource(ROUTE_SOURCE_ID)) {
      map.addSource(ROUTE_SOURCE_ID, {
        type: 'geojson',
        data: pendingRouteData,
      })
      map.addLayer({
        id: ROUTE_LAYER_ID,
        type: 'line',
        source: ROUTE_SOURCE_ID,
        paint: {
          'line-color': '#2563eb',
          'line-width': 3,
        },
      })
    } else {
      map.getSource(ROUTE_SOURCE_ID)?.setData(pendingRouteData)
    }

    if (!map.getSource(POI_SOURCE_ID)) {
      map.addSource(POI_SOURCE_ID, {
        type: 'geojson',
        data: pendingPoiData,
      })
      map.addLayer({
        id: POI_LAYER_ID,
        type: 'circle',
        source: POI_SOURCE_ID,
        paint: {
          'circle-radius': 6,
          'circle-color': '#2563eb',
          'circle-stroke-width': 2,
          'circle-stroke-color': '#ffffff',
        },
      })
    } else {
      map.getSource(POI_SOURCE_ID)?.setData(pendingPoiData)
    }
  })

  return {
    update(doc: JSONContent) {
      pendingPoiData = derivePoiFeatureCollection(doc)
      pendingRouteData = deriveRouteFeatureCollection(doc)
      if (loaded) {
        syncSources()
      }
    },
    destroy() {
      map?.remove()
    },
  }
}
