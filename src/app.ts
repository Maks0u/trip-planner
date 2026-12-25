import type { Editor } from '@tiptap/core'
import { createEditor } from './editor'

export interface MountedApp {
  editor: Editor
  destroy: () => void
}

export function mountApp(root: HTMLElement): MountedApp {
  const toolbar = document.createElement('div')
  toolbar.className = 'toolbar'

  const openButton = document.createElement('button')
  openButton.type = 'button'
  openButton.className = 'btn btn-primary'
  openButton.textContent = 'Insérer un POI'
  toolbar.appendChild(openButton)

  const form = document.createElement('form')
  form.className = 'poi-form'
  form.hidden = true

  const labelField = createField('label', 'Libellé')
  const latField = createField('lat', 'Latitude')
  const lngField = createField('lng', 'Longitude')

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
  form.append(labelField.wrapper, latField.wrapper, lngField.wrapper, actions)

  const editorContainer = document.createElement('div')
  editorContainer.className = 'editor-container'

  root.replaceChildren(toolbar, form, editorContainer)

  const editor = createEditor(editorContainer)

  const handleOpen = () => {
    form.reset()
    form.hidden = false
    labelField.input.focus()
  }

  const handleCancel = () => {
    form.hidden = true
    form.reset()
    editor.commands.focus()
  }

  const handleSubmit = (event: Event) => {
    event.preventDefault()
    const attrs = {
      label: labelField.input.value,
      lat: latField.input.value,
      lng: lngField.input.value,
    }
    editor.chain().focus().insertContent({ type: 'poi', attrs }).run()
    form.reset()
    form.hidden = true
  }

  openButton.addEventListener('click', handleOpen)
  cancelButton.addEventListener('click', handleCancel)
  form.addEventListener('submit', handleSubmit)

  return {
    editor,
    destroy() {
      openButton.removeEventListener('click', handleOpen)
      cancelButton.removeEventListener('click', handleCancel)
      form.removeEventListener('submit', handleSubmit)
      editor.destroy()
      root.replaceChildren()
    },
  }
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
