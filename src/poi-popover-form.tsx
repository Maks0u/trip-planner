import { useEffect, useId, useRef, useState } from 'react'
import {
  LATITUDE_MAX,
  LATITUDE_MIN,
  LONGITUDE_MAX,
  LONGITUDE_MIN,
  validateCoordinate,
} from './coordinates'
import {
  normalizeGeocodingBaseUrl,
  type GeocodingResult,
  type GeocodingSearchOutcome,
  type GeocodingService,
} from './geocoding'
import type { PoiAttrs } from './poi'
import './poi-popover.css'

export interface PoiPopoverFormProps {
  geocodingService: GeocodingService
  onSubmit: (attrs: PoiAttrs) => void
  onCancel: () => void
  initialValues?: PoiAttrs
  submitLabel?: string
  extraActions?: React.ReactNode
  searchInputRef?: React.RefObject<HTMLInputElement | null>
}

const EMPTY_VALUES: PoiAttrs = { label: '', lat: '', lng: '' }

interface CoordinateErrors {
  lat: string | null
  lng: string | null
}

const NO_COORDINATE_ERRORS: CoordinateErrors = { lat: null, lng: null }

export function PoiPopoverForm({
  geocodingService,
  onSubmit,
  onCancel,
  initialValues,
  submitLabel = 'Insérer',
  extraActions,
  searchInputRef: externalSearchInputRef,
}: PoiPopoverFormProps) {
  const id = useId()
  const [label, setLabel] = useState(initialValues?.label ?? EMPTY_VALUES.label)
  const [lat, setLat] = useState(initialValues?.lat ?? EMPTY_VALUES.lat)
  const [lng, setLng] = useState(initialValues?.lng ?? EMPTY_VALUES.lng)
  const [query, setQuery] = useState('')
  const [urlDraft, setUrlDraft] = useState(geocodingService.getBaseUrl())
  const [urlError, setUrlError] = useState('')
  const [results, setResults] = useState<GeocodingResult[]>([])
  const [status, setStatus] = useState('')
  const [searchError, setSearchError] = useState('')
  const [coordinateErrors, setCoordinateErrors] = useState<CoordinateErrors>(NO_COORDINATE_ERRORS)
  const generationRef = useRef(0)
  const mountedRef = useRef(true)
  const internalSearchInputRef = useRef<HTMLInputElement>(null)
  const searchInputRef = externalSearchInputRef ?? internalSearchInputRef
  const labelInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      generationRef.current += 1
    }
  }, [])

  const error = [coordinateErrors.lat, coordinateErrors.lng]
    .filter((message): message is string => message !== null)
    .join(' ')
  const errorId = `${id}-error`

  const clearSearch = () => {
    generationRef.current += 1
    setResults([])
    setStatus('')
    setSearchError('')
  }

  const commitUrlDraft = (invalidateSearch: boolean): boolean => {
    const normalizedUrl = normalizeGeocodingBaseUrl(urlDraft)
    if (normalizedUrl === null) {
      setUrlError('L’URL du service de recherche est invalide.')
      return false
    }
    setUrlError('')
    setUrlDraft(normalizedUrl)
    if (normalizedUrl !== geocodingService.getBaseUrl()) {
      geocodingService.setBaseUrl(normalizedUrl)
      if (invalidateSearch) clearSearch()
    }
    return true
  }

  const runSearch = async () => {
    const generation = ++generationRef.current
    setResults([])
    setSearchError('')
    setCoordinateErrors(NO_COORDINATE_ERRORS)
    if (!commitUrlDraft(false)) {
      setStatus('')
      return
    }
    setStatus('Recherche en cours…')

    let outcome: GeocodingSearchOutcome
    try {
      outcome = await geocodingService.search(query)
    } catch {
      if (!mountedRef.current || generation !== generationRef.current) return
      setStatus('')
      setSearchError(
        'La recherche a échoué. Réessayez ou saisissez les coordonnées manuellement.',
      )
      return
    }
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
    setCoordinateErrors(NO_COORDINATE_ERRORS)
    labelInputRef.current?.focus()
  }

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const nextErrors: CoordinateErrors = {
      lat: validateCoordinate(lat, LATITUDE_MIN, LATITUDE_MAX, 'La latitude'),
      lng: validateCoordinate(lng, LONGITUDE_MIN, LONGITUDE_MAX, 'La longitude'),
    }
    if (nextErrors.lat !== null || nextErrors.lng !== null) {
      setCoordinateErrors(nextErrors)
      return
    }
    setCoordinateErrors(NO_COORDINATE_ERRORS)
    onSubmit({ label, lat, lng })
  }

  return (
    <form className="poi-popover-form" onSubmit={handleSubmit} noValidate>
      <div className="poi-search-row">
        <label htmlFor={`${id}-search`}>Rechercher un lieu</label>
        <div className="poi-search-controls">
          <input
            ref={searchInputRef}
            id={`${id}-search`}
            type="search"
            value={query}
            placeholder="Ex. Gare de Lyon"
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                if (event.nativeEvent.isComposing) return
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
          value={urlDraft}
          onChange={(event) => {
            setUrlDraft(event.target.value)
            setUrlError('')
          }}
          onBlur={() => {
            commitUrlDraft(true)
          }}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return
            if (event.nativeEvent.isComposing) return
            event.preventDefault()
            commitUrlDraft(true)
            event.currentTarget.blur()
          }}
        />
        {urlError && <p className="poi-form-error" role="alert">{urlError}</p>}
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
        ref={labelInputRef}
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
        aria-invalid={coordinateErrors.lat !== null ? 'true' : undefined}
        aria-describedby={coordinateErrors.lat !== null ? errorId : undefined}
      />

      <label htmlFor={`${id}-lng`}>Longitude</label>
      <input
        id={`${id}-lng`}
        name="lng"
        type="text"
        inputMode="decimal"
        value={lng}
        onChange={(event) => setLng(event.target.value)}
        aria-invalid={coordinateErrors.lng !== null ? 'true' : undefined}
        aria-describedby={coordinateErrors.lng !== null ? errorId : undefined}
      />

      {error && (
        <p id={errorId} className="poi-form-error" role="alert" aria-live="assertive">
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
