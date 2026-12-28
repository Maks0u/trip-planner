import { Button } from '@/components/tiptap-ui-primitive/button'
import { usePoiEditSessionActions } from './poi-edit-session'

export function PoiCreateButton() {
  const { openCreate } = usePoiEditSessionActions()
  return (
    <Button
      type="button"
      variant="ghost"
      aria-label="Insérer un POI"
      onClick={(event) => {
        openCreate(event.currentTarget)
      }}
    >
      Insérer un POI
    </Button>
  )
}
