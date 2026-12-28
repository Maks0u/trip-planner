import { useRef } from 'react'
import type { Editor } from '@tiptap/core'
import {
  Popover,
  PopoverAnchor,
  PopoverContent,
} from '@/components/tiptap-ui-primitive/popover'
import {
  usePoiEditSessionActions,
  usePoiEditSessionState,
} from './poi-edit-session'
import { PoiPopoverForm } from './poi-popover-form'

export function PoiEditPopover({ editor }: { editor: Editor | null }) {
  const { target } = usePoiEditSessionState()
  const {
    closePopover,
    submitPoi,
    deletePoi,
    geocodingService,
    searchInputRef,
    handleOpenAutoFocus,
    handleCloseAutoFocus,
  } = usePoiEditSessionActions()
  const anchorRef = useRef<HTMLElement | null>(null)
  anchorRef.current = target?.anchor ?? null

  return (
    <Popover
      open={target !== null}
      onOpenChange={(open) => {
        if (!open) closePopover()
      }}
      modal={true}
    >
      <PopoverAnchor virtualRef={anchorRef} />
      <PopoverContent
        className="poi-popover-content"
        onOpenAutoFocus={handleOpenAutoFocus}
        onCloseAutoFocus={handleCloseAutoFocus}
      >
        {target && editor && geocodingService && (
          <PoiPopoverForm
            key={target.id}
            geocodingService={geocodingService}
            searchInputRef={searchInputRef}
            initialValues={target.kind === 'edit' ? target.attrs : undefined}
            submitLabel={target.kind === 'edit' ? 'Enregistrer' : 'Insérer'}
            onSubmit={(attrs) => {
              submitPoi(attrs)
            }}
            onCancel={closePopover}
            extraActions={
              target.kind === 'edit' ? (
                <button
                  type="button"
                  className="poi-delete-button"
                  onClick={() => {
                    deletePoi()
                  }}
                >
                  Supprimer le POI
                </button>
              ) : null
            }
          />
        )}
      </PopoverContent>
    </Popover>
  )
}
