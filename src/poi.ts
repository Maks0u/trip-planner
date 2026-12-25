import { Node } from '@tiptap/core'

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
})
