import type { JSONContent } from '@tiptap/core'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mountApp } from './app'
import type { PoiFeatureCollection, RouteFeatureCollection } from './map-data'
import {
  DEFAULT_MAP_STYLE_URL,
  POI_LAYER_ID,
  POI_SOURCE_ID,
  ROUTE_LAYER_ID,
  ROUTE_SOURCE_ID,
  createMapView,
  type MapInstanceLike,
  type MapViewFactory,
  type PopupInstanceLike,
} from './map-view'

type TestFeatureCollection = PoiFeatureCollection | RouteFeatureCollection

interface RecordedSource {
  setData: ReturnType<typeof vi.fn<(data: TestFeatureCollection) => void>>
  getClusterExpansionZoom: ReturnType<typeof vi.fn<(clusterId: number) => Promise<number>>>
  data: TestFeatureCollection
  config: {
    type: 'geojson'
    data: TestFeatureCollection
    cluster?: boolean
    clusterMaxZoom?: number
    clusterRadius?: number
  }
}

interface RecordedLayer {
  id: string
  type: string
  source: string
  filter?: unknown[]
  layout?: Record<string, unknown>
  paint?: Record<string, unknown>
}

interface RecordedPopup {
  popup: PopupInstanceLike
  lngLat?: [number, number]
  content?: Node
  addedTo?: unknown
  removed: boolean
}

function createFakePopup(): RecordedPopup {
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

function createFakeMap() {
  const listeners = new Map<string, Array<(event?: unknown) => void>>()
  const layerListeners = new Map<string, Array<(event?: unknown) => void>>()
  const sources = new Map<string, RecordedSource>()
  const layers: RecordedLayer[] = []
  const addControl = vi.fn()
  const easeTo = vi.fn()
  const remove = vi.fn()
  const canvas = { style: { cursor: '' } }
  const off = vi.fn(
    (
      event: string,
      layerIdOrHandler: string | ((event?: unknown) => void),
      maybeHandler?: (event?: unknown) => void,
    ) => {
      if (typeof layerIdOrHandler === 'string' && maybeHandler) {
        const key = `${event}:${layerIdOrHandler}`
        const list = layerListeners.get(key) ?? []
        layerListeners.set(
          key,
          list.filter((fn) => fn !== maybeHandler),
        )
      } else if (typeof layerIdOrHandler === 'function') {
        const list = listeners.get(event) ?? []
        listeners.set(
          event,
          list.filter((fn) => fn !== layerIdOrHandler),
        )
      }
    },
  )

  const map: MapInstanceLike = {
    on(
      event: string,
      layerIdOrHandler: string | ((event?: unknown) => void),
      maybeHandler?: (event?: unknown) => void,
    ) {
      if (typeof layerIdOrHandler === 'string' && maybeHandler) {
        const key = `${event}:${layerIdOrHandler}`
        const list = layerListeners.get(key) ?? []
        list.push(maybeHandler)
        layerListeners.set(key, list)
      } else if (typeof layerIdOrHandler === 'function') {
        const list = listeners.get(event) ?? []
        list.push(layerIdOrHandler)
        listeners.set(event, list)
      }
    },
    off,
    addSource(id, source) {
      const setData = vi.fn<(data: TestFeatureCollection) => void>((data) => {
        const current = sources.get(id)
        if (current) current.data = data
      })
      const getClusterExpansionZoom = vi.fn<(clusterId: number) => Promise<number>>(() =>
        Promise.resolve(12),
      )
      sources.set(id, { setData, getClusterExpansionZoom, data: source.data, config: source })
    },
    getSource(id) {
      return sources.get(id)
    },
    addLayer(layer) {
      layers.push({
        id: layer.id,
        type: layer.type,
        source: layer.source,
        filter: layer.filter,
        layout: layer.layout,
        paint: layer.paint,
      })
    },
    addControl,
    easeTo,
    getCanvas: () => canvas,
    remove,
  } as MapInstanceLike

  return {
    map,
    sources,
    layers,
    addControl,
    easeTo,
    remove,
    off,
    canvas,
    emit(event: string, payload?: unknown) {
      for (const handler of listeners.get(event) ?? []) {
        handler(payload)
      }
    },
    emitLayer(event: string, layerId: string, payload?: unknown) {
      const key = `${event}:${layerId}`
      for (const handler of layerListeners.get(key) ?? []) {
        handler(payload)
      }
    },
    layerListenerCount(event: string, layerId: string) {
      return (layerListeners.get(`${event}:${layerId}`) ?? []).length
    },
  }
}

describe('createMapView', () => {
  it('utilise le style OpenFreeMap par défaut et ajoute la source pois après load', () => {
    const fake = createFakeMap()
    const factory = vi.fn<MapViewFactory>(() => fake.map)
    const container = document.createElement('div')

    const view = createMapView(container, { mapFactory: factory })

    expect(factory).toHaveBeenCalledWith(container, DEFAULT_MAP_STYLE_URL)
    expect(fake.sources.has(POI_SOURCE_ID)).toBe(false)
    expect(fake.sources.has(ROUTE_SOURCE_ID)).toBe(false)

    fake.emit('load')

    expect(fake.sources.has(ROUTE_SOURCE_ID)).toBe(true)
    expect(fake.sources.has(POI_SOURCE_ID)).toBe(true)
    expect(fake.layers.map(({ id, type, source }) => ({ id, type, source }))).toEqual([
      { id: ROUTE_LAYER_ID, type: 'line', source: ROUTE_SOURCE_ID },
      { id: 'pois-clusters', type: 'circle', source: POI_SOURCE_ID },
      { id: 'pois-cluster-count', type: 'symbol', source: POI_SOURCE_ID },
      { id: POI_LAYER_ID, type: 'circle', source: POI_SOURCE_ID },
    ])

    const doc: JSONContent = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [{ type: 'poi', attrs: { label: 'Paris', lat: '48.8566', lng: '2.3522' } }],
        },
      ],
    }
    view.update(doc)

    expect(fake.sources.get(POI_SOURCE_ID)?.setData).toHaveBeenCalledWith({
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [2.3522, 48.8566] },
          properties: { label: 'Paris', lat: '48.8566', lng: '2.3522' },
        },
      ],
    })
    expect(fake.sources.get(ROUTE_SOURCE_ID)?.setData).toHaveBeenCalledWith({
      type: 'FeatureCollection',
      features: [],
    })

    view.destroy()
    expect(fake.remove).toHaveBeenCalledTimes(1)
  })

  it('permet de configurer styleUrl et applique les mises à jour reçues avant load', () => {
    const fake = createFakeMap()
    const factory = vi.fn<MapViewFactory>(() => fake.map)
    const container = document.createElement('div')

    const view = createMapView(container, {
      styleUrl: 'https://example.test/style.json',
      mapFactory: factory,
    })

    expect(factory).toHaveBeenCalledWith(container, 'https://example.test/style.json')

    view.update({
      type: 'doc',
      content: [
        {
          type: 'bulletList',
          content: [
            {
              type: 'listItem',
              content: [
                {
                  type: 'paragraph',
                  content: [{ type: 'poi', attrs: { label: 'Lyon', lat: '45.764', lng: '4.8357' } }],
                },
              ],
            },
            {
              type: 'listItem',
              content: [
                {
                  type: 'paragraph',
                  content: [
                    { type: 'poi', attrs: { label: 'Marseille', lat: '43.2965', lng: '5.3698' } },
                  ],
                },
              ],
            },
          ],
        },
      ],
    })

    fake.emit('load')

    const pois = fake.sources.get(POI_SOURCE_ID)?.data as PoiFeatureCollection
    expect(pois.features).toHaveLength(2)
    expect(pois.features[0]?.properties.label).toBe('Lyon')

    const routes = fake.sources.get(ROUTE_SOURCE_ID)?.data as RouteFeatureCollection
    expect(routes).toEqual({
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: {
            type: 'LineString',
            coordinates: [
              [4.8357, 45.764],
              [5.3698, 43.2965],
            ],
          },
          properties: { routeIndex: 0 },
        },
      ],
    })
  })

  it('gère les erreurs du fond de carte sans lever d’exception', () => {
    const fake = createFakeMap()
    const container = document.createElement('div')

    createMapView(container, { mapFactory: () => fake.map })

    expect(() => {
      fake.emit('error', { error: new Error('Tuiles indisponibles') })
    }).not.toThrow()
  })

  it('active le clustering natif sur la source pois et configure les couches de clusters et points après routes-line', () => {
    const fake = createFakeMap()
    const container = document.createElement('div')

    createMapView(container, { mapFactory: () => fake.map })
    fake.emit('load')

    const poiSource = fake.sources.get(POI_SOURCE_ID)
    expect(poiSource?.config.cluster).toBe(true)
    expect(poiSource?.config.clusterMaxZoom).toBe(14)
    expect(poiSource?.config.clusterRadius).toBe(50)

    expect(fake.layers.map((layer) => layer.id)).toEqual([
      ROUTE_LAYER_ID,
      'pois-clusters',
      'pois-cluster-count',
      POI_LAYER_ID,
    ])

    const clusterLayer = fake.layers.find((layer) => layer.id === 'pois-clusters')
    expect(clusterLayer?.type).toBe('circle')
    expect(clusterLayer?.source).toBe(POI_SOURCE_ID)
    expect(clusterLayer?.filter).toEqual(['has', 'point_count'])

    const clusterCountLayer = fake.layers.find((layer) => layer.id === 'pois-cluster-count')
    expect(clusterCountLayer?.type).toBe('symbol')
    expect(clusterCountLayer?.source).toBe(POI_SOURCE_ID)
    expect(clusterCountLayer?.filter).toEqual(['has', 'point_count'])
    expect(clusterCountLayer?.layout?.['text-field']).toEqual(['get', 'point_count_abbreviated'])

    const pointLayer = fake.layers.find((layer) => layer.id === POI_LAYER_ID)
    expect(pointLayer?.type).toBe('circle')
    expect(pointLayer?.source).toBe(POI_SOURCE_ID)
    expect(pointLayer?.filter).toEqual(['!', ['has', 'point_count']])
  })

  it('affiche une popup en lecture seule au clic sur un marqueur et échappe les caractères HTML spéciaux', () => {
    const fake = createFakeMap()
    const popups: RecordedPopup[] = []
    const container = document.createElement('div')

    const view = createMapView(container, {
      mapFactory: () => fake.map,
      popupFactory: () => {
        const recorded = createFakePopup()
        popups.push(recorded)
        return recorded.popup
      },
    })

    fake.emit('load')

    const maliciousLabel = '<img src=x onerror=alert(1)> Gare & Port'
    fake.emitLayer('click', POI_LAYER_ID, {
      features: [
        {
          geometry: { type: 'Point', coordinates: [2.3522, 48.8566] },
          properties: { label: maliciousLabel, lat: '48.8566', lng: '2.3522' },
        },
      ],
    })

    expect(popups).toHaveLength(1)
    const first = popups[0]!
    expect(first.lngLat).toEqual([2.3522, 48.8566])
    expect(first.addedTo).toBe(fake.map)
    expect(first.content).toBeInstanceOf(HTMLElement)

    const firstEl = first.content as HTMLElement
    expect(firstEl.textContent).toContain(maliciousLabel)
    expect(firstEl.textContent).toContain('48.8566')
    expect(firstEl.textContent).toContain('2.3522')
    expect(firstEl.querySelector('img')).toBeNull()
    expect(firstEl.querySelector('script')).toBeNull()
    expect(
      firstEl.querySelector('input, textarea, select, button, [contenteditable]'),
    ).toBeNull()

    // Un second clic ferme la popup précédente avant d'ouvrir la nouvelle.
    fake.emitLayer('click', POI_LAYER_ID, {
      features: [
        {
          geometry: { type: 'Point', coordinates: [4.8357, 45.764] },
          properties: { label: 'Lyon', lat: '45.7640', lng: '4.8357' },
        },
      ],
    })

    expect(first.removed).toBe(true)
    expect(popups).toHaveLength(2)
    expect((popups[1]!.content as HTMLElement).textContent).toContain('Lyon')

    view.destroy()
    expect(popups[1]!.removed).toBe(true)
  })

  it('zoome sur un cluster au clic via getClusterExpansionZoom et easeTo', async () => {
    const fake = createFakeMap()
    const container = document.createElement('div')

    createMapView(container, { mapFactory: () => fake.map })
    fake.emit('load')

    const poiSource = fake.sources.get(POI_SOURCE_ID)!
    poiSource.getClusterExpansionZoom.mockResolvedValueOnce(11)

    fake.emitLayer('click', 'pois-clusters', {
      features: [
        {
          geometry: { type: 'Point', coordinates: [2.3522, 48.8566] },
          properties: { cluster_id: 42, point_count: 15 },
        },
      ],
    })

    expect(poiSource.getClusterExpansionZoom).toHaveBeenCalledWith(42)
    await Promise.resolve()
    await Promise.resolve()

    expect(fake.easeTo).toHaveBeenCalledWith({
      center: [2.3522, 48.8566],
      zoom: 11,
    })
  })

  it('gère le curseur pointer au survol des clusters et points et nettoie les écouteurs dans destroy()', () => {
    const fake = createFakeMap()
    const container = document.createElement('div')

    const view = createMapView(container, { mapFactory: () => fake.map })
    fake.emit('load')

    expect(fake.canvas.style.cursor).toBe('')
    fake.emitLayer('mouseenter', 'pois-clusters')
    expect(fake.canvas.style.cursor).toBe('pointer')
    fake.emitLayer('mouseleave', 'pois-clusters')
    expect(fake.canvas.style.cursor).toBe('')

    fake.emitLayer('mouseenter', POI_LAYER_ID)
    expect(fake.canvas.style.cursor).toBe('pointer')
    fake.emitLayer('mouseleave', POI_LAYER_ID)
    expect(fake.canvas.style.cursor).toBe('')

    expect(fake.layerListenerCount('click', 'pois-clusters')).toBe(1)
    expect(fake.layerListenerCount('click', POI_LAYER_ID)).toBe(1)

    view.destroy()
    expect(fake.off).toHaveBeenCalled()
    expect(fake.layerListenerCount('click', 'pois-clusters')).toBe(0)
    expect(fake.layerListenerCount('click', POI_LAYER_ID)).toBe(0)
    expect(fake.layerListenerCount('mouseenter', 'pois-clusters')).toBe(0)
    expect(fake.layerListenerCount('mouseleave', 'pois-clusters')).toBe(0)
    expect(fake.layerListenerCount('mouseenter', POI_LAYER_ID)).toBe(0)
    expect(fake.layerListenerCount('mouseleave', POI_LAYER_ID)).toBe(0)
    expect(fake.remove).toHaveBeenCalledTimes(1)
  })

  it('transmet intégralement 1000 POIs et des doublons aux mêmes coordonnées à la source pois', () => {
    const fake = createFakeMap()
    const container = document.createElement('div')

    const view = createMapView(container, { mapFactory: () => fake.map })
    fake.emit('load')

    const pois: JSONContent[] = []
    for (let i = 0; i < 1000; i++) {
      pois.push({
        type: 'poi',
        attrs: {
          label: `POI ${i}`,
          lat: (43 + (i % 50) * 0.1).toFixed(4),
          lng: (1 + Math.floor(i / 50) * 0.2).toFixed(4),
        },
      })
    }
    pois.push(
      { type: 'poi', attrs: { label: 'Doublon A', lat: '48.8584', lng: '2.2945' } },
      { type: 'poi', attrs: { label: 'Doublon B', lat: '48.8584', lng: '2.2945' } },
    )

    view.update({
      type: 'doc',
      content: [{ type: 'paragraph', content: pois }],
    })

    const data = fake.sources.get(POI_SOURCE_ID)?.data as PoiFeatureCollection
    expect(data.features).toHaveLength(1002)
    expect(data.features.filter((f) => f.properties.lat === '48.8584' && f.properties.lng === '2.2945')).toHaveLength(2)
  })
})

describe('Intégration éditeur / carte dans mountApp', () => {
  let root: HTMLDivElement | undefined
  let destroy: (() => void) | undefined

  afterEach(() => {
    destroy?.()
    destroy = undefined
    root?.remove()
    root = undefined
    window.localStorage.clear()
  })

  it('met à jour la source cartographique lors de l’ajout et de la suppression d’un POI et tolère une erreur du fond', () => {
    const fake = createFakeMap()
    root = document.createElement('div')
    document.body.appendChild(root)

    const app = mountApp(root, { mapFactory: () => fake.map })
    destroy = app.destroy

    fake.emit('load')
    expect(fake.sources.get('pois')?.data.features).toHaveLength(0)

    app.editor.commands.insertContent({
      type: 'poi',
      attrs: { label: 'Nice', lat: '43.7102', lng: '7.262' },
    })

    expect(fake.sources.get('pois')?.data.features).toHaveLength(1)
    expect(fake.sources.get('pois')?.data.features[0]?.geometry.coordinates).toEqual([
      7.262, 43.7102,
    ])
    expect(fake.sources.get(ROUTE_SOURCE_ID)?.data.features).toHaveLength(0)

    app.editor.commands.setContent({
      type: 'doc',
      content: [
        {
          type: 'bulletList',
          content: [
            {
              type: 'listItem',
              content: [
                {
                  type: 'paragraph',
                  content: [{ type: 'poi', attrs: { label: 'Paris', lat: '48.8566', lng: '2.3522' } }],
                },
              ],
            },
            {
              type: 'listItem',
              content: [
                {
                  type: 'paragraph',
                  content: [{ type: 'poi', attrs: { label: 'Lyon', lat: '45.764', lng: '4.8357' } }],
                },
              ],
            },
          ],
        },
      ],
    })

    expect(fake.sources.get(ROUTE_SOURCE_ID)?.data).toEqual({
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: {
            type: 'LineString',
            coordinates: [
              [2.3522, 48.8566],
              [4.8357, 45.764],
            ],
          },
          properties: { routeIndex: 0 },
        },
      ],
    })

    const docBeforeError = app.editor.getJSON()
    expect(() => fake.emit('error', { error: new Error('Réseau hors ligne') })).not.toThrow()
    expect(app.editor.getJSON()).toEqual(docBeforeError)

    app.editor.commands.setContent('')
    expect(fake.sources.get('pois')?.data.features).toHaveLength(0)
    expect(fake.sources.get(ROUTE_SOURCE_ID)?.data.features).toHaveLength(0)
  })
})
