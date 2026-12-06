import { useEffect, useRef, useState, type FormEvent } from "react"
import { ArrowDownIcon, DownloadIcon, FileIcon, ImageIcon, MessagesSquareIcon, PaperclipIcon, SendIcon, XIcon } from "lucide-react"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Badge } from "@/components/reui/badge"
import { Bubble, BubbleContent } from "@/components/ui/bubble"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Message, MessageAvatar, MessageContent, MessageHeader } from "@/components/ui/message"
import {
  MessageScroller, MessageScrollerProvider, MessageScrollerViewport, MessageScrollerContent, MessageScrollerItem, MessageScrollerButton,
} from "@/components/ui/message-scroller"
import {
  Attachment, AttachmentAction, AttachmentActions, AttachmentContent, AttachmentDescription, AttachmentMedia, AttachmentTitle,
} from "@/components/ui/attachment"
import { Textarea } from "@/components/ui/textarea"

type FileInfo = { id: string; name: string; size: number; type: string }
type Person = { id: string; name: string; photo?: boolean }
type ChatMessage = {
  id: string; body: string; name: string; authorId?: string; time?: number; label?: string
  own: boolean; unread?: boolean; pending?: boolean; files: FileInfo[]
}
export type ChatSnapshot = {
  name: string; messages: ChatMessage[]; people: Person[]; ready: boolean; saveIssue: boolean; draft: string
}
export type ChatSession = {
  send: (id: string, text: string, files: File[]) => Promise<void>
  attachment: (id: string, file: string, preview: boolean) => Promise<{ name: string; blob: Blob } | null>
  photo: (id: string) => Promise<Blob | null>
  download: (name: string, blob: Blob) => void
  retry: () => void
  draft: (text: string) => void
  read: (ids: string[]) => void
}

const when = new Intl.DateTimeFormat("es-ES", { dateStyle: "medium", timeStyle: "short" })
const size = (bytes: number) => bytes >= 1024 * 1024
  ? (bytes / (1024 * 1024)).toLocaleString("es-ES", { maximumFractionDigits: 1 }) + " MB"
  : Math.max(1, Math.round(bytes / 1024)) + " KB"
const imageType = /^image\/(?:png|jpeg|gif|webp|avif)$/i
const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join("").toUpperCase() || "?"

function AttachedFile({ file, open, remove }: { file: FileInfo; open?: (preview: boolean) => void; remove?: () => void }) {
  const visual = imageType.test(file.type)
  return <Attachment size="sm" className="max-w-full">
    <AttachmentMedia>{visual ? <ImageIcon /> : <FileIcon />}</AttachmentMedia>
    <AttachmentContent>
      <AttachmentTitle title={file.name}>{file.name}</AttachmentTitle>
      <AttachmentDescription>{size(file.size)}</AttachmentDescription>
    </AttachmentContent>
    <AttachmentActions>
      {open && (visual || file.type === "application/pdf") && <AttachmentAction title="Vista previa" aria-label={"Vista previa de " + file.name} onClick={() => open(true)}><ImageIcon /></AttachmentAction>}
      {open && <AttachmentAction title="Descargar" aria-label={"Descargar " + file.name} onClick={() => open(false)}><DownloadIcon /></AttachmentAction>}
      {remove && <AttachmentAction title="Quitar" aria-label={"Quitar " + file.name} onClick={remove}><XIcon /></AttachmentAction>}
    </AttachmentActions>
  </Attachment>
}

// The Bubble and Avatar arrangement follows ReUI's two-sided human chat example.
function Turn({ row, photos, open }: { row: ChatMessage; photos: Record<string, string>; open: (id: string, file: FileInfo, preview: boolean) => void }) {
  const photo = row.authorId && photos[row.authorId]
  return <Message align={row.own ? "end" : "start"}>
    <MessageAvatar>
      <Avatar>
        {photo && <AvatarImage src={photo} alt="" />}
        <AvatarFallback>{initials(row.name)}</AvatarFallback>
      </Avatar>
    </MessageAvatar>
    <MessageContent className="max-w-[min(85%,44rem)]">
      <MessageHeader className={row.own ? "justify-end" : undefined}>
        <span className="break-all font-medium">{row.name}</span>
        {row.time ? <time dateTime={new Date(row.time).toISOString()}>{when.format(row.time)}</time> : row.label && <span>{row.label}</span>}
      </MessageHeader>
      {row.body && <Bubble variant={row.own ? "default" : "muted"} align={row.own ? "end" : "start"}>
        <BubbleContent className="whitespace-pre-wrap [overflow-wrap:anywhere]">{row.body}</BubbleContent>
      </Bubble>}
      {row.files.map(file => <AttachedFile key={file.id} file={file} open={preview => open(row.id, file, preview)} />)}
      {row.pending && <span className="text-muted-foreground text-xs">Pendiente de sincronizar</span>}
    </MessageContent>
  </Message>
}

export function Conversation({ snapshot, session }: { snapshot: ChatSnapshot; session: ChatSession }) {
  const [text, setText] = useState(snapshot.draft)
  const [files, setFiles] = useState<File[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [photos, setPhotos] = useState<Record<string, string>>({})
  const [preview, setPreview] = useState<{ name: string; url: string } | null>(null)
  const sent = useRef("")
  const upload = useRef<HTMLInputElement>(null)
  const compose = useRef<HTMLTextAreaElement>(null)
  const scroll = useRef<HTMLDivElement>(null)
  const photoIds = snapshot.people.filter(person => person.photo).map(person => person.id).sort().join("|")
  const unread = snapshot.messages.filter(row => row.unread)
  const unreadIds = unread.map(row => row.id).join("|")

  useEffect(() => {
    let active = true
    const urls = new Set<string>()
    setPhotos({})
    for (const id of photoIds.split("|").filter(Boolean)) {
      void session.photo(id).then(blob => {
        if (!active || !blob || !imageType.test(blob.type)) return
        const url = URL.createObjectURL(blob)
        urls.add(url)
        setPhotos(previous => ({ ...previous, [id]: url }))
      }).catch(() => {})
    }
    return () => { active = false; urls.forEach(url => URL.revokeObjectURL(url)) }
  }, [photoIds, session])

  useEffect(() => {
    if (!unreadIds || !scroll.current) return
    const viewport = scroll.current
    const elements = [...viewport.querySelectorAll<HTMLElement>("[data-unread-id]")]
    const visible = new Set<string>()
    const markVisible = () => { if (!document.hidden && visible.size) session.read([...visible]) }
    const observer = new IntersectionObserver(records => {
      for (const { target, isIntersecting } of records) {
        const id = (target as HTMLElement).dataset.unreadId
        if (!id) continue
        if (isIntersecting) visible.add(id)
        else visible.delete(id)
      }
      markVisible()
    }, { root: viewport, threshold: 0.35 })
    elements.forEach(element => observer.observe(element))
    document.addEventListener("visibilitychange", markVisible)
    return () => { observer.disconnect(); document.removeEventListener("visibilitychange", markVisible) }
  }, [session, unreadIds])

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview.url) }, [preview])

  function changeText(value: string) {
    sent.current = ""
    setText(value)
    session.draft(value)
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy || !snapshot.ready || (!text.trim() && !files.length)) return
    setBusy(true)
    setError("")
    sent.current ||= crypto.randomUUID()
    try {
      await session.send(sent.current, text, files)
      changeText("")
      setFiles([])
      requestAnimationFrame(() => compose.current?.focus())
    } catch (failure) {
      setError(failure && typeof (failure as Error).message === "string" ? (failure as Error).message : "No se pudo enviar el mensaje.")
    } finally { setBusy(false) }
  }

  async function open(id: string, file: FileInfo, view: boolean) {
    setError("")
    try {
      const result = await session.attachment(id, file.id, view)
      if (!result) return
      if (view && imageType.test(result.blob.type)) setPreview({ name: result.name, url: URL.createObjectURL(result.blob) })
      else session.download(result.name, result.blob)
    } catch (failure) {
      setError(failure && typeof (failure as Error).message === "string" ? (failure as Error).message : "No se pudo abrir el archivo.")
    }
  }

  return <section className="mx-auto flex h-full w-full max-w-5xl min-w-0 flex-col" aria-label="Conversación interna del proyecto">
    <header className="border-border flex shrink-0 items-center justify-between gap-3 border-b p-3 sm:px-5">
      <div className="min-w-0">
        <h1 className="text-base font-semibold">Conversación general</h1>
        <p className="text-muted-foreground break-words text-xs">{snapshot.name}</p>
      </div>
      <div aria-label={"Participantes: " + snapshot.people.map(person => person.name).join(", ")} className="flex shrink-0 -space-x-2">
        {snapshot.people.slice(0, 4).map(person => <Avatar key={person.id} title={person.name} className="ring-background ring-2">
          {photos[person.id] && <AvatarImage src={photos[person.id]} alt="" />}<AvatarFallback>{initials(person.name)}</AvatarFallback>
        </Avatar>)}
        {snapshot.people.length > 4 && <Avatar className="ring-background ring-2"><AvatarFallback>+{snapshot.people.length - 4}</AvatarFallback></Avatar>}
      </div>
    </header>
    {unread.length > 0 && <div className="flex justify-center p-2"><Badge variant="info-light">{unread.length} sin leer</Badge></div>}
    <div className="min-h-0 flex-1">
      <MessageScrollerProvider>
        <MessageScroller>
          <MessageScrollerViewport ref={scroll} aria-label="Historial de mensajes" role="log" tabIndex={0}>
            <MessageScrollerContent className="px-3 py-4 sm:px-5">
              {!snapshot.messages.length && <Empty className="my-auto">
                <EmptyHeader><EmptyMedia variant="icon"><MessagesSquareIcon /></EmptyMedia>
                  <EmptyTitle>Sin mensajes</EmptyTitle><EmptyDescription>Inicia la conversación con el equipo del proyecto.</EmptyDescription>
                </EmptyHeader>
              </Empty>}
              {snapshot.messages.map(row => <MessageScrollerItem key={row.id} data-unread-id={row.unread ? row.id : undefined}>
                <Turn row={row} photos={photos} open={open} />
              </MessageScrollerItem>)}
            </MessageScrollerContent>
          </MessageScrollerViewport>
          <MessageScrollerButton variant="outline" aria-label="Ir al último mensaje" className="rounded-full shadow-sm"><ArrowDownIcon /></MessageScrollerButton>
        </MessageScroller>
      </MessageScrollerProvider>
    </div>
    <form onSubmit={submit} className="border-border grid shrink-0 gap-2 border-t p-3 sm:px-5">
      {!snapshot.ready && <p className="text-muted-foreground text-xs">Conecta con el estudio para enviar mensajes.</p>}
      {error && <p className="text-destructive text-sm" role="alert">{error}</p>}
      {snapshot.saveIssue && snapshot.messages.some(row => row.pending) &&
        <div className="flex items-center justify-between gap-2 text-sm"><span>Quedan mensajes por sincronizar.</span><Button variant="outline" size="sm" type="button" onClick={session.retry}>Reintentar</Button></div>}
      {files.length > 0 && <div className="flex max-h-32 flex-wrap gap-2 overflow-auto">
        {files.map((file, index) => <AttachedFile key={index} file={{ id: String(index), name: file.name, size: file.size, type: file.type }}
          remove={busy ? undefined : () => { sent.current = ""; setFiles(previous => previous.filter((_, n) => n !== index)) }} />)}
      </div>}
      <div className="flex min-w-0 items-end gap-2">
        <Button type="button" variant="outline" size="icon" aria-label="Adjuntar archivos" disabled={busy || !snapshot.ready} onClick={() => upload.current?.click()}><PaperclipIcon /></Button>
        <input ref={upload} type="file" aria-label="Elegir archivos" multiple hidden
          accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.odt,.ods,.txt,.csv" onChange={event => {
            const next = Array.from(event.currentTarget.files ?? [])
            event.currentTarget.value = ""
            if (!next.length) return
            if (next.length + files.length > 5 || next.some(file => !file.size || file.size > 50 * 1024 * 1024)) {
              setError("Adjunta hasta cinco archivos, de un máximo de 50 MB cada uno.")
              return
            }
            setError("")
            sent.current = ""
            setFiles(previous => [...previous, ...next])
          }} />
        <Textarea ref={compose} aria-label="Mensaje" placeholder="Escribe un mensaje…" rows={1} value={text} readOnly={busy}
          className="max-h-32 min-h-9 min-w-0 flex-1 resize-none text-base sm:text-sm" maxLength={20000} onChange={event => changeText(event.target.value)} />
        <Button type="submit" size="icon" aria-label={busy ? "Enviando" : "Enviar mensaje"}
          disabled={busy || !snapshot.ready || (!text.trim() && !files.length)}><SendIcon /></Button>
      </div>
    </form>
    <Dialog open={!!preview} onOpenChange={open => { if (!open) setPreview(null) }}>
      {preview && <DialogContent className="gap-3 sm:max-w-2xl">
        <DialogTitle>{preview.name}</DialogTitle><img className="max-h-[70dvh] w-full object-contain" src={preview.url} alt={preview.name} />
      </DialogContent>}
    </Dialog>
  </section>
}
