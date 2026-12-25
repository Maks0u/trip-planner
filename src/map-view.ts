import type { JSONContent } from '@tiptap/core'
import {
  AttributionControl,
  Map as MapLibreMap,
  NavigationControl,
  Popup,
  setWorkerUrl,
} from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import 'maplibre-gl/dist/maplibre-gl.css'
import {
  computePoiBounds,
  derivePoiFeatureCollection,
  deriveRouteFeatureCollection,
  type LngLatBoundsTuple,
  type PoiFeatureCollection,
  type RouteFeatureCollection,
} from './map-data'

export const DEFAULT_MAP_STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty'
export const DEFAULT_MAP_CENTER: [number, number] = [0, 20]
export const DEFAULT_MAP_ZOOM = 2
export const SINGLE_POI_ZOOM = 12
export const FIT_BOUNDS_PADDING = 48
export const FIT_BOUNDS_MAX_ZOOM = 14
export const FIT_BOUNDS_MAX_DURATION = 3000
export const ROUTE_SOURCE_ID = 'routes'
export const ROUTE_LAYER_ID = 'routes-line'
export const POI_SOURCE_ID = 'pois'
export const POI_CLUSTER_LAYER_ID = 'pois-clusters'
export const POI_CLUSTER_COUNT_LAYER_ID = 'pois-cluster-count'
export const POI_LAYER_ID = 'pois-circle'
export const POI_CLUSTER_MAX_ZOOM = 14
export const POI_CLUSTER_RADIUS = 50
export const MAP_LOAD_ERROR_MESSAGE =
  'Impossible de charger la carte. Vérifiez votre connexion puis rechargez la page.'

setWorkerUrl(workerUrl)

export type MapGeoJSONData = PoiFeatureCollection | RouteFeatureCollection

export interface MapFeatureLike {
  geometry?: {
    type?: string
    coordinates?: [number, number] | number[]
  }
  properties?: Record<string, unknown>
}

export interface MapLayerEventLike {
  features?: MapFeatureLike[]
  lngLat?: { lng: number; lat: number }
}

export interface GeoJSONSourceConfig {
  type: 'geojson'
  data: MapGeoJSONData
  cluster?: boolean
  clusterMaxZoom?: number
  clusterRadius?: number
}

export interface MapLayerConfig {
  id: string
  type: 'circle' | 'line' | 'symbol'
  source: string
  filter?: unknown[]
  layout?: Record<string, unknown>
  paint?: Record<string, unknown>
}

export interface GeoJSONSourceLike {
  setData(data: MapGeoJSONData): void
  getClusterExpansionZoom?(clusterId: number): Promise<number>
}

export interface PopupInstanceLike {
  setLngLat(lngLat: [number, number]): PopupInstanceLike
  setDOMContent(node: Node): PopupInstanceLike
  addTo(map: MapInstanceLike): PopupInstanceLike
  remove(): void
}

export type MapPopupFactory = () => PopupInstanceLike

export interface MapFitBoundsOptions {
  padding?: number
  maxZoom?: number
  maxDuration?: number
}

export interface MapUpdateOptions {
  fit?: boolean
}

export interface MapInstanceLike {
  on(event: string, handler: (event?: unknown) => void): void
  on(event: string, layerId: string, handler: (event?: MapLayerEventLike) => void): void
  off?(event: string, handler: (event?: unknown) => void): void
  off?(event: string, layerId: string, handler: (event?: MapLayerEventLike) => void): void
  addSource(id: string, source: GeoJSONSourceConfig): void
  getSource(id: string): GeoJSONSourceLike | undefined
  addLayer(layer: MapLayerConfig): void
  addControl(control: unknown, position?: string): void
  easeTo?(options: { center: [number, number]; zoom: number }): void
  fitBounds?(bounds: LngLatBoundsTuple, options?: MapFitBoundsOptions): void
  getCanvas?(): { style: { cursor: string } }
  remove(): void
}

export type MapViewFactory = (container: HTMLElement, styleUrl: string) => MapInstanceLike

export interface MapViewOptions {
  styleUrl?: string
  mapFactory?: MapViewFactory
  popupFactory?: MapPopupFactory
  onLoadError?: (message: string) => void
}

export interface MapView {
  update(doc: JSONContent, options?: MapUpdateOptions): void
  fitToPois(): void
  destroy(): void
}

const defaultMapFactory: MapViewFactory = (container, styleUrl) => {
  const map = new MapLibreMap({
    container,
    style: styleUrl,
    center: DEFAULT_MAP_CENTER,
    zoom: DEFAULT_MAP_ZOOM,
    attributionControl: false,
  })
  map.addControl(new NavigationControl(), 'top-right')
  map.addControl(new AttributionControl({ compact: false }), 'bottom-right')
  return map as unknown as MapInstanceLike
}

const defaultPopupFactory: MapPopupFactory = () =>
  new Popup({ closeButton: true, closeOnClick: true }) as unknown as PopupInstanceLike

function extractPointCoordinates(
  feature: MapFeatureLike | undefined,
  fallbackLngLat?: { lng: number; lat: number },
): [number, number] | null {
  const coords = feature?.geometry?.coordinates
  if (
    feature?.geometry?.type === 'Point' &&
    Array.isArray(coords) &&
    coords.length >= 2 &&
    typeof coords[0] === 'number' &&
    typeof coords[1] === 'number' &&
    Number.isFinite(coords[0]) &&
    Number.isFinite(coords[1])
  ) {
    return [coords[0], coords[1]]
  }
  if (
    fallbackLngLat &&
    typeof fallbackLngLat.lng === 'number' &&
    typeof fallbackLngLat.lat === 'number' &&
    Number.isFinite(fallbackLngLat.lng) &&
    Number.isFinite(fallbackLngLat.lat)
  ) {
    return [fallbackLngLat.lng, fallbackLngLat.lat]
  }
  return null
}

function buildPoiPopupContent(label: string, lat: string, lng: string): HTMLElement {
  const container = document.createElement('div')
  container.className = 'poi-popup'

  const title = document.createElement('strong')
  title.className = 'poi-popup-label'
  title.textContent = label || 'POI sans libellé'

  const coords = document.createElement('p')
  coords.className = 'poi-popup-coords'
  coords.textContent = `${lat}, ${lng}`

  container.append(title, coords)
  return container
}

export function createMapView(container: HTMLElement, options: MapViewOptions = {}): MapView {
  const styleUrl = options.styleUrl ?? DEFAULT_MAP_STYLE_URL
  const factory = options.mapFactory ?? defaultMapFactory
  const popupFactory = options.popupFactory ?? defaultPopupFactory

  container.dataset.mapStatus = 'loading'
  container.dataset.mapIdle = 'false'

  let loaded = false
  let destroyed = false
  let errorNotified = false
  const notifyLoadError = () => {
    if (destroyed || errorNotified) return
    errorNotified = true
    container.dataset.mapStatus = 'error'
    options.onLoadError?.(MAP_LOAD_ERROR_MESSAGE)
  }

  let map: MapInstanceLike | null = null
  try {
    map = factory(container, styleUrl)
  } catch {
    notifyLoadError()
    return {
      update() {},
      fitToPois() {},
      destroy() {
        delete container.dataset.mapStatus
        delete container.dataset.mapIdle
      },
    }
  }

  let interactionsBound = false
  let pendingFit = false
  let activePopup: PopupInstanceLike | null = null
  let pendingPoiData: PoiFeatureCollection = {
    type: 'FeatureCollection',
    features: [],
  }
  let pendingRouteData: RouteFeatureCollection = {
    type: 'FeatureCollection',
    features: [],
  }

  const applyFitToPois = () => {
    if (destroyed || !map) return
    container.dataset.mapIdle = 'false'
    const { features } = pendingPoiData
    if (features.length === 0) {
      map.easeTo?.({ center: DEFAULT_MAP_CENTER, zoom: DEFAULT_MAP_ZOOM })
      return
    }
    if (features.length === 1) {
      map.easeTo?.({ center: features[0]!.geometry.coordinates, zoom: SINGLE_POI_ZOOM })
      return
    }
    const bounds = computePoiBounds(pendingPoiData)
    if (bounds) {
      map.fitBounds?.(bounds, {
        padding: FIT_BOUNDS_PADDING,
        maxZoom: FIT_BOUNDS_MAX_ZOOM,
        maxDuration: FIT_BOUNDS_MAX_DURATION,
      })
    }
  }

  const requestFitToPois = () => {
    if (destroyed) return
    if (loaded) {
      applyFitToPois()
    } else {
      pendingFit = true
    }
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

  const setCursor = (cursor: string) => {
    const canvas = map?.getCanvas?.()
    if (canvas) {
      canvas.style.cursor = cursor
    }
  }

  const handlePointerEnter = () => setCursor('pointer')
  const handlePointerLeave = () => setCursor('')

  const handleClusterClick = (event?: MapLayerEventLike) => {
    if (destroyed || !map) return
    const feature = event?.features?.[0]
    const clusterId = feature?.properties?.cluster_id
    if (typeof clusterId !== 'number') return

    const coordinates = extractPointCoordinates(feature, event?.lngLat)
    if (!coordinates) return

    const source = map.getSource(POI_SOURCE_ID)
    if (!source?.getClusterExpansionZoom) return

    Promise.resolve(source.getClusterExpansionZoom(clusterId))
      .then((zoom) => {
        if (destroyed || !map || typeof zoom !== 'number' || !Number.isFinite(zoom)) return
        map.easeTo?.({ center: coordinates, zoom })
      })
      .catch(() => {
        // Ignorer une erreur de résolution de cluster (carte détruite ou source mise à jour).
      })
  }

  const handlePoiClick = (event?: MapLayerEventLike) => {
    if (destroyed || !map) return
    const feature = event?.features?.[0]
    const coordinates = extractPointCoordinates(feature, event?.lngLat)
    if (!coordinates) return

    const props = feature?.properties
    const label = typeof props?.label === 'string' ? props.label : ''
    const lat = typeof props?.lat === 'string' ? props.lat : String(coordinates[1])
    const lng = typeof props?.lng === 'string' ? props.lng : String(coordinates[0])

    activePopup?.remove()
    activePopup = popupFactory()
      .setLngLat(coordinates)
      .setDOMContent(buildPoiPopupContent(label, lat, lng))
      .addTo(map)
  }

  const handleError = () => {
    // Une panne du fond de carte ne doit ni lever d'exception ni altérer le document.
    if (!loaded) {
      notifyLoadError()
    }
  }

  const handleIdle = () => {
    if (!destroyed) {
      container.dataset.mapIdle = 'true'
    }
  }

  const handleMoveStart = () => {
    if (!destroyed) {
      container.dataset.mapIdle = 'false'
    }
  }

  const handleLoad = () => {
    loaded = true
    container.dataset.mapStatus = 'ready'
    if (destroyed || !map) return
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
        cluster: true,
        clusterMaxZoom: POI_CLUSTER_MAX_ZOOM,
        clusterRadius: POI_CLUSTER_RADIUS,
      })
      map.addLayer({
        id: POI_CLUSTER_LAYER_ID,
        type: 'circle',
        source: POI_SOURCE_ID,
        filter: ['has', 'point_count'],
        paint: {
          'circle-color': ['step', ['get', 'point_count'], '#60a5fa', 10, '#2563eb', 50, '#1e40af'],
          'circle-radius': ['step', ['get', 'point_count'], 16, 10, 22, 50, 28],
          'circle-stroke-width': 2,
          'circle-stroke-color': '#ffffff',
        },
      })
      map.addLayer({
        id: POI_CLUSTER_COUNT_LAYER_ID,
        type: 'symbol',
        source: POI_SOURCE_ID,
        filter: ['has', 'point_count'],
        layout: {
          'text-field': ['get', 'point_count_abbreviated'],
          'text-size': 12,
        },
        paint: {
          'text-color': '#ffffff',
        },
      })
      map.addLayer({
        id: POI_LAYER_ID,
        type: 'circle',
        source: POI_SOURCE_ID,
        filter: ['!', ['has', 'point_count']],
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

    if (!interactionsBound) {
      interactionsBound = true
      map.on('click', POI_CLUSTER_LAYER_ID, handleClusterClick)
      map.on('click', POI_LAYER_ID, handlePoiClick)
      map.on('mouseenter', POI_CLUSTER_LAYER_ID, handlePointerEnter)
      map.on('mouseleave', POI_CLUSTER_LAYER_ID, handlePointerLeave)
      map.on('mouseenter', POI_LAYER_ID, handlePointerEnter)
      map.on('mouseleave', POI_LAYER_ID, handlePointerLeave)
    }

    if (pendingFit) {
      pendingFit = false
      applyFitToPois()
    }
  }

  map.on('error', handleError)
  map.on('load', handleLoad)
  map.on('idle', handleIdle)
  map.on('moveend', handleIdle)
  map.on('movestart', handleMoveStart)

  return {
    update(doc: JSONContent, updateOptions?: MapUpdateOptions) {
      pendingPoiData = derivePoiFeatureCollection(doc)
      pendingRouteData = deriveRouteFeatureCollection(doc)
      if (loaded && !destroyed) {
        syncSources()
      }
      if (updateOptions?.fit) {
        requestFitToPois()
      }
    },
    fitToPois() {
      requestFitToPois()
    },
    destroy() {
      if (destroyed) return
      destroyed = true
      pendingFit = false
      activePopup?.remove()
      activePopup = null
      setCursor('')
      delete container.dataset.mapStatus
      delete container.dataset.mapIdle
      if (map) {
        map.off?.('error', handleError)
        map.off?.('load', handleLoad)
        map.off?.('idle', handleIdle)
        map.off?.('moveend', handleIdle)
        map.off?.('movestart', handleMoveStart)
        if (interactionsBound) {
          map.off?.('click', POI_CLUSTER_LAYER_ID, handleClusterClick)
          map.off?.('click', POI_LAYER_ID, handlePoiClick)
          map.off?.('mouseenter', POI_CLUSTER_LAYER_ID, handlePointerEnter)
          map.off?.('mouseleave', POI_CLUSTER_LAYER_ID, handlePointerLeave)
          map.off?.('mouseenter', POI_LAYER_ID, handlePointerEnter)
          map.off?.('mouseleave', POI_LAYER_ID, handlePointerLeave)
          interactionsBound = false
        }
        map.remove()
        map = null
      }
    },
  }
}
