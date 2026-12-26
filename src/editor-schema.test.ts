import { Editor, type JSONContent } from '@tiptap/core'
import { afterEach, describe, expect, it } from 'vitest'
import { parseDocumentFile, serializeDocumentFile } from './document-file'
import { createEditorExtensions } from './editor'

function makeEditor(content?: JSONContent) {
  const element = document.createElement('div')
  document.body.appendChild(element)
  const editor = new Editor({
    element,
    extensions: createEditorExtensions(),
    content,
  })
  return editor
}

function containsNestedList(node: JSONContent): boolean {
  if (node.type === 'listItem') {
    const hasListChild = node.content?.some((child) => child.type?.includes('List'))
    if (hasListChild || node.content?.length !== 1 || node.content[0]?.type !== 'paragraph') {
      return true
    }
  }
  return node.content?.some(containsNestedList) ?? false
}

describe('Schéma TipTap et contrat JSON v1', () => {
  let editor: Editor | undefined

  afterEach(() => {
    editor?.destroy()
    editor = undefined
  })

  it('n’enregistre que la liste blanche du validateur v1', () => {
    editor = makeEditor()
    expect(Object.keys(editor.schema.nodes).sort()).toEqual([
      'bulletList',
      'doc',
      'heading',
      'listItem',
      'paragraph',
      'poi',
      'text',
    ])
    expect(Object.keys(editor.schema.marks).sort()).toEqual(['bold', 'italic'])
    expect(editor.schema.nodes.listItem.spec.content).toBe('paragraph')
    expect(editor.schema.nodes.heading.spec.content).toBeDefined()
  })

  it('produit des documents H1–H6, gras, italique, puces et POI acceptés par le parseur JSON', () => {
    editor = makeEditor()
    for (const level of [1, 2, 3, 4, 5, 6] as const) {
      editor.chain().setHeading({ level }).insertContent(`Titre ${level}`).run()
      editor.commands.setParagraph()
    }
    editor.commands.toggleBold()
    editor.commands.insertContent('gras')
    editor.commands.toggleBold()
    editor.commands.toggleItalic()
    editor.commands.insertContent('italique')
    editor.commands.toggleItalic()
    editor.commands.toggleBulletList()
    editor.commands.insertContent('Étape')
    editor.commands.insertContent({
      type: 'poi',
      attrs: { label: 'Lyon', lat: '45.76', lng: '4.83' },
    })

    const parsed = parseDocumentFile(
      serializeDocumentFile({ title: 'Voyage', version: 1, doc: editor.getJSON() }),
    )
    expect(parsed.ok).toBe(true)
  })

  it('interdit l’imbrication des listes via commandes, schéma et Tab, tout en créant une puce sur Entrée', () => {
    editor = makeEditor({
      type: 'doc',
      content: [
        {
          type: 'bulletList',
          content: [
            { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Un' }] }] },
          ],
        },
      ],
    })
    editor.commands.focus('end')
    expect(editor.commands.sinkListItem('listItem')).toBe(false)

    editor.view.dom.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }),
    )
    expect(containsNestedList(editor.getJSON())).toBe(false)

    editor.commands.splitListItem('listItem')
    editor.commands.insertContent('Deux')
    const list = editor.getJSON().content?.[0]
    expect(list?.content).toHaveLength(2)
    expect(containsNestedList(editor.getJSON())).toBe(false)

    const before = editor.getJSON()
    expect(() =>
      editor!.commands.insertContent({
        type: 'listItem',
        content: [
          { type: 'paragraph', content: [{ type: 'text', text: 'x' }] },
          { type: 'bulletList', content: [{ type: 'listItem', content: [{ type: 'paragraph' }] }] },
        ],
      }),
    ).toThrow()
    expect(editor.getJSON()).toEqual(before)
  })

  it('active les raccourcis natifs H1–H6 et gras/italique', () => {
    editor = makeEditor()
    editor.commands.focus()
    for (const level of [1, 2, 3, 4, 5, 6]) {
      editor.view.dom.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: String(level),
          ctrlKey: true,
          altKey: true,
          bubbles: true,
          cancelable: true,
        }),
      )
      expect(editor.isActive('heading', { level })).toBe(true)
      editor.commands.setParagraph()
    }

    editor.view.dom.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'b', ctrlKey: true, bubbles: true, cancelable: true }),
    )
    expect(editor.isActive('bold')).toBe(true)
    editor.view.dom.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'i', ctrlKey: true, bubbles: true, cancelable: true }),
    )
    expect(editor.isActive('italic')).toBe(true)
  })
})
