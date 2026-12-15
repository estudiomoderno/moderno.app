import { useId, useMemo, useRef, useState } from "react"
import { type ColumnDef, useTable } from "@tanstack/react-table"
import { CircleAlertIcon, DownloadIcon, FileTextIcon, RefreshCwIcon, RotateCcwIcon } from "lucide-react"
import { Alert, AlertDescription } from "./vendor/reui/alert"
import { Badge } from "./vendor/reui/badge"
import { Button } from "./vendor/reui/button"
import { DataGrid, dataGridFeatures, type DataGridFeatures } from "./vendor/reui/data-grid/data-grid"
import { DataGridScrollArea } from "./vendor/reui/data-grid/data-grid-scroll-area"
import { DataGridTableVirtual } from "./vendor/reui/data-grid/data-grid-table-virtual"
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "./vendor/reui/empty-nova"
import { Field, FieldLabel } from "./vendor/reui/field"
import { Frame, FrameDescription, FrameHeader, FramePanel, FrameTitle } from "./vendor/reui/frame"
import { Input } from "./vendor/reui/input"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "./vendor/reui/dialog"
import { Spinner } from "./vendor/reui/spinner"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./vendor/reui/select"
import { RelaySheet } from "./licensed/relay-sheet"
import { productDialog2Body } from "./licensed/project-shopping-form/layout"

type ReadRow = { index: number; values: string[]; files?: string[] }
type ReadTable = { key: string; label: string; columns: string[]; rows: ReadRow[]; summary?: boolean }
type ReadProps = { kind: "gestoria"; tables: ReadTable[] | null; status: string; loading: boolean; failed: boolean;
  refresh: () => void; download: (type: string, row: number, entry: number) => void; summary: (row: number) => void }

function ReadOnlyGrid({ data, download, summary }: { data: ReadTable; download: ReadProps["download"]; summary: ReadProps["summary"] }) {
  const columns = useMemo<ColumnDef<DataGridFeatures, ReadRow>[]>(() => {
    const headings = data.columns.map((heading, index) => ({
      id: String(index), header: heading, accessorFn: (row: ReadRow) => row.values[index],
      size: index === 0 ? 190 : 130,
      cell: ({ row }: { row: { original: ReadRow } }) => <span className="break-words whitespace-normal">{row.original.values[index]}</span>,
    }))
    if (data.key === "projects") return headings
    return [...headings, {
      id: "documents", header: data.summary ? "Documento" : "PDF", size: 320,
      cell: ({ row }: { row: { original: ReadRow } }) => <div className="flex flex-wrap gap-1 py-1">
        {row.original.files?.map((name, index) => <Button key={index} size="sm" variant="outline" className="max-w-full"
          onClick={() => download(data.key, row.original.index, index)}><DownloadIcon aria-hidden="true" /><span className="truncate" title={name}>{name}</span></Button>)}
        {data.summary && <Button size="sm" variant="ghost" onClick={() => summary(row.original.index)}><FileTextIcon aria-hidden="true" />Resumen PDF</Button>}
      </div>,
    }]
  }, [data.columns, data.key, data.summary, download, summary])
  const table = useTable({ features: dataGridFeatures, columns, data: data.rows, manualPagination: true, getRowId: row => String(row.index) })
  const contentHeight = data.rows.reduce((height, row) => {
    const actions = (row.files?.length ?? 0) + (data.summary ? 1 : 0)
    return height + Math.max(52, actions * 32 + 16)
  }, 46)
  return <Frame spacing="sm" data-gestoria-grid={data.key}>
    <FrameHeader><FrameTitle role="heading" aria-level={2}>{data.label}</FrameTitle>
      <FrameDescription>{data.rows.length} {data.rows.length === 1 ? "registro" : "registros"}</FrameDescription>
    </FrameHeader>
    <FramePanel fit className="p-0">
      {!data.rows.length ? <Empty className="min-h-28"><EmptyHeader><EmptyTitle>Sin registros disponibles</EmptyTitle></EmptyHeader></Empty> :
        <DataGrid table={table} recordCount={data.rows.length} tableLayout={{ headerSticky: true }}>
          <DataGridScrollArea className="w-full" style={{ height: Math.min(440, contentHeight) }}
            role="region" aria-label={data.label}>
            <DataGridTableVirtual estimateSize={52} />
          </DataGridScrollArea>
        </DataGrid>}
    </FramePanel>
  </Frame>
}

function Gestoria({ tables, status, loading, failed, refresh, download, summary }: ReadProps) {
  return <section className="flex min-w-0 flex-col gap-4 p-4 text-foreground md:p-6" data-gestoria-reui>
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div className="grid gap-1"><div className="flex flex-wrap items-center gap-2">
        <h1 className="text-xl font-semibold">Finanzas y Contabilidad</h1><Badge variant="outline">Solo lectura</Badge>
      </div><p className="text-muted-foreground text-sm">Consulta de Gestoría y descarga de PDF.</p></div>
      <Button variant="outline" onClick={refresh} disabled={loading}>
        {loading ? <Spinner aria-hidden="true" /> : <RefreshCwIcon aria-hidden="true" />}{tables ? "Actualizar consulta" : "Reintentar"}
      </Button>
    </header>
    <p className="sr-only" role="status">{status}</p>
    {failed && <Alert variant="destructive"><CircleAlertIcon aria-hidden="true" /><AlertDescription>No se pudo actualizar la consulta.</AlertDescription></Alert>}
    {!tables && !loading && <Frame><FramePanel><Empty className="min-h-36"><EmptyHeader>
      <EmptyTitle>No hay una consulta disponible</EmptyTitle>
      <EmptyDescription>Vuelve a consultar los datos del estudio.</EmptyDescription>
    </EmptyHeader></Empty></FramePanel></Frame>}
    {tables?.map(table => <ReadOnlyGrid key={table.key} data={table} download={download} summary={summary} />)}
  </section>
}

type HistoryProps = { kind: "history"; container?: HTMLElement; block: string; blocks: string[];
  status: "loading" | "ready" | "offline" | "failed"; rows: {id: number; timestamp: string; count: number; actor: string}[];
  choose: (value: string) => void; restore: (id: number) => void; retry: () => void }

function AdminHistory({ container, block, blocks, status, rows, choose, restore, retry }: HistoryProps) {
  return <Frame spacing="sm" data-settings-history-reui>
    <FrameHeader>
      <FrameTitle>Versiones del estudio</FrameTitle>
      <FrameDescription>Las versiones anteriores se conservan durante 30 días. Al restaurar una versión, la actual pasa al historial.</FrameDescription>
    </FrameHeader>
    <FramePanel fit className="grid gap-3">
      <Field>
        <FieldLabel id="history-block-label">Bloque</FieldLabel>
        <Select value={block} onValueChange={value => { if (typeof value === "string") choose(value) }}>
          <SelectTrigger aria-labelledby="history-block-label"><SelectValue /></SelectTrigger>
          <SelectContent container={container}>{blocks.map(value => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent>
        </Select>
      </Field>
      {status === "loading" && <p role="status" className="text-muted-foreground flex items-center gap-2 text-sm"><Spinner />Cargando historial…</p>}
      {status === "offline" && <Alert><CircleAlertIcon /><AlertDescription>Sin conexión con el estudio</AlertDescription></Alert>}
      {status === "failed" && <Alert variant="destructive"><CircleAlertIcon /><AlertDescription>
        No se pudo leer el historial. <Button type="button" size="sm" variant="outline" onClick={retry}>Reintentar</Button>
      </AlertDescription></Alert>}
      {status === "ready" && (rows.length ? <ul role="list" className="divide-y border-y">{rows.map(row =>
        <li key={row.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5 text-sm">
          <span className="font-medium">{row.timestamp}</span><Badge variant="outline">{row.count} {row.count === 1 ? "elemento" : "elementos"}</Badge>
          <span className="text-muted-foreground me-auto min-w-0 break-words">{row.actor || "—"}</span>
          <Button type="button" size="sm" variant="outline" onClick={() => restore(row.id)}><RotateCcwIcon />Restaurar esta versión</Button>
        </li>)}</ul> : <Empty className="min-h-28"><EmptyHeader><EmptyTitle>No hay versiones anteriores</EmptyTitle></EmptyHeader></Empty>)}
    </FramePanel>
  </Frame>
}

type PortalOption = { value: string; label: string }
type PortalProductProps = { kind: "portal-product"; container?: HTMLElement; close: () => void; submit: (form: HTMLFormElement) => Promise<void>;
  room: string; projectId: string; roomId: string; operation: string; sections: PortalOption[]; units: PortalOption[] }
type PortalLinkProps = { kind: "portal-link"; container?: HTMLElement; close: () => void; title: string; name: string; url: string;
  submit: (name: string, url: string) => boolean }
type PortalImageProps = { kind: "portal-image"; container?: HTMLElement; close: () => void; title: string; src: string;
  fileType?: string; description?: string; download?: boolean }

function PortalProduct({ container, close, submit, room, projectId, roomId, operation, sections, units }: PortalProductProps) {
  const formId = useId()
  const inFlight = useRef(false)
  const [busy, setBusy] = useState(false)
  const field = (name: string, label: string, props: Parameters<typeof Input>[0] = {}) => <Field>
    <FieldLabel htmlFor={`${formId}-${name}`}>{label}</FieldLabel><Input id={`${formId}-${name}`} name={name} {...props} />
  </Field>
  const select = (name: string, label: string, options: PortalOption[]) => <Field>
    <FieldLabel htmlFor={`${formId}-${name}`}>{label}</FieldLabel>
    <select name={name} id={`${formId}-${name}`} className="cn-input w-full">
      {options.map(option => <option key={option.value} value={option.value} data-name={option.label}>{option.label}</option>)}
    </select>
  </Field>
  return <RelaySheet container={container} title="Añadir producto" description={`El producto se añadirá directamente a ${room}.`} formId={formId}
    busy={busy} onClose={close} submitLabel={busy ? "Añadiendo…" : "Añadir producto"} onSubmit={async event => {
      if (inFlight.current) return
      inFlight.current = true
      setBusy(true)
      try { await submit(event.currentTarget) }
      finally { inFlight.current = false; setBusy(false) }
    }}>
    <input type="hidden" name="project" value={projectId} /><input type="hidden" name="room" value={roomId} />
    <input type="hidden" name="operation" value={operation} />
    {select("section", "Sección", sections)}
    {field("name", "Nombre del producto", { maxLength: 180, required: true, autoComplete: "off" })}
    {field("url", "URL de la tienda", { type: "url", maxLength: 2000, placeholder: "https://…" })}
    <div className="grid gap-4 min-[400px]:grid-cols-2">
      {field("supplier", "Proveedor", { maxLength: 180 })}{field("sku", "Referencia / variante", { maxLength: 120 })}
      {field("price", "Precio cliente (€)", { type: "number", min: 0, max: 1000000000, step: 0.01, required: true })}
      {field("qty", "Cantidad", { type: "number", min: 0.01, max: 1000000, step: 0.01, defaultValue: 1, required: true })}
      {select("unit", "Unidad", units)}{field("dims", "Dimensiones", { maxLength: 240 })}
      {field("material", "Material / acabado", { maxLength: 240 })}{field("color", "Color", { maxLength: 240 })}
      {field("plazo", "Plazo de entrega", { maxLength: 240 })}
    </div>
    <p className="client-product-form-error text-destructive text-sm empty:hidden" role="alert" aria-live="polite" />
  </RelaySheet>
}

function PortalLink({ container, title, close, name, url, submit }: PortalLinkProps) {
  const formId = useId()
  const [invalid, setInvalid] = useState(false)
  return <RelaySheet container={container} title={title} formId={formId} onClose={close} submitLabel="Guardar enlace" onSubmit={event => {
    const data = new FormData(event.currentTarget)
    setInvalid(!submit(String(data.get("name") || ""), String(data.get("url") || "")))
  }}>
    <Field><FieldLabel htmlFor={`${formId}-name`}>Nombre del enlace</FieldLabel>
      <Input id={`${formId}-name`} name="name" maxLength={100} placeholder="Tour Virtual 360" defaultValue={name} />
    </Field>
    <Field><FieldLabel htmlFor={`${formId}-url`}>Dirección del enlace</FieldLabel>
      <Input id={`${formId}-url`} name="url" type="url" placeholder="https://…" defaultValue={url} />
    </Field>
    {invalid && <Alert variant="destructive"><CircleAlertIcon aria-hidden="true" /><AlertDescription>Escribe un nombre y un enlace completo.</AlertDescription></Alert>}
  </RelaySheet>
}

function PortalImage({ container, close, title, src, fileType, description, download }: PortalImageProps) {
  return <Dialog open onOpenChange={open => { if (!open) close() }}>
    <DialogContent container={container} className="max-h-[calc(100dvh-2rem)] grid-rows-[auto_minmax(0,1fr)_auto] sm:max-w-3xl">
      <DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription className={description ? undefined : "sr-only"}>{description || "Vista previa del proyecto"}</DialogDescription></DialogHeader>
      <div className={`${productDialog2Body} min-h-0`}>
        {fileType === "application/pdf" ? <embed src={src} type="application/pdf" title={title} className="h-[62dvh] w-full" /> :
          !fileType || fileType.startsWith("image/") ? <img src={src} alt={title} className="mx-auto max-h-[70dvh] w-full object-contain" /> :
          <p className="text-sm">{title}</p>}
      </div>
      {download && <DialogFooter>
        <Button variant="outline" render={<a href={src} download={title} />}><DownloadIcon aria-hidden="true" />Descargar</Button>
        <Button onClick={close}>Cerrar</Button>
      </DialogFooter>}
    </DialogContent>
  </Dialog>
}

export function ControlledSurfaces(props: ReadProps | HistoryProps | PortalProductProps | PortalLinkProps | PortalImageProps) {
  if (props.kind === "gestoria") return <Gestoria {...props} />
  if (props.kind === "history") return <AdminHistory {...props} />
  if (props.kind === "portal-product") return <PortalProduct {...props} />
  if (props.kind === "portal-link") return <PortalLink {...props} />
  return <PortalImage {...props} />
}
