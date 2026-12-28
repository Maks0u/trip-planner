import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { createGeocodingService } from './geocoding'
import { PoiPopoverForm } from './poi-popover-form'

function renderForm(fetchImpl?: typeof fetch) {
  const onSubmit = vi.fn()
  const geocodingService = createGeocodingService({
    storage: null,
    minIntervalMs: 0,
    fetchImpl,
  })
  render(
    <PoiPopoverForm
      geocodingService={geocodingService}
      onSubmit={onSubmit}
      onCancel={() => {}}
    />,
  )
  return { onSubmit }
}

describe('Formulaire POI', () => {
  it('ignore Entrée pendant une composition IME sans preventDefault, recherche ni soumission', async () => {
    const fetchImpl = vi.fn()
    const user = userEvent.setup()
    const { onSubmit } = renderForm(fetchImpl)

    const searchInput = screen.getByLabelText('Rechercher un lieu')
    await user.type(searchInput, 'にほん')
    const form = searchInput.closest('form')!
    const submitListener = vi.fn((event: Event) => event.preventDefault())
    form.addEventListener('submit', submitListener)

    const event = new KeyboardEvent('keydown', {
      key: 'Enter',
      code: 'Enter',
      bubbles: true,
      cancelable: true,
    })
    Object.defineProperty(event, 'isComposing', { value: true })
    const notCanceled = searchInput.dispatchEvent(event)

    expect(notCanceled).toBe(true)
    expect(event.defaultPrevented).toBe(false)
    expect(fetchImpl).not.toHaveBeenCalled()
    expect(submitListener).not.toHaveBeenCalled()
    expect(onSubmit).not.toHaveBeenCalled()
    expect(screen.getByRole('status')).toHaveTextContent('')
    expect(screen.getByLabelText('Libellé')).toBeInTheDocument()
  })

  it('porte le focus sur le libellé après choix via une ref, sans document.getElementById', async () => {
    const fetchImpl = vi.fn(
      async () =>
        new Response(
          JSON.stringify([{ display_name: 'Gare de Lyon, Paris', lat: '48.844', lon: '2.374' }]),
          { status: 200 },
        ),
    )
    const user = userEvent.setup()
    const getElementByIdSpy = vi.spyOn(document, 'getElementById')

    renderForm(fetchImpl)

    await user.type(screen.getByLabelText('Rechercher un lieu'), 'Lyon{Enter}')
    await user.click(await screen.findByRole('button', { name: 'Gare de Lyon, Paris' }))

    expect(screen.getByLabelText('Libellé')).toHaveFocus()
    expect(getElementByIdSpy).not.toHaveBeenCalled()
    getElementByIdSpy.mockRestore()
  })

  it('associe les erreurs de coordonnées aux champs Latitude et Longitude concernés', async () => {
    const user = userEvent.setup()
    renderForm()

    const latInput = screen.getByLabelText('Latitude')
    const lngInput = screen.getByLabelText('Longitude')
    await user.type(latInput, '90.01')
    await user.type(lngInput, '0')
    await user.click(screen.getByRole('button', { name: 'Insérer' }))

    const firstAlert = screen.getByRole('alert')
    expect(firstAlert).toHaveTextContent(/latitude.*entre −90 et 90/i)
    expect(latInput).toHaveAttribute('aria-invalid', 'true')
    expect(latInput).toHaveAttribute('aria-describedby', firstAlert.id)
    expect(lngInput).not.toHaveAttribute('aria-invalid')
    expect(lngInput).not.toHaveAttribute('aria-describedby')

    await user.clear(latInput)
    await user.type(latInput, '0')
    await user.clear(lngInput)
    await user.type(lngInput, '-180.5')
    await user.click(screen.getByRole('button', { name: 'Insérer' }))

    const secondAlert = screen.getByRole('alert')
    expect(secondAlert).toHaveTextContent(/longitude.*entre −180 et 180/i)
    expect(latInput).not.toHaveAttribute('aria-invalid')
    expect(latInput).not.toHaveAttribute('aria-describedby')
    expect(lngInput).toHaveAttribute('aria-invalid', 'true')
    expect(lngInput).toHaveAttribute('aria-describedby', secondAlert.id)

    await user.clear(latInput)
    await user.type(latInput, '90.01')
    await user.click(screen.getByRole('button', { name: 'Insérer' }))

    const bothAlert = screen.getByRole('alert')
    expect(bothAlert).toHaveTextContent(/latitude.*longitude/i)
    expect(latInput).toHaveAttribute('aria-invalid', 'true')
    expect(latInput).toHaveAttribute('aria-describedby', bothAlert.id)
    expect(lngInput).toHaveAttribute('aria-invalid', 'true')
    expect(lngInput).toHaveAttribute('aria-describedby', bothAlert.id)
  })
})
