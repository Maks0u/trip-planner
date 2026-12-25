import type { Editor } from '@tiptap/core'
import { createListenerRegistry } from '../event-listeners'

export interface EditorToolbarOptions {
  editor: Editor
  leadingElement?: HTMLElement
}

export interface EditorToolbar {
  element: HTMLElement
  destroy: () => void
}

type EditorChain = ReturnType<Editor['chain']>

interface ToolbarAction {
  label: string
  icon: readonly string[]
  run: (focusEditor: boolean) => void
  isActive?: (editor: Editor) => boolean
  isDisabled?: (editor: Editor) => boolean
}

interface ToolbarGroup {
  label: string
  actions: ToolbarAction[]
}

export function createEditorToolbar({
  editor,
  leadingElement,
}: EditorToolbarOptions): EditorToolbar {
  const listeners = createListenerRegistry()
  const container = document.createElement('div')
  container.className = 'toolbar'
  container.setAttribute('role', 'group')
  container.setAttribute('aria-label', 'Actions de l’éditeur')

  const toolbar = document.createElement('div')
  toolbar.className = 'toolbar-formatting'
  toolbar.setAttribute('role', 'toolbar')
  toolbar.setAttribute('aria-label', 'Mise en forme du document')

  if (leadingElement) {
    container.appendChild(leadingElement)
  }
  container.appendChild(toolbar)

  const runCommand = (focusEditor: boolean, command: (chain: EditorChain) => void) => {
    const chain = editor.chain()
    if (focusEditor) {
      chain.focus()
    }
    command(chain)
  }

  const groups: ToolbarGroup[] = [
    {
      label: 'Blocs',
      actions: [
        {
          label: 'Paragraphe',
          icon: ['M5 5h14', 'M5 10h14', 'M5 15h14', 'M5 20h9'],
          run: (focusEditor) =>
            runCommand(focusEditor, (chain) => {
              chain.setParagraph().run()
            }),
          isActive: (currentEditor) => currentEditor.isActive('paragraph'),
        },
        {
          label: 'Titre',
          icon: ['M5 5v14', 'M5 12h5', 'M10 5v14', 'M14 19h6', 'M17 15h3l-3 4h3'],
          run: (focusEditor) =>
            runCommand(focusEditor, (chain) => {
              chain.toggleHeading({ level: 2 }).run()
            }),
          isActive: (currentEditor) => currentEditor.isActive('heading', { level: 2 }),
        },
        {
          label: 'Sous-titre',
          icon: ['M5 5v14', 'M5 12h5', 'M10 5v14', 'M14 15h6', 'M14 19h6', 'M17 15v4'],
          run: (focusEditor) =>
            runCommand(focusEditor, (chain) => {
              chain.toggleHeading({ level: 3 }).run()
            }),
          isActive: (currentEditor) => currentEditor.isActive('heading', { level: 3 }),
        },
      ],
    },
    {
      label: 'Style du texte',
      actions: [
        {
          label: 'Gras',
          icon: ['M7 5h6a3 3 0 0 1 0 6H7z', 'M7 11h7a3 3 0 0 1 0 6H7z'],
          run: (focusEditor) =>
            runCommand(focusEditor, (chain) => {
              chain.toggleBold().run()
            }),
          isActive: (currentEditor) => currentEditor.isActive('bold'),
        },
        {
          label: 'Italique',
          icon: ['M10 5h8', 'M6 19h8', 'M14 5l-4 14'],
          run: (focusEditor) =>
            runCommand(focusEditor, (chain) => {
              chain.toggleItalic().run()
            }),
          isActive: (currentEditor) => currentEditor.isActive('italic'),
        },
      ],
    },
    {
      label: 'Liste',
      actions: [
        {
          label: 'Liste à puces',
          icon: ['M9 6h11', 'M9 12h11', 'M9 18h11', 'M4 6h.01', 'M4 12h.01', 'M4 18h.01'],
          run: (focusEditor) =>
            runCommand(focusEditor, (chain) => {
              chain.toggleBulletList().run()
            }),
          isActive: (currentEditor) => currentEditor.isActive('bulletList'),
        },
      ],
    },
    {
      label: 'Historique',
      actions: [
        {
          label: 'Annuler',
          icon: ['M9 7 4 12l5 5', 'M4 12h9a6 6 0 0 1 6 6'],
          run: (focusEditor) =>
            runCommand(focusEditor, (chain) => {
              chain.undo().run()
            }),
          isDisabled: (currentEditor) => !currentEditor.can().undo(),
        },
        {
          label: 'Rétablir',
          icon: ['m15 7 5 5-5 5', 'M20 12h-9a6 6 0 0 0-6 6'],
          run: (focusEditor) =>
            runCommand(focusEditor, (chain) => {
              chain.redo().run()
            }),
          isDisabled: (currentEditor) => !currentEditor.can().redo(),
        },
      ],
    },
  ]

  const buttons: Array<{ button: HTMLButtonElement; action: ToolbarAction }> = []

  for (const [groupIndex, group] of groups.entries()) {
    if (groupIndex > 0) {
      const separator = document.createElement('div')
      separator.className = 'toolbar-separator'
      separator.setAttribute('aria-hidden', 'true')
      toolbar.appendChild(separator)
    }

    const groupElement = document.createElement('div')
    groupElement.className = 'toolbar-group'
    groupElement.setAttribute('role', 'group')
    groupElement.setAttribute('aria-label', group.label)

    for (const action of group.actions) {
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'btn toolbar-button'
      button.dataset.toolbarAction = action.label
      button.setAttribute('aria-label', action.label)
      button.title = action.label
      button.appendChild(createIcon(action.icon))
      groupElement.appendChild(button)
      buttons.push({ button, action })
      listeners.listen(button, 'click', (event: MouseEvent) => {
        action.run(event.detail !== 0)
      })
    }

    toolbar.appendChild(groupElement)
  }

  let activeButton: HTMLButtonElement | null = null

  const enabledButtons = () =>
    buttons.map(({ button }) => button).filter((button) => !button.disabled)

  const updateRovingTabIndex = (preferred?: HTMLButtonElement) => {
    const enabled = enabledButtons()
    if (preferred && !preferred.disabled) {
      activeButton = preferred
    }
    if (!activeButton || activeButton.disabled || !enabled.includes(activeButton)) {
      activeButton = enabled[0] ?? null
    }
    for (const { button } of buttons) {
      button.tabIndex = button === activeButton && !button.disabled ? 0 : -1
    }
  }

  const focusNextEnabledButton = (current: HTMLButtonElement) => {
    const currentIndex = buttons.findIndex(({ button }) => button === current)
    for (let offset = 1; offset <= buttons.length; offset += 1) {
      const candidate = buttons[(currentIndex + offset) % buttons.length]?.button
      if (candidate && !candidate.disabled) {
        candidate.focus()
        return
      }
    }
  }

  for (const { button, action } of buttons) {
    listeners.listen(button, 'focus', () => {
      activeButton = button
      updateRovingTabIndex(button)
    })
    listeners.listen(button, 'keydown', (event: KeyboardEvent) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault()
        action.run(false)
      }
    })
  }

  listeners.listen(toolbar, 'keydown', (event: KeyboardEvent) => {
    const current = buttons.find(({ button }) => button === event.target)?.button
    if (!current || event.key === 'Tab') return

    const enabled = enabledButtons()
    const currentIndex = enabled.indexOf(current)
    if (currentIndex === -1) return

    let next: HTMLButtonElement | undefined
    if (event.key === 'ArrowRight') {
      next = enabled[(currentIndex + 1) % enabled.length]
    } else if (event.key === 'ArrowLeft') {
      next = enabled[(currentIndex - 1 + enabled.length) % enabled.length]
    } else if (event.key === 'Home') {
      next = enabled[0]
    } else if (event.key === 'End') {
      next = enabled[enabled.length - 1]
    } else {
      return
    }

    if (!next) return
    event.preventDefault()
    activeButton = next
    updateRovingTabIndex(next)
    next.focus()
  })

  const syncState = () => {
    const focusedButton = buttons.find(({ button }) => button === document.activeElement)?.button

    for (const { button, action } of buttons) {
      if (action.isActive) {
        const active = action.isActive(editor)
        button.setAttribute('aria-pressed', String(active))
        button.classList.toggle('is-active', active)
      }
      if (action.isDisabled) {
        button.disabled = action.isDisabled(editor)
      }
    }
    updateRovingTabIndex()
    if (focusedButton?.disabled) {
      focusNextEnabledButton(focusedButton)
    }
  }

  listeners.listen(editor, 'transaction', syncState)
  syncState()

  return {
    element: container,
    destroy() {
      listeners.dispose()
    },
  }
}

function createIcon(paths: readonly string[]): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('fill', 'none')
  svg.setAttribute('stroke', 'currentColor')
  svg.setAttribute('stroke-width', '1.8')
  svg.setAttribute('stroke-linecap', 'round')
  svg.setAttribute('stroke-linejoin', 'round')
  svg.setAttribute('aria-hidden', 'true')
  svg.setAttribute('focusable', 'false')
  svg.classList.add('toolbar-icon')

  for (const pathData of paths) {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
    path.setAttribute('d', pathData)
    svg.appendChild(path)
  }

  return svg
}
