import type { Editor } from '@tiptap/core'
import { createEditor } from './editor'

export interface MountedApp {
  editor: Editor
  destroy: () => void
}

export function mountApp(root: HTMLElement): MountedApp {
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

  for (const { button, handler } of actionListeners) {
    button.addEventListener('click', handler)
  }
  openButton.addEventListener('click', handleOpen)
  cancelButton.addEventListener('click', handleCancel)
  form.addEventListener('submit', handleSubmit)

  return {
    editor,
    destroy() {
      for (const { button, handler } of actionListeners) {
        button.removeEventListener('click', handler)
      }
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
