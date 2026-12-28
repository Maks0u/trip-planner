import type { Content, JSONContent } from '@tiptap/core'
import {
  DOCUMENT_FORMAT_VERSION,
  isDocumentDirty,
  parseDocumentFile,
  type TripDocumentFile,
} from './document-file'
import {
  loadSavedDocument,
  saveDocument,
  type DocumentStorage,
  type SaveDocumentResult,
} from './document-storage'

export const DOCUMENT_SAVE_DEBOUNCE_MS = 300

export const NEW_DOCUMENT_CONFIRM_MESSAGE =
  'Le document actuel contient des modifications qui seront perdues. Créer un nouveau document vierge ?'
export const IMPORT_DOCUMENT_CONFIRM_MESSAGE =
  'Le document actuel contient des modifications qui seront remplacées par le fichier importé. Continuer ?'

const EMPTY_DOCUMENT: JSONContent = {
  type: 'doc',
  content: [{ type: 'paragraph' }],
}

export interface OpenDocumentEditor {
  getJSON(): JSONContent
  setContent(content: Content, options?: { emitUpdate?: boolean }): void
  clearHistory(): void
  onUpdate(listener: () => void): () => void
  onBlur(listener: () => void): () => void
}

export interface OpenDocumentState {
  title: string
  importError: string | null
  warning: string | null
  documentGeneration: number
}

export interface DocumentChangeEvent {
  reason: 'update' | 'replace'
  generation: number
}

export interface DocumentChangeSignal {
  subscribe(listener: (event: DocumentChangeEvent) => void): () => void
}

export interface OpenDocumentOptions {
  storage: DocumentStorage | null
  confirm?: (message: string) => boolean
  debounceMs?: number
}

export interface OpenDocument {
  readonly initialDocument: JSONContent | null
  readonly changes: DocumentChangeSignal
  getState(): OpenDocumentState
  subscribe(listener: () => void): () => void
  subscribeDocumentChange(listener: (event: DocumentChangeEvent) => void): () => void
  attachEditor(editor: OpenDocumentEditor): () => void
  setTitle(title: string): void
  newDocument(): boolean
  importFile(file: File): Promise<void>
  replace(title: string, doc: Content): void
  exportSnapshot(): TripDocumentFile
  flush(): void
  dispose(): void
}

export function createOpenDocument(options: OpenDocumentOptions): OpenDocument {
  const { storage } = options
  const debounceMs = options.debounceMs ?? DOCUMENT_SAVE_DEBOUNCE_MS
  const confirm =
    options.confirm ??
    ((message: string) => {
      if (typeof window !== 'undefined' && typeof window.confirm === 'function') {
        return window.confirm(message)
      }
      return false
    })

  const initialLoad = loadSavedDocument(storage)
  const initialDocument = initialLoad.ok ? (initialLoad.value?.doc ?? null) : null

  let state: OpenDocumentState = {
    title: initialLoad.ok ? (initialLoad.value?.title ?? '') : '',
    importError: null,
    warning: initialLoad.ok ? null : initialLoad.error,
    documentGeneration: 0,
  }

  const stateListeners = new Set<() => void>()
  const changeListeners = new Set<(event: DocumentChangeEvent) => void>()

  let editor: OpenDocumentEditor | null = null
  let detachEditor: (() => void) | null = null
  let lastKnownDocument: JSONContent = initialDocument ?? EMPTY_DOCUMENT
  let pendingContentSave = false
  let saveTimer: ReturnType<typeof setTimeout> | null = null
  let suppressEditorEvents = false
  let disposed = false
  let requestId = 0

  const updateState = (patch: Partial<OpenDocumentState>) => {
    const next = { ...state, ...patch }
    if (
      next.title === state.title &&
      next.importError === state.importError &&
      next.warning === state.warning &&
      next.documentGeneration === state.documentGeneration
    ) {
      return
    }
    state = next
    for (const listener of [...stateListeners]) listener()
  }

  const emitChange = (event: DocumentChangeEvent) => {
    for (const listener of [...changeListeners]) listener(event)
  }

  const getCurrentDocument = (): JSONContent => {
    if (editor) {
      lastKnownDocument = editor.getJSON()
    }
    return lastKnownDocument
  }

  const applySaveResult = (result: SaveDocumentResult) => {
    const warning = result.ok ? null : result.error
    if (state.warning !== warning) {
      updateState({ warning })
    }
  }

  const cancelPendingSave = () => {
    if (saveTimer !== null) {
      clearTimeout(saveTimer)
      saveTimer = null
    }
    pendingContentSave = false
  }

  const flushPendingContent = () => {
    if (!pendingContentSave) return
    cancelPendingSave()
    const result = saveDocument(storage, {
      title: state.title,
      version: DOCUMENT_FORMAT_VERSION,
      doc: getCurrentDocument(),
    })
    applySaveResult(result)
  }

  const handleEditorUpdate = () => {
    if (disposed || suppressEditorEvents) return
    pendingContentSave = true
    if (saveTimer !== null) clearTimeout(saveTimer)
    saveTimer = setTimeout(() => {
      saveTimer = null
      flushPendingContent()
    }, debounceMs)
    emitChange({ reason: 'update', generation: state.documentGeneration })
  }

  const handleEditorBlur = () => {
    if (disposed) return
    flushPendingContent()
  }

  const attachEditor = (adapter: OpenDocumentEditor): (() => void) => {
    if (disposed) return () => {}
    detachEditor?.()

    editor = adapter
    lastKnownDocument = adapter.getJSON()
    const unsubscribeUpdate = adapter.onUpdate(handleEditorUpdate)
    const unsubscribeBlur = adapter.onBlur(handleEditorBlur)
    const handlePageHide = () => flushPendingContent()
    if (typeof window !== 'undefined') {
      window.addEventListener('pagehide', handlePageHide)
    }

    const detach = () => {
      if (editor !== adapter) return
      flushPendingContent()
      unsubscribeUpdate()
      unsubscribeBlur()
      if (typeof window !== 'undefined') {
        window.removeEventListener('pagehide', handlePageHide)
      }
      editor = null
      if (detachEditor === detach) detachEditor = null
    }
    detachEditor = detach
    return detach
  }

  const applyReplacement = (nextTitle: string, docContent: Content) => {
    if (disposed) return
    requestId += 1
    cancelPendingSave()

    let nextDocument: JSONContent
    if (editor) {
      suppressEditorEvents = true
      try {
        editor.setContent(docContent, { emitUpdate: false })
        editor.clearHistory()
      } finally {
        suppressEditorEvents = false
      }
      nextDocument = editor.getJSON()
    } else {
      nextDocument =
        typeof docContent === 'string' ? EMPTY_DOCUMENT : (docContent as JSONContent)
    }
    lastKnownDocument = nextDocument

    const result = saveDocument(storage, {
      title: nextTitle,
      version: DOCUMENT_FORMAT_VERSION,
      doc: nextDocument,
    })

    updateState({
      title: nextTitle,
      importError: null,
      warning: result.ok ? null : result.error,
      documentGeneration: state.documentGeneration + 1,
    })
    emitChange({ reason: 'replace', generation: state.documentGeneration })
  }

  const setTitle = (nextTitle: string) => {
    if (disposed) return
    cancelPendingSave()
    const doc = getCurrentDocument()
    const result = saveDocument(storage, {
      title: nextTitle,
      version: DOCUMENT_FORMAT_VERSION,
      doc,
    })
    updateState({
      title: nextTitle,
      warning: result.ok ? null : result.error,
    })
  }

  const newDocument = (): boolean => {
    if (disposed) return false
    if (isDocumentDirty(state.title, getCurrentDocument())) {
      if (!confirm(NEW_DOCUMENT_CONFIRM_MESSAGE)) return false
    }
    applyReplacement('', '')
    return true
  }

  const importFile = async (file: File): Promise<void> => {
    if (disposed) return
    const currentRequestId = ++requestId

    let raw: string
    try {
      raw = await file.text()
    } catch {
      if (disposed || currentRequestId !== requestId) return
      updateState({ importError: 'Impossible de lire le fichier sélectionné.' })
      return
    }
    if (disposed || currentRequestId !== requestId) return

    const result = parseDocumentFile(raw)
    if (disposed || currentRequestId !== requestId) return

    if (!result.ok) {
      updateState({ importError: result.error })
      return
    }

    if (isDocumentDirty(state.title, getCurrentDocument())) {
      if (!confirm(IMPORT_DOCUMENT_CONFIRM_MESSAGE)) return
    }
    if (disposed || currentRequestId !== requestId) return

    applyReplacement(result.value.title, result.value.doc)
  }

  const exportSnapshot = (): TripDocumentFile => ({
    title: state.title,
    version: DOCUMENT_FORMAT_VERSION,
    doc: getCurrentDocument(),
  })

  const subscribeDocumentChange = (
    listener: (event: DocumentChangeEvent) => void,
  ): (() => void) => {
    changeListeners.add(listener)
    return () => {
      changeListeners.delete(listener)
    }
  }

  const subscribe = (listener: () => void): (() => void) => {
    stateListeners.add(listener)
    return () => {
      stateListeners.delete(listener)
    }
  }

  const flush = () => {
    if (!disposed) flushPendingContent()
  }

  const dispose = () => {
    if (disposed) return
    flushPendingContent()
    detachEditor?.()
    disposed = true
    stateListeners.clear()
    changeListeners.clear()
  }

  const changes: DocumentChangeSignal = { subscribe: subscribeDocumentChange }

  return {
    initialDocument,
    changes,
    getState: () => state,
    subscribe,
    subscribeDocumentChange,
    attachEditor,
    setTitle,
    newDocument,
    importFile,
    replace: applyReplacement,
    exportSnapshot,
    flush,
    dispose,
  }
}
