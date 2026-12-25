import type { Editor } from '@tiptap/core'
import { createDocumentBar } from './app/document-bar'
import { createEditorMapSync } from './app/editor-map-sync'
import { createEditorToolbar } from './app/editor-toolbar'
import { createPoiForm } from './app/poi-form'
import { createEditor } from './editor'
import { createGeocodingService, type GeocodingServiceOptions } from './geocoding'
import {
  getDefaultDocumentStorage,
  loadSavedDocument,
  type DocumentStorage,
} from './document-storage'
import { createMapView, type MapViewOptions } from './map-view'

export interface MountedApp {
  editor: Editor
  destroy: () => void
}

export interface MountAppOptions extends MapViewOptions {
  geocoding?: GeocodingServiceOptions
  confirm?: (message: string) => boolean
  storage?: DocumentStorage | null
}

export function mountApp(root: HTMLElement, options: MountAppOptions = {}): MountedApp {
  const editorContainer = document.createElement('div')
  editorContainer.className = 'editor-container'

  const editorPane = document.createElement('section')
  editorPane.className = 'editor-pane'
  editorPane.append(editorContainer)

  const mapToolbar = document.createElement('div')
  mapToolbar.className = 'map-toolbar'

  const fitPoisButton = document.createElement('button')
  fitPoisButton.type = 'button'
  fitPoisButton.className = 'btn'
  fitPoisButton.textContent = 'Recadrer les POIs'
  mapToolbar.appendChild(fitPoisButton)

  const mapContainer = document.createElement('div')
  mapContainer.className = 'map-container'

  const mapError = document.createElement('p')
  mapError.className = 'map-error'
  mapError.setAttribute('role', 'alert')
  mapError.hidden = true

  const mapPane = document.createElement('section')
  mapPane.className = 'map-pane'
  mapPane.setAttribute('aria-label', 'Carte des POIs')
  mapPane.append(mapToolbar, mapError, mapContainer)

  const workspace = document.createElement('div')
  workspace.className = 'workspace'
  workspace.append(editorPane, mapPane)

  const geocodingService = createGeocodingService(options.geocoding)
  const confirmFn = options.confirm ?? ((message: string) => window.confirm(message))
  const storage = options.storage === undefined ? getDefaultDocumentStorage() : options.storage

  root.replaceChildren(workspace)

  const initialLoad = loadSavedDocument(storage)
  const initialContent = initialLoad.ok ? (initialLoad.value?.doc ?? '') : ''

  const editor = createEditor(editorContainer, initialContent)
  const mapView = createMapView(mapContainer, {
    ...options,
    onLoadError(message) {
      mapError.textContent = message
      mapError.hidden = false
      options.onLoadError?.(message)
    },
  })

  const poiForm = createPoiForm({
    editor,
    editorContainer,
    geocodingService,
  })
  const toolbar = createEditorToolbar({
    editor,
    leadingElement: poiForm.openButton,
  })
  const documentBar = createDocumentBar({
    editor,
    mapView,
    storage,
    confirm: confirmFn,
    initialLoad,
    onResetPoiForm: poiForm.close,
  })

  editorPane.prepend(
    toolbar.element,
    documentBar.bar,
    documentBar.error,
    documentBar.warning,
    poiForm.form,
  )

  const editorMapSync = createEditorMapSync({
    editor,
    mapView,
    fitPoisButton,
    onUpdate: documentBar.persist,
  })

  let destroyed = false
  return {
    editor,
    destroy() {
      if (destroyed) return
      destroyed = true
      editorMapSync.destroy()
      documentBar.destroy()
      poiForm.destroy()
      toolbar.destroy()
      mapView.destroy()
      editor.destroy()
      root.replaceChildren()
    },
  }
}
