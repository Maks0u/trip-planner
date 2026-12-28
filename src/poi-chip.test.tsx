import type { Editor, JSONContent } from '@tiptap/core'
import { EditorContent, useEditor } from '@tiptap/react'
import { render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { createEditorExtensions } from './editor'

function PoiEditorHarness({ content, onEditor }: { content: JSONContent; onEditor: (editor: Editor | null) => void }) {
  const editor = useEditor({
    immediatelyRender: true,
    extensions: createEditorExtensions(),
    content,
  })
  if (editor) onEditor(editor)
  return <EditorContent editor={editor} />
}

describe('Chip POI React (NodeView)', () => {
  it('rend un span inline au libellé seul (ou POI), avec title, sélection de nœud et indépendance', async () => {
    let currentEditor: Editor | null = null
    const doc: JSONContent = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'Matin : ' },
            { type: 'poi', attrs: { label: 'Mont-Saint-Michel', lat: '48.636', lng: '-1.511' } },
            { type: 'text', text: ' / ' },
            { type: 'poi', attrs: { label: '', lat: '', lng: '' } },
            { type: 'text', text: ' / ' },
            { type: 'poi', attrs: { label: 'Mont-Saint-Michel', lat: '48.636', lng: '-1.511' } },
          ],
        },
      ],
    }
    const { unmount } = render(
      <PoiEditorHarness content={doc} onEditor={(editor) => (currentEditor = editor)} />,
    )

    await waitFor(() => expect(document.querySelectorAll('[data-type="poi"]')).toHaveLength(3))
    const chips = document.querySelectorAll<HTMLElement>('[data-type="poi"]')
    expect(chips[0].tagName).toBe('SPAN')
    expect(chips[0]).toHaveClass('poi-chip')
    expect(chips[0]).toHaveAttribute('contenteditable', 'false')
    expect(chips[0].textContent).toBe('Mont-Saint-Michel')
    expect(chips[0].textContent).not.toContain('48.636')
    expect(chips[0]).toHaveAttribute('title', '48.636, -1.511')
    expect(chips[0]).toHaveAttribute('role', 'button')
    expect(chips[0]).toHaveAttribute(
      'aria-label',
      'Modifier le POI Mont-Saint-Michel (48.636, -1.511)',
    )
    expect(chips[0].closest('span.react-renderer')?.tagName).toBe('SPAN')
    expect(chips[0].querySelector('div')).toBeNull()

    expect(chips[1].textContent).toBe('POI')
    expect(chips[1]).toHaveAttribute('title', ', ')
    expect(chips[1]).toHaveAttribute('role', 'button')
    expect(chips[1]).toHaveAttribute('aria-label', 'Modifier le POI POI (, )')
    expect(chips[1].className).not.toMatch(/error|invalid/)

    // Sélection de la première chip via la commande publique TipTap.
    const editor = currentEditor!
    let firstPos = -1
    editor.state.doc.descendants((node, pos) => {
      if (firstPos === -1 && node.type.name === 'poi') firstPos = pos
    })
    editor.commands.setNodeSelection(firstPos)
    await waitFor(() => expect(document.querySelector('.ProseMirror-selectednode')).not.toBeNull())
    expect(document.querySelector('.ProseMirror-selectednode')?.querySelector('[data-type="poi"]')).toBe(chips[0])
    expect(screen.getByRole('textbox')).toHaveAttribute('contenteditable', 'true')

    // La modification de la première occurrence ne touche ni la troisième ni le texte.
    editor.commands.updateAttributes('poi', { label: 'Autre nom', lat: '0', lng: '0' })
    await waitFor(() => expect(chips[0].textContent).toBe('Autre nom'))
    expect(chips[2].textContent).toBe('Mont-Saint-Michel')
    expect(chips[2]).toHaveAttribute('title', '48.636, -1.511')

    unmount()
  })
})
