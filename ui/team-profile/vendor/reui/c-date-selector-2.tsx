"use client"

import { useMemo, useState } from "react"
import { format, isValid, parse, parseISO } from "date-fns"
import { es } from "date-fns/locale/es"
import type { Labels } from "react-day-picker"
import {
  DateSelector,
  formatDateValue,
  type DateSelectorI18nConfig,
  type DateSelectorPeriodType,
  type DateSelectorValue,
} from "./date-selector"

import { Button } from "./button"
import { FieldError } from "./field"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "./popover"
import { Separator } from "./separator"
import { IconPlaceholder } from "@/app/(create)/components/icon-placeholder"

const dateFormat = "dd/MM/yyyy"
const periodTypes: DateSelectorPeriodType[] = ["day"]
const spanish = {
  today: "Ir a hoy",
  periodTypes: { day: "Día", month: "Mes", quarter: "Trimestre", halfYear: "Semestre", year: "Año" },
  months: Array.from({ length: 12 }, (_, month) => es.localize.month(month as Parameters<typeof es.localize.month>[0])),
  weekdays: ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"],
  weekdaysShort: ["Do", "Lu", "Ma", "Mi", "Ju", "Vi", "Sá"],
  placeholder: "DD/MM/AAAA",
} satisfies Partial<DateSelectorI18nConfig>
const navigationLabels = { previous: "Mes anterior", next: "Mes siguiente" }
const calendarLabels = {
  labelDayButton: (date, modifiers) =>
    [modifiers.today && "Hoy", format(date, "PPPP", { locale: es }), modifiers.selected && "seleccionado"]
      .filter(Boolean).join(", "),
} satisfies Partial<Labels>

function parseDay(input: string) {
  if (!/^\d{2}\/\d{2}\/\d{4}$/.test(input)) return undefined
  const parsed = parse(input, dateFormat, new Date())
  if (isValid(parsed) && format(parsed, dateFormat) === input) return parsed
}

function isoDay(iso: string) {
  const parsed = parseISO(iso)
  if (isValid(parsed) && format(parsed, "yyyy-MM-dd") === iso) return parsed
}

export function BudgetDateSelector({ id, label, value, minimum, required, disabled, error, onChange, container }: {
  id: string
  label: string
  value: string
  minimum?: string
  required?: boolean
  disabled?: boolean
  error?: string
  onChange: (value: string) => void
  container: HTMLElement
}) {
  const [open, setOpen] = useState(false)
  const [internalValue, setInternalValue] = useState<DateSelectorValue>()
  const [input, setInput] = useState("")

  const selected = useMemo<DateSelectorValue>(() => ({
    period: "day", operator: "is", startDate: isoDay(value),
  }), [value])
  const earliest = minimum ? isoDay(minimum) : undefined
  const formattedValue = formatDateValue(selected, undefined, dateFormat)
  const displayText = formattedValue || "Elegir fecha"
  const parsed = parseDay(input.trim())
  const next = parsed ? format(parsed, "yyyy-MM-dd") : ""
  const inputError = input.trim() && !parsed
    ? "Introduce una fecha válida en formato DD/MM/AAAA."
    : minimum && earliest && next && next < minimum
      ? "La fecha de validez debe ser igual o posterior a la de emisión."
      : ""

  const changeOpen = (nextOpen: boolean) => {
    if (nextOpen) {
      setInternalValue(selected)
      setInput(formattedValue)
    }
    setOpen(nextOpen)
  }

  const handleApply = () => {
    if (inputError || (required && !next)) return
    onChange(next)
    setOpen(false)
  }

  const handleCancel = () => {
    setOpen(false)
  }

  return (
    <Popover open={open} onOpenChange={changeOpen}>
      <PopoverTrigger
        render={
          <Button type="button" id={id} disabled={disabled} variant="outline" className="w-56 max-w-full justify-start"
            aria-label={label} aria-invalid={Boolean(error) || undefined}
            aria-describedby={id + "-value" + (error ? " " + id + "-error" : "")}>
            <IconPlaceholder
              lucide="CalendarIcon"
              tabler="IconCalendarEvent"
              hugeicons="Calendar04Icon"
              phosphor="CalendarBlankIcon"
              remixicon="RiCalendarLine"
            />
            <span id={id + "-value"}>{displayText}</span>
          </Button>
        }
      />
      <PopoverContent container={container} className="w-auto max-w-[calc(100vw-1rem)] max-h-(--available-height) gap-3 overflow-y-auto p-0"
        align="start" sideOffset={4}>
        <div className="p-3">
          <DateSelector
            value={internalValue}
            onChange={setInternalValue}
            allowRange={false}
            label={label}
            presetMode="is"
            periodTypes={periodTypes}
            showFilterTypes={false}
            initialMonth={earliest}
            disabledDays={earliest && { before: earliest }}
            dayDateFormat={dateFormat}
            weekStartsOn={1}
            locale={es}
            calendarLabels={calendarLabels}
            i18n={spanish}
            navigationLabels={navigationLabels}
            inputHint="DD/MM/AAAA"
            inputOptions={{
              label: label + " (DD/MM/AAAA)",
              clearLabel: "Borrar fecha",
              describedBy: inputError ? id + "-input-error" : undefined,
              invalid: Boolean(inputError),
              parse: parseDay,
              onTextChange: setInput,
            }}
          />
          <FieldError id={id + "-input-error"}>{inputError}</FieldError>
        </div>
        <Separator className="p-0" />
        <div className="flex justify-end gap-2 p-3 pt-0">
          <Button type="button" variant="outline" onClick={handleCancel}>
            Cancelar
          </Button>
          <Button type="button" onClick={handleApply} disabled={Boolean(inputError) || (required && !next)}>Aplicar</Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}
