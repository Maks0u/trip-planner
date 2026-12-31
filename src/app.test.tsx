import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { App } from './App'
import { noopMapFactory } from './test/fake-map'

describe('Shell React de l’application', () => {
  it('affiche la zone de bandeau, la grille éditeur/carte et la toolbar francisée sans contrôle retiré', async () => {
    const { container } = render(<App storage={null} mapFactory={noopMapFactory} />)

    expect(screen.getByLabelText('Barre de document')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Éditeur du voyage' })).toBeInTheDocument()
    expect(await screen.findByRole('region', { name: 'Carte des POIs' })).toBeInTheDocument()

    const toolbar = screen.getByRole('toolbar', { name: 'Mise en forme du document' })
    expect(toolbar).toBeInTheDocument()
    for (const label of [
      'Titres',
      'Paragraphe',
      'Gras',
      'Italique',
      'Liste à puces',
      'Annuler',
      'Rétablir',
    ]) {
      expect(screen.getByRole('button', { name: label })).toBeInTheDocument()
    }

    expect(screen.getByLabelText('Contenu du voyage')).toHaveClass('tiptap', 'ProseMirror')
    expect(screen.getByRole('button', { name: 'Titres' })).toHaveAttribute('aria-haspopup', 'menu')
    expect(container.querySelector('.tiptap-toolbar')).not.toBeNull()
    expect(screen.queryByRole('button', { name: /Liste numérotée|Liste de tâches|Thème|Code|Lien/i })).toBeNull()
  })

  it('nettoie le DOM de l’éditeur lors du démontage', () => {
    const { container, unmount } = render(<App storage={null} mapFactory={noopMapFactory} />)
    expect(container.querySelector('.ProseMirror')).not.toBeNull()
    unmount()
    expect(container).toBeEmptyDOMElement()
  })
})
