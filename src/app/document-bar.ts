import type { Editor } from '@tiptap/core'
import {
  DOCUMENT_FORMAT_VERSION,
  isDocumentDirty,
  parseDocumentFile,
  serializeDocumentFile,
} from '../document-file'
import {
  saveDocument,
  type DocumentStorage,
  type LoadSavedDocumentResult,
} from '../document-storage'
import { createListenerRegistry } from '../event-listeners'
import type { MapView } from '../map-view'
import { createField } from './dom'

export interface DocumentBarOptions {
  editor: Editor
  mapView: MapView
  storage: DocumentStorage | null
  confirm: (message: string) => boolean
  initialLoad: LoadSavedDocumentResult
  onResetPoiForm: () => void
}

export interface DocumentBar {
  bar: HTMLElement
  error: HTMLElement
  warning: HTMLElement
  persist: () => void
  destroy: () => void
}

export function createDocumentBar({
  editor,
  mapView,
  storage,
  confirm,
  initialLoad,
  onResetPoiForm,
}: DocumentBarOptions): DocumentBar {
  const listeners = createListenerRegistry()

  const bar = document.createElement('div')
  bar.className = 'document-bar'

  const titleField = createField('title', 'Titre du document')
  titleField.wrapper.classList.add('document-title-field')
  titleField.input.placeholder = 'Sans titre'

  const newDocumentButton = document.createElement('button')
  newDocumentButton.type = 'button'
  newDocumentButton.className = 'btn'
  newDocumentButton.textContent = 'Nouveau document'

  const exportButton = document.createElement('button')
  exportButton.type = 'button'
  exportButton.className = 'btn'
  exportButton.textContent = 'Exporter'

  const importButton = document.createElement('button')
  importButton.type = 'button'
  importButton.className = 'btn'
  importButton.textContent = 'Importer'

  const fileInput = document.createElement('input')
  fileInput.type = 'file'
  fileInput.accept = '.json,application/json'
  fileInput.className = 'document-file-input'
  fileInput.hidden = true

  bar.append(titleField.wrapper, newDocumentButton, exportButton, importButton, fileInput)

  const error = document.createElement('p')
  error.className = 'document-error'
  error.setAttribute('role', 'alert')
  error.hidden = true

  const warning = document.createElement('p')
  warning.className = 'document-warning'
  warning.setAttribute('role', 'alert')
  warning.hidden = true

  let disposed = false

  const showDocumentWarning = (message: string) => {
    warning.textContent = message
    warning.hidden = false
  }

  const clearDocumentWarning = () => {
    warning.textContent = ''
    warning.hidden = true
  }

  const showDocumentError = (message: string) => {
    error.textContent = message
    error.hidden = false
  }

  const clearDocumentError = () => {
    error.textContent = ''
    error.hidden = true
  }

  if (!initialLoad.ok) {
    showDocumentWarning(initialLoad.error)
  } else if (initialLoad.value !== null) {
    titleField.input.value = initialLoad.value.title
  }

  const persistDocument = () => {
    const result = saveDocument(storage, {
      title: titleField.input.value,
      version: DOCUMENT_FORMAT_VERSION,
      doc: editor.getJSON(),
    })
    if (result.ok) {
      clearDocumentWarning()
    } else {
      showDocumentWarning(result.error)
    }
  }

  const handleTitleInput = () => {
    persistDocument()
  }

  const handleNewDocument = () => {
    if (isDocumentDirty(titleField.input.value, editor.getJSON())) {
      const confirmed = confirm(
        'Le document actuel contient des modifications qui seront perdues. Créer un nouveau document vierge ?',
      )
      if (!confirmed) {
        return
      }
    }

    onResetPoiForm()
    clearDocumentError()
    titleField.input.value = ''
    editor.commands.setContent('')
    persistDocument()
  }

  const handleExport = () => {
    clearDocumentError()
    const payload = serializeDocumentFile({
      title: titleField.input.value,
      version: DOCUMENT_FORMAT_VERSION,
      doc: editor.getJSON(),
    })
    const blob = new Blob([payload], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'document.json'
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
  }

  const handleImportClick = () => {
    fileInput.value = ''
    fileInput.click()
  }

  const handleFileChange = async () => {
    if (disposed) return

    const file = fileInput.files?.[0]
    if (!file) return

    let raw: string
    try {
      raw = await file.text()
    } catch {
      if (disposed) return
      showDocumentError('Impossible de lire le fichier sélectionné.')
      fileInput.value = ''
      return
    }

    if (disposed) return

    const result = parseDocumentFile(raw)
    if (!result.ok) {
      showDocumentError(result.error)
      fileInput.value = ''
      return
    }

    if (isDocumentDirty(titleField.input.value, editor.getJSON())) {
      const confirmed = confirm(
        'Le document actuel contient des modifications qui seront remplacées par le fichier importé. Continuer ?',
      )
      if (!confirmed) {
        fileInput.value = ''
        return
      }
    }

    onResetPoiForm()
    clearDocumentError()
    titleField.input.value = result.value.title
    editor.commands.setContent(result.value.doc)
    persistDocument()
    mapView.fitToPois()
    fileInput.value = ''
  }

  listeners.listen(titleField.input, 'input', handleTitleInput)
  listeners.listen(newDocumentButton, 'click', handleNewDocument)
  listeners.listen(exportButton, 'click', handleExport)
  listeners.listen(importButton, 'click', handleImportClick)
  listeners.listen(fileInput, 'change', handleFileChange)

  return {
    bar,
    error,
    warning,
    persist: persistDocument,
    destroy() {
      if (disposed) return
      disposed = true
      listeners.dispose()
    },
  }
}
