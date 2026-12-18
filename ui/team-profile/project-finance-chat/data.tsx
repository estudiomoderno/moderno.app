import type { BadgeProps } from "@/components/reui/badge"
import { ArrowDownLeftIcon, ArrowUpRightIcon, FileTextIcon, TrendingUpIcon } from "lucide-react"

export type ReportDateRange = { from: Date; to: Date }
export type ChannelFilter = "all" | "in" | "out"
export type LedgerAction = "view" | "receipt" | "register" | "partial" | "full" | "history" | "issue"
export type LedgerStatus = "Cobrado" | "Pagado" | "Pendiente" | "Facturado" | "Parcial" | "Vencido" | "Registrado"
export type SelectOption<T> = { value: T; label: string }
export type LedgerEntry = {
  id: string; reference: string; title: string; counterparty: string; channel: "in" | "out"
  amount: number; outstanding: number; status: LedgerStatus; postedAt: string; document: boolean; attachment: boolean; canIssue: boolean; overdue: boolean
}
export type SummaryChipId = "income" | "invoicedBase" | "expenses" | "invoiced" | "forecast"
export type SummaryChip = { id: SummaryChipId; label: string; detail: string; icon: React.ReactNode }
export type FinanceSummary = {
  budget: number | null; forecast: number; income: number; expenses: number; invoiced: number; invoicedBase: number | null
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
  paymentPlan: () => PaymentPlan
  updatePlan: (change: PlanChange) => Promise<PaymentPlan | null>
  consumePlan: () => boolean
  milestone: (id: string, action: 'issue' | 'view' | 'receipt') => void
}
export type Milestone = { id: string; concept: string; amount: number; date: string; invoice: string;
  hasDocument: boolean; entry: string; status: 'Previsto' | 'Facturado' | 'Cobrado parcialmente' | 'Cobrado';
  received: number | null; pending: number | null; late: boolean; locked: boolean }
export type PaymentPlan = { budget: number | null; date: string; version: string; items: Milestone[] }
export type PlanChange = ({type: 'edit'; id?: string; concept: string; amount: string; date: string} |
  {type: 'remove'; id: string} | {type: 'distribute'; amount: string; date: string; count: string; split: boolean}) & {version: string}
export const CHANNEL_OPTIONS: SelectOption<ChannelFilter>[] = [
  { value: "all", label: "Todos los tipos" },
  { value: "in", label: "Ingresos" },
  { value: "out", label: "Gastos" },
]
export const SUMMARY_CHIPS: SummaryChip[] = [
  { id: "income", label: "Ingresos", detail: "Asientos de ingreso", icon: <ArrowDownLeftIcon /> },
  { id: "invoicedBase", label: "Facturado sin impuestos", detail: "Base de las facturas emitidas", icon: <ArrowDownLeftIcon /> },
  { id: "invoiced", label: "Facturado con impuestos", detail: "Total antes de retenciones", icon: <FileTextIcon /> },
  { id: "expenses", label: "Gastos", detail: "Asientos con impuestos", icon: <ArrowUpRightIcon /> },
  { id: "forecast", label: "Previsto sin facturar", detail: "Hitos del contrato sin IVA", icon: <TrendingUpIcon /> },
]
export const ROYALTY_CHART_CONFIG = {
  receipts: { label: "Ingresos", color: "var(--chart-1)" },
  held: { label: "Gastos", color: "var(--chart-2)" },
}
export const STATUS_BADGES: Record<LedgerStatus, { variant: BadgeProps["variant"]; dotClassName: string }> = {
  Cobrado: { variant: "success-light", dotClassName: "bg-(--moderno-success-text)" },
  Pagado: { variant: "success-light", dotClassName: "bg-(--moderno-success-text)" },
  Pendiente: { variant: "secondary", dotClassName: "bg-(--moderno-muted)" },
  Facturado: { variant: "info-light", dotClassName: "bg-(--moderno-info-text)" },
  Parcial: { variant: "warning-light", dotClassName: "bg-(--moderno-warning-text)" },
  Vencido: { variant: "destructive-light", dotClassName: "bg-(--moderno-danger-text)" },
  Registrado: { variant: "secondary", dotClassName: "bg-(--moderno-muted)" },
}
export const formatPostedDate = (date: string) => date ? date.split("-").reverse().join("/") : "—"
export const getLedgerSearchBlob = (entry: LedgerEntry) =>
  [entry.reference, entry.title, entry.counterparty, entry.status, formatPostedDate(entry.postedAt)].join(" ").toLowerCase()
