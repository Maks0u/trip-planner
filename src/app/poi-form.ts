import type { Editor } from '@tiptap/core'
import { closeHistory } from '@tiptap/pm/history'
import {
  LATITUDE_MAX,
  LATITUDE_MIN,
  LONGITUDE_MAX,
  LONGITUDE_MIN,
  validateCoordinate,
} from '../coordinates'
import type { GeocodingResult, GeocodingService } from '../geocoding'
import { createListenerRegistry } from '../event-listeners'
import type { PoiAttrs } from '../poi'
import { createField } from './dom'

export interface PoiFormOptions {
  editor: Editor
  editorContainer: HTMLElement
  geocodingService: GeocodingService
}

export interface PoiForm {
  openButton: HTMLButtonElement
  form: HTMLFormElement
  close: () => void
  destroy: () => void
}

export function createPoiForm({
  editor,
  editorContainer,
  geocodingService,
}: PoiFormOptions): PoiForm {
  const listeners = createListenerRegistry()

  const openButton = document.createElement('button')
  openButton.type = 'button'
  openButton.className = 'btn btn-primary'
  openButton.textContent = 'Insérer un POI'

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
  searchAttribution.append(osmLink, ' — licence ODbL')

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

  let editingPos: number | null = null
  let searchGeneration = 0
  let disposed = false
  const resultsByButton = new Map<HTMLButtonElement, GeocodingResult>()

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
    searchGeneration += 1
    searchStatus.textContent = ''
    searchStatus.classList.remove('poi-search-status-error')
    searchStatus.hidden = true
    searchResults.replaceChildren()
    searchResults.hidden = true
    resultsByButton.clear()
  }

  const handleGeocodingUrlChange = () => {
    geocodingService.setBaseUrl(geocodingUrlField.input.value)
    clearSearchUI()
  }

  const handleSearch = async () => {
    if (disposed) return

    const generation = ++searchGeneration
    geocodingService.setBaseUrl(geocodingUrlField.input.value)
    searchResults.replaceChildren()
    resultsByButton.clear()
    searchResults.hidden = true
    showSearchStatus('Recherche en cours…')

    const outcome = await geocodingService.search(searchField.input.value)
    if (disposed || generation !== searchGeneration) {
      return
    }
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
      resultsByButton.set(button, result)
      item.appendChild(button)
      searchResults.appendChild(item)
    }
    searchResults.hidden = false
  }

  const handleSearchKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Enter') {
      event.preventDefault()
    }
  }

  const handleSearchResultClick = (event: MouseEvent) => {
    const target = event.target instanceof Element ? event.target : null
    const button = target?.closest<HTMLButtonElement>('.poi-search-result')
    if (!button || !searchResults.contains(button)) return

    const result = resultsByButton.get(button)
    if (!result) return

    labelField.input.value = result.displayName
    latField.input.value = result.lat
    lngField.input.value = result.lng
    labelField.input.focus()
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
    clearSearchUI()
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
    const attrs: PoiAttrs = {
      label: labelField.input.value,
      lat: latField.input.value,
      lng: lngField.input.value,
    }

    const errors = [
      validateCoordinate(attrs.lat, LATITUDE_MIN, LATITUDE_MAX, 'La latitude'),
      validateCoordinate(attrs.lng, LONGITUDE_MIN, LONGITUDE_MAX, 'La longitude'),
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

  listeners.listen(openButton, 'click', handleOpen)
  listeners.listen(searchButton, 'click', handleSearch)
  listeners.listen(searchField.input, 'keydown', handleSearchKeyDown)
  listeners.listen(geocodingUrlField.input, 'input', handleGeocodingUrlChange)
  listeners.listen(geocodingUrlField.input, 'change', handleGeocodingUrlChange)
  listeners.listen(cancelButton, 'click', handleCancel)
  listeners.listen(form, 'submit', handleSubmit)
  listeners.listen(editorContainer, 'click', handleEditorClick)
  listeners.listen(searchResults, 'click', handleSearchResultClick)

  return {
    openButton,
    form,
    close: handleCancel,
    destroy() {
      if (disposed) return
      disposed = true
      searchGeneration += 1
      editingPos = null
      resultsByButton.clear()
      listeners.dispose()
    },
  }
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
