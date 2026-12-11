import { lazy, Suspense, useState } from "react"
import { createRoot } from "react-dom/client"
import { Spinner } from "@/components/ui/spinner"
import type { ChatSession, ChatSnapshot } from "./conversation"
import type { FinanceSession } from "./data"
import type { Settlement, SettlementSession } from './settlement'

const Finance = lazy(() => import("../licensed/project-finance-chat/royalty-dashboard").then(module => ({ default: module.RoyaltyDashboard })))
const Conversation = lazy(() => import("./conversation").then(module => ({ default: module.Conversation })))
const Plan = lazy(() => import('./payment-plan').then(module => ({default: module.PaymentPlanScreen})))
const SettlementSheet = lazy(() => import('./settlement').then(module => ({default: module.SettlementSheet})))
const theme = (dark: boolean) => document.documentElement.classList.toggle('dark', dark)
const loading = <div role="status" className="grid h-full place-items-center"><Spinner aria-label="Cargando" /></div>

function FinanceWorkspace({name, session, planRequested, searchVersion}: {name: string; session: FinanceSession; planRequested: number; searchVersion: number}) {
  const [planning, setPlanning] = useState(false)
  const [request, setRequest] = useState(0)
  if (request !== planRequested) {setRequest(planRequested);setPlanning(true)}
  return <div className="h-full overflow-y-auto">
    {planning ? <Plan session={session} back={() => setPlanning(false)} /> :
      <Finance name={name} session={{...session, manage: () => setPlanning(true)}} searchVersion={searchVersion} />}
  </div>
}

export const connect = (section: "fin" | "conversaciones", session: ChatSession & FinanceSession) => {
  const root = createRoot(document.getElementById("project-tools-root")!)
  let latest: ChatSnapshot | {name: string}
  let planRequested = 0
  let searchVersion = 0
  root.render(loading)
  function draw() {
    if (!latest) return
    if (section === 'fin' && session.consumePlan()) planRequested++
    root.render(<Suspense fallback={loading}>
      {section === 'fin'
        ? <FinanceWorkspace name={latest.name} session={session} planRequested={planRequested} searchVersion={searchVersion} />
        : <Conversation session={session} snapshot={latest as ChatSnapshot} />}
    </Suspense>)
  }
  return {
    theme,
    clearSearch: () => { searchVersion++ },
    openPlan: draw,
    update: (snapshot: ChatSnapshot | { name: string }) => { latest = snapshot; draw() },
  }
}

function settlement(initial: Settlement, mode: string, session: SettlementSession) {
  document.documentElement.classList.add('finance-settlement')
  const root = createRoot(document.getElementById('project-tools-root')!)
  root.render(<Suspense fallback={loading}><SettlementSheet initial={initial} mode={mode} session={session} /></Suspense>)
}

Object.assign(window, { ModernoProjectFinanceChatFrame: { connect, settlement, theme } })
