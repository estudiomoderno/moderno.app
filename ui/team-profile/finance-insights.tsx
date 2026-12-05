"use client"

import { useMemo, useState } from "react"
import { type ColumnDef, type SortingState, useTable } from "@tanstack/react-table"
import { CalendarDaysIcon, FileTextIcon, FolderKanbanIcon, ReceiptTextIcon } from "lucide-react"
import { cn } from "cn"
import { Badge } from "./vendor/reui/badge"
import { Button } from "./vendor/reui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "./vendor/reui/card"
import { IconTile } from "./vendor/reui/icon-tile"
import { Progress } from "./vendor/reui/progress"
import { DataGrid, dataGridFeatures, type DataGridFeatures } from "./vendor/reui/data-grid/data-grid"
import { DataGridColumnHeader } from "./vendor/reui/data-grid/data-grid-column-header"
import { DataGridPagination } from "./vendor/reui/data-grid/data-grid-pagination"
import { DataGridScrollArea } from "./vendor/reui/data-grid/data-grid-scroll-area"
import { DataGridTable } from "./vendor/reui/data-grid/data-grid-table"
import { CalendarPortal } from "./calendar-ui/portal"
import { FinanceCardList, FinanceSortMenu, useFinanceMobile } from "./finance-responsive"

// ReUI Pro Invoice Manager: status dots and counts above the filtered ledger.
const bookTones = {
  warning: {dot: "bg-warning", badge: "warning-light"},
  info: {dot: "bg-info", badge: "info-light"},
  success: {dot: "bg-success", badge: "success-light"},
} as const

export function InvoiceOverview({cards, highlightTotal}: {
  cards: {title: string; value: string; note: string; count?: string; tone: keyof typeof bookTones}[]
  highlightTotal: boolean
}) {
  return <div data-finance-overview data-highlight-total={highlightTotal || undefined} className="finance-overview-cards grid gap-3 px-4 pt-1 pb-3 sm:grid-cols-3">
    {cards.map(({title, value, note, count, tone}) => <section key={title} aria-label={title}
      className="bg-card flex min-w-0 flex-col gap-2 rounded-lg border p-3 pt-2">
      <div className="flex items-center gap-2">
        <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", bookTones[tone].dot)} />
        <h3 className="text-foreground text-sm font-medium">{title}</h3>
        {count && <Badge variant={bookTones[tone].badge} className="ms-auto shrink-0 tabular-nums">{count}</Badge>}
      </div>
      <div className="flex flex-col gap-2">
        <span className="text-foreground text-xl font-semibold tracking-tight tabular-nums">{value}</span>
        <span className="text-muted-foreground text-xs">{note}</span>
      </div>
    </section>)}
  </div>
}

export interface ProjectFinanceRow {
  id: string
  code: string
  name: string
  client: string
  contract: number | null
  invoiced: number
  planned: number
  spent: number | null
  margin: number | null
}

const projectMetrics = [
  ["contract", "Contrato"],
  ["invoiced", "Facturado (base)"],
  ["planned", "Previsto (base)"],
  ["spent", "Gastos registrados"],
  ["margin", "Margen registrado"],
] as const

const projectTones = [
  {card: "border-violet-500/20 bg-violet-500/5", tile: "border-violet-500/25 bg-violet-500/10 text-violet-600 dark:text-violet-400", icon: FolderKanbanIcon},
  {card: "border-emerald-500/20 bg-emerald-500/5", tile: "border-emerald-500/25 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400", icon: ReceiptTextIcon},
  {card: "border-blue-500/20 bg-blue-500/5", tile: "border-blue-500/25 bg-blue-500/10 text-blue-600 dark:text-blue-400", icon: CalendarDaysIcon},
  {card: "border-red-500/20 bg-red-500/5", tile: "border-red-500/25 bg-red-500/10 text-red-600 dark:text-red-400", icon: FileTextIcon},
]

type ProjectMetric = { key: string; label: string; amount: string; note: string; progress: number | null }

export function ProjectFinanceSummary({ metrics }: { metrics: ProjectMetric[] }) {
  return <section aria-label="Resumen económico del proyecto" className="mb-4 grid min-w-0 grid-cols-2 gap-2 2xl:grid-cols-4">
    {metrics.map(metric => <Card key={metric.key} size="sm" data-finance-metric={metric.key}
      className={cn("min-w-0", metric.key === "total" && "col-span-full")}>
      <CardHeader><CardTitle className="text-sm font-medium wrap-anywhere">{metric.label}</CardTitle></CardHeader>
      <CardContent className="flex flex-col gap-2">
        <p data-finance-amount className="text-lg font-semibold tabular-nums wrap-anywhere">{metric.amount}</p>
        {metric.progress !== null && <Progress aria-label="Cobrado del valor del proyecto" value={metric.progress} />}
        {metric.note && <CardDescription>{metric.note}</CardDescription>}
      </CardContent>
    </Card>)}
  </section>
}

// ReUI Pro Project Budget: tinted tiles, responsive swipe row and project grid.
// Currency values and differences come from the existing Moderno project functions.
export function ProjectFinanceGrid({rows, figures, format, onProject, container}: {
  rows: ProjectFinanceRow[]
  figures: {label: string; value: string; note: string}[]
  format: (value: number) => string
  onProject: (id: string) => void
  container?: HTMLElement
}) {
  const mobile = useFinanceMobile()
  const [sorting, setSorting] = useState<SortingState>([])
  const [pagination, setPagination] = useState({pageIndex: 0, pageSize: 10})
  const columns = useMemo<ColumnDef<DataGridFeatures, ProjectFinanceRow>[]>(() => [
    {
      id: "project",
      accessorFn: row => row.code + " " + row.name,
      header: ({column}) => <DataGridColumnHeader title="Proyecto" column={column} />,
      cell: ({row}) => <div className="min-w-0">
        <Button variant="ghost" className="h-auto max-w-full px-0 py-0 text-left" onClick={() => onProject(row.original.id)}>
          <span className="truncate">{row.original.code} {row.original.name}</span>
        </Button>
        {row.original.client && <div className="truncate text-xs text-muted-foreground">{row.original.client}</div>}
      </div>,
      size: 230,
    },
    ...projectMetrics.map(([key, label]): ColumnDef<DataGridFeatures, ProjectFinanceRow> => ({
      id: key,
      accessorFn: row => row[key] ?? undefined,
      header: ({column}) => <DataGridColumnHeader title={label} column={column} />,
      cell: ({row}) => <span className="tabular-nums">{row.original[key] == null ? "—" : format(row.original[key])}</span>,
      sortUndefined: "last",
      size: 146,
    })),
  ], [format, onProject])
  const table = useTable({
    features: dataGridFeatures,
    data: rows,
    columns,
    getRowId: (row: ProjectFinanceRow) => row.id,
    state: {sorting, pagination},
    onSortingChange: setSorting,
    onPaginationChange: setPagination,
  })
  const emptyMessage = "No hay proyectos activos que coincidan"
  return <CalendarPortal.Provider value={container}><div className="w-full font-sans">
    <DataGrid table={table} recordCount={rows.length} tableLayout={{dense: true}}
      i18n={{labels:{rowsPerPage:"Por página", previousPage:"Página anterior", nextPage:"Página siguiente"}}}
      emptyMessage={emptyMessage}>
      <Card className="finance-ledger @container w-full gap-0 p-0" data-mobile={mobile || undefined}>
        <CardHeader className="px-4 py-3">
          <CardTitle className="text-sm font-medium">Seguimiento por proyecto</CardTitle>
          <CardDescription className="text-xs">El margen del proyecto usa el contrato y los gastos registrados.</CardDescription>
        </CardHeader>
        <div className="finance-project-figures no-scrollbar flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pt-1 pb-3 @min-[840px]:grid @min-[840px]:grid-cols-4 @min-[840px]:overflow-visible">
          {figures.map(({label, value, note}, index) => {
            const {card, tile, icon: Icon} = projectTones[index]
            return <article key={label} className={cn("flex w-72 shrink-0 snap-start flex-col gap-3 rounded-lg border p-3 @min-[840px]:w-auto", card)}>
              <div className="flex items-start gap-3">
                <IconTile size="sm" aria-hidden="true" className={tile}><Icon className="size-4" /></IconTile>
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <h3 className="text-sm font-medium">{label}</h3>
                  <span className="text-base font-semibold tabular-nums">{value}</span>
                </div>
              </div>
              <span className="text-muted-foreground text-xs tabular-nums">{note}</span>
            </article>
          })}
        </div>
        <CardContent className="border-y px-0">
          {mobile ? <>
            <div className="finance-ledger-controls flex justify-end px-3 pt-2">
              <FinanceSortMenu choices={[["project", "Proyecto"], ...projectMetrics]} sorting={sorting} onChange={table.setSorting} />
            </div>
            <FinanceCardList rows={table.getRowModel().rows} page={pagination.pageIndex} emptyMessage={emptyMessage} renderRow={project => <>
              <Button variant="ghost" className="min-h-11 w-fit max-w-full whitespace-normal px-0 text-start"
                onClick={() => onProject(project.id)}><span className="wrap-anywhere">{project.code} {project.name}</span></Button>
              {project.client && <span className="wrap-anywhere text-xs text-muted-foreground">{project.client}</span>}
              <dl className="grid gap-1 border-t pt-2 text-sm">
                {projectMetrics.map(([key, label]) => <div key={key} className="flex flex-wrap justify-between gap-x-2">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="ms-auto wrap-anywhere tabular-nums">{project[key] == null ? "—" : format(project[key])}</dd>
                </div>)}
              </dl>
            </>} />
          </> : <DataGridScrollArea><DataGridTable /></DataGridScrollArea>}
        </CardContent>
        <CardFooter className="finance-ledger-footer flex flex-wrap gap-2 border-t-0 px-4 py-2.5">
          <DataGridPagination sizes={[10, 25, 50]} moreLimit={mobile ? 3 : undefined} />
        </CardFooter>
      </Card>
    </DataGrid>
  </div></CalendarPortal.Provider>
}
