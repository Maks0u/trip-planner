import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { GeocodingService } from './geocoding'

export type PoiPopoverKey = 'create' | `edit:${number}`

export interface PoiPopoverContextValue {
  openKey: PoiPopoverKey | null
  setOpenKey: (key: PoiPopoverKey | null) => void
  closePopover: () => void
  /** Service partagé entre les popovers de création et d’édition (ticket 07). */
  geocodingService?: GeocodingService
}

const DEFAULT_VALUE: PoiPopoverContextValue = {
  openKey: null,
  setOpenKey: () => {},
  closePopover: () => {},
  geocodingService: undefined,
}

export const PoiPopoverContext = createContext<PoiPopoverContextValue>(DEFAULT_VALUE)

export function PoiPopoverProvider({
  children,
  documentGeneration = 0,
  geocodingService,
}: {
  children: ReactNode
  documentGeneration?: number
  geocodingService?: GeocodingService
}) {
  const [openKey, setOpenKey] = useState<PoiPopoverKey | null>(null)

  useEffect(() => {
    setOpenKey(null)
  }, [documentGeneration])

  const value = useMemo<PoiPopoverContextValue>(
    () => ({
      openKey,
      setOpenKey,
      closePopover: () => setOpenKey(null),
      geocodingService,
    }),
    [openKey, geocodingService],
  )

  return <PoiPopoverContext.Provider value={value}>{children}</PoiPopoverContext.Provider>
}

export function usePoiPopover(): PoiPopoverContextValue {
  return useContext(PoiPopoverContext)
}
