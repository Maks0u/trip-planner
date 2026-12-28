import type { JSONContent } from '@tiptap/core'
import { describe, expect, it } from 'vitest'
import {
  DOCUMENT_FORMAT_VERSION,
  type TripDocumentFile,
} from './document-file'
import {
  DOCUMENT_STORAGE_KEY,
  loadSavedDocument,
  saveDocument,
  type DocumentStorage,
} from './document-storage'
import { GEOCODING_CACHE_STORAGE_KEY } from './geocoding'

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

  it('ponctue le message d’échec de restauration après la parenthèse', () => {
    const storage = createMemoryStorage({ [DOCUMENT_STORAGE_KEY]: '{json invalide' })
    const loaded = loadSavedDocument(storage)
    expect(loaded).toEqual({
      ok: false,
      error:
        'Impossible de restaurer la sauvegarde locale (Le fichier ne contient pas un JSON valide.). Un document vierge a été ouvert.',
    })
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

