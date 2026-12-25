import { afterEach, describe, expect, it, vi } from 'vitest'
import { mountApp } from './app'

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  })
}

describe('Formulaire POI', () => {
  let root: HTMLDivElement | undefined
  let destroy: (() => void) | undefined

  afterEach(() => {
    destroy?.()
    destroy = undefined
    root?.remove()
    root = undefined
  })

  function setup(
    fetchImpl: typeof fetch = vi.fn<typeof fetch>(),
    confirm: (message: string) => boolean = () => true,
  ) {
    root = document.createElement('div')
    document.body.appendChild(root)
    const app = mountApp(root, {
      storage: null,
      confirm,
      geocoding: {
        fetchImpl,
        storage: null,
        minIntervalMs: 0,
      },
      mapFactory: () => ({
        on() {},
        off() {},
        getSource() {
          return undefined
        },
        addSource() {},
        addLayer() {},
        addControl() {},
        remove() {},
      }),
    })
    destroy = app.destroy

    return {
      root,
      form: root.querySelector<HTMLFormElement>('form.poi-form')!,
    }
  }

  function findButton(container: HTMLElement, text: string): HTMLButtonElement {
    const button = Array.from(container.querySelectorAll('button')).find(
      (candidate) => candidate.textContent?.trim() === text,
    )
    if (!button) {
      throw new Error(`Bouton « ${text} » introuvable`)
    }
    return button
  }

  function setField(form: HTMLFormElement, name: string, value: string) {
    const input = form.querySelector<HTMLInputElement>(`input[name="${name}"]`)!
    input.value = value
    input.dispatchEvent(new Event('input', { bubbles: true }))
  }

  function getPoi(): HTMLElement | null {
    return root?.querySelector<HTMLElement>('.editor-container [data-type="poi"]') ?? null
  }

  function createPoi(rootElement: HTMLElement, form: HTMLFormElement, label = 'Gare de Lyon') {
    findButton(rootElement, 'Insérer un POI').click()
    setField(form, 'label', label)
    setField(form, 'lat', '45.7605')
    setField(form, 'lng', '4.8594')
    findButton(form, 'Insérer').click()
    expect(getPoi()?.textContent).toContain(label)
  }

  async function flushAsync() {
    await new Promise((resolve) => setTimeout(resolve, 0))
  }

  it.each([
    {
      state: 'résultats',
      body: [
        {
          display_name: 'Gare de Lyon, Paris',
          lat: '48.8443',
          lon: '2.3744',
        },
      ],
    },
    { state: 'message', body: [] },
  ])('efface les $state de recherche quand un POI existant est ouvert', async ({ state, body }) => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse(body))
    const { root: rootElement, form } = setup(fetchImpl)
    createPoi(rootElement, form)

    findButton(rootElement, 'Insérer un POI').click()
    setField(form, 'search', 'Gare')
    findButton(form, 'Rechercher').click()
    await flushAsync()

    const results = form.querySelector<HTMLElement>('.poi-search-results')!
    const status = form.querySelector<HTMLElement>('.poi-search-status')!
    if (state === 'résultats') {
      expect(results.hidden).toBe(false)
      expect(results.children).toHaveLength(1)
    } else {
      expect(status.hidden).toBe(false)
      expect(status.textContent).toMatch(/aucun résultat/i)
    }

    getPoi()!.click()

    expect(results.hidden).toBe(true)
    expect(results.children).toHaveLength(0)
    expect(status.hidden).toBe(true)
    expect(status.textContent).toBe('')
    expect(findButton(form, 'Enregistrer')).toBeDefined()
  })

  it('réinitialise et ferme le formulaire lors de la création d’un nouveau document', () => {
    const { root: rootElement, form } = setup()
    createPoi(rootElement, form)
    getPoi()!.click()
    setField(form, 'label', 'Modification en cours')
    expect(findButton(form, 'Enregistrer')).toBeDefined()

    findButton(rootElement, 'Nouveau document').click()

    expect(form.hidden).toBe(true)
    expect(form.querySelector<HTMLInputElement>('input[name="label"]')!.value).toBe('')
    expect(form.querySelector<HTMLInputElement>('input[name="lat"]')!.value).toBe('')
    expect(form.querySelector<HTMLInputElement>('input[name="lng"]')!.value).toBe('')
    expect(findButton(form, 'Insérer')).toBeDefined()
    expect(getPoi()).toBeNull()
  })

  it('réinitialise et ferme le formulaire après un import de document', async () => {
    const { root: rootElement, form } = setup()
    createPoi(rootElement, form)
    getPoi()!.click()
    setField(form, 'label', 'Modification en cours')
    expect(findButton(form, 'Enregistrer')).toBeDefined()

    const incoming = {
      title: 'Voyage importé',
      version: 1,
      doc: {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [
              {
                type: 'poi',
                attrs: { label: 'POI importé', lat: '48.8566', lng: '2.3522' },
              },
            ],
          },
        ],
      },
    }
    const fileInput = rootElement.querySelector<HTMLInputElement>('input[type="file"]')!
    const file = new File([JSON.stringify(incoming)], 'voyage.json', {
      type: 'application/json',
    })
    Object.defineProperty(fileInput, 'files', { value: [file], configurable: true })
    fileInput.dispatchEvent(new Event('change'))
    await flushAsync()

    expect(form.hidden).toBe(true)
    expect(form.querySelector<HTMLInputElement>('input[name="label"]')!.value).toBe('')
    expect(form.querySelector<HTMLInputElement>('input[name="lat"]')!.value).toBe('')
    expect(form.querySelector<HTMLInputElement>('input[name="lng"]')!.value).toBe('')
    expect(findButton(form, 'Insérer')).toBeDefined()
    expect(getPoi()?.textContent).toContain('POI importé')
    expect(getPoi()?.textContent).not.toContain('Modification en cours')
  })

  it.each([{ mode: 'insertion' }, { mode: 'modification' }])(
    'n’insère ou ne modifie aucun POI quand Entrée est pressée ($mode)',
    ({ mode }) => {
      const { root: rootElement, form } = setup()
      if (mode === 'insertion') {
        findButton(rootElement, 'Insérer un POI').click()
        setField(form, 'label', 'Nouveau POI')
        setField(form, 'lat', '45.7605')
        setField(form, 'lng', '4.8594')
      } else {
        createPoi(rootElement, form)
        getPoi()!.click()
        setField(form, 'label', 'Modification en cours')
      }
      setField(form, 'search', 'Gare')

      const editorContainer = rootElement.querySelector<HTMLElement>('.editor-container')!
      const editorHtmlBeforeEnter = editorContainer.innerHTML
      const submitListener = vi.fn()
      form.addEventListener('submit', submitListener)
      const searchInput = form.querySelector<HTMLInputElement>('input[name="search"]')!
      const enterEvent = new KeyboardEvent('keydown', {
        key: 'Enter',
        bubbles: true,
        cancelable: true,
      })

      searchInput.dispatchEvent(enterEvent)

      expect(enterEvent.defaultPrevented).toBe(true)
      expect(submitListener).not.toHaveBeenCalled()
      expect(editorContainer.innerHTML).toBe(editorHtmlBeforeEnter)
      expect(form.hidden).toBe(false)
      if (mode === 'insertion') {
        expect(getPoi()).toBeNull()
      } else {
        expect(getPoi()?.textContent).toContain('Gare de Lyon')
        expect(getPoi()?.textContent).not.toContain('Modification en cours')
        expect(form.querySelector<HTMLInputElement>('input[name="label"]')!.value).toBe(
          'Modification en cours',
        )
        expect(findButton(form, 'Enregistrer')).toBeDefined()
      }
    },
  )

  it.each(['ouverture d’un POI', 'annulation', 'nouveau document'])(
    'ignore une recherche tardive après %s',
    async (context) => {
      let resolveFetch: ((response: Response) => void) | undefined
      const fetchImpl = vi.fn<typeof fetch>().mockImplementation(
        () =>
          new Promise<Response>((resolve) => {
            resolveFetch = resolve
          }),
      )
      const { root: rootElement, form } = setup(fetchImpl)
      createPoi(rootElement, form)
      findButton(rootElement, 'Insérer un POI').click()
      setField(form, 'search', 'Gare')
      findButton(form, 'Rechercher').click()
      await flushAsync()
      expect(fetchImpl).toHaveBeenCalledTimes(1)

      if (context === 'ouverture d’un POI') {
        getPoi()!.click()
      } else if (context === 'annulation') {
        findButton(form, 'Annuler').click()
      } else {
        findButton(rootElement, 'Nouveau document').click()
      }

      resolveFetch?.(
        jsonResponse([{ display_name: 'Ancien résultat', lat: '45.7578', lon: '4.8320' }]),
      )
      await flushAsync()

      const results = form.querySelector<HTMLElement>('.poi-search-results')!
      const status = form.querySelector<HTMLElement>('.poi-search-status')!
      expect(results.hidden).toBe(true)
      expect(results.children).toHaveLength(0)
      expect(status.hidden).toBe(true)
      expect(status.textContent).toBe('')
    },
  )
})
