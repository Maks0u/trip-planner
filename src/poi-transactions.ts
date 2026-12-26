import type { Editor } from '@tiptap/core'
import { closeHistory } from '@tiptap/pm/history'
import { NodeSelection, TextSelection } from '@tiptap/pm/state'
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

/**
 * Met à jour uniquement les attributs du nœud POI situé à `position`,
 * isole l'entrée d'historique et laisse la chip sélectionnée et l'éditeur focalisé.
 */
export function updatePoiAtPosition(
  editor: Editor,
  position: number,
  attrs: PoiAttrs,
): boolean {
  const poiType = editor.schema.nodes.poi
  if (editor.isDestroyed || !poiType) return false

  const node = editor.state.doc.nodeAt(position)
  if (!node || node.type !== poiType) return false

  const tr = editor.state.tr
  closeHistory(tr)
  tr.setNodeMarkup(position, undefined, {
    ...node.attrs,
    label: attrs.label,
    lat: attrs.lat,
    lng: attrs.lng,
  })
  tr.setSelection(NodeSelection.create(tr.doc, position))
  editor.view.dispatch(tr)

  if (!editor.isDestroyed) {
    editor.view.dispatch(closeHistory(editor.state.tr))
    editor.view.focus()
  }
  return true
}

/**
 * Supprime le nœud POI situé à `position` dans une entrée d'historique isolée,
 * puis place le curseur à la position de suppression avec le focus dans l'éditeur.
 */
export function deletePoiAtPosition(editor: Editor, position: number): boolean {
  const poiType = editor.schema.nodes.poi
  if (editor.isDestroyed || !poiType) return false

  const node = editor.state.doc.nodeAt(position)
  if (!node || node.type !== poiType) return false

  const tr = editor.state.tr
  closeHistory(tr)
  tr.delete(position, position + node.nodeSize)
  const cursorPos = Math.min(position, tr.doc.content.size)
  tr.setSelection(TextSelection.near(tr.doc.resolve(cursorPos)))
  editor.view.dispatch(tr)

  if (!editor.isDestroyed) {
    editor.view.dispatch(closeHistory(editor.state.tr))
    editor.view.focus()
  }
  return true
}
