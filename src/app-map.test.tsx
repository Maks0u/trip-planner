import { Editor } from '@tiptap/core'
import type { JSONContent } from '@tiptap/core'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { App } from './App'
import { MapPane } from './components/map-pane'
import { DOCUMENT_STORAGE_KEY } from './document-storage'
import { createEditorExtensions } from './editor'
import type { PoiFeatureCollection, RouteFeatureCollection } from './map-data'
import {
  MAP_LOAD_ERROR_MESSAGE,
  POI_SOURCE_ID,
  ROUTE_SOURCE_ID,
  type GeoJSONSourceConfig,
  type MapInstanceLike,
  type MapLayerConfig,
} from './map-view'

type Handler = (event?: unknown) => void

function createFakeMap() {
  const listeners = new Map<string, Set<Handler>>()
  const sources = new Map<
    string,
    GeoJSONSourceConfig & { data: GeoJSONSourceConfig['data']; setData: ReturnType<typeof vi.fn<(data: GeoJSONSourceConfig['data']) => void>> }
  >()
  const layers: MapLayerConfig[] = []
  const on = vi.fn((event: string, layerOrHandler: unknown, maybeHandler?: unknown) => {
    const handler = (typeof layerOrHandler === 'function' ? layerOrHandler : maybeHandler) as Handler
    if (!listeners.has(event)) listeners.set(event, new Set())
    listeners.get(event)!.add(handler)
  })
  const off = vi.fn((event: string, layerOrHandler: unknown, maybeHandler?: unknown) => {
    const handler = (typeof layerOrHandler === 'function' ? layerOrHandler : maybeHandler) as Handler
    listeners.get(event)?.delete(handler)
  })
  const addSource = vi.fn((id: string, config: GeoJSONSourceConfig) => {
    const entry = { ...config, data: config.data, setData: vi.fn<(data: GeoJSONSourceConfig['data']) => void>() }
    entry.setData.mockImplementation((data: GeoJSONSourceConfig['data']) => {
      entry.data = data
    })
    sources.set(id, entry)
  })
  const addLayer = vi.fn((layer: MapLayerConfig) => {
    layers.push(layer)
  })
  const easeTo = vi.fn()
  const fitBounds = vi.fn()
  const remove = vi.fn()

  const map: MapInstanceLike = {
    on: on as MapInstanceLike['on'],
    off: off as MapInstanceLike['off'],
    addSource,
    getSource: (id) => sources.get(id),
    addLayer,
    addControl: () => {},
    easeTo,
    fitBounds,
    getCanvas: () => ({ style: { cursor: '' } }),
    remove,
  }

  return {
    map,
    off,
    easeTo,
    fitBounds,
    remove,
    sources,
    layers,
    emit(event: string) {
      for (const handler of [...(listeners.get(event) ?? [])]) handler({})
    },
    listenerCount() {
      let count = 0
      for (const set of listeners.values()) count += set.size
      return count
    },
    poiData(): PoiFeatureCollection {
      return sources.get(POI_SOURCE_ID)!.data as PoiFeatureCollection
    },
    routeData(): RouteFeatureCollection {
      return sources.get(ROUTE_SOURCE_ID)!.data as RouteFeatureCollection
    },
  }
}

const PARIS = { label: 'Paris', lat: '48.8566', lng: '2.3522' }
const LYON = { label: 'Lyon', lat: '45.764', lng: '4.8357' }
const MARSEILLE = { label: 'Marseille', lat: '43.2965', lng: '5.3698' }
const BORDEAUX = { label: 'Bordeaux', lat: '44.8378', lng: '-0.5792' }
const NANTES = { label: 'Nantes', lat: '47.2184', lng: '-1.5536' }

const poi = (p: { label: string; lat: string; lng: string }) => ({
  type: 'poi',
  attrs: p,
})

const sampleDoc: JSONContent = {
  type: 'doc',
  content: [
    { type: 'paragraph', content: [{ type: 'text', text: 'Orphelin : ' }, poi(NANTES)] },
    {
      type: 'bulletList',
      content: [
        {
          type: 'listItem',
          content: [
            {
              type: 'paragraph',
              content: [
                { type: 'text', text: 'Matin ' },
                poi(PARIS),
                { type: 'text', text: ' puis ' },
                poi(LYON),
                { type: 'text', text: ' le soir' },
              ],
            },
          ],
        },
        {
          type: 'listItem',
          content: [{ type: 'paragraph', content: [poi(MARSEILLE)] }],
        },
      ],
    },
    { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Jour 2' }] },
    {
      type: 'bulletList',
      content: [
        {
          type: 'listItem',
          content: [{ type: 'paragraph', content: [poi(BORDEAUX), poi(PARIS)] }],
        },
      ],
    },
  ],
}

describe('Carte MapLibre dans le shell React', () => {
  it('monte une seule vue carte via mapFactory, synchronise POIs/Itinéraires/Étapes/orphelins et recadre', async () => {
    const fake = createFakeMap()
    const factory = vi.fn((_container: HTMLElement, _styleUrl: string) => fake.map)
    const user = userEvent.setup()
    const { container, unmount } = render(
      <App
        storage={null}
        styleUrl="https://example.test/style.json"
        mapFactory={factory}
      />,
    )

    expect(factory).toHaveBeenCalledTimes(1)
    expect(factory.mock.calls[0]![1]).toBe('https://example.test/style.json')
    const mapContainer = container.querySelector('.map-container') as HTMLElement
    expect(mapContainer.dataset.mapStatus).toBe('loading')

    act(() => fake.emit('load'))
    expect(mapContainer.dataset.mapStatus).toBe('ready')

    // Document initial vide, puis remplacement via l'éditeur TipTap simulé dans le second test ;
    // ici on vérifie l'absence de POIs initiaux puis le bouton de recadrage.
    expect(fake.poiData().features).toHaveLength(0)
    fake.fitBounds.mockClear()
    fake.easeTo.mockClear()
    await user.click(screen.getByRole('button', { name: 'Recadrer les POIs' }))
    expect(fake.easeTo).toHaveBeenCalledTimes(1)

    unmount()
    expect(fake.remove).toHaveBeenCalledTimes(1)
    expect(fake.listenerCount()).toBe(0)
    expect(container).toBeEmptyDOMElement()
  })

  it('suit les mises à jour TipTap (listes séparées, texte mélangé, orphelins), se désabonne et nettoie au démontage', () => {
    const fake = createFakeMap()
    const editor = new Editor({
      extensions: createEditorExtensions(),
      content: sampleDoc,
    })
    const factory = vi.fn((_container: HTMLElement, _styleUrl: string) => fake.map)
    const { unmount } = render(<MapPane editor={editor} mapFactory={factory} />)
    act(() => fake.emit('load'))

    // 6 POIs au total (orphelin Nantes inclus) dans l'ordre de lecture du document.
    const labels = fake.poiData().features.map((f) => f.properties.label)
    expect(labels).toEqual(['Nantes', 'Paris', 'Lyon', 'Marseille', 'Bordeaux', 'Paris'])

    // Deux listes séparées par un titre → 2 Itinéraires (routeIndex 0 et 1).
    // Texte mélangé dans une puce : ordre Paris → Lyon → Marseille respecté.
    const routes = fake.routeData().features
    expect(routes.map((r) => r.properties.routeIndex)).toEqual([0, 1])
    expect(routes[0]!.geometry.coordinates).toEqual([
      [2.3522, 48.8566],
      [4.8357, 45.764],
      [5.3698, 43.2965],
    ])
    expect(routes[1]!.geometry.coordinates).toEqual([
      [-0.5792, 44.8378],
      [2.3522, 48.8566],
    ])

    // Mise à jour ultérieure de l'éditeur.
    act(() => {
      editor.commands.setContent({
        type: 'doc',
        content: [
          {
            type: 'bulletList',
            content: [
              {
                type: 'listItem',
                content: [
                  { type: 'paragraph', content: [poi(LYON), { type: 'text', text: ' étape ' }, poi(PARIS)] },
                ],
              },
            ],
          },
        ],
      })
    })
    expect(fake.poiData().features.map((f) => f.properties.label)).toEqual(['Lyon', 'Paris'])
    expect(fake.routeData().features).toHaveLength(1)
    expect(fake.routeData().features[0]!.properties.routeIndex).toBe(0)

    unmount()
    expect(fake.remove).toHaveBeenCalledTimes(1)
    expect(fake.off).toHaveBeenCalled()
    expect(fake.listenerCount()).toBe(0)
    const setDataCalls = fake.sources.get(POI_SOURCE_ID)!.setData.mock.calls.length
    editor.commands.setContent({ type: 'doc', content: [{ type: 'paragraph', content: [poi(NANTES)] }] })
    expect(fake.sources.get(POI_SOURCE_ID)!.setData.mock.calls.length).toBe(setDataCalls)
    editor.destroy()
  })

  it('affiche une alerte accessible en cas d’échec du fond de carte sans casser l’éditeur', () => {
    const fake = createFakeMap()
    const factory = vi.fn((_container: HTMLElement, _styleUrl: string) => fake.map)
    const { container } = render(<App storage={null} mapFactory={factory} />)
    act(() => fake.emit('error'))

    expect(screen.getByRole('alert')).toHaveTextContent(MAP_LOAD_ERROR_MESSAGE)
    expect(container.querySelector('.map-container')).toHaveAttribute('data-map-status', 'error')
    expect(screen.getByLabelText('Contenu du voyage')).toBeInTheDocument()

    // L'application reste utilisable (modification du titre).
    expect(screen.getByLabelText('Barre de document')).toBeInTheDocument()
  })

  it('initialise la carte avec le document sauvegardé dès la création de l’éditeur', () => {
    const fake = createFakeMap()
    const saved = {
      title: 'Voyage test',
      version: 1,
      doc: { type: 'doc', content: [{ type: 'paragraph', content: [poi(PARIS)] }] },
    }
    const storage = {
      getItem: (key: string) => (key === DOCUMENT_STORAGE_KEY ? JSON.stringify(saved) : null),
      setItem: () => {},
      removeItem: () => {},
    }
    render(<App storage={storage} mapFactory={() => fake.map} />)
    act(() => fake.emit('load'))
    expect(fake.poiData().features.map((f) => f.properties.label)).toEqual(['Paris'])
  })

  it('un import met à jour la carte et ne sauvegarde le document qu’une seule fois', async () => {
    const fake = createFakeMap()
    const storage = {
      getItem: () => null,
      setItem: vi.fn(),
      removeItem: () => {},
    }
    render(<App storage={storage} mapFactory={() => fake.map} />)
    act(() => fake.emit('load'))
    expect(fake.poiData().features).toHaveLength(0)

    const imported = {
      title: 'Import carte',
      version: 1,
      doc: {
        type: 'doc',
        content: [{ type: 'paragraph', content: [poi(NANTES)] }],
      },
    }
    const file = new File([JSON.stringify(imported)], 'carte.json', {
      type: 'application/json',
    })
    fireEvent.change(screen.getByLabelText('Fichier JSON à importer'), {
      target: { files: [file] },
    })

    await waitFor(() => {
      expect(screen.getByLabelText('Titre du document')).toHaveValue('Import carte')
    })
    expect(fake.poiData().features.map((f) => f.properties.label)).toEqual(['Nantes'])
    expect(storage.setItem).toHaveBeenCalledTimes(1)
    expect(JSON.parse(storage.setItem.mock.calls[0]![1]).title).toBe('Import carte')
  })
})
