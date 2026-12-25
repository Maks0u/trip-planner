import { afterEach, describe, expect, it } from 'vitest'
import { mountApp } from './app'

describe('Insertion de POI', () => {
  let root: HTMLDivElement | undefined
  let destroy: (() => void) | undefined

  afterEach(() => {
    destroy?.()
    destroy = undefined
    root?.remove()
    root = undefined
  })

  function setup() {
    root = document.createElement('div')
    document.body.appendChild(root)
    const app = mountApp(root)
    destroy = app.destroy
    return { root, editor: app.editor }
  }

  function openForm(container: HTMLElement) {
    const button = container.querySelector<HTMLButtonElement>('button[type="button"]')
    expect(button).not.toBeNull()
    expect(button?.textContent).toContain('Insérer un POI')
    button!.click()

    const form = container.querySelector<HTMLFormElement>('form.poi-form')
    expect(form).not.toBeNull()
    expect(form?.hidden).toBe(false)
    return form!
  }

  function fillAndSubmit(form: HTMLFormElement, label: string, lat: string, lng: string) {
    const labelInput = form.querySelector<HTMLInputElement>('input[name="label"]')!
    const latInput = form.querySelector<HTMLInputElement>('input[name="lat"]')!
    const lngInput = form.querySelector<HTMLInputElement>('input[name="lng"]')!

    labelInput.value = label
    latInput.value = lat
    lngInput.value = lng

    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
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

  it('ouvre le formulaire et insère un POI à la position du curseur', () => {
    const { root, editor } = setup()

    editor.commands.insertContent('Départ ')
    const form = openForm(root)
    fillAndSubmit(form, 'Gare de Lyon', '45.7605', '4.8594')

    expect(form.hidden).toBe(true)

    const pois = getPoiNodes(editor.getJSON())
    expect(pois).toHaveLength(1)
    expect(pois[0]).toEqual({
      type: 'poi',
      attrs: {
        label: 'Gare de Lyon',
        lat: '45.7605',
        lng: '4.8594',
      },
    })

    const chip = root.querySelector('.editor-container [data-type="poi"]')
    expect(chip).not.toBeNull()
    expect(chip?.textContent).toContain('Gare de Lyon')
    expect(chip?.textContent).toContain('45.7605')
    expect(chip?.textContent).toContain('4.8594')
  })

  it('conserve les valeurs vides ou non numériques sans erreur ni transformation', () => {
    const { root, editor } = setup()

    const form = openForm(root)
    fillAndSubmit(form, '', 'environ 45°N', 'à préciser')

    const pois = getPoiNodes(editor.getJSON())
    expect(pois).toHaveLength(1)
    expect(pois[0].attrs).toEqual({
      label: '',
      lat: 'environ 45°N',
      lng: 'à préciser',
    })

    const form2 = openForm(root)
    fillAndSubmit(form2, 'Lieu sans coordonnées', '', '')

    const poisAfter = getPoiNodes(editor.getJSON())
    expect(poisAfter).toHaveLength(2)
    expect(poisAfter[1].attrs).toEqual({
      label: 'Lieu sans coordonnées',
      lat: '',
      lng: '',
    })
  })

  it('garde deux définitions identiques distinctes et indépendantes', () => {
    const { root, editor } = setup()

    const form1 = openForm(root)
    fillAndSubmit(form1, 'Place Bellecour', '45.7578', '4.8320')

    const form2 = openForm(root)
    fillAndSubmit(form2, 'Place Bellecour', '45.7578', '4.8320')

    const pois = getPoiNodes(editor.getJSON())
    expect(pois).toHaveLength(2)
    expect(pois[0]).not.toBe(pois[1])
    expect(pois[0].attrs).toEqual(pois[1].attrs)

    const chips = root.querySelectorAll('.editor-container [data-type="poi"]')
    expect(chips).toHaveLength(2)
  })

  it('affiche un rendu compact et permet de supprimer le POI comme contenu du document', () => {
    const { root, editor } = setup()

    const form = openForm(root)
    fillAndSubmit(form, 'Vieux Lyon', '45.7621', '4.8270')

    expect(root.querySelectorAll('.editor-container [data-type="poi"]')).toHaveLength(1)

    // Sélectionne le nœud POI (position 1 dans le premier paragraphe) et le supprime
    editor.commands.setNodeSelection(1)
    editor.commands.deleteSelection()

    expect(getPoiNodes(editor.getJSON())).toHaveLength(0)
    expect(root.querySelectorAll('.editor-container [data-type="poi"]')).toHaveLength(0)
  })
})
