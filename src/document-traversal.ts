import type { JSONContent } from '@tiptap/core'

export function walkDocument(
  node: JSONContent | undefined,
  visit: (node: JSONContent) => boolean | void,
): void {
  if (!node) return
  if (visit(node) === false) return

  if (Array.isArray(node.content)) {
    for (const child of node.content) {
      walkDocument(child, visit)
    }
  }
}

export function collectDocumentNodes(
  node: JSONContent | undefined,
  type: string,
): JSONContent[] {
  const matches: JSONContent[] = []
  walkDocument(node, (current) => {
    if (current.type === type) {
      matches.push(current)
      return false
    }
    return true
  })
  return matches
}
