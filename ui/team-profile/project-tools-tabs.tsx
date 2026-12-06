import { useLayoutEffect, useRef } from "react"
import {
  FilesIcon, HardHatIcon, ListChecksIcon, MapIcon, MessagesSquareIcon,
  NotebookPenIcon, ShoppingCartIcon, StickyNoteIcon, WalletIcon,
} from "lucide-react"
import { Tabs, TabsList, TabsTrigger } from "./vendor/reui/tabs"

const icons = {
  planos: MapIcon, tareas: ListChecksIcon, listas: ShoppingCartIcon, obra: HardHatIcon,
  diario: NotebookPenIcon, notas: StickyNoteIcon, archivos: FilesIcon, fin: WalletIcon,
  conversaciones: MessagesSquareIcon,
}

type Tool = {
  key: keyof typeof icons
  label: string
  open: () => void
  expanded?: boolean
  unread?: number
}

function reveal(viewport: HTMLDivElement, tab: HTMLElement) {
  const box = viewport.getBoundingClientRect()
  const item = tab.getBoundingClientRect()
  if (item.left < box.left) viewport.scrollLeft += item.left - box.left
  else if (item.right > box.right) viewport.scrollLeft += item.right - box.right
}

// ReUI Base Nova c-tabs-6 (Tabs with icons), connected to the existing project panel.
// Registry source: https://reui.io/r/base-nova/c-tabs-6.json
// Original c-tabs-6.tsx SHA-256: f2f8e30695eb482eba41101968fdc6855edc9bc159449b1e74708eee8879532b
// The scrollport replaces the example's max-w-md demo wrapper.
export function ProjectToolsTabs({ section, tools }: { section: string; tools: Tool[] }) {
  const viewport = useRef<HTMLDivElement>(null)
  const selected = tools.some(tool => tool.key === section) ? section : null

  useLayoutEffect(() => {
    const row = viewport.current
    if (!row) return
    const revealActive = () => {
      const current = row.querySelector<HTMLElement>('[aria-selected="true"]')
      if (current) reveal(row, current)
    }
    const observer = new ResizeObserver(revealActive)
    observer.observe(row)
    revealActive()
    return () => observer.disconnect()
  }, [selected])

  return (
    <div ref={viewport} className="w-full min-w-0 overflow-x-auto"
      onFocus={event => {
        if (event.target instanceof HTMLElement && event.target.getAttribute("role") === "tab") {
          reveal(event.currentTarget, event.target)
        }
      }}>
      <Tabs value={selected} className="w-full min-w-max" onValueChange={(key, event) => {
        // Navigation can wait for an existing unsaved-changes confirmation.
        event.cancel()
        tools.find(tool => tool.key === key)?.open()
      }}>
        <TabsList className="w-full justify-start" aria-label="Herramientas del proyecto">
          {tools.map(tool => {
            const Icon = icons[tool.key]
            return <TabsTrigger key={tool.key} value={tool.key} className="flex-none shrink-0 whitespace-nowrap"
              id={"project-tab-" + tool.key}
              aria-controls="project-tab-panel"
              aria-expanded={tool.expanded}
              aria-description={tool.unread ? tool.unread + " sin leer" : undefined}
              onClick={tool.key === "planos" && selected === "planos" ? tool.open : undefined}>
              <Icon className="size-4" aria-hidden="true" />
              {tool.label}
              {!!tool.unread && <span aria-hidden="true" className="bg-primary absolute end-0.5 top-0.5 size-1.5 rounded-full" />}
            </TabsTrigger>
          })}
        </TabsList>
      </Tabs>
    </div>
  )
}
