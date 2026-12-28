import type { Content, JSONContent } from '@tiptap/core'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { serializeDocumentFile, type TripDocumentFile } from './document-file'
import { DOCUMENT_STORAGE_KEY, type DocumentStorage } from './document-storage'
import {
  createOpenDocument,
  DOCUMENT_SAVE_DEBOUNCE_MS,
  IMPORT_DOCUMENT_CONFIRM_MESSAGE,
  NEW_DOCUMENT_CONFIRM_MESSAGE,
  type DocumentChangeEvent,
  type OpenDocumentEditor,
} from './open-document'

const EMPTY_DOC: JSONContent = {
  type: 'doc',
  content: [{ type: 'paragraph' }],
}

const DOC_A: JSONContent = {
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Document A' }] }],
}

const DOC_B: JSONContent = {
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Document B' }] }],
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function createMemoryStorage(initial: Record<string, string> = {}) {
  const data = new Map<string, string>(Object.entries(initial))
  return {
    data,
    getItem: vi.fn((key: string) => data.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => {
      data.set(key, value)
    }),
    removeItem: vi.fn((key: string) => {
      data.delete(key)
    }),
  }
}

function savedPayload(title: string, doc: JSONContent): string {
  const file: TripDocumentFile = { title, version: 1, doc }
  return serializeDocumentFile(file)
}

function makeFile(raw: string, name = 'voyage.json') {
  return new File([raw], name, { type: 'application/json' })
}

function makeDeferredFile(raw: string, name = 'voyage.json') {
  let resolveText!: (value: string) => void
  let rejectText!: (reason?: unknown) => void
  const textPromise = new Promise<string>((resolve, reject) => {
    resolveText = resolve
    rejectText = reject
  })
  const file = new File([raw], name, { type: 'application/json' })
  Object.defineProperty(file, 'text', { value: () => textPromise })
  return {
    file,
    resolve: () => resolveText(raw),
    reject: (reason?: unknown) => rejectText(reason),
  }
}

interface FakeEditor extends OpenDocumentEditor {
  updateDocument(next: JSONContent): void
  emitBlur(): void
  currentDocument(): JSONContent
}

function createFakeEditor(initial: JSONContent = EMPTY_DOC): FakeEditor {
  let doc = clone(initial)
  const updateListeners = new Set<() => void>()
  const blurListeners = new Set<() => void>()

  const setContent = vi.fn<(content: Content, options?: { emitUpdate?: boolean }) => void>(
    (content, options) => {
      doc = content === '' ? clone(EMPTY_DOC) : clone(content as JSONContent)
      if (options?.emitUpdate !== false) {
        for (const listener of [...updateListeners]) listener()
      }
    },
  )
  const clearHistory = vi.fn<() => void>()

  return {
    getJSON: () => clone(doc),
    setContent,
    clearHistory,
    onUpdate: (listener) => {
      updateListeners.add(listener)
      return () => {
        updateListeners.delete(listener)
      }
    },
    onBlur: (listener) => {
      blurListeners.add(listener)
      return () => {
        blurListeners.delete(listener)
      }
    },
    updateDocument: (next) => {
      doc = clone(next)
      for (const listener of [...updateListeners]) listener()
    },
    emitBlur: () => {
      for (const listener of [...blurListeners]) listener()
    },
    currentDocument: () => clone(doc),
  }
}

function savedEntry(storage: ReturnType<typeof createMemoryStorage>): TripDocumentFile {
  return JSON.parse(storage.data.get(DOCUMENT_STORAGE_KEY)!) as TripDocumentFile
}

describe('Module de document ouvert', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('charge le titre, le document initial et l’avertissement éventuel depuis le stockage', () => {
    const storage = createMemoryStorage({
      [DOCUMENT_STORAGE_KEY]: savedPayload('Voyage initial', DOC_A),
    })
    const openDocument = createOpenDocument({ storage })

    expect(openDocument.getState()).toEqual({
      title: 'Voyage initial',
      importError: null,
      warning: null,
      documentGeneration: 0,
    })
    expect(openDocument.initialDocument).toEqual(DOC_A)
    expect(storage.setItem).not.toHaveBeenCalled()

    const invalidStorage = createMemoryStorage({
      [DOCUMENT_STORAGE_KEY]: '{ invalid',
    })
    const invalid = createOpenDocument({ storage: invalidStorage })
    expect(invalid.getState().warning).toMatch(/Impossible de restaurer la sauvegarde locale/i)
    expect(invalid.initialDocument).toBeNull()
  })

  it('importe un fichier avec un seul enregistrement, sans update éditeur, historique vidé et signal de remplacement', async () => {
    const storage = createMemoryStorage()
    const confirm = vi.fn(() => true)
    const openDocument = createOpenDocument({ storage, confirm })
    const editor = createFakeEditor()
    openDocument.attachEditor(editor)
    const changes: DocumentChangeEvent[] = []
    openDocument.subscribeDocumentChange((event) => changes.push(event))

    await openDocument.importFile(makeFile(savedPayload('Voyage importé', DOC_A)))

    expect(editor.setContent).toHaveBeenCalledWith(DOC_A, { emitUpdate: false })
    expect(editor.clearHistory).toHaveBeenCalledTimes(1)
    expect(storage.setItem).toHaveBeenCalledTimes(1)
    expect(savedEntry(storage)).toEqual({ title: 'Voyage importé', version: 1, doc: DOC_A })
    expect(openDocument.getState()).toEqual({
      title: 'Voyage importé',
      importError: null,
      warning: null,
      documentGeneration: 1,
    })
    expect(changes).toEqual([{ reason: 'replace', generation: 1 }])
    expect(confirm).not.toHaveBeenCalled()
  })

  it('Nouveau document respecte la confirmation dirty, vide l’historique et efface l’erreur d’import', async () => {
    const storage = createMemoryStorage({
      [DOCUMENT_STORAGE_KEY]: savedPayload('Travail en cours', DOC_A),
    })
    const confirm = vi.fn(() => false)
    const openDocument = createOpenDocument({ storage, confirm })
    const editor = createFakeEditor(DOC_A)
    openDocument.attachEditor(editor)
    const changes: DocumentChangeEvent[] = []
    openDocument.subscribeDocumentChange((event) => changes.push(event))

    await openDocument.importFile(makeFile('{ bad json'))
    expect(openDocument.getState().importError).toMatch(/JSON valide/i)
    expect(storage.setItem).not.toHaveBeenCalled()

    expect(openDocument.newDocument()).toBe(false)
    expect(confirm).toHaveBeenCalledWith(NEW_DOCUMENT_CONFIRM_MESSAGE)
    expect(editor.setContent).not.toHaveBeenCalled()
    expect(editor.clearHistory).not.toHaveBeenCalled()
    expect(storage.setItem).not.toHaveBeenCalled()
    expect(changes).toEqual([])

    confirm.mockReturnValueOnce(true)
    expect(openDocument.newDocument()).toBe(true)
    expect(confirm).toHaveBeenCalledTimes(2)
    expect(editor.setContent).toHaveBeenCalledWith('', { emitUpdate: false })
    expect(editor.clearHistory).toHaveBeenCalledTimes(1)
    expect(storage.setItem).toHaveBeenCalledTimes(1)
    expect(savedEntry(storage).title).toBe('')
    expect(openDocument.getState()).toEqual({
      title: '',
      importError: null,
      warning: null,
      documentGeneration: 1,
    })
    expect(changes).toEqual([{ reason: 'replace', generation: 1 }])
  })

  it('Import sur un document dirty demande confirmation et respecte le refus', async () => {
    const storage = createMemoryStorage({
      [DOCUMENT_STORAGE_KEY]: savedPayload('Travail', DOC_A),
    })
    const confirm = vi.fn(() => false)
    const openDocument = createOpenDocument({ storage, confirm })
    const editor = createFakeEditor(DOC_A)
    openDocument.attachEditor(editor)

    const payload = savedPayload('Import', DOC_B)
    await openDocument.importFile(makeFile(payload))
    expect(confirm).toHaveBeenCalledWith(IMPORT_DOCUMENT_CONFIRM_MESSAGE)
    expect(editor.setContent).not.toHaveBeenCalled()
    expect(storage.setItem).not.toHaveBeenCalled()
    expect(openDocument.getState().title).toBe('Travail')

    confirm.mockReturnValueOnce(true)
    await openDocument.importFile(makeFile(payload))
    expect(openDocument.getState().title).toBe('Import')
    expect(storage.setItem).toHaveBeenCalledTimes(1)
    expect(editor.currentDocument()).toEqual(DOC_B)
  })

  it('la dernière sélection d’import gagne et les résultats ou erreurs obsolètes sont ignorés', async () => {
    const storage = createMemoryStorage()
    const openDocument = createOpenDocument({ storage, confirm: () => true })
    const editor = createFakeEditor()
    openDocument.attachEditor(editor)

    const first = makeDeferredFile(savedPayload('Premier', DOC_A))
    const second = makeDeferredFile(savedPayload('Second', DOC_B))
    const firstImport = openDocument.importFile(first.file)
    const secondImport = openDocument.importFile(second.file)

    // Le fichier A se termine avant même que B soit prêt : B reste la sélection courante.
    first.resolve()
    await firstImport
    expect(openDocument.getState().title).toBe('')
    expect(editor.setContent).not.toHaveBeenCalled()
    expect(storage.setItem).not.toHaveBeenCalled()

    second.resolve()
    await secondImport
    expect(openDocument.getState().title).toBe('Second')
    expect(editor.currentDocument()).toEqual(DOC_B)
    expect(storage.setItem).toHaveBeenCalledTimes(1)
    expect(openDocument.getState().documentGeneration).toBe(1)

    // Une lecture plus ancienne qui échoue tardivement ne publie aucune erreur.
    const third = makeDeferredFile(savedPayload('Troisième', DOC_A))
    const fourth = makeDeferredFile(savedPayload('Quatrième', DOC_B))
    const thirdImport = openDocument.importFile(third.file)
    const fourthImport = openDocument.importFile(fourth.file)
    fourth.resolve()
    await fourthImport
    expect(openDocument.getState().title).toBe('Quatrième')

    third.reject(new Error('lecture impossible'))
    await thirdImport
    expect(openDocument.getState().title).toBe('Quatrième')
    expect(openDocument.getState().importError).toBeNull()
    expect(storage.setItem).toHaveBeenCalledTimes(2)
  })

  it('une erreur ou un JSON invalide obsolète n’écrase pas l’erreur courante', async () => {
    const storage = createMemoryStorage()
    const openDocument = createOpenDocument({ storage, confirm: () => true })
    const editor = createFakeEditor()
    openDocument.attachEditor(editor)

    const older = makeDeferredFile(savedPayload('Ancien', DOC_A))
    const newer = makeDeferredFile('{ bad json')
    const olderImport = openDocument.importFile(older.file)
    const newerImport = openDocument.importFile(newer.file)

    newer.resolve()
    await newerImport
    const currentError = openDocument.getState().importError
    expect(currentError).toMatch(/JSON valide/i)

    older.resolve()
    await olderImport
    expect(openDocument.getState().importError).toBe(currentError)
    expect(editor.setContent).not.toHaveBeenCalled()
  })

  it('Nouveau document invalide une lecture d’import en vol et son erreur tardive', async () => {
    const storage = createMemoryStorage()
    const openDocument = createOpenDocument({ storage, confirm: () => true })
    const editor = createFakeEditor()
    openDocument.attachEditor(editor)

    const resolving = makeDeferredFile(savedPayload('Ne doit pas revenir', DOC_A))
    const rejecting = makeDeferredFile(savedPayload('Erreur tardive', DOC_B))
    const resolvingImport = openDocument.importFile(resolving.file)
    const rejectingImport = openDocument.importFile(rejecting.file)

    expect(openDocument.newDocument()).toBe(true)
    const generation = openDocument.getState().documentGeneration
    expect(generation).toBe(1)
    expect(storage.setItem).toHaveBeenCalledTimes(1)

    resolving.resolve()
    await resolvingImport
    rejecting.reject(new Error('échec'))
    await rejectingImport

    expect(openDocument.getState().title).toBe('')
    expect(openDocument.getState().importError).toBeNull()
    expect(openDocument.getState().documentGeneration).toBe(generation)
    expect(storage.setItem).toHaveBeenCalledTimes(1)
  })

  it('regroupe la sauvegarde du contenu par debounce et émet un signal de modification', () => {
    vi.useFakeTimers()
    const storage = createMemoryStorage()
    const openDocument = createOpenDocument({ storage, debounceMs: DOCUMENT_SAVE_DEBOUNCE_MS })
    const editor = createFakeEditor()
    openDocument.attachEditor(editor)
    const changes: DocumentChangeEvent[] = []
    openDocument.subscribeDocumentChange((event) => changes.push(event))

    editor.updateDocument(DOC_A)
    expect(storage.setItem).not.toHaveBeenCalled()
    expect(changes).toEqual([{ reason: 'update', generation: 0 }])

    vi.advanceTimersByTime(200)
    editor.updateDocument(DOC_B)
    expect(changes).toHaveLength(2)

    vi.advanceTimersByTime(DOCUMENT_SAVE_DEBOUNCE_MS - 1)
    expect(storage.setItem).not.toHaveBeenCalled()

    vi.advanceTimersByTime(1)
    expect(storage.setItem).toHaveBeenCalledTimes(1)
    expect(savedEntry(storage)).toEqual({ title: '', version: 1, doc: DOC_B })
  })

  it('flush immédiat sur blur, pagehide, démontage et dispose, sans écriture si rien n’est en attente', () => {
    vi.useFakeTimers()
    const storage = createMemoryStorage()
    const openDocument = createOpenDocument({ storage })
    const editor = createFakeEditor()
    const detach = openDocument.attachEditor(editor)

    editor.emitBlur()
    window.dispatchEvent(new Event('pagehide'))
    detach()
    openDocument.dispose()
    expect(storage.setItem).not.toHaveBeenCalled()

    const openDocument2 = createOpenDocument({ storage })
    const editor2 = createFakeEditor()
    const detach2 = openDocument2.attachEditor(editor2)
    editor2.updateDocument(DOC_A)
    editor2.emitBlur()
    expect(storage.setItem).toHaveBeenCalledTimes(1)
    expect(savedEntry(storage).doc).toEqual(DOC_A)
    vi.advanceTimersByTime(1000)
    expect(storage.setItem).toHaveBeenCalledTimes(1)

    editor2.updateDocument(DOC_B)
    window.dispatchEvent(new Event('pagehide'))
    expect(storage.setItem).toHaveBeenCalledTimes(2)
    expect(savedEntry(storage).doc).toEqual(DOC_B)
    detach2()
    openDocument2.dispose()

    const openDocument3 = createOpenDocument({ storage })
    const editor3 = createFakeEditor()
    openDocument3.attachEditor(editor3)
    editor3.updateDocument(DOC_A)
    openDocument3.dispose()
    expect(storage.setItem).toHaveBeenCalledTimes(3)
    expect(savedEntry(storage).doc).toEqual(DOC_A)
    vi.advanceTimersByTime(1000)
    expect(storage.setItem).toHaveBeenCalledTimes(3)
  })

  it('le changement de titre est sauvegardé synchronément avec le contenu à jour et annule le debounce', () => {
    vi.useFakeTimers()
    const storage = createMemoryStorage()
    const openDocument = createOpenDocument({ storage })
    const editor = createFakeEditor()
    openDocument.attachEditor(editor)

    editor.updateDocument(DOC_A)
    expect(storage.setItem).not.toHaveBeenCalled()

    openDocument.setTitle('Titre synchronisé')
    expect(storage.setItem).toHaveBeenCalledTimes(1)
    expect(savedEntry(storage)).toEqual({
      title: 'Titre synchronisé',
      version: 1,
      doc: DOC_A,
    })
    expect(openDocument.getState().title).toBe('Titre synchronisé')

    vi.advanceTimersByTime(1000)
    expect(storage.setItem).toHaveBeenCalledTimes(1)
  })

  it('un remplacement explicite annule le debounce et n’écrit qu’une fois', () => {
    vi.useFakeTimers()
    const storage = createMemoryStorage()
    const openDocument = createOpenDocument({ storage })
    const editor = createFakeEditor()
    openDocument.attachEditor(editor)

    editor.updateDocument(DOC_A)
    openDocument.replace('Remplacé', DOC_B)
    expect(storage.setItem).toHaveBeenCalledTimes(1)
    expect(savedEntry(storage)).toEqual({ title: 'Remplacé', version: 1, doc: DOC_B })
    expect(editor.clearHistory).toHaveBeenCalledTimes(1)

    vi.advanceTimersByTime(1000)
    expect(storage.setItem).toHaveBeenCalledTimes(1)
  })

  it('un échec de stockage produit un avertissement non bloquant et l’export reste cohérent', () => {
    vi.useFakeTimers()
    const failingStorage: DocumentStorage = {
      getItem: () => null,
      setItem: () => {
        throw new DOMException('quota', 'QuotaExceededError')
      },
      removeItem: () => {},
    }
    const openDocument = createOpenDocument({ storage: failingStorage })
    const editor = createFakeEditor()
    openDocument.attachEditor(editor)

    openDocument.setTitle('Test quota')
    expect(openDocument.getState().title).toBe('Test quota')
    expect(openDocument.getState().warning).toMatch(/sauvegarde locale a échoué/i)

    editor.updateDocument(DOC_A)
    expect(() => openDocument.flush()).not.toThrow()
    expect(editor.currentDocument()).toEqual(DOC_A)
    expect(openDocument.exportSnapshot()).toEqual({
      title: 'Test quota',
      version: 1,
      doc: DOC_A,
    })
  })

  it('l’export expose un instantané cohérent du titre et du contenu courant', () => {
    const storage = createMemoryStorage()
    const openDocument = createOpenDocument({ storage })
    const editor = createFakeEditor()
    openDocument.attachEditor(editor)

    editor.updateDocument(DOC_A)
    expect(openDocument.exportSnapshot()).toEqual({
      title: '',
      version: 1,
      doc: DOC_A,
    })
  })
})
