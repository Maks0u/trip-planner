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
} from './map-view'

type TestFeatureCollection = PoiFeatureCollection | RouteFeatureCollection

function createFakeMap() {
  const listeners = new Map<string, Array<(event?: unknown) => void>>()
  const sources = new Map<
    string,
    {
      setData: ReturnType<typeof vi.fn<(data: TestFeatureCollection) => void>>
      data: TestFeatureCollection
    }
  >()
  const layers: Array<{ id: string; type: string; source: string }> = []
  const addControl = vi.fn()
  const remove = vi.fn()

  const map: MapInstanceLike = {
    on(event, handler) {
      const list = listeners.get(event) ?? []
      list.push(handler)
      listeners.set(event, list)
    },
    addSource(id, source) {
      const setData = vi.fn<(data: TestFeatureCollection) => void>((data) => {
        const current = sources.get(id)
        if (current) current.data = data
      })
      sources.set(id, { setData, data: source.data })
    },
    getSource(id) {
      return sources.get(id)
    },
    addLayer(layer) {
      layers.push({ id: layer.id, type: layer.type, source: layer.source })
    },
    addControl,
    remove,
  }

  return {
    map,
    sources,
    layers,
    addControl,
    remove,
    emit(event: string, payload?: unknown) {
      for (const handler of listeners.get(event) ?? []) {
        handler(payload)
      }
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
    expect(fake.layers).toEqual([
      { id: ROUTE_LAYER_ID, type: 'line', source: ROUTE_SOURCE_ID },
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
})

describe('Intégration éditeur / carte dans mountApp', () => {
  let root: HTMLDivElement | undefined
  let destroy: (() => void) | undefined

  afterEach(() => {
    destroy?.()
    destroy = undefined
    root?.remove()
    root = undefined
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
