"use client"

import { useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react"
import { Subscribe, type Column, type ColumnDef, type PaginationState, type RowPinningState, type RowSelectionState, type SortingState, useTable } from "@tanstack/react-table"
import { ArrowUpRightIcon, DownloadIcon, EllipsisIcon, EyeIcon, FileTextIcon, FolderIcon, MessageCircleIcon, PencilIcon, PinIcon, PlusIcon, Trash2Icon, UploadIcon, XIcon } from "lucide-react"
import { Button } from "./vendor/reui/button"
import { Checkbox } from "./vendor/reui/checkbox"
import { DataGrid, dataGridFeatures, type DataGridFeatures } from "./vendor/reui/data-grid/data-grid"
import { DataGridColumnHeader } from "./vendor/reui/data-grid/data-grid-column-header"
import { DataGridScrollArea } from "./vendor/reui/data-grid/data-grid-scroll-area"
import { DataGridTableRowPin, DataGridTableRowSelect } from "./vendor/reui/data-grid/data-grid-table"
import { DataGridTableVirtual } from "./vendor/reui/data-grid/data-grid-table-virtual"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "./vendor/reui/dropdown-menu"
import { Frame, FrameDescription, FrameHeader, FramePanel, FrameTitle } from "./vendor/reui/frame"
import { Separator } from "./vendor/reui/separator"
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "./vendor/reui/sheet"
import type { FilterQuery } from "./vendor/reui/filters/filters-types"
import { CalendarPortal } from "./calendar-ui/portal"
import { AgendaSelectionBar, AgendaToolbar, ContactAvatar, ContactType, ContactValue, EMPTY_QUERY, matchAgendaRule, spanishType, TOOL_BUTTON, type AgendaRow } from "./agenda-grid-tools"

type RelatedProject = { id: string; name: string; num: string; role: string }
type ContactDetails = { fields: { label: string; value: string }[]; folder: string; projects: RelatedProject[] }
type AgendaAction = "create" | "edit" | "delete" | "project" | "import" | "whatsapp"

const countLabel = (count: number) => `${count} ${count === 1 ? "contacto" : "contactos"}`
const PHONE="(max-width: 639px)"
const CONTACT_BATCH = 40
const CONTACT_ROW_HEIGHT = 51
const GRID_VIEWPORT = '[data-slot="scroll-area-viewport"]'
function subscribePhone(change:()=>void) {
  const media=window.matchMedia(PHONE)
  media.addEventListener("change",change)
  return ()=>media.removeEventListener("change",change)
}
const pinnedSurface=[
  "[&_td[data-pinned=start]]:shadow-none! [&_th[data-pinned=start]]:shadow-none!",
  "[--data-grid-surface:var(--frame-panel-bg)] [&_th[data-pinned]]:bg-(--data-grid-surface) [&_[data-pinned]]:bg-clip-border!",
  "[&_tbody>tr[data-row-pinned]>td[data-pinned]]:bg-[color-mix(in_oklab,var(--muted)_30%,var(--data-grid-surface))]",
  "[&_tbody>tr[data-row-pinned]:hover>td[data-pinned]]:bg-[color-mix(in_oklab,var(--muted)_40%,var(--data-grid-surface))]",
  "[&_tbody>tr[data-state=selected]>td[data-pinned]]:bg-[color-mix(in_oklab,var(--muted)_50%,var(--data-grid-surface))]!",
].join(" ")
const CONTROL_CELL="px-0! [&_[data-slot=checkbox]]:mx-auto"
const PIN_SLOT="flex shrink-0 opacity-0 transition-opacity group-hover/row:opacity-100 group-data-[row-pinned]/row:opacity-100 focus-within:opacity-100 pointer-coarse:opacity-100"

function FixedColumnHeader({column,title}: {column:Column<DataGridFeatures,AgendaRow,unknown>;title:string}) {
  const sortOnly=useMemo<typeof column>(()=>Object.assign(Object.create(column),{getCanPin:()=>false}),[column])
  return <DataGridColumnHeader title={title} column={sortOnly} />
}

// The dense Frame, search toolbar, horizontal grid and right Sheet come from data-grid-base-2.
// The c-data-grid-27 virtual table loads local, sorted contacts as the user scrolls.
export function AgendaGrid({ rows, total, category, categories, search, multiWorkspace, initialPins, savePins, onFilter, onDetails, onAction, onExport, container }: {
  rows: AgendaRow[]; total: number; category: string; categories: string[]; search: string; multiWorkspace: boolean;
  initialPins:string[]; savePins:(pins:string[])=>void;
  onFilter: (category: string, search: string) => void;
  onDetails: (id: string) => ContactDetails | null;
  onAction: (action: AgendaAction, id?: string, projectId?: string) => void;
  onExport:(format:"csv"|"pdf",ids:string[])=>void;
  container: HTMLElement;
}) {
  const [sorting, setSorting] = useState<SortingState>([])
  const [limit, setLimit] = useState(CONTACT_BATCH)
  const [rowSelection,setRowSelection]=useState<RowSelectionState>({})
  const [pinKeys,setPinKeys]=useState(initialPins)
  const [query,setQuery]=useState<FilterQuery>(EMPTY_QUERY)
  const [selected, setSelected] = useState<AgendaRow | null>(null)
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLElement | null>(null)
  const tableBox = useRef<HTMLDivElement>(null)
  const searchInput = useRef<HTMLInputElement>(null)
  const pendingAction = useRef<(() => void) | null>(null)
  const row = selected && rows.find(item => item.id === selected.id)
  const details = row ? onDetails(row.id) : null
  const isPhone=useSyncExternalStore(subscribePhone,()=>window.matchMedia(PHONE).matches,()=>false)
  const filtered=useMemo(()=>rows.filter(item=>matchAgendaRule(item,query)??true),[rows,query])
  // TanStack slices after filtering and sorting. The first slice grows in place,
  // so every loaded record retains its ID and position in the result.
  const pagination: PaginationState = {pageIndex: 0, pageSize: limit}
  const selectedIds=filtered.filter(item=>rowSelection[item.id]).map(item=>item.id)
  const pinRows=useMemo(()=>new Map(filtered.map(item=>[item.pinKey,item.id])),[filtered])
  const rowPinning:RowPinningState={top:pinKeys.map(key=>pinRows.get(key)).filter((id):id is string=>!!id),bottom:[]}
  const pinnedCount = rowPinning.top?.length ?? 0

  useLayoutEffect(() => {
    setRowSelection({})
  }, [category, search, query])

  useLayoutEffect(() => {
    setLimit(CONTACT_BATCH)
    const viewport = tableBox.current?.querySelector<HTMLElement>(GRID_VIEWPORT)
    if (viewport) viewport.scrollTop = 0
  }, [category, search, query, sorting])

  useLayoutEffect(() => {
    const viewport = tableBox.current?.querySelector<HTMLElement>(GRID_VIEWPORT)
    if (!viewport || limit >= filtered.length) return
    const loadMore = () => setLimit(current => current === limit ? Math.min(current + CONTACT_BATCH, filtered.length) : current)
    const scroll = () => {
      const remaining = viewport.scrollHeight - viewport.clientHeight - viewport.scrollTop
      if (viewport.scrollTop > 0 && remaining < CONTACT_ROW_HEIGHT * 6) loadMore()
    }
    // Very tall workspaces can fit a complete batch without a scrollbar.
    const resize = new ResizeObserver(() => {
      const visibleHeight = Math.min(viewport.clientHeight, window.innerHeight - Math.max(0, viewport.getBoundingClientRect().top))
      if (visibleHeight >= limit * CONTACT_ROW_HEIGHT) loadMore()
    })
    viewport.addEventListener("scroll", scroll, {passive: true})
    resize.observe(viewport)
    return () => {
      viewport.removeEventListener("scroll", scroll)
      resize.disconnect()
    }
  }, [limit, filtered.length])

  function showContact(item: AgendaRow, origin?: HTMLElement) {
    trigger.current = origin || (container.getRootNode() as ShadowRoot).querySelector<HTMLButtonElement>(`[data-agenda-contact="${item.id}"]`)
    setSelected(item)
    setOpen(true)
  }
  function leaveSheet(action: () => void) {
    pendingAction.current = action
    setOpen(false)
  }
  function updatePins(pins:string[]) {
    setPinKeys(pins)
    savePins(pins)
  }

  const columns = useMemo<ColumnDef<DataGridFeatures, AgendaRow>[]>(() => {
    const column = (key: "num"|"fiscal"|"trade"|"workspace"|"phone"|"email"|"nif"|"city"|"country", title: string, size: number): ColumnDef<DataGridFeatures, AgendaRow> => ({
      accessorKey: key, id: key, size,
      header: ({column}) => <FixedColumnHeader title={title} column={column} />,
      cell: ({row}) => <ContactValue value={row.original[key]} review={key==="phone"||key==="nif"} />,
      meta:{headerTitle:title,headerClassName:"ps-3",cellClassName:"ps-3"},
    })
    return [
      {id:"select",size:49,enableHiding:false,enableSorting:false,enableResizing:false,
        header:({table})=><Subscribe source={table.atoms.rowSelection}>{selection=>{
          const loaded=Array.from(new Set([...table.getTopRows(),...table.getRowModel().rows].map(row=>row.id)))
          const every=loaded.length>0&&loaded.every(id=>selection[id])
          return <Checkbox aria-label="Seleccionar todos los contactos cargados" checked={every}
            indeterminate={!every&&loaded.some(id=>selection[id])} disabled={!loaded.length}
            onCheckedChange={checked=>table.setRowSelection(current=>{
              const next={...current}
              for(const id of loaded){if(checked)next[id]=true;else delete next[id]}
              return next
            })} />
        }}</Subscribe>,
        cell:({row})=><span className="flex justify-center" onClick={event=>event.stopPropagation()}>
          <DataGridTableRowSelect row={row} />
        </span>,
        meta:{headerClassName:CONTROL_CELL,cellClassName:CONTROL_CELL}},
      {accessorKey:"name", id:"contact", size:220,minSize:200,enableHiding:false,
        meta:{headerTitle:"Nombre",autoSize:true},
        header:({column})=><FixedColumnHeader title="Nombre" column={column} />,
        cell:({row})=>{
          const item=row.original
          return <div className="flex min-w-0 items-center gap-2.5">
            <ContactAvatar item={item} />
            <div className="flex min-w-0 flex-1 flex-col items-start gap-0.5">
              <button type="button" data-cell-interactive="" data-agenda-contact={item.id}
                className="text-foreground hover:text-primary max-w-full cursor-pointer truncate text-start font-medium underline-offset-2 transition-colors hover:underline"
                onClick={event=>{event.stopPropagation();showContact(item,event.currentTarget)}}>
                {item.name}
              </button>
              <span className="text-muted-foreground min-h-4 max-w-full truncate text-xs">{item.email}</span>
            </div>
            <span className={PIN_SLOT}><DataGridTableRowPin row={row} /></span>
          </div>
        }},
      column("num", "ID", 100),
      {accessorKey:"type", id:"type", size:112,
        header:({column}) => <FixedColumnHeader title="Tipo" column={column} />,
        cell:({row}) => <ContactType value={row.original.type} />,
        meta:{headerTitle:"Tipo",headerClassName:"ps-3",cellClassName:"ps-3"}},
      column("phone", "Teléfono", 134),
      column("fiscal","Empresa",150),
      column("nif", "NIF/CIF", 120),
      column("email","Correo electrónico",190),
      ...(multiWorkspace ? [column("workspace", "Espacio de trabajo", 159)] : []),
      {id:"actions",size:41,enableHiding:false,enableSorting:false,enableResizing:false,
        header:()=> <span className="sr-only">Acciones</span>,
        meta:{headerClassName:CONTROL_CELL,cellClassName:CONTROL_CELL},
        cell:({row})=>{
          const item=row.original
          return <div className="flex justify-center" onClick={event=>event.stopPropagation()}>
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger render={<Button type="button" variant="ghost" size="icon-sm" data-agenda-actions={item.id} aria-label={"Acciones de "+item.name} />}>
                <EllipsisIcon aria-hidden="true" />
              </DropdownMenuTrigger>
              <DropdownMenuContent container={container} align="end" className="w-auto">
                <DropdownMenuItem onClick={()=>showContact(item,(container.getRootNode() as ShadowRoot).querySelector<HTMLElement>('[data-agenda-actions="'+item.id+'"]')??undefined)}>
                  <EyeIcon aria-hidden="true" />Ver ficha
                </DropdownMenuItem>
                <DropdownMenuItem onClick={()=>onAction("edit",item.id)}><PencilIcon aria-hidden="true" />Editar</DropdownMenuItem>
                {item.canWhatsApp && <DropdownMenuItem onClick={()=>onAction("whatsapp",item.id)}>
                  <MessageCircleIcon aria-hidden="true" />Abrir conversación en WhatsApp
                </DropdownMenuItem>}
                <DropdownMenuItem onClick={()=>row.pin(row.getIsPinned()?false:"top")}>
                  <PinIcon aria-hidden="true" />{row.getIsPinned()?"Desfijar contacto":"Fijar contacto"}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onClick={()=>onAction("delete",item.id)}><Trash2Icon aria-hidden="true" />Eliminar contacto</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        }},
    ]
  }, [multiWorkspace, onAction, container])
  const table = useTable({
    features:dataGridFeatures,data:filtered,columns,autoResetPageIndex:false,
    getRowId: (item: AgendaRow) => item.id,
    state:{sorting,pagination,rowSelection,rowPinning,
      columnPinning:isPhone?{start:["select"],end:[]}:{start:["select","contact"],end:["actions"]}},
    enableRowSelection:true,enableRowPinning:true,keepPinnedRows:true,
    onSortingChange:setSorting,
    onRowSelectionChange:setRowSelection,
    onRowPinningChange:updater=>{
      const next=typeof updater==="function"?updater(rowPinning):updater
      const visible=next.top??[]
      updatePins([
        ...pinKeys.filter(key=>!pinRows.has(key)||visible.includes(pinRows.get(key)!)),
        ...visible.flatMap(id=>{
          const item=filtered.find(item=>item.id===id)
          return item&&!pinKeys.includes(item.pinKey)?[item.pinKey]:[]
        }),
      ])
    },
  })
  function clearSelection() {
    setRowSelection({})
    requestAnimationFrame(()=>(searchInput.current?.getClientRects().length?searchInput.current:
      (container.getRootNode() as ShadowRoot).querySelector<HTMLElement>('[data-agenda-toolbar] button'))?.focus())
  }

  return <CalendarPortal.Provider value={container}>
    <DataGrid table={table} recordCount={filtered.length} onRowClick={showContact}
      i18n={{labels:{selectRow:"Seleccionar contacto",pinRow:"Fijar contacto",unpinRow:"Desfijar contacto",sortAscending:"Ascendente",sortDescending:"Descendente"}}}
      emptyMessage={search||query.rules.length ? "Ningún contacto coincide con la búsqueda" : "No hay contactos en este tipo"}
      tableLayout={{dense:true,columnsResizable:true,columnsPinnable:true,cellBorder:true,headerSticky:true,rowsPinnable:true}}
      tableClassNames={{base:pinnedSurface,bodyRow:"group/row",rowPinned:"hover:bg-muted/40"}}>
      <Frame dense variant="default" spacing="default" className="h-full min-h-0 w-full rounded-none [--frame-radius:0px]">
        <FrameHeader className="shrink-0 flex-row items-center justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-px">
            <FrameTitle role="heading" aria-level={1}>Agenda</FrameTitle>
            <FrameDescription className="flex h-4 min-w-0 items-center gap-2 text-xs tabular-nums">
              {filtered.length!==total ? `${filtered.length} de ${countLabel(total)}` : countLabel(total)}
            </FrameDescription>
          </div>
          <div className="flex shrink-0 items-center gap-2 max-sm:gap-1.5">
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button type="button" variant="outline" className={TOOL_BUTTON} aria-label="Importar y exportar contactos" />}>
                <DownloadIcon aria-hidden="true" /><span className="max-sm:sr-only">Importar y exportar</span>
              </DropdownMenuTrigger>
              <DropdownMenuContent container={container} align="end">
                <DropdownMenuItem onClick={() => onExport("pdf",selectedIds)}><FileTextIcon aria-hidden="true" />Exportar PDF</DropdownMenuItem>
                <DropdownMenuItem onClick={() => onExport("csv",selectedIds)}><DownloadIcon aria-hidden="true" />Exportar CSV</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => onAction("import")}><UploadIcon aria-hidden="true" />Importar contactos</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <Button type="button" className={TOOL_BUTTON} onClick={() => onAction("create")} aria-label="Nuevo contacto">
              <PlusIcon aria-hidden="true" /><span className="max-sm:sr-only">Nuevo contacto</span>
            </Button>
          </div>
        </FrameHeader>

        <FramePanel className="flex min-h-0 flex-1 flex-col p-0">
          {selectedIds.length>0?
            <AgendaSelectionBar count={selectedIds.length} onExport={()=>onExport("csv",selectedIds)} onClear={clearSelection} />:
            <AgendaToolbar container={container} search={search} searchInput={searchInput} category={category} categories={categories} onFilter={onFilter}
              query={query} onQuery={setQuery}
              pinned={pinnedCount} onUnpin={()=>updatePins([])} />}
          <Separator className="h-px" />
          <div ref={tableBox} className="agenda-table-viewport min-h-0 min-w-0 flex-1" data-agenda-loaded={Math.min(limit,filtered.length)}>
            <DataGridScrollArea orientation="both" className="h-full">
              <DataGridTableVirtual estimateSize={CONTACT_ROW_HEIGHT} />
            </DataGridScrollArea>
          </div>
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
          <div className="flex items-center gap-2.5">
            <ContactAvatar item={selected} />
            <div className="min-w-0">
              <SheetTitle className="wrap-anywhere">{selected.name}</SheetTitle>
              <SheetDescription>{[selected.num,spanishType(selected.type)].filter(Boolean).join(" · ")}</SheetDescription>
            </div>
          </div>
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
        <SheetFooter className="flex-row flex-wrap justify-end border-t">
          {row?.canWhatsApp && <Button type="button" variant="outline" onClick={() => onAction("whatsapp",row.id)}>
            <MessageCircleIcon aria-hidden="true" />Abrir conversación en WhatsApp
          </Button>}
          <Button type="button" onClick={() => leaveSheet(() => onAction("edit",selected.id))} disabled={!details}><PencilIcon aria-hidden="true" />Editar contacto</Button>
        </SheetFooter>
      </SheetContent>}
    </Sheet>
  </CalendarPortal.Provider>
}
