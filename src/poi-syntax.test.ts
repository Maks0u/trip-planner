import { generateHTML, type Editor, type JSONContent } from '@tiptap/core'
import { NodeSelection } from '@tiptap/pm/state'
import { afterEach, describe, expect, it } from 'vitest'
import { parseDocumentFile, serializeDocumentFile } from './document-file'
import { createEditor, createEditorExtensions } from './editor'
import { derivePoiFeatureCollection } from './map-data'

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

  it('conserve une syntaxe incomplète collée en texte ordinaire', () => {
    const current = setup()
    pasteText(current, 'Étape [Lyon](geo:45.76) puis [Marseille](geo:43.29,)')
    expect(getPoiNodes(current.getJSON()).map((node) => node.attrs)).toEqual([
      { label: 'Marseille', lat: '43.29', lng: '' },
    ])
    expect(current.getText()).toBe('Étape [Lyon](geo:45.76) puis ')
  })
})

describe('Nœud POI : schéma, HTML, chip et indépendance', () => {
  let editor: Editor | undefined

  afterEach(() => {
    editor?.destroy()
    editor = undefined
    document.body.innerHTML = ''
  })

  function setup(content?: JSONContent) {
    const root = document.createElement('div')
    document.body.appendChild(root)
    editor = createEditor(root, content ?? '')
    return editor
  }

  const docWith = (label: string, lat = '48.85', lng = '2.35'): JSONContent => ({
    type: 'doc',
    content: [
      {
        type: 'paragraph',
        content: [{ type: 'text', text: 'Voir ' }, { type: 'poi', attrs: { label, lat, lng } }, { type: 'text', text: ' !' }],
      },
    ],
  })

  it('expose la configuration et les attributs textuels attendus', () => {
    const current = setup()
    const type = current.schema.nodes.poi
    expect(type.isInline).toBe(true)
    expect(type.isAtom).toBe(true)
    expect(type.spec.group).toBe('inline')
    expect(type.spec.selectable).toBe(true)
    const attrs = type.create().attrs
    expect(attrs).toEqual({ label: '', lat: '', lng: '' })
    expect(type.spec.attrs).toBeDefined()
  })

  it('produit un HTML compact cohérent (libellé ou POI, title avec coordonnées) et fait un round-trip', () => {
    const current = setup(docWith('Paris'))
    const html = current.getHTML()
    expect(html).toContain('data-type="poi"')
    expect(html).toContain('data-label="Paris"')
    expect(html).toContain('data-lat="48.85"')
    expect(html).toContain('data-lng="2.35"')
    expect(html).toContain('contenteditable="false"')
    expect(html).toContain('title="48.85, 2.35"')
    expect(html).toMatch(/>Paris<\/span>/)
    expect(html).not.toContain('Paris (48.85')

    current.commands.setContent(generateHTML(docWith(''), createEditorExtensions()))
    expect(getPoiNodes(current.getJSON())[0]?.attrs).toEqual({ label: '', lat: '48.85', lng: '2.35' })
    expect(current.getHTML()).toMatch(/>POI<\/span>/)
  })

  it('rend les deux occurrences indépendantes et valides pour le JSON v1 et l’extraction carte', () => {
    const poi = { type: 'poi', attrs: { label: 'Lyon', lat: '45.764', lng: '4.8357' } }
    const current = setup({
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'A ' }, poi, { type: 'text', text: ' B ' }, poi] }],
    })
    // Position du premier POI (après "A ").
    current.view.dispatch(
      current.state.tr.setNodeMarkup(3, undefined, { label: 'Lyon modifié', lat: '45.76', lng: '4.83' }),
    )
    const pois = getPoiNodes(current.getJSON())
    expect(pois.map((n) => n.attrs?.label)).toEqual(['Lyon modifié', 'Lyon'])
    expect(current.getText()).toBe('A  B ')
    expect(parseDocumentFile(serializeDocumentFile({ title: '', version: 1, doc: current.getJSON() })).ok).toBe(true)
    expect(derivePoiFeatureCollection(current.getJSON()).features).toHaveLength(2)
  })

  it('permet la sélection de nœud ProseMirror via les commandes publiques', () => {
    const current = setup(docWith('Paris'))
    let pos = -1
    current.state.doc.descendants((node, nodePos) => {
      if (pos === -1 && node.type.name === 'poi') pos = nodePos
    })
    expect(current.commands.setNodeSelection(pos)).toBe(true)
    expect(current.state.selection).toBeInstanceOf(NodeSelection)
    expect(current.state.selection.from).toBe(pos)
  })
})
