import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { GEOCODING_BASE_URL_STORAGE_KEY, createGeocodingService, type GeocodingCacheStorage } from './geocoding'
import { PoiPopoverForm } from './poi-popover-form'

function createTrackingStorage() {
  const data = new Map<string, string>()
  const setItem = vi.fn((key: string, value: string) => {
    data.set(key, value)
  })
  const storage: GeocodingCacheStorage = {
    getItem: (key) => data.get(key) ?? null,
    setItem,
    removeItem: (key) => {
      data.delete(key)
    },
  }
  return { data, setItem, storage }
}

function renderForm(
  options: {
    fetchImpl?: typeof fetch
    storage?: GeocodingCacheStorage | null
    baseUrl?: string
    requestTimeoutMs?: number
  } = {},
) {
  const onSubmit = vi.fn()
  const geocodingService = createGeocodingService({
    storage: options.storage === undefined ? null : options.storage,
    baseUrl: options.baseUrl,
    minIntervalMs: 0,
    fetchImpl: options.fetchImpl,
    requestTimeoutMs: options.requestTimeoutMs,
  })
  render(
    <PoiPopoverForm
      geocodingService={geocodingService}
      onSubmit={onSubmit}
      onCancel={() => {}}
    />,
  )
  return { onSubmit, geocodingService }
}

describe('Formulaire POI', () => {
  it('ignore Entrée pendant une composition IME sans preventDefault, recherche ni soumission', async () => {
    const fetchImpl = vi.fn()
    const user = userEvent.setup()
    const { onSubmit } = renderForm({ fetchImpl })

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

    renderForm({ fetchImpl })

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

  it('Entrée dans le champ URL committe et normalise l’URL, persiste une seule fois, blur et ne soumet ni ne recherche', async () => {
    const fetchImpl = vi.fn<typeof fetch>()
    const storage = createTrackingStorage()
    const user = userEvent.setup()
    const { onSubmit, geocodingService } = renderForm({
      fetchImpl,
      storage: storage.storage,
      baseUrl: 'https://nominatim.example/search',
    })

    await user.click(screen.getByText('Paramètres du service de recherche'))
    const urlInput = screen.getByLabelText('URL du service de recherche')
    const form = urlInput.closest('form')!
    const submitListener = vi.fn((event: Event) => event.preventDefault())
    form.addEventListener('submit', submitListener)

    await user.clear(urlInput)
    await user.type(urlInput, 'https://custom.example/nominatim/')
    expect(storage.data.get(GEOCODING_BASE_URL_STORAGE_KEY)).toBeUndefined()
    expect(fetchImpl).not.toHaveBeenCalled()

    await user.type(urlInput, '{Enter}')

    expect(submitListener).not.toHaveBeenCalled()
    expect(onSubmit).not.toHaveBeenCalled()
    expect(fetchImpl).not.toHaveBeenCalled()
    expect(urlInput).not.toHaveFocus()
    expect(urlInput).toHaveValue('https://custom.example/nominatim')
    expect(geocodingService.getBaseUrl()).toBe('https://custom.example/nominatim')
    expect(storage.data.get(GEOCODING_BASE_URL_STORAGE_KEY)).toBe('https://custom.example/nominatim')
    expect(
      storage.setItem.mock.calls.filter(([key]) => key === GEOCODING_BASE_URL_STORAGE_KEY),
    ).toHaveLength(1)
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('ne persiste ni n’utilise une URL partielle ou invalide à la frappe, au blur, à Entrée ou à la recherche', async () => {
    const fetchImpl = vi.fn<typeof fetch>()
    const storage = createTrackingStorage()
    const user = userEvent.setup()
    const { geocodingService } = renderForm({
      fetchImpl,
      storage: storage.storage,
      baseUrl: 'https://valid.example/search',
    })

    await user.click(screen.getByText('Paramètres du service de recherche'))
    const urlInput = screen.getByLabelText('URL du service de recherche')
    await user.clear(urlInput)
    await user.type(urlInput, 'https://')
    expect(storage.setItem).not.toHaveBeenCalled()

    await user.type(urlInput, '{Enter}')
    expect(storage.setItem).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent(/URL du service de recherche est invalide/i)
    expect(geocodingService.getBaseUrl()).toBe('https://valid.example/search')

    await user.type(screen.getByLabelText('Rechercher un lieu'), 'Lyon')
    await user.click(screen.getByRole('button', { name: 'Rechercher' }))
    expect(fetchImpl).not.toHaveBeenCalled()
    expect(storage.setItem).not.toHaveBeenCalled()
    expect(geocodingService.getBaseUrl()).toBe('https://valid.example/search')
    expect(screen.getByRole('status')).toHaveTextContent('')
    expect(screen.getByRole('alert')).toHaveTextContent(/URL du service de recherche est invalide/i)
  })

  it('persiste l’URL valide au blur et au lancement d’une recherche', async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () =>
      new Response(JSON.stringify([{ display_name: 'Lyon, France', lat: '45.7578', lon: '4.8320' }]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    )
    const storage = createTrackingStorage()
    const user = userEvent.setup()
    const { geocodingService } = renderForm({
      fetchImpl,
      storage: storage.storage,
      requestTimeoutMs: 10_000,
    })

    await user.click(screen.getByText('Paramètres du service de recherche'))
    const urlInput = screen.getByLabelText('URL du service de recherche')
    await user.clear(urlInput)
    await user.type(urlInput, 'https://blur.example/search/')
    expect(storage.data.get(GEOCODING_BASE_URL_STORAGE_KEY)).toBeUndefined()

    fireEvent.blur(urlInput)
    expect(storage.data.get(GEOCODING_BASE_URL_STORAGE_KEY)).toBe('https://blur.example/search')
    expect(geocodingService.getBaseUrl()).toBe('https://blur.example/search')

    await user.type(screen.getByLabelText('Rechercher un lieu'), 'Lyon')
    await user.clear(urlInput)
    await user.type(urlInput, 'https://search.example/nominatim/')
    expect(storage.data.get(GEOCODING_BASE_URL_STORAGE_KEY)).toBe('https://blur.example/search')
    expect(fetchImpl).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Rechercher' }))

    await vi.waitFor(() => expect(fetchImpl).toHaveBeenCalledTimes(1))
    expect(String(fetchImpl.mock.calls[0]?.[0])).toContain('https://search.example/nominatim')
    expect(storage.data.get(GEOCODING_BASE_URL_STORAGE_KEY)).toBe(
      'https://search.example/nominatim',
    )
    expect(geocodingService.getBaseUrl()).toBe('https://search.example/nominatim')
  })

  it('affiche le message de timeout dédié et retire l’état de recherche en cours', async () => {
    vi.useFakeTimers()
    try {
      const fetchImpl = vi.fn<typeof fetch>(() => new Promise<Response>(() => {}))
      renderForm({ fetchImpl, requestTimeoutMs: 500 })

      const searchInput = screen.getByLabelText('Rechercher un lieu')
      fireEvent.change(searchInput, { target: { value: 'Lyon' } })
      fireEvent.click(screen.getByRole('button', { name: 'Rechercher' }))
      expect(screen.getByRole('status')).toHaveTextContent('Recherche en cours')

      await act(async () => {
        await vi.advanceTimersByTimeAsync(500)
      })

      expect(screen.getByRole('status')).toHaveTextContent('')
      expect(screen.getByRole('alert')).toHaveTextContent(/délai/i)
      expect(screen.getByLabelText('Libellé')).toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })
})
