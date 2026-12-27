import type { Editor, JSONContent } from '@tiptap/core'
import { NodeSelection, TextSelection } from '@tiptap/pm/state'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { App } from './App'
import { DOCUMENT_STORAGE_KEY } from './document-storage'
import { POI_EDIT_REQUEST_EVENT } from './poi-edit-event'
import type { MapViewFactory } from './map-view'
import { noopMapFactory } from './test/fake-map'

const TWO_CHIPS: JSONContent = {
  type: 'doc',
  content: [
    {
      type: 'paragraph',
      content: [
        { type: 'text', text: 'Départ ' },
        { type: 'poi', attrs: { label: 'Paris', lat: '48.85', lng: '2.35' } },
        { type: 'text', text: ' puis ' },
        { type: 'poi', attrs: { label: 'Paris', lat: '48.85', lng: '2.35' } },
      ],
    },
  ],
}

function memoryStorage(doc?: JSONContent) {
  const map = new Map<string, string>()
  if (doc) map.set(DOCUMENT_STORAGE_KEY, JSON.stringify({ title: 'Voyage', version: 1, doc }))
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  }
}

function getEditor(): Editor {
  const dom = document.querySelector('.ProseMirror') as HTMLElement & { editor?: Editor }
  return dom.editor!
}

function renderApp(doc?: JSONContent, mapFactory: MapViewFactory = noopMapFactory) {
  const confirm = vi.fn(() => true)
  render(
    <App
      storage={memoryStorage(doc)}
      mapFactory={mapFactory}
      confirm={confirm}
      geocoding={{ storage: null, minIntervalMs: 0 }}
    />,
  )
  return { confirm }
}

async function openFirstChip(user: ReturnType<typeof userEvent.setup>) {
  await waitFor(() => expect(document.querySelectorAll('[data-type="poi"]').length).toBeGreaterThan(0))
  await user.click(document.querySelectorAll('[data-type="poi"]')[0])
  const dialog = await screen.findByRole('dialog')
  await waitFor(() =>
    expect(within(dialog).getByLabelText('Rechercher un lieu')).toHaveFocus(),
  )
  return dialog
}

describe('Popover d’édition et de suppression POI', () => {
  it('ouvre au clic, modifie uniquement cette chip (chip/title/carte), NodeSelection focalisée et undo isolé du texte', async () => {
    const user = userEvent.setup()
    renderApp(TWO_CHIPS)

    // Saisie de texte juste avant ouverture du popover via transaction TipTap
    const editor = getEditor()
    editor.view.focus()
    editor.commands.setTextSelection(1)
    editor.commands.insertContent('Note ')
    expect(editor.state.doc.textContent).toContain('Note Départ ')

    await waitFor(() => expect(document.querySelectorAll('[data-type="poi"]')).toHaveLength(2))
    const dialog = await openFirstChip(user)
    expect(within(dialog).getByLabelText('Libellé')).toHaveValue('Paris')
    expect(within(dialog).getByLabelText('Latitude')).toHaveValue('48.85')
    expect(within(dialog).getByLabelText('Longitude')).toHaveValue('2.35')

    await user.clear(within(dialog).getByLabelText('Libellé'))
    await user.type(within(dialog).getByLabelText('Libellé'), 'Lyon')
    await user.clear(within(dialog).getByLabelText('Latitude'))
    await user.type(within(dialog).getByLabelText('Latitude'), '45.76')
    await user.click(within(dialog).getByRole('button', { name: 'Enregistrer' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    const chips = document.querySelectorAll('[data-type="poi"]')
    expect(chips[0]).toHaveTextContent('Lyon')
    expect(chips[0]).toHaveAttribute('title', '45.76, 2.35')
    expect(chips[1]).toHaveTextContent('Paris')
    expect(chips[1]).toHaveAttribute('title', '48.85, 2.35')
    expect(editor.state.selection).toBeInstanceOf(NodeSelection)
    expect(editor.view.hasFocus()).toBe(true)

    // Undo via bouton toolbar : annule l'édition sans effacer le texte « Note »
    await user.click(screen.getByRole('button', { name: 'Annuler' }))
    await waitFor(() => expect(document.querySelectorAll('[data-type="poi"]')[0]).toHaveTextContent('Paris'))
    expect(editor.state.doc.textContent).toContain('Note Départ ')
  })

  it('ouvre la bonne chip après insertion de texte avant elle (clic et demande par position courante)', async () => {
    const user = userEvent.setup()
    const doc: JSONContent = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'poi', attrs: { label: 'Premier', lat: '1', lng: '2' } },
            { type: 'text', text: ' puis ' },
            { type: 'poi', attrs: { label: 'Second', lat: '48.85', lng: '2.35' } },
          ],
        },
      ],
    }
    renderApp(doc)
    await waitFor(() => expect(document.querySelectorAll('[data-type="poi"]')).toHaveLength(2))
    const editor = getEditor()
    const secondChip = document.querySelectorAll<HTMLElement>('[data-type="poi"]')[1]

    editor.commands.setTextSelection(1)
    editor.commands.insertContent('Préface longue ')

    await user.click(secondChip)
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByLabelText('Libellé')).toHaveValue('Second')
    expect(within(dialog).getByLabelText('Latitude')).toHaveValue('48.85')
    await user.click(within(dialog).getByRole('button', { name: 'Annuler' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

    let secondPos = -1
    editor.state.doc.descendants((node, pos) => {
      if (node.type.name === 'poi' && node.attrs.label === 'Second') secondPos = pos
    })
    fireEvent(
      window,
      new CustomEvent(POI_EDIT_REQUEST_EVENT, { detail: { pos: secondPos } }),
    )
    const reopened = await screen.findByRole('dialog')
    expect(within(reopened).getByLabelText('Libellé')).toHaveValue('Second')
  })

  it('ouvre par Entrée sur NodeSelection et laisse passer Entrée hors NodeSelection POI', async () => {
    const user = userEvent.setup()
    renderApp(TWO_CHIPS)
    await waitFor(() => expect(document.querySelectorAll('[data-type="poi"]')).toHaveLength(2))
    const editor = getEditor()
    editor.commands.setNodeSelection(8)
    editor.view.focus()
    expect(editor.state.selection).toBeInstanceOf(NodeSelection)

    fireEvent.keyDown(editor.view.dom, { key: 'Enter', code: 'Enter' })
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByLabelText('Libellé')).toHaveValue('Paris')
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(editor.view.hasFocus()).toBe(true)

    editor.commands.setTextSelection(1)
    fireEvent.keyDown(editor.view.dom, { key: 'Enter', code: 'Enter' })
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('abandonne par Échap/clic extérieur sans transaction et Supprimer supprime sans confirm, annulable par undo', async () => {
    const user = userEvent.setup()
    renderApp(TWO_CHIPS)
    const editor = getEditor()
    const dialog = await openFirstChip(user)
    await user.clear(within(dialog).getByLabelText('Libellé'))
    await user.type(within(dialog).getByLabelText('Libellé'), 'Modif annulée')
    await user.click(within(dialog).getByRole('button', { name: 'Annuler' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(document.querySelectorAll('[data-type="poi"]')[0]).toHaveTextContent('Paris')
    expect(editor.view.hasFocus()).toBe(true)

    const dialog2 = await openFirstChip(user)
    await user.click(within(dialog2).getByRole('button', { name: 'Supprimer le POI' }))
    await waitFor(() => expect(document.querySelectorAll('[data-type="poi"]')).toHaveLength(1))
    expect(editor.view.hasFocus()).toBe(true)
    expect(editor.state.selection).toBeInstanceOf(TextSelection)

    await user.click(screen.getByRole('button', { name: 'Annuler' }))
    await waitFor(() => expect(document.querySelectorAll('[data-type="poi"]')).toHaveLength(2))
    expect(document.querySelectorAll('[data-type="poi"]')[1]).toHaveTextContent('Paris')
  })

  it('ferme le popover au Nouveau document confirmé et n’affiche pas Supprimer en création, et propage à la carte', async () => {
    const user = userEvent.setup()
    const sourceUpdates: unknown[] = []
    const mapFactory: MapViewFactory = () => {
      const source = { setData: (d: unknown) => sourceUpdates.push(d) }
      return {
        on: (ev: string, cb: unknown) => { if (ev === 'load') (cb as () => void)() },
        off: () => {},
        addSource: () => {},
        getSource: () => source,
        addLayer: () => {},
        addControl: () => {},
        remove: () => {},
      } as never
    }
    renderApp(TWO_CHIPS, mapFactory)
    const dialog = await openFirstChip(user)
    await user.clear(within(dialog).getByLabelText('Libellé'))
    await user.type(within(dialog).getByLabelText('Libellé'), 'CarteVille')
    await user.click(within(dialog).getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(JSON.stringify(sourceUpdates.at(-1))).toContain('CarteVille'))

    await user.click(screen.getByRole('button', { name: 'Insérer un POI' }))
    const createDialog = await screen.findByRole('dialog')
    expect(within(createDialog).queryByRole('button', { name: 'Supprimer le POI' })).toBeNull()
    await user.click(within(createDialog).getByRole('button', { name: 'Annuler' }))

    await openFirstChip(user)
    fireEvent.click(screen.getByRole('button', { name: 'Nouveau document', hidden: true }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(document.querySelectorAll('[data-type="poi"]')).toHaveLength(0))
  })
})

describe('Unicité des popovers POI et fermeture à l’import', () => {
  it('en modalité, la chip extérieure a pointer-events:none : le clic extérieur referme sans ouvrir la seconde', async () => {
    const user = userEvent.setup()
    renderApp(TWO_CHIPS)
    await waitFor(() => expect(document.querySelectorAll('[data-type="poi"]')).toHaveLength(2))
    const chips = document.querySelectorAll<HTMLElement>('[data-type="poi"]')
    await user.click(chips[0])
    const dialog = await screen.findByRole('dialog')
    await user.clear(within(dialog).getByLabelText('Libellé'))
    await user.type(within(dialog).getByLabelText('Libellé'), 'Brouillon')

    // En navigateur, pointer-events:none fait tomber le clic sur l'arrière-plan.
    expect(chips[1]).toHaveStyle({ pointerEvents: 'none' })
    fireEvent.pointerDown(document.body)
    fireEvent.click(document.body)
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(chips[0]).toHaveTextContent('Paris')
    expect(chips[1]).toHaveTextContent('Paris')
  })

  it('garde un seul popover ouvert entre deux chips et le bouton de création, et ferme à l’import', async () => {
    const user = userEvent.setup()
    renderApp(TWO_CHIPS)
    await waitFor(() => expect(document.querySelectorAll('[data-type="poi"]')).toHaveLength(2))

    fireEvent.click(document.querySelectorAll('[data-type="poi"]')[0])
    await screen.findByRole('dialog')
    fireEvent.click(document.querySelectorAll('[data-type="poi"]')[1])
    await waitFor(() => expect(screen.getAllByRole('dialog')).toHaveLength(1))
    fireEvent.click(screen.getByRole('button', { name: 'Insérer un POI', hidden: true }))
    await waitFor(() => expect(screen.getAllByRole('dialog')).toHaveLength(1))
    expect(screen.getByRole('button', { name: 'Insérer' })).toBeInTheDocument()

    // Rouvrir l’édition puis importer un fichier valide : le popover se ferme.
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Annuler' }))
    await openFirstChip(user)
    const payload = { title: 'Importé', version: 1, doc: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Importé' }] }] } }
    const file = new File([JSON.stringify(payload)], 'voyage.json', { type: 'application/json' })
    fireEvent.change(document.querySelector('input[type="file"]')!, { target: { files: [file] } })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(document.querySelector('.ProseMirror')?.textContent).toContain('Importé'))
  })
})
