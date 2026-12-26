import type { Editor } from '@tiptap/core'
import { closeHistory } from '@tiptap/pm/history'
import { TextSelection } from '@tiptap/pm/state'
import type { PoiAttrs } from './poi'

/**
 * Insère un POI à la position mémorisée, place le curseur juste après le nœud
 * et isole l'entrée d'historique du texte saisi avant et après l'insertion.
 */
export function insertPoiAtPosition(
  editor: Editor,
  position: number,
  attrs: PoiAttrs,
): boolean {
  const poiType = editor.schema.nodes.poi
  if (editor.isDestroyed || !poiType) return false

  const pos = Math.max(0, Math.min(position, editor.state.doc.content.size))
  const cursorPos = pos + poiType.create(attrs).nodeSize
  const tr = editor.state.tr
  closeHistory(tr)
  tr.insert(pos, poiType.create(attrs))
  tr.setSelection(TextSelection.create(tr.doc, cursorPos))
  editor.view.dispatch(tr)

  // Ferme aussi le groupe côté saisie suivante : le POI reste une entrée isolée.
  if (!editor.isDestroyed) {
    editor.view.dispatch(closeHistory(editor.state.tr))
    editor.view.focus()
  }
  return true
}
