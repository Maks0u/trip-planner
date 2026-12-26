import { NodeViewWrapper, type NodeViewProps } from '@tiptap/react'

export function formatPoiLabel(label: string): string {
  return label !== '' ? label : 'POI'
}

export function PoiChip({ node }: NodeViewProps) {
  const label = String(node.attrs.label ?? '')
  const lat = String(node.attrs.lat ?? '')
  const lng = String(node.attrs.lng ?? '')

  return (
    <NodeViewWrapper
      as="span"
      data-type="poi"
      className="poi-chip"
      contentEditable={false}
      title={`${lat}, ${lng}`}
    >
      {formatPoiLabel(label)}
    </NodeViewWrapper>
  )
}
