import type { JSONContent } from '@tiptap/core'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mountApp } from './app'
import {
  DOCUMENT_FORMAT_VERSION,
  serializeDocumentFile,
  type TripDocumentFile,
} from './document-file'
import {
  DOCUMENT_STORAGE_KEY,
  loadSavedDocument,
  saveDocument,
  type DocumentStorage,
} from './document-storage'
import { GEOCODING_CACHE_STORAGE_KEY } from './geocoding'
import { POI_SOURCE_ID, type GeoJSONSourceConfig, type MapInstanceLike } from './map-view'

function createFakeMap() {
  const sources = new Map<string, GeoJSONSourceConfig>()
  const handlers = new Map<string, Array<() => void>>()
  const map: MapInstanceLike = {
    on(event: string, arg2: unknown, arg3?: unknown) {
      if (typeof arg2 === 'function' && arg3 === undefined) {
        const list = handlers.get(event) ?? []
        list.push(arg2 as () => void)
        handlers.set(event, list)
      }
    },
    addSource(id, source) {
      sources.set(id, source)
    },
    getSource(id) {
      const source = sources.get(id)
      if (!source) return undefined
      return {
        setData(data) {
          source.data = data
        },
      }
    },
    addLayer() {},
    addControl() {},
    remove() {},
  }
  return {
    map,
    sources,
    emit(event: string) {
      for (const handler of handlers.get(event) ?? []) {
        handler()
      }
    },
  }
}

function createMemoryStorage(initial: Record<string, string> = {}): DocumentStorage & {
  data: Map<string, string>
} {
  const data = new Map<string, string>(Object.entries(initial))
  return {
    data,
    getItem(key) {
      return data.get(key) ?? null
    },
    setItem(key, value) {
      data.set(key, value)
    },
    removeItem(key) {
      data.delete(key)
    },
  }
}

function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(canonicalize)
  }
  if (value !== null && typeof value === 'object') {
    const record = value as Record<string, unknown>
    const sorted: Record<string, unknown> = {}
    for (const key of Object.keys(record).sort()) {
      sorted[key] = canonicalize(record[key])
    }
    return sorted
  }
  return value
}

function makeRichDoc(): JSONContent {
  return {
    type: 'doc',
    content: [
      {
        type: 'heading',
        attrs: { level: 2 },
        content: [{ type: 'text', text: 'Road trip Bretagne' }],
      },
      {
        type: 'heading',
        attrs: { level: 3 },
        content: [{ type: 'text', text: 'Étape 1' }],
      },
      {
        type: 'paragraph',
        content: [
          { type: 'text', text: 'Visite ' },
          { type: 'text', text: 'importante', marks: [{ type: 'bold' }] },
          { type: 'text', text: ' et ' },
          { type: 'text', text: 'rapide', marks: [{ type: 'italic' }] },
          { type: 'text', text: ' ' },
          { type: 'poi', attrs: { label: 'Rennes', lat: '48.1173', lng: '-1.6778' } },
        ],
      },
      {
        type: 'bulletList',
        content: [
          {
            type: 'listItem',
            content: [
              {
                type: 'paragraph',
                content: [{ type: 'poi', attrs: { label: 'Vide', lat: '', lng: '' } }],
              },
            ],
          },
          {
            type: 'listItem',
            content: [
              {
                type: 'paragraph',
                content: [
                  {
                    type: 'poi',
                    attrs: { label: 'Textuel', lat: 'vers le nord', lng: 'à confirmer' },
                  },
                ],
              },
            ],
          },
          {
            type: 'listItem',
            content: [
              {
                type: 'paragraph',
                content: [{ type: 'poi', attrs: { label: 'Hors bornes', lat: '95', lng: '-185' } }],
              },
            ],
          },
        ],
      },
    ],
  }
}

describe('document-storage (helpers unitaires)', () => {
  it('utilise une clé distincte du cache de géocodage', () => {
    expect(DOCUMENT_STORAGE_KEY).toBe('trip-planner:document:v1')
    expect(DOCUMENT_STORAGE_KEY).not.toBe(GEOCODING_CACHE_STORAGE_KEY)
  })

  it('retourne null quand aucune sauvegarde n’existe ou que le stockage est null', () => {
    const empty = createMemoryStorage()
    expect(loadSavedDocument(empty)).toEqual({ ok: true, value: null })
    expect(loadSavedDocument(null)).toEqual({ ok: true, value: null })
  })

  it('sauvegarde et recharge un document complet sans perte via le format JSON versionné', () => {
    const storage = createMemoryStorage()
    const file: TripDocumentFile = {
      title: 'Bretagne',
      version: DOCUMENT_FORMAT_VERSION,
      doc: makeRichDoc(),
    }

    expect(saveDocument(storage, file)).toEqual({ ok: true })
    expect(storage.data.has(DOCUMENT_STORAGE_KEY)).toBe(true)

    const loaded = loadSavedDocument(storage)
    expect(loaded.ok).toBe(true)
    if (!loaded.ok) return
    expect(canonicalize(loaded.value)).toEqual(canonicalize(file))
  })

  it('refuse des données corrompues ou invalides sans lever d’exception', () => {
    const cases = [
      '{json invalide',
      JSON.stringify({ title: 'X', version: 2, doc: { type: 'doc', content: [] } }),
      JSON.stringify({ title: 123, version: 1, doc: { type: 'doc', content: [] } }),
      JSON.stringify({
        title: 'X',
        version: 1,
        doc: { type: 'doc', content: [{ type: 'blockquote' }] },
      }),
    ]

    for (const raw of cases) {
      const storage = createMemoryStorage({ [DOCUMENT_STORAGE_KEY]: raw })
      const loaded = loadSavedDocument(storage)
      expect(loaded.ok).toBe(false)
      if (!loaded.ok) {
        expect(loaded.error.length).toBeGreaterThan(0)
      }
    }
  })

  it('gère un stockage qui lève QuotaExceededError ou SecurityError sans planter', () => {
    const quotaError = new DOMException('Quota exceeded', 'QuotaExceededError')
    const throwingStorage: DocumentStorage = {
      getItem() {
        throw new DOMException('Blocked', 'SecurityError')
      },
      setItem() {
        throw quotaError
      },
      removeItem() {
        throw new DOMException('Blocked', 'SecurityError')
      },
    }

    const loaded = loadSavedDocument(throwingStorage)
    expect(loaded.ok).toBe(false)

    const file: TripDocumentFile = {
      title: 'Test',
      version: 1,
      doc: { type: 'doc', content: [{ type: 'paragraph' }] },
    }
    const saved = saveDocument(throwingStorage, file)
    expect(saved.ok).toBe(false)
    if (!saved.ok) {
      expect(saved.error.toLowerCase()).toContain('export')
    }

    const savedNull = saveDocument(null, file)
    expect(savedNull.ok).toBe(false)
    if (!savedNull.ok) {
      expect(savedNull.error.toLowerCase()).toContain('export')
    }
  })
})

describe('Sauvegarde locale et nouveau document dans mountApp', () => {
  let root: HTMLDivElement | undefined
  let destroy: (() => void) | undefined

  beforeEach(() => {
    window.localStorage.clear()
  })

  afterEach(() => {
    destroy?.()
    destroy = undefined
    root?.remove()
    root = undefined
    window.localStorage.clear()
    vi.restoreAllMocks()
  })

  function mount(options: Parameters<typeof mountApp>[1] = {}) {
    destroy?.()
    root?.remove()
    root = document.createElement('div')
    document.body.appendChild(root)
    const app = mountApp(root, options)
    destroy = app.destroy
    const titleInput = root.querySelector<HTMLInputElement>('input[name="title"]')!
    const buttons = Array.from(root.querySelectorAll<HTMLButtonElement>('button[type="button"]'))
    const newButton = buttons.find((b) => b.textContent?.trim() === 'Nouveau document')!
    const exportButton = buttons.find((b) => b.textContent?.trim() === 'Exporter')!
    const importButton = buttons.find((b) => b.textContent?.trim() === 'Importer')!
    const fileInput = root.querySelector<HTMLInputElement>('input[type="file"]')!
    const warning = root.querySelector<HTMLElement>('.document-warning[role="alert"]')!
    const error = root.querySelector<HTMLElement>('.document-error[role="alert"]')!
    return {
      root,
      editor: app.editor,
      titleInput,
      newButton,
      exportButton,
      importButton,
      fileInput,
      warning,
      error,
    }
  }

  function setTitle(input: HTMLInputElement, value: string) {
    input.value = value
    input.dispatchEvent(new Event('input', { bubbles: true }))
  }

  it('ouvre un document vierge sans avertissement quand aucune sauvegarde n’existe', () => {
    const storage = createMemoryStorage()
    const { editor, titleInput, warning, newButton } = mount({ storage })

    expect(newButton).toBeDefined()
    expect(titleInput.value).toBe('')
    expect(editor.getJSON()).toEqual({ type: 'doc', content: [{ type: 'paragraph' }] })
    expect(warning.hidden).toBe(true)
  })

  it('sauvegarde automatiquement le titre et le contenu puis les restaure à l’identique au remontage', () => {
    const storage = createMemoryStorage()
    const geocodingSnapshot = JSON.stringify({ cached: true })
    storage.setItem(GEOCODING_CACHE_STORAGE_KEY, geocodingSnapshot)

    const first = mount({ storage })
    const doc = makeRichDoc()

    setTitle(first.titleInput, 'Mon voyage')
    first.editor.commands.setContent(doc)

    expect(storage.getItem(DOCUMENT_STORAGE_KEY)).not.toBeNull()
    expect(storage.getItem(GEOCODING_CACHE_STORAGE_KEY)).toBe(geocodingSnapshot)

    const fakeMap = createFakeMap()
    const second = mount({ storage, mapFactory: () => fakeMap.map })
    fakeMap.emit('load')
    expect(second.warning.hidden).toBe(true)
    expect(second.titleInput.value).toBe('Mon voyage')
    expect(canonicalize(second.editor.getJSON())).toEqual(canonicalize(doc))
    expect(second.root.querySelectorAll('.editor-container [data-type="poi"]')).toHaveLength(4)
    expect(fakeMap.sources.get(POI_SOURCE_ID)?.data.features).toHaveLength(1)
    expect(fakeMap.sources.get(POI_SOURCE_ID)?.data.features[0]?.geometry.coordinates).toEqual([
      -1.6778, 48.1173,
    ])
  })

  it('sauvegarde également le document après un import JSON', async () => {
    const storage = createMemoryStorage()
    const app = mount({ storage, confirm: () => true })
    const incoming: TripDocumentFile = {
      title: 'Importé et sauvé',
      version: 1,
      doc: makeRichDoc(),
    }
    const raw = serializeDocumentFile(incoming)
    const file = new File([raw], 'voyage.json', { type: 'application/json' })

    Object.defineProperty(app.fileInput, 'files', { value: [file], configurable: true })
    app.fileInput.dispatchEvent(new Event('change'))
    await new Promise((resolve) => setTimeout(resolve, 0))

    const reloaded = mount({ storage })
    expect(reloaded.titleInput.value).toBe('Importé et sauvé')
    expect(canonicalize(reloaded.editor.getJSON())).toEqual(canonicalize(incoming.doc))
  })

  it('n’exige pas de confirmation pour Nouveau document si le document est déjà vierge', () => {
    const storage = createMemoryStorage()
    const confirm = vi.fn(() => false)
    const app = mount({ storage, confirm })

    app.newButton.click()

    expect(confirm).not.toHaveBeenCalled()
    expect(app.titleInput.value).toBe('')
    expect(app.editor.getJSON()).toEqual({ type: 'doc', content: [{ type: 'paragraph' }] })
  })

  it('demande confirmation avant Nouveau document si modifié : annuler conserve tout, accepter remet à zéro et sauvegarde', () => {
    const storage = createMemoryStorage()
    const confirm = vi.fn(() => false)
    const app = mount({ storage, confirm })

    setTitle(app.titleInput, 'Brouillon précieux')
    app.editor.commands.insertContent('Notes importantes ')
    app.editor.commands.insertContent({
      type: 'poi',
      attrs: { label: 'Lyon', lat: '45.764', lng: '4.8357' },
    })
    const snapshot = structuredClone(app.editor.getJSON())

    // Annulation
    app.newButton.click()
    expect(confirm).toHaveBeenCalledTimes(1)
    expect(app.titleInput.value).toBe('Brouillon précieux')
    expect(app.editor.getJSON()).toEqual(snapshot)

    // Acceptation
    confirm.mockReturnValue(true)
    app.newButton.click()
    expect(confirm).toHaveBeenCalledTimes(2)
    expect(app.titleInput.value).toBe('')
    expect(app.editor.getJSON()).toEqual({ type: 'doc', content: [{ type: 'paragraph' }] })
    expect(app.error.hidden).toBe(true)

    // Vérifie la persistance du document vierge au remontage
    const reloaded = mount({ storage })
    expect(reloaded.titleInput.value).toBe('')
    expect(reloaded.editor.getJSON()).toEqual({ type: 'doc', content: [{ type: 'paragraph' }] })
  })

  it('signale un échec de sauvegarde sans bloquer l’édition ni l’export manuel, puis efface l’alerte quand une sauvegarde réussit', async () => {
    let shouldFail = true
    const data = new Map<string, string>()
    const storage: DocumentStorage = {
      getItem(key) {
        return data.get(key) ?? null
      },
      setItem(key, value) {
        if (shouldFail) {
          throw new DOMException('Quota exceeded', 'QuotaExceededError')
        }
        data.set(key, value)
      },
      removeItem(key) {
        data.delete(key)
      },
    }

    let capturedBlob: Blob | undefined
    const originalCreateObjectURL = URL.createObjectURL
    const originalRevokeObjectURL = URL.revokeObjectURL
    Object.defineProperty(URL, 'createObjectURL', {
      value: vi.fn((blob: Blob) => {
        capturedBlob = blob
        return 'blob:manual-export'
      }),
      configurable: true,
    })
    Object.defineProperty(URL, 'revokeObjectURL', { value: vi.fn(), configurable: true })
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})

    try {
      const app = mount({ storage })
      setTitle(app.titleInput, 'Titre édité')
      app.editor.commands.insertContent('Contenu toujours éditable')

      // L'alerte est visible et recommande l'export manuel
      expect(app.warning.hidden).toBe(false)
      expect(app.warning.textContent?.toLowerCase()).toContain('sauvegarde')
      expect(app.warning.textContent?.toLowerCase()).toContain('export')

      // L'édition continue de fonctionner
      app.editor.commands.insertContent(' + suite')
      expect(app.editor.getText()).toContain('Contenu toujours éditable + suite')

      // L'export manuel fonctionne toujours et contient le travail en cours
      app.exportButton.click()
      expect(clickSpy).toHaveBeenCalledTimes(1)
      expect(capturedBlob).toBeDefined()
      const exported = JSON.parse(await capturedBlob!.text()) as TripDocumentFile
      expect(exported.title).toBe('Titre édité')
      expect(exported.doc.content?.[0]?.content?.[0]?.text).toBe('Contenu toujours éditable + suite')

      // L'avertissement reste affiché tant que la sauvegarde échoue
      expect(app.warning.hidden).toBe(false)

      // Dès qu'une sauvegarde suivante réussit, l'avertissement disparaît
      shouldFail = false
      app.editor.commands.insertContent(' ok')
      expect(app.warning.hidden).toBe(true)

      const reloaded = mount({ storage })
      expect(reloaded.warning.hidden).toBe(true)
      expect(reloaded.titleInput.value).toBe('Titre édité')
      expect(reloaded.editor.getText()).toContain('Contenu toujours éditable + suite ok')
    } finally {
      Object.defineProperty(URL, 'createObjectURL', {
        value: originalCreateObjectURL,
        configurable: true,
      })
      Object.defineProperty(URL, 'revokeObjectURL', {
        value: originalRevokeObjectURL,
        configurable: true,
      })
    }
  })

  it('ouvre un document vierge avec alerte si la sauvegarde dans localStorage est corrompue', () => {
    const geocodingSnapshot = JSON.stringify({ keep: 1 })
    window.localStorage.setItem(DOCUMENT_STORAGE_KEY, '{corrompu')
    window.localStorage.setItem(GEOCODING_CACHE_STORAGE_KEY, geocodingSnapshot)

    const app = mount()

    expect(app.warning.hidden).toBe(false)
    expect(app.warning.textContent?.length).toBeGreaterThan(0)
    expect(app.titleInput.value).toBe('')
    expect(app.editor.getJSON()).toEqual({ type: 'doc', content: [{ type: 'paragraph' }] })
    expect(window.localStorage.getItem(GEOCODING_CACHE_STORAGE_KEY)).toBe(geocodingSnapshot)
  })
})
