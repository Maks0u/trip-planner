import {
  parseDocumentFile,
  serializeDocumentFile,
  type TripDocumentFile,
} from './document-file'

export const DOCUMENT_STORAGE_KEY = 'trip-planner:document:v1'

export type DocumentStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

export type LoadSavedDocumentResult =
  | { ok: true; value: TripDocumentFile | null }
  | { ok: false; error: string }

export type SaveDocumentResult =
  | { ok: true }
  | { ok: false; error: string }

export function getDefaultDocumentStorage(): DocumentStorage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage
    }
  } catch {
    return null
  }
  return null
}

export function loadSavedDocument(storage: DocumentStorage | null): LoadSavedDocumentResult {
  if (storage === null) {
    return { ok: true, value: null }
  }

  let raw: string | null
  try {
    raw = storage.getItem(DOCUMENT_STORAGE_KEY)
  } catch {
    return {
      ok: false,
      error: 'Impossible de lire la sauvegarde locale. Un document vierge a été ouvert.',
    }
  }

  if (raw === null) {
    return { ok: true, value: null }
  }

  const parsed = parseDocumentFile(raw)
  if (!parsed.ok) {
    return {
      ok: false,
      error: `Impossible de restaurer la sauvegarde locale (${parsed.error}) Un document vierge a été ouvert.`,
    }
  }

  return { ok: true, value: parsed.value }
}

export function saveDocument(
  storage: DocumentStorage | null,
  file: TripDocumentFile,
): SaveDocumentResult {
  if (storage === null) {
    return {
      ok: false,
      error:
        'La sauvegarde locale a échoué : le stockage du navigateur est indisponible. Pensez à exporter votre document manuellement.',
    }
  }

  try {
    storage.setItem(DOCUMENT_STORAGE_KEY, serializeDocumentFile(file))
    return { ok: true }
  } catch (error) {
    if (isQuotaExceededError(error)) {
      return {
        ok: false,
        error:
          'La sauvegarde locale a échoué (espace de stockage du navigateur plein). Pensez à exporter votre document manuellement.',
      }
    }
    return {
      ok: false,
      error: 'La sauvegarde locale a échoué. Pensez à exporter votre document manuellement.',
    }
  }
}

function isQuotaExceededError(error: unknown): boolean {
  if (error instanceof DOMException) {
    return error.name === 'QuotaExceededError' || error.name === 'NS_ERROR_DOM_QUOTA_REACHED'
  }
  return (
    typeof error === 'object' &&
    error !== null &&
    'name' in error &&
    (error.name === 'QuotaExceededError' || error.name === 'NS_ERROR_DOM_QUOTA_REACHED')
  )
}
