// ReUI base-nova · https://reui.io/r/base-nova/c-empty-6.json
import { useRef } from "react"
import { Button } from "./vendor/reui/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "./vendor/reui/empty-nova"
import { IconPlaceholder } from "./icon-placeholder"

export function Pattern({ onUpload }: { onUpload: (files: File[]) => void }) {
  const input = useRef<HTMLInputElement>(null)

  return (
    <div className="flex items-center justify-center p-4">
      <Empty
        className="w-full max-w-md border border-dashed py-12"
        onDragOver={event => {
          if (!event.dataTransfer.types.includes("Files")) return
          event.preventDefault()
          event.dataTransfer.dropEffect = "copy"
        }}
        onDrop={event => {
          event.preventDefault()
          onUpload(Array.from(event.dataTransfer.files))
        }}
      >
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <IconPlaceholder
              lucide="CloudUploadIcon"
              tabler="IconCloudUpload"
              hugeicons="CloudUploadIcon"
              phosphor="CloudArrowUpIcon"
              remixicon="RiUploadCloud2Line"
            />
          </EmptyMedia>
          <EmptyTitle>No hay planos activos.</EmptyTitle>
          <EmptyDescription>
            Sube aquí los planos del proyecto.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button variant="outline" size="sm" onClick={() => input.current?.click()}>
            <IconPlaceholder
              lucide="PlusIcon"
              tabler="IconPlus"
              hugeicons="PlusSignIcon"
              phosphor="PlusIcon"
              remixicon="RiAddLine"
              data-icon="inline-start"
            />
            Subir archivos
          </Button>
          <EmptyDescription className="text-xs">
            PDF, DWG, DXF
          </EmptyDescription>
          <input
            ref={input}
            type="file"
            accept=".pdf,.dwg,.dxf"
            multiple
            hidden
            onChange={event => {
              onUpload(Array.from(event.currentTarget.files ?? []))
              event.currentTarget.value = ""
            }}
          />
        </EmptyContent>
      </Empty>
    </div>
  )
}
