from pathlib import Path
import sys

src = Path(sys.argv[1])
out = Path(sys.argv[2])
out.mkdir(parents=True,exist_ok=True)
def read(name):return (src/(name+'.tsx')).read_text()
def put(name,value): (out/(name+'.tsx')).write_text(value+'\n')

s=read('royalty-dashboard')
s=s.replace('import { useCallback, useMemo, useState } from "react"','import { useState } from "react"\nimport { format } from "date-fns"')
s=s.replace('import { toast } from "sonner"\n','')
start=s.index('import {\n  CHANNEL_OPTIONS')
end=s.index('import { PayoutControl',start)
s=s[:start]+'''import {
  CHANNEL_OPTIONS, SUMMARY_CHIPS, type FinanceSession, type LedgerAction,
  type LedgerEntry, type ReportDateRange, type SummaryChip
} from "./data"
'''+s[end:]
s=s.replace('  DEFAULT_REPORT_RANGE,\n','')
start=s.index('/**')
end=s.index('function SummaryTile',start)
s=s[:start]+s[end:]
start=s.index('export function RoyaltyDashboard')
end=s.index('  return (\n    <div className="bg-background',start)
s=s[:start]+'''export function RoyaltyDashboard({ name, session, searchVersion }: { name: string; session: FinanceSession; searchVersion: number }) {
  const [range, setRange] = useState<ReportDateRange | null>(null)
  const from = range ? format(range.from, "yyyy-MM-dd") : ""
  const to = range ? format(range.to, "yyyy-MM-dd") : ""
  const summary = session.calculate(from, to)
  const rangeLabel = range ? formatReportRange(range) : "Todos los movimientos"
  const formatCurrency = session.currency
  const handleLedgerAction = (action: LedgerAction, entry: LedgerEntry) => session.movement(entry.id, action)

'''+s[end:]
for a,b in {
    'Royalty Desk':'Finanzas del proyecto','range={range}\n          onRangeChange={handleRangeChange}\n          onExport={() => announce("Royalty CSV exported.")}':'range={range}\n          onRangeChange={setRange}\n          onExport={summary.moves.length ? () => session.export(from, to) : undefined}',
    '{DASHBOARD_OWNER.label}':'Finanzas','{DASHBOARD_OWNER.dateLabel}':'{rangeLabel}','{DASHBOARD_OWNER.title}':'{name}','{statusMessage}':'Importes de Contabilidad y documentos vinculados al proyecto.',
    'Clear To Release':'Presupuesto del proyecto','{formatCurrency(summary.claimable)}':'{summary.budget === null ? "—" : formatCurrency(summary.budget)}',
    '{formatCurrency(summary.pending)} settling':'Valor del contrato sin IVA','onClick={() => announce("Split review opened.")}':'onClick={session.manage}','lucide="SendIcon"':'lucide="WalletIcon"', '                    Split':'                    Plan de pagos',
    'onClick={() => announce("Royalty desk synced.")}':'onClick={session.documents}','lucide="RefreshCwIcon"':'lucide="FilesIcon"','                    Sync':'                    Documentos',
    'summaryValues[chip.id]':'formatCurrency(summary[chip.id])','<RevenueChart range={range} rangeLabel={rangeLabel} />':'<RevenueChart points={summary.points} rangeLabel={rangeLabel} formatCurrency={formatCurrency} />',
    'onTuneBuffer={() => announce("Buffer policy opened.")}':'onTuneBuffer={session.manage}','entries={rangeEntries}':'entries={summary.moves}\n          searchVersion={searchVersion}'
}.items():s=s.replace(a,b)
s=s.replace('h2 className="truncate text-2xl','h2 className="break-words text-2xl')
s=s.replace('mx-auto flex w-full max-w-7xl flex-col', 'flex w-full min-w-0 flex-col')
s=s.replace('lg:flex-row lg:items-start lg:justify-between', 'lg:flex-row lg:items-end lg:justify-between')
s=s.replace('border-border flex min-w-0 flex-col gap-3 border-t pt-4 sm:flex-row sm:items-end sm:justify-between lg:w-[360px] lg:border-t-0 lg:pt-0',
            'border-border flex min-w-0 flex-wrap items-end justify-between gap-3 border-t pt-4 lg:shrink-0 lg:gap-6 lg:border-t-0 lg:pt-0')
s=s.replace('min-w-0 lg:text-right', 'min-w-0').replace('mt-1 text-3xl font-semibold', 'mt-1 whitespace-nowrap text-3xl font-semibold')
s=s.replace('grid w-full grid-cols-2 gap-2 sm:w-60 lg:w-full', 'grid w-full grid-cols-2 gap-2 sm:w-auto')
s=s.replace('text-muted-foreground w-full truncate text-xs', 'text-muted-foreground w-full text-xs').replace('className="truncate text-xs"','className="text-xs"')
s=s.replace('text-sm leading-none font-semibold tabular-nums','whitespace-nowrap text-sm leading-none font-semibold tabular-nums')
s=s.replace('formatCurrency(summary[chip.id])', 'summary[chip.id] == null ? "—" : formatCurrency(summary[chip.id])')
s=s.replace('sm:grid-cols-2 xl:grid-cols-4', 'sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5')
put('royalty-dashboard',s)

s=read('royalty-navbar').replace('import { format, parseISO,','import { format,').replace('import { type DateRange }','import { es } from "date-fns/locale"\nimport { type DateRange }')
s=s.replace('import { DEMO_TODAY, ROYALTY_HISTORY_START, type ReportDateRange } from "./data"','import { type ReportDateRange } from "./data"')
s=s.replace('range: ReportDateRange\n  onRangeChange: (range: ReportDateRange) => void\n  onExport: () => void','range: ReportDateRange | null\n  onRangeChange: (range: ReportDateRange | null) => void\n  onExport?: () => void')
s=s.replace('const TODAY = parseISO(DEMO_TODAY)\nconst HISTORY_START = parseISO(ROYALTY_HISTORY_START)','const TODAY = new Date()\nTODAY.setHours(0, 0, 0, 0)')
s=s.replace('range: committedRange,','range,').replace('range: ReportDateRange\n  onRangeChange: (range: ReportDateRange) => void','range: ReportDateRange | null\n  onRangeChange: (range: ReportDateRange | null) => void')
s=s.replace('  const [open, setOpen]', '  const committedRange = range ?? DEFAULT_REPORT_RANGE\n  const [open, setOpen]')
s=s.replace('format(range.from, "MMM d, yyyy")','format(range.from, "d MMM yyyy", { locale: es })').replace('format(range.to, "MMM d, yyyy")','format(range.to, "d MMM yyyy", { locale: es })')
s=s.replace('aria-label={`Royalty range, ${formatReportRange(committedRange)}`}', 'aria-label="Periodo de Finanzas"')
s=s.replace('{formatReportRange(committedRange)}','{range ? formatReportRange(range) : "Todos los movimientos"}')
s=s.replace('              startMonth={HISTORY_START}\n','').replace('disabled={[{ before: HISTORY_START }, { after: TODAY }]}','disabled={{ after: TODAY }}\n              locale={es}')
s=s.replace('onClick={() => showRange(DEFAULT_REPORT_RANGE)}','onClick={() => { onRangeChange(null); setOpen(false) }}')
start=s.index('import {\n  Breadcrumb,')
end=s.index('import { Button }',start)
s=s[:start]+s[end:]
start=s.index('function RoyaltyNavbarBreadcrumb()')
end=s.index('function RoyaltyNavbarActions',start)
s=s[:start]+s[end:]
s=s.replace('<RoyaltyNavbarBreadcrumb />','<p className="font-medium text-sm">Finanzas</p>')
s=s.replace('onClick={onExport}\n        aria-label="Export royalty report"', 'onClick={onExport}\n        disabled={!onExport}\n        aria-label="Exportar movimientos"')
for a,b in {'"Today"':'"Hoy"','"Yesterday"':'"Ayer"','"Last 7 days"':'"Últimos 7 días"','"Last 30 days"':'"Últimos 30 días"','"Month to date"':'"Este mes"','"Last month"':'"Mes anterior"','"Year to date"':'"Este año"','"Last year"':'"Año anterior"','              Reset':'              Todo','                Cancel':'                Cancelar','                Apply':'                Aplicar','Payout Studio':'Finanzas','Royalty command header':'Controles de Finanzas','>Export<':'>Exportar<'}.items():s=s.replace(a,b)
s=s.replace('disabled={{ after: TODAY }}\n              locale={es}', 'disabled={{ after: TODAY }}\n              locale={es}')
put('royalty-navbar',s)

s=read('revenue-chart');s=s.replace('import { useMemo } from "react"\n','').replace('import { addHours, format, parseISO } from "date-fns"','import { format, parseISO } from "date-fns"\nimport { es } from "date-fns/locale"')
i=s.index('import {\n  filterByReportRange')
j=s.index('function getTooltipLabel',i)
s=s[:i]+'''import { ROYALTY_CHART_CONFIG, type FinanceSummary } from "./data"

type RoyaltyChartKey = keyof typeof ROYALTY_CHART_CONFIG

interface RevenueChartProps {
  points: FinanceSummary["points"]
  rangeLabel: string
  formatCurrency: (value: number) => string
}

'''+s[j:]
i=s.index('function formatCompactCurrency')
j=s.index('function CrosshatchPattern',i)
s=s[:i]+s[j:]
s=s.replace('export function RevenueChart({ range, rangeLabel }: RevenueChartProps) {\n  const data = useMemo(() => getRoyaltyWindow(range), [range])','''export function RevenueChart({ points, rangeLabel, formatCurrency }: RevenueChartProps) {
  const data = points.map(point => {
    const date = parseISO(point.month + "-01")
    return { ...point, label: format(date, "MMM yy", { locale: es }), tooltipLabel: format(date, "MMMM yyyy", { locale: es }) }
  })''')
s=s.replace('Royalty Pace','Evolución económica').replace('Receipts against buffer','Ingresos y gastos registrados por mes').replace('Royalty receipts and buffer for','Movimientos mensuales ·')
s=s.replace('{formatCompactCurrency(value)}','{formatCurrency(Number(value))}').replace('              stackId="royalty"\n','')
s=s.replace('        <ChartContainer','        {data.length ? <ChartContainer',1)
s=s.replace('        </ChartContainer>', '        </ChartContainer> : <p className="text-muted-foreground flex h-80 items-center justify-center text-sm">Sin movimientos con fecha en este periodo.</p>}')
put('revenue-chart',s)

s=read('payout-control').replace('import { PAYOUT_RAILS, type FinanceSummary }','import { type FinanceSummary }')
s=s.replace('import { IconTile }','import { ArrowDownLeftIcon, ArrowUpRightIcon, ChartNoAxesCombinedIcon } from "lucide-react"\nimport { IconTile }')
start=s.index('  const reservePercent')
end=s.index('  return (',start)
s=s[:start]+'''  const total = summary.receivedForEntries + summary.due
  const reservePercent = total > 0 ? Math.max(0, Math.min(100, Math.round(100 * summary.receivedForEntries / total))) : 0
  const rows = [
    { id: "received", icon: <ArrowDownLeftIcon />, label: "Cobrado", amount: summary.received, detail: "Con impuestos y retenciones aplicados" },
    { id: "in", icon: <ArrowDownLeftIcon />, label: "Pendiente de cobro", amount: summary.due, detail: "Saldo de ingresos del periodo" },
    { id: "out", icon: <ArrowUpRightIcon />, label: "Pagado", amount: summary.paid, detail: "Con impuestos y retenciones aplicados" },
    { id: "due", icon: <ArrowUpRightIcon />, label: "Pendiente de pago", amount: summary.payables, detail: "Saldo de gastos del periodo" },
    { id: "profit", icon: <ChartNoAxesCombinedIcon />, label: "Beneficio", amount: summary.benefit, detail: "Ingresos menos gastos, sin IVA" },
  ]

'''+s[end:]
s=s.replace('Release Room','Cobros, pagos y margen').replace('Buffer and sweep lanes','Estado de los movimientos del periodo').replace('Vault Sweep','Contabilidad').replace('Buffer drawn','Cobrado de los ingresos del periodo')
s=s.replace('{formatCurrency(summary.reserveUsed)} held','{formatCurrency(summary.receivedForEntries)} cobrados').replace('{formatCurrency(summary.reserveLimit)} limit','{formatCurrency(summary.due)} pendientes')
s=s.replace('            Tune Buffer','            Gestionar plan de pagos').replace('PAYOUT_RAILS.map','rows.map')
s=s.replace('{rail.handle}','{rail.detail}').replace('                    <span\n                      aria-hidden\n                      className="bg-muted-foreground/40 size-1 shrink-0 rounded-full"\n                    />\n                    <span className="shrink-0">{rail.eta}</span>\n','')
s=s.replace('{formatCurrency(rail.available)}','{rail.amount == null ? "—" : formatCurrency(rail.amount)}').replace('**** {rail.masked}', '''{rail.id === "profit" && (summary.margin === null ? "Rentabilidad —" :
                    "Rentabilidad " + new Intl.NumberFormat("es-ES", { maximumFractionDigits: 1 }).format(summary.margin) + " %")}''')
s=s.replace('className="text-sm font-semibold tabular-nums"', 'className="whitespace-nowrap text-sm font-semibold tabular-nums"')
put('payout-control',s)

s=read('recent-moves-columns')
s=s.replace('  formatPostedTime,\n','')
start=s.index('const anchorClassName'); end=s.index('function StatusCell', start)
s=s[:start]+'''function RoyaltyIdCell({ entry }: { entry: LedgerEntry }) {
  return <span className="text-sm font-medium">{entry.reference || "—"}</span>
}

function SourceCell({ entry }: { entry: LedgerEntry }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <span className="truncate text-sm font-medium" title={entry.title}>{entry.title}</span>
      <div className="text-muted-foreground flex min-w-0 items-center gap-1.5 text-xs">
        {entry.counterparty && <><span className="truncate">{entry.counterparty}</span><span aria-hidden className="bg-muted-foreground/40 size-1 shrink-0 rounded-full" /></>}
        <span>{entry.channel === "in" ? "Ingreso" : "Gasto"}</span>
      </div>
    </div>
  )
}

'''+s[end:]
s=s.replace('  return (\n    <Badge variant={state.variant}>','  return (\n    <div className="flex flex-wrap gap-1"><Badge variant={state.variant}>')
s=s.replace('      {entry.status}\n    </Badge>', '      {entry.status}\n    </Badge>\n    {entry.overdue && entry.status !== "Vencido" && <Badge variant="destructive-light">Vencido</Badge>}\n    </div>')
s=s.replace('Actions for royalty ${entry.id}','Opciones de ${entry.reference || entry.title}')
s=s.replace('<DropdownMenuItem onClick={() => onAction("view", entry)}>','{(entry.document || entry.attachment) && <DropdownMenuItem onClick={() => onAction("view", entry)}>')
s=s.replace('            View\n          </DropdownMenuItem>', '            {entry.document ? "Ver factura" : "Ver documento o justificante"}\n          </DropdownMenuItem>}')
s=s.replace('          <DropdownMenuItem onClick={() => onAction("receipt", entry)}>','          {entry.attachment && <DropdownMenuItem onClick={() => onAction("receipt", entry)}>')
start=s.index('            Receipt'); end=s.index('        </DropdownMenuGroup>',start)
s=s[:start]+'''            Ver justificante
          </DropdownMenuItem>}
          {entry.outstanding > 0 && <>
            <DropdownMenuItem onClick={() => onAction("register", entry)}>{entry.channel === "in" ? "Registrar cobro" : "Registrar pago"}</DropdownMenuItem>
            <DropdownMenuItem onClick={() => onAction("partial", entry)}>{entry.channel === "in" ? "Registrar cobro parcial" : "Registrar pago parcial"}</DropdownMenuItem>
            <DropdownMenuItem onClick={() => onAction("full", entry)}>{entry.channel === "in" ? "Cobrar importe pendiente" : "Pagar importe pendiente"}</DropdownMenuItem>
          </>}
          <DropdownMenuItem onClick={() => onAction("history", entry)}>{entry.channel === "in" ? "Consultar historial de cobros" : "Consultar historial de pagos"}</DropdownMenuItem>
          {entry.canIssue && <DropdownMenuItem onClick={() => onAction("issue", entry)}>Convertir en factura</DropdownMenuItem>}
'''+s[end:]
start=s.index('          <span className="text-muted-foreground text-xs">\n            {formatCurrency(row.original.fee)}')
end=s.index('        </div>',start)
s=s[:start]+s[end:]
start=s.index('          <span className="text-muted-foreground text-xs">\n            {formatPostedTime')
end=s.index('        </div>',start)
s=s[:start]+s[end:]
for a,b in {'accessorKey: "id"':'accessorKey: "reference"','accessorKey: "source"':'accessorKey: "title"','Royalty ID':'Referencia','title="Source"':'title="Concepto"','title="Amount"':'title="Importe"','title="Status"':'title="Estado"','title="Date"':'title="Fecha"'}.items():s=s.replace(a,b)
put('recent-moves-columns',s)

s=read('recent-moves-grid').replace('{ id: "id", desc: true }','{ id: "date", desc: true }')
s=s.replace('useCallback, useMemo, useState', 'useCallback, useEffect, useMemo, useState')
s=s.replace('  entries: LedgerEntry[]', '  entries: LedgerEntry[]\n  searchVersion: number')
s=s.replace('  entries,\n  channelOptions,', '  entries,\n  searchVersion,\n  channelOptions,')
s=s.replace('  const [query, setQuery] = useState("")', '  const [query, setQuery] = useState("")\n  useEffect(() => setQuery(""), [searchVersion])')
for a,b in {'No royalties match the filters.':'No hay movimientos que coincidan con los filtros.','Recent Moves':'Movimientos recientes','Moves over $10K by source':'Asientos asociados a este proyecto','Search royalties':'Buscar movimientos','Filter royalties by channel':'Filtrar movimientos por tipo'}.items():s=s.replace(a,b)
put('recent-moves-grid',s)
put('icon-tile', read('icon-tile'))
