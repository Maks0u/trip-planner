import type { Content, JSONContent } from '@tiptap/core'
import { useEditor } from '@tiptap/react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { DocumentBar } from './components/document-bar'
import { MapPane } from './components/map-pane'
import { SimpleEditor } from '@/components/tiptap-templates/simple/simple-editor'
import {
  DOCUMENT_FORMAT_VERSION,
  isDocumentDirty,
  parseDocumentFile,
} from './document-file'
import { downloadDocumentFile } from './document-download'
import { DocumentLifecycleContext } from './document-lifecycle-context'
import {
  getDefaultDocumentStorage,
  loadSavedDocument,
  saveDocument,
  type DocumentStorage,
} from './document-storage'
import { clearEditorHistory, createEditorExtensions } from './editor'
import { createGeocodingService, type GeocodingServiceOptions } from './geocoding'
import type { MapViewFactory } from './map-view'

export interface AppProps {
  storage?: DocumentStorage | null
  confirm?: (message: string) => boolean
  mapFactory?: MapViewFactory
  geocoding?: GeocodingServiceOptions
  styleUrl?: string
}

export function App(props: AppProps) {
  const [geocodingService] = useState(() => createGeocodingService(props.geocoding))

  const [fallbackStorage] = useState<DocumentStorage | null>(() =>
    props.storage === undefined ? getDefaultDocumentStorage() : null,
  )
  const storage = props.storage !== undefined ? props.storage : fallbackStorage
  const confirmFn = (message: string): boolean =>
    props.confirm ? props.confirm(message) : window.confirm(message)

  const [initialLoad] = useState(() => loadSavedDocument(storage))
  const initialValue = initialLoad.ok ? initialLoad.value : null

  const [title, setTitle] = useState(initialValue?.title ?? '')
  const titleRef = useRef(title)
  titleRef.current = title
  const [importError, setImportError] = useState<string | null>(null)
  const [warning, setWarning] = useState<string | null>(
    initialLoad.ok ? null : initialLoad.error,
  )
  const [documentGeneration, setDocumentGeneration] = useState(0)
  const mountedRef = useRef(true)

  const [extensions] = useState(() => createEditorExtensions())
  const [editorProps] = useState(() => ({
    attributes: {
      autocomplete: 'off',
      autocorrect: 'off',
      autocapitalize: 'off',
      'aria-label': 'Contenu du voyage',
      class: 'simple-editor',
    },
  }))

  const editor = useEditor({
    immediatelyRender: false,
    shouldRerenderOnTransaction: false,
    extensions,
    content: initialValue?.doc,
    editorProps,
  })

  const persist = (nextTitle: string, docJson?: JSONContent) => {
    if (!editor || editor.isDestroyed) return
    const result = saveDocument(storage, {
      title: nextTitle,
      version: DOCUMENT_FORMAT_VERSION,
      doc: docJson ?? editor.getJSON(),
    })
    setWarning(result.ok ? null : result.error)
  }
  const persistRef = useRef(persist)
  persistRef.current = persist

  useEffect(() => {
    mountedRef.current = true
    if (!editor) return
    const handleUpdate = () => {
      persistRef.current(titleRef.current, editor.getJSON())
    }
    editor.on('update', handleUpdate)
    return () => {
      editor.off('update', handleUpdate)
    }
  }, [editor])

  useEffect(() => {
    return () => {
      mountedRef.current = false
    }
  }, [])

  const handleTitleChange = (nextTitle: string) => {
    titleRef.current = nextTitle
    setTitle(nextTitle)
    persist(nextTitle, undefined)
  }

  const replaceDocument = (nextTitle: string, docContent: Content) => {
    if (!editor || editor.isDestroyed) return
    // Signale aux popovers POI de se fermer avant/pendant le remplacement.
    setDocumentGeneration((gen) => gen + 1)
    setImportError(null)
    titleRef.current = nextTitle
    setTitle(nextTitle)
    editor.commands.setContent(docContent)
    clearEditorHistory(editor)
    persist(nextTitle, editor.getJSON())
  }

  const handleNewDocument = () => {
    if (!editor || editor.isDestroyed) return
    if (isDocumentDirty(titleRef.current, editor.getJSON())) {
      const confirmed = confirmFn(
        'Le document actuel contient des modifications qui seront perdues. Créer un nouveau document vierge ?',
      )
      if (!confirmed) return
    }
    replaceDocument('', '')
  }

  const handleImportFile = (file: File) => {
    if (!editor || editor.isDestroyed) return
    void (async () => {
      let raw: string
      try {
        raw = await file.text()
      } catch {
        if (mountedRef.current) setImportError('Impossible de lire le fichier sélectionné.')
        return
      }
      if (!mountedRef.current || !editor || editor.isDestroyed) return

      const result = parseDocumentFile(raw)
      if (!result.ok) {
        setImportError(result.error)
        return
      }

      if (isDocumentDirty(titleRef.current, editor.getJSON())) {
        const confirmed = confirmFn(
          'Le document actuel contient des modifications qui seront remplacées par le fichier importé. Continuer ?',
        )
        if (!confirmed) return
      }

      replaceDocument(result.value.title, result.value.doc)
    })()
  }

  const handleExport = () => {
    if (!editor || editor.isDestroyed) return
    downloadDocumentFile({
      title,
      version: DOCUMENT_FORMAT_VERSION,
      doc: editor.getJSON(),
    })
  }

  const lifecycleValue = useMemo(
    () => ({ documentGeneration }),
    [documentGeneration],
  )

  return (
    <DocumentLifecycleContext.Provider value={lifecycleValue}>
      <main className="app-shell">
        <header className="document-banner" aria-label="Barre de document">
          <DocumentBar
            title={title}
            error={importError}
            warning={warning}
            onTitleChange={handleTitleChange}
            onNewDocument={handleNewDocument}
            onImportFile={handleImportFile}
            onExport={handleExport}
          />
        </header>

        <div className="workspace">
          <section className="editor-pane" aria-label="Éditeur du voyage">
            <SimpleEditor
              editor={editor}
              documentGeneration={documentGeneration}
              geocodingService={geocodingService}
            />
          </section>

          <MapPane
            editor={editor}
            styleUrl={props.styleUrl}
            mapFactory={props.mapFactory}
          />
        </div>
      </main>
    </DocumentLifecycleContext.Provider>
  )
}
