import { afterEach, describe, expect, it } from 'vitest'
import { mountApp } from './app'

describe('Saisie directe de POI en texte', () => {
  let root: HTMLDivElement | undefined
  let destroy: (() => void) | undefined

  afterEach(() => {
    destroy?.()
    destroy = undefined
    root?.remove()
    root = undefined
    window.localStorage.clear()
  })

  function setup() {
    window.localStorage.clear()
    root = document.createElement('div')
    document.body.appendChild(root)
    const app = mountApp(root)
    destroy = app.destroy
    return { root, editor: app.editor }
  }

  function typeText(editor: ReturnType<typeof mountApp>['editor'], text: string) {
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

  function pasteText(editor: ReturnType<typeof mountApp>['editor'], text: string) {
    const tr = editor.state.tr.insertText(text).setMeta('paste', true).setMeta('uiEvent', 'paste')
    editor.view.dispatch(tr)
  }

  function getPoiNodes(doc: ReturnType<ReturnType<typeof mountApp>['editor']['getJSON']>) {
    const nodes: Array<{ type: string; attrs?: Record<string, unknown> }> = []
    for (const block of doc.content ?? []) {
      for (const inline of block.content ?? []) {
        if (inline.type === 'poi') {
          nodes.push(inline)
        }
      }
    }
    return nodes
  }

  it('reconnaît [libellé](geo:lat,lng) à la frappe et crée un POI', () => {
    const { root, editor } = setup()

    typeText(editor, 'Visite [Tour Eiffel](geo:48.8584,2.2945)')

    const pois = getPoiNodes(editor.getJSON())
    expect(pois).toHaveLength(1)
    expect(pois[0]).toEqual({
      type: 'poi',
      attrs: {
        label: 'Tour Eiffel',
        lat: '48.8584',
        lng: '2.2945',
      },
    })

    const chip = root.querySelector('.editor-container [data-type="poi"]')
    expect(chip).not.toBeNull()
    expect(chip?.textContent).toContain('Tour Eiffel')
    expect(chip?.textContent).toContain('48.8584')
    expect(chip?.textContent).toContain('2.2945')
  })

  it('reconnaît un ou plusieurs POIs mélangés à du texte au collage', () => {
    const { editor } = setup()

    pasteText(
      editor,
      'Départ [Paris](geo:48.8566,2.3522) puis [Lyon](geo:45.7640,4.8357) arrivée',
    )

    const pois = getPoiNodes(editor.getJSON())
    expect(pois).toHaveLength(2)
    expect(pois[0].attrs).toEqual({
      label: 'Paris',
      lat: '48.8566',
      lng: '2.3522',
    })
    expect(pois[1].attrs).toEqual({
      label: 'Lyon',
      lat: '45.7640',
      lng: '4.8357',
    })
    expect(editor.getText()).toContain('Départ')
    expect(editor.getText()).toContain('puis')
    expect(editor.getText()).toContain('arrivée')
  })

  it('conserve les coordonnées vides, non numériques ou hors limites sans validation', () => {
    const { editor } = setup()

    typeText(editor, '[Lieu](geo:,) ')
    typeText(editor, '[Demi](geo:48.8,) ')
    typeText(editor, '[Texte](geo:nord,est) ')
    typeText(editor, '[Bornes](geo:120,200)')

    const pois = getPoiNodes(editor.getJSON())
    expect(pois).toHaveLength(4)
    expect(pois[0].attrs).toEqual({ label: 'Lieu', lat: '', lng: '' })
    expect(pois[1].attrs).toEqual({ label: 'Demi', lat: '48.8', lng: '' })
    expect(pois[2].attrs).toEqual({ label: 'Texte', lat: 'nord', lng: 'est' })
    expect(pois[3].attrs).toEqual({ label: 'Bornes', lat: '120', lng: '200' })
  })

  it('laisse la syntaxe incomplète ou non reconnaissable en texte ordinaire', () => {
    const { editor } = setup()

    typeText(editor, '[Paris](geo:48.8) [Paris](48.8,2.3) [Paris](geo:48.8,2.3')

    expect(getPoiNodes(editor.getJSON())).toHaveLength(0)
    expect(editor.getText()).toBe('[Paris](geo:48.8) [Paris](48.8,2.3) [Paris](geo:48.8,2.3')

    editor.commands.clearContent()
    pasteText(editor, '[Paris](geo:48.8) [Paris](48.8,2.3) [Paris](geo:48.8,2.3')

    expect(getPoiNodes(editor.getJSON())).toHaveLength(0)
    expect(editor.getText()).toBe('[Paris](geo:48.8) [Paris](48.8,2.3) [Paris](geo:48.8,2.3')
  })

  it('rend le POI saisi modifiable via le formulaire et couvert par annuler/rétablir', () => {
    const { root, editor } = setup()

    typeText(editor, '[Louvre](geo:48.8606,2.3376)')
    expect(getPoiNodes(editor.getJSON())).toHaveLength(1)

    const chip = root.querySelector<HTMLElement>('.editor-container [data-type="poi"]')
    expect(chip).not.toBeNull()
    chip!.click()

    const form = root.querySelector<HTMLFormElement>('form.poi-form')
    expect(form).not.toBeNull()
    expect(form?.hidden).toBe(false)

    const labelInput = form!.querySelector<HTMLInputElement>('input[name="label"]')!
    const latInput = form!.querySelector<HTMLInputElement>('input[name="lat"]')!
    const lngInput = form!.querySelector<HTMLInputElement>('input[name="lng"]')!

    expect(labelInput.value).toBe('Louvre')
    expect(latInput.value).toBe('48.8606')
    expect(lngInput.value).toBe('2.3376')

    labelInput.value = 'Musée du Louvre'
    form!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))

    expect(getPoiNodes(editor.getJSON())[0].attrs).toEqual({
      label: 'Musée du Louvre',
      lat: '48.8606',
      lng: '2.3376',
    })

    editor.commands.undo()
    expect(getPoiNodes(editor.getJSON())[0].attrs?.label).toBe('Louvre')

    editor.commands.redo()
    expect(getPoiNodes(editor.getJSON())[0].attrs?.label).toBe('Musée du Louvre')
  })
})
