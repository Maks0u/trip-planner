import { InputRule, Node, PasteRule } from '@tiptap/core'
import { ReactNodeViewRenderer } from '@tiptap/react'
import type { NodeType } from '@tiptap/pm/model'
import { NodeSelection } from '@tiptap/pm/state'
import { PoiChip } from './poi-chip'
import { formatPoiLabel } from './poi-label'


const POI_INPUT_REGEX = /\[([^\]]*)\]\(geo:([^,)]*),([^)]*)\)$/
const POI_PASTE_REGEX = /\[([^\]]*)\]\(geo:([^,)]*),([^)]*)\)/g

export interface PoiAttrs {
  label: string
  lat: string
  lng: string
}

function createGeoSyntaxHandler(nodeType: NodeType): InputRule['handler'] {
  return ({ state, range, match }) => {
    const [, label, lat, lng] = match
    const attrs: PoiAttrs = { label, lat, lng }
    const node = nodeType.create(attrs)
    state.tr.replaceWith(range.from, range.to, node)
  }
}

export const PoiNode = Node.create({
  name: 'poi',
  priority: 1000,
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,

  addAttributes() {
    return {
      label: {
        default: '',
        parseHTML: (element) => element.getAttribute('data-label') ?? '',
        renderHTML: (attributes) => ({ 'data-label': attributes.label }),
      },
      lat: {
        default: '',
        parseHTML: (element) => element.getAttribute('data-lat') ?? '',
        renderHTML: (attributes) => ({ 'data-lat': attributes.lat }),
      },
      lng: {
        default: '',
        parseHTML: (element) => element.getAttribute('data-lng') ?? '',
        renderHTML: (attributes) => ({ 'data-lng': attributes.lng }),
      },
    }
  },

  parseHTML() {
    return [{ tag: 'span[data-type="poi"]' }]
  },

  renderHTML({ node, HTMLAttributes }) {
    const label = String(node.attrs.label ?? '')
    const lat = String(node.attrs.lat ?? '')
    const lng = String(node.attrs.lng ?? '')

    return [
      'span',
      {
        ...HTMLAttributes,
        'data-type': 'poi',
        class: 'poi-chip',
        contenteditable: 'false',
        title: `${lat}, ${lng}`,
      },
      formatPoiLabel(label),
    ]
  },

  addStorage() {
    return {
      requestEdit: null as ((position: number) => void) | null,
    }
  },

  addNodeView() {
    return ReactNodeViewRenderer(PoiChip)
  },

  addKeyboardShortcuts() {
    return {
      Enter: ({ editor }) => {
        const { selection } = editor.state
        if (selection instanceof NodeSelection && selection.node.type === this.type) {
          const storage = editor.storage as {
            poi?: { requestEdit?: ((position: number) => void) | null }
          }
          const requestEdit = storage.poi?.requestEdit
          if (!requestEdit) return false
          requestEdit(selection.from)
          return true
        }
        return false
      },
    }
  },

  addInputRules() {
    return [
      new InputRule({
        find: POI_INPUT_REGEX,
        handler: createGeoSyntaxHandler(this.type),
      }),
    ]
  },

  addPasteRules() {
    return [
      new PasteRule({
        find: POI_PASTE_REGEX,
        handler: createGeoSyntaxHandler(this.type),
      }),
    ]
  },
})
