import { useEffect, useRef } from 'react'
import type { Editor } from '@tiptap/core'
import { Button } from '@/components/tiptap-ui-primitive/button'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/tiptap-ui-primitive/popover'
import { createGeocodingService, type GeocodingService } from './geocoding'
import { PoiPopoverForm } from './poi-popover-form'
import { handlePoiPopoverOpenAutoFocus } from './poi-popover-focus'
import { usePoiPopover } from './poi-popover-context'
import { insertPoiAtPosition } from './poi-transactions'

export function PoiCreatePopover({
  editor,
  geocodingService: injectedService,
}: {
  editor: Editor | null
  geocodingService?: GeocodingService
}) {
  const { openKey, setOpenKey, closePopover, geocodingService: contextService } = usePoiPopover()
  const fallbackRef = useRef<GeocodingService | null>(null)
  if (!injectedService && !contextService && !fallbackRef.current) {
    fallbackRef.current = createGeocodingService()
  }
  const geocodingService = injectedService ?? contextService ?? fallbackRef.current!
  const isOpen = openKey === 'create'
  const positionRef = useRef<number | null>(null)
  const wasOpenRef = useRef(false)
  const searchInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (wasOpenRef.current && !isOpen && editor && !editor.isDestroyed) {
      editor.commands.focus()
    }
    wasOpenRef.current = isOpen
  }, [isOpen, editor])

  useEffect(() => {
    if (editor?.isDestroyed) closePopover()
  }, [editor, closePopover])

  const handleOpenChange = (open: boolean) => {
    if (!editor || editor.isDestroyed) return
    if (open) {
      positionRef.current = editor.state.selection.from
      setOpenKey('create')
    } else {
      positionRef.current = null
      closePopover()
    }
  }

  return (
    <Popover open={isOpen} onOpenChange={handleOpenChange} modal={true}>
      <PopoverTrigger asChild>
        <Button type="button" variant="ghost" aria-label="Insérer un POI">
          Insérer un POI
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className="poi-popover-content"
        onOpenAutoFocus={(event) => {
          handlePoiPopoverOpenAutoFocus(event, searchInputRef.current)
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          if (editor && !editor.isDestroyed) editor.commands.focus()
        }}
      >
        {editor && (
          <PoiPopoverForm
            geocodingService={geocodingService}
            searchInputRef={searchInputRef}
            onSubmit={(attrs) => {
              const pos = positionRef.current ?? editor.state.selection.from
              if (insertPoiAtPosition(editor, pos, attrs)) {
                positionRef.current = null
                closePopover()
              }
            }}
            onCancel={() => {
              positionRef.current = null
              closePopover()
            }}
          />
        )}
      </PopoverContent>
    </Popover>
  )
}
