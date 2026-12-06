import type { ReactElement } from "react"
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem,
  DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "./vendor/reui/dropdown-menu"

export type BoardFilter = "all" | "important" | "overdue"
export type ProjectTaskCard = {
  id: string
  ticketId: string
  subject: string
  project: string
  detail: string
  column: string
  priority: "low" | "normal" | "high" | "urgent"
  slaState: "normal" | "watch" | "risk" | "paused" | "cleared"
  slaTimer: string
  deadline: string
  assignee: { name: string; initials: string; avatar?: string }
}

export type ProjectTaskBoardProps = {
  container: HTMLElement
  tickets: ProjectTaskCard[]
  onOpen: (id: string) => void
  onNew: (column?: string) => void
  onMove: (id: string, column: string) => void
  onImport: () => void
  onList: () => void
  onPhases: () => void
  initialFilter: BoardFilter
  onFilter: (filter: BoardFilter) => void
}

export function BoardFilters({ children, value, onValueChange, container, onImport, onList, onPhases }: Pick<
  ProjectTaskBoardProps, "container" | "onImport" | "onList" | "onPhases"
> & { children: ReactElement; value: BoardFilter; onValueChange: (value: BoardFilter) => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={children} />
      <DropdownMenuContent align="end" container={container}>
        <DropdownMenuRadioGroup value={value} onValueChange={onValueChange}>
          <DropdownMenuRadioItem value="all">Todas las tareas</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="important">Importantes</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="overdue">Vencidas</DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem onClick={onList}>Vista de lista</DropdownMenuItem>
          <DropdownMenuItem onClick={onPhases}>Fases del proyecto</DropdownMenuItem>
          <DropdownMenuItem onClick={onImport}>Importar tareas</DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
