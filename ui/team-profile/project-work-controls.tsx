import { useState, type FormEvent, type ReactNode } from "react"
import { CalendarRangeIcon, EllipsisIcon, ListIcon, PlusIcon } from "lucide-react"
import { Button } from "./vendor/reui/button"
import { Input } from "./vendor/reui/input"
import { Label } from "./vendor/reui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./vendor/reui/select"
import { Textarea } from "./vendor/reui/textarea"
import { ToggleGroup, ToggleGroupItem } from "./vendor/reui/toggle-group"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "./vendor/reui/dialog"
import { AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "./vendor/reui/alert-dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "./vendor/reui/dropdown-menu"

export type WorkView = "timeline" | "tracking"
export type WorkStatus = "pending" | "in-progress" | "done"
export type WorkRow = {
  key: string; title: string; start: string; end: string; color: string
  description: string; assignee: string; status: WorkStatus; progress: number; done: boolean; delayed: boolean
}
export type ChapterRow = {
  key: string; title: string; start: string; end: string; color: string; progress: number; works: WorkRow[]
}
type Editor = { kind: "chapter"; key?: string } | { kind: "work"; chapter: string; key?: string }
type ChapterDraft = { title: string; color: string; start: string; end: string }
type WorkDraft = { chapter: string; title: string; description: string; assignee: string; start: string; end: string; status: WorkStatus; progress: number }
export type WorkCommand =
  | { kind: "chapter"; key?: string; fields: ChapterDraft }
  | { kind: "work"; key?: string; fields: WorkDraft }
  | { kind: "duplicate-chapter" | "remove-chapter"; key: string }
  | { kind: "move-chapter"; key: string; direction: -1 | 1 }
export type WorkMenuAction = "load-template" | "save-template" | "export" | "share"
export type WorkControls = {
  chapters: ChapterRow[]
  progress: number
  view: WorkView
  trackingAvailable: boolean
  sharingAvailable: boolean
  onView?: (view: WorkView) => void
  onCommand: (command: WorkCommand) => string
  onMenu: (action: WorkMenuAction) => void
}

export const statusLabel: Record<WorkStatus, string> = {
  pending: "Pendiente", "in-progress": "En ejecución", done: "Terminado",
}

function WorkViewToggle({ view, trackingAvailable, onView }: Pick<WorkControls, "view" | "trackingAvailable" | "onView">) {
  return <ToggleGroup value={[view]} variant="outline" aria-label="Vista de obra"
    onValueChange={([next]) => { if (next === "timeline" || next === "tracking" && trackingAvailable) onView?.(next) }}>
    <ToggleGroupItem value="timeline">
      <CalendarRangeIcon aria-hidden="true" /> Cronograma
    </ToggleGroupItem>
    <ToggleGroupItem value="tracking" disabled={!trackingAvailable}>
      <ListIcon aria-hidden="true" /> Seguimiento
    </ToggleGroupItem>
  </ToggleGroup>
}

function WorkMenu({ label, container, children }: { label: string; container: HTMLElement; children: ReactNode }) {
  return <DropdownMenu>
    <DropdownMenuTrigger render={<Button type="button" aria-label={label} variant="outline" size="icon-sm" />}>
      <EllipsisIcon aria-hidden="true" />
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" container={container}>{children}</DropdownMenuContent>
  </DropdownMenu>
}

function DateFields({ start, end }: { start: string; end: string }) {
  return <div className="grid grid-cols-2 gap-3">
    <div className="grid gap-1"><Label htmlFor="work-start">Inicio</Label><Input type="date" id="work-start" name="start" defaultValue={start} /></div>
    <div className="grid gap-1"><Label htmlFor="work-end">Fin</Label><Input type="date" id="work-end" name="end" defaultValue={end} /></div>
  </div>
}

function WorkEditor({ item, controls, container, onClose }: {
  item: Editor; controls: WorkControls; container: HTMLElement; onClose: () => void
}) {
  const chapter = controls.chapters.find(row => row.key === (item.kind === "chapter" ? item.key : item.chapter))
  const work = item.kind === "work" ? chapter?.works.find(row => row.key === item.key) : undefined
  const [status, setStatus] = useState<WorkStatus>(work?.status ?? "pending")
  const [error, setError] = useState("")
  const [progress, setProgress] = useState(work?.progress ?? 0)
  const record = item.kind === "work" ? work : chapter
  if (item.key && !record || item.kind === "work" && !chapter) return null

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const value = (name: string) => String(form.get(name) ?? "")
    const common = { title: value("title"), start: value("start"), end: value("end") }
    const problem = item.kind === "chapter" ?
      controls.onCommand({ ...item, fields: { ...common, color: value("color") } }) :
      controls.onCommand({ kind: "work", key: item.key, fields: {
        ...common, chapter: value("chapter"), description: value("description"), assignee: value("assignee"),
        status, progress: status === "done" ? 100 : status === "pending" ? 0 : progress,
      } })
    if (problem) setError(problem)
    else onClose()
  }

  const label = item.kind === "chapter" ? "capítulo" : "trabajo"
  return <Dialog open onOpenChange={open => { if (!open) onClose() }}>
    <DialogContent container={container} className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
      <DialogHeader>
        <DialogTitle>{item.key ? "Editar" : "Nuevo"} {label}</DialogTitle>
        <DialogDescription>{item.kind === "work" ? "Planificación y avance del trabajo." : "Nombre, color y fechas previstas."}</DialogDescription>
      </DialogHeader>
      <form className="grid gap-3" onSubmit={submit}>
        <div className="grid gap-1"><Label htmlFor="work-title">Nombre</Label>
          <Input id="work-title" name="title" defaultValue={record?.title} maxLength={200} required /></div>
        {item.kind === "chapter" ?
          <div className="grid gap-1"><Label htmlFor="work-color">Color</Label>
            <Input id="work-color" name="color" type="color" className="w-16" defaultValue={chapter?.color ?? "#64748b"} /></div> :
          <>
            <div className="grid gap-1"><Label htmlFor="work-chapter">Capítulo</Label>
              <Select name="chapter" defaultValue={item.chapter} items={controls.chapters.map(row=>({ value: row.key, label: row.title }))}>
                <SelectTrigger id="work-chapter" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent container={container}>
                  {controls.chapters.map(row => <SelectItem value={row.key} key={row.key}>{row.title}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-1"><Label htmlFor="work-description">Descripción</Label>
              <Textarea id="work-description" name="description" rows={2} defaultValue={work?.description} maxLength={4000} /></div>
            <div className="grid gap-1"><Label htmlFor="work-assignee">Responsable o industrial</Label>
              <Input id="work-assignee" name="assignee" defaultValue={work?.assignee} maxLength={200} /></div>
          </>}
        <DateFields start={record?.start ?? ""} end={record?.end ?? ""} />
        {item.kind === "work" && <div className="grid grid-cols-2 gap-3">
          <div className="grid gap-1"><Label htmlFor="work-status">Estado</Label>
            <Select value={status} items={statusLabel} onValueChange={next => {
              if (!next) return
              setStatus(next)
              if (next === "in-progress" && (progress < 1 || progress > 99)) setProgress(1)
            }}>
              <SelectTrigger id="work-status" className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent container={container}>
                {Object.entries(statusLabel).map(([key, title]) => <SelectItem value={key} key={key}>{title}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-1"><Label htmlFor="work-progress">Ejecución (%)</Label>
            <Input id="work-progress" type="number" step={1} min={1} max={99} required={status === "in-progress"}
              disabled={status !== "in-progress"} value={status === "done" ? 100 : status === "pending" ? 0 : progress}
              onChange={event => setProgress(event.target.valueAsNumber || 0)} /></div>
        </div>}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>Cancelar</Button>
          <Button type="submit">Guardar</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
}

export function ProjectWorkControls({ controls, container, children }: {
  controls: WorkControls; container: HTMLElement
  children: (actions: { edit: (item: Editor) => void; chapterActions: (chapter: ChapterRow) => ReactNode }) => ReactNode
}) {
  const [editor, setEditor] = useState<Editor>()
  const [remove, setRemove] = useState<ChapterRow>()
  const [error, setError] = useState("")
  const actions = (chapter: ChapterRow) => {
    const index = controls.chapters.indexOf(chapter)
    function run(command: WorkCommand) { setError(controls.onCommand(command)) }
    return <span className="flex items-center gap-1">
      <Button type="button" variant="ghost" size="icon-sm" aria-label={`Añadir trabajo a ${chapter.title}`}
        onClick={() => setEditor({ kind: "work", chapter: chapter.key })}><PlusIcon aria-hidden="true" /></Button>
      <WorkMenu label={`Acciones de ${chapter.title}`} container={container}>
        <DropdownMenuItem onClick={() => setEditor({ kind: "chapter", key: chapter.key })}>Editar capítulo</DropdownMenuItem>
        <DropdownMenuItem disabled={index === 0} onClick={() => run({ kind: "move-chapter", key: chapter.key, direction: -1 })}>Subir capítulo</DropdownMenuItem>
        <DropdownMenuItem disabled={index === controls.chapters.length - 1} onClick={() => run({ kind: "move-chapter", key: chapter.key, direction: 1 })}>Bajar capítulo</DropdownMenuItem>
        <DropdownMenuItem onClick={() => run({ kind: "duplicate-chapter", key: chapter.key })}>Duplicar capítulo</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onClick={() => { setError(""); setRemove(chapter) }}>Eliminar capítulo</DropdownMenuItem>
      </WorkMenu>
    </span>
  }
  return <>
    <header className="flex flex-wrap items-center justify-between gap-2 px-4 pt-3">
      <div className="flex items-center gap-3">
        <Button type="button" size="sm" onClick={() => setEditor({ kind: "chapter" })}>
          <PlusIcon aria-hidden="true" /> Nuevo capítulo
        </Button>
        <span className="text-sm tabular-nums text-muted-foreground">Ejecución de obra {controls.progress} %</span>
      </div>
      <div className="flex items-center gap-2">
        <WorkViewToggle view={controls.view} trackingAvailable={controls.trackingAvailable} onView={controls.onView} />
        <WorkMenu label="Acciones de obra" container={container}>
          <DropdownMenuItem onClick={() => controls.onMenu("load-template")}>Cargar plantilla de obra</DropdownMenuItem>
          <DropdownMenuItem onClick={() => controls.onMenu("save-template")}>Guardar como plantilla</DropdownMenuItem>
          <DropdownMenuItem onClick={() => controls.onMenu("export")}>Exportar cronograma (.ics)</DropdownMenuItem>
          <DropdownMenuItem disabled={!controls.sharingAvailable} onClick={() => controls.onMenu("share")}>
            Compartir con contratistas (enlace de obra)
          </DropdownMenuItem>
          <DropdownMenuItem disabled>Ajustes de planificación</DropdownMenuItem>
        </WorkMenu>
      </div>
    </header>
    {!remove && error && <p role="alert" className="px-4 text-sm text-destructive">{error}</p>}
    {children({ edit: setEditor, chapterActions: actions })}
    {editor && <WorkEditor key={JSON.stringify(editor)} item={editor} controls={controls} container={container} onClose={() => setEditor(undefined)} />}
    {remove && <AlertDialog open onOpenChange={open => { if (!open) { setRemove(undefined); setError("") } }}>
      <AlertDialogContent container={container}>
        <AlertDialogHeader>
          <AlertDialogTitle>Eliminar {remove.title}</AlertDialogTitle>
          <AlertDialogDescription>Se eliminará el capítulo junto con sus {remove.works.length} trabajos.</AlertDialogDescription>
        </AlertDialogHeader>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <AlertDialogFooter>
          <Button type="button" variant="outline" onClick={() => { setRemove(undefined); setError("") }}>Cancelar</Button>
          <Button type="button" variant="destructive" onClick={() => {
            const problem = controls.onCommand({ kind: "remove-chapter", key: remove.key })
            setError(problem)
            if (!problem) setRemove(undefined)
          }}>Eliminar capítulo</Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>}
  </>
}
