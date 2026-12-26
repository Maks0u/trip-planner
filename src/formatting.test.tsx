import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { App } from './App'
import { noopMapFactory } from './test/fake-map'

describe('Toolbar Simple Editor', () => {
  it('applique les titres H1, H5, H6 et revient au paragraphe avec focus rendu à l’éditeur', async () => {
    const user = userEvent.setup()
    const { container } = render(<App storage={null} mapFactory={noopMapFactory} />)
    const editor = screen.getByLabelText('Contenu du voyage')
    await user.click(editor)

    await user.click(screen.getByRole('button', { name: 'Titres' }))
    await user.click(await screen.findByText('Titre 1'))
    expect(container.querySelector('h1')).not.toBeNull()
    await waitFor(() => expect(editor).toHaveFocus())

    await user.click(screen.getByRole('button', { name: 'Titres' }))
    await user.click(await screen.findByText('Titre 5'))
    expect(container.querySelector('h5')).not.toBeNull()
    await waitFor(() => expect(editor).toHaveFocus())

    await user.click(screen.getByRole('button', { name: 'Titres' }))
    await user.click(await screen.findByText('Titre 6'))
    expect(container.querySelector('h6')).not.toBeNull()

    await user.click(screen.getByRole('button', { name: 'Paragraphe' }))
    expect(container.querySelector('h6')).toBeNull()
    await waitFor(() => expect(editor).toHaveFocus())
  })

  it('reflète les états actifs gras/italique/liste et gère annuler/rétablir au clavier', async () => {
    const user = userEvent.setup()
    render(<App storage={null} mapFactory={noopMapFactory} />)
    const editor = screen.getByLabelText('Contenu du voyage')
    await user.click(editor)

    const bold = screen.getByRole('button', { name: 'Gras' })
    await user.click(bold)
    expect(bold).toHaveAttribute('aria-pressed', 'true')
    await waitFor(() => expect(editor).toHaveFocus())

    const italic = screen.getByRole('button', { name: 'Italique' })
    await user.click(italic)
    expect(italic).toHaveAttribute('aria-pressed', 'true')
    await waitFor(() => expect(editor).toHaveFocus())

    const list = screen.getByRole('button', { name: 'Liste à puces' })
    await user.click(list)
    expect(list).toHaveAttribute('aria-pressed', 'true')

    const undo = screen.getByRole('button', { name: 'Annuler' })
    expect(undo).toBeEnabled()
    await user.click(undo)
    await waitFor(() => expect(editor).toHaveFocus())

    const redo = screen.getByRole('button', { name: 'Rétablir' })
    expect(redo).toBeEnabled()
    await user.click(redo)
    await waitFor(() => expect(editor).toHaveFocus())

    // Navigation horizontale cohérente dans la toolbar.
    const titles = screen.getByRole('button', { name: 'Titres' })
    titles.focus()
    await user.keyboard('{ArrowRight}')
    expect(screen.getByRole('button', { name: 'Paragraphe' })).toHaveFocus()
  })
})
