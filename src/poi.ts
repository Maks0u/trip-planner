import { InputRule, Node, PasteRule } from '@tiptap/core'
import type { NodeType } from '@tiptap/pm/model'

const POI_INPUT_REGEX = /\[([^\]]*)\]\(geo:([^,)]*),([^)]*)\)$/
const POI_PASTE_REGEX = /\[([^\]]*)\]\(geo:([^,)]*),([^)]*)\)/g

export interface PoiAttrs {
  label: string
  lat: string
  lng: string
}

export function formatPoiText(label: string, lat: string, lng: string): string {
  const hasCoords = lat !== '' || lng !== ''
  if (label !== '' && hasCoords) {
    return `${label} (${lat}, ${lng})`
  }
  if (label !== '') {
    return label
  }
  if (hasCoords) {
    return `(${lat}, ${lng})`
  }
  return 'POI'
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
      },
      formatPoiText(label, lat, lng),
    ]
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
