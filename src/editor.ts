import { Editor, type Content } from '@tiptap/core'
import Bold from '@tiptap/extension-bold'
import Document from '@tiptap/extension-document'
import Heading from '@tiptap/extension-heading'
import Italic from '@tiptap/extension-italic'
import { BulletList, ListItem } from '@tiptap/extension-list'
import Paragraph from '@tiptap/extension-paragraph'
import Text from '@tiptap/extension-text'
import { UndoRedo } from '@tiptap/extensions'
import { PoiNode } from './poi'

const FlatListItem = ListItem.extend({
  content: 'paragraph',
})

export function createEditor(element: HTMLElement, content: Content = ''): Editor {
  return new Editor({
    element,
    extensions: [
      Document,
      Paragraph,
      Text,
      Heading.configure({ levels: [2, 3] }),
      Bold,
      Italic,
      BulletList,
      FlatListItem,
      UndoRedo,
      PoiNode,
    ],
    content,
  })
}
