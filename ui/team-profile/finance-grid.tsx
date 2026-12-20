"use client"

import { createPortal } from "react-dom"
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { es } from "date-fns/locale/es"
import {
  DataGrid,
  dataGridFeatures,
  type DataGridFeatures,
} from "./vendor/reui/data-grid/data-grid"
import { DataGridColumnHeader } from "./vendor/reui/data-grid/data-grid-column-header"
import { DataGridScrollArea } from "./vendor/reui/data-grid/data-grid-scroll-area"
import { DataGridTableVirtual } from "./vendor/reui/data-grid/data-grid-table-virtual"
import { Filters } from "./vendor/reui/filters/filters"
import type { FilterOperatorLabels } from "./vendor/reui/filters/filters-operators"
import {
  createFilterQuery,
  createFilterRule,
  isFilterRule,
} from "./vendor/reui/filters/filters-query"
import type {
  FilterEditorProps,
  FilterField,
  FilterLabels,
  FilterNode,
  FilterOption,
  FilterQuery,
  FilterValueDisplayContext,
} from "./vendor/reui/filters/filters-types"
import {
  type ColumnDef,
  type SortingState,
  type Updater,
  useTable,
} from "@tanstack/react-table"
import {
  CalendarDaysIcon,
  EllipsisIcon,
  FileTextIcon,
  SignpostIcon,
} from "lucide-react"

import { cn } from "cn"
import { Badge } from "./vendor/reui/badge"
import { Button } from "./vendor/reui/button"
import { Calendar } from "./vendor/reui/calendar"
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "./vendor/reui/card"
import { CalendarPortal } from "./calendar-ui/portal"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "./calendar-ui/dropdown-menu"
import { InvoiceOverview } from "./finance-insights"
import { FinanceCardList, FinanceSortMenu, useFinanceMobile } from "./finance-responsive"
import { InvoiceTiles } from "./licensed/finance-invoice-tiles/card-grid"

export interface FinanceGridRow {
  id: string
  ref: string
  date: string
  dueDate?: string
  status: string
  statusLabel: string
  statusTone: "paid" | "partial" | "overdue" | "pending"
  client: string
  brand?: string
  invoiced?: boolean
  projectId: string
  projectCode: string
  projectName: string
  total: number
  actions?: {key: string; label: string}[]
}

type QuoteStatus = { key: string; label: string; tone: FinanceGridRow["statusTone"] }

interface FinanceGridProps {
  book: "sales" | "expenses" | "quotes"
  rows: FinanceGridRow[]
  currency?: string
  locale?: string
  container?: HTMLElement
  filterSlot?: HTMLElement
  onProject?: (projectId: string) => void
  onAction?: (id: string, action: string) => void
  statuses?: QuoteStatus[]
  emptyMessage?: string
  initialQuery?: FilterQuery
  onQueryChange?: (query: FilterQuery) => void
  initialSorting?: SortingState
  onSortChange?: (sorting: SortingState) => void
  onStatus?: (id: string, status: string) => void
  onClient?: (id: string) => void
}

const SEED = createFilterQuery<unknown>(
  [
    createFilterRule({
      id: "initial-status",
      path: ["status"],
      operator: "is_any_of",
    }),
    createFilterRule({
      id: "initial-date",
      path: ["date"],
      operator: "is",
    }),
  ],
  "and"
)
const QUOTE_SEED = createFilterQuery<unknown>([
  SEED.rules[0],
  createFilterRule({ id: "initial-from", path: ["from"], operator: "is_on_or_after" }),
  createFilterRule({ id: "initial-to", path: ["to"], operator: "is_on_or_before" }),
  createFilterRule({ id: "initial-client", path: ["client"], operator: "is_any_of" }),
], "and")
const GUTTER_START = "ps-4"
const GUTTER_END = "pe-4"
const MOBILE_TRANCHE = 24
const displayDate = (date: string) => date ? date.split("-").reverse().join("/") : "Sin fecha"

function documentNumberOrder(a: FinanceGridRow, b: FinanceGridRow) {
  const left = /\d+$/.exec(a.ref.trim())?.[0].replace(/^0+(?=\d)/, "") ?? ""
  const right = /\d+$/.exec(b.ref.trim())?.[0].replace(/^0+(?=\d)/, "") ?? ""
  return left.length - right.length || left.localeCompare(right) ||
    a.date.slice(0, 4).localeCompare(b.date.slice(0, 4)) ||
    a.ref.replace(/\d+\s*$/, "").localeCompare(b.ref.replace(/\d+\s*$/, ""), "es", { numeric: true }) ||
    a.date.localeCompare(b.date) || a.ref.localeCompare(b.ref) || a.id.localeCompare(b.id)
}

function FinanceStatus({item, statuses, onStatus}: {
  item: FinanceGridRow
  statuses?: QuoteStatus[]
  onStatus?: FinanceGridProps["onStatus"]
}) {
  const tone = statusTones[item.statusTone]
  const quote = Boolean(statuses)
  const ordinary = quote || item.statusTone !== "overdue"
  const badge = <><Dot className={statusDotClass(item.statusTone, quote)} />{item.statusLabel}</>
  if (!onStatus) return <Badge variant={tone.badge} data-finance-status-ordinary={ordinary || undefined} className="gap-1.5">{badge}</Badge>
  return <div className="flex min-w-0 flex-col items-start gap-0.5">
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button type="button" variant="outline" size="sm" className="finance-status-trigger h-6 gap-1.5 rounded-full px-2 text-xs"
        data-finance-status-tone={item.statusTone} data-finance-status-ordinary={ordinary || undefined}
        aria-label={`Estado de ${item.ref}: ${item.statusLabel}`} />}>
        {badge}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-36">
        {statuses?.map(status => <DropdownMenuItem key={status.key} disabled={item.status === status.key}
          onClick={() => onStatus(item.id, status.key)}>
          <Dot className={statusDotClass(status.tone, quote)} />{status.label}
        </DropdownMenuItem>)}
      </DropdownMenuContent>
    </DropdownMenu>
    {item.invoiced && <span className="text-muted-foreground text-xs">Convertido en Factura</span>}
  </div>
}

function FinanceRowActions({item, onAction, directDocument = false}: {
  item: FinanceGridRow
  onAction?: FinanceGridProps["onAction"]
  directDocument?: boolean
}) {
  const actions = (item.actions ?? []).filter(action => !directDocument || action.key !== "documento")
  if (!actions.length) return null
  return <DropdownMenu>
    <DropdownMenuTrigger render={<Button variant="ghost" size="icon" className={directDocument ? "size-11" : "size-7"} aria-label={"Opciones de " + item.ref} />}>
      <EllipsisIcon className="size-4" aria-hidden="true" />
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" className="w-max min-w-40">
      {actions.map(({key,label}) => <DropdownMenuItem key={key} onClick={() => onAction?.(item.id,key)}>{label}</DropdownMenuItem>)}
    </DropdownMenuContent>
  </DropdownMenu>
}

function FinanceDocumentSummary({item, format, onAction, onProject, onStatus, onClient, statuses}: {
  item: FinanceGridRow
  format: (amount: number) => string
  onAction?: FinanceGridProps["onAction"]
  onProject?: FinanceGridProps["onProject"]
  onStatus?: FinanceGridProps["onStatus"]
  onClient?: FinanceGridProps["onClient"]
  statuses?: QuoteStatus[]
}) {
  const document = item.actions?.find(action => action.key === "documento")
  return <>
    <div className="grid min-w-0 gap-1">
      {onClient
        ? <Button type="button" variant="ghost" className="h-auto min-h-11 w-fit max-w-full whitespace-normal px-0 py-0 text-start hover:underline"
            onClick={() => onClient(item.id)}><span className="wrap-anywhere">{item.client}</span></Button>
        : <strong className="wrap-anywhere text-sm font-medium">{item.client}</strong>}
      <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
        <span className="wrap-anywhere font-medium text-foreground">{item.ref}</span>
        <span>{displayDate(item.date)}</span>
        {item.dueDate && <span>Vence {displayDate(item.dueDate)}</span>}
        {item.brand && <span className="wrap-anywhere">{item.brand}</span>}
      </div>
    </div>
    <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
      <FinanceStatus item={item} statuses={statuses} onStatus={onStatus} />
      <span className="ms-auto wrap-anywhere text-base font-semibold tabular-nums">{format(item.total)}</span>
    </div>
    <div className="finance-document-actions flex min-w-0 flex-wrap items-center gap-1 border-t pt-1.5">
      {document && <Button variant="outline" className="min-h-11 min-w-0 flex-1 whitespace-normal" aria-label={document.label + " · " + item.ref}
        onClick={() => onAction?.(item.id, document.key)}>
        <FileTextIcon aria-hidden="true" /><span>{document.label}</span>
      </Button>}
      {item.projectId && <Button variant="ghost" className="min-h-11 min-w-0 max-w-full whitespace-normal px-2"
        aria-label={"Abrir proyecto " + (item.projectCode || item.projectName)} onClick={() => onProject?.(item.projectId)}>
        <img src="/brand/finance-icons/folder-simple-star-light.svg" className="size-3.5" alt="" />
        <span className="wrap-anywhere">{item.projectCode || item.projectName}</span>
      </Button>}
      <FinanceRowActions item={item} onAction={onAction} directDocument />
    </div>
  </>
}

const SPANISH_OPERATORS: FilterOperatorLabels = {
  contains: "contiene",
  not_contains: "no contiene",
  starts_with: "empieza por",
  ends_with: "termina en",
  is: "es",
  is_not: "no es",
  is_any_of: "es cualquiera de",
  is_none_of: "no es ninguno de",
  has_any_of: "contiene cualquiera de",
  has_all_of: "contiene todos",
  has_none_of: "no contiene ninguno",
  eq: "es igual a",
  neq: "no es igual a",
  gt: "es mayor que",
  gte: "es igual o mayor que",
  lt: "es menor que",
  lte: "es igual o menor que",
  between: "está entre",
  not_between: "no está entre",
  is_before: "es anterior a",
  is_after: "es posterior a",
  is_on_or_before: "es igual o anterior a",
  is_on_or_after: "es igual o posterior a",
  empty: "está vacío",
  not_empty: "no está vacío",
}

const SPANISH_FILTER_LABELS: Partial<FilterLabels> = {
  addFilter: "Añadir filtro",
  advancedFilter: "Filtro avanzado",
  showRecords: "Mostrar facturas",
  builderEmpty: "Todavía no hay filtros",
  builderEmptyHint: "Añade un filtro para concretar las facturas que quieres ver.",
  addCondition: "Añadir filtro",
  addConditionGroup: "Añadir grupo",
  addToGroup: "Añadir filtro a este grupo",
  removeGroup: "Eliminar grupo",
  wrapInGroup: "Agrupar",
  ungroup: "Desagrupar",
  moveToTopLevel: "Mover al nivel principal",
  moveToGroup: (position) => `Mover al grupo ${position}`,
  reorder: "Reordenar",
  reorderHint: "Pulsa Alt y las flechas arriba o abajo para reordenar",
  groupAll: "Se cumplen todas las condiciones…",
  groupAny: "Se cumple cualquiera de las condiciones…",
  groupPlaceholder: "Arrastra filtros aquí",
  rowLabel: (condition, depth) => `${condition}, nivel ${depth}`,
  groupLabel: (description, depth) => `${description}, nivel ${depth}`,
  groupAnnouncement: (added) => (added ? "Grupo añadido" : "Grupo eliminado"),
  reorderAnnouncement: (label, position, total) =>
    `${label} movido a la posición ${position} de ${total}`,
  moveAnnouncement: (label, destination, position, total) =>
    `${label} movido a ${destination}, posición ${position} de ${total}`,
  clearAll: "Borrar todo",
  groupMenu: "Opciones del grupo",
  searchFields: "Buscar filtros…",
  searchOperators: "Buscar condiciones…",
  searchOptions: "Buscar…",
  back: "Volver",
  clear: "Borrar",
  apply: "Aplicar",
  discard: "Descartar cambios",
  empty: "Sin resultados",
  loading: "Cargando…",
  loadingMore: "Cargando más…",
  loadMore: "Cargar más",
  error: "No se ha podido cargar",
  retry: "Reintentar",
  where: "Donde",
  and: "Y",
  or: "O",
  combinator: "Cambiar combinación",
  combinatorLabel: (word) => `${word}, cambiar combinación`,
  duplicate: "Duplicar",
  negate: "Negar",
  convertToAdvanced: "Editor avanzado",
  remove: "Eliminar",
  chipMenu: (fieldLabel) => `Opciones del filtro ${fieldLabel}`,
  filtersLabel: "Filtros",
  filterLabel: (condition) => condition,
  readOnly: "Solo lectura. Estos filtros no se pueden modificar.",
  pathSeparator: " > ",
  valuePlaceholder: "Escribe un valor…",
  selectPlaceholder: "Seleccionar…",
  noValue: "sin valor",
  selectCondition: "Seleccionar condición",
  incomplete: "filtro incompleto",
  branchAffordance: "abre una lista",
  exclusiveHint: "no se puede combinar con otras opciones",
  exclusiveAnnouncement: (label, cleared) =>
    `${label} seleccionado. ${cleared} ${cleared === 1 ? "selección eliminada" : "selecciones eliminadas"}.`,
  itemCount: (count) => `${count} ${count === 1 ? "elemento" : "elementos"}`,
  fieldsLabel: "Filtros disponibles",
  resultsAnnouncement: (count) => `${count} ${count === 1 ? "resultado" : "resultados"}`,
  actionsLabel: "Acciones",
  stepAnnouncement: (step, label) =>
    step === "field"
      ? `Elige un filtro. ${label}`
      : step === "operator"
        ? `Elige una condición para ${label}`
        : `Introduce un valor para ${label}`,
  countAnnouncement: (count) =>
    `${count} ${count === 1 ? "filtro aplicado" : "filtros aplicados"}`,
  valueCount: (count) => `${count} ${count === 1 ? "seleccionado" : "seleccionados"}`,
  valueDetail: (summary, values) => `${summary}: ${values.join(", ")}`,
  valueRange: (from, to) => `${from} a ${to}`,
  rangeFrom: (fieldLabel) => `${fieldLabel}, desde`,
  rangeTo: (fieldLabel) => `${fieldLabel}, hasta`,
  rangeSeparator: "a",
  negated: (operatorLabel) => `no ${operatorLabel}`,
  issueOperator: "Elige una condición",
  issueValue: "Introduce un valor",
  issueRange: "Completa los dos extremos del intervalo",
  issueRangeOrder: "La fecha o cantidad final es anterior a la inicial",
  issueEmptyGroup: "Este grupo todavía no tiene condiciones",
  issueSummary: (count) =>
    `${count} ${count === 1 ? "fila necesita" : "filas necesitan"} revisión`,
}

const SPANISH_DATA_GRID_LABELS = {
  sortAscending: "Ascendente",
  sortDescending: "Descendente",
  pinColumnStart: "Fijar a la izquierda",
  pinColumnEnd: "Fijar a la derecha",
  moveColumnStart: "Mover a la izquierda",
  moveColumnEnd: "Mover a la derecha",
  columnsMenu: "Columnas",
  unpinColumn: (title: string) => `Dejar de fijar la columna ${title}`,
  toggleColumns: "Mostrar u ocultar columnas",
  rowCreate: "Añadir fila",
  pinRow: "Fijar fila",
  unpinRow: "Dejar de fijar fila",
  selectRow: "Seleccionar fila",
  selectAll: "Seleccionar todo",
  expandRow: "Desplegar fila",
  collapseRow: "Replegar fila",
  dragToReorder: "Arrastrar para reordenar",
  dragToReorderRow: "Arrastrar para reordenar la fila",
  reorderingUnavailable: "No se puede reordenar",
  loading: "Cargando…",
  empty: "No hay datos disponibles",
  allRowsLoaded: "Todos los registros están cargados",
  rowsPerPage: "Facturas por página",
  paginationInfo: ({ from, to, count }: { from: number; to: number; count: number }) =>
    `${from} - ${to} de ${count}`,
  previousPage: "Ir a la página anterior",
  nextPage: "Ir a la página siguiente",
  goToPage: (page: number) => `Ir a la página ${page}`,
  paginationEllipsis: "…",
  filterSelectedCount: (count: number) =>
    `${count} ${count === 1 ? "seleccionado" : "seleccionados"}`,
  filterNoResults: "No se han encontrado resultados.",
  filterClear: "Borrar filtros",
}

const statusTones = {
  paid: {badge: "success-light", dot: "bg-(--moderno-success-text)"},
  partial: {badge: "warning-light", dot: "bg-(--moderno-warning-text)"},
  overdue: {badge: "destructive-light", dot: "bg-(--moderno-danger-text)"},
  pending: {badge: "secondary", dot: "bg-(--moderno-muted)"},
} as const

function statusDotClass(tone: FinanceGridRow["statusTone"], quote: boolean) {
  return cn(statusTones[tone].dot, (quote || tone !== "overdue") && "finance-status-dot-ordinary")
}

function Dot({ className }: { className: string }) {
  return <span className={cn("size-2 shrink-0 rounded-full", className)} aria-hidden="true" />
}

function FilterDateEditor({
  value,
  onValueChange,
  commit,
  cancel,
  labels,
  host,
}: FilterEditorProps) {
  const selected = isIsoDate(value)
    ? new Date(`${String(value)}T00:00:00`)
    : undefined
  const toIsoDate = (date: Date) =>
    [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, "0"),
      String(date.getDate()).padStart(2, "0"),
    ].join("-")
  return (
    <div data-slot="filter-editor" className="flex w-fit max-w-[calc(100vw-2rem)] flex-col gap-2 p-2">
      <Calendar
        mode="single"
        locale={es}
        selected={selected}
        defaultMonth={selected}
        onSelect={(date) => onValueChange(date ? toIsoDate(date) : undefined)}
      />
      {host === "create" ? null : (
        <div className="flex items-center justify-between gap-1.5 border-t pt-2">
          <Button variant="ghost" onClick={() => onValueChange(undefined)}>{labels.clear}</Button>
          <div className="flex items-center gap-1.5">
            <Button variant="ghost" onClick={cancel}>{labels.discard}</Button>
            <Button onClick={() => commit()}>{labels.apply}</Button>
          </div>
        </div>
      )}
    </div>
  )
}

function StackedTones({
  options,
  empty,
  tones,
}: {
  options: FilterOption[]
  empty: string
  tones: Map<string, string>
}) {
  const tone = (value: string) => tones.get(value) ?? "bg-muted-foreground"
  if (options.length === 0) return <>{empty}</>
  if (options.length === 1) {
    return (
      <span className="flex min-w-0 items-center gap-1.5">
        <Dot className={tone(options[0].value)} />
        <span className="truncate">{options[0].label}</span>
      </span>
    )
  }
  return (
    <span className="flex items-center gap-1.5">
      <span className="flex items-center">
        {options.slice(0, 4).map((option) => (
          <span
            key={option.value}
            className={cn(
              "ring-background -ml-1 size-2.5 rounded-full ring-2 first:ml-0",
              tone(option.value)
            )}
          />
        ))}
      </span>
      <span className="text-muted-foreground text-xs tabular-nums">
        {options.length}
      </span>
    </span>
  )
}

const list = (value: unknown) => (Array.isArray(value) ? value.map(String) : [])
const text = (value: unknown) => String(value ?? "").toLocaleLowerCase("es")
const isIsoDate = (value: unknown) => /^\d{4}-\d{2}-\d{2}$/.test(String(value ?? ""))
const compare = (actual: unknown, expected: unknown) =>
  isIsoDate(actual) && isIsoDate(expected)
    ? String(actual).localeCompare(String(expected))
    : Number(actual) - Number(expected)
const TESTS: Record<string, (actual: unknown, value: unknown) => boolean> = {
  is: (actual, value) => String(actual) === String(value),
  is_not: (actual, value) => String(actual) !== String(value),
  is_any_of: (actual, value) => list(value).includes(String(actual)),
  is_none_of: (actual, value) => !list(value).includes(String(actual)),
  contains: (actual, value) => text(actual).includes(text(value)),
  not_contains: (actual, value) => !text(actual).includes(text(value)),
  starts_with: (actual, value) => text(actual).startsWith(text(value)),
  ends_with: (actual, value) => text(actual).endsWith(text(value)),
  eq: (actual, value) => Number(actual) === Number(value),
  neq: (actual, value) => Number(actual) !== Number(value),
  gt: (actual, value) => compare(actual, value) > 0,
  gte: (actual, value) => compare(actual, value) >= 0,
  lt: (actual, value) => compare(actual, value) < 0,
  lte: (actual, value) => compare(actual, value) <= 0,
  is_before: (actual, value) => compare(actual, value) < 0,
  is_after: (actual, value) => compare(actual, value) > 0,
  is_on_or_before: (actual, value) => compare(actual, value) <= 0,
  is_on_or_after: (actual, value) => compare(actual, value) >= 0,
  between: (actual, value) => {
    const [from, to] = list(value)
    return compare(actual, from) >= 0 && compare(actual, to) <= 0
  },
  not_between: (actual, value) => {
    const [from, to] = list(value)
    return !(compare(actual, from) >= 0 && compare(actual, to) <= 0)
  },
  empty: (actual) => actual === undefined || actual === null || actual === "",
  not_empty: (actual) => !(actual === undefined || actual === null || actual === ""),
}

function filterRecord(row: FinanceGridRow) {
  return {
    status: row.status,
    date: row.date,
    from: row.date,
    to: row.date,
    client: row.client,
    total: row.total,
    projectId: row.projectId || "__none__",
    invoice: { ref: row.ref, date: row.date, dueDate: row.dueDate || "" },
  }
}

function read(row: FinanceGridRow, path: string[]): unknown {
  return path.reduce<unknown>(
    (value, key) =>
      typeof value === "object" && value !== null
        ? (value as Record<string, unknown>)[key]
        : undefined,
    filterRecord(row)
  )
}

function isIncomplete(operator: string, value: unknown): boolean {
  if (operator === "empty" || operator === "not_empty") return false
  if (value === undefined || value === null || value === "") return true
  if (!Array.isArray(value)) return false
  return (
    value.length === 0 ||
    value.some((entry) => entry === undefined || entry === null || entry === "")
  )
}

function matches(row: FinanceGridRow, node: FilterNode): boolean {
  if (!isFilterRule(node)) {
    if (node.rules.length === 0) return true
    return node.combinator === "and"
      ? node.rules.every((child) => matches(row, child))
      : node.rules.some((child) => matches(row, child))
  }
  const test = TESTS[node.operator]
  if (!test || isIncomplete(node.operator, node.value)) return true
  const result = test(read(row, node.path), node.value)
  return node.negated ? !result : result
}

function TermReach({ hits, total }: { hits: number | null; total: number }) {
  if (hits === null) return null
  return (
    <span
      className={cn(
        "shrink-0 text-xs tabular-nums @max-[7rem]/cell:hidden",
        hits === 0 ? "text-destructive" : "text-muted-foreground"
      )}
    >
      {hits}/{total}
    </span>
  )
}

function FinanceGrid({
  book,
  rows: sourceRows,
  filterSlot,
  currency = "EUR",
  locale = "es-ES",
  onProject,
  onAction,
  statuses: quoteStatuses,
  emptyMessage = "Ninguna factura coincide con estos filtros",
  initialQuery,
  onQueryChange,
  initialSorting,
  onSortChange,
  onStatus,
  onClient,
}: FinanceGridProps) {
  const quotes = book === "quotes"
  const seed = quotes ? QUOTE_SEED : SEED
  const recordLabel = quotes ? "presupuestos" : "facturas"
  const title = quotes ? "Presupuestos" : book === "sales" ? "Facturas emitidas" : "Facturas recibidas"
  const mobile = useFinanceMobile()
  const cardRef = useRef<HTMLDivElement>(null)
  const workspace = useRef<HTMLElement | null>(null)
  const mobileViewport = useRef<HTMLDivElement>(null)
  const nextTranche = useRef<HTMLDivElement>(null)
  const [compact, setCompact] = useState(false)
  const [limit, setLimit] = useState(MOBILE_TRANCHE)
  const [query, setQuery] = useState<FilterQuery>(initialQuery ?? seed)
  const [sorting, setSorting] = useState<SortingState>(initialSorting ?? [
    { id: book === "expenses" ? "amount" : "invoice", desc: true },
  ])
  const formatter = useMemo(
    () => new Intl.NumberFormat(locale, { style: "currency", currency }),
    [locale, currency]
  )
  const dateFormatter = useMemo(
    () => new Intl.DateTimeFormat(locale, { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" }),
    [locale]
  )

  useLayoutEffect(() => {
    const card = cardRef.current
    if (!card) return
    const root = card.getRootNode()
    const main = root instanceof ShadowRoot ? root.host.closest<HTMLElement>(".main") : null
    workspace.current = main
    const route = document.getElementById("page-route-bar")
    const records = card.querySelector<HTMLElement>(".finance-ledger-records")
    let animationFrame = 0
    const schedule = () => {
      cancelAnimationFrame(animationFrame)
      animationFrame = requestAnimationFrame(() => {
        const viewport = window.visualViewport
        const screenBottom = viewport ? viewport.height + viewport.offsetTop : window.innerHeight
        const workspaceBox = main?.getBoundingClientRect()
        const cardBox = card.getBoundingClientRect()
        const viewportBottom = Math.min(screenBottom, workspaceBox?.bottom ?? screenBottom)
        const gutter = main ? parseFloat(getComputedStyle(main).paddingBottom) || 0 : 0
        const top = cardBox.top + (main?.scrollTop ?? 0)
        const available = Math.floor(viewportBottom - top - gutter)
        const controls = records ? card.offsetHeight - records.offsetHeight : 0
        const minimum = controls + (mobile ? 128 : 96)
        const useWorkspaceScroll = mobile && Boolean(main) && available < minimum
        // Extend only the scroll viewport through the workspace's actual gutter.
        // The table, cards and controls keep their existing content edge.
        const workspaceEnd = main && workspaceBox ? workspaceBox.left + main.clientWidth : cardBox.right
        const edge = useWorkspaceScroll || document.body.classList.contains("secretary-lateral")
          ? 0 : Math.max(0, workspaceEnd - cardBox.right)
        card.style.setProperty("--finance-ledger-height", `${Math.max(minimum, available)}px`)
        card.style.setProperty("--finance-ledger-end-gutter", `${edge}px`)
        card.toggleAttribute("data-ledger-edge", edge > 0)
        setCompact(useWorkspaceScroll)
      })
    }
    schedule()
    window.addEventListener("resize", schedule)
    window.visualViewport?.addEventListener("resize", schedule)
    const observer = new ResizeObserver(schedule)
    if (main) observer.observe(main)
    if (route) observer.observe(route)
    for (const section of card.children) {
      if (section !== records) observer.observe(section)
    }
    return () => {
      cancelAnimationFrame(animationFrame)
      window.removeEventListener("resize", schedule)
      window.visualViewport?.removeEventListener("resize", schedule)
      observer.disconnect()
    }
  }, [mobile])

  useLayoutEffect(() => {
    const card = cardRef.current
    const viewport = card?.hasAttribute("data-compact-ledger") ? workspace.current
      : mobileViewport.current || card?.querySelector('[data-slot="scroll-area-viewport"]')
    viewport?.scrollTo({ top: 0 })
    setLimit(MOBILE_TRANCHE)
  }, [query, sorting, mobile])

  const fields = useMemo<FilterField[]>(() => {
    const statuses = quoteStatuses ?? Array.from(new Map(sourceRows.map((row) => [row.status, row])).values())
      .map(row => ({ key: row.status, label: row.statusLabel, tone: row.statusTone }))
    const tones = new Map(statuses.map(status => [status.key, statusDotClass(status.tone, quotes)]))
    const reach = (path: string[], context: FilterValueDisplayContext) => {
      const test = TESTS[context.operator.value]
      if (!test || isIncomplete(context.operator.value, context.value)) return null
      return sourceRows.filter((row) => test(read(row, path), context.value)).length
    }
    const dateText = ({ value, labels }: FilterValueDisplayContext) => {
      const format = (entry: unknown) =>
        isIsoDate(entry)
          ? dateFormatter.format(new Date(`${String(entry)}T00:00:00Z`))
          : ""
      const [from, to] = Array.isArray(value)
        ? [format(value[0]), format(value[1])]
        : [format(value), ""]
      if (from && to) return labels.valueRange(from, to)
      return from || to || "cualquier fecha"
    }
    const dateField = (id: string, label: string, operator: "is" | "is_on_or_after" | "is_on_or_before"): FilterField => ({
      id,
      label,
      type: "text",
      operators: [{ value: operator, label: SPANISH_OPERATORS[operator] }],
      defaultOperator: operator,
      editor: FilterDateEditor,
      renderValue: (context) => (
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="truncate tabular-nums">{dateText(context)}</span>
          <TermReach hits={reach([id], context)} total={sourceRows.length} />
        </span>
      ),
      valueText: dateText,
      icon: <CalendarDaysIcon />,
      data: { advancedStatic: true },
    })
    const sharedStatus: FilterField = {
      id: "status",
      label: "Estado",
      type: "select",
      defaultOperator: "is_any_of",
      options: statuses.map((row) => ({
        value: row.key,
        label: row.label,
        icon: <Dot className={statusDotClass(row.tone, quotes)} />,
      })),
      renderValue: ({ options }) => (
        <StackedTones options={options} empty="cualquier estado" tones={tones} />
      ),
      icon: <SignpostIcon />,
      data: { advancedStatic: true },
    }
    if (!quotes) return [sharedStatus, dateField("date", "Fecha", "is")]
    const customers = Array.from(new Set(sourceRows.map(row => row.client))).sort((a, b) => a.localeCompare(b, locale))
    return [sharedStatus, dateField("from", "Desde", "is_on_or_after"), dateField("to", "Hasta", "is_on_or_before"), {
      id: "client", label: "Cliente", type: "select", defaultOperator: "is_any_of",
      options: customers.map(label => ({ value: label, label })),
      data: { advancedStatic: true },
    }]
  }, [dateFormatter, locale, quotes, quoteStatuses, sourceRows])

  const rows = useMemo(
    () => sourceRows.filter((row) => matches(row, query)),
    [sourceRows, query]
  )
  const total = useMemo(
    () => rows.reduce((sum, row) => sum + row.total, 0),
    [rows]
  )
  const applyQuery = (next: FilterQuery) => {
    setQuery(next)
    onQueryChange?.(next)
  }

  function applySorting(update: Updater<SortingState>) {
    const next = typeof update === "function" ? update(sorting) : update
    setSorting(next)
    onSortChange?.(next)
  }

  const columns = useMemo<ColumnDef<DataGridFeatures, FinanceGridRow>[]>(
    () => [
      {
        id: "invoice",
        accessorFn: (row) => `${row.date} ${row.ref}`,
        header: ({ column }) => <DataGridColumnHeader title={quotes ? "Presupuesto" : "Factura"} column={column} />,
        cell: ({ row }) => (
          <div className="min-w-0">
            <div className="text-foreground truncate font-medium">{row.original.ref}</div>
            <div className="text-muted-foreground truncate text-xs">
              {displayDate(row.original.date)}
            </div>
            {row.original.brand && <div className="text-muted-foreground truncate text-xs" title={row.original.brand}>{row.original.brand}</div>}
            {row.original.dueDate && <div className="text-muted-foreground truncate text-xs">Vence {row.original.dueDate.split("-").reverse().join("/")}</div>}
          </div>
        ),
        size: 125,
        enableSorting: true,
        sortFn: book === "expenses" ? "auto" : (a, b) => documentNumberOrder(a.original, b.original),
        meta: { headerClassName: GUTTER_START, cellClassName: GUTTER_START },
      },
      { id: "date", accessorKey: "date", enableSorting: true },
      {
        id: "status",
        accessorFn: (row) => row.statusLabel,
        header: ({ column }) => <DataGridColumnHeader title="Estado" column={column} />,
        cell: ({ row }) => <FinanceStatus item={row.original} statuses={quoteStatuses} onStatus={onStatus} />,
        size: 110,
        enableSorting: true,
      },
      {
        accessorKey: "client",
        id: "client",
        header: ({ column }) => <DataGridColumnHeader title={book === "expenses" ? "Proveedor" : "Cliente"} column={column} />,
        cell: ({ row }) => onClient
          ? <Button type="button" variant="ghost" className="h-auto max-w-full px-0 py-0 text-start hover:underline"
              onClick={() => onClient(row.original.id)}><span className="truncate">{row.original.client}</span></Button>
          : <span className="block min-w-0 truncate">{row.original.client}</span>,
        size: 134,
        enableSorting: true,
      },
      {
        id: "project",
        accessorFn: (row) => row.projectName || row.projectCode,
        header: ({ column }) => <DataGridColumnHeader title="Proyecto" column={column} />,
        cell: ({ row }) => row.original.projectId ? (
          <Button
            variant="outline"
            className="h-7 max-w-full gap-1.5 px-2"
            onClick={() => onProject?.(row.original.projectId)}
          >
            <img src="/brand/finance-icons/folder-simple-star-light.svg" className="size-3.5" alt="" />
            <span className="truncate">{row.original.projectCode || row.original.projectName}</span>
          </Button>
        ) : <span className="text-muted-foreground">—</span>,
        size: 79,
        enableSorting: true,
      },
      {
        accessorKey: "total",
        id: "amount",
        header: ({ column }) => (
          <DataGridColumnHeader
            title={quotes ? "Importe" : "Importe (con IVA)"}
            column={column}
            className="ms-auto -me-2"
          />
        ),
        cell: ({ row }) => (
          <div className="flex items-center justify-end gap-1.5">
            <span className="font-medium tabular-nums">{formatter.format(row.original.total)}</span>
            <FinanceRowActions item={row.original} onAction={onAction} />
          </div>
        ),
        size: 104,
        enableSorting: true,
        meta: {
          headerClassName: `text-right rtl:text-left ${GUTTER_END}`,
          cellClassName: `text-right rtl:text-left ${GUTTER_END}`,
        },
      },
    ],
    [book, formatter, onAction, onClient, onProject, onStatus, quotes, quoteStatuses]
  )

  const table = useTable({
    features: dataGridFeatures,
    columns,
    data: rows,
    manualPagination: true,
    getRowId: (row: FinanceGridRow) => row.id,
    state: { sorting, columnVisibility: { date: false } },
    onSortingChange: applySorting,
  })

  const sortedRows = table.getRowModel().rows
  const hasMore = limit < sortedRows.length
  useEffect(() => {
    const root = compact ? workspace.current : mobileViewport.current
    const sentinel = nextTranche.current
    if (!mobile || !root || !sentinel || !hasMore) return
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) setLimit(limit + MOBILE_TRANCHE)
    }, { root, rootMargin: "0px 0px 100px" })
    observer.observe(sentinel)
    return () => observer.disconnect()
  }, [compact, hasMore, limit, mobile])
  const openCount = rows.filter(row => row.statusTone !== "paid" && row.status !== "none").length
  const overdueCount = rows.filter(row => row.statusTone === "overdue").length
  const paidCount = rows.filter(row => row.statusTone === "paid").length
  const cards: Parameters<typeof InvoiceOverview>[0]["cards"] = quotes
    ? ([["pend", "Pendientes", "neutral"], ["acc", "Aceptados", "success"], ["rej", "Rechazados", "info"]] as const)
      .map(([status, title, tone]) => {
        const matches = rows.filter(row => row.status === status)
        return { title, tone, count: String(matches.length), value: formatter.format(matches.reduce((sum, row) => sum + row.total, 0)),
          note: "Importe de presupuestos" }
      })
    : [
      {title:"Importe de facturas", value:formatter.format(total), count:String(rows.length), note:"Importe con IVA", tone:"info"},
      {title:book === "sales" ? "Por cobrar" : "Por pagar", value:String(openCount), note:overdueCount ? overdueCount + " vencidas" : "Documentos pendientes", tone:overdueCount ? "warning" : "neutral"},
      {title:book === "sales" ? "Cobradas" : "Pagadas", value:String(paidCount), note:"Documentos liquidados", tone:"success"},
    ]

  const controls = (
    <CardAction className="finance-ledger-controls flex shrink-0 items-center gap-2">
      <Filters
        variant="advanced"
        advancedMode="popover"
        advancedAlign="end"
        fields={fields}
        labels={quotes ? { ...SPANISH_FILTER_LABELS, showRecords: "Mostrar presupuestos",
          builderEmptyHint: "Añade un filtro para concretar los presupuestos que quieres ver." } : SPANISH_FILTER_LABELS}
        operatorLabels={SPANISH_OPERATORS}
        pathCollapse="start"
        maxPathSegments={1}
        className={cn("w-[30rem] [--filter-field-width:8rem] [--filter-operator-width:13rem] [&_[data-slot=filters-advanced-footer]]:hidden",
          mobile && "finance-mobile-filters",
          quotes && "max-w-[calc(100vw-1rem)]")}
        query={query}
        onQueryChange={applyQuery}
      />
      <Button
        variant="ghost"
        disabled={query === seed}
        onClick={() => applyQuery(seed)}
      >
        Restablecer
      </Button>
    </CardAction>
  )

  return (
    <DataGrid
      table={table}
      recordCount={rows.length}
      i18n={{ labels: SPANISH_DATA_GRID_LABELS }}
      emptyMessage={emptyMessage}
      tableLayout={{ dense: true, headerSticky: true }}
      tableClassNames={{ headerSticky: "sticky top-0 z-10 bg-muted/90 backdrop-blur-xs" }}
    >
      <Card className="finance-ledger w-full gap-0 p-0" data-finance-ledger={book}
        data-mobile={mobile || undefined} data-compact-ledger={compact || undefined} ref={cardRef}>
        <CardHeader className="finance-ledger-header flex items-center justify-between gap-3 px-4 py-2">
          <div className="flex min-w-0 flex-col gap-0.5">
            <CardTitle className="truncate text-sm font-medium">{title}</CardTitle>
            <CardDescription className="truncate text-xs tabular-nums">
              {rows.length} de {sourceRows.length} {recordLabel}
            </CardDescription>
          </div>
          {/* Keep popovers in the same shadow root as their trigger, outside the scrolling ledger. */}
          {filterSlot ? createPortal(
            <CalendarPortal.Provider value={filterSlot.closest(".style-nova")?.querySelector<HTMLElement>(".reui-portals") ?? filterSlot}>
              {controls}
            </CalendarPortal.Provider>, filterSlot
          ) : controls}
          <CardAction className="empty:hidden">
            {mobile && <FinanceSortMenu choices={[
              ...(book === "expenses" ? [["invoice", "Fecha"]] as const : [["invoice", quotes ? "Número de presupuesto" : "Número de factura"], ["date", "Fecha"]] as const),
              ["status", "Estado"], ["client", book === "expenses" ? "Proveedor" : "Cliente"],
              ["project", "Proyecto"], ["amount", "Importe"],
            ]} sorting={sorting} onChange={table.setSorting} />}
          </CardAction>
        </CardHeader>
        {book === "sales" ? <div className="shrink-0 px-4 pb-3">
          <InvoiceTiles cards={cards.map(({title, value, note, count}, index) => ({
            title, total: value, note, count, tone: index === 1 ? "due" : index === 2 ? "paid" : undefined,
            overdue: index === 1 && overdueCount > 0,
          }))} />
        </div> : <InvoiceOverview cards={cards} highlightTotal={!quotes} />}
        <CardContent className="finance-ledger-records relative min-h-0 flex-1 border-y p-0">
          {mobile ? <div ref={mobileViewport} data-finance-records-viewport tabIndex={compact ? undefined : 0} role="region" aria-label={title}
            className="size-full overflow-y-auto overscroll-contain focus-visible:outline-ring focus-visible:outline-2 focus-visible:-outline-offset-2">
            <FinanceCardList rows={sortedRows.slice(0, limit)} page={0} emptyMessage={emptyMessage} renderRow={item =>
              <FinanceDocumentSummary item={item} format={formatter.format} onAction={onAction} onProject={onProject}
                onStatus={onStatus} onClient={onClient} statuses={quoteStatuses} />
            } />
            {hasMore && <div ref={nextTranche} className="h-px" aria-hidden="true" />}
          </div> : <DataGridScrollArea className="size-full" role="region" aria-label={title}>
            <DataGridTableVirtual estimateSize={56} />
          </DataGridScrollArea>}
          {mobile && <span className="sr-only" aria-live="polite">
            {Math.min(limit, sortedRows.length)} de {sortedRows.length} {recordLabel}
          </span>}
        </CardContent>
        <div className="flex shrink-0 flex-wrap justify-between gap-2 px-4 py-2 text-sm">
          <span className="text-muted-foreground">Total filtrado</span>
          <strong data-finance-filtered-total className="ms-auto wrap-anywhere font-medium tabular-nums">{formatter.format(total)}</strong>
        </div>
      </Card>
    </DataGrid>
  )
}

export function FinanceGridPattern(props: FinanceGridProps) {
  return (
    <CalendarPortal.Provider value={props.container}>
      <div className="w-full font-sans" dir="ltr">
        <FinanceGrid key={props.book} {...props} />
      </div>
    </CalendarPortal.Provider>
  )
}
