import type { Editor, JSONContent } from '@tiptap/core'
import { afterEach, describe, expect, it } from 'vitest'
import { createEditor } from './editor'

function typeText(editor: Editor, text: string) {
  for (const char of text) {
    const { from, to } = editor.state.selection
    let handled = false
    editor.view.someProp('handleTextInput', (handler) => {
      if (handler(editor.view, from, to, char, () => editor.state.tr.insertText(char, from, to))) {
        handled = true
        return true
      }
      return false
    })
    if (!handled) {
      editor.view.dispatch(editor.state.tr.insertText(char, from, to))
    }
  }
}

function pasteText(editor: Editor, text: string) {
  const tr = editor.state.tr.insertText(text).setMeta('paste', true).setMeta('uiEvent', 'paste')
  editor.view.dispatch(tr)
}

function getPoiNodes(doc: JSONContent) {
  const nodes: JSONContent[] = []
  const visit = (node: JSONContent) => {
    if (node.type === 'poi') nodes.push(node)
    node.content?.forEach(visit)
  }
  visit(doc)
  return nodes
}

describe('Saisie directe de POI en texte', () => {
  let editor: Editor | undefined

  afterEach(() => {
    editor?.destroy()
    editor = undefined
  })

  function setup() {
    const root = document.createElement('div')
    document.body.appendChild(root)
    editor = createEditor(root)
    return editor
  }

  it('reconnaît [libellé](geo:lat,lng) à la frappe et crée un POI', () => {
    const current = setup()
    typeText(current, 'Visite [Tour Eiffel](geo:48.8584,2.2945)')

    expect(getPoiNodes(current.getJSON())).toEqual([
      {
        type: 'poi',
        attrs: { label: 'Tour Eiffel', lat: '48.8584', lng: '2.2945' },
      },
    ])
    expect(current.getHTML()).toContain('data-type="poi"')
  })

  it('reconnaît un ou plusieurs POIs mélangés à du texte au collage', () => {
    const current = setup()
    pasteText(current, 'Départ [Paris](geo:48.8566,2.3522) puis [Lyon](geo:45.7640,4.8357) arrivée')

    const pois = getPoiNodes(current.getJSON())
    expect(pois.map((node) => node.attrs)).toEqual([
      { label: 'Paris', lat: '48.8566', lng: '2.3522' },
      { label: 'Lyon', lat: '45.7640', lng: '4.8357' },
    ])
  })

  it('conserve les coordonnées vides, non numériques ou hors limites sans validation', () => {
    const current = setup()
    typeText(current, '[Lieu](geo:,) ')
    typeText(current, '[Demi](geo:48.8,) ')
    typeText(current, '[Texte](geo:nord,est) ')
    typeText(current, '[Bornes](geo:120,200)')

    expect(getPoiNodes(current.getJSON()).map((node) => node.attrs)).toEqual([
      { label: 'Lieu', lat: '', lng: '' },
      { label: 'Demi', lat: '48.8', lng: '' },
      { label: 'Texte', lat: 'nord', lng: 'est' },
      { label: 'Bornes', lat: '120', lng: '200' },
    ])
  })

  it('laisse la syntaxe incomplète ou non reconnaissable en texte ordinaire', () => {
    const current = setup()
    typeText(current, '[Paris](geo:48.8) [Paris](48.8,2.3) [Paris](geo:48.8,2.3')
    expect(getPoiNodes(current.getJSON())).toHaveLength(0)
    expect(current.getText()).toBe('[Paris](geo:48.8) [Paris](48.8,2.3) [Paris](geo:48.8,2.3')
  })
})
