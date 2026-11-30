"use client"

import { useMemo, useRef, useState } from "react"
import { type ColumnDef, type SortingState, useTable } from "@tanstack/react-table"
import { ArrowUpRightIcon, DownloadIcon, FileTextIcon, FolderIcon, PencilIcon, PlusIcon, SearchIcon, UploadIcon, XIcon } from "lucide-react"
import { Badge } from "./vendor/reui/badge"
import { Button } from "./vendor/reui/button"
import { DataGrid, dataGridFeatures, type DataGridFeatures } from "./vendor/reui/data-grid/data-grid"
import { DataGridColumnHeader } from "./vendor/reui/data-grid/data-grid-column-header"
import { DataGridPagination } from "./vendor/reui/data-grid/data-grid-pagination"
import { DataGridScrollArea } from "./vendor/reui/data-grid/data-grid-scroll-area"
import { DataGridTable } from "./vendor/reui/data-grid/data-grid-table"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "./vendor/reui/dropdown-menu"
import { Frame, FrameDescription, FrameFooter, FrameHeader, FramePanel, FrameTitle } from "./vendor/reui/frame"
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "./vendor/reui/input-group"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./vendor/reui/select"
import { Separator } from "./vendor/reui/separator"
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "./vendor/reui/sheet"

type AgendaRow = { id: string; num: string; name: string; fiscal: string; trade: string; type: string; phone: string; nif: string; workspace: string }
type RelatedProject = { id: string; name: string; num: string; role: string }
type ContactDetails = { fields: { label: string; value: string }[]; folder: string; projects: RelatedProject[] }
type AgendaAction = "create" | "edit" | "project" | "pdf" | "csv" | "import"

const typeTone: Record<string, "warning-light" | "info-light" | "primary-light" | "success-light"> = {
  Cliente: "warning-light", Proveedor: "info-light", Contratista: "warning-light", Técnico: "primary-light", Team: "success-light",
}
const spanishType = (value: string) => value === "Team" ? "Equipo" : value
const countLabel = (count: number) => `${count} ${count === 1 ? "contacto" : "contactos"}`

// The dense Frame, search toolbar, horizontal grid and right Sheet come from data-grid-base-2.
export function AgendaGrid({ rows, total, category, categories, search, multiWorkspace, onFilter, onDetails, onAction, container }: {
  rows: AgendaRow[]; total: number; category: string; categories: string[]; search: string; multiWorkspace: boolean;
  onFilter: (category: string, search: string) => void;
  onDetails: (id: string) => ContactDetails | null;
  onAction: (action: AgendaAction, id?: string, projectId?: string) => void;
  container: HTMLElement;
}) {
  const [sorting, setSorting] = useState<SortingState>([])
  const [pagination, setPagination] = useState({pageIndex: 0, pageSize: 25})
  const [selected, setSelected] = useState<AgendaRow | null>(null)
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLElement | null>(null)
  const searchInput = useRef<HTMLInputElement>(null)
  const pendingAction = useRef<(() => void) | null>(null)
  const row = selected && rows.find(item => item.id === selected.id)
  const details = row ? onDetails(row.id) : null
  const [expandSearch, setExpandSearch] = useState(false)

  function showContact(item: AgendaRow, origin?: HTMLElement) {
    trigger.current = origin || (container.getRootNode() as ShadowRoot).querySelector<HTMLButtonElement>(`[data-agenda-contact="${item.id}"]`)
    setSelected(item)
    setOpen(true)
  }
  function leaveSheet(action: () => void) {
    pendingAction.current = action
    setOpen(false)
  }
  function filter(nextCategory: string, nextSearch: string) {
    setPagination(current => ({...current, pageIndex: 0}))
    onFilter(nextCategory, nextSearch)
  }

  const columns = useMemo<ColumnDef<DataGridFeatures, AgendaRow>[]>(() => {
    const column = (key: "num" | "workspace" | "phone" | "nif", title: string, size: number): ColumnDef<DataGridFeatures, AgendaRow> => ({
      accessorKey: key, id: key, size,
      header: ({column}) => <DataGridColumnHeader title={title} column={column} />,
      cell: ({row}) => <span className="tabular-nums">{row.original[key] || "—"}</span>,
    })
    return [
      column("num", "ID", 110),
      {accessorKey:"name", id:"name", size:255,
        header:({column}) => <DataGridColumnHeader title="Nombre" column={column} />,
        cell:({row}) => {
          const item=row.original
          const secondary=[item.fiscal===item.name?"":item.fiscal,item.trade].filter(Boolean).join(" · ")
          return <div className="min-w-0">
            <Button type="button" variant="ghost" className="h-auto max-w-full justify-start gap-2 px-0 py-0 text-start" data-agenda-contact={item.id}
              onClick={event => {event.stopPropagation();showContact(item,event.currentTarget)}}>
              <span className="truncate">{item.name}</span>
            </Button>
            {secondary && <div className="truncate text-xs text-muted-foreground">{secondary}</div>}
          </div>
        }},
      {accessorKey:"type", id:"type", size:126,
        header:({column}) => <DataGridColumnHeader title="Tipo" column={column} />,
        cell:({row}) => <Badge variant={typeTone[row.original.type] || "outline"}>{spanishType(row.original.type)}</Badge>},
      ...(multiWorkspace ? [column("workspace", "Espacio de trabajo", 159)] : []),
      column("phone", "Teléfono", 145),
      column("nif", "NIF/CIF", 130),
      {id:"edit", size:48, enableSorting:false,
        header:() => <span className="sr-only">Editar</span>,
        cell:({row}) => <Button type="button" variant="ghost" size="icon-sm" aria-label={`Editar ${row.original.name}`} title="Editar"
          onClick={event => {event.stopPropagation();onAction("edit",row.original.id)}}><PencilIcon aria-hidden="true" /></Button>},
    ]
  }, [multiWorkspace, onAction, container])
  const table = useTable({
    features: dataGridFeatures, data: rows, columns,
    getRowId: (item: AgendaRow) => item.id,
    state: {sorting, pagination}, onSortingChange: setSorting, onPaginationChange: setPagination,
  })

  return <>
    <DataGrid table={table} recordCount={rows.length} onRowClick={showContact}
      i18n={{labels:{rowsPerPage:"Por página", previousPage:"Página anterior", nextPage:"Página siguiente"}}}
      emptyMessage={search ? "Ningún contacto coincide con la búsqueda" : "No hay contactos en este tipo"}
      tableLayout={{dense:true}}>
      <Frame dense variant="default" spacing="default" className="w-full">
        <FrameHeader className="flex-row items-center justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-px">
            <FrameTitle>Contactos</FrameTitle>
            <FrameDescription className="text-xs tabular-nums">{search ? `${rows.length} de ${countLabel(total)}` : countLabel(total)}</FrameDescription>
          </div>
          <div className="flex shrink-0 items-center gap-2 max-sm:gap-1.5">
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button type="button" variant="outline" className="max-sm:size-8 max-sm:p-0" aria-label="Importar y exportar contactos" />}>
                <DownloadIcon aria-hidden="true" /><span className="max-sm:sr-only">Importar y exportar</span>
              </DropdownMenuTrigger>
              <DropdownMenuContent container={container} align="end">
                <DropdownMenuItem onClick={() => onAction("pdf")}><FileTextIcon aria-hidden="true" />Exportar PDF</DropdownMenuItem>
                <DropdownMenuItem onClick={() => onAction("csv")}><DownloadIcon aria-hidden="true" />Exportar CSV</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => onAction("import")}><UploadIcon aria-hidden="true" />Importar contactos</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <Button type="button" className="max-sm:size-8 max-sm:p-0" onClick={() => onAction("create")} aria-label="Nuevo contacto">
              <PlusIcon aria-hidden="true" /><span className="max-sm:sr-only">Nuevo contacto</span>
            </Button>
          </div>
        </FrameHeader>

        <FramePanel className="p-0">
          <div className="flex flex-wrap items-center gap-2 px-4 py-2" data-agenda-toolbar>
            {!(expandSearch || search) && <Button type="button" variant="outline" size="icon" className="sm:hidden" aria-label="Buscar contactos"
              onClick={() => {setExpandSearch(true);requestAnimationFrame(() => searchInput.current?.focus())}}><SearchIcon aria-hidden="true" /></Button>}
            <InputGroup className={`${expandSearch || search ? "flex" : "max-sm:hidden"} w-full sm:w-64`}>
              <InputGroupAddon align="inline-start"><SearchIcon aria-hidden="true" /></InputGroupAddon>
              <InputGroupInput ref={searchInput} aria-label="Buscar contactos" type="search" autoComplete="off" spellCheck={false} placeholder="Nombre, ID o email"
                value={search} onChange={event => filter(category,event.currentTarget.value)} />
              {search && <InputGroupAddon align="inline-end"><InputGroupButton aria-label="Borrar búsqueda" size="icon-xs"
                onClick={() => {filter(category,"");searchInput.current?.focus()}}><XIcon aria-hidden="true" /></InputGroupButton></InputGroupAddon>}
            </InputGroup>
            <Select value={category} items={categories.map(value => ({value,label:spanishType(value)}))}
              onValueChange={value => {if (value) filter(String(value),search)}}>
              <SelectTrigger aria-label="Tipo de contacto"><SelectValue /></SelectTrigger>
              <SelectContent container={container} alignItemWithTrigger={false} align="start">
                {categories.map(value => <SelectItem key={value} value={value}>{spanishType(value)}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <Separator />
          <DataGridScrollArea orientation="horizontal"><DataGridTable /></DataGridScrollArea>
          <Separator />
          <FrameFooter><DataGridPagination sizes={[10,25,50,100]} /></FrameFooter>
        </FramePanel>
      </Frame>
    </DataGrid>

    <Sheet open={open && !!details} onOpenChange={setOpen} onOpenChangeComplete={next => {
      if (next) return
      const action = pendingAction.current
      pendingAction.current = null
      setSelected(null)
      action?.()
    }}>
      {selected && <SheetContent side="right" container={container} showCloseButton={false}
        className="w-full sm:max-w-[28rem]" finalFocus={() => trigger.current?.isConnected ? trigger.current : searchInput.current}>
        <SheetHeader className="gap-1 border-b pe-12">
          <SheetTitle className="wrap-anywhere">{selected.name}</SheetTitle>
          <SheetDescription>{[selected.num,spanishType(selected.type)].filter(Boolean).join(" · ")}</SheetDescription>
          <SheetClose render={<Button type="button" variant="ghost" size="icon-sm" className="cn-sheet-close" aria-label="Cerrar ficha" />}><XIcon aria-hidden="true" /></SheetClose>
        </SheetHeader>
        {details && <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4">
          <Frame variant="default" spacing="sm">
            <FrameHeader><FrameTitle>Datos del contacto</FrameTitle></FrameHeader>
            <FramePanel>
              <dl className="space-y-2">
                {details.fields.map(field => <div key={field.label} className="grid grid-cols-[minmax(0,8rem)_minmax(0,1fr)] gap-2 text-sm">
                  <dt className="text-muted-foreground">{field.label}</dt><dd className="wrap-anywhere">{field.value}</dd>
                </div>)}
                {details.folder && <div className="grid grid-cols-[minmax(0,8rem)_minmax(0,1fr)] gap-2 text-sm">
                  <dt className="text-muted-foreground">Carpeta</dt><dd className="wrap-anywhere">
                    {/^https?:\/\//i.test(details.folder) ? <a className="underline underline-offset-4" href={details.folder} target="_blank" rel="noopener noreferrer">Abrir carpeta <ArrowUpRightIcon className="inline size-3" aria-hidden="true" /></a> : details.folder}
                  </dd>
                </div>}
              </dl>
            </FramePanel>
          </Frame>
          <Frame variant="default" spacing="sm">
            <FrameHeader><FrameTitle>Proyectos relacionados</FrameTitle></FrameHeader>
            <FramePanel>
              {details.projects.length ? <ul className="space-y-1">{details.projects.map(project => <li key={project.id}>
                <Button type="button" variant="ghost" className="h-auto min-h-8 w-full justify-start gap-2 px-1 text-start"
                  onClick={() => leaveSheet(() => onAction("project",selected.id,project.id))}>
                  <FolderIcon aria-hidden="true" />
                  <span className="min-w-0"><span className="block truncate">{project.name}</span>
                    <span className="block truncate text-xs text-muted-foreground">{[project.num,project.role].filter(Boolean).join(" · ")}</span>
                  </span>
                  <ArrowUpRightIcon className="ms-auto" aria-hidden="true" />
                </Button>
              </li>)}</ul> : <p className="text-sm text-muted-foreground">Sin proyectos vinculados</p>}
            </FramePanel>
          </Frame>
        </div>}
        <SheetFooter className="flex-row justify-end border-t">
          <Button type="button" onClick={() => leaveSheet(() => onAction("edit",selected.id))} disabled={!details}><PencilIcon aria-hidden="true" />Editar contacto</Button>
        </SheetFooter>
      </SheetContent>}
    </Sheet>
  </>
}
