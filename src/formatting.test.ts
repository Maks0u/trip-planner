import { afterEach, describe, expect, it } from 'vitest'
import { mountApp } from './app'
import { createEditor } from './editor'

describe('Organisation du document', () => {
  let container: HTMLDivElement | undefined
  let destroy: (() => void) | undefined

  afterEach(() => {
    destroy?.()
    destroy = undefined
    container?.remove()
    container = undefined
    window.localStorage.clear()
  })

  function setupEditor() {
    container = document.createElement('div')
    document.body.appendChild(container)
    const editor = createEditor(container)
    destroy = () => editor.destroy()
    return { editor, container }
  }

  function setupApp() {
    container = document.createElement('div')
    document.body.appendChild(container)
    const app = mountApp(container)
    destroy = () => app.destroy()
    return { ...app, container }
  }

  it('permet d’ajouter et de modifier des paragraphes, titres et sous-titres', () => {
    const { editor, container } = setupEditor()

    editor.chain().focus().setHeading({ level: 2 }).insertContent('Jour 1').run()
    expect(container.querySelector('h2')?.textContent).toBe('Jour 1')

    editor.chain().focus().insertContent({ type: 'heading', attrs: { level: 3 }, content: [{ type: 'text', text: 'Matin' }] }).run()
    expect(container.querySelector('h3')?.textContent).toBe('Matin')

    editor.chain().focus().insertContent({ type: 'paragraph', content: [{ type: 'text', text: 'Arrivée à la gare.' }] }).run()
    expect(container.querySelector('p')?.textContent).toBe('Arrivée à la gare.')

    editor.commands.setParagraph()
    expect(editor.isActive('paragraph')).toBe(true)
  })

  it('permet d’appliquer et de retirer le gras et l’italique', () => {
    const { editor, container } = setupEditor()

    editor.commands.insertContent('Lyon')
    editor.commands.selectAll()

    editor.commands.toggleBold()
    expect(container.querySelector('strong')?.textContent).toBe('Lyon')
    expect(editor.isActive('bold')).toBe(true)

    editor.commands.toggleItalic()
    expect(container.querySelector('em')?.textContent).toBe('Lyon')
    expect(editor.isActive('italic')).toBe(true)

    editor.commands.toggleBold()
    expect(container.querySelector('strong')).toBeNull()
    expect(editor.isActive('bold')).toBe(false)

    editor.commands.toggleItalic()
    expect(container.querySelector('em')).toBeNull()
    expect(editor.isActive('italic')).toBe(false)
  })

  it('permet de créer des listes à puces séparées par un paragraphe ou un titre', () => {
    const { editor, container } = setupEditor()

    editor.commands.setContent([
      {
        type: 'bulletList',
        content: [
          { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Départ' }] }] },
          { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Pause café' }] }] },
        ],
      },
      {
        type: 'heading',
        attrs: { level: 2 },
        content: [{ type: 'text', text: 'Après-midi' }],
      },
      {
        type: 'bulletList',
        content: [
          { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Visite musée' }] }] },
        ],
      },
    ])

    const lists = container.querySelectorAll('ul')
    expect(lists).toHaveLength(2)
    expect(lists[0].querySelectorAll('li')).toHaveLength(2)
    expect(lists[1].querySelectorAll('li')).toHaveLength(1)
    expect(container.querySelector('h2')?.textContent).toBe('Après-midi')
  })

  it('rend structurellement impossible l’imbrication d’une liste dans une autre', () => {
    const { editor, container } = setupEditor()

    editor.commands.setContent({
      type: 'bulletList',
      content: [
        { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Étape 1' }] }] },
        { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Étape 2' }] }] },
      ],
    })

    const listItemType = editor.schema.nodes.listItem
    expect(listItemType.spec.content).toBe('paragraph')

    expect(() => editor.commands.sinkListItem('listItem')).toThrow(/Invalid content for node listItem/)
    expect(container.querySelectorAll('ul ul')).toHaveLength(0)
  })

  it('permet d’annuler et de rétablir le texte, la mise en forme et les listes', () => {
    const { editor, container } = setupEditor()

    editor.commands.insertContent('Bonjour')
    expect(editor.getText()).toBe('Bonjour')

    editor.commands.undo()
    expect(editor.getText()).toBe('')

    editor.commands.redo()
    expect(editor.getText()).toBe('Bonjour')

    editor.commands.selectAll()
    editor.commands.toggleBold()
    expect(container.querySelector('strong')?.textContent).toBe('Bonjour')

    editor.commands.undo()
    expect(container.querySelector('strong')).toBeNull()

    editor.commands.redo()
    expect(container.querySelector('strong')?.textContent).toBe('Bonjour')

    editor.commands.toggleBulletList()
    expect(container.querySelector('ul')).not.toBeNull()

    editor.commands.undo()
    expect(container.querySelector('ul')).toBeNull()

    editor.commands.redo()
    expect(container.querySelector('ul')).not.toBeNull()
  })

  it('expose les boutons de mise en forme et d’historique dans la barre d’outils', () => {
    const { editor, container } = setupApp()

    const toolbar = container.querySelector('.toolbar')
    expect(toolbar).not.toBeNull()

    const byLabel = (label: string) =>
      Array.from(toolbar!.querySelectorAll('button')).find(
        (button) => button.getAttribute('aria-label') === label,
      )

    expect(byLabel('Paragraphe')).toBeDefined()
    expect(byLabel('Titre')).toBeDefined()
    expect(byLabel('Sous-titre')).toBeDefined()
    expect(byLabel('Gras')).toBeDefined()
    expect(byLabel('Italique')).toBeDefined()
    expect(byLabel('Liste à puces')).toBeDefined()
    expect(byLabel('Annuler')).toBeDefined()
    expect(byLabel('Rétablir')).toBeDefined()

    editor.commands.insertContent('Test')
    editor.commands.selectAll()
    byLabel('Gras')!.click()
    expect(container.querySelector('strong')?.textContent).toBe('Test')

    byLabel('Annuler')!.click()
    expect(container.querySelector('strong')).toBeNull()

    byLabel('Rétablir')!.click()
    expect(container.querySelector('strong')?.textContent).toBe('Test')
  })
})
