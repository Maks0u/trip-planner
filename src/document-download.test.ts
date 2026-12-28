import { afterEach, describe, expect, it, vi } from 'vitest'
import { serializeDocumentFile, type TripDocumentFile } from './document-file'
import { documentFileName, downloadDocumentFile } from './document-download'

const FILE: TripDocumentFile = {
  title: 'Été en Bretagne : châteaux & plages !',
  version: 1,
  doc: { type: 'doc', content: [{ type: 'paragraph' }] },
}

function stubAnchorClick() {
  const clicked: HTMLAnchorElement[] = []
  const spy = vi
    .spyOn(HTMLAnchorElement.prototype, 'click')
    .mockImplementation(function (this: HTMLAnchorElement) {
      clicked.push(this)
    })
  return { clicked, spy }
}

describe('document-download', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  describe('documentFileName', () => {
    it('normalise le titre en slug', () => {
      expect(documentFileName('Voyage en Bretagne')).toBe('voyage-en-bretagne.json')
      expect(documentFileName('  ÉTÉ 2026  ')).toBe('ete-2026.json')
    })

    it('retire les accents et caractères spéciaux', () => {
      expect(documentFileName('Été en Bretagne : châteaux & plages !')).toBe(
        'ete-en-bretagne-chateaux-plages.json',
      )
      expect(documentFileName('  --Route///vers...l’ouest--  ')).toBe(
        'route-vers-l-ouest.json',
      )
    })

    it('utilise un nom de repli pour un titre vide ou sans caractère alphanumérique', () => {
      expect(documentFileName('')).toBe('document.json')
      expect(documentFileName('   ')).toBe('document.json')
      expect(documentFileName('!!! --- ???')).toBe('document.json')
    })
  })

  describe('downloadDocumentFile', () => {
    it('télécharge via une URL blob et révoque l’URL seulement après le clic', async () => {
      vi.useFakeTimers()
      const createObjectURL = vi.fn((_blob: Blob) => 'blob:test-download')
      const revokeObjectURL = vi.fn()
      vi.stubGlobal('URL', { createObjectURL, revokeObjectURL })
      const { clicked } = stubAnchorClick()

      downloadDocumentFile(FILE)

      expect(createObjectURL).toHaveBeenCalledTimes(1)
      const blob = createObjectURL.mock.calls[0][0]
      expect(blob).toBeInstanceOf(Blob)
      expect(blob.type).toBe('application/json')
      expect(await blob.text()).toBe(serializeDocumentFile(FILE))
      expect(clicked).toHaveLength(1)
      expect(clicked[0].getAttribute('href')).toBe('blob:test-download')
      expect(clicked[0].download).toBe('ete-en-bretagne-chateaux-plages.json')
      expect(clicked[0].isConnected).toBe(false)
      expect(revokeObjectURL).not.toHaveBeenCalled()

      vi.runAllTimers()

      expect(revokeObjectURL).toHaveBeenCalledTimes(1)
      expect(revokeObjectURL).toHaveBeenCalledWith('blob:test-download')
    })

    it('télécharge via une URL data quand createObjectURL est indisponible', () => {
      const revokeObjectURL = vi.fn()
      vi.stubGlobal('URL', { createObjectURL: undefined, revokeObjectURL })
      const { clicked } = stubAnchorClick()

      downloadDocumentFile(FILE)

      expect(clicked).toHaveLength(1)
      expect(clicked[0].getAttribute('href')).toBe(
        `data:application/json;charset=utf-8,${encodeURIComponent(serializeDocumentFile(FILE))}`,
      )
      expect(clicked[0].download).toBe('ete-en-bretagne-chateaux-plages.json')
      expect(clicked[0].isConnected).toBe(false)
      expect(revokeObjectURL).not.toHaveBeenCalled()
    })
  })
})
