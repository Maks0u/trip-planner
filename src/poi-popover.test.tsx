import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { App } from './App'
import type { GeocodingServiceOptions } from './geocoding'
import { noopMapFactory } from './test/fake-map'

function renderApp(geocoding?: GeocodingServiceOptions) {
  return render(
    <App
      storage={null}
      mapFactory={noopMapFactory}
      geocoding={{
        storage: null,
        minIntervalMs: 0,
        ...geocoding,
      }}
      confirm={() => true}
    />,
  )
}

async function openCreatePopover(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Insérer un POI' }))
  await screen.findByLabelText('Libellé')
  await waitFor(() => expect(screen.getByLabelText('Rechercher un lieu')).toHaveFocus())
}

describe('Popover de création POI', () => {
  it('porte le focus sur la recherche à l’ouverture via une ref sans document.getElementById', async () => {
    const user = userEvent.setup()
    renderApp()
    const getElementByIdSpy = vi.spyOn(document, 'getElementById')

    await user.click(screen.getByRole('button', { name: 'Insérer un POI' }))
    await screen.findByLabelText('Libellé')

    await waitFor(() => expect(screen.getByLabelText('Rechercher un lieu')).toHaveFocus())
    expect(getElementByIdSpy).not.toHaveBeenCalled()
    getElementByIdSpy.mockRestore()
  })

  it('démarre vierge, insère à la position mémorisée et un undo préserve le texte adjacent', async () => {
    const user = userEvent.setup()
    const { container } = renderApp()
    const editor = screen.getByLabelText('Contenu du voyage')
    await user.click(editor)
    await user.keyboard('AB{ArrowLeft}')

    await openCreatePopover(user)
    expect(screen.getByLabelText('Libellé')).toHaveValue('')
    expect(screen.getByLabelText('Latitude')).toHaveValue('')
    await user.type(screen.getByLabelText('Libellé'), 'Paris')
    await user.type(screen.getByLabelText('Latitude'), '90')
    await user.type(screen.getByLabelText('Longitude'), '-180')
    await user.click(screen.getByRole('button', { name: 'Insérer' }))

    await waitFor(() => expect(screen.queryByLabelText('Libellé')).toBeNull())
    expect(editor.textContent).toContain('Paris')
    expect(editor).toHaveFocus()
    const chip = container.querySelector('[data-type="poi"]')!
    expect(chip).toHaveAttribute('title', '90, -180')

    await user.keyboard('{Control>}z{/Control}')
    await waitFor(() => expect(editor.textContent).toBe('AB'))
  })

  it('refuse les nombres hors bornes avec alerte et conserve les valeurs, accepte bornes, vide et non numérique', async () => {
    const user = userEvent.setup()
    renderApp()

    await openCreatePopover(user)
    await user.type(screen.getByLabelText('Libellé'), 'Invalide')
    await user.type(screen.getByLabelText('Latitude'), '90.01')
    await user.type(screen.getByLabelText('Longitude'), '0')
    await user.click(screen.getByRole('button', { name: 'Insérer' }))
    expect(screen.getByRole('alert').textContent).toMatch(/latitude.*entre −90 et 90/i)
    expect(screen.getByLabelText('Latitude')).toHaveValue('90.01')
    expect(screen.getByLabelText('Libellé')).toHaveValue('Invalide')

    await user.clear(screen.getByLabelText('Latitude'))
    await user.type(screen.getByLabelText('Latitude'), '-90')
    await user.clear(screen.getByLabelText('Longitude'))
    await user.type(screen.getByLabelText('Longitude'), '-180.5')
    await user.click(screen.getByRole('button', { name: 'Insérer' }))
    expect(screen.getByRole('alert').textContent).toMatch(/longitude.*entre −180 et 180/i)

    await user.clear(screen.getByLabelText('Longitude'))
    await user.type(screen.getByLabelText('Longitude'), 'pas-un-nombre')
    await user.click(screen.getByRole('button', { name: 'Insérer' }))
    await waitFor(() => expect(screen.queryByLabelText('Libellé')).toBeNull())
    expect(document.querySelector('[data-type="poi"]')).toHaveAttribute('title', '-90, pas-un-nombre')

    await openCreatePopover(user)
    expect(screen.getByLabelText('Libellé')).toHaveValue('')
    await user.click(screen.getByRole('button', { name: 'Insérer' }))
    await waitFor(() => expect(screen.queryByLabelText('Libellé')).toBeNull())
    expect(document.querySelectorAll('[data-type="poi"]')).toHaveLength(2)
  })

  it('recherche au clic et par Entrée sans soumettre, préremplit et applique les paramètres d’URL', async () => {
    const fetchImpl = vi.fn(async (..._args: Parameters<typeof fetch>) =>
      new Response(
        JSON.stringify([
          { display_name: 'Gare de Lyon, Paris', lat: '48.844', lon: '2.374' },
        ]),
        { status: 200 },
      ),
    )
    const user = userEvent.setup()
    renderApp({ fetchImpl, baseUrl: 'https://nominatim.example/search' })

    await openCreatePopover(user)
    const details = screen.getByText('Paramètres du service de recherche')
    await user.click(details)
    const urlInput = screen.getByLabelText('URL du service de recherche')
    await user.clear(urlInput)
    await user.type(urlInput, 'https://custom.example/nominatim')
    expect(screen.getByText('OpenStreetMap')).toBeVisible()

    const searchInput = screen.getByLabelText('Rechercher un lieu')
    await user.type(searchInput, 'Lyon{Enter}')
    await waitFor(() => expect(fetchImpl).toHaveBeenCalledTimes(1))
    expect(String(fetchImpl.mock.calls[0][0])).toContain('https://custom.example/nominatim')
    expect(String(fetchImpl.mock.calls[0][0])).toContain('q=Lyon')
    expect(await screen.findByText(/1 résultat trouvé/)).toBeInTheDocument()
    expect(screen.queryByLabelText('Libellé')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Gare de Lyon, Paris' }))
    expect(screen.getByLabelText('Libellé')).toHaveFocus()
    expect(screen.getByLabelText('Libellé')).toHaveValue('Gare de Lyon, Paris')
    expect(screen.getByLabelText('Latitude')).toHaveValue('48.844')
    expect(screen.getByLabelText('Longitude')).toHaveValue('2.374')

    await user.clear(searchInput)
    await user.type(searchInput, 'Paris')
    await user.click(screen.getByRole('button', { name: 'Rechercher' }))
    await waitFor(() => expect(fetchImpl).toHaveBeenCalledTimes(2))
  })

  it('annonce aucun résultat et les erreurs de recherche via role=alert', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify([]), { status: 200 }))
      .mockResolvedValueOnce(new Response('bad', { status: 500 }))
    const user = userEvent.setup()
    renderApp({ fetchImpl })
    await openCreatePopover(user)
    await user.type(screen.getByLabelText('Rechercher un lieu'), 'Rien')
    await user.click(screen.getByRole('button', { name: 'Rechercher' }))
    expect(await screen.findByText(/Aucun résultat trouvé/)).toBeInTheDocument()

    await user.clear(screen.getByLabelText('Rechercher un lieu'))
    await user.type(screen.getByLabelText('Rechercher un lieu'), 'Erreur')
    await user.click(screen.getByRole('button', { name: 'Rechercher' }))
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('HTTP 500'))
  })

  it('Entrée dans le champ URL committe sans soumettre le formulaire, insérer un POI ni lancer de recherche', async () => {
    const fetchImpl = vi.fn<typeof fetch>()
    const user = userEvent.setup()
    renderApp({ fetchImpl })

    await openCreatePopover(user)
    await user.type(screen.getByLabelText('Libellé'), 'Paris')
    await user.type(screen.getByLabelText('Latitude'), '48.85')
    await user.type(screen.getByLabelText('Longitude'), '2.35')
    await user.click(screen.getByText('Paramètres du service de recherche'))
    const urlInput = screen.getByLabelText('URL du service de recherche')
    await user.clear(urlInput)
    await user.type(urlInput, 'https://custom.example/search{Enter}')

    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(screen.getByLabelText('Libellé')).toHaveValue('Paris')
    expect(document.querySelector('[data-type="poi"]')).toBeNull()
    expect(fetchImpl).not.toHaveBeenCalled()
    expect(urlInput).not.toHaveFocus()
  })

  it('abandonne par Annuler, Échap et clic extérieur sans modifier le document et rend le focus', async () => {
    const user = userEvent.setup()
    renderApp()
    const editor = screen.getByLabelText('Contenu du voyage')
    await user.click(editor)
    await user.keyboard('Texte')

    await openCreatePopover(user)
    await user.type(screen.getByLabelText('Libellé'), 'Brouillon')
    await user.click(screen.getByRole('button', { name: 'Annuler' }))
    await waitFor(() => expect(screen.queryByLabelText('Libellé')).toBeNull())
    expect(editor.textContent).toBe('Texte')
    await waitFor(() => expect(editor).toHaveFocus())

    await openCreatePopover(user)
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByLabelText('Libellé')).toBeNull())
    await waitFor(() => expect(editor).toHaveFocus())

    await openCreatePopover(user)
    await new Promise((resolve) => setTimeout(resolve, 10))
    fireEvent.pointerDown(document.body, { button: 0 })
    fireEvent.click(document.body)
    await waitFor(() => expect(screen.queryByLabelText('Libellé')).toBeNull())
    expect(editor.textContent).toBe('Texte')
  })

  it('piège le focus dans la modale et invalide une recherche en vol après fermeture/réouverture', async () => {
    let resolveFetch: ((response: Response) => void) | undefined
    const fetchImpl = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          resolveFetch = resolve
        }),
    )
    const user = userEvent.setup()
    renderApp({ fetchImpl })
    const editor = screen.getByLabelText('Contenu du voyage')

    await openCreatePopover(user)
    await user.type(screen.getByLabelText('Rechercher un lieu'), 'Ancien')
    await user.click(screen.getByRole('button', { name: 'Rechercher' }))
    expect(screen.getByRole('status')).toHaveTextContent('Recherche en cours')
    const dialog = screen.getByRole('dialog')
    for (let index = 0; index < 15; index += 1) await user.tab()
    expect(dialog.contains(document.activeElement)).toBe(true)
    expect(editor.textContent).toBe('')

    await user.click(screen.getByRole('button', { name: 'Annuler' }))
    await waitFor(() => expect(screen.queryByLabelText('Libellé')).toBeNull())
    await openCreatePopover(user)
    expect(screen.getByRole('status')).toHaveTextContent('')
    resolveFetch?.(
      new Response(JSON.stringify([{ display_name: 'Périmé', lat: '1', lon: '2' }]), {
        status: 200,
      }),
    )
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(screen.queryByRole('button', { name: 'Périmé' })).toBeNull()
    expect(screen.getByRole('status')).toHaveTextContent('')
  })

  it('ferme et réinitialise le popover au changement de documentGeneration', async () => {
    const user = userEvent.setup()
    renderApp()
    await openCreatePopover(user)
    await user.type(screen.getByLabelText('Libellé'), 'À fermer')
    fireEvent.click(screen.getByText('Nouveau document'))
    await waitFor(() => expect(screen.queryByLabelText('Libellé')).toBeNull())
    await openCreatePopover(user)
    expect(screen.getByLabelText('Libellé')).toHaveValue('')
    expect(within(screen.getByRole('dialog')).getByLabelText('Latitude')).toHaveValue('')
  })
})
