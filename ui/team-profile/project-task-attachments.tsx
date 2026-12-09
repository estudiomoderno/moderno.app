import { useEffect, useState } from "react"
import { DownloadIcon, ExternalLinkIcon, FileIcon, XIcon } from "lucide-react"
import { FileUploadCompact } from "./file-upload-compact"
import { formatBytes, type FileWithPreview } from "./hooks/use-file-upload"
import { Attachment, AttachmentAction, AttachmentActions, AttachmentContent, AttachmentDescription, AttachmentMedia, AttachmentTitle } from "./vendor/reui/attachment"
import { Button } from "./vendor/reui/button"

export type TaskFile = { name: string; type: string; size: number; available: boolean; preview?: string }
const maxBytes = 50 * 1024 * 1024

function Chip({ name, type, size, state, preview, resolve, open, download, remove, disabled }: TaskFile & {
  state?: "idle" | "uploading"; resolve?: () => Promise<string | null>; open?: () => void;
  download?: () => void; remove: () => void; disabled: boolean;
}) {
  const [signedImage, setSignedImage] = useState("")
  useEffect(() => {
    if (!resolve || !type.startsWith("image/") || preview) return
    let valid = true
    void resolve().then(source => { if (valid && source) setSignedImage(source) }).catch(() => {})
    return () => { valid = false }
  }, [type, preview, resolve])
  const image = preview || signedImage
  return <Attachment size="sm" state={state ?? "done"} className="w-full flex-nowrap">
    <AttachmentMedia variant={image ? "image" : "icon"}>
      {image ? <img src={image} alt={name} loading="lazy" onError={() => setSignedImage("")} /> : <FileIcon aria-hidden="true" />}
    </AttachmentMedia>
    <AttachmentContent>
      <AttachmentTitle title={name}>{name}</AttachmentTitle>
      <AttachmentDescription>{state === "idle" ? "Pendiente de guardar" : state === "uploading" ? "Subiendo…" : size ? formatBytes(size) : null}</AttachmentDescription>
    </AttachmentContent>
    <AttachmentActions>
      {open && <AttachmentAction type="button" size="icon-sm" variant="ghost" title="Abrir archivo" aria-label={`Abrir ${name}`} disabled={disabled} onClick={open}><ExternalLinkIcon /></AttachmentAction>}
      {download && <AttachmentAction type="button" size="icon-sm" variant="ghost" title="Descargar archivo" aria-label={`Descargar ${name}`} disabled={disabled} onClick={download}><DownloadIcon /></AttachmentAction>}
      <AttachmentAction type="button" size="icon-sm" variant="ghost" title="Quitar adjunto" aria-label={`Quitar ${name}`} disabled={disabled} onClick={remove}><XIcon /></AttachmentAction>
    </AttachmentActions>
  </Attachment>
}

function openLocal(file: File, preview: string | undefined, download = false) {
  const url = preview || URL.createObjectURL(file)
  const inline = /^(image\/(png|jpeg|gif|webp|avif)|application\/pdf|text\/plain)(;|$)/i.test(file.type)
  if (download || !inline) Object.assign(document.createElement("a"), { href: url, download: file.name }).click()
  else window.open(url, "_blank", "noopener")
  if (!preview) setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

export function ProjectTaskAttachments({ files, pending, selected, disabled, creating, uploading, error, onFilesChange, onRetry, onRemove, onResolve, onOpen, onDownload }: {
  files: TaskFile[]; pending: File[]; selected: FileWithPreview[]; disabled: boolean; creating: boolean; uploading: boolean; error: string;
  onFilesChange: (selection: FileWithPreview[]) => void; onRetry: () => void; onRemove: (index: number) => void;
  onResolve: (index: number) => Promise<string | null>; onOpen: (index: number) => void; onDownload: (index: number) => void;
}) {
  const [initial] = useState(() => pending.map(file => ({
    id: crypto.randomUUID(), file, preview: file.type.startsWith("image/") ? URL.createObjectURL(file) : undefined,
  })))
  return <>
    {files.map((file, index) => <Chip key={`${index}:${file.name}`} {...file} disabled={disabled}
      resolve={file.available ? () => onResolve(index) : undefined} open={file.available ? () => onOpen(index) : undefined}
      download={file.available ? () => onDownload(index) : undefined} remove={() => onRemove(index)} />)}
    <FileUploadCompact
      className="max-w-none" maxSize={maxBytes} maxFiles={20} accept="*" disabled={disabled}
      buttonLabel="Añadir archivos" emptyLabel="Arrastra archivos o elige fotos."
      initialFiles={initial} onFilesChange={onFilesChange} showCount={false}
      renderFiles={(items, remove) => items.map(({ id, file, preview }) => file instanceof File && <div key={id} className="mt-2">
        <Chip name={file.name} type={file.type} size={file.size} available preview={preview}
          disabled={disabled} state={uploading ? "uploading" : "idle"}
          open={() => openLocal(file, preview)} download={() => openLocal(file, preview, true)} remove={() => remove(id)} />
      </div>)}
    />
    {!creating && error && selected.length > 0 && <Button variant="outline" size="sm" className="self-start" disabled={disabled} onClick={onRetry}>Reintentar subida</Button>}
  </>
}
