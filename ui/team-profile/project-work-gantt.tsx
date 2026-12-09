import { useMemo, type ReactNode } from "react"
import { addDays, format, isMatch, isValid, parseISO } from "date-fns"
import { es } from "date-fns/locale/es"
import { CalendarRangeIcon } from "lucide-react"
import { CalendarPortal } from "./calendar-ui/portal"
import { mountComponent } from "./component-host"
import { ProjectTimeline, WorkResourceLabel } from "./licensed/project-work-gantt/layout"
import { ProjectWorkControls, statusLabel, type ChapterRow, type WorkControls, type WorkRow } from "./project-work-controls"
import { Badge } from "./vendor/reui/badge"
import { Button } from "./vendor/reui/button"
import { Empty, EmptyHeader, EmptyTitle, EmptyMedia } from "./vendor/reui/empty-nova"
import type { GanttColumn } from "./vendor/reui/gantt/gantt"
import type { GanttEvent, GanttProposedUpdate, GanttResource, GanttScale, GanttSlotDraft } from "./vendor/reui/gantt/gantt-types"

const i18n = { labels: {
  today: "Hoy", previous: "Periodo anterior", next: "Periodo siguiente", allDay: "Todo el día",
  loading: "Cargando obra", resources: "Capítulos y trabajos", goToDate: "Ir a una fecha",
  selectView: "Escala del cronograma", zoomIn: "Acercar", zoomOut: "Alejar", resizePanel: "Ajustar panel",
  progress: (percent: number) => percent + "% completado",
  durationDays: (days: number) => days === 1 ? "1 día" : days + " días",
  jumpToBar: (title: string) => "Ver " + title, continues: "continúa",
  scales: { day: "Día", week: "Semana", month: "Mes", quarter: "Trimestre", year: "Año" },
} }
const readDate = (value: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !isMatch(value, "yyyy-MM-dd")) return undefined
  const date = parseISO(value)
  return isValid(date) ? date : undefined
}
const interactions = { drag: true, resize: true, selectSlot: true }
const zoomRange = { min: 0.5, max: 3 }

type ScheduleChange = { key: string; start: string; end: string; previousStart: string; previousEnd: string }
type TimelineContext = { date: string; scale: GanttScale; closed: string[]; zoom: number; treeWidth: number }
type Props = WorkControls & {
  container: HTMLElement
  context: TimelineContext
  onContext: (patch: Partial<TimelineContext>) => void
  onToggle: (key: string, done: boolean) => void
  onSchedule: (change: ScheduleChange) => boolean
}
type TimelineProps = Props & {
  onOpenDates: (key: string) => void
  chapterActions: (chapter: ChapterRow) => ReactNode
}

function timelineData(chapters: ChapterRow[]) {
  const events: GanttEvent[] = []
  const resources: GanttResource[] = []
  const selected: string[] = []
  const nodes = new Map<string, {
    chapter: boolean; done: boolean; delayed: boolean; status: WorkRow["status"]; progress: number | null
    start?: Date; end?: Date
  }>()
  let earliest: Date | undefined
  function resource(row: ChapterRow | WorkRow, chapter: boolean, progress: number | null, children?: GanttResource[]): GanttResource {
    const start = readDate(row.start), end = readDate(row.end)
    const done = "done" in row && row.done
    nodes.set(row.key, { chapter, done, delayed: "delayed" in row && row.delayed,
      status: "status" in row ? row.status : "pending", progress, start, end })
    if (done) selected.push(row.key)
    if (start && end && end >= start) {
      if (!earliest || start < earliest) earliest = start
      events.push({ id: row.key, resourceId: row.key, title: row.title, start, end: addDays(end, 1),
        allDay: true, color: row.color, progress: progress ?? undefined })
    }
    return { id: row.key, title: row.title, color: row.color, children }
  }
  for (const chapter of chapters) {
    const children = chapter.works.map(work => resource(work, false, work.progress))
    resources.push(resource(chapter, true, children.length ? chapter.progress : null, children))
  }
  return { events, resources, selected, nodes, earliest }
}

const iso = (date: Date) => format(date, "yyyy-MM-dd")
const inclusiveEnd = (date: Date) => iso(new Date(date.getTime() - 1))

function WorkTimeline({ chapters, context, onContext, onToggle, onOpenDates, onSchedule, chapterActions }: TimelineProps) {
  const { events, resources, selected, nodes, earliest } = useMemo(() => timelineData(chapters), [chapters])
  const date = useMemo(() => readDate(context.date) ?? earliest ?? new Date(), [context.date, earliest])
  const groups = useMemo(() => new Map(chapters.map(chapter => [chapter.key, chapter])), [chapters])
  const columns = useMemo<GanttColumn[]>(() => [
    { id: "status", title: "Estado", width: 96, render: ({ resource }) => {
      const row = nodes.get(resource.id)
      const chapter = groups.get(resource.id)
      if (chapter) return chapterActions(chapter)
      if (!row) return null
      return <div className="flex items-center gap-1">
        <Badge variant={row.done ? "success-light" : row.progress ? "info-light" : "outline"} radius="full">
          {statusLabel[row.status]}
        </Badge>
        {row.delayed && <span className="text-destructive" title="Retrasado" aria-label="Retrasado">!</span>}
      </div>
    } },
    ...(["start", "end"] as const).map<GanttColumn>(key => ({
      id: key, title: key === "start" ? "Inicio" : "Fin", width: 72,
      render: ({ resource }) => {
        const row = nodes.get(resource.id), value = row?.[key]
        const label = value ? format(value, "d MMM", { locale: es }) : "—"
        return row && key === "start"
          ? <Button type="button" variant="link" size="xs" className="text-muted-foreground h-auto min-w-0 justify-start p-0"
              aria-label={`Editar fechas de ${resource.title}`} title={value ? format(value, "dd/MM/yyyy") : undefined}
              onClick={() => onOpenDates(resource.id)}>{label}</Button>
          : <span className="text-muted-foreground truncate tabular-nums" title={value ? format(value, "dd/MM/yyyy") : undefined}>{label}</span>
      },
    })),
  ], [nodes, groups, onOpenDates, chapterActions])

  function changeSelected(next: string[]) {
    const removed = selected.find(key => !next.includes(key))
    const added = next.find(key => !selected.includes(key))
    const key = removed ?? added
    if (key && nodes.has(key) && !nodes.get(key)?.chapter) onToggle(key, added === key)
  }

  function canUpdate(update: GanttProposedUpdate) {
    return update.source !== "api" && update.allDay && nodes.has(update.event.id) &&
      (!update.resourceId || update.resourceId === update.event.resourceId) &&
      isValid(update.start) && isValid(update.end) && update.end > update.start
  }

  function updateDates(update: GanttProposedUpdate) {
    if (!canUpdate(update)) return false
    return onSchedule({
      key: update.event.id, start: iso(update.start), end: inclusiveEnd(update.end),
      previousStart: iso(update.event.start), previousEnd: inclusiveEnd(update.event.end),
    })
  }

  function canSelect(slot: GanttSlotDraft) {
    const row = slot.resourceId ? nodes.get(slot.resourceId) : undefined
    return Boolean(row && !(row.start && row.end) && isValid(slot.start) && isValid(slot.end) && slot.end > slot.start)
  }

  function selectDates(slot: GanttSlotDraft) {
    if (!slot.resourceId || !canSelect(slot)) return
    const row = nodes.get(slot.resourceId)
    onSchedule({
      key: slot.resourceId, start: iso(slot.start), end: inclusiveEnd(slot.end),
      previousStart: row?.start ? iso(row.start) : "", previousEnd: row?.end ? iso(row.end) : "",
    })
  }

  return <ProjectTimeline events={events} resources={resources} date={date} scale={context.scale} locale={es} weekStartsOn={1}
      selectedRows={selected} onSelectedRowsChange={changeSelected} rowCheckboxes
      collapsedGroups={context.closed} onCollapsedGroupsChange={closed => onContext({ closed })}
      onDateChange={value => onContext({ date: iso(value) })}
      onScaleChange={scale => onContext({ scale })}
      zoom={context.zoom} onZoomChange={zoom => onContext({ zoom })} zoomControl zoomRange={zoomRange}
      treePanel={{ width: context.treeWidth, nameColumnWidth: 140, resizable: true, onWidthChange: treeWidth => onContext({ treeWidth }) }}
      columns={columns} interactions={interactions} scheduleMode="single" i18n={i18n}
      canDropEvent={canUpdate} enforceCanDrop onEventUpdate={updateDates}
      canSelectSlot={canSelect} onSelectSlot={selectDates} dragCreate
      scrollbars="custom" interval={60} snapDuration={1440} barLabel="outside" timelineLines="both"
      offscreenIndicators infiniteScroll summaryBars nowIndicator offDays
      navButtonVariant="ghost" navButtonSize="sm"
      parentScheduling displayScheduleHint={false} displayCreateTaskHint={false}
      onEventClick={occurrence => {
        const id = String(occurrence.event.id)
        if (nodes.has(id)) onOpenDates(id)
      }}
      renderResourceLabel={({ resource }) => {
        const row = nodes.get(resource.id)
        return <WorkResourceLabel title={resource.title} chapter={Boolean(row?.chapter)}
          done={Boolean(row?.done)} rollup={row?.chapter ? row.progress : null} />
      }}>
      {chapters.length === 0 ? <Empty className="flex-1 border-0">
        <EmptyHeader><EmptyMedia variant="icon"><CalendarRangeIcon aria-hidden="true" /></EmptyMedia>
          <EmptyTitle>Todavía no hay capítulos de obra</EmptyTitle></EmptyHeader>
      </Empty> : undefined}
    </ProjectTimeline>
}

function ProjectWorkGantt(props: Props) {
  return <CalendarPortal.Provider value={props.container}>
    <div className="obra-workspace flex min-h-0 flex-col">
      <ProjectWorkControls controls={props} container={props.container}>
        {({ edit, chapterActions }) => <WorkTimeline {...props} chapterActions={chapterActions} onOpenDates={key => {
          for (const chapter of props.chapters) {
            if (chapter.key === key) { edit({ kind: "chapter", key }); return }
            if (chapter.works.some(work => work.key === key)) { edit({ kind: "work", chapter: chapter.key, key }); return }
          }
        }} />}
      </ProjectWorkControls>
    </div>
  </CalendarPortal.Provider>
}

export function mount(host: HTMLElement, onError?: () => void, onReady?: () => void) {
  return mountComponent(host, ProjectWorkGantt, onError, onReady)
}
