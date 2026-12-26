import type { JSONContent } from '@tiptap/core'
import { isJsonObject } from './json'

export const DOCUMENT_FORMAT_VERSION = 1

export interface TripDocumentFile {
  title: string
  version: 1
  doc: JSONContent
}

export type ParseResult =
  | { ok: true; value: TripDocumentFile }
  | { ok: false; error: string }

const ROOT_KEYS = new Set(['title', 'version', 'doc'])
const TYPE_CONTENT_KEYS = new Set(['type', 'content'])
const HEADING_KEYS = new Set(['type', 'attrs', 'content'])
const HEADING_ATTR_KEYS = new Set(['level'])
const TEXT_KEYS = new Set(['type', 'text', 'marks'])
const MARK_KEYS = new Set(['type'])
const POI_NODE_KEYS = new Set(['type', 'attrs'])
const MARK_TYPES = new Set(['bold', 'italic'])
const POI_ATTR_KEYS = new Set(['label', 'lat', 'lng'])
const ALLOWED_HEADING_LEVELS = new Set([1, 2, 3, 4, 5, 6])

export function serializeDocumentFile(file: TripDocumentFile): string {
  return JSON.stringify(file, null, 2)
}

export function parseDocumentFile(raw: string): ParseResult {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return { ok: false, error: 'Le fichier ne contient pas un JSON valide.' }
  }

  if (!isJsonObject(parsed)) {
    return { ok: false, error: 'Le fichier doit contenir un objet JSON à la racine.' }
  }

  const unknownRootKey = findUnknownKey(parsed, ROOT_KEYS)
  if (unknownRootKey !== null) {
    return {
      ok: false,
      error: `Propriété racine non prise en charge : « ${unknownRootKey} ».`,
    }
  }

  if (parsed.version !== DOCUMENT_FORMAT_VERSION) {
    return {
      ok: false,
      error: `Version de format non prise en charge (attendu : ${DOCUMENT_FORMAT_VERSION}).`,
    }
  }

  if (typeof parsed.title !== 'string') {
    return { ok: false, error: 'Le titre du document doit être une chaîne de caractères.' }
  }

  const docError = validateDocNode(parsed.doc)
  if (docError !== null) {
    return { ok: false, error: docError }
  }

  return {
    ok: true,
    value: {
      title: parsed.title,
      version: DOCUMENT_FORMAT_VERSION,
      doc: parsed.doc as JSONContent,
    },
  }
}

export function isDocumentDirty(title: string, doc: JSONContent): boolean {
  if (title !== '') {
    return true
  }

  const content = doc.content
  if (!content || content.length === 0) {
    return false
  }

  if (content.length === 1 && content[0]?.type === 'paragraph') {
    const inlineContent = content[0].content
    if (!inlineContent || inlineContent.length === 0) {
      return false
    }
    return inlineContent.some((node) => node.type !== 'text' || (node.text ?? '') !== '')
  }

  return true
}

function findUnknownKey(record: Record<string, unknown>, allowed: Set<string>): string | null {
  for (const key of Object.keys(record)) {
    if (!allowed.has(key)) {
      return key
    }
  }
  return null
}

function validateDocNode(node: unknown): string | null {
  if (!isJsonObject(node) || node.type !== 'doc') {
    return 'Le champ « doc » doit être un objet ProseMirror de type « doc ».'
  }

  const unknownKey = findUnknownKey(node, TYPE_CONTENT_KEYS)
  if (unknownKey !== null) {
    return `Clé non prise en charge sur « doc » : « ${unknownKey} ».`
  }

  if (!Array.isArray(node.content)) {
    return 'Le champ « doc.content » doit être un tableau.'
  }

  for (const child of node.content) {
    const err = validateBlockNode(child)
    if (err !== null) {
      return err
    }
  }

  return null
}

function validateBlockNode(node: unknown): string | null {
  if (!isJsonObject(node) || typeof node.type !== 'string') {
    return 'Nœud de bloc invalide dans le document.'
  }

  switch (node.type) {
    case 'paragraph':
      return validateParagraphNode(node)
    case 'heading':
      return validateHeadingNode(node)
    case 'bulletList':
      return validateBulletListNode(node)
    default:
      return `Type de nœud non pris en charge : « ${node.type} ».`
  }
}

function validateParagraphNode(node: Record<string, unknown>): string | null {
  const unknownKey = findUnknownKey(node, TYPE_CONTENT_KEYS)
  if (unknownKey !== null) {
    return `Clé non prise en charge sur « paragraph » : « ${unknownKey} ».`
  }

  return validateOptionalInlineContent(node.content, 'paragraph')
}

function validateHeadingNode(node: Record<string, unknown>): string | null {
  const unknownKey = findUnknownKey(node, HEADING_KEYS)
  if (unknownKey !== null) {
    return `Clé non prise en charge sur « heading » : « ${unknownKey} ».`
  }

  if (!isJsonObject(node.attrs)) {
    return 'Le nœud « heading » doit contenir un objet « attrs » avec un niveau pris en charge.'
  }

  const unknownAttr = findUnknownKey(node.attrs, HEADING_ATTR_KEYS)
  if (unknownAttr !== null) {
    return `Attribut non pris en charge sur « heading » : « ${unknownAttr} ».`
  }

  if (typeof node.attrs.level !== 'number' || !ALLOWED_HEADING_LEVELS.has(node.attrs.level)) {
    return 'Niveau de titre non pris en charge (seuls les niveaux 1 à 6 sont acceptés).'
  }

  return validateOptionalInlineContent(node.content, 'heading')
}

function validateBulletListNode(node: Record<string, unknown>): string | null {
  const unknownKey = findUnknownKey(node, TYPE_CONTENT_KEYS)
  if (unknownKey !== null) {
    return `Clé non prise en charge sur « bulletList » : « ${unknownKey} ».`
  }

  if (!Array.isArray(node.content)) {
    return 'Le nœud « bulletList » doit contenir un tableau « content ».'
  }

  for (const child of node.content) {
    const err = validateListItemNode(child)
    if (err !== null) {
      return err
    }
  }

  return null
}

function validateListItemNode(node: unknown): string | null {
  if (!isJsonObject(node) || node.type !== 'listItem') {
    return 'Une liste à puces ne peut contenir que des nœuds « listItem ».'
  }

  const unknownKey = findUnknownKey(node, TYPE_CONTENT_KEYS)
  if (unknownKey !== null) {
    return `Clé non prise en charge sur « listItem » : « ${unknownKey} ».`
  }

  if (!Array.isArray(node.content) || node.content.length !== 1) {
    return 'Chaque élément de liste doit contenir exactement un paragraphe (listes imbriquées non prises en charge).'
  }

  const onlyChild = node.content[0]
  if (!isJsonObject(onlyChild) || onlyChild.type !== 'paragraph') {
    return 'Chaque élément de liste doit contenir uniquement un paragraphe (listes imbriquées non prises en charge).'
  }

  return validateParagraphNode(onlyChild)
}

function validateOptionalInlineContent(content: unknown, parentType: string): string | null {
  if (content === undefined) {
    return null
  }

  if (!Array.isArray(content)) {
    return `Le champ « content » du nœud « ${parentType} » doit être un tableau.`
  }

  for (const child of content) {
    const err = validateInlineNode(child)
    if (err !== null) {
      return err
    }
  }

  return null
}

function validateInlineNode(node: unknown): string | null {
  if (!isJsonObject(node) || typeof node.type !== 'string') {
    return 'Nœud en ligne invalide dans le document.'
  }

  switch (node.type) {
    case 'text':
      return validateTextNode(node)
    case 'poi':
      return validatePoiNode(node)
    default:
      return `Type de nœud non pris en charge : « ${node.type} ».`
  }
}

function validateTextNode(node: Record<string, unknown>): string | null {
  const unknownKey = findUnknownKey(node, TEXT_KEYS)
  if (unknownKey !== null) {
    return `Clé non prise en charge sur « text » : « ${unknownKey} ».`
  }

  if (typeof node.text !== 'string') {
    return 'Le nœud « text » doit contenir un champ « text » de type chaîne.'
  }

  if (node.marks !== undefined) {
    if (!Array.isArray(node.marks)) {
      return 'Le champ « marks » d’un nœud « text » doit être un tableau.'
    }

    for (const mark of node.marks) {
      if (!isJsonObject(mark) || typeof mark.type !== 'string') {
        return 'Marque invalide dans le document.'
      }

      const unknownMarkKey = findUnknownKey(mark, MARK_KEYS)
      if (unknownMarkKey !== null) {
        return `Clé non prise en charge sur la marque « ${mark.type} » : « ${unknownMarkKey} ».`
      }

      if (!MARK_TYPES.has(mark.type)) {
        return `Marque non prise en charge : « ${mark.type} ».`
      }
    }
  }

  return null
}

function validatePoiNode(node: Record<string, unknown>): string | null {
  const unknownKey = findUnknownKey(node, POI_NODE_KEYS)
  if (unknownKey !== null) {
    return `Clé non prise en charge sur « poi » : « ${unknownKey} ».`
  }

  if (node.attrs === undefined) {
    return null
  }

  if (!isJsonObject(node.attrs)) {
    return 'Le champ « attrs » d’un nœud « poi » doit être un objet.'
  }

  const unknownAttr = findUnknownKey(node.attrs, POI_ATTR_KEYS)
  if (unknownAttr !== null) {
    return `Attribut non pris en charge sur « poi » : « ${unknownAttr} ».`
  }

  for (const key of POI_ATTR_KEYS) {
    if (key in node.attrs && typeof node.attrs[key] !== 'string') {
      return `L’attribut « ${key} » d’un nœud « poi » doit être une chaîne de caractères.`
    }
  }

  return null
}
