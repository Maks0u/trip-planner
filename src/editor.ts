import { Editor } from '@tiptap/core'
import Document from '@tiptap/extension-document'
import Paragraph from '@tiptap/extension-paragraph'
import Text from '@tiptap/extension-text'

export function createEditor(element: HTMLElement): Editor {
  return new Editor({
    element,
    extensions: [Document, Paragraph, Text],
    content: '',
  })
}
