import { Editor, type AnyExtension, type Content } from '@tiptap/core'
import Bold from '@tiptap/extension-bold'
import Document from '@tiptap/extension-document'
import Heading from '@tiptap/extension-heading'
import Italic from '@tiptap/extension-italic'
import { BulletList, ListItem } from '@tiptap/extension-list'
import Paragraph from '@tiptap/extension-paragraph'
import Text from '@tiptap/extension-text'
import { UndoRedo } from '@tiptap/extensions'
import { EditorState } from '@tiptap/pm/state'
import { PoiNode } from './poi'

export const FlatListItem = ListItem.extend({
  content: 'paragraph',

  addCommands() {
    return {
      ...this.parent?.(),
      // La commande native calcule une transformation avant de valider la forme
      // du nœud : la neutraliser évite toute tentative de sous-liste ou erreur de schéma.
      sinkListItem: () => () => false,
    }
  },

  addKeyboardShortcuts() {
    return {
      ...this.parent?.(),
      Tab: () => false,
    }
  },
})

export function createEditorExtensions(): AnyExtension[] {
  return [
    Document,
    Paragraph,
    Text,
    Heading.configure({ levels: [1, 2, 3, 4, 5, 6] }),
    Bold,
    Italic,
    BulletList,
    FlatListItem,
    UndoRedo,
    PoiNode,
  ]
}

export function createEditor(element: HTMLElement, content: Content = ''): Editor {
  return new Editor({
    element,
    extensions: createEditorExtensions(),
    content,
  })
}

/**
 * Vide explicitement l'historique undo/redo ProseMirror (clearHistory) sans
 * modifier le document courant, puis notifie TipTap pour rafraîchir l'UI.
 */
export function clearEditorHistory(editor: Editor): void {
  const { state, view } = editor
  if (editor.isDestroyed) return
  const freshState = EditorState.create({
    schema: state.schema,
    doc: state.doc,
    selection: state.selection,
    storedMarks: state.storedMarks,
    plugins: state.plugins,
  })
  view.updateState(freshState)
  view.dispatch(freshState.tr.setMeta('addToHistory', false))
}
