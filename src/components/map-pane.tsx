import type { Editor } from '@tiptap/core'
import { useEffect, useRef, useState } from 'react'
import {
  createMapView,
  type MapView,
  type MapViewFactory,
} from '../map-view'
import type { DocumentChangeSignal } from '../open-document'

export interface MapPaneProps {
  editor: Editor | null
  documentChanges?: DocumentChangeSignal
  styleUrl?: string
  mapFactory?: MapViewFactory
}

export function MapPane({
  editor,
  documentChanges,
  styleUrl,
  mapFactory,
}: MapPaneProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const viewRef = useRef<MapView | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [runtimeError, setRuntimeError] = useState<string | null>(null)

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    setLoadError(null)
    setRuntimeError(null)
    const view = createMapView(container, {
      styleUrl,
      mapFactory,
      onLoadError: (message) => setLoadError(message),
      onRuntimeError: (message) => setRuntimeError(message),
    })
    viewRef.current = view

    return () => {
      view.destroy()
      viewRef.current = null
    }
  }, [styleUrl, mapFactory])

  useEffect(() => {
    if (!editor) return
    viewRef.current?.update(editor.getJSON(), { fit: true })

    if (documentChanges) {
      return documentChanges.subscribe(() => {
        viewRef.current?.update(editor.getJSON())
      })
    }

    const handleUpdate = () => {
      viewRef.current?.update(editor.getJSON())
    }
    editor.on('update', handleUpdate)
    return () => {
      editor.off('update', handleUpdate)
    }
  }, [editor, documentChanges, styleUrl, mapFactory])

  return (
    <section className="map-pane" aria-label="Carte des POIs">
      <div className="map-toolbar">
        <button
          type="button"
          className="btn"
          onClick={() => viewRef.current?.fitToPois()}
        >
          Recadrer les POIs
        </button>
      </div>
      {loadError ? (
        <p className="map-error" role="alert">
          {loadError}
        </p>
      ) : null}
      {runtimeError ? (
        <p className="map-warning" role="status">
          {runtimeError}
        </p>
      ) : null}
      <div ref={containerRef} className="map-container" />
    </section>
  )
}

export default MapPane
