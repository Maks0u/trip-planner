import type { Node as PMNode } from "@tiptap/pm/model"
import { clsx, type ClassValue } from "clsx"
import {
  AllSelection,
  NodeSelection,
  TextSelection,
} from "@tiptap/pm/state"
import type { Editor } from "@tiptap/react"

export function cn(...inputs: ClassValue[]): string {
  return clsx(inputs)
}

const MAC_SYMBOLS: Record<string, string> = {
  mod: "⌘",
  command: "⌘",
  meta: "⌘",
  ctrl: "⌃",
  control: "⌃",
  alt: "⌥",
  option: "⌥",
  shift: "⇧",
  backspace: "Del",
  delete: "⌦",
  enter: "⏎",
  escape: "⎋",
  capslock: "⇪",
} as const

function isMac(): boolean {
  return (
    typeof navigator !== "undefined" &&
    navigator.platform.toLowerCase().includes("mac")
  )
}

function formatShortcutKey(
  key: string,
  mac: boolean,
  capitalize: boolean = true
) {
  if (mac) {
    const lowerKey = key.toLowerCase()
    return MAC_SYMBOLS[lowerKey] || (capitalize ? key.toUpperCase() : key)
  }
  return capitalize ? key.charAt(0).toUpperCase() + key.slice(1) : key
}

export const parseShortcutKeys = (props: {
  shortcutKeys: string | undefined
  delimiter?: string
  capitalize?: boolean
}) => {
  const { shortcutKeys, delimiter = "+", capitalize = true } = props
  if (!shortcutKeys) return []

  return shortcutKeys
    .split(delimiter)
    .map((key) => key.trim())
    .map((key) => formatShortcutKey(key, isMac(), capitalize))
}

export const isMarkInSchema = (
  markName: string,
  editor: Editor | null
): boolean => {
  if (!editor?.schema) return false
  return editor.schema.spec.marks.get(markName) !== undefined
}

export const isNodeInSchema = (
  nodeName: string,
  editor: Editor | null
): boolean => {
  if (!editor?.schema) return false
  return editor.schema.spec.nodes.get(nodeName) !== undefined
}

export function isValidPosition(pos: number | null | undefined): pos is number {
  return typeof pos === "number" && pos >= 0
}

function findNodeAtPosition(editor: Editor, position: number) {
  try {
    return editor.state.doc.nodeAt(position)
  } catch {
    return null
  }
}

export function findNodePosition(props: {
  editor: Editor | null
  node?: PMNode | null
  nodePos?: number | null
}): { pos: number; node: PMNode } | null {
  const { editor, node, nodePos } = props
  if (!editor || !editor.state?.doc) return null

  const hasValidNode = node !== undefined && node !== null
  const hasValidPos = isValidPosition(nodePos)
  if (!hasValidNode && !hasValidPos) return null

  if (hasValidNode) {
    let foundPos = -1
    let foundNode: PMNode | null = null
    editor.state.doc.descendants((currentNode, pos) => {
      if (currentNode === node) {
        foundPos = pos
        foundNode = currentNode
        return false
      }
      return true
    })
    if (foundPos !== -1 && foundNode !== null) {
      return { pos: foundPos, node: foundNode }
    }
  }

  if (hasValidPos) {
    const nodeAtPos = findNodeAtPosition(editor, nodePos!)
    if (nodeAtPos) return { pos: nodePos!, node: nodeAtPos }
  }

  return null
}

export function isNodeTypeSelected(
  editor: Editor | null,
  nodeTypeNames: string[] = [],
  checkAncestorNodes: boolean = false
): boolean {
  if (!editor || !editor.state.selection) return false
  const { selection } = editor.state
  if (selection.empty) return false

  const matches = (node: PMNode) =>
    nodeTypeNames.some(
      (name) => node.type.name === name || node.type.isInGroup(name)
    )

  if (selection instanceof NodeSelection) {
    const selectedNode = selection.node
    return selectedNode ? matches(selectedNode) : false
  }

  if (checkAncestorNodes) {
    const { $from } = selection
    for (let depth = $from.depth; depth > 0; depth--) {
      if (matches($from.node(depth))) return true
    }
  }
  return false
}

export function selectionWithinConvertibleTypes(
  editor: Editor,
  types: string[] = []
): boolean {
  if (!editor || types.length === 0) return false

  const { state } = editor
  const { selection } = state
  const allowed = new Set(types)

  if (selection instanceof NodeSelection) {
    const nodeType = selection.node?.type?.name
    return !!nodeType && allowed.has(nodeType)
  }

  if (selection instanceof TextSelection || selection instanceof AllSelection) {
    let valid = true
    state.doc.nodesBetween(selection.from, selection.to, (node) => {
      if (node.isTextblock && !allowed.has(node.type.name)) {
        valid = false
        return false
      }
      return valid
    })
    return valid
  }

  return false
}

export function getSelectedBlockNodes(editor: Editor): PMNode[] {
  const { doc } = editor.state
  const { from, to } = editor.state.selection

  const blocks: PMNode[] = []
  const seen = new Set<number>()

  doc.nodesBetween(from, to, (node, pos) => {
    if (!node.isBlock) return
    if (!seen.has(pos)) {
      seen.add(pos)
      blocks.push(node)
    }
    return false
  })

  return blocks
}
