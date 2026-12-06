import { lazy, Suspense } from "react"
import { createRoot } from "react-dom/client"
import { Spinner } from "@/components/ui/spinner"
import type { ChatSession, ChatSnapshot } from "./conversation"
import type { FinanceSession } from "./data"

const Finance = lazy(() => import("../licensed/project-finance-chat/royalty-dashboard").then(module => ({ default: module.RoyaltyDashboard })))
const Conversation = lazy(() => import("./conversation").then(module => ({ default: module.Conversation })))

export const connect = (section: "fin" | "conversaciones", session: ChatSession & FinanceSession) => {
  const root = createRoot(document.getElementById("project-tools-root")!)
  const loading = <div role="status" className="grid h-full place-items-center"><Spinner aria-label="Cargando" /></div>
  root.render(loading)
  return {
    theme: (dark: boolean) => document.documentElement.classList.toggle("dark", dark),
    update: (snapshot: ChatSnapshot | { name: string }) => {
      root.render(<Suspense fallback={loading}>
        {section === "fin"
          ? <div className="h-full overflow-y-auto"><Finance name={snapshot.name} session={session} /></div>
          : <Conversation session={session} snapshot={snapshot as ChatSnapshot} />}
      </Suspense>)
    },
  }
}

Object.assign(window, { ModernoProjectFinanceChatFrame: { connect } })
