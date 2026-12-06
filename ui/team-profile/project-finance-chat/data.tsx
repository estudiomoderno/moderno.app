import type { BadgeProps } from "@/components/reui/badge"
import { ArrowDownLeftIcon, ArrowUpRightIcon, FileTextIcon, TrendingUpIcon } from "lucide-react"

export type ReportDateRange = { from: Date; to: Date }
export type ChannelFilter = "all" | "in" | "out"
export type LedgerAction = "view" | "receipt"
export type LedgerStatus = "Cobrado" | "Pagado" | "Pendiente" | "Facturado" | "Parcial" | "Registrado"
export type SelectOption<T> = { value: T; label: string }
export type LedgerEntry = {
  id: string; reference: string; title: string; counterparty: string; channel: "in" | "out"
  amount: number; status: LedgerStatus; postedAt: string; document: boolean; attachment: boolean
}
export type SummaryChipId = "income" | "expenses" | "invoiced" | "forecast"
export type SummaryChip = { id: SummaryChipId; label: string; detail: string; icon: React.ReactNode }
export type FinanceSummary = {
  budget: number | null; forecast: number; income: number; expenses: number; invoiced: number
  received: number; receivedForEntries: number; due: number; paid: number; payables: number; benefit: number | null; margin: number | null
  moves: LedgerEntry[]; points: { month: string; receipts: number; held: number }[]
}
export type FinanceSession = {
  calculate: (from: string, to: string) => FinanceSummary
  currency: (value: number) => string
  manage: () => void
  documents: () => void
  export: (from: string, to: string) => void
  movement: (id: string, action: LedgerAction) => void
}
export const CHANNEL_OPTIONS: SelectOption<ChannelFilter>[] = [
  { value: "all", label: "Todos los tipos" },
  { value: "in", label: "Ingresos" },
  { value: "out", label: "Gastos" },
]
export const SUMMARY_CHIPS: SummaryChip[] = [
  { id: "income", label: "Ingresos", detail: "Asientos de ingreso", icon: <ArrowDownLeftIcon /> },
  { id: "expenses", label: "Gastos", detail: "Asientos de gasto", icon: <ArrowUpRightIcon /> },
  { id: "invoiced", label: "Facturado", detail: "Facturas emitidas", icon: <FileTextIcon /> },
  { id: "forecast", label: "Previsto", detail: "Hitos por facturar", icon: <TrendingUpIcon /> },
]
export const ROYALTY_CHART_CONFIG = {
  receipts: { label: "Ingresos", color: "var(--success)" },
  held: { label: "Gastos", color: "var(--info)" },
}
export const STATUS_BADGES: Record<LedgerStatus, { variant: BadgeProps["variant"]; dotClassName: string }> = {
  Cobrado: { variant: "success-light", dotClassName: "bg-success" },
  Pagado: { variant: "success-light", dotClassName: "bg-success" },
  Pendiente: { variant: "warning-light", dotClassName: "bg-warning" },
  Facturado: { variant: "info-light", dotClassName: "bg-info" },
  Parcial: { variant: "warning-light", dotClassName: "bg-warning" },
  Registrado: { variant: "secondary", dotClassName: "bg-muted-foreground" },
}
export const formatPostedDate = (date: string) => date ? date.split("-").reverse().join("/") : "—"
export const getLedgerSearchBlob = (entry: LedgerEntry) =>
  [entry.reference, entry.title, entry.counterparty, entry.status, formatPostedDate(entry.postedAt)].join(" ").toLowerCase()
