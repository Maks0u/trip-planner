import { Editor } from '@tiptap/core'
import { afterEach, describe, expect, it } from 'vitest'
import { createEditor, createEditorExtensions } from './editor'
import { insertPoiAtPosition } from './poi-transactions'

const editors: Editor[] = []

afterEach(() => {
  while (editors.length) editors.pop()!.destroy()
})

function makeEditor(content = '<p>AB</p>') {
  const element = document.createElement('div')
  document.body.appendChild(element)
  const editor = createEditor(element, content)
  editors.push(editor)
  return editor
}

describe('insertPoiAtPosition', () => {
  it('insère à la position mémorisée et place le curseur juste après le POI', () => {
    const editor = makeEditor('<p>AB</p>')
    expect(insertPoiAtPosition(editor, 2, { label: 'Paris', lat: '48.8', lng: '2.3' })).toBe(true)
    expect(editor.getHTML()).toContain('>Paris</span>B')
    expect(editor.state.selection.from).toBe(3)
    expect(editor.state.doc.nodeAt(2)?.attrs.label).toBe('Paris')
  })

  it('un seul undo retire le POI sans effacer le texte tapé juste avant', () => {
    const editor = makeEditor('')
    editor.commands.insertContent('Départ ')
    const position = editor.state.selection.from
    insertPoiAtPosition(editor, position, { label: 'Lyon', lat: '45', lng: '4' })

    expect(editor.state.doc.nodeAt(8)?.type.name).toBe('poi')
    expect(editor.commands.undo()).toBe(true)
    expect(editor.state.doc.textContent).toBe('Départ ')
    expect(editor.getHTML()).not.toContain('data-type="poi"')
  })

  it('fonctionne sur une instance TipTap générique en mémoire', () => {
    const element = document.createElement('div')
    const editor = new Editor({
      element,
      extensions: createEditorExtensions(),
      content: '<p>Fin</p>',
    })
    editors.push(editor)
    insertPoiAtPosition(editor, 4, { label: '', lat: '', lng: '' })
    expect(editor.state.doc.nodeAt(4)?.type.name).toBe('poi')
  })
})
