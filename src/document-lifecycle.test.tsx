import type { JSONContent } from '@tiptap/core'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from './App'
import { noopMapFactory } from './test/fake-map'
import { serializeDocumentFile, type TripDocumentFile } from './document-file'
import { DOCUMENT_STORAGE_KEY, type DocumentStorage } from './document-storage'

function createMemoryStorage(initial: Record<string, string> = {}) {
  const data = new Map<string, string>(Object.entries(initial))
  return {
    data,
    getItem: vi.fn((key: string) => data.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => {
      data.set(key, value)
    }),
    removeItem: vi.fn((key: string) => {
      data.delete(key)
    }),
  }
}

const LEGACY_DOC: JSONContent = {
  type: 'doc',
  content: [
    { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Étape Bretagne' }] },
    { type: 'heading', attrs: { level: 3 }, content: [{ type: 'text', text: 'Jour 1' }] },
    {
      type: 'paragraph',
      content: [
        { type: 'text', text: 'Départ ', marks: [{ type: 'bold' }] },
        { type: 'text', text: 'tôt', marks: [{ type: 'italic' }] },
        { type: 'text', text: ' ' },
        { type: 'poi', attrs: { label: 'Rennes', lat: '48.11', lng: '-1.68' } },
      ],
    },
  ],
}

function savedFile(title = 'Voyage en Bretagne'): TripDocumentFile {
  return { title, version: 1, doc: LEGACY_DOC }
}

async function uploadJson(json: string, name = 'voyage.json') {
  const input = screen.getByLabelText('Fichier JSON à importer')
  const file = new File([json], name, { type: 'application/json' })
  fireEvent.change(input, { target: { files: [file] } })
}

function deferredUploadFile(json: string, name = 'voyage.json') {
  let resolveText!: (value: string) => void
  let rejectText!: (reason?: unknown) => void
  const promise = new Promise<string>((resolve, reject) => {
    resolveText = resolve
    rejectText = reject
  })
  const file = new File([json], name, { type: 'application/json' })
  Object.defineProperty(file, 'text', { value: () => promise })
  return {
    file,
    promise,
    resolve: () => resolveText(json),
    reject: (reason?: unknown) => rejectText(reason),
  }
}

describe('Cycle de vie du document (React)', () => {
  beforeEach(() => {
    const NativeURL = globalThis.URL
    class StubURL extends NativeURL {
      static createObjectURL = vi.fn(() => 'blob:test-document')
      static revokeObjectURL = vi.fn()
    }
    vi.stubGlobal('URL', StubURL)
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('affiche la barre complète et restaure titre et contenu sauvegardés au montage', async () => {
    const storage = createMemoryStorage({
      [DOCUMENT_STORAGE_KEY]: serializeDocumentFile(savedFile()),
    })
    render(<App storage={storage} mapFactory={noopMapFactory} />)

    const titleInput = screen.getByLabelText('Titre du document')
    expect(titleInput).toHaveValue('Voyage en Bretagne')
    expect(titleInput).toHaveAttribute('placeholder', 'Sans titre')
    expect(screen.getByRole('button', { name: 'Nouveau document' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Exporter' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Importer' })).toBeInTheDocument()
    expect(screen.getByLabelText('Fichier JSON à importer')).toBeInTheDocument()

    expect(screen.getByRole('heading', { level: 2, name: 'Étape Bretagne' })).toBeInTheDocument()
    await waitFor(() => expect(document.querySelector('[data-type="poi"]')).not.toBeNull())
  })

  it('sauvegarde automatiquement le titre et l’éditeur sous la clé existante', async () => {
    const user = userEvent.setup()
    const storage = createMemoryStorage()
    render(<App storage={storage} mapFactory={noopMapFactory} />)

    const titleInput = screen.getByLabelText('Titre du document')
    await user.type(titleInput, 'Road trip Alpes')
    await user.click(screen.getByLabelText('Contenu du voyage'))

    expect(storage.setItem).toHaveBeenCalledWith(
      DOCUMENT_STORAGE_KEY,
      expect.any(String),
    )
    const lastRaw = storage.data.get(DOCUMENT_STORAGE_KEY)!
    expect(JSON.parse(lastRaw).title).toBe('Road trip Alpes')
    expect(JSON.parse(lastRaw).version).toBe(1)

    await user.click(screen.getByRole('button', { name: 'Titres' }))
    await user.click(await screen.findByText('Titre 1'))
    await waitFor(() => {
      const saved = JSON.parse(storage.data.get(DOCUMENT_STORAGE_KEY)!)
      expect(saved.doc.content?.[0]?.type).toBe('heading')
      expect(saved.doc.content?.[0]?.attrs?.level).toBe(1)
    })
  })

  it('signale un échec de sauvegarde via role=alert sans bloquer l’édition ni l’export', async () => {
    const user = userEvent.setup()
    const failingStorage: DocumentStorage = {
      getItem: () => null,
      setItem: () => {
        throw new DOMException('quota', 'QuotaExceededError')
      },
      removeItem: () => {},
    }
    const clicks: HTMLAnchorElement[] = []
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(function (this: HTMLAnchorElement) {
        clicks.push(this)
      })

    render(<App storage={failingStorage} mapFactory={noopMapFactory} />)
    await user.type(screen.getByLabelText('Titre du document'), 'Test quota')

    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toMatch(/sauvegarde locale a échoué/i)

    await user.click(screen.getByRole('button', { name: 'Exporter' }))
    expect(clickSpy).toHaveBeenCalledTimes(1)
    expect(clicks[0].download).toMatch(/\.json$/)
    expect(alert).toBeVisible()
  })

  it('Nouveau document : demande confirmation, respecte le refus, vide l’historique et réinitialise l’erreur d’import si accepté', async () => {
    const user = userEvent.setup()
    const storage = createMemoryStorage()
    const confirmMock = vi.fn(() => false)
    render(<App storage={storage} confirm={confirmMock} mapFactory={noopMapFactory} />)

    await user.type(screen.getByLabelText('Titre du document'), 'Brouillon')
    await user.click(screen.getByLabelText('Contenu du voyage'))
    await user.click(screen.getByRole('button', { name: 'Titres' }))
    await user.click(await screen.findByText('Titre 2'))
    const undoButton = screen.getByRole('button', { name: 'Annuler' })
    expect(undoButton).toBeEnabled()

    await uploadJson('{ bad json')
    expect(await screen.findByRole('alert')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Nouveau document' }))
    expect(confirmMock).toHaveBeenCalledTimes(1)
    expect(screen.getByLabelText('Titre du document')).toHaveValue('Brouillon')
    expect(undoButton).toBeEnabled()

    confirmMock.mockReturnValueOnce(true)
    await user.click(screen.getByRole('button', { name: 'Nouveau document' }))
    expect(confirmMock).toHaveBeenCalledTimes(2)
    expect(screen.getByLabelText('Titre du document')).toHaveValue('')
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByLabelText('Contenu du voyage')).not.toHaveTextContent('Brouillon')
    await waitFor(() => expect(undoButton).toBeDisabled())
  })

  it('Import : refuse tout JSON invalide sans demander confirmation ni altérer titre, contenu ou historique', async () => {
    const storage = createMemoryStorage({
      [DOCUMENT_STORAGE_KEY]: serializeDocumentFile(savedFile('Titre conservé')),
    })
    const confirmMock = vi.fn(() => true)
    render(<App storage={storage} confirm={confirmMock} mapFactory={noopMapFactory} />)

    const undoBefore = screen.getByRole('button', { name: 'Annuler' })
    expect(undoBefore).toBeDisabled()

    await uploadJson('{"version":1}')
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(confirmMock).not.toHaveBeenCalled()

    const invalidNode = serializeDocumentFile({
      title: 'Pirate',
      version: 1,
      doc: { type: 'doc', content: [{ type: 'codeBlock' }] },
    })
    await uploadJson(invalidNode)
    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toMatch(/non pris en charge/i)
    })
    expect(screen.getByLabelText('Titre du document')).toHaveValue('Titre conservé')
    expect(screen.getByRole('heading', { name: 'Étape Bretagne' })).toBeInTheDocument()
    expect(confirmMock).not.toHaveBeenCalled()
  })

  it('Import valide (ancien v1 H2/H3) : respecte refus puis accepte confirmation et vide l’historique', async () => {
    const user = userEvent.setup()
    const storage = createMemoryStorage()
    const confirmMock = vi.fn(() => false)
    render(<App storage={storage} confirm={confirmMock} mapFactory={noopMapFactory} />)

    await user.type(screen.getByLabelText('Titre du document'), 'Travail en cours')
    await user.click(screen.getByLabelText('Contenu du voyage'))
    await user.click(screen.getByRole('button', { name: 'Liste à puces' }))
    expect(screen.getByRole('button', { name: 'Annuler' })).toBeEnabled()

    await uploadJson(serializeDocumentFile(savedFile('Voyage importé')))
    await waitFor(() => expect(confirmMock).toHaveBeenCalledTimes(1))
    expect(screen.getByLabelText('Titre du document')).toHaveValue('Travail en cours')

    confirmMock.mockReturnValueOnce(true)
    await uploadJson(serializeDocumentFile(savedFile('Voyage importé')))
    await waitFor(() => {
      expect(screen.getByLabelText('Titre du document')).toHaveValue('Voyage importé')
    })
    expect(screen.getByRole('heading', { level: 2, name: 'Étape Bretagne' })).toBeInTheDocument()
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Annuler' })).toBeDisabled(),
    )

    // Ctrl+Z ne ramène pas l'ancien document.
    fireEvent.keyDown(screen.getByLabelText('Contenu du voyage'), {
      key: 'z',
      ctrlKey: true,
    })
    expect(screen.getByLabelText('Titre du document')).toHaveValue('Voyage importé')
    expect(screen.getByRole('heading', { level: 2, name: 'Étape Bretagne' })).toBeInTheDocument()
  })

  it('se démonte proprement même si une lecture de fichier est en cours', async () => {
    const { unmount } = render(<App storage={createMemoryStorage()} mapFactory={noopMapFactory} />)
    await uploadJson(serializeDocumentFile(savedFile()))
    expect(() => unmount()).not.toThrow()
  })

  it('persiste le contenu en attente lors du démontage', async () => {
    const user = userEvent.setup()
    const storage = createMemoryStorage()
    const { unmount } = render(<App storage={storage} mapFactory={noopMapFactory} />)
    const editor = screen.getByLabelText('Contenu du voyage')

    await user.click(editor)
    await user.keyboard('Bonjour')
    expect(storage.setItem).not.toHaveBeenCalled()

    unmount()
    expect(storage.setItem).toHaveBeenCalledTimes(1)
    const saved = JSON.parse(storage.data.get(DOCUMENT_STORAGE_KEY)!) as TripDocumentFile
    expect(JSON.stringify(saved.doc)).toContain('Bonjour')
  })

  it('deux imports via l’input fichier : le dernier sélectionné gagne, sans erreur obsolète ni double écriture', async () => {
    const storage = createMemoryStorage()
    render(<App storage={storage} confirm={() => true} mapFactory={noopMapFactory} />)

    const first = deferredUploadFile(serializeDocumentFile(savedFile('Premier voyage')))
    const second = deferredUploadFile(serializeDocumentFile(savedFile('Second voyage')))
    const input = screen.getByLabelText('Fichier JSON à importer')

    fireEvent.change(input, { target: { files: [first.file] } })
    fireEvent.change(input, { target: { files: [second.file] } })

    await act(async () => {
      second.resolve()
      await second.promise
    })
    await waitFor(() => {
      expect(screen.getByLabelText('Titre du document')).toHaveValue('Second voyage')
    })
    expect(storage.setItem).toHaveBeenCalledTimes(1)

    await act(async () => {
      first.reject(new Error('lecture lente'))
      await first.promise.catch(() => undefined)
    })
    expect(screen.getByLabelText('Titre du document')).toHaveValue('Second voyage')
    expect(screen.queryByRole('alert')).toBeNull()
    expect(storage.setItem).toHaveBeenCalledTimes(1)
  })
})
