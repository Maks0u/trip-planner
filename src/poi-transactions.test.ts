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

describe('updatePoiAtPosition et deletePoiAtPosition', () => {
  it('met à jour uniquement le nœud visé avec undo isolé, NodeSelection et focus', async () => {
    const { updatePoiAtPosition } = await import('./poi-transactions')
    const { NodeSelection } = await import('@tiptap/pm/state')
    const editor = makeEditor('<p>AB</p>')
    insertPoi(editor, 2, { label: 'Paris', lat: '48', lng: '2' })
    insertPoi(editor, 4, { label: 'Paris', lat: '48', lng: '2' })
    editor.commands.setTextSelection(1)
    editor.commands.insertContent('Avant ')
    const targetPos = 8
    expect(editor.state.doc.nodeAt(targetPos)?.attrs.label).toBe('Paris')

    expect(updatePoiAtPosition(editor, targetPos, { label: 'Lyon', lat: '45', lng: '4' })).toBe(true)
    expect(editor.state.doc.nodeAt(targetPos)?.attrs).toMatchObject({ label: 'Lyon', lat: '45' })
    expect(editor.state.doc.nodeAt(targetPos + 2)?.attrs.label).toBe('Paris')
    expect(editor.state.selection).toBeInstanceOf(NodeSelection)
    expect(editor.view.hasFocus()).toBe(true)

    expect(editor.commands.undo()).toBe(true)
    expect(editor.state.doc.nodeAt(targetPos)?.attrs.label).toBe('Paris')
    expect(editor.state.doc.textContent).toBe('Avant AB')
  })

  it('supprime le nœud sans effacer le texte au undo et place un curseur texte', async () => {
    const { deletePoiAtPosition } = await import('./poi-transactions')
    const { NodeSelection } = await import('@tiptap/pm/state')
    const editor = makeEditor('<p>AB</p>')
    insertPoi(editor, 2, { label: 'Paris', lat: '48', lng: '2' })
    editor.commands.setTextSelection(1)
    editor.commands.insertContent('X')
    expect(editor.state.doc.textContent).toBe('XAB')

    expect(deletePoiAtPosition(editor, 3)).toBe(true)
    expect(editor.state.doc.textContent).toBe('XAB')
    expect(editor.getHTML()).not.toContain('data-type="poi"')
    expect(editor.state.selection).not.toBeInstanceOf(NodeSelection)
    expect(editor.view.hasFocus()).toBe(true)
    expect(editor.commands.undo()).toBe(true)
    expect(editor.state.doc.nodeAt(3)?.type.name).toBe('poi')
  })
})

function insertPoi(editor: Editor, pos: number, attrs: { label: string; lat: string; lng: string }) {
  editor.view.dispatch(editor.state.tr.insert(pos, editor.schema.nodes.poi.create(attrs)))
}
