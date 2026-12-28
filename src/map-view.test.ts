import type { JSONContent } from '@tiptap/core'
import { describe, expect, it, vi } from 'vitest'
import type { PoiFeatureCollection, RouteFeatureCollection } from './map-data'
import {
  DEFAULT_MAP_STYLE_URL,
  FIT_BOUNDS_MAX_DURATION,
  MAP_RUNTIME_ERROR_MESSAGE,
  POI_LAYER_ID,
  POI_SOURCE_ID,
  ROUTE_LAYER_ID,
  ROUTE_SOURCE_ID,
  createMapView,
  type MapViewFactory,
} from './map-view'
import { createFakeMap, createFakePopup, type RecordedPopup } from './test/fake-map'

const mapLibreMocks = vi.hoisted(() => {
  const addControl = vi.fn()
  const mapInstance = {
    on: vi.fn(),
    off: vi.fn(),
    addSource: vi.fn(),
    getSource: vi.fn(),
    addLayer: vi.fn(),
    addControl,
    easeTo: vi.fn(),
    fitBounds: vi.fn(),
    remove: vi.fn(),
  }
  const Map = vi.fn(function (this: unknown) {
    return mapInstance
  })
  const NavigationControl = vi.fn(function (this: { type: string }) {
    this.type = 'navigation'
  })
  const AttributionControl = vi.fn(function (
    this: { type: string; options?: unknown },
    options?: unknown,
  ) {
    this.type = 'attribution'
    this.options = options
  })
  const Popup = vi.fn()
  return { addControl, mapInstance, Map, NavigationControl, AttributionControl, Popup }
})

vi.mock('maplibre-gl', () => ({
  Map: mapLibreMocks.Map,
  NavigationControl: mapLibreMocks.NavigationControl,
  AttributionControl: mapLibreMocks.AttributionControl,
  Popup: mapLibreMocks.Popup,
  setWorkerUrl: vi.fn(),
}))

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
    expect(fake.sources.get(ROUTE_SOURCE_ID)?.setData).not.toHaveBeenCalled()
    expect(fake.sources.get(ROUTE_SOURCE_ID)?.data).toEqual({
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

  it('gère les erreurs du fond de carte sans lever d’exception et signale l’échec initial', () => {
    const fake = createFakeMap()
    const container = document.createElement('div')
    const onLoadError = vi.fn()

    createMapView(container, { mapFactory: () => fake.map, onLoadError })
    expect(container.dataset.mapStatus).toBe('loading')

    expect(() => {
      fake.emit('error', { error: new Error('Tuiles indisponibles') })
      fake.emit('error', { error: new Error('Nouvelle tentative') })
    }).not.toThrow()

    expect(container.dataset.mapStatus).toBe('error')
    expect(onLoadError).toHaveBeenCalledTimes(1)
  })

  it('signale une erreur si l’initialisation de la carte échoue', () => {
    const container = document.createElement('div')
    const onLoadError = vi.fn()

    const view = createMapView(container, {
      mapFactory: () => {
        throw new Error('WebGL indisponible')
      },
      onLoadError,
    })

    expect(container.dataset.mapStatus).toBe('error')
    expect(onLoadError).toHaveBeenCalledTimes(1)
    expect(() => {
      view.update({ type: 'doc', content: [] })
      view.fitToPois()
      view.destroy()
    }).not.toThrow()
  })

  it('expose les états de chargement et de caméra stable', () => {
    const fake = createFakeMap()
    const container = document.createElement('div')

    createMapView(container, { mapFactory: () => fake.map })
    expect(container.dataset.mapStatus).toBe('loading')
    expect(container.dataset.mapIdle).toBe('false')

    fake.emit('load')
    expect(container.dataset.mapStatus).toBe('ready')

    fake.emit('movestart')
    expect(container.dataset.mapIdle).toBe('false')
    fake.emit('moveend')
    expect(container.dataset.mapIdle).toBe('true')
    fake.emit('idle')
    expect(container.dataset.mapIdle).toBe('true')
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

  it('affiche une popup en lecture seule au clic sur un POI et échappe les caractères HTML spéciaux', () => {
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

  it('configure le style par défaut OpenFreeMap, les attributions non compactes et la vue générale initiale dans MapLibre', () => {
    mapLibreMocks.Map.mockClear()
    mapLibreMocks.AttributionControl.mockClear()
    mapLibreMocks.NavigationControl.mockClear()
    mapLibreMocks.addControl.mockClear()

    const container = document.createElement('div')
    createMapView(container)

    expect(mapLibreMocks.Map).toHaveBeenCalledWith(
      expect.objectContaining({
        container,
        style: DEFAULT_MAP_STYLE_URL,
        center: [0, 20],
        zoom: 2,
        attributionControl: false,
      }),
    )
    expect(mapLibreMocks.AttributionControl).toHaveBeenCalledWith({ compact: false })
    expect(mapLibreMocks.NavigationControl).toHaveBeenCalledTimes(1)
    expect(mapLibreMocks.addControl).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'attribution', options: { compact: false } }),
      'bottom-right',
    )

    mapLibreMocks.Map.mockClear()
    createMapView(container, { styleUrl: 'https://custom.tiles.test/style.json' })
    expect(mapLibreMocks.Map).toHaveBeenCalledWith(
      expect.objectContaining({
        style: 'https://custom.tiles.test/style.json',
      }),
    )
  })

  it('cadre selon le nombre de POIs affichables via fitToPois()', () => {
    const fake = createFakeMap()
    const container = document.createElement('div')
    const view = createMapView(container, { mapFactory: () => fake.map })
    fake.emit('load')

    // 0 POI affichable -> vue générale
    view.update({
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [{ type: 'poi', attrs: { label: 'Sans coords', lat: '', lng: '' } }],
        },
      ],
    })
    expect(fake.easeTo).not.toHaveBeenCalled()
    expect(fake.fitBounds).not.toHaveBeenCalled()

    view.fitToPois()
    expect(fake.easeTo).toHaveBeenCalledWith({ center: [0, 20], zoom: 2 })
    expect(fake.fitBounds).not.toHaveBeenCalled()

    fake.easeTo.mockClear()

    // 1 POI affichable -> centré avec zoom 12
    view.update({
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'poi', attrs: { label: 'Paris', lat: '48.8566', lng: '2.3522' } },
            { type: 'poi', attrs: { label: 'Invalide', lat: '999', lng: '2' } },
          ],
        },
      ],
    })
    expect(fake.easeTo).not.toHaveBeenCalled()
    expect(fake.fitBounds).not.toHaveBeenCalled()

    view.fitToPois()
    expect(fake.easeTo).toHaveBeenCalledWith({ center: [2.3522, 48.8566], zoom: 12 })
    expect(fake.fitBounds).not.toHaveBeenCalled()

    fake.easeTo.mockClear()

    // 2+ POIs affichables -> fitBounds
    view.update({
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'poi', attrs: { label: 'Paris', lat: '48.8566', lng: '2.3522' } },
            { type: 'poi', attrs: { label: 'Marseille', lat: '43.2965', lng: '5.3698' } },
            { type: 'poi', attrs: { label: 'Brest', lat: '48.3904', lng: '-4.4861' } },
          ],
        },
      ],
    })
    expect(fake.easeTo).not.toHaveBeenCalled()
    expect(fake.fitBounds).not.toHaveBeenCalled()

    view.fitToPois()
    expect(fake.fitBounds).toHaveBeenCalledWith(
      [
        [-4.4861, 43.2965],
        [5.3698, 48.8566],
      ],
      { padding: 48, maxZoom: 14, maxDuration: FIT_BOUNDS_MAX_DURATION },
    )
    expect(fake.easeTo).not.toHaveBeenCalled()
  })

  it('diffère fitToPois() appelé avant load jusqu’à l’événement load', () => {
    const fake = createFakeMap()
    const container = document.createElement('div')
    const view = createMapView(container, { mapFactory: () => fake.map })

    view.fitToPois()
    view.update({
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [{ type: 'poi', attrs: { label: 'Lyon', lat: '45.764', lng: '4.8357' } }],
        },
      ],
    })

    expect(fake.easeTo).not.toHaveBeenCalled()
    expect(fake.fitBounds).not.toHaveBeenCalled()

    fake.emit('load')

    expect(fake.easeTo).toHaveBeenCalledTimes(1)
    expect(fake.easeTo).toHaveBeenCalledWith({ center: [4.8357, 45.764], zoom: 12 })
  })

  it('ne recadre pas sur update() ordinaire mais respecte update(doc, { fit: true })', () => {
    const fake = createFakeMap()
    const container = document.createElement('div')
    const view = createMapView(container, { mapFactory: () => fake.map })

    view.update(
      {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [
              { type: 'poi', attrs: { label: 'Paris', lat: '48.8566', lng: '2.3522' } },
              { type: 'poi', attrs: { label: 'Lyon', lat: '45.764', lng: '4.8357' } },
            ],
          },
        ],
      },
      { fit: true },
    )
    expect(fake.fitBounds).not.toHaveBeenCalled()

    fake.emit('load')
    expect(fake.fitBounds).toHaveBeenCalledTimes(1)

    fake.fitBounds.mockClear()
    fake.easeTo.mockClear()

    view.update({
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [{ type: 'poi', attrs: { label: 'Nice', lat: '43.7102', lng: '7.262' } }],
        },
      ],
    })
    expect(fake.fitBounds).not.toHaveBeenCalled()
    expect(fake.easeTo).not.toHaveBeenCalled()
  })

  it('ne renvoie pas les sources quand seules les données dérivées restent identiques', () => {
    const fake = createFakeMap()
    const container = document.createElement('div')
    const view = createMapView(container, { mapFactory: () => fake.map })
    fake.emit('load')

    const doc = (text: string, firstLabel = 'Paris'): JSONContent => ({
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
                  content: [
                    { type: 'text', text },
                    { type: 'poi', attrs: { label: firstLabel, lat: '48.8566', lng: '2.3522' } },
                    { type: 'poi', attrs: { label: 'Lyon', lat: '45.764', lng: '4.8357' } },
                  ],
                },
              ],
            },
          ],
        },
      ],
    })

    view.update(doc('Matin'))
    const poiSource = fake.sources.get(POI_SOURCE_ID)!
    const routeSource = fake.sources.get(ROUTE_SOURCE_ID)!
    expect(poiSource.setData).toHaveBeenCalledTimes(1)
    expect(routeSource.setData).toHaveBeenCalledTimes(1)

    poiSource.setData.mockClear()
    routeSource.setData.mockClear()
    fake.fitBounds.mockClear()
    fake.easeTo.mockClear()

    view.update(doc('Soir'), { fit: true })
    expect(poiSource.setData).not.toHaveBeenCalled()
    expect(routeSource.setData).not.toHaveBeenCalled()
    expect(fake.fitBounds).not.toHaveBeenCalled()
    expect(fake.easeTo).not.toHaveBeenCalled()

    view.update(doc('Soir', 'Paris centre'))
    expect(poiSource.setData).toHaveBeenCalledTimes(1)
    expect(routeSource.setData).not.toHaveBeenCalled()

    poiSource.setData.mockClear()
    const movedDoc: JSONContent = {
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
                  content: [
                    { type: 'poi', attrs: { label: 'Paris', lat: '48.8566', lng: '2.3522' } },
                    { type: 'poi', attrs: { label: 'Lyon', lat: '45.764', lng: '4.9' } },
                  ],
                },
              ],
            },
          ],
        },
      ],
    }
    view.update(movedDoc)
    expect(poiSource.setData).toHaveBeenCalledTimes(1)
    expect(routeSource.setData).toHaveBeenCalledTimes(1)
  })

  it('ferme la popup lorsque son POI change ou disparaît et la conserve s’il reste identique', () => {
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

    const doc = (label: string, lng = '2.3522'): JSONContent => ({
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'Étape' },
            { type: 'poi', attrs: { label, lat: '48.8566', lng } },
          ],
        },
      ],
    })

    const clickPoi = (label: string, lng = '2.3522') => {
      fake.emitLayer('click', POI_LAYER_ID, {
        features: [
          {
            geometry: { type: 'Point', coordinates: [Number(lng), 48.8566] },
            properties: { label, lat: '48.8566', lng },
          },
        ],
      })
    }

    clickPoi('Paris')
    expect(popups).toHaveLength(1)
    view.update(doc('Paris'))
    expect(popups[0]!.removed).toBe(false)

    view.update(doc('Paris center'))
    expect(popups[0]!.removed).toBe(true)

    clickPoi('Paris center')
    view.update(doc('Paris center', '2.4'))
    expect(popups[1]!.removed).toBe(true)

    clickPoi('Lyon', '2.4')
    view.update({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Vide' }] }] })
    expect(popups[2]!.removed).toBe(true)
  })

  it('utilise le libellé de repli partagé dans la popup', () => {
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
    fake.emitLayer('click', POI_LAYER_ID, {
      features: [
        {
          geometry: { type: 'Point', coordinates: [2.3522, 48.8566] },
          properties: { label: '', lat: '48.8566', lng: '2.3522' },
        },
      ],
    })

    const content = popups[0]!.content as HTMLElement
    expect(content.querySelector('.poi-popup-label')).toHaveTextContent(/^POI$/)
    expect(content.textContent).not.toContain('POI sans libellé')
    view.destroy()
  })

  it('signale les erreurs post-chargement comme état dégradé sans bloquer la carte', () => {
    const fake = createFakeMap()
    const container = document.createElement('div')
    const onLoadError = vi.fn()
    const onRuntimeError = vi.fn()
    const view = createMapView(container, {
      mapFactory: () => fake.map,
      onLoadError,
      onRuntimeError,
    })
    fake.emit('load')
    expect(container.dataset.mapStatus).toBe('ready')

    expect(() => {
      fake.emit('error', { error: new Error('Tuile indisponible') })
      fake.emit('error', { error: new Error('Nouvelle tuile indisponible') })
    }).not.toThrow()

    expect(container.dataset.mapStatus).toBe('degraded')
    expect(onRuntimeError).toHaveBeenCalledWith(MAP_RUNTIME_ERROR_MESSAGE)
    expect(onRuntimeError).toHaveBeenCalledTimes(1)
    expect(onLoadError).not.toHaveBeenCalled()
    expect(fake.remove).not.toHaveBeenCalled()

    view.update({
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [{ type: 'poi', attrs: { label: 'Paris', lat: '48.8566', lng: '2.3522' } }],
        },
      ],
    })
    expect(fake.sources.get(POI_SOURCE_ID)?.setData).toHaveBeenCalledTimes(1)
    view.destroy()
    expect(fake.remove).toHaveBeenCalledTimes(1)
  })
})

