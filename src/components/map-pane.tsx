import type { Editor } from '@tiptap/core'
import { useEffect, useRef, useState } from 'react'
import {
  createMapView,
  type MapView,
  type MapViewFactory,
} from '../map-view'

export interface MapPaneProps {
  editor: Editor | null
  styleUrl?: string
  mapFactory?: MapViewFactory
}

export function MapPane({ editor, styleUrl, mapFactory }: MapPaneProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const viewRef = useRef<MapView | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    setError(null)
    const view = createMapView(container, {
      styleUrl,
      mapFactory,
      onLoadError: (message) => setError(message),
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

    const handleUpdate = () => {
      viewRef.current?.update(editor.getJSON())
    }
    editor.on('update', handleUpdate)
    return () => {
      editor.off('update', handleUpdate)
    }
  }, [editor, styleUrl, mapFactory])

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
      {error ? (
        <p className="map-error" role="alert">
          {error}
        </p>
      ) : null}
      <div ref={containerRef} className="map-container" />
    </section>
  )
}
