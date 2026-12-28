import { useEditor } from '@tiptap/react'
import { lazy, Suspense, useEffect, useState, useSyncExternalStore } from 'react'
import { DocumentBar } from './components/document-bar'
import { SimpleEditor } from '@/components/tiptap-templates/simple/simple-editor'
import { downloadDocumentFile } from './document-download'
import { createTiptapOpenDocumentEditor } from './document-editor'
import { getDefaultDocumentStorage, type DocumentStorage } from './document-storage'
import { createEditorExtensions } from './editor'
import { createGeocodingService, type GeocodingServiceOptions } from './geocoding'
import type { MapViewFactory } from './map-view'
import { createOpenDocument } from './open-document'

const LazyMapPane = lazy(() => import('./components/map-pane'))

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

  const [openDocument] = useState(() =>
    createOpenDocument({
      storage,
      confirm: (message) =>
        props.confirm ? props.confirm(message) : window.confirm(message),
    }),
  )
  const documentState = useSyncExternalStore(
    openDocument.subscribe,
    openDocument.getState,
  )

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
    content: openDocument.initialDocument ?? undefined,
    editorProps,
  })

  useEffect(() => {
    if (!editor) return
    return openDocument.attachEditor(createTiptapOpenDocumentEditor(editor))
  }, [editor, openDocument])

  useEffect(() => {
    return () => {
      openDocument.dispose()
    }
  }, [openDocument])

  const handleExport = () => {
    downloadDocumentFile(openDocument.exportSnapshot())
  }

  return (
    <main className="app-shell">
      <header className="document-banner" aria-label="Barre de document">
        <DocumentBar
          title={documentState.title}
          error={documentState.importError}
          warning={documentState.warning}
          onTitleChange={openDocument.setTitle}
          onNewDocument={() => {
            openDocument.newDocument()
          }}
          onImportFile={(file) => {
            void openDocument.importFile(file)
          }}
          onExport={handleExport}
        />
      </header>

      <div className="workspace">
        <section className="editor-pane" aria-label="Éditeur du voyage">
          <SimpleEditor
            editor={editor}
            documentChanges={openDocument.changes}
            geocodingService={geocodingService}
          />
        </section>

        <Suspense
          fallback={
            <section className="map-pane" aria-label="Carte des POIs">
              <div className="map-placeholder" role="status">
                Chargement de la carte…
              </div>
            </section>
          }
        >
          <LazyMapPane
            editor={editor}
            documentChanges={openDocument.changes}
            styleUrl={props.styleUrl}
            mapFactory={props.mapFactory}
          />
        </Suspense>
      </div>
    </main>
  )
}
