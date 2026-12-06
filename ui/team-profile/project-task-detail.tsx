import { useState, type FormEvent, type ReactNode } from "react"
import { CalendarIcon, MapPinIcon, PaperclipIcon } from "lucide-react"
import { EditableDetailRow } from "./licensed/project-task-detail/editable-detail-row"
import {
  CollaboratorList, CollaboratorsCombobox, DatePickerEditor, DetailValue, formatDueDate,
  PriorityValue, SelectEditor, StatusBadge, TicketDetailsSheet,
} from "./licensed/project-task-detail/ticket-details-sheet"
import { PRIORITY_OPTIONS, STATUS_OPTIONS, type SupportMember, type TicketDetailsValue } from "./project-task-detail-data"
import { Button } from "./vendor/reui/button"
import { InputGroupInput, InputGroupTextarea } from "./vendor/reui/input-group"
import { Textarea } from "./vendor/reui/textarea"

type Comment = { cid?: string; who: string; when: string; txt: string }
type Field = keyof TicketDetailsValue
type Location = { name: string; page: number; available: boolean }
type Props = {
  container: HTMLElement
  initial: TicketDetailsValue
  creating: boolean
  fromPhoto?: boolean
  members: SupportMember[]
  comments: Comment[]
  files: { name: string; available: boolean }[]
  location: Location | null
  canLocate: boolean
  canEditLocation: boolean
  finalFocus: () => HTMLElement | null
  onClose: () => void
  onSave: (changes: Partial<TicketDetailsValue>, confirmed?: boolean, locate?: boolean) => Promise<TicketDetailsValue>
  onComment: (value: string) => Promise<Comment[]>
  onFile: (index: number) => void
  onLocation: (action: "view" | "locate" | "remove") => Promise<Location | null>
  onMore: () => void
}

export function ProjectTaskDetail(props: Props) {
  const { creating, members, container } = props
  const [details, setDetails] = useState(props.initial)
  const [draft, setDraft] = useState(props.initial)
  const [editing, setEditing] = useState<Field[]>(creating ? ["title"] : [])
  const [pending, setPending] = useState<Field[] | null>(null)
  const [open, setOpen] = useState(true)
  const [error, setError] = useState("")
  const [confirmFields, setConfirmFields] = useState<Field[] | null>(null)
  const [comments, setComments] = useState(props.comments)
  const [comment, setComment] = useState("")
  const [location, setLocation] = useState(props.location)
  const busy = pending !== null

  function update<K extends Field>(key: K, value: TicketDetailsValue[K]) {
    setDraft(current => ({ ...current, [key]: value }))
  }
  function close() {
    if (busy) return
    if (!creating && (editing.some(key => JSON.stringify(draft[key]) !== JSON.stringify(details[key])) || comment.trim())) {
      setError("Guarda o cancela los cambios antes de cerrar.")
      return
    }
    setOpen(false)
  }
  async function save(fields: Field[], create = false, confirmed = false, locate = false) {
    if (busy || (!create && !fields.length)) return
    if ((create || fields.includes("title")) && !draft.title.trim()) {
      setError("Escribe el nombre de la tarea.")
      setEditing(current => current.includes("title") ? current : [...current, "title"])
      return
    }
    if (creating && !create) {
      setDetails(current => ({ ...current, ...Object.fromEntries(fields.map(key => [key, draft[key]])) }))
      setEditing(current => current.filter(key => !fields.includes(key)))
      setError("")
      return
    }
    setPending(fields)
    setError("")
    try {
      const saved = await props.onSave(create ? draft : Object.fromEntries(fields.map(key => [key, draft[key]])), confirmed, locate)
      setDetails(saved)
      setDraft(current => ({ ...saved, ...Object.fromEntries(editing.filter(key => !fields.includes(key)).map(key => [key, current[key]])) }))
      setEditing(current => current.filter(key => !fields.includes(key)))
      if (create) setOpen(false)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "No se pudo guardar la tarea.")
      if (reason && typeof reason === "object" && "code" in reason && reason.code === "task-dependencies") setConfirmFields(fields)
    } finally {
      setPending(null)
    }
  }
  function row(key: Field) {
    return {
      editing: editing.includes(key), actionsDisabled: busy, saving: pending?.includes(key),
      onEdit: () => { setError(""); setConfirmFields(null); setEditing(current => [...current, key]) },
      onCancel: () => { update(key, details[key]); setEditing(current => current.filter(field => field !== key)); setError(""); setConfirmFields(null) },
      onSave: () => void save([key]),
    }
  }
  async function addComment(event: FormEvent) {
    event.preventDefault()
    if (!comment.trim() || busy) return
    setPending([])
    setError("")
    try {
      setComments(await props.onComment(comment))
      setComment("")
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "No se pudo guardar el comentario.")
    } finally {
      setPending(null)
    }
  }
  async function changeLocation(action: "view" | "locate" | "remove") {
    if (busy) return
    setPending([])
    setError("")
    try {
      setLocation(await props.onLocation(action))
      if (action !== "remove") setOpen(false)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "No se pudo abrir la ubicación.")
    } finally {
      setPending(null)
    }
  }
  const assigned = details.collaboratorIds.map(id => members.find(member => member.id === id)).filter((member): member is SupportMember => Boolean(member))
  const locationActionsDisabled = busy || editing.length > 0 || Boolean(comment.trim())
  const submit = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); void save(editing, creating) }

  return (
    <TicketDetailsSheet sheetOpen={open} onOpenChange={next => { if (!next) close() }}
      onOpenChangeComplete={next => { if (!next) props.onClose() }} finalFocus={props.finalFocus}
      container={container} title={creating ? props.fromPhoto ? "Crear tarea desde la foto" : "Crear tarea aquí" : "Detalle de tarea"}
      handleSubmit={submit} canSave={creating || editing.length > 0} isSaving={busy}
      saveLabel={creating ? "Crear tarea" : "Guardar cambios"}>
      <div className="flex flex-col gap-0">
        <EditableDetailRow label="Nombre de la tarea" {...row("title")}
          display={<DetailValue><span title={details.title}>{details.title || "Sin nombre"}</span></DetailValue>}
          renderEdit={active => <InputGroupInput aria-label="Nombre de la tarea" value={draft.title} maxLength={240}
            className="h-8 min-w-0 bg-transparent text-left text-sm font-medium focus-visible:ring-0!"
            disabled={!active} onChange={event => update("title", event.target.value)}
            onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); void save(["title"]) } }} />} />
        <EditableDetailRow label="Descripción" align="start" {...row("description")}
          display={<div className="min-w-0 whitespace-pre-wrap break-words py-1 text-sm">{details.description || "Sin descripción"}</div>}
          renderEdit={active => <InputGroupTextarea aria-label="Descripción" value={draft.description} rows={3} maxLength={8000}
            disabled={!active} onChange={event => update("description", event.target.value)} />} />
        <EditableDetailRow label="Fecha límite" {...row("dueDate")}
          display={<DetailValue icon={<CalendarIcon className="size-4" aria-hidden="true" />}>{details.dueDate ? formatDueDate(details.dueDate) : "Sin fecha"}</DetailValue>}
          renderEdit={active => <DatePickerEditor id="sheet-9-due-date" container={container} value={draft.dueDate}
            disabled={!active} onValueChange={value => update("dueDate", value)} />} />
        <EditableDetailRow label="Estado" {...row("status")} display={<StatusBadge status={details.status} />}
          renderEdit={active => <SelectEditor id="sheet-9-status" container={container} value={draft.status}
            options={STATUS_OPTIONS} disabled={!active} renderValue={value => <StatusBadge status={value} />}
            renderOption={option => <StatusBadge status={option.value} />} onValueChange={value => update("status", value)} />} />
        <EditableDetailRow label="Prioridad" {...row("priority")} display={<PriorityValue priority={details.priority} />}
          renderEdit={active => <SelectEditor id="sheet-9-priority" container={container} value={draft.priority}
            options={PRIORITY_OPTIONS} disabled={!active} renderValue={value => <PriorityValue priority={value} />}
            renderOption={option => <PriorityValue priority={option.value} />} onValueChange={value => update("priority", value)} />} />
        <EditableDetailRow label="Responsable" align="start" {...row("collaboratorIds")}
          display={assigned.length ? <CollaboratorList members={assigned} /> : <DetailValue>Sin responsable</DetailValue>}
          renderEdit={active => <CollaboratorsCombobox container={container} members={members}
            selectedMemberIds={draft.collaboratorIds} disabled={!active} onValueChange={value => update("collaboratorIds", value)} />} />
      </div>
      {error && <p role="alert" className="mx-4 mt-2 text-sm text-destructive">{error}</p>}
      {confirmFields && <Button type="button" className="mx-4 mt-2 self-start" variant="outline" size="sm"
        disabled={busy} onClick={() => { setConfirmFields(null); void save(confirmFields, creating, true) }}>Cambiar estado igualmente</Button>}
      {(location || props.canLocate) && <DetailSection title="Ubicación en plano" icon={<MapPinIcon className="size-4" aria-hidden="true" />}>
        {location && <p className="text-muted-foreground text-sm">{location.name} · Página {location.page}</p>}
        {creating && props.fromPhoto && props.canLocate && <div className="flex flex-col items-start gap-2">
          <Button type="button" size="sm" variant="outline" disabled={busy}
            onClick={() => void save(editing, true, false, true)}>Ubicar en plano</Button>
          <p className="text-muted-foreground text-xs">La tarea se guarda antes de elegir el punto.</p>
        </div>}
        {!creating && <div className="flex flex-wrap gap-2">
          {location?.available && <Button type="button" size="sm" variant="secondary" disabled={locationActionsDisabled}
            onClick={() => void changeLocation("view")}>Ver en plano</Button>}
          {props.canLocate && <Button type="button" size="sm" variant="outline" disabled={locationActionsDisabled}
            onClick={() => void changeLocation("locate")}>{location ? "Cambiar ubicación" : "Ubicar en plano"}</Button>}
          {location && props.canEditLocation && <Button type="button" size="sm" variant="ghost" disabled={locationActionsDisabled}
            onClick={() => void changeLocation("remove")}>Quitar ubicación</Button>}
        </div>}
      </DetailSection>}
      {!creating && <DetailSection title="Comentarios">
        {comments.map((entry, index) => <div key={entry.cid || index} className="py-0.5 text-sm leading-snug">
          <div className="flex flex-wrap items-baseline gap-2"><strong className="font-medium">{entry.who}</strong><span className="text-muted-foreground text-xs">{entry.when}</span></div>
          <p className="whitespace-pre-wrap break-words">{entry.txt}</p>
        </div>)}
        <form className="flex flex-col gap-2" onSubmit={addComment}>
          <Textarea aria-label="Nuevo comentario" placeholder="Escribe un comentario" rows={2} maxLength={2000}
            value={comment} disabled={busy} onChange={event => setComment(event.target.value)} />
          <Button type="submit" className="self-end" size="sm" variant="secondary" disabled={busy || !comment.trim()}>Comentar</Button>
        </form>
      </DetailSection>}
      {props.files.length > 0 && <DetailSection title="Archivos adjuntos" icon={<PaperclipIcon className="size-4" aria-hidden="true" />}>
        {props.files.map((file, index) => <Button key={index} type="button" size="sm" variant="ghost" className="justify-start"
          disabled={!file.available} title={file.name} onClick={() => props.onFile(index)}>
          <span className="truncate">{file.name}</span>
        </Button>)}
      </DetailSection>}
      {!creating && <div className="mt-1 flex justify-start px-1">
        <Button type="button" variant="ghost" size="sm" className="text-muted-foreground h-8 gap-1.5"
          disabled={locationActionsDisabled} onClick={props.onMore}>Más opciones</Button>
      </div>}
    </TicketDetailsSheet>
  )
}

function DetailSection({ title, icon, children }: { title: string; icon?: ReactNode; children: ReactNode }) {
  return (
    <section className="mx-4 mt-5 border-t pt-4" aria-label={title}>
      <div className="flex min-w-0 items-center gap-2">
        {icon}
        <h3 className="truncate text-sm font-medium">{title}</h3>
      </div>
      <div className="mt-2 flex flex-col gap-2">{children}</div>
    </section>
  )
}
