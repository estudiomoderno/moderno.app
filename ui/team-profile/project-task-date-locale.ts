import { enUS } from "date-fns/locale/en-US"
import { es } from "date-fns/locale/es"
import { fr } from "date-fns/locale/fr"
import { it } from "date-fns/locale/it"
import { pt } from "date-fns/locale/pt"

const supported = {
  es: { calendarLocale: es, select: "Seleccionar fecha límite", remove: "Quitar fecha", previous: "Ir al mes anterior", next: "Ir al mes siguiente", navigation: "Navegación del calendario", today: "Hoy", selected: "Seleccionado" },
  en: { calendarLocale: enUS, select: "Select due date", remove: "Clear date", previous: "Go to the previous month", next: "Go to the next month", navigation: "Calendar navigation", today: "Today", selected: "Selected" },
  fr: { calendarLocale: fr, select: "Sélectionner une échéance", remove: "Effacer la date", previous: "Aller au mois précédent", next: "Aller au mois suivant", navigation: "Navigation du calendrier", today: "Aujourd’hui", selected: "Sélectionné" },
  it: { calendarLocale: it, select: "Seleziona la scadenza", remove: "Cancella la data", previous: "Vai al mese precedente", next: "Vai al mese successivo", navigation: "Navigazione del calendario", today: "Oggi", selected: "Selezionato" },
  pt: { calendarLocale: pt, select: "Selecionar data limite", remove: "Limpar a data", previous: "Ir para o mês anterior", next: "Ir para o mês seguinte", navigation: "Navegação do calendário", today: "Hoje", selected: "Selecionado" },
}

export function taskDateLocale(locale: string) {
  const text = supported[locale.split('-')[0] as keyof typeof supported] ?? supported.es
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "full" })
  const weekday = new Intl.DateTimeFormat(locale, { weekday: "long" })
  return {
    calendarLocale: text.calendarLocale, text,
    labels: {
      labelNav: () => text.navigation,
      labelPrevious: () => text.previous,
      labelNext: () => text.next,
      labelWeekday: (day: Date) => weekday.format(day),
      labelDayButton: (day: Date, modifiers: Record<string, boolean>) => [date.format(day), modifiers.today && text.today, modifiers.selected && text.selected].filter(Boolean).join(', '),
    },
  }
}
