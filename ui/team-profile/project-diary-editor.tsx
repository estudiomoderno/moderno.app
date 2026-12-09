import { useState } from 'react';
import { ListChecksIcon, MapPinIcon, PlusIcon, TriangleAlertIcon } from 'lucide-react';
import { DiaryGallery } from './licensed/diary-gallery';
import { RelaySheet, RelaySheetRow, RelaySheetSectionLabel } from './licensed/relay-sheet';
import { useComboboxAnchor, Combobox, ComboboxChip, ComboboxChips, ComboboxChipsInput, ComboboxContent, ComboboxEmpty, ComboboxItem, ComboboxList, ComboboxValue } from './vendor/reui/combobox';
import { Alert, AlertDescription } from './vendor/reui/alert';
import { Button } from './vendor/reui/button';
import { Badge } from './vendor/reui/badge';
import { Field, FieldLabel } from './vendor/reui/field';
import { Input } from './vendor/reui/input';
import { Textarea } from './vendor/reui/textarea';
import type { FileWithPreview } from './hooks/use-file-upload';

export type VisitFields = { date: string; time: string; notes: string; attendees: string[] };
type TaskType = 'tarea' | 'incidencia';
type Task = { id: string; title: string; type: TaskType; located?: boolean; staged?: boolean };

type Props = {
  container: HTMLElement; editing: boolean; initial: VisitFields; photos: FileWithPreview[]; contacts: string[]; tasks: Task[];
  busy: boolean; error: string; onChange: (value: Partial<VisitFields>) => void; onPhotos: (value: FileWithPreview[]) => void;
  resolvePhoto: (id: string) => Promise<string | null>; onCreateTask: (type: TaskType, photo?: string) => void;
  onOpenTask: (id: string, staged: boolean) => void; onSave: () => void; onClose: () => void;
};

function Attendees({ value, contacts, onChange, disabled, container }: {
  value: string[]; contacts: string[]; onChange: (value: string[]) => void; disabled: boolean; container: HTMLElement;
}) {
  const anchor = useComboboxAnchor();
  const [query, setQuery] = useState('');
  const all = [...new Set([...contacts, ...value])];
  const enteredName = query.trim().replace(/\s+/g, ' ');
  const extra = enteredName && enteredName.length <= 160 && !all.some(name => name.toLocaleLowerCase() === enteredName.toLocaleLowerCase()) ? enteredName : '';
  return <Combobox multiple items={extra ? [extra, ...all] : all} value={value} disabled={disabled}
    inputValue={query} onInputValueChange={setQuery}
    onValueChange={value => { setQuery('');onChange(value); }}
    onOpenChange={(open, details) => { if (!open && details.reason === 'item-press') details.cancel(); }}>
    <ComboboxChips ref={anchor} className="w-full">
      <ComboboxValue>
        {(selected: string[]) => <>
          {selected.map(name => <ComboboxChip key={name} showRemove>{name}</ComboboxChip>)}
          <ComboboxChipsInput id="diary-visit-attendees" aria-label="Asistentes" placeholder="Buscar o añadir asistente" maxLength={160} />
        </>}
      </ComboboxValue>
    </ComboboxChips>
    <ComboboxContent container={container} anchor={anchor} className="max-w-(--anchor-width) min-w-(--anchor-width)">
      <ComboboxEmpty>No se encontraron asistentes.</ComboboxEmpty>
      <ComboboxList>{(name: string) => <ComboboxItem key={name} value={name}>
        {name === extra ? <><PlusIcon aria-hidden="true" />Añadir «{name}»</> : name}
      </ComboboxItem>}</ComboboxList>
    </ComboboxContent>
  </Combobox>;
}

function VisitTask({ task, onOpen, busy }: { task: Task; onOpen: () => void; busy: boolean }) {
  return <Button type="button" variant="outline" disabled={busy} className="h-auto w-full justify-start gap-2 py-2 text-start" onClick={onOpen}>
    {task.type === 'incidencia' ? <TriangleAlertIcon aria-hidden="true" /> : <ListChecksIcon aria-hidden="true" />}
    <span className="min-w-0 flex-1 truncate" title={task.title}>{task.title}</span>
    <Badge variant="outline" size="sm">{task.type === 'incidencia' ? 'Incidencia' : 'Tarea'}</Badge>
    {task.located && <MapPinIcon aria-label="Ubicada en plano" />}
  </Button>;
}

export function ProjectDiaryEditor({ container, editing, initial, photos, contacts, tasks, busy, error, onChange, onPhotos,
  resolvePhoto, onCreateTask, onOpenTask, onSave, onClose }: Props) {
  const [values,setValues] = useState(initial);
  const [gallery] = useState(() => photos.map(item => item.file instanceof File ? {...item, preview: URL.createObjectURL(item.file)} : item));
  function change(patch: Partial<VisitFields>) {
    setValues(current => ({...current,...patch}));
    onChange(patch);
  }
  return <RelaySheet container={container} title={editing ? 'Editar visita' : 'Nueva visita'} formId="project-diary-form"
    fullScreenMobile busy={busy} onSubmit={onSave} onClose={onClose} submitLabel="Guardar visita">
    <section className="flex flex-col gap-1" aria-labelledby="diary-visit-information">
      <RelaySheetSectionLabel id="diary-visit-information">Información de la visita</RelaySheetSectionLabel>
      <RelaySheetRow title="Fecha de la visita" htmlFor="diary-visit-date">
        <Input id="diary-visit-date" name="date" type="date" required value={values.date} disabled={busy} onChange={event => change({date:event.target.value})} />
      </RelaySheetRow>
      <RelaySheetRow title="Hora de la visita" htmlFor="diary-visit-time">
        <Input id="diary-visit-time" name="visitTime" type="time" value={values.time} disabled={busy} onChange={event => change({time:event.target.value})} />
      </RelaySheetRow>
      <RelaySheetRow title="Asistentes" htmlFor="diary-visit-attendees" align="start">
        <Attendees container={container} value={values.attendees} contacts={contacts} onChange={attendees => change({attendees})} disabled={busy} />
      </RelaySheetRow>
      <Field className="gap-2 py-2">
        <FieldLabel htmlFor="diary-visit-notes">Observaciones</FieldLabel>
        <Textarea id="diary-visit-notes" name="notes" rows={5} maxLength={20000} value={values.notes} disabled={busy}
          onChange={event => change({notes:event.target.value})} placeholder="Qué se ha revisado, incidencias y próximos pasos" />
      </Field>
    </section>
    <section className="flex flex-col gap-3" aria-labelledby="diary-visit-photos">
      <RelaySheetSectionLabel id="diary-visit-photos">Fotografías</RelaySheetSectionLabel>
      <DiaryGallery container={container} initialFiles={gallery} maxFiles={6} maxSize={8*1024*1024} accept="image/jpeg,image/png,image/webp"
        onFilesChange={onPhotos} resolvePreview={resolvePhoto} disabled={busy} onTask={(id,type) => onCreateTask(type,id)} />
    </section>
    <section className="flex flex-col gap-3" aria-labelledby="diary-visit-actions">
      <RelaySheetSectionLabel id="diary-visit-actions">Incidencias y tareas</RelaySheetSectionLabel>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" disabled={busy} onClick={() => onCreateTask('incidencia')}><TriangleAlertIcon aria-hidden="true" />Nueva incidencia</Button>
        <Button type="button" variant="outline" disabled={busy} onClick={() => onCreateTask('tarea')}><ListChecksIcon aria-hidden="true" />Nueva tarea</Button>
      </div>
      {tasks.map(task => <VisitTask key={task.id} task={task} busy={busy} onOpen={() => onOpenTask(task.id,Boolean(task.staged))} />)}
    </section>
    {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
  </RelaySheet>;
}
