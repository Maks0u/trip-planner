import { vi } from 'vitest'
import type { PoiFeatureCollection, RouteFeatureCollection } from '../map-data'
import type {
  GeoJSONSourceConfig,
  MapGeoJSONData,
  MapInstanceLike,
  MapLayerConfig,
  MapViewFactory,
  PopupInstanceLike,
} from '../map-view'

type Handler = (event?: unknown) => void

export interface RecordedSource {
  setData: ReturnType<typeof vi.fn<(data: MapGeoJSONData) => void>>
  getClusterExpansionZoom: ReturnType<typeof vi.fn<(clusterId: number) => Promise<number>>>
  data: MapGeoJSONData
  config: GeoJSONSourceConfig
}

export interface RecordedPopup {
  popup: PopupInstanceLike
  lngLat?: [number, number]
  content?: Node
  addedTo?: unknown
  removed: boolean
}

export function createFakePopup(): RecordedPopup {
  const recorded: RecordedPopup = {
    popup: null as unknown as PopupInstanceLike,
    removed: false,
  }
  const popup: PopupInstanceLike = {
    setLngLat: vi.fn((lngLat: [number, number]) => {
      recorded.lngLat = lngLat
      return popup
    }),
    setDOMContent: vi.fn((node: Node) => {
      recorded.content = node
      return popup
    }),
    addTo: vi.fn((map: MapInstanceLike) => {
      recorded.addedTo = map
      return popup
    }),
    remove: vi.fn(() => {
      recorded.removed = true
    }),
  }
  recorded.popup = popup
  return recorded
}

export function createFakeMap() {
  const listeners = new Map<string, Set<Handler>>()
  const layerListeners = new Map<string, Set<Handler>>()
  const sources = new Map<string, RecordedSource>()
  const layers: MapLayerConfig[] = []
  const addControl = vi.fn()
  const easeTo = vi.fn()
  const fitBounds = vi.fn()
  const remove = vi.fn()
  const canvas = { style: { cursor: '' } }

  const on = vi.fn(
    (
      event: string,
      layerIdOrHandler: string | Handler,
      maybeHandler?: Handler,
    ) => {
      if (typeof layerIdOrHandler === 'string' && maybeHandler) {
        const key = `${event}:${layerIdOrHandler}`
        const set = layerListeners.get(key) ?? new Set<Handler>()
        set.add(maybeHandler)
        layerListeners.set(key, set)
      } else if (typeof layerIdOrHandler === 'function') {
        const set = listeners.get(event) ?? new Set<Handler>()
        set.add(layerIdOrHandler)
        listeners.set(event, set)
      }
    },
  )

  const off = vi.fn(
    (
      event: string,
      layerIdOrHandler: string | Handler,
      maybeHandler?: Handler,
    ) => {
      if (typeof layerIdOrHandler === 'string' && maybeHandler) {
        layerListeners.get(`${event}:${layerIdOrHandler}`)?.delete(maybeHandler)
      } else if (typeof layerIdOrHandler === 'function') {
        listeners.get(event)?.delete(layerIdOrHandler)
      }
    },
  )

  const addSource = vi.fn((id: string, source: GeoJSONSourceConfig) => {
    const entry: RecordedSource = {
      data: source.data,
      config: source,
      setData: vi.fn<(data: MapGeoJSONData) => void>((data) => {
        entry.data = data
      }),
      getClusterExpansionZoom: vi.fn<(clusterId: number) => Promise<number>>(() =>
        Promise.resolve(12),
      ),
    }
    sources.set(id, entry)
  })

  const addLayer = vi.fn((layer: MapLayerConfig) => {
    layers.push(layer)
  })

  const map: MapInstanceLike = {
    on: on as MapInstanceLike['on'],
    off: off as MapInstanceLike['off'],
    addSource,
    getSource: (id) => sources.get(id),
    addLayer,
    addControl,
    easeTo,
    fitBounds,
    getCanvas: () => canvas,
    remove,
  }

  return {
    map,
    sources,
    layers,
    addControl,
    addSource,
    addLayer,
    on,
    off,
    easeTo,
    fitBounds,
    remove,
    canvas,
    emit(event: string, payload?: unknown) {
      for (const handler of [...(listeners.get(event) ?? [])]) {
        handler(payload)
      }
    },
    emitLayer(event: string, layerId: string, payload?: unknown) {
      for (const handler of [...(layerListeners.get(`${event}:${layerId}`) ?? [])]) {
        handler(payload)
      }
    },
    listenerCount() {
      let count = 0
      for (const set of listeners.values()) count += set.size
      for (const set of layerListeners.values()) count += set.size
      return count
    },
    layerListenerCount(event: string, layerId: string) {
      return (layerListeners.get(`${event}:${layerId}`) ?? new Set()).size
    },
    poiData(): PoiFeatureCollection {
      return sources.get('pois')!.data as PoiFeatureCollection
    },
    routeData(): RouteFeatureCollection {
      return sources.get('routes')!.data as RouteFeatureCollection
    },
  }
}

export type FakeMap = ReturnType<typeof createFakeMap>

/** Fabrique de carte inerte pour les tests RTL qui ne portent pas sur la carte. */
export const noopMapFactory: MapViewFactory = () => {
  const map: MapInstanceLike = {
    on: () => {},
    off: () => {},
    addSource: () => {},
    getSource: () => undefined,
    addLayer: () => {},
    addControl: () => {},
    remove: () => {},
  }
  return map
}
