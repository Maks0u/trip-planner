import type { Editor } from '@tiptap/core'
import type { Node as ProseMirrorNode } from '@tiptap/pm/model'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react'
import { createGeocodingService, type GeocodingService } from './geocoding'
import type { DocumentChangeSignal } from './open-document'
import type { PoiAttrs } from './poi'
import {
  deletePoiAtPosition,
  insertPoiAtPosition,
  updatePoiAtPosition,
} from './poi-transactions'

export interface PoiEditTargetBase {
  id: number
  position: number
  anchor: HTMLElement | null
}

export type PoiEditTarget =
  | (PoiEditTargetBase & { kind: 'create' })
  | (PoiEditTargetBase & { kind: 'edit'; attrs: PoiAttrs })

export interface PoiEditSessionState {
  target: PoiEditTarget | null
}

export interface PoiEditSessionActions {
  openCreate: (anchor?: HTMLElement | null) => void
  openEdit: (position: number, anchor?: HTMLElement | null) => boolean
  closePopover: () => void
  submitPoi: (attrs: PoiAttrs) => boolean
  deletePoi: () => boolean
  geocodingService: GeocodingService | null
  searchInputRef: RefObject<HTMLInputElement | null>
  handleOpenAutoFocus: (event: Event) => void
  handleCloseAutoFocus: (event: Event) => void
}

const EMPTY_SEARCH_INPUT_REF: RefObject<HTMLInputElement | null> = { current: null }

const DEFAULT_ACTIONS: PoiEditSessionActions = {
  openCreate: () => {},
  openEdit: () => false,
  closePopover: () => {},
  submitPoi: () => false,
  deletePoi: () => false,
  geocodingService: null,
  searchInputRef: EMPTY_SEARCH_INPUT_REF,
  handleOpenAutoFocus: (event) => event.preventDefault(),
  handleCloseAutoFocus: (event) => event.preventDefault(),
}

const DEFAULT_STATE: PoiEditSessionState = { target: null }

export const PoiEditSessionActionsContext = createContext<PoiEditSessionActions>(DEFAULT_ACTIONS)
export const PoiEditSessionStateContext = createContext<PoiEditSessionState>(DEFAULT_STATE)

let sharedGeocodingService: GeocodingService | null = null

export function getSharedGeocodingService(): GeocodingService {
  if (sharedGeocodingService === null) {
    sharedGeocodingService = createGeocodingService()
  }
  return sharedGeocodingService
}

function getPoiAttrs(attrs: Record<string, unknown>): PoiAttrs {
  return {
    label: String(attrs.label ?? ''),
    lat: String(attrs.lat ?? ''),
    lng: String(attrs.lng ?? ''),
  }
}

function resolveNodeAnchor(editor: Editor, position: number): HTMLElement | null {
  const dom = editor.view.nodeDOM(position)
  if (dom instanceof HTMLElement) {
    return (dom.querySelector('[data-type="poi"]') as HTMLElement | null) ?? dom
  }
  if (dom instanceof Node && dom.parentElement) {
    return dom.parentElement
  }
  return editor.view.dom
}

export interface PoiEditSessionProviderProps {
  children: ReactNode
  editor: Editor | null
  documentChanges?: DocumentChangeSignal
  geocodingService?: GeocodingService
}

export function PoiEditSessionProvider({
  children,
  editor,
  documentChanges,
  geocodingService: injectedGeocodingService,
}: PoiEditSessionProviderProps) {
  const parentActions = useContext(PoiEditSessionActionsContext)
  const geocodingService =
    injectedGeocodingService ?? parentActions.geocodingService ?? getSharedGeocodingService()

  const [state, setState] = useState<PoiEditSessionState>(DEFAULT_STATE)
  const targetRef = useRef<PoiEditTarget | null>(null)
  const editNodeRef = useRef<ProseMirrorNode | null>(null)
  const editorRef = useRef<Editor | null>(editor)
  editorRef.current = editor
  const idRef = useRef(0)
  const mutatingRef = useRef(false)
  const searchInputRef = useRef<HTMLInputElement | null>(null)

  const applyTarget = useCallback((next: PoiEditTarget | null) => {
    targetRef.current = next
    if (next === null || next.kind !== 'edit') {
      editNodeRef.current = null
    }
    setState((previous) =>
      previous.target === next ? previous : { target: next },
    )
  }, [])

  const focusEditor = useCallback(() => {
    const current = editorRef.current
    if (current && !current.isDestroyed) current.view.focus()
  }, [])

  const closePopover = useCallback(() => {
    const wasOpen = targetRef.current !== null
    applyTarget(null)
    if (wasOpen) focusEditor()
  }, [applyTarget, focusEditor])

  const openCreate = useCallback(
    (anchor?: HTMLElement | null) => {
      const current = editorRef.current
      if (!current || current.isDestroyed) return
      const next: PoiEditTarget = {
        id: ++idRef.current,
        kind: 'create',
        position: current.state.selection.from,
        anchor: anchor ?? current.view.dom,
      }
      applyTarget(next)
    },
    [applyTarget],
  )

  const openEdit = useCallback(
    (position: number, anchor?: HTMLElement | null) => {
      const current = editorRef.current
      if (!current || current.isDestroyed) return false
      const node = current.state.doc.nodeAt(position)
      const poiType = current.schema.nodes.poi
      if (!poiType || !node || node.type !== poiType) return false

      editNodeRef.current = node
      const next: PoiEditTarget = {
        id: ++idRef.current,
        kind: 'edit',
        position,
        anchor: anchor ?? resolveNodeAnchor(current, position),
        attrs: getPoiAttrs(node.attrs),
      }
      applyTarget(next)
      return true
    },
    [applyTarget],
  )

  const submitPoi = useCallback(
    (attrs: PoiAttrs) => {
      const target = targetRef.current
      const current = editorRef.current
      if (!target || !current || current.isDestroyed) return false

      if (target.kind === 'create') {
        if (!insertPoiAtPosition(current, target.position, attrs)) return false
        closePopover()
        return true
      }

      const node = current.state.doc.nodeAt(target.position)
      const poiType = current.schema.nodes.poi
      if (
        !poiType ||
        !node ||
        node.type !== poiType ||
        (editNodeRef.current !== null && node !== editNodeRef.current)
      ) {
        return false
      }

      mutatingRef.current = true
      let updated = false
      try {
        updated = updatePoiAtPosition(current, target.position, attrs)
      } finally {
        mutatingRef.current = false
      }
      if (!updated) return false
      closePopover()
      return true
    },
    [closePopover],
  )

  const deletePoi = useCallback(() => {
    const target = targetRef.current
    const current = editorRef.current
    if (!target || target.kind !== 'edit' || !current || current.isDestroyed) return false

    const node = current.state.doc.nodeAt(target.position)
    const poiType = current.schema.nodes.poi
    if (
      !poiType ||
      !node ||
      node.type !== poiType ||
      (editNodeRef.current !== null && node !== editNodeRef.current)
    ) {
      return false
    }

    mutatingRef.current = true
    let deleted = false
    try {
      deleted = deletePoiAtPosition(current, target.position)
    } finally {
      mutatingRef.current = false
    }
    if (!deleted) return false
    closePopover()
    return true
  }, [closePopover])

  const handleOpenAutoFocus = useCallback((event: Event) => {
    event.preventDefault()
    searchInputRef.current?.focus()
  }, [])

  const handleCloseAutoFocus = useCallback(
    (event: Event) => {
      event.preventDefault()
      focusEditor()
    },
    [focusEditor],
  )

  const target = state.target
  const targetId = target?.id ?? null

  useEffect(() => {
    if (targetId === null) return
    searchInputRef.current?.focus()
  }, [targetId])

  useEffect(() => {
    if (!editor || editor.isDestroyed) return
    const storage = editor.storage as {
      poi?: { requestEdit?: ((position: number) => void) | null }
    }
    const poiStorage = storage.poi
    if (!poiStorage) return

    const previous = poiStorage.requestEdit ?? null
    const handler = (position: number) => {
      openEdit(position)
    }
    poiStorage.requestEdit = handler
    return () => {
      if (poiStorage.requestEdit === handler) {
        poiStorage.requestEdit = previous
      }
    }
  }, [editor, openEdit])

  const editTargetActive = target?.kind === 'edit'

  useEffect(() => {
    if (!editTargetActive || !editor || editor.isDestroyed) return
    const handleTransaction = ({ transaction }: { transaction: { mapping: { map(pos: number, assoc?: number): number } } }) => {
      if (mutatingRef.current) return
      const active = targetRef.current
      if (!active || active.kind !== 'edit') return
      const mapped = transaction.mapping.map(active.position, 1)
      const node = editor.state.doc.nodeAt(mapped)
      const poiType = editor.schema.nodes.poi
      const originalNode = editNodeRef.current
      if (
        !poiType ||
        !node ||
        node.type !== poiType ||
        (originalNode !== null && node !== originalNode)
      ) {
        applyTarget(null)
        return
      }
      if (mapped !== active.position) {
        const next: PoiEditTarget = { ...active, position: mapped }
        targetRef.current = next
        setState({ target: next })
      }
    }
    editor.on('transaction', handleTransaction)
    return () => {
      editor.off('transaction', handleTransaction)
    }
  }, [editTargetActive, editor, applyTarget])

  useEffect(() => {
    if (!documentChanges) return
    return documentChanges.subscribe((event) => {
      if (event.reason === 'replace') closePopover()
    })
  }, [documentChanges, closePopover])

  useEffect(() => {
    if (!editor || editor.isDestroyed) closePopover()
  }, [editor, closePopover])

  const actions = useMemo<PoiEditSessionActions>(
    () => ({
      openCreate,
      openEdit,
      closePopover,
      submitPoi,
      deletePoi,
      geocodingService,
      searchInputRef,
      handleOpenAutoFocus,
      handleCloseAutoFocus,
    }),
    [
      openCreate,
      openEdit,
      closePopover,
      submitPoi,
      deletePoi,
      geocodingService,
      handleOpenAutoFocus,
      handleCloseAutoFocus,
    ],
  )

  const sessionState = useMemo<PoiEditSessionState>(() => ({ target }), [target])

  return (
    <PoiEditSessionActionsContext.Provider value={actions}>
      <PoiEditSessionStateContext.Provider value={sessionState}>
        {children}
      </PoiEditSessionStateContext.Provider>
    </PoiEditSessionActionsContext.Provider>
  )
}

export function usePoiEditSessionActions(): PoiEditSessionActions {
  return useContext(PoiEditSessionActionsContext)
}

export function usePoiEditSessionState(): PoiEditSessionState {
  return useContext(PoiEditSessionStateContext)
}
