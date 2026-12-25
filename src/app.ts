import type { Editor } from '@tiptap/core'
import { closeHistory } from '@tiptap/pm/history'
import {
  DOCUMENT_FORMAT_VERSION,
  isDocumentDirty,
  parseDocumentFile,
  serializeDocumentFile,
} from './document-file'
import {
  getDefaultDocumentStorage,
  loadSavedDocument,
  saveDocument,
  type DocumentStorage,
} from './document-storage'
import { createEditor } from './editor'
import { createGeocodingService, type GeocodingServiceOptions } from './geocoding'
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
  const toolbar = document.createElement('div')
  toolbar.className = 'toolbar'
  toolbar.setAttribute('role', 'toolbar')
  toolbar.setAttribute('aria-label', 'Mise en forme du document')

  const openButton = document.createElement('button')
  openButton.type = 'button'
  openButton.className = 'btn btn-primary'
  openButton.textContent = 'Insérer un POI'
  toolbar.appendChild(openButton)

  const toolbarActions: Array<{
    label: string
    run: () => void
  }> = [
    { label: 'Paragraphe', run: () => editor.chain().focus().setParagraph().run() },
    { label: 'Titre', run: () => editor.chain().focus().toggleHeading({ level: 2 }).run() },
    { label: 'Sous-titre', run: () => editor.chain().focus().toggleHeading({ level: 3 }).run() },
    { label: 'Gras', run: () => editor.chain().focus().toggleBold().run() },
    { label: 'Italique', run: () => editor.chain().focus().toggleItalic().run() },
    { label: 'Liste à puces', run: () => editor.chain().focus().toggleBulletList().run() },
    { label: 'Annuler', run: () => editor.chain().focus().undo().run() },
    { label: 'Rétablir', run: () => editor.chain().focus().redo().run() },
  ]

  const actionListeners: Array<{ button: HTMLButtonElement; handler: () => void }> = []
  for (const action of toolbarActions) {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'btn'
    button.textContent = action.label
    toolbar.appendChild(button)
    actionListeners.push({ button, handler: action.run })
  }

  const geocodingService = createGeocodingService(options.geocoding)

  const form = document.createElement('form')
  form.className = 'poi-form'
  form.hidden = true

  const searchSection = document.createElement('div')
  searchSection.className = 'poi-search'

  const searchRow = document.createElement('div')
  searchRow.className = 'poi-search-row'

  const searchField = createField('search', 'Rechercher un lieu', 'search')
  searchField.input.placeholder = 'Ex. Gare de Lyon'

  const searchButton = document.createElement('button')
  searchButton.type = 'button'
  searchButton.className = 'btn'
  searchButton.textContent = 'Rechercher'

  searchRow.append(searchField.wrapper, searchButton)

  const searchSettings = document.createElement('details')
  searchSettings.className = 'poi-search-settings'

  const searchSettingsSummary = document.createElement('summary')
  searchSettingsSummary.textContent = 'Paramètres du service de recherche'

  const geocodingUrlField = createField('geocodingUrl', 'URL du service de recherche', 'url')
  geocodingUrlField.input.value = geocodingService.getBaseUrl()

  searchSettings.append(searchSettingsSummary, geocodingUrlField.wrapper)

  const searchStatus = document.createElement('p')
  searchStatus.className = 'poi-search-status'
  searchStatus.setAttribute('role', 'status')
  searchStatus.setAttribute('aria-live', 'polite')
  searchStatus.hidden = true

  const searchResults = document.createElement('ul')
  searchResults.className = 'poi-search-results'
  searchResults.hidden = true

  const searchAttribution = document.createElement('p')
  searchAttribution.className = 'poi-search-attribution'
  searchAttribution.append('Données de recherche : © ')
  const osmLink = document.createElement('a')
  osmLink.href = 'https://www.openstreetmap.org/copyright'
  osmLink.target = '_blank'
  osmLink.rel = 'noopener noreferrer'
  osmLink.textContent = 'OpenStreetMap'
  searchAttribution.append(osmLink)

  searchSection.append(searchRow, searchSettings, searchStatus, searchResults, searchAttribution)

  const labelField = createField('label', 'Libellé')
  const latField = createField('lat', 'Latitude')
  const lngField = createField('lng', 'Longitude')

  const errorMessage = document.createElement('p')
  errorMessage.className = 'poi-form-error'
  errorMessage.setAttribute('role', 'alert')
  errorMessage.hidden = true

  const actions = document.createElement('div')
  actions.className = 'poi-form-actions'

  const submitButton = document.createElement('button')
  submitButton.type = 'submit'
  submitButton.className = 'btn btn-primary'
  submitButton.textContent = 'Insérer'

  const cancelButton = document.createElement('button')
  cancelButton.type = 'button'
  cancelButton.className = 'btn'
  cancelButton.textContent = 'Annuler'

  actions.append(submitButton, cancelButton)
  form.append(
    searchSection,
    labelField.wrapper,
    latField.wrapper,
    lngField.wrapper,
    errorMessage,
    actions,
  )

  const confirmFn = options.confirm ?? ((message: string) => window.confirm(message))
  const storage = options.storage === undefined ? getDefaultDocumentStorage() : options.storage

  const documentBar = document.createElement('div')
  documentBar.className = 'document-bar'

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

  documentBar.append(titleField.wrapper, newDocumentButton, exportButton, importButton, fileInput)

  const documentError = document.createElement('p')
  documentError.className = 'document-error'
  documentError.setAttribute('role', 'alert')
  documentError.hidden = true

  const documentWarning = document.createElement('p')
  documentWarning.className = 'document-warning'
  documentWarning.setAttribute('role', 'alert')
  documentWarning.hidden = true

  const editorContainer = document.createElement('div')
  editorContainer.className = 'editor-container'

  const editorPane = document.createElement('section')
  editorPane.className = 'editor-pane'
  editorPane.append(toolbar, documentBar, documentError, documentWarning, form, editorContainer)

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

  root.replaceChildren(workspace)

  const showDocumentWarning = (message: string) => {
    documentWarning.textContent = message
    documentWarning.hidden = false
  }

  const clearDocumentWarning = () => {
    documentWarning.textContent = ''
    documentWarning.hidden = true
  }

  const initialLoad = loadSavedDocument(storage)
  let initialContent: Parameters<typeof createEditor>[1] = ''
  if (!initialLoad.ok) {
    showDocumentWarning(initialLoad.error)
  } else if (initialLoad.value !== null) {
    titleField.input.value = initialLoad.value.title
    initialContent = initialLoad.value.doc
  }

  const editor = createEditor(editorContainer, initialContent)
  const mapView = createMapView(mapContainer, {
    ...options,
    onLoadError(message) {
      mapError.textContent = message
      mapError.hidden = false
      options.onLoadError?.(message)
    },
  })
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
  const handleEditorUpdate = () => {
    mapView.update(editor.getJSON())
    persistDocument()
  }
  editor.on('update', handleEditorUpdate)
  mapView.update(editor.getJSON(), { fit: true })
  let editingPos: number | null = null

  const showError = (message: string) => {
    errorMessage.textContent = message
    errorMessage.hidden = false
  }

  const clearError = () => {
    errorMessage.textContent = ''
    errorMessage.hidden = true
  }

  const showSearchStatus = (message: string, isError = false) => {
    searchStatus.textContent = message
    searchStatus.classList.toggle('poi-search-status-error', isError)
    searchStatus.hidden = false
  }

  const clearSearchUI = () => {
    searchStatus.textContent = ''
    searchStatus.classList.remove('poi-search-status-error')
    searchStatus.hidden = true
    searchResults.replaceChildren()
    searchResults.hidden = true
  }

  const handleGeocodingUrlChange = () => {
    geocodingService.setBaseUrl(geocodingUrlField.input.value)
  }

  const handleSearch = async () => {
    geocodingService.setBaseUrl(geocodingUrlField.input.value)
    searchResults.replaceChildren()
    searchResults.hidden = true
    showSearchStatus('Recherche en cours…')

    const outcome = await geocodingService.search(searchField.input.value)
    if (!outcome.ok) {
      showSearchStatus(outcome.message, true)
      return
    }

    if (outcome.results.length === 0) {
      showSearchStatus(
        'Aucun résultat trouvé. Vous pouvez modifier votre recherche ou saisir les coordonnées manuellement.',
      )
      return
    }

    searchStatus.textContent = ''
    searchStatus.hidden = true

    for (const result of outcome.results) {
      const item = document.createElement('li')
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'poi-search-result'
      button.textContent = result.displayName
      button.addEventListener('click', () => {
        labelField.input.value = result.displayName
        latField.input.value = result.lat
        lngField.input.value = result.lng
        labelField.input.focus()
      })
      item.appendChild(button)
      searchResults.appendChild(item)
    }
    searchResults.hidden = false
  }

  const resetFormFields = () => {
    const savedUrl = geocodingService.getBaseUrl()
    form.reset()
    geocodingUrlField.input.value = savedUrl
    clearSearchUI()
  }

  const handleOpen = () => {
    editingPos = null
    clearError()
    resetFormFields()
    submitButton.textContent = 'Insérer'
    form.hidden = false
    labelField.input.focus()
  }

  const handleEditorClick = (event: MouseEvent) => {
    const target = event.target instanceof Element ? event.target : null
    const chip = target?.closest('[data-type="poi"]')
    if (!chip) return

    const pos = findPoiPosition(editor, chip)
    if (pos === null) return

    const node = editor.state.doc.nodeAt(pos)
    if (!node || node.type.name !== 'poi') return

    editingPos = pos
    clearError()
    labelField.input.value = String(node.attrs.label ?? '')
    latField.input.value = String(node.attrs.lat ?? '')
    lngField.input.value = String(node.attrs.lng ?? '')
    submitButton.textContent = 'Enregistrer'
    form.hidden = false
    labelField.input.focus()
  }

  const handleCancel = () => {
    editingPos = null
    clearError()
    form.hidden = true
    resetFormFields()
    submitButton.textContent = 'Insérer'
    editor.commands.focus()
  }

  const handleSubmit = (event: Event) => {
    event.preventDefault()
    const attrs = {
      label: labelField.input.value,
      lat: latField.input.value,
      lng: lngField.input.value,
    }

    const errors = [
      validateCoordinate(attrs.lat, -90, 90, 'La latitude'),
      validateCoordinate(attrs.lng, -180, 180, 'La longitude'),
    ].filter((msg): msg is string => msg !== null)

    if (errors.length > 0) {
      showError(errors.join(' '))
      return
    }

    clearError()
    if (editingPos !== null) {
      const pos = editingPos
      const node = editor.state.doc.nodeAt(pos)
      if (node && node.type.name === 'poi') {
        editor
          .chain()
          .focus()
          .command(({ tr }) => {
            closeHistory(tr)
            tr.setNodeMarkup(pos, undefined, attrs)
            return true
          })
          .run()
      }
    } else {
      editor
        .chain()
        .focus()
        .command(({ tr }) => {
          closeHistory(tr)
          return true
        })
        .insertContent({ type: 'poi', attrs })
        .run()
    }

    editingPos = null
    submitButton.textContent = 'Insérer'
    resetFormFields()
    form.hidden = true
  }

  const showDocumentError = (message: string) => {
    documentError.textContent = message
    documentError.hidden = false
  }

  const clearDocumentError = () => {
    documentError.textContent = ''
    documentError.hidden = true
  }

  const handleTitleInput = () => {
    persistDocument()
  }

  const handleNewDocument = () => {
    if (isDocumentDirty(titleField.input.value, editor.getJSON())) {
      const confirmed = confirmFn(
        'Le document actuel contient des modifications qui seront perdues. Créer un nouveau document vierge ?',
      )
      if (!confirmed) {
        return
      }
    }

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
    const file = fileInput.files?.[0]
    if (!file) return

    let raw: string
    try {
      raw = await file.text()
    } catch {
      showDocumentError('Impossible de lire le fichier sélectionné.')
      fileInput.value = ''
      return
    }

    const result = parseDocumentFile(raw)
    if (!result.ok) {
      showDocumentError(result.error)
      fileInput.value = ''
      return
    }

    if (isDocumentDirty(titleField.input.value, editor.getJSON())) {
      const confirmed = confirmFn(
        'Le document actuel contient des modifications qui seront remplacées par le fichier importé. Continuer ?',
      )
      if (!confirmed) {
        fileInput.value = ''
        return
      }
    }

    clearDocumentError()
    titleField.input.value = result.value.title
    editor.commands.setContent(result.value.doc)
    persistDocument()
    mapView.fitToPois()
    fileInput.value = ''
  }

  const handleFitPois = () => {
    mapView.fitToPois()
  }

  for (const { button, handler } of actionListeners) {
    button.addEventListener('click', handler)
  }
  titleField.input.addEventListener('input', handleTitleInput)
  newDocumentButton.addEventListener('click', handleNewDocument)
  exportButton.addEventListener('click', handleExport)
  importButton.addEventListener('click', handleImportClick)
  fileInput.addEventListener('change', handleFileChange)
  openButton.addEventListener('click', handleOpen)
  searchButton.addEventListener('click', handleSearch)
  geocodingUrlField.input.addEventListener('change', handleGeocodingUrlChange)
  cancelButton.addEventListener('click', handleCancel)
  form.addEventListener('submit', handleSubmit)
  editorContainer.addEventListener('click', handleEditorClick)
  fitPoisButton.addEventListener('click', handleFitPois)

  return {
    editor,
    destroy() {
      for (const { button, handler } of actionListeners) {
        button.removeEventListener('click', handler)
      }
      titleField.input.removeEventListener('input', handleTitleInput)
      newDocumentButton.removeEventListener('click', handleNewDocument)
      exportButton.removeEventListener('click', handleExport)
      importButton.removeEventListener('click', handleImportClick)
      fileInput.removeEventListener('change', handleFileChange)
      openButton.removeEventListener('click', handleOpen)
      searchButton.removeEventListener('click', handleSearch)
      geocodingUrlField.input.removeEventListener('change', handleGeocodingUrlChange)
      cancelButton.removeEventListener('click', handleCancel)
      form.removeEventListener('submit', handleSubmit)
      editorContainer.removeEventListener('click', handleEditorClick)
      fitPoisButton.removeEventListener('click', handleFitPois)
      editor.off('update', handleEditorUpdate)
      mapView.destroy()
      editor.destroy()
      root.replaceChildren()
    },
  }
}

const NUMERIC_PATTERN = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i

function validateCoordinate(raw: string, min: number, max: number, label: string): string | null {
  const trimmed = raw.trim()
  if (trimmed === '' || !NUMERIC_PATTERN.test(trimmed)) {
    return null
  }
  const value = Number(trimmed)
  if (!Number.isFinite(value)) {
    return null
  }
  if (value < min || value > max) {
    const minText = min < 0 ? `−${Math.abs(min)}` : String(min)
    return `${label} doit être comprise entre ${minText} et ${max}.`
  }
  return null
}

function findPoiPosition(editor: Editor, chip: Element): number | null {
  let found: number | null = null
  editor.state.doc.descendants((node, pos) => {
    if (found !== null) return false
    if (node.type.name === 'poi' && editor.view.nodeDOM(pos) === chip) {
      found = pos
      return false
    }
    return true
  })
  return found
}

function createField(name: string, labelText: string, type = 'text') {
  const wrapper = document.createElement('label')
  wrapper.className = 'poi-field'

  const span = document.createElement('span')
  span.textContent = labelText

  const input = document.createElement('input')
  input.type = type
  input.name = name

  wrapper.append(span, input)
  return { wrapper, input }
}
