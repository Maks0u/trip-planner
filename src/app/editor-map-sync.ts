import type { Editor } from '@tiptap/core'
import { createListenerRegistry } from '../event-listeners'
import type { MapView } from '../map-view'

export interface EditorMapSyncOptions {
  editor: Editor
  mapView: MapView
  fitPoisButton: HTMLButtonElement
  onUpdate: () => void
}

export interface EditorMapSync {
  destroy: () => void
}

export function createEditorMapSync({
  editor,
  mapView,
  fitPoisButton,
  onUpdate,
}: EditorMapSyncOptions): EditorMapSync {
  const listeners = createListenerRegistry()

  const handleEditorUpdate = () => {
    mapView.update(editor.getJSON())
    onUpdate()
  }
  const handleFitPois = () => {
    mapView.fitToPois()
  }

  listeners.listen(editor, 'update', handleEditorUpdate)
  mapView.update(editor.getJSON(), { fit: true })
  listeners.listen(fitPoisButton, 'click', handleFitPois)

  return {
    destroy() {
      listeners.dispose()
    },
  }
}
