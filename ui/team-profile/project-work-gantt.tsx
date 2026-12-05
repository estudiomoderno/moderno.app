import { useMemo, useSyncExternalStore } from 'react';
import { addDays, format, isMatch, isValid, parseISO } from 'date-fns';
import { es } from 'date-fns/locale/es';
import { CalendarRangeIcon } from 'lucide-react';
import { CalendarPortal } from './calendar-ui/portal';
import { TooltipProvider } from './calendar-ui/tooltip';
import { Card } from './vendor/reui/card';
import { Button } from './vendor/reui/button';
import { Empty, EmptyHeader, EmptyTitle, EmptyMedia } from './vendor/reui/empty-nova';
import { Gantt } from './vendor/reui/gantt/gantt';
import { GanttNav, GanttNavNext, GanttNavPrev, GanttNavToday, GanttScaleSwitcher, GanttTitle } from './vendor/reui/gantt/gantt-nav';
import type { GanttEvent, GanttScale } from './vendor/reui/gantt/gantt-types';
import { GanttView } from './vendor/reui/gantt/gantt-view';
import { mountComponent } from './component-host';

const i18n = { labels: {
  today: 'Hoy', previous: 'Periodo anterior', next: 'Periodo siguiente', allDay: 'Todo el día',
  loading: 'Cargando fases', resources: 'Fase de obra', goToDate: 'Ir a una fecha',
  selectView: 'Escala del cronograma', zoomIn: 'Acercar', zoomOut: 'Alejar', resizePanel: 'Ajustar panel',
  progress: (percent: number) => percent + '% de puntos completados',
  durationDays: (days: number) => days === 1 ? '1 día' : days + ' días',
  jumpToBar: (title: string) => 'Ver ' + title, continues: 'continúa',
  scales: { day: 'Día', week: 'Semana', month: 'Mes', quarter: 'Trimestre', year: 'Año' },
} };
const compact = () => matchMedia('(max-width: 700px)');
const subscribe = (refresh: () => void) => {
  const media = compact(); media.addEventListener('change', refresh);
  return () => media.removeEventListener('change', refresh);
};
const readDate = (value: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !isMatch(value, 'yyyy-MM-dd')) return undefined;
  const date = parseISO(value);
  return isValid(date) ? date : undefined;
};
const interactions = { drag: false, resize: false, selectSlot: false };
type Phase = { key: string; title: string; start: string; end: string; color?: string; done: number; total: number };
type GanttContext = { date: string; scale: GanttScale };

function ProjectWorkGantt({ phases, context, onContext, onOpen, container }: {
  phases: Phase[]; context: GanttContext; onContext: (value: GanttContext) => void; onOpen: (key: string) => void; container: HTMLElement;
}) {
  const narrow = useSyncExternalStore(subscribe, () => compact().matches);
  const events = useMemo(() => phases.flatMap((phase): GanttEvent[] => {
    const start = readDate(phase.start), end = readDate(phase.end);
    if (!start || !end || end < start) return [];
    return [{ id: phase.key, resourceId: phase.key, title: phase.title, start, end: addDays(end, 1), allDay: true,
      readOnly: true, color: phase.color, progress: phase.total ? Math.round(100 * phase.done / phase.total) : undefined }];
  }), [phases]);
  const resources = useMemo(() => phases.map(phase => ({ id: phase.key, title: phase.title })), [phases]);
  const date = useMemo(() => readDate(context.date) || events.reduce<Date | undefined>((earliest, event) => !earliest || event.start < earliest ? event.start : earliest, undefined) || new Date(), [context.date, events]);
  if (!phases.length) return <Empty className="border"><EmptyHeader><EmptyMedia variant="icon"><CalendarRangeIcon aria-hidden="true" /></EmptyMedia><EmptyTitle>Todavía no hay fases de obra</EmptyTitle></EmptyHeader></Empty>;
  return <section aria-label="Cronograma de obra" className="flex min-w-0 flex-col gap-2">
    <p className="text-muted-foreground text-sm">Fechas previstas y porcentaje de puntos completados por fase.</p>
    <CalendarPortal.Provider value={container}><Card className="min-w-0 gap-0 overflow-hidden p-0!">
      <Gantt events={events} resources={resources} date={date} scale={context.scale} locale={es} weekStartsOn={1}
        onDateChange={value => onContext({ ...context, date: format(value, 'yyyy-MM-dd') })}
        onScaleChange={value => onContext({ ...context, scale: value })}
        interactions={interactions} treePanel={{ width: narrow ? 132 : 248, resizable: !narrow }}
        scheduleMode="single" i18n={i18n} displayScheduleHint={false} offscreenIndicators
        onEventClick={occurrence => onOpen(String(occurrence.event.id))}
        renderResourceLabel={({ resource }) => <Button variant="link" title={resource.title} onClick={() => onOpen(resource.id)} className="min-w-0 justify-start p-0"><span className="truncate">{resource.title}</span></Button>}>
        <GanttNav className="flex-wrap"><TooltipProvider delay={600} closeDelay={0} timeout={300}>
          <GanttNavToday /><GanttScaleSwitcher />
          <div className="flex items-center"><GanttNavPrev /><GanttNavNext /></div>
          <GanttTitle />
        </TooltipProvider></GanttNav>
        <GanttView />
      </Gantt>
    </Card></CalendarPortal.Provider>
  </section>;
}

export function mount(host: HTMLElement, onError?: () => void, onReady?: () => void) {
  return mountComponent(host, ProjectWorkGantt, onError, onReady);
}
