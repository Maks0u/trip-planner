import { afterEach, describe, expect, it, vi } from 'vitest'
import { mountApp } from './app'

describe('Cycle de vie du montage', () => {
  let root: HTMLDivElement | undefined
  let destroy: (() => void) | undefined

  afterEach(() => {
    destroy?.()
    destroy = undefined
    root?.remove()
    root = undefined
  })

  it('retire les écouteurs DOM lors de la destruction', () => {
    root = document.createElement('div')
    document.body.appendChild(root)
    const confirm = vi.fn(() => false)
    const app = mountApp(root, { storage: null, confirm })
    destroy = app.destroy

    const openButton = findButton(root, 'Insérer un POI')
    const newDocumentButton = findButton(root, 'Nouveau document')
    const form = root.querySelector<HTMLFormElement>('form.poi-form')!
    root.querySelector<HTMLInputElement>('input[name="title"]')!.value = 'Brouillon'

    app.destroy()
    destroy = undefined

    openButton.click()
    newDocumentButton.click()

    expect(form.hidden).toBe(true)
    expect(confirm).not.toHaveBeenCalled()
  })
})

function findButton(root: HTMLElement, text: string): HTMLButtonElement {
  const button = Array.from(root.querySelectorAll<HTMLButtonElement>('button')).find(
    (candidate) => candidate.textContent?.trim() === text,
  )
  if (!button) {
    throw new Error(`Bouton « ${text} » introuvable`)
  }
  return button
}
