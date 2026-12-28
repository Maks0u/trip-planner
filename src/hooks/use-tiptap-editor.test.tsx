import { Editor } from '@tiptap/core'
import { EditorContext } from '@tiptap/react'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { createEditorExtensions } from '@/editor'
import { useTiptapEditor } from './use-tiptap-editor'

function createTestEditor(): Editor {
  return new Editor({
    extensions: createEditorExtensions(),
    content: '<p>Bonjour</p>',
  })
}

function contextWrapper(editor: Editor | null) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return <EditorContext.Provider value={{ editor }}>{children}</EditorContext.Provider>
  }
}

describe('useTiptapEditor', () => {
  const editors: Editor[] = []

  afterEach(() => {
    for (const editor of editors.splice(0)) editor.destroy()
  })

  it("retourne l'éditeur explicite et ignore le chemin multi-pages inutilisé", async () => {
    const editor = createTestEditor()
    const pageEditor = createTestEditor()
    editors.push(editor, pageEditor)
    ;(editor.storage as unknown as Record<string, unknown>).pages = {
      activeEditor: pageEditor,
    }

    const { result } = renderHook(() => useTiptapEditor(editor))

    await waitFor(() => expect(result.current.editor).toBe(editor))
    expect(result.current.editorState).toBe(editor.state)
    expect(result.current.canCommand).toBe(editor.can)
  })

  it("utilise l'éditeur du contexte TipTap quand aucun éditeur n'est fourni", async () => {
    const editor = createTestEditor()
    editors.push(editor)

    const { result } = renderHook(() => useTiptapEditor(), {
      wrapper: contextWrapper(editor),
    })

    await waitFor(() => expect(result.current.editor).toBe(editor))
  })

  it("retourne un éditeur nul sans éditeur fourni ni contexte", () => {
    const { result } = renderHook(() => useTiptapEditor())

    expect(result.current.editor).toBeNull()
  })
})
