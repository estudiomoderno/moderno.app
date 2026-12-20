// ReUI Base Nova @reui/c-date-selector-4, using the Spanish locale and Finance presets.
import { useState } from "react"
import { addDays, format, parseISO } from "date-fns"
import { es } from "date-fns/locale/es"
import { CalendarIcon } from "lucide-react"
import { DateSelector, type DateSelectorValue } from "./vendor/reui/date-selector"
import { Button } from "./vendor/reui/button"
import {
  Dialog, DialogClose, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "./vendor/reui/dialog"

const spanish = {
  selectDate: "Seleccionar fecha",
  apply: "Aplicar",
  cancel: "Cancelar",
  clear: "Limpiar",
  today: "Hoy",
  filterTypes: {
    is: "es",
    before: "antes de",
    after: "después de",
    between: "entre",
  },
  periodTypes: {
    day: "Día",
    month: "Mes",
    quarter: "Trimestre",
    halfYear: "Semestre",
    year: "Año",
  },
  months: [
    "Enero",
    "Febrero",
    "Marzo",
    "Abril",
    "Mayo",
    "Junio",
    "Julio",
    "Agosto",
    "Septiembre",
    "Octubre",
    "Noviembre",
    "Diciembre",
  ],
  monthsShort: [
    "Ene",
    "Feb",
    "Mar",
    "Abr",
    "May",
    "Jun",
    "Jul",
    "Ago",
    "Sep",
    "Oct",
    "Nov",
    "Dic",
  ],
  quarters: ["T1", "T2", "T3", "T4"],
  halfYears: ["S1", "S2"],
  weekdays: [
    "Domingo",
    "Lunes",
    "Martes",
    "Miércoles",
    "Jueves",
    "Viernes",
    "Sábado",
  ],
  weekdaysShort: ["Do", "Lu", "Ma", "Mi", "Ju", "Vi", "Sá"],
  placeholder: "Seleccionar fecha...",
  rangePlaceholder: "Seleccionar rango de fechas...",
}

export type FinancePeriod = {value:string; label:string; years:number[]}

function selection(mode: string): DateSelectorValue {
  const [kind, from, to] = mode.split(":")
  if (kind === "range") {
    if (!from) return {period:"day", operator:"before", startDate:addDays(parseISO(to),1)}
    if (!to) return {period:"day", operator:"after", startDate:addDays(parseISO(from),-1)}
    return {period:"day", operator:from===to?"is":"between", startDate:parseISO(from), endDate:from===to?undefined:parseISO(to)}
  }
  return {period:"year", operator:"is", year:kind==="year"?Number(from):undefined}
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
  const [open,setOpen]=useState(false)
  const [draft,setDraft]=useState(()=>selection(period.value))
  const [preset,setPreset]=useState("")
  const mode=preset||periodKey(draft)
  const year=new Date().getFullYear()
  function changeOpen(next:boolean) {
    if (next) {
      setDraft(selection(period.value))
      setPreset(["last12","all"].includes(period.value)?period.value:"")
    }
    setOpen(next)
  }
  return <Dialog open={open} onOpenChange={changeOpen}>
    <DialogTrigger render={
      <Button variant="outline" data-finance-period-trigger aria-label={"Periodo del resumen: "+period.label}>
        <CalendarIcon aria-hidden="true"/><span className="truncate">{period.label}</span>
      </Button>
    }/>
    <DialogContent container={container} className="finance-period-dialog max-h-[90dvh] overflow-y-auto sm:max-w-lg" showCloseButton={false}>
      <DialogHeader><DialogTitle>Periodo del resumen</DialogTitle></DialogHeader>
      <div className="flex flex-wrap gap-2">
        {([["last12","Últimos 12 meses"],["all","Todo el histórico"]] as const).map(([id,label])=>
          <Button key={id} size="sm" variant={preset===id?"secondary":"outline"} aria-pressed={preset===id}
            onClick={()=>{setDraft(selection(id));setPreset(id)}}>{label}</Button>)}
      </div>
      <div onClickCapture={()=>setPreset("")}>
        <DateSelector value={draft} onChange={setDraft} initialMonth={draft.startDate} showInput={true}
          className="sm:w-full" i18n={spanish} dayDateFormat="dd/MM/yyyy" weekStartsOn={1}
          showTwoMonths={false} locale={es} navigationLabels={{previous:"Mes anterior",next:"Mes siguiente"}}
          minYear={Math.min(year-10,...period.years)} maxYear={Math.max(year+2,...period.years)} />
      </div>
      <DialogFooter>
        <DialogClose render={<Button variant="outline">{spanish.cancel}</Button>}/>
        <Button disabled={!mode} onClick={()=>{setOpen(false);if(mode!==period.value)onApply(mode)}}>{spanish.apply}</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
}
