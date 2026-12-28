import type { KeyboardEvent, MouseEvent } from 'react'
import { NodeViewWrapper, type NodeViewProps } from '@tiptap/react'
import { formatPoiLabel } from './poi-label'
import { usePoiEditSessionActions } from './poi-edit-session'

export function PoiChip({ node, getPos }: NodeViewProps) {
  const { openEdit } = usePoiEditSessionActions()
  const label = String(node.attrs.label ?? '')
  const lat = String(node.attrs.lat ?? '')
  const lng = String(node.attrs.lng ?? '')
  const accessibleName = `Modifier le POI ${formatPoiLabel(label)} (${lat}, ${lng})`

  const handleOpen = (anchor: HTMLElement) => {
    const currentPos = getPos()
    if (typeof currentPos === 'number') {
      openEdit(currentPos, anchor)
    }
  }

  const handleClick = (event: MouseEvent<HTMLElement>) => {
    handleOpen(event.currentTarget)
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== 'Enter' && event.key !== ' ') return
    event.preventDefault()
    event.stopPropagation()
    handleOpen(event.currentTarget)
  }

  return (
    <NodeViewWrapper
      as="span"
      data-type="poi"
      className="poi-chip"
      contentEditable={false}
      role="button"
      aria-label={accessibleName}
      title={`${lat}, ${lng}`}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
    >
      {formatPoiLabel(label)}
    </NodeViewWrapper>
  )
}
