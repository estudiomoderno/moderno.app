export const STATUS_OPTIONS = [
  { value: "pend", label: "Pendientes" },
  { value: "prog", label: "En progreso" },
  { value: "rev", label: "En revisión" },
  { value: "listo", label: "Listo" },
]
export const PRIORITY_OPTIONS = [
  { value: "normal", label: "Normal" },
  { value: "important", label: "Importante" },
]
export type TicketDetailsValue = {
  title: string
  description: string
  status: string
  priority: string
  collaboratorIds: string[]
  dueDate: string
}
export type TicketSelectOption<TValue> = { value: TValue; label: string }
export type SupportMember = { id: string; name: string; role?: string; initials: string; src?: string }
