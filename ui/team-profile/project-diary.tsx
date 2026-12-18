import { useEffect, useRef, type ReactNode } from 'react';
import { ListChecksIcon, NotebookPenIcon, PlusIcon, TriangleAlertIcon } from 'lucide-react';
import { ActivityTimeline } from './licensed/project-diary-activity';
import { Button } from './vendor/reui/button';
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle } from './vendor/reui/empty-nova';
import { Frame, FrameHeader, FramePanel, FrameTitle } from './vendor/reui/frame';

export type ActivityParticipant = { name: string; avatar?: string };
export type DiaryAttachment = {
  key: string; name: string; preview: ReactNode; onOpen: () => void;
  onTask?: () => void; taskName?: string;
};
export type DiaryActivity = {
  id: string; actor: string; avatar?: string; target: string; action: string;
  detail: string; date: string; dateTime?: string; attachments: DiaryAttachment[];
  relatedTasks?: ReactNode;
  participants?: ActivityParticipant[]; extraParticipants?: ActivityParticipant[]; onEdit: () => void;
};
type Photo = { name: string; ref: string; src?: string; privateSrc?: string; task?: { id: string; title: string } };
type Visit = {
  id: string; number: number; date: string; time: string; author: string; avatar?: string;
  notes: string; photos: Photo[]; attendees: ActivityParticipant[];
  tasks: { id: string; title: string; incident: boolean }[];
};

function DiaryPhoto({ photo, load }: { photo: Photo; load: (image: HTMLImageElement) => void }) {
  const image = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const node = image.current;
    if (!node || !photo.privateSrc) return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        observer.disconnect();
        load(node);
      }
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [load, photo.privateSrc]);
  return <img ref={image} src={photo.src} data-private-file={photo.privateSrc} loading="lazy" alt={photo.name} className="aspect-square w-20 object-cover" />;
}

export function ProjectDiary({ container, visits, onEdit, onPhoto, onTask, onOpenTask, loadPhoto }: {
  container: HTMLElement; visits: Visit[]; onEdit: (id?: string) => void;
  onPhoto: (id: string, index: number) => void; onTask: (photoRef: string) => void;
  onOpenTask: (id: string) => void;
  loadPhoto: (image: HTMLImageElement) => void;
}) {
  const items = visits.map<DiaryActivity>(visit => {
    const date = /^\d{4}-\d{2}-\d{2}$/.test(visit.date) ? visit.date : '';
    const photoTasks = new Set(visit.photos.map(photo => photo.task?.id));
    const related = visit.tasks.filter(task => !photoTasks.has(task.id));
    return {
      id: visit.id, actor: visit.author, avatar: visit.avatar, action: 'registró la', target: `visita n.º ${visit.number}`,
      date: [date ? date.split('-').reverse().join('/') : 'Sin fecha', visit.time].filter(Boolean).join(' · '),
      dateTime: date ? date + (visit.time ? 'T' + visit.time : '') : undefined,
      detail: visit.notes, participants: visit.attendees.length ? visit.attendees.slice(0, 3) : undefined,
      extraParticipants: visit.attendees.slice(3), onEdit: () => onEdit(visit.id),
      relatedTasks: related.length ? <div className="flex flex-wrap gap-1.5" aria-label="Incidencias y tareas de la visita">{related.map(task =>
        <Button type="button" size="sm" variant="outline" key={task.id} onClick={() => onOpenTask(task.id)}>
          {task.incident ? <TriangleAlertIcon className="text-(--moderno-warning-text)" aria-label="Incidencia" /> : <ListChecksIcon aria-hidden="true" />}<span className="truncate">{task.title}</span>
        </Button>)}</div> : undefined,
      attachments: visit.photos.map((photo, index) => {
        const onOpen = () => onPhoto(visit.id, index);
        return {
          key: photo.ref || String(index), name: photo.name, onOpen, taskName: photo.task?.title,
          onTask: photo.ref ? () => onTask(photo.ref) : undefined,
          preview: <Button type="button" size="sm" variant="outline" className="h-auto overflow-hidden p-0"
            aria-label={'Abrir foto ' + (index + 1)} onClick={onOpen}>
            <DiaryPhoto photo={photo} load={loadPhoto} />
          </Button>,
        };
      }),
    };
  });
  return <Frame className="h-[var(--studio-tool-height,auto)] min-w-0" data-project-diary-frame>
    <FrameHeader className="shrink-0 flex-row flex-wrap items-center justify-between gap-3">
      <FrameTitle id="activity-title" role="heading" aria-level={2} className="text-base">Diario de obra</FrameTitle>
      <Button type="button" size="sm" onClick={() => onEdit()}><PlusIcon aria-hidden="true" />Nueva visita</Button>
    </FrameHeader>
    <FramePanel className="flex min-h-0 flex-col">
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto pb-[var(--studio-tool-clearance,0px)]" data-project-diary-body>
        {items.length > 0
          ? <ActivityTimeline container={container} items={items} header={null} empty={null} />
          : <Empty><EmptyHeader><EmptyMedia variant="icon"><NotebookPenIcon aria-hidden="true" /></EmptyMedia>
            <EmptyTitle>Todavía no hay visitas registradas</EmptyTitle></EmptyHeader></Empty>}
      </div>
    </FramePanel>
  </Frame>;
}
