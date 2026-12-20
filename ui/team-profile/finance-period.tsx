import { useMemo, useState } from "react"
import { addDays, format, parseISO } from "date-fns"
import { DateSelector4 } from "./vendor/reui/c-date-selector-4"
import type { DateSelectorValue } from "./vendor/reui/date-selector"
import {
  DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator,
} from "./vendor/reui/dropdown-menu"

export type FinancePeriod = {value:string; label:string; years:number[]}

function selection(mode: string): DateSelectorValue | undefined {
  const [kind, from, to] = mode.split(":")
  if (kind === "range") {
    if (!from) return {period:"day", operator:"before", startDate:addDays(parseISO(to),1)}
    if (!to) return {period:"day", operator:"after", startDate:addDays(parseISO(from),-1)}
    return {period:"day", operator:from===to?"is":"between", startDate:parseISO(from), endDate:from===to?undefined:parseISO(to)}
  }
  // An initial accounting year labels the trigger. ReUI opens on its default day view.
  return undefined
}

// Inclusive calendar boundaries, including for whole months, quarters, semesters and years.
function periodKey(value:DateSelectorValue) {
  const {period,operator,year,month,quarter,halfYear,rangeStart,rangeEnd}=value
  let start=value.startDate, end=operator==="between"?value.endDate:start
  if (period!=="day") {
    if (period==="year" && operator==="is" && year) return "year:"+year
    const span={month:1,quarter:3,"half-year":6,year:12}[period]
    const index={month,quarter,"half-year":halfYear,year:0}[period]
    const first=operator==="between"?rangeStart:year && index!=null?{year,value:index}:null
    const last=operator==="between"?rangeEnd:first
    if (!first || !last) return ""
    start=new Date(first.year, first.value*span, 1)
    end=new Date(last.year, (last.value+1)*span, 0)
  }
  if (!start || !end) return ""
  const iso=(date:Date)=>format(date,"yyyy-MM-dd")
  if (operator==="before") return "range::"+iso(addDays(start,-1))
  if (operator==="after") return "range:"+iso(addDays(end,1))+":"
  return "range:"+iso(start)+":"+iso(end)
}

export function FinancePeriodSelector({period,container,onApply}:{
  period:FinancePeriod; container?:HTMLElement; onApply:(mode:string)=>void
}) {
  const [applied, setApplied] = useState<DateSelectorValue>()
  const value = useMemo(() => applied && periodKey(applied) === period.value
    ? applied : selection(period.value), [applied, period.value])
  const year = new Date().getFullYear()

  function apply(next: DateSelectorValue) {
    const mode = periodKey(next)
    if (!mode) return
    setApplied(next)
    if (mode !== period.value) onApply(mode)
  }

  return (
    <DateSelector4 value={value} label={period.label} container={container}
      minYear={Math.min(year - 10, ...period.years)} maxYear={Math.max(year + 2, ...period.years)}
      canApply={next => Boolean(periodKey(next))} onApply={apply}>
      <DropdownMenuSeparator />
      <DropdownMenuGroup>
        <DropdownMenuLabel>Periodos rápidos</DropdownMenuLabel>
        <DropdownMenuItem onClick={() => onApply("last12")}>Últimos 12 meses</DropdownMenuItem>
        <DropdownMenuItem onClick={() => onApply("all")}>Todo el histórico</DropdownMenuItem>
      </DropdownMenuGroup>
    </DateSelector4>
  )
}
