import { serializeDocumentFile, type TripDocumentFile } from './document-file'

export function documentFileName(title: string): string {
  const slug = title
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return `${slug || 'document'}.json`
}

export function downloadDocumentFile(file: TripDocumentFile): void {
  const payload = serializeDocumentFile(file)
  const blob = new Blob([payload], { type: 'application/json' })
  const link = document.createElement('a')
  link.download = documentFileName(file.title)

  if (typeof URL.createObjectURL === 'function') {
    const url = URL.createObjectURL(blob)
    link.href = url
    document.body.appendChild(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 0)
  } else {
    link.href = `data:application/json;charset=utf-8,${encodeURIComponent(payload)}`
    document.body.appendChild(link)
    link.click()
    link.remove()
  }
}
