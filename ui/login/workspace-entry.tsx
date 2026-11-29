import { useLayoutEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { Toaster } from 'sonner';
import { KanbanBoard } from '@/app-shell-source/kanban-board-6/kanban-board';
import { EventCalendarApp } from '@/app-shell-source/event-calendar-1/event-calendar-app';
import { AiChat } from '@/app-shell-source/ai-chat-1/ai-chat';
import type { SupportAssignee, SupportTicket } from '@/app-shell-source/kanban-board-6/data';
import type { CalendarCategory, AppEvent } from '@/app-shell-source/event-calendar-1/data';
import type { PersonRecord } from '@/app-shell-source/ai-chat-1/data';

export const normalize = (value: string) => value.toLowerCase().trim().normalize('NFD').replace(/\p{Diacritic}/gu, '');
export type BoardTask = SupportTicket & {
  column: string;
  search: string;
  assignee?: SupportAssignee;
};
export type BoardView = {
  tasks: BoardTask[];
  onOpen: (id: string) => void;
  onNew: (column: string) => void;
  onMove: (id: string, column: string) => void;
};
export type CalendarView = {
  events: AppEvent[];
  calendars: CalendarCategory[];
  hidden: string[];
  weekendDays: number[];
  onChange: (previous: AppEvent[], next: AppEvent[]) => void;
  onOpen: (event: AppEvent) => boolean;
};
export type ChatView = { viewer: PersonRecord; session: import('./secretary-corner-entry').SecretaryCornerSession };

export const calendarLanguage = {
  labels: {
    today: 'Hoy', previous: 'Anterior', next: 'Siguiente', addEvent: 'Añadir evento',
    loading: 'Cargando eventos', event: 'evento', noEvents: 'No hay eventos',
    events: (count: number) => count === 1 ? '1 evento' : count + ' eventos',
    selectView: 'Vista del calendario', week: (number: number) => 'S' + number,
    resources: 'Recursos', goToDate: 'Ir a la fecha', dropNotAllowed: 'No se puede mover aquí',
    continues: 'continúa', timeFrom: (time: string) => 'Desde ' + time,
    timeUntil: (time: string) => 'Hasta ' + time,
  },
  viewNames: {
    month: 'Mes', week: 'Semana', day: 'Día',
    days: (count: number) => count === 1 ? '1 día' : count + ' días', agenda: 'Agenda',
    resource: 'Recursos',
  },
};

type Screen = { view: 'workspace'; props: BoardView } |
  { view: 'calendario'; props: CalendarView } | { view: 'home'; props: ChatView };

function ScreenView({ screen, ready }: { screen: Screen; ready: () => void }) {
  useLayoutEffect(ready, [ready]);
  if (screen.view === 'workspace') return <KanbanBoard {...screen.props} />;
  if (screen.view === 'calendario') return <><EventCalendarApp {...screen.props} /><Toaster /></>;
  return <><AiChat {...screen.props} /><Toaster /></>;
}

Object.assign(window, {
  ModernoReuiWorkspace: {
    mount(host: HTMLElement, ready: () => void, recover: (error: unknown) => void) {
      const root = createRoot(host, { onUncaughtError: error => queueMicrotask(() => recover(error)) });
      return {
        update: (screen: Screen) => root.render(<ScreenView screen={screen} ready={ready} />),
        unmount: () => root.unmount(),
      };
    },
  },
});
