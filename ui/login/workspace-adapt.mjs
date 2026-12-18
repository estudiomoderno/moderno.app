import { createHash } from 'node:crypto';
import { readdir, readFile, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

// Check the licensed entry points before applying the integration.
const hashes = {
  'kanban-board-6/kanban-board.tsx': 'c4e39af189410a3f48d5a6281ed21cff580fc6ff6e3a52cffbefc5f9e44d63af',
  'kanban-board-6/data.tsx': '46fce09acf96a9b71940094bc120462b0008abf7cde42d6644167627d14a8c89',
  'event-calendar-1/event-calendar-app.tsx': '97fd288ae89d3b1efe16c9a3768f2f5c9b5f0ed89a3fb1e19475259a9680d575',
  'event-calendar-1/calendars-menu.tsx': '2ca67dbf7c7560d0781dc4545febc561f5c5520a1cdc77933de14e728eff262f',
  'event-calendar-1/event-sheet.tsx': 'ecd74a129e214440c840ad5b02ac54e0f848719e24aa4272183b1a4f4c73f631',
  'ai-chat-1/data.ts': 'd522e39baab4bd7f0a4e9d70b5663abfe61e0a88f49e7207b876c8cdda76c8f1',
  'ai-chat-1/ai-chat.tsx': '829cc2b31a3717826f57c297c2312deeedf32f74607f03d4192c3b3097fa9566',
  'ai-chat-1/chat-thread.tsx': '2b357404853877ea7dde090599db2a758907dce97a2d12b236484c4a581cfb30',
  'ai-chat-1/composer.tsx': 'bd1a1b1d4ce1a771423f46d5a1e67039edc6e59dc5758b359e05c9ffbfb96193',
};

function replaceSection(source, start, end, body = '') {
  const from = source.indexOf(start);
  const to = source.indexOf(end, from + start.length);
  if (from < 0 || to < 0) throw Error('Cambió la estructura de ReUI: ' + start);
  return source.slice(0, from) + body + source.slice(to);
}

function translate(source, labels) {
  return Object.entries(labels).reduce((text, [from, to]) => text.replaceAll(from, to), source);
}

function adaptBoard(source) {
  source = replaceSection(source, 'const SUPPORT_COLUMN_BY_ID', 'const FALLBACK_ASSIGNEE');
  source = replaceSection(source, 'const PRIORITY_DOT_CLASSNAME', 'const SLA_STATE_LABEL', `const PRIORITY_DOT_CLASSNAME: Record<SupportPriority, string> = {
  low: "bg-muted-foreground",
  normal: "bg-(--moderno-info-text)",
  high: "bg-(--moderno-warning-text)",
  urgent: "bg-(--moderno-danger-text)",
}

const SLA_STATE_CLASSNAME: Record<SupportSlaState, string> = {
  normal: "border-border bg-(--moderno-info) text-(color:--moderno-info-text)",
  watch: "border-border bg-(--moderno-warning) text-(color:--moderno-warning-text)",
  risk: "border-border bg-(--moderno-danger) text-(color:--moderno-danger-text)",
  paused: "border-border bg-muted text-muted-foreground",
  cleared: "border-border bg-(--moderno-success) text-(color:--moderno-success-text)",
}

`);
  source = replaceSection(source, 'const CARD_STATE_CLASSNAME', 'const COLUMN_CARD_CLASSNAME');
  source = replaceSection(source, 'export function KanbanBoard()', '  const columnEntries', `export function KanbanBoard({ tasks, onOpen, onNew, onMove }: BoardView) {
  const [query, setQuery] = useState("")
  const [filter, setFilter] = useState(false)
  const incoming = useMemo(() => Object.fromEntries(columns.map(column => [
    column.id, tasks.filter(task => task.column === column.id)
  ])), [tasks])
  const [all, setTicketsByColumn] = useState(incoming)
  useEffect(() => {
    setTicketsByColumn(previous => Object.fromEntries(Object.keys(previous).map(column => {
      const order = new Map(previous[column].map((task, index) => [task.id, index]))
      return [column, incoming[column].slice().sort((a, b) =>
        (order.get(a.id) ?? Infinity) - (order.get(b.id) ?? Infinity))]
    })))
  }, [incoming])
  const matches = (task: BoardTask) => !query.trim() || task.search.includes(normalize(query))
  const ticketsByColumn = Object.fromEntries(Object.entries(all).map(([id, tasks]) => [id, tasks.filter(matches)]))
  const update = (next: Record<string, BoardTask[]>) => setTicketsByColumn(previous =>
    Object.fromEntries(Object.entries(next).map(([id, items]) => [id, [...items, ...previous[id].filter(task => !matches(task))]])))
`);
  return `import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { type BoardTask, type BoardView, normalize } from "@/moderno-screens"
` + translate(source
    .replace('useState, type ComponentProps', 'useEffect, useMemo, useState, type ComponentProps')
    .replace('  INITIAL_SUPPORT_TICKETS,\n', '').replace('  SUPPORT_ASSIGNEES,\n', '')
    .replace('className="mx-auto flex w-full max-w-[1280px] flex-col gap-4"', 'className="flex w-full min-w-0 flex-col gap-4"')
    .replace('data-slot="scroll-area-viewport"', 'data-slot="scroll-area-viewport" role="region" aria-label="Tablero de tareas"')
    .replace('className="min-w-max"', 'className="w-full min-w-0"')
    .replace('className="flex w-max items-start gap-5 p-1"', 'className="grid w-full grid-cols-[repeat(4,minmax(16rem,1fr))] items-start gap-5 p-1"')
    .replace('className="w-64 shrink-0 self-start"', 'className={isOverlay ? "w-64 shrink-0 self-start" : "min-w-0 self-start"}')
    .replace('const FALLBACK_ASSIGNEE', `const names = [
  ["pend", "Pendientes", "text-muted-foreground"],
  ["prog", "En progreso", "text-(color:--moderno-info-text)"],
  ["rev", "En revisión", "text-(color:--moderno-warning-text)"],
  ["listo", "Listo", "text-(color:--moderno-success-text)"],
]
const columns = names.map(([id, title, iconClassName], index) => ({
  ...SUPPORT_COLUMNS[index], id, title, iconClassName, description: title, addLabel: "Añadir tarea a " + title,
}))
const SUPPORT_COLUMN_BY_ID = new Map(columns.map(column => [column.id, column]))

const FALLBACK_ASSIGNEE`)
    .replace('function BoardToolbar()', 'function BoardToolbar({ onFilter, onAdd, expanded }: { onFilter: () => void; onAdd: () => void; expanded: boolean })')
    .replace('<Button type="button" variant="outline" size="sm">', '<Button type="button" variant="outline" size="sm" aria-expanded={expanded} onClick={onFilter}>')
    .replace('<Button type="button" variant="outline" size="sm">', '<Button type="button" variant="outline" size="sm" onClick={onAdd}>')
    .replace('{BOARD_TITLE}', 'Tareas').replace('  BOARD_TITLE,\n','')
    .replace('function TicketCard({ ticket, isOverlay, ...props }', 'function TicketCard({ ticket, isOverlay, onOpen, ...props }')
    .replace('        CARD_STATE_CLASSNAME[ticket.slaState],\n', '')
    .replace('SUPPORT_ASSIGNEE_BY_ID.get(ticket.assigneeId) ?? FALLBACK_ASSIGNEE', 'ticket.assignee ?? FALLBACK_ASSIGNEE')
    .replace('<AvatarImage src={assignee.avatar} alt={assignee.name} />', '<AvatarImage src={assignee.avatar || undefined} alt="" referrerPolicy="no-referrer" />')
    .replace('  ticket: SupportTicket\n  isOverlay?', '  ticket: BoardTask\n  onOpen?: (id: string) => void\n  isOverlay?')
    .replace('<KanbanItemHandle className="block">', `<KanbanItemHandle className="block" onClick={() => onOpen?.(ticket.id)}
          onKeyDown={event => { if (event.key === "Enter") onOpen?.(ticket.id) }}>`)
    .replace('function EmptyColumn({ column }: { column: SupportColumn })', 'function EmptyColumn({ column, onAdd }: { column: SupportColumn; onAdd: () => void })')
    .replace('aria-label={column.addLabel}', 'aria-label={column.addLabel} onClick={onAdd}')
    .replace('  tickets: SupportTicket[]\n', '  tickets: BoardTask[]\n  onAdd?: (id: string) => void\n  onOpen?: (id: string) => void\n')
    .replace('  tickets,\n  isOverlay,', '  tickets,\n  onAdd,\n  onOpen,\n  isOverlay,')
    .replace('aria-label={column.addLabel}\n', 'aria-label={column.addLabel} onClick={() => onAdd?.(column.id)}\n')
    .replace('                isOverlay={isOverlay}', '                isOverlay={isOverlay} onOpen={onOpen}')
    .replace('<EmptyColumn column={column} />','<EmptyColumn column={column} onAdd={() => onAdd?.(column.id)} />')
    .replace('watch: "Response due",', 'watch: "Vence hoy",')
    .replace('        {ticket.slaTimer}\n', '        {["cleared", "risk", "watch"].includes(ticket.slaState) ? SLA_STATE_LABEL[ticket.slaState] : ticket.slaTimer}\n')
    .replace('columns: Record<string, SupportTicket[]>', 'columns: Record<string, BoardTask[]>')
    .replace('<BoardToolbar />', `<BoardToolbar expanded={filter} onFilter={() => { setFilter(!filter); setQuery("") }} onAdd={() => onNew("pend")} />
      {filter && <InputGroup>
        <InputGroupAddon><IconPlaceholder lucide="SearchIcon" aria-hidden="true" /></InputGroupAddon>
        <InputGroupInput type="search" aria-label="Buscar tareas" placeholder="Buscar tareas o proyectos…" value={query} onChange={event => setQuery(event.target.value)} />
      </InputGroup>}`)
    .replace('onValueChange={setTicketsByColumn}', `onValueChange={update}
        restoreOnCancel
        onValueCommit={(_, move) => {
          if (move.kind === "item" && move.activeContainer !== move.overContainer) onMove(String(move.event.active.id), move.overContainer)
        }}`)
    .replace('                    tickets={tickets}', '                    tickets={tickets} onOpen={onOpen} onAdd={onNew}')
    .replace('${ticket.requester} at ${ticket.company}', '${ticket.company}')
    .replace('{ticket.requester} at {ticket.company}', '{ticket.company}')
    .replaceAll('${SLA_STATE_LABEL[ticket.slaState]} in ${ticket.slaTimer}', '${SLA_STATE_LABEL[ticket.slaState]} · ${ticket.slaTimer}'),
  {
    'Support escalation toolbar': 'Controles de Tareas', 'Board actions': 'Acciones del tablero',
    '            Filters\n': '            Filtros\n', '            Ticket\n': '            Nueva tarea\n',
    'Add ticket': 'Añadir tarea', 'Move ${column.title} column': 'Mover columna ${column.title}',
    '"Unassigned"': '"Sin responsable"', '"UA"': '"—"', '"Queue"': '"Tareas"',
    '"Low"': '"Baja"', '"High"': '"Importante"', '"Urgent"': '"Urgente"', '"SLA met"': '"Terminada"',
    '"Response due"': '"Vencimiento"', '"Paused"': '"Sin fecha"', '"Breach risk"': '"Vencida"',
  });
}

function adaptCalendar(source) {
  source = replaceSection(source, '  // ---- Calendar CRUD', '  // ---- Business rule');
  source = replaceSection(source, '      <CalendarDialog\n', '    </div>\n  )\n}');
  return `import { es } from "date-fns/locale/es"
import { type CalendarView, calendarLanguage } from "@/moderno-screens"
` + translate(source
    .replace('export function EventCalendarApp() {\n  const [events, setEvents] = useState<AppEvent[]>(() => buildEvents(ANCHOR))', `export function EventCalendarApp(props: CalendarView) {
  const events = props.events as AppEvent[]
  const callbacks = useRef(props)
  callbacks.current = props
  const setEvents = useCallback((update: (events: AppEvent[]) => AppEvent[]) => {
    callbacks.current.onChange(eventsRef.current, update(eventsRef.current))
  }, [])
  const [date, setDate] = useState(() => new Date())`)
    .replace('const [calendars, setCalendars] = useState<CalendarCategory[]>(CALENDARS)', 'const calendars = props.calendars')
    .replace('useState<Set<string>>(() => new Set())', 'useState<Set<string>>(() => new Set(props.hidden))')
    .replace(/  \/\/ Add\/edit calendar dialog[\s\S]*?  const idRef/, '  const idRef')
    .replace('defaultDate={ANCHOR}', 'defaultDate={date} onDateChange={setDate}\n          locale={es} i18n={calendarLanguage}')
    .replace('offDays={{ dates: [HOLIDAY] }}', 'weekendDays={props.weekendDays}')
    .replace('onEventClick={openView}', 'onEventClick={occurrence => { if (!props.onOpen(occurrence.event)) openView(occurrence) }}')
    .replace('onClick={() => openCreate(ANCHOR, false)}','onClick={() => openCreate(date, true)}')
    .replace(/                on(NewCalendar|EditCalendar|DeleteCalendar)=\{[^}]+\}\n/g, '')
    .replace('        calendars={calendars}\n        onOpenChange', '        calendars={calendars.filter(calendar => calendar.id === "agenda")}\n        onOpenChange')
    .replace('h-svh w-full', 'h-full w-full')
    .replace('event.readOnly &&\n          event.id', 'event.data?.locked &&\n          event.id'),
  {
    'Add event': 'Añadir evento', 'End must be after start.': 'El fin debe ser posterior al inicio.',
    'Choose a calendar.': 'Elige un calendario.', '"Untitled"': '"Sin título"',
    'Event deleted.': 'Evento eliminado.', 'is locked.': 'está bloqueado.',
    'is locked and can\'t be moved.': 'está bloqueado y no se puede mover.',
    'h:mm a': 'HH:mm',
  });
}

function adaptCalendarsMenu(source) {
  source = replaceSection(source, '                <DropdownMenuSub>', '              </div>');
  source = replaceSection(source, '        <DropdownMenuSeparator />', '      </DropdownMenuContent>');
  return translate(source.replace(/  on(NewCalendar|EditCalendar|DeleteCalendar),\n/g, '')
    .replace(/  on(NewCalendar|EditCalendar|DeleteCalendar):[^\n]+\n/g, ''), {
    '        Calendars\n': '        Calendarios\n', '>Calendars<': '>Calendarios<',
  });
}

function adaptChat(source) {
  source = replaceSection(source, 'const THREAD_GROUPS = [', 'function SwitcherRow', `function threadGroups(threads: ThreadRecord[]) {
  return [{ label: "Hoy", threads }]
}

function threadsForTab(tabId: string, threads: ThreadRecord[]) {
  return tabId === "today" ? threads : []
}

`);
  source = replaceSection(source, 'export function AiChat()', '  return (\n    // Every tooltip', `export function AiChat({ viewer, session }: ChatView) {
  const { activeId: activeThreadId, threads, draft, pending } = useSyncExternalStore(session.subscribe, session.getSnapshot)
  const [termsOpen, setTermsOpen] = useState(true)
  const [memoryOn, setMemoryOn] = useState(false)
  const [modelId, setModelId] = useState(MODELS[0].id)
  const activeModel = MODELS[0]
  const streaming = pending !== null
  const chats = threads.filter(thread => thread.turns.length).map((thread): ThreadRecord => ({
    id: thread.id, title: thread.turns.find(turn => turn.kind === "asked")?.text.slice(0,64) ?? "Conversación",
    updatedLabel: thread.at, recency: "today", pinned: Boolean(thread.pinned),
  }))
  const assistant = { name: "Secretario", initials: "S", avatar: "" }
  const transcript: TranscriptRecord = {
    messages: (threads.find(thread => thread.id === activeThreadId)?.turns ?? []).map(turn => ({
      id: turn.id, role: turn.kind === "asked" ? "user" : "assistant",
      author: turn.kind === "asked" ? viewer : assistant,
      at: "",
      parts: [{ kind: "text", text: turn.kind === "asked" ? turn.text : turn.lead }],
    })),
  }
  const title = chats.find(chat => chat.id === activeThreadId)?.title ?? "Secretario"
  const liveLabel = pending?.label ?? ""

  function handleSend(text: string) { void session.send(text) }
  function handleSelectThread(id: string) { session.stop(); session.setActiveId(id) }
  function handleNewChat() { session.newChat() }
  function handleCopyLink() {
    navigator.clipboard.writeText(window.location.origin + "/es/")
      .then(() => toast("Enlace copiado")).catch(() => toast.error("No se pudo copiar"))
  }
  function handleExport() {
    const text = transcript.messages.flatMap(message => message.parts)
      .filter(part => part.kind === "text").map(part => part.text).join("\\n\\n")
    if (!text) return
    const link = document.createElement("a")
    link.href = URL.createObjectURL(new Blob([text], { type: "text/markdown;charset=utf-8" }))
    link.download = "conversacion-secretario.md"
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  }

`);
  source = replaceSection(source, '              onStop={() => {', '            />', '              onStop={session.stop}\n              value={draft} onValueChange={session.setDraft}\n');
  source = replaceSection(source, '                  Make sure you agree', '                </AlertDescription>',
    '                  El Secretario aún no está conectado. Los mensajes se mantienen en esta sesión.\n');
  return 'import { useSyncExternalStore } from "react"\nimport { type ChatView } from "@/moderno-screens"\n' + translate(source
    .replace(/onClick=\{\(\) => toast\(`Exporting[^\n]+\}/, 'disabled={!transcript.messages.length} onClick={handleExport}')
    .replace('  title,\n  activeThreadId,', '  title,\n  activeThreadId,\n  threads,')
    .replace('  activeThreadId: string\n', '  activeThreadId: string\n  threads: ThreadRecord[]\n')
    .replace('THREAD_GROUPS.map', 'threadGroups(threads).map')
    .replace('threadsForTab(item.id)', 'threadsForTab(item.id, threads)')
    .replace('            <ThreadSwitcher\n','            <ThreadSwitcher threads={chats}\n')
    .replace('threads={THREADS}','threads={chats}')
    .replace('stopped={stopped}', 'stopped={false}')
    .replace('arrivingId={arrivingId}', 'arrivingId={null}')
    .replace('stoppedIds={stoppedIds}', 'stoppedIds={[]}')
    .replace('activityLabel={stepLabel}', 'activityLabel=""')
    .replace('onArrived={handleArrived}', 'onArrived={() => {}}')
    .replace('<main className=', '<div className=').replace('</main>', '</div>')
    .replace('h-svh min-h-0', 'h-full min-h-0'), {
    '"All"': '"Todas"', '"Pinned"': '"Fijadas"', '"Today"': '"Hoy"', '"Earlier"': '"Anteriores"',
    'New chat': 'Nueva conversación', 'Dismiss terms notice': 'Cerrar aviso', 'Copy link': 'Copiar enlace a Secretario',
    'Export transcript': 'Exportar conversación', 'No chats yet': 'Aún no hay conversaciones',
    '                  Model\n': '                  Modelo\n', 'Compare': 'Comparar',
  });
}

function adaptChatData(source) {
  source = replaceSection(source, 'export const MODELS', 'export type PersonRecord', `export const MODELS: ModelRecord[] = [{
  id: "local", name: "Sin conectar", provider: "Secretario", context: "—", contextTokens: 1, capability: "Sesión local",
}]

`);
  source = replaceSection(source, 'export const STARTER_CATEGORIES', 'export type ThreadRecord', `export const STARTER_CATEGORIES: StarterCategory[] = [
  { id: "create", label: "Crear", prompts: ["Prepara una lista de tareas para un proyecto."] },
  { id: "explore", label: "Analizar", prompts: ["Resume el estado de mis proyectos."] },
  { id: "learn", label: "Planificar", prompts: ["Organiza la agenda de esta semana."] },
]

`);
  return source.replace('ASSISTANT_NAME = "ReUI Chat"', 'ASSISTANT_NAME = "Secretario"')
    .replace('used: 128_400','used: 0').replace('costLabel: "$0.42"','costLabel: "—"');
}

const transforms = {
  'kanban-board-6/kanban-board.tsx': adaptBoard,
  'event-calendar-1/event-calendar-app.tsx': adaptCalendar,
  'event-calendar-1/calendars-menu.tsx': adaptCalendarsMenu,
  'event-calendar-1/event-sheet.tsx': source => translate(source
    .replace('  AlertDialogHeader,', '  AlertDialogHeader,\n  AlertDialogMedia,')
    .replace('<SheetContent\n', '<SheetContent\n        data-reui-modal-open=""\n')
    .replace('<AlertDialogContent>\n        <AlertDialogHeader>','<AlertDialogContent size="sm" data-reui-modal-open="">\n        <AlertDialogHeader>\n          <AlertDialogMedia className="bg-destructive/10 text-destructive dark:bg-destructive/20 dark:text-destructive"><IconPlaceholder lucide="Trash2Icon" aria-hidden="true" /></AlertDialogMedia>')
    .replace('<AlertDialogCancel>','<AlertDialogCancel variant="ghost">'), {
    '"Edit event"': '"Editar evento"', '"New event"': '"Nuevo evento"', '"Save"': '"Guardar"',
    '"Create event"': '"Crear evento"', '"Add title"': '"Título del evento"', '"Add a room or link"': '"Añade un lugar o enlace"',
    '"Add notes or an agenda"': '"Añade notas o la agenda"', '>Cancel<': '>Cancelar<',
    '>Title<': '>Título<', '>Calendar<': '>Calendario<', '>Starts<': '>Inicio<', '>Ends<': '>Fin<',
    '>From<': '>Desde<', '>To<': '>Hasta<', '>Location<': '>Ubicación<', '>Guests<': '>Invitados<',
    '>Description<': '>Descripción<', '>Close<': '>Cerrar<', '"All day"': '"Todo el día"',
    '          Cancel\n': '          Cancelar\n', '              Edit\n': '              Editar\n',
    'Delete event?': '¿Eliminar evento?', '            Delete\n': '            Eliminar\n',
    'This event will be removed from the calendar. This cannot be undone.': 'El evento se eliminará del calendario. Esta acción no se puede deshacer.',
    '                Delete\n': '                Eliminar\n', 'About all-day events': 'Sobre los eventos de día completo',
  }),
  'ai-chat-1/ai-chat.tsx': adaptChat,
  'ai-chat-1/data.ts': adaptChatData,
  'ai-chat-1/chat-thread.tsx': source => translate(source
    .replace(/  \/\/ Warms Shiki early[\s\S]*?  }, \[\]\)\n/, '')
    .replace('return <CodeArtifact part={part} streaming={streaming} />','return null')
    .replace(/        <p className="text-muted-foreground text-sm">\n          Ask about the codebase, the data, or this week's release\.\n        <\/p>\n/, ''), {
    'How can I help you?': '¿En qué puedo ayudarte?',
    'Recent chats': 'Conversaciones recientes',
  }),
  'ai-chat-1/composer.tsx': source => translate(source
    .replace('<InputGroup className="border-0 bg-transparent shadow-none">',
      '<InputGroup className="border-0 bg-transparent shadow-none [&:has(>[data-slot=input-group-control]:focus):not(:has([aria-invalid=true]))]:[box-shadow:none]!">')
    .replace('  onSend,\n  onStop,','  onSend,\n  onStop,\n  value,\n  onValueChange,')
    .replace('  onStop: () => void\n','  onStop: () => void\n  value: string\n  onValueChange: (value: string) => void\n')
    .replace('  const [value, setValue] = useState("")\n','')
    .replace('    setValue("")\n','')
    .replace('onChange={(event) => setValue(event.target.value)}','maxLength={6000} onChange={(event) => onValueChange(event.target.value)}')
    .replace('onClick={() => addChip(action.id, action.chip)}','disabled'), {
    'Ask anything, or describe what you want changed...': 'Escribe un mensaje…', 'Send message': 'Enviar mensaje', 'Stop generating': 'Detener respuesta',
    'Message ReUI Chat': 'Mensaje para el Secretario',
    'ReUI Chat can make mistakes. Check important info.': 'Moderno AI se puede equivocar. Los datos del área de trabajo no se utilizan para entrenar modelos.',
    'Context usage': 'Contexto de la conversación', 'Web search': 'Búsqueda web', 'Extended thinking': 'Razonamiento ampliado',
    'Add context': 'Añadir contexto', 'Dictate message': 'Dictar mensaje', 'Dismiss usage notice': 'Cerrar aviso de uso',
    'Upload files': 'Adjuntar archivos', 'Add screenshot': 'Añadir captura', 'From clipboard': 'Desde el portapapeles',
    'Connect repo': 'Conectar repositorio', 'Query database': 'Consultar datos', 'Read only': 'Solo lectura',
    '                  Think\n': '                  Razonar\n', '                  Search\n': '                  Buscar\n',
  }),
};

async function sources(path) {
  return (await readdir(path, { recursive: true, withFileTypes: true }))
    .filter(file => file.isFile() && /\.tsx?$/.test(file.name))
    .map(file => join(file.parentPath, file.name));
}

export async function writeWorkspaceSources(temp, cwd) {
  const icons = new Set();
  const collectIcons = source => {
    for (const match of source.matchAll(/\blucide=["'](\w+)["']/g)) icons.add(match[1]);
  };
  await Promise.all(['ui','reui'].map(async root => {
    for (const file of await sources(join(cwd, 'vendor/components', root))) collectIcons(await readFile(file, 'utf8'));
  }));
  for (const block of ['kanban-board-6', 'event-calendar-1', 'ai-chat-1']) {
    const from = join(cwd, 'vendor', block, 'components');
    const to = join(temp, block);
    await mkdir(to);
    for (const name of (await readdir(from)).sort()) {
      const path = block + '/' + name;
      const original = await readFile(join(from, name),'utf8');
      if (hashes[path] && createHash('sha256').update(original).digest('hex') !== hashes[path]) {
        throw Error('Revisar la actualización de ReUI: ' + path);
      }
      const source = transforms[path]?.(original) ?? original;
      collectIcons(source);
      await writeFile(join(to, name), source);
    }
  }
  const names = [...icons].sort().join(', ');
  await writeFile(join(temp,'icons.tsx'), `import { ${names} } from "lucide-react"
const icons = { ${names} }
export function IconPlaceholder({ lucide, tabler, hugeicons, phosphor, remixicon, ...props }: React.SVGProps<SVGSVGElement> & Record<string, any>) {
  const Icon = icons[lucide as keyof typeof icons]
  return Icon ? <Icon aria-hidden="true" {...props} /> : null
}
`);
}
