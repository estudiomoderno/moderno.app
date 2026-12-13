import { useState } from "react"
import { CalendarIcon } from "lucide-react"
import { es } from "date-fns/locale/es"
import { Button } from "../vendor/reui/button"
import { DateSelector, type DateSelectorValue } from "../vendor/reui/date-selector"
import { Popover, PopoverContent, PopoverTrigger } from "../vendor/reui/popover"
import {
  Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow,
} from "../vendor/reui/table"

const monthFormat = new Intl.DateTimeFormat("es-ES", { month: "long", year: "numeric" })
const spanish = {
  periodTypes: { day: "Día", month: "Mes", quarter: "Trimestre", halfYear: "Semestre", year: "Año" },
  months: Array.from({ length: 12 }, (_, month) => es.localize.month(month as Parameters<typeof es.localize.month>[0])),
  monthsShort: Array.from({ length: 12 }, (_, month) => new Date(2026, month, 1).toLocaleDateString("es-ES", { month: "short" })),
}

export function ForecastMonthFilter({
  value, onChange, container,
}: {
  value: string
  onChange: (month: string) => void
  container?: HTMLElement
}) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<DateSelectorValue>({ period: "month", operator: "is" })
  const [yearText, monthText] = value.split("-")
  const label = value ? monthFormat.format(new Date(Number(yearText), Number(monthText) - 1, 1)) : "Todos los meses"

  function changeOpen(nextOpen: boolean) {
    if (nextOpen) setDraft({ period: "month", operator: "is", year: value ? Number(yearText) : undefined, month: value ? Number(monthText) - 1 : undefined })
    setOpen(nextOpen)
  }

  function apply(next: string) {
    setOpen(false)
    if (next !== value) onChange(next)
  }

  const { year, month } = draft
  const selected = year !== undefined && month !== undefined ? `${year}-${String(month + 1).padStart(2, "0")}` : ""

  return (
    <Popover open={open} onOpenChange={changeOpen}>
      <PopoverTrigger render={<Button type="button" variant="outline" size="sm" aria-label={`Mes de previsión: ${label}`} data-finance-forecast-month><CalendarIcon />{label}</Button>} />
      <PopoverContent align="start" container={container} className="w-auto max-w-[calc(100vw-1rem)] max-h-(--available-height) overflow-y-auto">
        <DateSelector value={draft} onChange={setDraft} periodTypes={["month"]} allowRange={false}
          label="Mes de previsión" presetMode="is" showFilterTypes={false} locale={es} i18n={spanish} />
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={() => apply("")}>Todos los meses</Button>
          <Button type="button" size="sm" disabled={!selected} onClick={() => apply(selected)}>Aplicar</Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}

// Original ReUI c-table-2 composition, with the monthly columns and full width.
export function ForecastMonthlyTable({
  months, total, format,
}: {
  months: { key: string; caption: string; inflow: number }[]
  total: number
  format: (amount: number) => string
}) {
  return (
    <div className="flex w-full flex-col">
      <Table aria-label="Cobros previstos por mes">
        <TableHeader>
          <TableRow>
            <TableHead scope="col">Mes</TableHead>
            <TableHead scope="col" className="text-right">Cobros previstos</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {months.length ? months.map(month => (
            <TableRow key={month.key}>
              <TableCell className="font-medium">{month.caption}</TableCell>
              <TableCell className="text-right tabular-nums">{format(month.inflow)}</TableCell>
            </TableRow>
          )) : <TableRow><TableCell colSpan={2}>Sin hitos con fecha prevista en el periodo.</TableCell></TableRow>}
        </TableBody>
        <TableFooter>
          <TableRow>
            <TableCell>Total</TableCell>
            <TableCell className="text-right font-bold tabular-nums" data-finance-forecast-total>{format(total)}</TableCell>
          </TableRow>
        </TableFooter>
      </Table>
    </div>
  )
}
