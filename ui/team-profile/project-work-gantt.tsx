import { useMemo } from "react"
import { addDays, format, isMatch, isValid, parseISO } from "date-fns"
import { es } from "date-fns/locale/es"
import { CalendarRangeIcon } from "lucide-react"
import { CalendarPortal } from "./calendar-ui/portal"
import { mountComponent } from "./component-host"
import { ProjectTimeline, WorkResourceLabel } from "./licensed/project-work-gantt/layout"
import { Badge } from "./vendor/reui/badge"
import { Button } from "./vendor/reui/button"
import { Empty, EmptyHeader, EmptyTitle, EmptyMedia } from "./vendor/reui/empty-nova"
import type { GanttColumn } from "./vendor/reui/gantt/gantt"
import type { GanttEvent, GanttResource, GanttScale } from "./vendor/reui/gantt/gantt-types"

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
const interactions = { drag: false, resize: false, selectSlot: false }
const zoomRange = { min: 0.5, max: 3 }

type Work = { key: string; title: string; start: string; end: string; color?: string; done: boolean }
type Chapter = Omit<Work, "done"> & { works: Work[] }
type TimelineContext = { date: string; scale: GanttScale; closed: string[]; zoom: number; treeWidth: number }
type Props = {
  container: HTMLElement
  chapters: Chapter[]
  context: TimelineContext
  onContext: (patch: Partial<TimelineContext>) => void
  onToggle: (key: string, done: boolean) => void
  onOpenDates: (key: string) => void
}

function timelineData(chapters: Chapter[]) {
  const events: GanttEvent[] = []
  const resources: GanttResource[] = []
  const selected: string[] = []
  const nodes = new Map<string, {
    chapter: boolean; done: boolean; progress: number | null; start?: Date; end?: Date
  }>()
  let earliest: Date | undefined
  function resource(row: Chapter | Work, chapter: boolean, progress: number | null, children?: GanttResource[]): GanttResource {
    const start = readDate(row.start), end = readDate(row.end)
    const done = "done" in row && row.done
    nodes.set(row.key, { chapter, done, progress, start, end })
    if (done) selected.push(row.key)
    if (start && end && end >= start) {
      if (!earliest || start < earliest) earliest = start
      events.push({ id: row.key, resourceId: row.key, title: row.title, start, end: addDays(end, 1),
        allDay: true, readOnly: true, color: row.color, progress: progress ?? undefined })
    }
    return { id: row.key, title: row.title, color: row.color, children }
  }
  for (const chapter of chapters) {
    const children = chapter.works.map(work => resource(work, false, work.done ? 100 : 0))
    const progress = children.length ? Math.round(100 * chapter.works.filter(work => work.done).length / children.length) : null
    resources.push(resource(chapter, true, progress, children))
  }
  return { events, resources, selected, nodes, earliest }
}

function ProjectWorkGantt({ chapters, context, onContext, onToggle, onOpenDates, container }: Props) {
  const { events, resources, selected, nodes, earliest } = useMemo(() => timelineData(chapters), [chapters])
  const date = useMemo(() => readDate(context.date) ?? earliest ?? new Date(), [context.date, earliest])
  const columns = useMemo<GanttColumn[]>(() => [
    { id: "status", title: "Estado", width: 96, render: ({ resource }) => {
      const row = nodes.get(resource.id)
      return row && !row.chapter && <Badge variant={row.done ? "success-light" : "outline"} radius="full">
        {row.done ? "Terminado" : "Pendiente"}
      </Badge>
    } },
    ...(["start", "end"] as const).map<GanttColumn>(key => ({
      id: key, title: key === "start" ? "Inicio" : "Fin", width: 72,
      render: ({ resource }) => {
        const row = nodes.get(resource.id), value = row?.[key]
        const label = value ? format(value, "d MMM", { locale: es }) : "—"
        return row?.chapter && key === "start"
          ? <Button type="button" variant="link" size="xs" className="text-muted-foreground h-auto min-w-0 justify-start p-0"
              aria-label={`Editar fechas de ${resource.title}`} title={value ? format(value, "dd/MM/yyyy") : undefined}
              onClick={() => onOpenDates(resource.id)}>{label}</Button>
          : <span className="text-muted-foreground truncate tabular-nums" title={value ? format(value, "dd/MM/yyyy") : undefined}>{label}</span>
      },
    })),
  ], [nodes, onOpenDates])

  function changeSelected(next: string[]) {
    const removed = selected.find(key => !next.includes(key))
    const added = next.find(key => !selected.includes(key))
    const key = removed ?? added
    if (key && nodes.has(key) && !nodes.get(key)?.chapter) onToggle(key, added === key)
  }

  return <CalendarPortal.Provider value={container}>
    <ProjectTimeline events={events} resources={resources} date={date} scale={context.scale} locale={es} weekStartsOn={1}
      selectedRows={selected} onSelectedRowsChange={changeSelected} rowCheckboxes
      collapsedGroups={context.closed} onCollapsedGroupsChange={closed => onContext({ closed })}
      onDateChange={value => onContext({ date: format(value, "yyyy-MM-dd") })}
      onScaleChange={scale => onContext({ scale })}
      zoom={context.zoom} onZoomChange={zoom => onContext({ zoom })} zoomControl zoomRange={zoomRange}
      treePanel={{ width: context.treeWidth, resizable: true, onWidthChange: treeWidth => onContext({ treeWidth }) }}
      columns={columns} interactions={interactions} scheduleMode="single" i18n={i18n}
      scrollbars="custom" interval={60} snapDuration={15} barLabel="outside" timelineLines="both"
      offscreenIndicators infiniteScroll summaryBars nowIndicator offDays
      navButtonVariant="ghost" navButtonSize="sm"
      parentScheduling={false} displayScheduleHint={false} displayCreateTaskHint={false}
      onEventClick={occurrence => {
        const id = String(occurrence.event.id)
        if (nodes.get(id)?.chapter) onOpenDates(id)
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
  </CalendarPortal.Provider>
}

export function mount(host: HTMLElement, onError?: () => void, onReady?: () => void) {
  return mountComponent(host, ProjectWorkGantt, onError, onReady)
}
