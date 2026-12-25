import { afterEach, describe, expect, it } from 'vitest'
import { mountApp, type MountedApp } from '../app'

const ACTION_LABELS = [
  'Paragraphe',
  'Titre',
  'Sous-titre',
  'Gras',
  'Italique',
  'Liste à puces',
  'Annuler',
  'Rétablir',
] as const

describe('Toolbar de mise en forme', () => {
  let container: HTMLDivElement | undefined
  let app: MountedApp | undefined

  afterEach(() => {
    app?.destroy()
    app = undefined
    container?.remove()
    container = undefined
    window.localStorage.clear()
  })

  function setup() {
    container = document.createElement('div')
    document.body.appendChild(container)
    app = mountApp(container, {
      storage: null,
      geocoding: { storage: null },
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
    return { container, editor: app.editor }
  }

  function getButton(root: HTMLElement, label: string): HTMLButtonElement {
    const button = Array.from(root.querySelectorAll<HTMLButtonElement>('.toolbar button')).find(
      (candidate) => candidate.getAttribute('aria-label') === label,
    )
    if (!button) {
      throw new Error(`Bouton « ${label} » introuvable`)
    }
    return button
  }

  function pressKey(target: HTMLElement, key: string): KeyboardEvent {
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
    target.dispatchEvent(event)
    return event
  }

  it('présente les huit actions avec icônes, noms accessibles et groupes', () => {
    const { container: root } = setup()

    for (const label of ACTION_LABELS) {
      const button = getButton(root, label)
      expect(button.querySelector('svg')).not.toBeNull()
      expect(button.title).toBe(label)
    }

    expect(root.querySelectorAll('.toolbar-group')).toHaveLength(4)
    expect(root.querySelectorAll('.toolbar-separator')).toHaveLength(3)
    expect(
      Array.from(root.querySelectorAll<HTMLButtonElement>('.toolbar button')).find(
        (button) => button.textContent === 'Insérer un POI',
      )?.textContent,
    ).toBe('Insérer un POI')
  })

  it('synchronise les états actifs et la disponibilité de l’historique', () => {
    const { container: root, editor } = setup()
    const bold = getButton(root, 'Gras')
    const undo = getButton(root, 'Annuler')
    const redo = getButton(root, 'Rétablir')

    expect(undo.disabled).toBe(true)
    expect(redo.disabled).toBe(true)

    editor.commands.insertContent('Test')
    editor.commands.selectAll()
    bold.click()

    expect(editor.isActive('bold')).toBe(true)
    expect(bold.getAttribute('aria-pressed')).toBe('true')
    expect(undo.disabled).toBe(false)
    expect(redo.disabled).toBe(true)

    undo.click()
    expect(bold.getAttribute('aria-pressed')).toBe('false')
    expect(redo.disabled).toBe(false)

    redo.click()
    expect(bold.getAttribute('aria-pressed')).toBe('true')
  })

  it('navigue au clavier en ignorant les actions désactivées', () => {
    const { container: root } = setup()
    const paragraph = getButton(root, 'Paragraphe')
    const title = getButton(root, 'Titre')
    const list = getButton(root, 'Liste à puces')
    const undo = getButton(root, 'Annuler')
    const redo = getButton(root, 'Rétablir')

    paragraph.focus()
    expect(paragraph.tabIndex).toBe(0)

    pressKey(paragraph, 'ArrowRight')
    expect(document.activeElement).toBe(title)

    pressKey(title, 'End')
    expect(document.activeElement).toBe(list)

    pressKey(list, 'ArrowRight')
    expect(document.activeElement).toBe(paragraph)

    pressKey(paragraph, 'ArrowLeft')
    expect(document.activeElement).toBe(list)

    pressKey(list, 'Home')
    expect(document.activeElement).toBe(paragraph)

    expect(undo.tabIndex).toBe(-1)
    expect(redo.tabIndex).toBe(-1)
    expect(pressKey(paragraph, 'Tab').defaultPrevented).toBe(false)
  })

  it('déplace le focus vers une action active quand Annuler se désactive', () => {
    const { container: root, editor } = setup()
    editor.commands.insertContent('Test')

    const undo = getButton(root, 'Annuler')
    const redo = getButton(root, 'Rétablir')
    undo.focus()
    pressKey(undo, 'Enter')

    expect(redo.disabled).toBe(false)
    expect(document.activeElement).toBe(redo)
  })

  it('conserve le focus au clavier et le rend à l’éditeur au clic souris', async () => {
    const { container: root, editor } = setup()
    editor.commands.insertContent('Test')
    editor.commands.selectAll()

    const bold = getButton(root, 'Gras')
    bold.focus()
    pressKey(bold, 'Enter')

    expect(editor.isActive('bold')).toBe(true)
    expect(document.activeElement).toBe(bold)

    bold.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }))
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
    const editorElement = root.querySelector<HTMLElement>('.editor-container .tiptap')!
    expect(document.activeElement).toBe(editorElement)
  })
})
