import type { JSONContent } from '@tiptap/core'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mountApp } from './app'
import {
  DOCUMENT_FORMAT_VERSION,
  isDocumentDirty,
  parseDocumentFile,
  serializeDocumentFile,
  type TripDocumentFile,
} from './document-file'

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

function makeFullDoc(): JSONContent {
  return {
    type: 'doc',
    content: [
      {
        type: 'heading',
        attrs: { level: 2 },
        content: [{ type: 'text', text: 'Voyage à Lyon' }],
      },
      {
        type: 'heading',
        attrs: { level: 3 },
        content: [{ type: 'text', text: 'Jour 1' }],
      },
      {
        type: 'paragraph',
        content: [
          { type: 'text', text: 'Texte ' },
          { type: 'text', text: 'en gras', marks: [{ type: 'bold' }] },
          { type: 'text', text: ' et ' },
          { type: 'text', text: 'en italique', marks: [{ type: 'italic' }] },
          { type: 'text', text: ' et ' },
          { type: 'text', text: 'les deux', marks: [{ type: 'bold' }, { type: 'italic' }] },
          { type: 'text', text: ' ' },
          {
            type: 'poi',
            attrs: { label: 'Gare de Lyon', lat: '45.7605', lng: '4.8594' },
          },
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
                content: [
                  {
                    type: 'poi',
                    attrs: { label: 'Sans coordonnées', lat: '', lng: '' },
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
                content: [
                  {
                    type: 'poi',
                    attrs: { label: 'Textuel', lat: 'environ 45°N', lng: 'à préciser' },
                  },
                ],
              },
            ],
          },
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
                content: [
                  {
                    type: 'poi',
                    attrs: { label: 'Hors limites', lat: '95.5', lng: '-200' },
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  }
}

describe('document-file (format JSON versionné)', () => {
  it('effectue un round-trip export → import → export sémantiquement identique', () => {
    const file: TripDocumentFile = {
      title: 'Week-end à Lyon',
      version: DOCUMENT_FORMAT_VERSION,
      doc: makeFullDoc(),
    }

    const exported1 = serializeDocumentFile(file)
    // Reformate avec un ordre de clés différent et sans indentation
    const reordered = JSON.stringify({
      doc: file.doc,
      title: file.title,
      version: file.version,
    })

    const parsed = parseDocumentFile(reordered)
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return

    const exported2 = serializeDocumentFile(parsed.value)
    expect(canonicalize(JSON.parse(exported2))).toEqual(canonicalize(JSON.parse(exported1)))
    expect(parsed.value.version).toBe(1)
    expect(parsed.value.title).toBe('Week-end à Lyon')
  })

  it('conserve les coordonnées vides, non numériques et hors limites sans transformation', () => {
    const raw = serializeDocumentFile({
      title: 'Test POIs',
      version: 1,
      doc: {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [
              { type: 'poi', attrs: { label: 'Vide', lat: '', lng: '' } },
              { type: 'poi', attrs: { label: 'Texte', lat: 'nord', lng: 'est' } },
              { type: 'poi', attrs: { label: 'Bornes', lat: '-91', lng: '181' } },
            ],
          },
        ],
      },
    })

    const parsed = parseDocumentFile(raw)
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return

    const pois = parsed.value.doc.content?.[0]?.content ?? []
    expect(pois).toEqual([
      { type: 'poi', attrs: { label: 'Vide', lat: '', lng: '' } },
      { type: 'poi', attrs: { label: 'Texte', lat: 'nord', lng: 'est' } },
      { type: 'poi', attrs: { label: 'Bornes', lat: '-91', lng: '181' } },
    ])
  })

  it('refuse un JSON invalide ou non-objet', () => {
    for (const raw of ['{invalide', '', 'null', '[]', '"texte"', '42', 'true']) {
      const result = parseDocumentFile(raw)
      expect(result.ok).toBe(false)
      if (!result.ok) {
        expect(result.error.length).toBeGreaterThan(0)
      }
    }
  })

  it('refuse toute version absente ou différente de 1', () => {
    const base = { title: 'Test', doc: { type: 'doc', content: [] } }
    for (const payload of [
      base,
      { ...base, version: 2 },
      { ...base, version: 0 },
      { ...base, version: '1' },
      { ...base, version: null },
    ]) {
      const result = parseDocumentFile(JSON.stringify(payload))
      expect(result.ok).toBe(false)
    }
  })

  it('refuse un titre manquant ou non-string', () => {
    for (const payload of [
      { version: 1, doc: { type: 'doc', content: [] } },
      { version: 1, title: 123, doc: { type: 'doc', content: [] } },
      { version: 1, title: null, doc: { type: 'doc', content: [] } },
    ]) {
      const result = parseDocumentFile(JSON.stringify(payload))
      expect(result.ok).toBe(false)
    }
  })

  it('refuse un doc absent ou structurellement invalide', () => {
    for (const doc of [undefined, null, {}, { type: 'paragraph', content: [] }, { type: 'doc' }]) {
      const result = parseDocumentFile(JSON.stringify({ title: 'Test', version: 1, doc }))
      expect(result.ok).toBe(false)
    }
  })

  it('refuse une propriété racine inconnue', () => {
    const raw = JSON.stringify({
      title: 'Test',
      version: 1,
      doc: { type: 'doc', content: [] },
      extra: true,
    })
    const result = parseDocumentFile(raw)
    expect(result.ok).toBe(false)
  })

  it('refuse les nœuds, niveaux de titre, marques et attributs inconnus', () => {
    const cases: JSONContent[] = [
      // Nœud inconnu
      { type: 'doc', content: [{ type: 'blockquote', content: [{ type: 'paragraph' }] }] },
      // Heading level non supporté
      ...([0, 7, -1, '2', 2.5] as const).map((level) => ({
        type: 'doc',
        content: [{ type: 'heading', attrs: { level }, content: [{ type: 'text', text: 'H' }] }],
      })),
      // Marque inconnue
      {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [{ type: 'text', text: 'souligné', marks: [{ type: 'underline' }] }],
          },
        ],
      },
      // Attribut supplémentaire sur une marque
      {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [{ type: 'text', text: 'gras', marks: [{ type: 'bold', attrs: { x: 1 } }] }],
          },
        ],
      },
      // Attribut inconnu sur un POI
      {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [
              { type: 'poi', attrs: { label: 'A', lat: '1', lng: '2', extra: 'perdu' } },
            ],
          },
        ],
      },
      // Attribut non-string sur un POI
      {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [{ type: 'poi', attrs: { label: 'A', lat: 45, lng: '4' } }],
          },
        ],
      },
      // Clé inconnue sur un paragraphe
      {
        type: 'doc',
        content: [{ type: 'paragraph', attrs: { textAlign: 'center' } }],
      },
      // Liste imbriquée dans listItem
      {
        type: 'doc',
        content: [
          {
            type: 'bulletList',
            content: [
              {
                type: 'listItem',
                content: [
                  { type: 'paragraph', content: [{ type: 'text', text: 'Parent' }] },
                  {
                    type: 'bulletList',
                    content: [
                      {
                        type: 'listItem',
                        content: [
                          { type: 'paragraph', content: [{ type: 'text', text: 'Enfant' }] },
                        ],
                      },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
    ]

    for (const doc of cases) {
      const result = parseDocumentFile(JSON.stringify({ title: 'Test', version: 1, doc }))
      expect(result.ok).toBe(false)
    }
  })

  it('accepte les titres de niveaux 1 à 6 (y compris les anciens fichiers H2/H3)', () => {
    for (const level of [1, 2, 3, 4, 5, 6]) {
      const doc: JSONContent = {
        type: 'doc',
        content: [
          { type: 'heading', attrs: { level }, content: [{ type: 'text', text: `Titre H${level}` }] },
        ],
      }
      const result = parseDocumentFile(
        JSON.stringify({ title: `Voyage H${level}`, version: 1, doc }),
      )
      expect(result.ok).toBe(true)
      if (result.ok) {
        expect(result.value.doc).toEqual(doc)
        expect(result.value.version).toBe(1)
      }
    }
  })

  it('détecte si un document contient du travail (isDocumentDirty)', () => {
    expect(isDocumentDirty('', { type: 'doc', content: [{ type: 'paragraph' }] })).toBe(false)
    expect(isDocumentDirty('', { type: 'doc', content: [] })).toBe(false)
    expect(isDocumentDirty('Mon titre', { type: 'doc', content: [{ type: 'paragraph' }] })).toBe(
      true,
    )
    expect(
      isDocumentDirty('', {
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Bonjour' }] }],
      }),
    ).toBe(true)
    expect(
      isDocumentDirty('', {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [{ type: 'poi', attrs: { label: 'A', lat: '', lng: '' } }],
          },
        ],
      }),
    ).toBe(true)
  })
})

describe('Intégration import/export dans mountApp', () => {
  let root: HTMLDivElement | undefined
  let destroy: (() => void) | undefined

  afterEach(() => {
    destroy?.()
    destroy = undefined
    root?.remove()
    root = undefined
    window.localStorage.clear()
    vi.restoreAllMocks()
  })

  function setup(confirm?: (message: string) => boolean) {
    root = document.createElement('div')
    document.body.appendChild(root)
    const app = mountApp(root, { confirm })
    destroy = app.destroy
    const titleInput = root.querySelector<HTMLInputElement>('input[name="title"]')!
    const fileInput = root.querySelector<HTMLInputElement>('input[type="file"]')!
    const buttons = Array.from(root.querySelectorAll<HTMLButtonElement>('button[type="button"]'))
    const exportButton = buttons.find((b) => b.textContent?.trim() === 'Exporter')!
    const importButton = buttons.find((b) => b.textContent?.trim() === 'Importer')!
    const alert = root.querySelector<HTMLElement>('.document-error[role="alert"]')!
    return { root, editor: app.editor, titleInput, fileInput, exportButton, importButton, alert }
  }

  function createJsonFile(name: string, content: string): File {
    return new File([content], name, { type: 'application/json' })
  }

  async function selectFile(fileInput: HTMLInputElement, file: File) {
    Object.defineProperty(fileInput, 'files', {
      value: [file],
      configurable: true,
    })
    fileInput.dispatchEvent(new Event('change'))
    // Laisse le temps à la lecture asynchrone de file.text()
    await new Promise((resolve) => setTimeout(resolve, 0))
  }

  it('permet de modifier le titre et exporte un fichier JSON valide indépendant du nom de fichier', async () => {
    let capturedBlob: Blob | undefined
    let capturedDownload = ''
    const originalCreateObjectURL = URL.createObjectURL
    const originalRevokeObjectURL = URL.revokeObjectURL
    const createObjectURL = vi.fn((blob: Blob) => {
      capturedBlob = blob
      return 'blob:test-export'
    })
    const revokeObjectURL = vi.fn()
    Object.defineProperty(URL, 'createObjectURL', { value: createObjectURL, configurable: true })
    Object.defineProperty(URL, 'revokeObjectURL', { value: revokeObjectURL, configurable: true })

    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(function (this: HTMLAnchorElement) {
        capturedDownload = this.download
      })

    try {
      const { editor, titleInput, exportButton } = setup()
      titleInput.value = 'Road trip Alpes'
      editor.commands.insertContent('Départ ')
      editor.commands.insertContent({
        type: 'poi',
        attrs: { label: 'Chamonix', lat: '45.9237', lng: '6.8694' },
      })

      exportButton.click()

      expect(createObjectURL).toHaveBeenCalledTimes(1)
      expect(clickSpy).toHaveBeenCalledTimes(1)
      expect(revokeObjectURL).toHaveBeenCalledWith('blob:test-export')
      expect(capturedDownload.endsWith('.json')).toBe(true)
      expect(capturedBlob).toBeDefined()

      const parsed = JSON.parse(await capturedBlob!.text()) as TripDocumentFile
      expect(parsed.title).toBe('Road trip Alpes')
      expect(parsed.version).toBe(1)
      expect(parsed.doc.type).toBe('doc')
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

  it('importe sans confirmation quand le document courant est vide', async () => {
    const confirm = vi.fn(() => false)
    const { editor, titleInput, fileInput, alert } = setup(confirm)

    const incoming: TripDocumentFile = {
      title: 'Importé',
      version: 1,
      doc: makeFullDoc(),
    }
    await selectFile(fileInput, createJsonFile('mon-voyage.json', serializeDocumentFile(incoming)))

    expect(confirm).not.toHaveBeenCalled()
    expect(alert.hidden).toBe(true)
    expect(titleInput.value).toBe('Importé')
    expect(canonicalize(editor.getJSON())).toEqual(canonicalize(incoming.doc))
  })

  it('demande confirmation avant de remplacer un document non vide et annule sans perte', async () => {
    const confirm = vi.fn(() => false)
    const { editor, titleInput, fileInput } = setup(confirm)

    titleInput.value = 'Brouillon'
    editor.commands.insertContent('Contenu en cours')
    const snapshot = structuredClone(editor.getJSON())

    const incoming: TripDocumentFile = {
      title: 'Autre',
      version: 1,
      doc: {
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Remplacement' }] }],
      },
    }
    await selectFile(fileInput, createJsonFile('autre.json', serializeDocumentFile(incoming)))

    expect(confirm).toHaveBeenCalledTimes(1)
    expect(titleInput.value).toBe('Brouillon')
    expect(editor.getJSON()).toEqual(snapshot)
  })

  it('remplace le titre et le contenu lorsque la confirmation est acceptée', async () => {
    const confirm = vi.fn(() => true)
    const { editor, titleInput, fileInput } = setup(confirm)

    titleInput.value = 'Brouillon'
    editor.commands.insertContent('Contenu en cours')

    const incoming: TripDocumentFile = {
      title: 'Remplacé',
      version: 1,
      doc: {
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Nouveau contenu' }] }],
      },
    }
    await selectFile(fileInput, createJsonFile('nouveau.json', serializeDocumentFile(incoming)))

    expect(confirm).toHaveBeenCalledTimes(1)
    expect(titleInput.value).toBe('Remplacé')
    expect(editor.getJSON()).toEqual(incoming.doc)
  })

  it('refuse un fichier invalide avec role="alert" sans modifier le document courant', async () => {
    const confirm = vi.fn(() => true)
    const { editor, titleInput, fileInput, alert } = setup(confirm)

    titleInput.value = 'Intact'
    editor.commands.insertContent('Ne pas perdre')
    const snapshot = structuredClone(editor.getJSON())

    await selectFile(
      fileInput,
      createJsonFile('invalide.json', JSON.stringify({ title: 'X', version: 2, doc: { type: 'doc', content: [] } })),
    )

    expect(confirm).not.toHaveBeenCalled()
    expect(alert.hidden).toBe(false)
    expect(alert.textContent?.trim().length).toBeGreaterThan(0)
    expect(titleInput.value).toBe('Intact')
    expect(editor.getJSON()).toEqual(snapshot)
  })
})
