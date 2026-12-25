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

describe('Modification et validation de POI', () => {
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

  function openForm(container: HTMLElement) {
    const button = container.querySelector<HTMLButtonElement>('button[type="button"]')
    button!.click()
    return container.querySelector<HTMLFormElement>('form.poi-form')!
  }

  function fillAndSubmit(form: HTMLFormElement, label: string, lat: string, lng: string) {
    form.querySelector<HTMLInputElement>('input[name="label"]')!.value = label
    form.querySelector<HTMLInputElement>('input[name="lat"]')!.value = lat
    form.querySelector<HTMLInputElement>('input[name="lng"]')!.value = lng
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

  function getInputs(form: HTMLFormElement) {
    return {
      label: form.querySelector<HTMLInputElement>('input[name="label"]')!,
      lat: form.querySelector<HTMLInputElement>('input[name="lat"]')!,
      lng: form.querySelector<HTMLInputElement>('input[name="lng"]')!,
    }
  }

  function getErrorElement(form: HTMLFormElement) {
    return form.querySelector<HTMLElement>('[role="alert"]')
  }

  it('clic sur un POI ouvre le formulaire pré-rempli et ne modifie que le POI cliqué', () => {
    const { root, editor } = setup()

    fillAndSubmit(openForm(root), 'Place Bellecour', '45.7578', '4.8320')
    fillAndSubmit(openForm(root), 'Place Bellecour', '45.7578', '4.8320')

    const chips = root.querySelectorAll<HTMLElement>('.editor-container [data-type="poi"]')
    expect(chips).toHaveLength(2)

    chips[0].dispatchEvent(new MouseEvent('click', { bubbles: true }))

    const form = root.querySelector<HTMLFormElement>('form.poi-form')!
    expect(form.hidden).toBe(false)
    const inputs = getInputs(form)
    expect(inputs.label.type).toBe('text')
    expect(inputs.lat.type).toBe('text')
    expect(inputs.lng.type).toBe('text')
    expect(inputs.label.value).toBe('Place Bellecour')
    expect(inputs.lat.value).toBe('45.7578')
    expect(inputs.lng.value).toBe('4.8320')

    fillAndSubmit(form, 'Bellecour Sud', '45.7570', '4.8325')

    expect(form.hidden).toBe(true)
    const pois = getPoiNodes(editor.getJSON())
    expect(pois).toHaveLength(2)
    expect(pois[0].attrs).toEqual({
      label: 'Bellecour Sud',
      lat: '45.7570',
      lng: '4.8325',
    })
    expect(pois[1].attrs).toEqual({
      label: 'Place Bellecour',
      lat: '45.7578',
      lng: '4.8320',
    })
  })

  it('annuler en mode édition ferme le formulaire sans modifier le POI', () => {
    const { root, editor } = setup()

    fillAndSubmit(openForm(root), 'Fourvière', '45.7623', '4.8226')

    const chip = root.querySelector<HTMLElement>('.editor-container [data-type="poi"]')!
    chip.dispatchEvent(new MouseEvent('click', { bubbles: true }))

    const form = root.querySelector<HTMLFormElement>('form.poi-form')!
    const inputs = getInputs(form)
    inputs.label.value = 'Modifié'

    const cancelButton = Array.from(form.querySelectorAll<HTMLButtonElement>('button[type="button"]')).find(
      (btn) => btn.textContent?.trim() === 'Annuler',
    )!
    cancelButton.click()

    expect(form.hidden).toBe(true)
    expect(getPoiNodes(editor.getJSON())[0].attrs).toEqual({
      label: 'Fourvière',
      lat: '45.7623',
      lng: '4.8226',
    })
  })

  it('accepte les bornes numériques incluses (-90, 90, -180, 180)', () => {
    const { root, editor } = setup()

    fillAndSubmit(openForm(root), 'Min', '-90', '-180')
    fillAndSubmit(openForm(root), 'Max', '90', '180')

    const pois = getPoiNodes(editor.getJSON())
    expect(pois).toHaveLength(2)
    expect(pois[0].attrs).toEqual({ label: 'Min', lat: '-90', lng: '-180' })
    expect(pois[1].attrs).toEqual({ label: 'Max', lat: '90', lng: '180' })
  })

  it('refuse les valeurs numériques hors limites avec un message explicite', () => {
    const { root, editor } = setup()

    for (const [lat, lng] of [
      ['-90.1', '0'],
      ['90.1', '0'],
      ['0', '-180.1'],
      ['0', '180.1'],
    ]) {
      const form = openForm(root)
      fillAndSubmit(form, 'Invalide', lat, lng)

      expect(form.hidden).toBe(false)
      const error = getErrorElement(form)
      expect(error).not.toBeNull()
      expect(error!.hidden).toBe(false)
      expect(error!.textContent?.trim().length).toBeGreaterThan(0)
      expect(getInputs(form).lat.value).toBe(lat)
      expect(getInputs(form).lng.value).toBe(lng)
      expect(getPoiNodes(editor.getJSON())).toHaveLength(0)
    }
  })

  it('conserve les valeurs vides et non numériques lors de la création et de la modification', () => {
    const { root, editor } = setup()

    fillAndSubmit(openForm(root), 'À préciser', 'environ 45°N', '')
    expect(getPoiNodes(editor.getJSON())[0].attrs).toEqual({
      label: 'À préciser',
      lat: 'environ 45°N',
      lng: '',
    })

    const chip = root.querySelector<HTMLElement>('.editor-container [data-type="poi"]')!
    chip.dispatchEvent(new MouseEvent('click', { bubbles: true }))

    const form = root.querySelector<HTMLFormElement>('form.poi-form')!
    expect(getInputs(form).lat.value).toBe('environ 45°N')
    expect(getInputs(form).lng.value).toBe('')

    fillAndSubmit(form, 'À préciser', 'nord de Lyon', 'à vérifier')
    expect(form.hidden).toBe(true)
    expect(getPoiNodes(editor.getJSON())[0].attrs).toEqual({
      label: 'À préciser',
      lat: 'nord de Lyon',
      lng: 'à vérifier',
    })
  })

  it('affiche un POI existant hors limites et empêche sa validation sans correction', () => {
    const { root, editor } = setup()

    editor.commands.insertContent({
      type: 'poi',
      attrs: { label: 'Corrompu', lat: '95', lng: '-200' },
    })

    const chip = root.querySelector<HTMLElement>('.editor-container [data-type="poi"]')!
    chip.dispatchEvent(new MouseEvent('click', { bubbles: true }))

    const form = root.querySelector<HTMLFormElement>('form.poi-form')!
    expect(form.hidden).toBe(false)
    expect(getInputs(form).label.value).toBe('Corrompu')
    expect(getInputs(form).lat.value).toBe('95')
    expect(getInputs(form).lng.value).toBe('-200')

    // Validation refusée tant que les valeurs restent hors limites
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    expect(form.hidden).toBe(false)
    const error = getErrorElement(form)
    expect(error).not.toBeNull()
    expect(error!.hidden).toBe(false)
    expect(getPoiNodes(editor.getJSON())[0].attrs).toEqual({
      label: 'Corrompu',
      lat: '95',
      lng: '-200',
    })

    // Correction puis enregistrement accepté
    fillAndSubmit(form, 'Corrigé', '45.5', '4.8')
    expect(form.hidden).toBe(true)
    expect(getPoiNodes(editor.getJSON())[0].attrs).toEqual({
      label: 'Corrigé',
      lat: '45.5',
      lng: '4.8',
    })
  })

  it('couvre insertion et modification de POI avec annuler et rétablir', () => {
    const { root, editor } = setup()

    fillAndSubmit(openForm(root), 'Gare', '45.7605', '4.8594')
    expect(getPoiNodes(editor.getJSON())).toHaveLength(1)

    const chip = root.querySelector<HTMLElement>('.editor-container [data-type="poi"]')!
    chip.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    const form = root.querySelector<HTMLFormElement>('form.poi-form')!
    fillAndSubmit(form, 'Gare Part-Dieu', '45.7606', '4.8595')

    expect(getPoiNodes(editor.getJSON())[0].attrs).toEqual({
      label: 'Gare Part-Dieu',
      lat: '45.7606',
      lng: '4.8595',
    })

    // Annule la modification
    editor.commands.undo()
    expect(getPoiNodes(editor.getJSON())[0].attrs).toEqual({
      label: 'Gare',
      lat: '45.7605',
      lng: '4.8594',
    })

    // Annule l'insertion
    editor.commands.undo()
    expect(getPoiNodes(editor.getJSON())).toHaveLength(0)

    // Rétablit l'insertion
    editor.commands.redo()
    expect(getPoiNodes(editor.getJSON())[0].attrs).toEqual({
      label: 'Gare',
      lat: '45.7605',
      lng: '4.8594',
    })

    // Rétablit la modification
    editor.commands.redo()
    expect(getPoiNodes(editor.getJSON())[0].attrs).toEqual({
      label: 'Gare Part-Dieu',
      lat: '45.7606',
      lng: '4.8595',
    })
  })
})
