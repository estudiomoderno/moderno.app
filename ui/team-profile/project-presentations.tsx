import { useId, useRef, useState } from "react"
import {
  AlignCenterIcon, AlignLeftIcon, AlignRightIcon, ArrowLeftIcon, BoldIcon, CircleDashedIcon, CopyIcon,
  EllipsisIcon, EyeIcon, FileTextIcon, ImageIcon, ListIcon, MapPinIcon, MessageSquareIcon, PackageIcon,
  PanelBottomIcon, PencilIcon, PlusIcon, RectangleHorizontalIcon, RectangleVerticalIcon,
  Redo2Icon, Table2Icon, Trash2Icon, TypeIcon, Undo2Icon, UsersIcon,
} from "lucide-react"
import { RelaySheet } from "./licensed/relay-sheet"
import { Badge } from "./vendor/reui/badge"
import { Button } from "./vendor/reui/button"
import { ButtonGroup } from "./vendor/reui/button-group"
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "./vendor/reui/card"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "./vendor/reui/dropdown-menu"
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle } from "./vendor/reui/empty-nova"
import { Field, FieldLabel } from "./vendor/reui/field"
import { Input } from "./vendor/reui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./vendor/reui/select"
import { Toggle } from "./vendor/reui/toggle-nova"
import { ToggleGroup, ToggleGroupItem } from "./vendor/reui/toggle-group"

type Choice = { value: string; label: string }
type Row = { id: number; name: string; pages: number; visible: boolean }
type ListAction = "open" | "share" | "pdf" | "copy" | "delete"
type ToolbarAction = "back" | "undo" | "redo" | "orientation" | "insert" | "foot" | "demo" | "comments" | "share" | "pdf" | "save"
type SelectionAction = "font" | "size" | "bold" | "color" | "align" | "editText" | "editProduct" | "background" | "caption" | "room" | "note" | "delete"
const inserts = [
  ["text", "Texto", TypeIcon], ["image", "Imagen", ImageIcon], ["product", "Producto de las listas", PackageIcon],
  ["product-pin", "Pin de producto", MapPinIcon], ["image-pin", "Pin de imagen", MapPinIcon],
  ["plan", "Plano PDF / DWG / DXF", FileTextIcon], ["table", "Tabla de lista de compra", Table2Icon],
  ["index", "Índice de páginas", ListIcon], ["logo", "Logo del espacio", ImageIcon],
] as const
const colors = ["#E2E2E0", "#fdf880", "#141414", "#C94F35", "#E8833A", "#7FA8D9", "#7FB89A", "#ffffff"]

export function PresentationIndex({ container, project, rows, onCreate, onAction }: {
  container: HTMLElement; project: string; rows: Row[]; onCreate: () => void; onAction: (action: ListAction, id: number) => void
}) {
  return <section className="space-y-4 pb-4" data-presentation-index>
    <header className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-xl font-semibold">Presentaciones</h2>
      <Button type="button" size="sm" onClick={onCreate}><PlusIcon aria-hidden="true" />Nueva presentación</Button>
    </header>
    {rows.length ? <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,15rem),1fr))] gap-3">
      {rows.map(row => <Card key={row.id} className="min-w-0" size="sm" onClick={event => {
        const target = event.target
        if (target instanceof Element && event.currentTarget.contains(target) && !target.closest("button")) onAction("open", row.id)
      }}>
        <CardHeader>
          <CardTitle className="min-w-0 truncate" title={row.name}>{row.name}</CardTitle>
          <CardDescription className="truncate" title={project}>{project}</CardDescription>
          <CardAction>
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button type="button" variant="ghost" size="icon-sm" aria-label={`Opciones de ${row.name}`} />}>
                <EllipsisIcon aria-hidden="true" />
              </DropdownMenuTrigger>
              <DropdownMenuContent container={container} align="end">
                <DropdownMenuItem onClick={() => onAction("open", row.id)}><PencilIcon aria-hidden="true" />Abrir editor</DropdownMenuItem>
                <DropdownMenuItem onClick={() => onAction("share", row.id)}><EyeIcon aria-hidden="true" />{row.visible ? "Ocultar del portal" : "Compartir en el portal"}</DropdownMenuItem>
                <DropdownMenuItem onClick={() => onAction("pdf", row.id)}><FileTextIcon aria-hidden="true" />Simular exportación PDF</DropdownMenuItem>
                <DropdownMenuItem onClick={() => onAction("copy", row.id)}><CopyIcon aria-hidden="true" />Duplicar</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onClick={() => onAction("delete", row.id)}><Trash2Icon aria-hidden="true" />Eliminar</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </CardAction>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm text-muted-foreground">{row.pages} {row.pages === 1 ? "página" : "páginas"}</span>
          {row.visible && <Badge variant="secondary">En el portal</Badge>}
          <Button type="button" size="sm" variant="outline" aria-label={`Abrir ${row.name}`} onClick={() => onAction("open", row.id)}>Abrir</Button>
        </CardContent>
      </Card>)}
    </div> : <Empty className="border"><EmptyHeader><EmptyMedia variant="icon"><FileTextIcon aria-hidden="true" /></EmptyMedia><EmptyTitle>Sin presentaciones</EmptyTitle></EmptyHeader></Empty>}
  </section>
}

export function PresentationToolbar({ container, name, client, orientation, foot, commentsOpen, comments, visible, onAction }: {
  container: HTMLElement; name: string; client: boolean; orientation: string; foot: boolean; commentsOpen: boolean;
  comments: number; visible: boolean; onAction: (action: ToolbarAction, value?: string) => void
}) {
  return <div className="flex flex-wrap items-center gap-2 pb-3" data-presentation-toolbar role="toolbar" aria-label="Herramientas de presentación">
    <Button type="button" size="sm" variant="outline" onClick={() => onAction("back")}><ArrowLeftIcon aria-hidden="true" />{client ? "Volver al portal" : "Volver"}</Button>
    <h1 className="max-w-full break-words text-base font-semibold">{name}</h1>
    {client ? <Badge variant="secondary">Vista del cliente</Badge> : <>
      <ButtonGroup aria-label="Historial de edición">
        <Button type="button" size="icon-sm" variant="outline" title="Deshacer" aria-label="Deshacer" onClick={() => onAction("undo")}><Undo2Icon aria-hidden="true" /></Button>
        <Button type="button" size="icon-sm" variant="outline" title="Rehacer" aria-label="Rehacer" onClick={() => onAction("redo")}><Redo2Icon aria-hidden="true" /></Button>
      </ButtonGroup>
      <ToggleGroup variant="outline" size="sm" aria-label="Orientación" value={[orientation]} onValueChange={value => { if (value[0]) onAction("orientation", value[0]) }}>
        <ToggleGroupItem value="v" aria-label="Vertical" title="Vertical"><RectangleVerticalIcon aria-hidden="true" /></ToggleGroupItem>
        <ToggleGroupItem value="h" aria-label="Horizontal" title="Horizontal"><RectangleHorizontalIcon aria-hidden="true" /></ToggleGroupItem>
      </ToggleGroup>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button type="button" size="sm" variant="outline" />}><PlusIcon aria-hidden="true" />Insertar</DropdownMenuTrigger>
        <DropdownMenuContent container={container} align="start">
          {inserts.map(([value, label, Icon]) => <DropdownMenuItem key={value} onClick={() => onAction("insert", value)}><Icon aria-hidden="true" />{label}</DropdownMenuItem>)}
        </DropdownMenuContent>
      </DropdownMenu>
      <Button type="button" size="sm" variant={foot ? "secondary" : "outline"} title="Cajetín con logo, proyecto y número de página" onClick={() => onAction("foot")}><PanelBottomIcon aria-hidden="true" />Pie</Button>
      <div className="ms-auto flex flex-wrap items-center gap-2">
        <Button type="button" size="icon-sm" variant="ghost" title="Demostración de colaboración" aria-label="Demostración de colaboración" onClick={() => onAction("demo")}><UsersIcon aria-hidden="true" /></Button>
        <Button type="button" size="sm" variant={commentsOpen ? "secondary" : "outline"} aria-expanded={commentsOpen} onClick={() => onAction("comments")}><MessageSquareIcon aria-hidden="true" />Comentarios{comments > 0 && ` (${comments})`}</Button>
        <Button type="button" size="sm" variant={visible ? "secondary" : "outline"} aria-pressed={visible} onClick={() => onAction("share")}><EyeIcon aria-hidden="true" />{visible ? "En portal" : "Compartir"}</Button>
        <Button type="button" size="sm" variant="outline" title="Simular exportación PDF" aria-label="Simular exportación PDF" onClick={() => onAction("pdf")}><FileTextIcon aria-hidden="true" />PDF</Button>
        <Button type="button" size="sm" onClick={() => onAction("save")}>Guardar</Button>
      </div>
    </>}
  </div>
}

export function PresentationSelection({ container, element, fonts, rooms, onAction, onFile }: {
  container: HTMLElement;
  element: { t: string; kind?: string; font?: string; size?: number; weight?: number; color?: string; align?: string; nobg?: boolean;
    cap?: boolean; note?: string; img?: string; rid?: number };
  fonts: Choice[]; rooms: Choice[];
  onAction: (action: SelectionAction, value?: string) => void; onFile: (file: File) => void
}) {
  const pinFile = useRef<HTMLInputElement>(null)
  const text = ["text", "toc"].includes(element.t)
  const image = ["img", "prod"].includes(element.t)
  const pin = element.t === "pin"
  const table = element.t === "table"
  if (!text && !image && !pin && !table) return null
  const edit = (name: SelectionAction, value?: string) => onAction(name, value)
  const select = (name: "font" | "room", label: string, value: string, choices: Choice[]) =>
    <Select value={value} onValueChange={next => { if (next !== null) edit(name, next) }}>
      <SelectTrigger size="sm" className="max-w-full" aria-label={label}><SelectValue>{choices.find(item => item.value === value)?.label || label}</SelectValue></SelectTrigger>
      <SelectContent container={container} align="start">{choices.map(choice => <SelectItem key={choice.value} value={choice.value}>{choice.label}</SelectItem>)}</SelectContent>
    </Select>
  return <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border p-2" role="toolbar" aria-label="Propiedades del elemento" data-presentation-selection>
    {text && <>
      {element.t === "toc" && <Badge variant="secondary">Índice</Badge>}
      {select("font", "Tipografía", element.font || "sora", fonts)}
      <Input type="number" min="7" max="90" className="h-8 w-18" aria-label="Tamaño del texto en píxeles" defaultValue={element.size || 16}
        onBlur={event => { if (event.target.value !== String(element.size || 16)) edit("size", event.target.value) }}
        onKeyDown={event => { if (event.key === "Enter") event.currentTarget.blur() }} />
      <Toggle size="sm" variant="outline" aria-label="Negrita" title="Negrita" pressed={(element.weight || 0) >= 700} onPressedChange={() => edit("bold")}><BoldIcon aria-hidden="true" /></Toggle>
      <ToggleGroup variant="outline" size="sm" aria-label="Alineación" value={[element.align || "left"]} onValueChange={value => { if (value[0]) edit("align", value[0]) }}>
        <ToggleGroupItem value="left" aria-label="Alinear a la izquierda"><AlignLeftIcon aria-hidden="true" /></ToggleGroupItem>
        <ToggleGroupItem value="center" aria-label="Centrar texto"><AlignCenterIcon aria-hidden="true" /></ToggleGroupItem>
        <ToggleGroupItem value="right" aria-label="Alinear a la derecha"><AlignRightIcon aria-hidden="true" /></ToggleGroupItem>
      </ToggleGroup>
    </>}
    {pin && <Badge variant="secondary">{element.kind === "img" ? "Pin de imagen" : "Pin de producto"}</Badge>}
    {(text || pin) && <Input type="color" className="h-8 w-10 p-1" aria-label="Color" defaultValue={element.color || (pin ? "#e2e2e0" : "#141414")}
      onBlur={event => { if (event.target.value.toLowerCase() !== (element.color || (pin ? "#e2e2e0" : "#141414")).toLowerCase()) edit("color", event.target.value) }} />}
    {element.t === "text" && <Button type="button" size="sm" variant="outline" onClick={() => edit("editText")}><PencilIcon aria-hidden="true" />Editar texto</Button>}
    {image && <Toggle size="sm" variant="outline" pressed={!!element.nobg} onPressedChange={() => edit("background")}><CircleDashedIcon aria-hidden="true" />Quitar fondo</Toggle>}
    {element.t === "prod" && <Toggle size="sm" variant="outline" pressed={!!element.cap} onPressedChange={() => edit("caption")}>Nombre y precio</Toggle>}
    {(element.t === "prod" || pin && element.kind !== "img") && <Button type="button" size="sm" variant="outline" onClick={() => edit("editProduct")}><PencilIcon aria-hidden="true" />Editar producto</Button>}
    {pin && <>
      <ButtonGroup aria-label="Colores del pin">
        {colors.map(color => <Button key={color} type="button" variant="outline" size="icon-sm" aria-label={`Color ${color}`} aria-pressed={(element.color || colors[0]) === color} onClick={() => edit("color", color)}>
          <span className="size-3 rounded-full border" style={{ backgroundColor: color }} />
        </Button>)}
      </ButtonGroup>
      {element.kind === "img" && <>
        <input ref={pinFile} type="file" accept="image/*" hidden onChange={event => { const file = event.target.files?.[0]; if (file) onFile(file) }} />
        <Button type="button" size="sm" variant="outline" onClick={() => pinFile.current?.click()}><ImageIcon aria-hidden="true" />{element.img ? "Cambiar imagen" : "Subir imagen"}</Button>
        <Input aria-label="Nota del pin" placeholder="Nota del pin…" className="h-8 w-40" defaultValue={element.note || ""} onBlur={event => { if (event.target.value !== (element.note || "")) edit("note", event.target.value) }} />
      </>}
    </>}
    {table && <><Badge variant="secondary">Tabla de lista</Badge>{select("room", "Lista de compra", String(element.rid || ""), rooms)}</>}
    <Button type="button" variant="destructive" size="sm" className="ms-auto" onClick={() => edit("delete")}><Trash2Icon aria-hidden="true" />{pin ? "Quitar pin" : "Eliminar elemento"}</Button>
  </div>
}

export function PresentationCreate({ container, onClose, onCreate }: {
  container: HTMLElement; onClose: () => void; onCreate: (name: string) => void
}) {
  const field = useId()
  const [name, setName] = useState("")
  return <RelaySheet container={container} title="Nueva presentación" formId={field + "-form"} onClose={onClose} submitLabel="Crear" onSubmit={() => onCreate(name)}>
    <Field><FieldLabel htmlFor={field}>Nombre</FieldLabel><Input id={field} value={name} onChange={event => setName(event.target.value)} placeholder="Ej: Propuesta de decoración v1" /></Field>
  </RelaySheet>
}
