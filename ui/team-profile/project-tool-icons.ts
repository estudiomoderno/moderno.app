import {
  FilesIcon, HardHatIcon, ListChecksIcon, MapIcon, MessagesSquareIcon,
  NotebookPenIcon, ShoppingCartIcon, StickyNoteIcon, WalletIcon,
} from "lucide-react"

export const projectToolIcons = {
  planos: MapIcon, tareas: ListChecksIcon, listas: ShoppingCartIcon, obra: HardHatIcon,
  diario: NotebookPenIcon, notas: StickyNoteIcon, archivos: FilesIcon, fin: WalletIcon,
  conversaciones: MessagesSquareIcon,
}

export type ProjectTool = {
  key: keyof typeof projectToolIcons
  label: string
  open: () => void
  expanded?: boolean
  unread?: number
}

export type ProjectTools = { section: string; tools: ProjectTool[] }
