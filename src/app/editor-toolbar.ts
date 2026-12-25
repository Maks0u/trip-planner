import type { Editor } from '@tiptap/core'
import { createListenerRegistry } from '../event-listeners'

export interface EditorToolbarOptions {
  editor: Editor
  leadingElement?: HTMLElement
}

export interface EditorToolbar {
  element: HTMLElement
  destroy: () => void
}

export function createEditorToolbar({
  editor,
  leadingElement,
}: EditorToolbarOptions): EditorToolbar {
  const listeners = createListenerRegistry()
  const toolbar = document.createElement('div')
  toolbar.className = 'toolbar'
  toolbar.setAttribute('role', 'toolbar')
  toolbar.setAttribute('aria-label', 'Mise en forme du document')

  if (leadingElement) {
    toolbar.appendChild(leadingElement)
  }

  const actions: Array<{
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

  for (const action of actions) {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'btn'
    button.textContent = action.label
    toolbar.appendChild(button)
    listeners.listen(button, 'click', action.run)
  }

  return {
    element: toolbar,
    destroy() {
      listeners.dispose()
    },
  }
}
