import { useEditor } from '@tiptap/react'
import { SimpleEditor } from '@/components/tiptap-templates/simple/simple-editor'
import type { DocumentStorage } from './document-storage'
import { createEditorExtensions } from './editor'
import type { GeocodingServiceOptions } from './geocoding'
import type { MapViewFactory } from './map-view'

export interface AppProps {
  storage?: DocumentStorage | null
  confirm?: (message: string) => boolean
  mapFactory?: MapViewFactory
  geocoding?: GeocodingServiceOptions
  styleUrl?: string
}

export function App(props: AppProps) {
  // Les props d'injection seront consommées par les briques document, carte et POI
  // (tickets 03, 04 et 06). Elles sont dès maintenant le contrat public d'App.
  void props

  const editor = useEditor({
    immediatelyRender: false,
    extensions: createEditorExtensions(),
    editorProps: {
      attributes: {
        autocomplete: 'off',
        autocorrect: 'off',
        autocapitalize: 'off',
        'aria-label': 'Contenu du voyage',
        class: 'simple-editor',
      },
    },
  })

  return (
    <main className="app-shell">
      <header className="document-banner" aria-label="Barre de document" />

      <div className="workspace">
        <section className="editor-pane" aria-label="Éditeur du voyage">
          <SimpleEditor editor={editor} />
        </section>

        <section className="map-pane" aria-label="Carte des POIs">
          <div className="map-placeholder">Carte</div>
        </section>
      </div>
    </main>
  )
}
