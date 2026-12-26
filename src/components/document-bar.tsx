import { useRef } from 'react'
import type { ChangeEvent } from 'react'

export interface DocumentBarProps {
  title: string
  error: string | null
  warning: string | null
  onTitleChange: (title: string) => void
  onNewDocument: () => void
  onImportFile: (file: File) => void
  onExport: () => void
}

export function DocumentBar({
  title,
  error,
  warning,
  onTitleChange,
  onNewDocument,
  onImportFile,
  onExport,
}: DocumentBarProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget
    const file = input.files?.[0]
    if (!file) return
    try {
      onImportFile(file)
    } finally {
      input.value = ''
    }
  }

  return (
    <div className="document-bar">
      <div className="document-bar-main">
        <div className="document-title-field">
          <label htmlFor="document-title">Titre du document</label>
          <input
            id="document-title"
            type="text"
            value={title}
            placeholder="Sans titre"
            onChange={(event) => onTitleChange(event.target.value)}
          />
        </div>

        <div className="document-actions">
          <button type="button" className="btn" onClick={onNewDocument}>
            Nouveau document
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => {
              if (fileInputRef.current) fileInputRef.current.value = ''
              fileInputRef.current?.click()
            }}
          >
            Importer
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            aria-label="Fichier JSON à importer"
            className="document-file-input"
            onChange={handleFileChange}
          />
          <button type="button" className="btn" onClick={onExport}>
            Exporter
          </button>
        </div>
      </div>

      {error !== null && (
        <p className="document-error" role="alert">
          {error}
        </p>
      )}
      {warning !== null && (
        <p className="document-warning" role="alert">
          {warning}
        </p>
      )}
    </div>
  )
}
