import type { JSONContent } from '@tiptap/core'
import { AttributionControl, Map as MapLibreMap, NavigationControl } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { derivePoiFeatureCollection, type PoiFeatureCollection } from './map-data'

export const DEFAULT_MAP_STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty'
export const POI_SOURCE_ID = 'pois'
export const POI_LAYER_ID = 'pois-circle'

export interface GeoJSONSourceLike {
  setData(data: PoiFeatureCollection): void
}

export interface MapInstanceLike {
  on(event: string, handler: (event?: unknown) => void): void
  addSource(id: string, source: { type: 'geojson'; data: PoiFeatureCollection }): void
  getSource(id: string): GeoJSONSourceLike | undefined
  addLayer(layer: {
    id: string
    type: 'circle'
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
  let pendingData: PoiFeatureCollection = {
    type: 'FeatureCollection',
    features: [],
  }

  const syncSource = () => {
    const source = map?.getSource(POI_SOURCE_ID)
    if (source) {
      source.setData(pendingData)
    }
  }

  map.on('error', () => {
    // Une panne du fond de carte ne doit ni lever d'exception ni altérer le document.
  })

  map.on('load', () => {
    loaded = true
    if (!map) return
    if (!map.getSource(POI_SOURCE_ID)) {
      map.addSource(POI_SOURCE_ID, {
        type: 'geojson',
        data: pendingData,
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
      syncSource()
    }
  })

  return {
    update(doc: JSONContent) {
      pendingData = derivePoiFeatureCollection(doc)
      if (loaded) {
        syncSource()
      }
    },
    destroy() {
      map?.remove()
    },
  }
}
