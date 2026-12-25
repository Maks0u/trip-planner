import type { Editor } from '@tiptap/core'
import { closeHistory } from '@tiptap/pm/history'
import { createEditor } from './editor'
import { createMapView, type MapViewOptions } from './map-view'

export interface MountedApp {
  editor: Editor
  destroy: () => void
}

export interface MountAppOptions extends MapViewOptions {}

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

  const form = document.createElement('form')
  form.className = 'poi-form'
  form.hidden = true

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
  form.append(labelField.wrapper, latField.wrapper, lngField.wrapper, errorMessage, actions)

  const editorContainer = document.createElement('div')
  editorContainer.className = 'editor-container'

  const editorPane = document.createElement('section')
  editorPane.className = 'editor-pane'
  editorPane.append(toolbar, form, editorContainer)

  const mapContainer = document.createElement('div')
  mapContainer.className = 'map-container'

  const mapPane = document.createElement('section')
  mapPane.className = 'map-pane'
  mapPane.setAttribute('aria-label', 'Carte des POIs')
  mapPane.appendChild(mapContainer)

  const workspace = document.createElement('div')
  workspace.className = 'workspace'
  workspace.append(editorPane, mapPane)

  root.replaceChildren(workspace)

  const editor = createEditor(editorContainer)
  const mapView = createMapView(mapContainer, options)
  const handleEditorUpdate = () => {
    mapView.update(editor.getJSON())
  }
  editor.on('update', handleEditorUpdate)
  mapView.update(editor.getJSON())
  let editingPos: number | null = null

  const showError = (message: string) => {
    errorMessage.textContent = message
    errorMessage.hidden = false
  }

  const clearError = () => {
    errorMessage.textContent = ''
    errorMessage.hidden = true
  }

  const handleOpen = () => {
    editingPos = null
    clearError()
    form.reset()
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
    form.reset()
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
    form.reset()
    form.hidden = true
  }

  for (const { button, handler } of actionListeners) {
    button.addEventListener('click', handler)
  }
  openButton.addEventListener('click', handleOpen)
  cancelButton.addEventListener('click', handleCancel)
  form.addEventListener('submit', handleSubmit)
  editorContainer.addEventListener('click', handleEditorClick)

  return {
    editor,
    destroy() {
      for (const { button, handler } of actionListeners) {
        button.removeEventListener('click', handler)
      }
      openButton.removeEventListener('click', handleOpen)
      cancelButton.removeEventListener('click', handleCancel)
      form.removeEventListener('submit', handleSubmit)
      editorContainer.removeEventListener('click', handleEditorClick)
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

function createField(name: string, labelText: string) {
  const wrapper = document.createElement('label')
  wrapper.className = 'poi-field'

  const span = document.createElement('span')
  span.textContent = labelText

  const input = document.createElement('input')
  input.type = 'text'
  input.name = name

  wrapper.append(span, input)
  return { wrapper, input }
}
