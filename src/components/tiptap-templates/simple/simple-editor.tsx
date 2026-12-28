import { useRef } from "react"
import type { Editor } from "@tiptap/core"
import { EditorContent, EditorContext, useEditorState } from "@tiptap/react"

import { Button } from "@/components/tiptap-ui-primitive/button"
import { Toolbar, ToolbarGroup } from "@/components/tiptap-ui-primitive/toolbar"
import { HeadingDropdownMenu } from "@/components/tiptap-ui/heading-dropdown-menu"
import { ListButton } from "@/components/tiptap-ui/list-button"
import { MarkButton } from "@/components/tiptap-ui/mark-button"
import { UndoRedoButton } from "@/components/tiptap-ui/undo-redo-button"

import "@/components/tiptap-node/list-node/list-node.scss"
import "@/components/tiptap-node/heading-node/heading-node.scss"
import "@/components/tiptap-node/paragraph-node/paragraph-node.scss"
import "./simple-editor.scss"
import type { GeocodingService } from "@/geocoding"
import type { DocumentChangeSignal } from "@/open-document"
import { PoiCreateButton } from "@/poi-create-button"
import { PoiEditPopover } from "@/poi-edit-popover"
import { PoiEditSessionProvider } from "@/poi-edit-session"

const HEADING_LEVELS = [1, 2, 3, 4, 5, 6] as const

export interface SimpleEditorProps {
  editor: Editor | null
  /** Signal du module de document ouvert, utilisé pour fermer la session POI au remplacement. */
  documentChanges?: DocumentChangeSignal
  geocodingService?: GeocodingService
}

export function SimpleEditor({
  editor,
  documentChanges,
  geocodingService,
}: SimpleEditorProps) {
  const toolbarRef = useRef<HTMLDivElement>(null)
  const paragraphState = useEditorState({
    editor,
    selector: ({ editor: currentEditor }) => ({
      isActive: currentEditor?.isActive("paragraph") ?? false,
      canSet: currentEditor?.isEditable ?? false,
    }),
  })

  return (
    <div className="simple-editor-wrapper">
      <PoiEditSessionProvider
        editor={editor}
        documentChanges={documentChanges}
        geocodingService={geocodingService}
      >
        <EditorContext.Provider value={{ editor }}>
          <Toolbar
            ref={toolbarRef}
            variant="fixed"
            aria-label="Mise en forme du document"
          >
            <ToolbarGroup>
              <UndoRedoButton action="undo" />
              <UndoRedoButton action="redo" />
            </ToolbarGroup>
            <ToolbarGroup>
              <HeadingDropdownMenu modal={false} levels={[...HEADING_LEVELS]} />
              <Button
                type="button"
                variant="ghost"
                aria-label="Paragraphe"
                tooltip="Paragraphe"
                aria-pressed={paragraphState?.isActive ?? false}
                disabled={!(paragraphState?.canSet ?? false)}
                onClick={() => {
                  if (!editor) return
                  const chain = editor.chain().focus()
                  if (editor.isActive("bulletList")) chain.liftListItem("listItem")
                  chain.setParagraph().run()
                }}
              >
                Paragraphe
              </Button>
              <ListButton type="bulletList" />
            </ToolbarGroup>
            <ToolbarGroup>
              <MarkButton type="bold" />
              <MarkButton type="italic" />
            </ToolbarGroup>
            <ToolbarGroup>
              <PoiCreateButton />
            </ToolbarGroup>
          </Toolbar>

          <EditorContent
            editor={editor}
            role="presentation"
            className="simple-editor-content"
          />
        </EditorContext.Provider>
        <PoiEditPopover editor={editor} />
      </PoiEditSessionProvider>
    </div>
  )
}
