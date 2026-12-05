import { useEffect, useRef } from 'react';
import { NotebookPenIcon, PlusIcon } from 'lucide-react';
import { Button } from './vendor/reui/button';
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle } from './vendor/reui/empty-nova';
import {
  Timeline, TimelineContent, TimelineDate, TimelineHeader, TimelineIndicator,
  TimelineItem, TimelineSeparator, TimelineTitle,
} from './vendor/reui/timeline';
import { timelineStyles } from './licensed/project-diary-timeline';

type Photo = { name: string; src?: string; privateSrc?: string };
type Visit = { id: string; date: string; author: string; notes: string; photos: Photo[] };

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

export function ProjectDiary({ visits, onEdit, onPhoto, loadPhoto }: {
  visits: Visit[]; onEdit: (id?: string) => void;
  onPhoto: (id: string, index: number) => void; loadPhoto: (image: HTMLImageElement) => void;
}) {
  return <section className={timelineStyles.section} aria-labelledby="project-diary-title">
    <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <h2 id="project-diary-title" className="text-base font-semibold">Diario de obra</h2>
      <Button size="sm" onClick={() => onEdit()}><PlusIcon aria-hidden="true" />Nueva visita</Button>
    </header>
    {visits.length ? <Timeline defaultValue={0}>
      {visits.map((visit, index) => <TimelineItem key={visit.id} step={index + 1} className={timelineStyles.item}>
        <TimelineHeader className={timelineStyles.header}>
          <TimelineSeparator className={timelineStyles.separator} />
          <TimelineIndicator className={timelineStyles.indicator}><span className="bg-muted size-2 rounded-full" /></TimelineIndicator>
          <TimelineTitle className={timelineStyles.title}>{visit.author}</TimelineTitle>
          <Button size="xs" variant="ghost" onClick={() => onEdit(visit.id)}>Editar visita</Button>
        </TimelineHeader>
        <TimelineContent className={timelineStyles.content}>
          <p data-slot="visit-notes" className="text-muted-foreground max-w-[60ch] text-sm leading-5 whitespace-pre-wrap wrap-anywhere">{visit.notes}</p>
          {visit.photos.length > 0 && <div className="flex max-w-full flex-wrap gap-1.5">
            {visit.photos.map((photo, photoIndex) => <Button key={photoIndex} size="sm" variant="outline" className="h-auto overflow-hidden p-0" aria-label={'Abrir foto ' + (photoIndex + 1)} onClick={() => onPhoto(visit.id, photoIndex)}>
              <DiaryPhoto photo={photo} load={loadPhoto} />
            </Button>)}
          </div>}
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            <TimelineDate dateTime={visit.date} className={timelineStyles.date}>{visit.date.split('-').reverse().join('/')}</TimelineDate>
          </div>
        </TimelineContent>
      </TimelineItem>)}
    </Timeline> : <Empty className="border"><EmptyHeader><EmptyMedia variant="icon"><NotebookPenIcon aria-hidden="true" /></EmptyMedia><EmptyTitle>Todavía no hay visitas registradas</EmptyTitle></EmptyHeader></Empty>}
  </section>;
}
