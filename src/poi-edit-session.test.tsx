import type { Editor, JSONContent } from '@tiptap/core'
import { EditorContent, useEditor } from '@tiptap/react'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('./poi-label', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./poi-label')>()
  return {
    ...actual,
    formatPoiLabel: vi.fn(actual.formatPoiLabel),
  }
})

import { createEditorExtensions } from './editor'
import { createGeocodingService, type GeocodingService } from './geocoding'
import type { DocumentChangeEvent, DocumentChangeSignal } from './open-document'
import { PoiCreateButton } from './poi-create-button'
import { PoiEditPopover } from './poi-edit-popover'
import {
  PoiEditSessionProvider,
  getSharedGeocodingService,
  usePoiEditSessionActions,
  usePoiEditSessionState,
  type PoiEditSessionActions,
  type PoiEditSessionState,
} from './poi-edit-session'
import { formatPoiLabel } from './poi-label'

const TWO_POIS: JSONContent = {
  type: 'doc',
  content: [
    {
      type: 'paragraph',
      content: [
        { type: 'text', text: 'Départ ' },
        { type: 'poi', attrs: { label: 'Premier', lat: '1', lng: '2' } },
        { type: 'text', text: ' puis ' },
        { type: 'poi', attrs: { label: 'Second', lat: '48.85', lng: '2.35' } },
      ],
    },
  ],
}

interface SessionCapture {
  editor: Editor | null
  actions: PoiEditSessionActions | null
  state: PoiEditSessionState | null
}

function SessionHarness({
  content,
  geocodingService,
  documentChanges,
  capture,
}: {
  content: JSONContent
  geocodingService?: GeocodingService
  documentChanges?: DocumentChangeSignal
  capture: SessionCapture
}) {
  const editor = useEditor({
    immediatelyRender: true,
    extensions: createEditorExtensions(),
    content,
  })
  if (!editor) return null
  return (
    <PoiEditSessionProvider
      editor={editor}
      geocodingService={geocodingService}
      documentChanges={documentChanges}
    >
      <SessionProbe capture={capture} editor={editor} />
    </PoiEditSessionProvider>
  )
}

function SessionProbe({
  capture,
  editor,
}: {
  capture: SessionCapture
  editor: Editor
}) {
  const actions = usePoiEditSessionActions()
  const state = usePoiEditSessionState()
  capture.editor = editor
  capture.actions = actions
  capture.state = state
  return (
    <>
      <PoiCreateButton />
      <EditorContent editor={editor} />
      <PoiEditPopover editor={editor} />
    </>
  )
}

function renderSession(options: {
  content?: JSONContent
  geocodingService?: GeocodingService
  documentChanges?: DocumentChangeSignal
} = {}) {
  const capture: SessionCapture = { editor: null, actions: null, state: null }
  const result = render(
    <SessionHarness
      content={options.content ?? TWO_POIS}
      geocodingService={options.geocodingService}
      documentChanges={options.documentChanges}
      capture={capture}
    />,
  )
  return { capture, ...result }
}

function getPoiPositions(editor: Editor): number[] {
  const positions: number[] = []
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === 'poi') positions.push(pos)
  })
  return positions
}

function getPoiLabels(editor: Editor): string[] {
  const labels: string[] = []
  editor.state.doc.descendants((node) => {
    if (node.type.name === 'poi') labels.push(String(node.attrs.label ?? ''))
  })
  return labels
}

function createFakeDocumentChanges() {
  const listeners = new Set<(event: DocumentChangeEvent) => void>()
  const signal: DocumentChangeSignal = {
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
  return {
    signal,
    emit(event: DocumentChangeEvent) {
      for (const listener of [...listeners]) listener(event)
    },
  }
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('Session d’édition POI (sans App)', () => {
  it('possède une cible de création avec la position du curseur capturée à l’ouverture', async () => {
    const user = userEvent.setup()
    const { capture } = renderSession({
      content: {
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: 'AB' }] }],
      },
    })
    const editor = capture.editor!
    act(() => {
      editor.commands.setTextSelection(2)
    })
    act(() => {
      capture.actions!.openCreate()
    })
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    expect(capture.state!.target).toMatchObject({ kind: 'create', position: 2 })
    await waitFor(() => expect(screen.getByLabelText('Rechercher un lieu')).toHaveFocus())

    act(() => {
      editor.commands.setTextSelection(editor.state.doc.content.size - 1)
    })
    await user.type(screen.getByLabelText('Libellé'), 'Paris')
    await user.click(screen.getByRole('button', { name: 'Insérer' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(editor.state.doc.textContent).toBe('AB')
    expect(getPoiLabels(editor)).toEqual(['Paris'])
    const paragraph = editor.state.doc.child(0)
    expect(paragraph.child(0).text).toBe('A')
    expect(paragraph.child(1).type.name).toBe('poi')
    expect(paragraph.child(2).text).toBe('B')
    expect(editor.view.hasFocus()).toBe(true)
  })

  it('ouvre le bon nœud après insertion antérieure et suit sa position uniquement pendant l’édition', async () => {
    const user = userEvent.setup()
    const { capture } = renderSession()
    const editor = capture.editor!
    act(() => {
      editor.commands.setTextSelection(1)
      editor.commands.insertContent('Préface longue ')
    })

    const positions = getPoiPositions(editor)
    expect(positions).toHaveLength(2)
    act(() => {
      expect(capture.actions!.openEdit(positions[1]!)).toBe(true)
    })
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByLabelText('Libellé')).toHaveValue('Second')
    expect(within(dialog).getByLabelText('Latitude')).toHaveValue('48.85')

    // Une transaction externe avant la cible décale la position suivie.
    act(() => {
      editor.view.dispatch(editor.state.tr.insertText('X', 1))
    })
    expect(within(dialog).getByLabelText('Libellé')).toHaveValue('Second')
    expect(capture.state!.target).toMatchObject({
      kind: 'edit',
      position: positions[1]! + 1,
    })

    await user.clear(within(dialog).getByLabelText('Libellé'))
    await user.type(within(dialog).getByLabelText('Libellé'), 'Second modifié')
    await user.click(within(dialog).getByRole('button', { name: 'Enregistrer' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(getPoiLabels(editor)).toEqual(['Premier', 'Second modifié'])
    expect(editor.state.doc.textContent).toContain('XPréface longue Départ ')
  })

  it('ferme et réinitialise la session sur remplacement du document, pas sur une mise à jour', async () => {
    const user = userEvent.setup()
    const changes = createFakeDocumentChanges()
    const { capture } = renderSession({ documentChanges: changes.signal })

    act(() => {
      capture.actions!.openCreate()
    })
    await screen.findByRole('dialog')
    await user.type(screen.getByLabelText('Libellé'), 'Brouillon')

    act(() => {
      changes.emit({ reason: 'update', generation: 0 })
    })
    expect(screen.getByRole('dialog')).toBeInTheDocument()

    act(() => {
      changes.emit({ reason: 'replace', generation: 1 })
    })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(capture.state!.target).toBeNull()

    act(() => {
      capture.actions!.openCreate()
    })
    const reopened = await screen.findByRole('dialog')
    expect(within(reopened).getByLabelText('Libellé')).toHaveValue('')
  })

  it('isole l’historique en création, modification et suppression sans confirmation', async () => {
    const user = userEvent.setup()
    const confirmSpy = vi.spyOn(window, 'confirm')
    const { capture } = renderSession({
      content: {
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Note ' }] }],
      },
    })
    const editor = capture.editor!
    act(() => {
      editor.commands.setTextSelection(editor.state.doc.content.size - 1)
    })

    act(() => {
      capture.actions!.openCreate()
    })
    await screen.findByRole('dialog')
    await user.type(screen.getByLabelText('Libellé'), 'Paris')
    await user.click(screen.getByRole('button', { name: 'Insérer' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(getPoiLabels(editor)).toEqual(['Paris'])
    expect(editor.state.doc.textContent).toBe('Note ')

    act(() => {
      editor.commands.undo()
    })
    expect(editor.state.doc.textContent).toBe('Note ')
    expect(getPoiPositions(editor)).toHaveLength(0)

    act(() => {
      editor.commands.redo()
    })
    expect(getPoiPositions(editor)).toHaveLength(1)

    const [poiPos] = getPoiPositions(editor)
    act(() => {
      capture.actions!.openEdit(poiPos!)
    })
    await screen.findByRole('dialog')
    await user.clear(screen.getByLabelText('Libellé'))
    await user.type(screen.getByLabelText('Libellé'), 'Lyon')
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(getPoiLabels(editor)).toEqual(['Lyon'])
    expect(editor.state.doc.textContent).toBe('Note ')

    act(() => {
      editor.commands.undo()
    })
    expect(getPoiLabels(editor)).toEqual(['Paris'])
    expect(editor.state.doc.textContent).toBe('Note ')

    act(() => {
      capture.actions!.openEdit(poiPos!)
    })
    await screen.findByRole('dialog')
    await user.click(screen.getByRole('button', { name: 'Supprimer le POI' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(getPoiPositions(editor)).toHaveLength(0)
    expect(editor.state.doc.textContent).toBe('Note ')
    expect(editor.view.hasFocus()).toBe(true)
    expect(confirmSpy).not.toHaveBeenCalled()

    act(() => {
      editor.commands.undo()
    })
    expect(getPoiLabels(editor)).toEqual(['Paris'])
  })

  it('partage un seul service de géocodage via la précédence injecté > contexte > singleton', async () => {
    const injected = createGeocodingService({
      storage: null,
      baseUrl: 'https://injected.example/search',
      fetchImpl: vi.fn(),
    })
    const first = renderSession({ geocodingService: injected })
    expect(first.capture.actions!.geocodingService).toBe(injected)
    act(() => {
      first.capture.actions!.openCreate()
    })
    await screen.findByRole('dialog')
    await userEvent.click(screen.getByText('Paramètres du service de recherche'))
    expect(screen.getByLabelText('URL du service de recherche')).toHaveValue(
      'https://injected.example/search',
    )
    expect(getSharedGeocodingService()).not.toBe(injected)
    first.unmount()

    const fallbackOne = renderSession()
    const serviceOne = fallbackOne.capture.actions!.geocodingService
    expect(serviceOne).toBe(getSharedGeocodingService())
    fallbackOne.unmount()

    const fallbackTwo = renderSession()
    expect(fallbackTwo.capture.actions!.geocodingService).toBe(serviceOne)
  })

  it('ne re-rend pas les chips à l’ouverture ou à la fermeture du popover partagé', async () => {
    const { capture } = renderSession()
    await waitFor(() => expect(document.querySelectorAll('[data-type="poi"]')).toHaveLength(2))
    const callsBefore = vi.mocked(formatPoiLabel).mock.calls.length
    act(() => {
      capture.actions!.openCreate()
    })
    await screen.findByRole('dialog')
    act(() => {
      capture.actions!.closePopover()
    })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(vi.mocked(formatPoiLabel).mock.calls.length).toBe(callsBefore)
  })

  it('rend chaque chip comme un déclencheur bouton nommé et ouvrable par son événement clavier', async () => {
    const { capture } = renderSession()
    await waitFor(() => expect(document.querySelectorAll('[data-type="poi"]')).toHaveLength(2))
    const chip = document.querySelectorAll<HTMLElement>('[data-type="poi"]')[0]!
    expect(chip).toHaveAttribute('role', 'button')
    expect(chip).toHaveAttribute('aria-label', 'Modifier le POI Premier (1, 2)')

    fireEvent.keyDown(chip, { key: 'Enter' })
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByLabelText('Libellé')).toHaveValue('Premier')
    expect(capture.state!.target).toMatchObject({ kind: 'edit' })

    act(() => {
      capture.actions!.closePopover()
    })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(capture.editor!.view.hasFocus()).toBe(true)
  })

  it('n’écoute les transactions que pendant une cible d’édition active', async () => {
    const { capture } = renderSession()
    const editor = capture.editor!
    const onSpy = vi.spyOn(editor, 'on')
    const offSpy = vi.spyOn(editor, 'off')

    act(() => {
      capture.actions!.openCreate()
    })
    await screen.findByRole('dialog')
    expect(onSpy.mock.calls.filter(([event]) => event === 'transaction')).toHaveLength(0)
    act(() => {
      capture.actions!.closePopover()
    })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

    const [firstPos] = getPoiPositions(editor)
    act(() => {
      capture.actions!.openEdit(firstPos!)
    })
    await screen.findByRole('dialog')
    const transactionSubscriptions = onSpy.mock.calls.filter(
      ([event]) => event === 'transaction',
    )
    expect(transactionSubscriptions).toHaveLength(1)
    const handler = transactionSubscriptions[0]![1]

    act(() => {
      capture.actions!.closePopover()
    })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(offSpy).toHaveBeenCalledWith('transaction', handler)
  })

  it('désactive la cible si le nœud édité disparaît avant l’enregistrement', async () => {
    const { capture } = renderSession()
    const editor = capture.editor!
    const [firstPos, secondPos] = getPoiPositions(editor)
    act(() => {
      expect(capture.actions!.openEdit(firstPos!)).toBe(true)
    })
    await screen.findByRole('dialog')
    act(() => {
      editor.view.dispatch(editor.state.tr.delete(firstPos!, firstPos! + 1))
    })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(getPoiPositions(editor)).toEqual([secondPos! - 1])
  })
})
