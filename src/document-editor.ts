import type { Editor } from '@tiptap/core'
import { clearEditorHistory } from './editor'
import type { OpenDocumentEditor } from './open-document'

export function createTiptapOpenDocumentEditor(editor: Editor): OpenDocumentEditor {
  return {
    getJSON: () => editor.getJSON(),
    setContent: (content, options) => {
      editor.commands.setContent(content, options)
    },
    clearHistory: () => clearEditorHistory(editor),
    onUpdate: (listener) => {
      editor.on('update', listener)
      return () => {
        editor.off('update', listener)
      }
    },
    onBlur: (listener) => {
      editor.on('blur', listener)
      return () => {
        editor.off('blur', listener)
      }
    },
  }
}
