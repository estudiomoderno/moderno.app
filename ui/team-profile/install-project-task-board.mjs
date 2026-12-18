import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';

const license = process.env.REUI_LICENSE_KEY;
if (!license) throw Error('La compilación necesita la licencia ReUI del entorno.');
const origin = 'https://reui.io';
let url = new URL('/r/base-nova/kanban-board-6.json', origin);
const options = { headers: { Authorization: 'Bearer ' + license }, redirect: 'manual' };
let response = await fetch(url, options);
for (let redirects = 0; [301, 302, 303, 307, 308].includes(response.status) && redirects < 4; redirects++) {
  url = new URL(response.headers.get('location'), url);
  if (url.origin !== origin) throw Error('Redirección inesperada del registro ReUI.');
  response = await fetch(url, options);
}
if (!response.ok) throw Error('Registro ReUI kanban-board-6: HTTP ' + response.status);
const block = await response.json();
if (block.name !== 'kanban-board-6') throw Error('El registro no devolvió kanban-board-6.');

function original(path, expectedHash) {
  const source = block.files?.find(file => file.path === path)?.content;
  if (!source || createHash('sha256').update(source).digest('hex') !== expectedHash) {
    throw Error('Cambió la fuente de ReUI ' + path + '. Revisa la adaptación antes de compilar.');
  }
  return source;
}

const directory = new URL('./licensed/project-task-board/', import.meta.url);
await mkdir(directory, { recursive: true, mode: 0o700 });
const save = (path, source) => writeFile(new URL(path, directory), source, { mode: 0o600 });

const page = original('page.tsx', '30ea68ddca0c5f5b762a70bbafb01c6feaaf70c9146cc6f2b2097fc102b6790b');
await save('page.tsx', page
  .replace('./components/kanban-board', './kanban-board')
  .replace('export function Page()', 'export function Page(props: React.ComponentProps<typeof KanbanBoard>)')
  .replace('<main', '<section').replace('</main>', '</section>')
  .replace('Support escalation kanban board', 'Tablero de tareas del proyecto')
  .replace('<KanbanBoard />', '<KanbanBoard {...props} />'));

const data = original('data.tsx', '46fce09acf96a9b71940094bc120462b0008abf7cde42d6644167627d14a8c89');
const columns = data.slice(data.indexOf('export const SUPPORT_COLUMNS'), data.indexOf('export const SUPPORT_ASSIGNEES'))
  .replace(/  \{\n    id: "(waitingCustomer|slaRisk)",[\s\S]*?\n  \},\n/g, '')
  .replace('id: "new"', 'id: "pend"').replace('title: "New"', 'title: "Pendientes"')
  .replace('description: "New intake"', 'description: "Tareas pendientes"').replace('Add new ticket', 'Añadir tarea pendiente')
  .replace('id: "needsReply"', 'id: "prog"').replace('title: "Needs Reply"', 'title: "En progreso"')
  .replace('description: "Reply due"', 'description: "Tareas en progreso"').replace('Add reply ticket', 'Añadir tarea en progreso')
  .replace('id: "engineeringEscalation"', 'id: "rev"').replace('title: "Engineering"', 'title: "En revisión"')
  .replace('description: "Escalated handoff"', 'description: "Tareas en revisión"').replace('Add engineering ticket', 'Añadir tarea en revisión')
  .replace('id: "resolved"', 'id: "listo"').replace('title: "Resolved"', 'title: "Listo"')
  .replace('description: "Verified close"', 'description: "Tareas completadas"').replace('Add resolved ticket', 'Añadir tarea completada')
  .replace('text-sky-600 dark:text-sky-300', 'text-(--moderno-muted)')
  .replace('text-indigo-600 dark:text-indigo-300', 'text-(--moderno-info-text)')
  .replace('text-violet-600 dark:text-violet-300', 'text-(--moderno-info-text)')
  .replace('text-emerald-600 dark:text-emerald-300', 'text-(--moderno-success-text)');
await save('data.tsx', data.slice(0, data.indexOf('export type SupportPriority'))
  + data.slice(data.indexOf('export type SupportColumn'), data.indexOf('export type SupportAssignee'))
  + 'export const BOARD_TITLE = "Tareas"\n\n' + columns);

const board = original('kanban-board.tsx', 'c4e39af189410a3f48d5a6281ed21cff580fc6ff6e3a52cffbefc5f9e44d63af');
await save('kanban-board.tsx', board
  .replaceAll('from "@/components/reui/', 'from "../../vendor/reui/')
  .replaceAll('from "@/components/ui/', 'from "../../vendor/reui/')
  .replace('from "@/app/(create)/components/icon-placeholder"', 'from "../../icon-placeholder"')
  .replace(/import \{\n  BOARD_TITLE,[\s\S]*?\n\} from "\.\/data"/, `import { BOARD_TITLE, SUPPORT_COLUMNS, type SupportColumn } from "./data"
import { BoardFilters, type ProjectTaskCard as SupportTicket, type ProjectTaskBoardProps } from "../../project-task-board"
type SupportPriority = SupportTicket["priority"]
type SupportSlaState = SupportTicket["slaState"]
type SupportAssignee = SupportTicket["assignee"]`)
  .replace(/const SUPPORT_ASSIGNEE_BY_ID[\s\S]*?(?=const PRIORITY_LABEL)/, '')
  .replace('low: "Low"', 'low: "Baja"').replace('high: "High"', 'high: "Importante"').replace('urgent: "Urgent"', 'urgent: "Urgente"')
  .replace(/const SLA_STATE_LABEL[\s\S]*?(?=const CARD_STATE_CLASSNAME)/, '')
  .replace(/const PRIORITY_DOT_CLASSNAME[\s\S]*?(?=const COLUMN_CARD_CLASSNAME)/, `const PRIORITY_VARIANT = {
  low: "secondary",
  normal: "secondary",
  high: "warning",
  urgent: "destructive",
} as const

const SLA_STATE_CLASSNAME: Record<SupportSlaState, string> = {
  normal: "border-(--moderno-line) bg-(--moderno-info) text-(--moderno-info-text)",
  watch: "border-(--moderno-line) bg-(--moderno-warning) text-(--moderno-warning-text)",
  risk: "border-(--moderno-line) bg-(--moderno-danger) text-(--moderno-danger-text)",
  paused: "border-(--moderno-line) bg-(--moderno-field) text-(--moderno-muted)",
  cleared: "border-(--moderno-line) bg-(--moderno-success) text-(--moderno-success-text)",
}

`)
  .replace('<Badge variant="outline" size="sm">', '<Badge variant={PRIORITY_VARIANT[priority]} size="sm">')
  .replace(/className=\{cn\(\n          "size-1\.5 shrink-0 rounded-full",\n          PRIORITY_DOT_CLASSNAME\[priority\]\n        \)\}/,
    'className="size-1.5 shrink-0 rounded-full bg-current"')
  .replace('        CARD_STATE_CLASSNAME[ticket.slaState],\n', '')
  .replace('bg-card hover:border-foreground/20 items-stretch gap-3 transition-[border-color,box-shadow] hover:shadow-sm',
    'bg-card hover:bg-(--moderno-hover) items-stretch gap-3 transition-colors')
  .replace('function BoardToolbar() {', 'function BoardToolbar({ filter, setFilter, ...props }: ProjectTaskBoardProps & { filter: ProjectTaskBoardProps["initialFilter"]; setFilter: ProjectTaskBoardProps["onFilter"] }) {')
  .replace('Support escalation toolbar', 'Barra de tareas').replace('Board actions', 'Acciones del tablero')
  .replace('flex flex-col gap-3 md:flex-row md:items-center md:justify-between', 'flex min-w-0 items-center justify-between gap-3')
  .replace('flex w-full flex-wrap items-center gap-2 md:w-auto md:justify-end', 'ms-auto flex shrink-0 flex-wrap items-center justify-end gap-2')
  .replace('          <Button type="button" variant="outline" size="sm">\n            <IconPlaceholder\n              lucide="FilterIcon"', '          <BoardFilters {...props} value={filter} onValueChange={setFilter}>\n          <Button type="button" variant="outline" size="sm">\n            <IconPlaceholder\n              lucide="FilterIcon"')
  .replace('            Filters\n          </Button>', '            Filtros\n          </Button>\n          </BoardFilters>')
  .replace('          <Button type="button" variant="outline" size="sm">\n            <IconPlaceholder\n              lucide="PlusIcon"', '          <Button type="button" size="sm" onClick={() => props.onNew()}>\n            <IconPlaceholder\n              lucide="PlusIcon"')
  .replace('            Ticket\n', '            Nueva tarea\n')
  .replaceAll('${SLA_STATE_LABEL[ticket.slaState]} in ${ticket.slaTimer}', '${ticket.deadline}')
  .replace('        {ticket.slaTimer}\n', `        {ticket.slaState === "risk" && "Vencida · "}
        {ticket.slaState === "watch" && "Hoy · "}
        {ticket.slaTimer}
`)
  .replace('<AvatarImage src={assignee.avatar} alt={assignee.name} />', '{assignee.avatar && <AvatarImage src={assignee.avatar} alt={assignee.name} />}')
  .replace('${ticket.requester} at ${ticket.company}', '${ticket.detail}')
  .replace('{ticket.requester} at {ticket.company}', '{ticket.project}')
  .replace('function TicketCard({ ticket, isOverlay, ...props }: TicketCardProps) {', 'function TicketCard({ ticket, isOverlay, onOpen, ...props }: TicketCardProps) {')
  .replace('  const assignee =\n    SUPPORT_ASSIGNEE_BY_ID.get(ticket.assigneeId) ?? FALLBACK_ASSIGNEE', '  const assignee = ticket.assignee')
  .replace('<KanbanItem value={ticket.id} {...props}>', `<KanbanItem value={ticket.id} {...props} aria-label={ticket.subject}
      onClick={isOverlay ? undefined : () => onOpen?.(ticket.id)}
      onKeyDown={isOverlay ? undefined : event => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault()
          onOpen?.(ticket.id)
        }
      }}>`)
  .replace('function EmptyColumn({ column }: { column: SupportColumn }) {', 'function EmptyColumn({ column, onNew }: { column: SupportColumn; onNew?: ProjectTaskBoardProps["onNew"] }) {')
  .replace('      aria-label={column.addLabel}', '      aria-label={column.addLabel}\n      onClick={() => onNew?.(column.id)}')
  .replace('      Add ticket\n', '      Añadir tarea\n')
  .replace('  tickets: SupportTicket[]\n', '  tickets: SupportTicket[]\n  onNew?: ProjectTaskBoardProps["onNew"]\n  onOpen?: ProjectTaskBoardProps["onOpen"]\n')
  .replace('  tickets,\n  isOverlay,', '  tickets,\n  onNew,\n  onOpen,\n  isOverlay,')
  .replace('              aria-label={column.addLabel}', '              aria-label={column.addLabel}\n              onClick={() => onNew?.(column.id)}')
  .replace('aria-label={`Move ${column.title} column`}', 'aria-label={`Mover columna ${column.title}`}')
  .replace('                isOverlay={isOverlay}', '                isOverlay={isOverlay}\n                onOpen={onOpen}')
  .replace('<EmptyColumn column={column} />', '<EmptyColumn column={column} onNew={onNew} />')
  .replace('  ticket: SupportTicket\n  isOverlay?: boolean', '  ticket: SupportTicket\n  onOpen?: ProjectTaskBoardProps["onOpen"]\n  isOverlay?: boolean')
  .replace(/export function KanbanBoard\(\) \{[\s\S]*?(?=  const columnEntries)/, `function groupTickets(tickets: SupportTicket[], filter: ProjectTaskBoardProps["initialFilter"]) {
  const groups: Record<string, SupportTicket[]> = Object.fromEntries(SUPPORT_COLUMNS.map(column => [column.id, []]))
  for (const ticket of tickets) {
    if (filter === "important" && ticket.priority !== "high") continue
    if (filter === "overdue" && ticket.slaState !== "risk") continue
    groups[ticket.column]?.push(ticket)
  }
  return groups
}

export function KanbanBoard(props: ProjectTaskBoardProps) {
  const [filter, setFilter] = useState(props.initialFilter)
  const [ticketsByColumn, setTicketsByColumn] = useState(() => groupTickets(props.tickets, filter))
  const changeFilter: ProjectTaskBoardProps["onFilter"] = value => {
    setFilter(value)
    setTicketsByColumn(groupTickets(props.tickets, value))
    props.onFilter(value)
  }
`)
  .replace('<BoardToolbar />', '<BoardToolbar {...props} filter={filter} setFilter={changeFilter} />')
  .replace('mx-auto flex w-full max-w-[1280px] flex-col gap-4', 'flex w-full min-w-0 flex-col gap-4')
  .replace('className="min-w-max"', 'className="w-full min-w-0"')
  .replace('className="flex w-max items-start gap-5 p-1"', 'className="grid w-full min-w-[68.25rem] grid-cols-4 items-start gap-5 p-1 lg:min-w-[60rem]"')
  .replace('w-64 shrink-0 self-start', 'w-full min-w-0 self-start')
  .replace('        onValueChange={setTicketsByColumn}', `        onValueChange={setTicketsByColumn}
        restoreOnCancel
        onValueCommit={(columns, meta) => {
          if (meta.kind !== "item") return
          const id = String(meta.event.active.id)
          const destination = findTicket(columns, id)?.columnId
          if (!meta.event.over || destination !== meta.activeContainer) {
            setTicketsByColumn(meta.previousValue)
            if (meta.event.over && destination) props.onMove(id, destination)
          }
        }}`)
  .replace('                    tickets={tickets}', '                    tickets={tickets}\n                    onOpen={props.onOpen}\n                    onNew={props.onNew}')
  .replace('<KanbanOverlay>', '<KanbanOverlay container={props.container}>'));
