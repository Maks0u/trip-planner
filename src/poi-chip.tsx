import { useEffect, useRef, useState } from 'react'
import { NodeViewWrapper, type NodeViewProps } from '@tiptap/react'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/tiptap-ui-primitive/popover'
import { createGeocodingService } from './geocoding'
import { formatPoiLabel } from './poi-label'
import { PoiPopoverForm } from './poi-popover-form'
import { handlePoiPopoverOpenAutoFocus } from './poi-popover-focus'
import { usePoiPopover } from './poi-popover-context'
import { deletePoiAtPosition, updatePoiAtPosition } from './poi-transactions'

export function PoiChip({ node, editor, getPos }: NodeViewProps) {
  const { openKey, setOpenKey, closePopover, geocodingService: contextService } = usePoiPopover()
  const [fallbackService] = useState(() => createGeocodingService())
  const geocodingService = contextService ?? fallbackService
  const searchInputRef = useRef<HTMLInputElement>(null)

  const label = String(node.attrs.label ?? '')
  const lat = String(node.attrs.lat ?? '')
  const lng = String(node.attrs.lng ?? '')
  const [pos, setPos] = useState(() => getPos())

  useEffect(() => {
    const syncPos = () => {
      const currentPos = getPos()
      setPos((prevPos) => (prevPos === currentPos ? prevPos : currentPos))
    }
    editor.on('transaction', syncPos)
    syncPos()
    return () => {
      editor.off('transaction', syncPos)
    }
  }, [editor, getPos])
  const popoverKey = typeof pos === 'number' ? (`edit:${pos}` as const) : null
  const isOpen = popoverKey !== null && openKey === popoverKey

  return (
    <Popover
      open={isOpen}
      onOpenChange={(open) => {
        const currentPos = getPos()
        if (open && typeof currentPos === 'number') setOpenKey(`edit:${currentPos}`)
        else if (!open) closePopover()
      }}
      modal={true}
    >
      <PopoverTrigger asChild>
        <NodeViewWrapper
          as="span"
          data-type="poi"
          className="poi-chip"
          contentEditable={false}
          title={`${lat}, ${lng}`}
        >
          {formatPoiLabel(label)}
        </NodeViewWrapper>
      </PopoverTrigger>
      <PopoverContent
        className="poi-popover-content"
        onOpenAutoFocus={(event) => {
          handlePoiPopoverOpenAutoFocus(event, searchInputRef.current)
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          if (!editor.isDestroyed) editor.view.focus()
        }}
      >
        {isOpen && (
          <PoiPopoverForm
            key={popoverKey}
            geocodingService={geocodingService}
            searchInputRef={searchInputRef}
            initialValues={{ label, lat, lng }}
            submitLabel="Enregistrer"
            onSubmit={(attrs) => {
              const currentPos = getPos()
              if (typeof currentPos === 'number' && updatePoiAtPosition(editor, currentPos, attrs)) {
                closePopover()
              }
            }}
            onCancel={() => {
              closePopover()
              if (!editor.isDestroyed) editor.view.focus()
            }}
            extraActions={
              <button
                type="button"
                className="poi-delete-button"
                onClick={() => {
                  const currentPos = getPos()
                  if (typeof currentPos === 'number' && deletePoiAtPosition(editor, currentPos)) {
                    closePopover()
                  }
                }}
              >
                Supprimer le POI
              </button>
            }
          />
        )}
      </PopoverContent>
    </Popover>
  )
}
