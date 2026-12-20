// @reui/c-date-selector-4 · Base Nova (Language Menu), installed with shadcn.
// The toolbar supplies the applied period and the portal for this shadow root.
import { useEffect, useMemo, useState } from "react"
import {
  DateSelector,
  DEFAULT_DATE_SELECTOR_I18N,
  formatDateValue,
  type DateSelectorI18nConfig,
  type DateSelectorValue,
} from "./date-selector"

import { Button } from "./button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "./dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "./dropdown-menu"
import { ChevronDownIcon, CalendarIcon } from "lucide-react"
import { es } from "date-fns/locale/es"
import { it } from "date-fns/locale/it"
import { pt } from "date-fns/locale/pt"
import { fr } from "date-fns/locale/fr"
import { enUS } from "date-fns/locale/en-US"

const locales = { es, it, pt, fr, en: enUS }

// Helper function to create i18n config from translations
function createI18nConfig(
  translations: Partial<DateSelectorI18nConfig>
): DateSelectorI18nConfig {
  return { ...DEFAULT_DATE_SELECTOR_I18N, ...translations }
}

// Language-specific translations
const translations: Record<string, Partial<DateSelectorI18nConfig>> = {
  es: {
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
  },
  fr: {
    selectDate: "Sélectionner une date",
    apply: "Appliquer",
    cancel: "Annuler",
    clear: "Effacer",
    today: "Aujourd'hui",
    filterTypes: {
      is: "est",
      before: "avant",
      after: "après",
      between: "entre",
    },
    periodTypes: {
      day: "Jour",
      month: "Mois",
      quarter: "Trimestre",
      halfYear: "Semestre",
      year: "Année",
    },
    months: [
      "Janvier",
      "Février",
      "Mars",
      "Avril",
      "Mai",
      "Juin",
      "Juillet",
      "Août",
      "Septembre",
      "Octobre",
      "Novembre",
      "Décembre",
    ],
    monthsShort: [
      "Jan",
      "Fév",
      "Mar",
      "Avr",
      "Mai",
      "Juin",
      "Juil",
      "Aoû",
      "Sep",
      "Oct",
      "Nov",
      "Déc",
    ],
    quarters: ["T1", "T2", "T3", "T4"],
    halfYears: ["S1", "S2"],
    weekdays: [
      "Dimanche",
      "Lundi",
      "Mardi",
      "Mercredi",
      "Jeudi",
      "Vendredi",
      "Samedi",
    ],
    weekdaysShort: ["Di", "Lu", "Ma", "Me", "Je", "Ve", "Sa"],
    placeholder: "Sélectionner une date...",
    rangePlaceholder: "Sélectionner une plage de dates...",
  },
  it: {
    selectDate: "Seleziona data", apply: "Applica", cancel: "Annulla", clear: "Cancella", today: "Oggi",
    filterTypes: { is: "è", before: "prima di", after: "dopo", between: "tra" },
    periodTypes: { day: "Giorno", month: "Mese", quarter: "Trimestre", halfYear: "Semestre", year: "Anno" },
    placeholder: "Seleziona data...", rangePlaceholder: "Seleziona intervallo...",
  },
  pt: {
    selectDate: "Selecionar data", apply: "Aplicar", cancel: "Cancelar", clear: "Limpar", today: "Hoje",
    filterTypes: { is: "é", before: "antes de", after: "depois de", between: "entre" },
    periodTypes: { day: "Dia", month: "Mês", quarter: "Trimestre", halfYear: "Semestre", year: "Ano" },
    placeholder: "Selecionar data...", rangePlaceholder: "Selecionar intervalo...",
  },
}

const languageMetadata = {
  es: { title: "Periodo del resumen", presets: "Periodos rápidos", last12: "Últimos 12 meses", all: "Todo el histórico", previous: "Mes anterior", next: "Mes siguiente" },
  en: { title: "Summary period", presets: "Quick periods", last12: "Last 12 months", all: "All history", previous: "Previous month", next: "Next month" },
  fr: { title: "Période du résumé", presets: "Périodes rapides", last12: "12 derniers mois", all: "Tout l’historique", previous: "Mois précédent", next: "Mois suivant" },
  it: { title: "Periodo del riepilogo", presets: "Periodi rapidi", last12: "Ultimi 12 mesi", all: "Tutto lo storico", previous: "Mese precedente", next: "Mese successivo" },
  pt: { title: "Período do resumo", presets: "Períodos rápidos", last12: "Últimos 12 meses", all: "Todo o histórico", previous: "Mês anterior", next: "Mês seguinte" },
}

function calendarLabels(language: keyof typeof locales) {
  if (language === "en") return DEFAULT_DATE_SELECTOR_I18N
  const labels = translations[language]
  if (language === "es" || language === "fr") return createI18nConfig(labels)
  const locale = locales[language]
  const names = (count: number, options: Intl.DateTimeFormatOptions) => {
    const formatter = new Intl.DateTimeFormat(locale.code, options)
    return Array.from({ length: count }, (_, i) =>
      formatter.format(options.month ? new Date(2023, i, 1) : new Date(2023, 0, i + 1)))
  }
  return createI18nConfig({
    ...labels, months: names(12, { month: "long" }), monthsShort: names(12, { month: "short" }),
    weekdays: names(7, { weekday: "long" }), weekdaysShort: names(7, { weekday: "short" }),
    quarters: ["T1", "T2", "T3", "T4"], halfYears: ["S1", "S2"],
  })
}

export function DateSelector4({
  value, onApply, canApply, label, minYear, maxYear, container, locale, onPreset,
}: {
  value?: DateSelectorValue
  onApply: (next: DateSelectorValue) => void
  canApply: (next: DateSelectorValue) => boolean
  label: string
  minYear: number
  maxYear: number
  container?: HTMLElement
  locale: string
  onPreset: (mode: "last12" | "all") => void
}) {
  const [open, setOpen] = useState(false)
  const [internalValue, setInternalValue] = useState<
    DateSelectorValue | undefined
  >(value)
  const code = locale.split("-")[0]
  const currentLanguage = Object.hasOwn(locales, code) ? code as keyof typeof locales : "es"
  const currentMeta = languageMetadata[currentLanguage]
  const currentI18n = useMemo(() => calendarLabels(currentLanguage), [currentLanguage])
  const dateFormat = currentLanguage === "en" ? "MM/dd/yyyy" : "dd/MM/yyyy"

  useEffect(() => {
    if (open) {
      setInternalValue(value)
    }
  }, [open, value])

  const formattedValue = useMemo(
    () =>
      value ? formatDateValue(value, currentI18n, dateFormat) : "",
    [value, currentI18n, dateFormat]
  )

  const relative = value?.operator === "before" || value?.operator === "after"
  const displayText = relative
    ? currentI18n.filterTypes[value.operator] + " " + formattedValue
    : formattedValue || label || currentI18n.placeholder

  const handleApply = () => {
    if (!internalValue || !canApply(internalValue)) return
    onApply(internalValue)
    setOpen(false)
  }

  const handleCancel = () => {
    setInternalValue(value)
    setOpen(false)
  }

  return (
    <div data-reui="c-date-selector-4" className="flex min-w-0">
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger
          render={
            <Button variant="outline" className="w-56 justify-start" data-finance-period-trigger
              aria-label={currentMeta.title + ": " + label} title={label}>
              <CalendarIcon />
              <span className="truncate">{displayText}</span>
            </Button>
          }
        />
        <DialogContent container={container} className="finance-period-dialog max-h-[90dvh] overflow-y-auto sm:max-w-lg" showCloseButton={false}>
          <DialogHeader className="flex-row flex-wrap items-center justify-between gap-2">
            <DialogTitle>{currentMeta.title}</DialogTitle>
            <DropdownMenu>
              <DropdownMenuTrigger render={
                <Button variant="outline" size="sm" data-finance-presets>
                  {currentMeta.presets}<ChevronDownIcon />
                </Button>
              } />
              <DropdownMenuContent align="end" container={container}>
                {(["last12", "all"] as const).map(mode => (
                  <DropdownMenuItem key={mode} onClick={() => { setOpen(false); onPreset(mode) }}>
                    {currentMeta[mode]}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </DialogHeader>
          <DateSelector
            value={internalValue}
            onChange={setInternalValue}
            showInput={true}
            i18n={currentI18n}
            dayDateFormat={dateFormat}
            weekStartsOn={locales[currentLanguage].options?.weekStartsOn}
            locale={locales[currentLanguage]}
            minYear={minYear}
            maxYear={maxYear}
            navigationLabels={currentMeta}
          />
          <DialogFooter>
            <DialogClose
              render={
                <Button variant="outline" onClick={handleCancel}>
                  {currentI18n.cancel}
                </Button>
              }
            />
            <Button disabled={!internalValue || !canApply(internalValue)} onClick={handleApply}>{currentI18n.apply}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
