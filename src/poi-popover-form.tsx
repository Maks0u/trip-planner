import { useEffect, useId, useRef, useState } from 'react'
import {
  LATITUDE_MAX,
  LATITUDE_MIN,
  LONGITUDE_MAX,
  LONGITUDE_MIN,
  validateCoordinate,
} from './coordinates'
import type { GeocodingResult, GeocodingService } from './geocoding'
import type { PoiAttrs } from './poi'
import './poi-popover.css'

export interface PoiPopoverFormProps {
  geocodingService: GeocodingService
  onSubmit: (attrs: PoiAttrs) => void
  onCancel: () => void
  initialValues?: PoiAttrs
  submitLabel?: string
  extraActions?: React.ReactNode
}

const EMPTY_VALUES: PoiAttrs = { label: '', lat: '', lng: '' }

export function PoiPopoverForm({
  geocodingService,
  onSubmit,
  onCancel,
  initialValues,
  submitLabel = 'Insérer',
  extraActions,
}: PoiPopoverFormProps) {
  const id = useId()
  const [label, setLabel] = useState(initialValues?.label ?? EMPTY_VALUES.label)
  const [lat, setLat] = useState(initialValues?.lat ?? EMPTY_VALUES.lat)
  const [lng, setLng] = useState(initialValues?.lng ?? EMPTY_VALUES.lng)
  const [query, setQuery] = useState('')
  const [baseUrl, setBaseUrl] = useState(geocodingService.getBaseUrl())
  const [results, setResults] = useState<GeocodingResult[]>([])
  const [status, setStatus] = useState('')
  const [searchError, setSearchError] = useState('')
  const [error, setError] = useState('')
  const generationRef = useRef(0)
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      generationRef.current += 1
    }
  }, [])

  const clearSearch = () => {
    generationRef.current += 1
    setResults([])
    setStatus('')
    setSearchError('')
  }

  const runSearch = async () => {
    const generation = ++generationRef.current
    geocodingService.setBaseUrl(baseUrl)
    setResults([])
    setSearchError('')
    setError('')
    setStatus('Recherche en cours…')

    const outcome = await geocodingService.search(query)
    if (!mountedRef.current || generation !== generationRef.current) return

    if (!outcome.ok) {
      setStatus('')
      setSearchError(outcome.message)
      return
    }
    setResults(outcome.results)
    setStatus(
      outcome.results.length === 0
        ? 'Aucun résultat trouvé. Vous pouvez modifier votre recherche ou saisir les coordonnées manuellement.'
        : `${outcome.results.length} résultat${outcome.results.length > 1 ? 's' : ''} trouvé${outcome.results.length > 1 ? 's' : ''}.`,
    )
  }

  const chooseResult = (result: GeocodingResult) => {
    setLabel(result.displayName)
    setLat(result.lat)
    setLng(result.lng)
    setError('')
    document.getElementById(`${id}-label`)?.focus()
  }

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const errors = [
      validateCoordinate(lat, LATITUDE_MIN, LATITUDE_MAX, 'La latitude'),
      validateCoordinate(lng, LONGITUDE_MIN, LONGITUDE_MAX, 'La longitude'),
    ].filter((message): message is string => message !== null)
    if (errors.length > 0) {
      setError(errors.join(' '))
      return
    }
    setError('')
    onSubmit({ label, lat, lng })
  }

  return (
    <form className="poi-popover-form" onSubmit={handleSubmit} noValidate>
      <div className="poi-search-row">
        <label htmlFor={`${id}-search`}>Rechercher un lieu</label>
        <div className="poi-search-controls">
          <input
            id={`${id}-search`}
            type="search"
            autoFocus
            value={query}
            placeholder="Ex. Gare de Lyon"
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                void runSearch()
              }
            }}
          />
          <button type="button" onClick={() => void runSearch()}>
            Rechercher
          </button>
        </div>
      </div>

      <details className="poi-search-settings">
        <summary>Paramètres du service de recherche</summary>
        <label htmlFor={`${id}-url`}>URL du service de recherche</label>
        <input
          id={`${id}-url`}
          type="url"
          value={baseUrl}
          onChange={(event) => {
            setBaseUrl(event.target.value)
            geocodingService.setBaseUrl(event.target.value)
            clearSearch()
          }}
        />
      </details>

      <p className="poi-search-status" role="status" aria-live="polite">
        {status}
      </p>
      {searchError && <p className="poi-form-error" role="alert">{searchError}</p>}
      {results.length > 0 && (
        <ul className="poi-search-results">
          {results.map((result, index) => (
            <li key={`${result.displayName}-${index}`}>
              <button type="button" onClick={() => chooseResult(result)}>
                {result.displayName}
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="poi-search-attribution">
        Données de recherche : ©{' '}
        <a
          href="https://www.openstreetmap.org/copyright"
          target="_blank"
          rel="noopener noreferrer"
        >
          OpenStreetMap
        </a>{' '}
        — licence ODbL
      </p>

      <label htmlFor={`${id}-label`}>Libellé</label>
      <input
        id={`${id}-label`}
        name="label"
        type="text"
        value={label}
        onChange={(event) => setLabel(event.target.value)}
      />

      <label htmlFor={`${id}-lat`}>Latitude</label>
      <input
        id={`${id}-lat`}
        name="lat"
        type="text"
        inputMode="decimal"
        value={lat}
        onChange={(event) => setLat(event.target.value)}
      />

      <label htmlFor={`${id}-lng`}>Longitude</label>
      <input
        id={`${id}-lng`}
        name="lng"
        type="text"
        inputMode="decimal"
        value={lng}
        onChange={(event) => setLng(event.target.value)}
      />

      {error && (
        <p className="poi-form-error" role="alert" aria-live="assertive">
          {error}
        </p>
      )}

      <div className="poi-form-actions">
        <button type="submit">{submitLabel}</button>
        <button type="button" onClick={onCancel}>
          Annuler
        </button>
        {extraActions}
      </div>
    </form>
  )
}
