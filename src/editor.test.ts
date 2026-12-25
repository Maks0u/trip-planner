import { afterEach, describe, expect, it } from 'vitest'
import { createEditor } from './editor'

describe('Éditeur de voyage', () => {
  let container: HTMLDivElement | undefined
  let destroy: (() => void) | undefined

  afterEach(() => {
    destroy?.()
    destroy = undefined
    container?.remove()
    container = undefined
  })

  it('démarre vierge puis permet de saisir et modifier un paragraphe', () => {
    container = document.createElement('div')
    document.body.appendChild(container)

    const editor = createEditor(container)
    destroy = () => editor.destroy()

    const editable = container.querySelector('[contenteditable="true"]')
    expect(editable).not.toBeNull()
    expect(editable?.textContent).toBe('')
    expect(editable?.querySelectorAll('p')).toHaveLength(1)

    editor.commands.insertContent('Premier jour à Lyon.')
    expect(editable?.querySelector('p')?.textContent).toBe('Premier jour à Lyon.')
    expect(editor.getText()).toBe('Premier jour à Lyon.')

    editor.commands.setContent('Deuxième jour à Marseille.')
    expect(editable?.querySelectorAll('p')).toHaveLength(1)
    expect(editable?.querySelector('p')?.textContent).toBe('Deuxième jour à Marseille.')
    expect(editor.getText()).toBe('Deuxième jour à Marseille.')
  })
})
