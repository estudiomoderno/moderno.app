import { useEffect, useRef, useState, type ReactNode } from 'react'
import { FileImageIcon, MapPinIcon } from 'lucide-react'
import { Button } from '../vendor/reui/button'
import { Badge } from '../vendor/reui/badge'
import { ButtonGroup } from '../vendor/reui/button-group'
import { Frame, FramePanel, FrameHeader, FrameTitle } from '../vendor/reui/frame'
import { Input } from '../vendor/reui/input'
import { InputGroupInput } from '../vendor/reui/input-group'
import { Textarea } from '../vendor/reui/textarea'
import { Timeline, TimelineDate, TimelineItem, TimelineContent, TimelineHeader, TimelineIndicator, TimelineSeparator, TimelineTitle } from '../vendor/reui/timeline'
import { FileUploadCompact } from '../file-upload-compact'
import { Choice, choices, RoomChoice } from './controls'
import { EditableDetailRow } from './editable-detail-row'
import { downloadBlob } from './plan'
import { formattedDate, observationStatuses, purchaseStatuses, rooms, units, type Reference, type Visit, type Observation, type Purchase } from './model'

function Property({ label, value, display, inputType = 'text', options, room, onSave }: {
  label: string; value: string; display?: ReactNode; inputType?: string; options?: string[]; room?: boolean; onSave: (value: string) => Promise<boolean>
}) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(value)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  async function save() {
    if (saving) return
    if (!draft.trim() || (inputType === 'number' && (!Number.isFinite(Number(draft)) || Number(draft) <= 0))) {
      setError(inputType === 'number' ? 'La cantidad debe ser mayor que cero.' : 'Completa el campo.')
      return
    }
    setSaving(true)
    if (await onSave(draft.trim())) setEditing(false)
    setSaving(false)
  }
  return <>
    <EditableDetailRow label={label} display={display ?? <span className="min-w-0 wrap-break-word text-sm">{value}</span>}
      editing={editing} saving={saving} onEdit={() => { setDraft(value); setError(''); setEditing(true) }}
      onSave={save} onCancel={() => { setError(''); setEditing(false) }}
      renderEdit={active => room ? <RoomChoice rooms={options ?? (rooms.includes(value) ? rooms : [...rooms, value])} value={draft} onChange={setDraft} />
        : options ? <Choice label={label} value={draft} options={choices(options)} onChange={setDraft} className="w-full border-0 shadow-none" />
        : <InputGroupInput type={inputType} step={inputType === 'number' ? 'any' : undefined}
          aria-label={label} disabled={!active} value={draft} onChange={event => setDraft(event.target.value)}
          onKeyDown={event => {
            if (event.key === 'Enter') { event.preventDefault(); void save() }
            if (event.key === 'Escape') { event.stopPropagation(); setEditing(false) }
          }} />}
    />
    {error && <p role="alert" className="text-destructive px-4 text-xs">{error}</p>}
  </>
}

// ReUI Pro form-7 · shared Frame and reusable property rows in desktop and mobile.
export function PurchaseDetails({ item, reference, referenceCount, canPlace, onChange, onPlace, onAdd, onRemove, onLocate, onObservation, observations, onOpenObservation }: {
  item: Purchase; reference?: Reference; referenceCount: number; canPlace: boolean; onAdd: () => void; onChange: (patch: Partial<Purchase>) => Promise<boolean>; onPlace: () => void; onRemove: () => void;
  onLocate: () => void; onObservation: () => void; observations: Observation[]; onOpenObservation: (item: Observation) => void
}) {
  return <div className="grid gap-3">
    <Frame>
      <FrameHeader><FrameTitle>Propiedades de la compra</FrameTitle></FrameHeader>
      <FramePanel className="bg-card p-0! shadow-none!">
        <Property label="Producto" value={item.name} onSave={name => onChange({ name })} />
        <Property label="Estancia" room value={item.room} onSave={room => onChange({ room })} />
        <Property label="Cantidad" inputType="number" value={String(item.quantity)} onSave={quantity => onChange({ quantity: Number(quantity) })} />
        <Property label="Unidad" value={item.unit} options={units} onSave={unit => onChange({ unit })} />
        <Property label="Estado" value={item.status} display={<Badge variant="outline">{item.status}</Badge>} options={purchaseStatuses} onSave={status => onChange({ status })} />
        <Property label="Responsable" value={item.owner} onSave={owner => onChange({ owner })} />
        <Property label="Fecha" value={item.date} display={formattedDate(item.date)} inputType="date" onSave={date => onChange({ date })} />
      </FramePanel>
    </Frame>
    <div className="flex flex-wrap gap-2 px-2">
      {reference && <Button variant="outline" size="sm" onClick={onLocate}><MapPinIcon /> Ver en plano</Button>}
      <Button variant="outline" size="sm" disabled={!canPlace} onClick={onPlace}>{reference ? 'Mover referencia' : 'Colocar referencia'}</Button>
      {reference && <Button variant="outline" size="sm" disabled={!canPlace} onClick={onRemove}>Quitar referencia</Button>}
      {referenceCount > 0 && <Button variant="outline" size="sm" disabled={!canPlace} onClick={onAdd}>Añadir otra referencia</Button>}
    </div>
    <div className="grid gap-2 px-2">
      <h3 className="text-sm font-medium">Observaciones relacionadas</h3>
      {observations.map(entry => <Button key={entry.id} variant="outline" className="justify-start whitespace-normal" onClick={() => onOpenObservation(entry)}>{entry.name}</Button>)}
      <Button className="justify-self-start" size="sm" onClick={onObservation}>Registrar observación</Button>
    </div>
  </div>
}

export function Photo({ file, name }: { file: Blob; name: string }) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    const next = URL.createObjectURL(file)
    setUrl(next)
    return () => URL.revokeObjectURL(next)
  }, [file])
  return url ? <img src={url} alt={name} className="max-h-44 max-w-full rounded-lg border object-contain" /> : null
}

// ReUI Pro timeline-4 · original feed hierarchy, avatar indicator and attachment button group.
export function VisitTimeline({ entries, visit, onOpen }: { entries: Observation[]; visit: Visit; onOpen: (entry: Observation) => void }) {
  return <section className="w-full max-w-lg" aria-label="Historial de la visita">
    <Timeline defaultValue={0}>
      <TimelineItem step={0} className="group-data-[orientation=vertical]/timeline:ms-9 group-data-[orientation=vertical]/timeline:not-last:pb-6">
        <TimelineHeader className="flex min-w-0 items-start justify-between gap-2.5">
          <TimelineSeparator className="bg-border group-data-[orientation=vertical]/timeline:top-1 group-data-[orientation=vertical]/timeline:-left-7 group-data-[orientation=vertical]/timeline:h-[calc(100%-2.25rem)] group-data-[orientation=vertical]/timeline:translate-y-6" />
          <TimelineIndicator className="bg-background flex size-6 items-center justify-center rounded-full border group-data-[orientation=vertical]/timeline:-top-0.5 group-data-[orientation=vertical]/timeline:-left-7"><span className="bg-muted-foreground size-2 rounded-full" /></TimelineIndicator>
          <TimelineTitle className="min-w-0 text-sm leading-5">{visit.name}</TimelineTitle>
        </TimelineHeader>
        <TimelineContent className="flex min-w-0 flex-col items-start gap-2 pb-1"><TimelineDate>{formattedDate(visit.date)}</TimelineDate></TimelineContent>
      </TimelineItem>
      {entries.map((item, index) => <TimelineItem key={item.id} step={index + 1}
        className="group-data-[orientation=vertical]/timeline:ms-9 group-data-[orientation=vertical]/timeline:not-last:pb-6">
        <TimelineHeader className="flex min-w-0 items-start justify-between gap-2.5">
          <TimelineSeparator className="bg-border group-data-[orientation=vertical]/timeline:top-1 group-data-[orientation=vertical]/timeline:-left-7 group-data-[orientation=vertical]/timeline:h-[calc(100%-2.25rem)] group-data-[orientation=vertical]/timeline:translate-y-6" />
          <TimelineIndicator className="bg-background flex size-6 items-center justify-center rounded-full border group-data-[orientation=vertical]/timeline:-top-0.5 group-data-[orientation=vertical]/timeline:-left-7"><MapPinIcon className="size-3" /></TimelineIndicator>
          <TimelineTitle className="min-w-0 text-sm leading-5"><span className="font-medium">{item.name}</span></TimelineTitle>
        </TimelineHeader>
        <TimelineContent className="flex min-w-0 flex-col items-start gap-2 pb-1">
          <TimelineDate>{formattedDate(item.date)}</TimelineDate>
          <Badge variant="outline">{item.status}</Badge>
          <p className="text-muted-foreground max-w-[60ch] text-sm leading-5 wrap-break-word">{item.text}</p>
          {item.photo && <ButtonGroup className="max-w-full">
            <Button type="button" variant="outline" size="sm" onClick={() => onOpen(item)} className="min-w-0 shrink justify-start gap-2 px-2.5"><FileImageIcon className="size-3.5" /><span className="min-w-0 truncate">{item.photo.name}</span></Button>
            <Button type="button" variant="outline" size="sm" onClick={() => downloadBlob(item.photo!.file, item.photo!.name)}>Descargar</Button>
          </ButtonGroup>}
          <Button type="button" size="sm" variant="outline" onClick={() => onOpen(item)}>{item.anchor ? 'Localizar observación' : 'Abrir observación'}</Button>
        </TimelineContent>
      </TimelineItem>)}
    </Timeline>
  </section>
}

export function ObservationForm({ initial, purchases, visits, tasks, onSave, onLocate, allowMove, allowPlacement }: {
  initial: Observation; purchases: Purchase[]; visits: Visit[]; tasks: { id: string; name: string }[]; onSave: (entry: Observation, place: boolean) => Promise<boolean>;
  onLocate?: () => void; allowMove?: boolean; allowPlacement?: boolean
}) {
  const [entry, setEntry] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [loadingPhoto, setLoadingPhoto] = useState(false)
  const [photoInput, resetPhotoInput] = useState(0)
  const photoRequest = useRef(0)
  const [error, setError] = useState('')
  const patch = (change: Partial<Observation>) => { setEntry(value => ({ ...value, ...change })); setError('') }
  async function save(place: boolean) {
    if (busy) return
    if (!entry.name.trim() || !entry.text.trim() || !entry.visitId) {
      setError('Completa la visita, el nombre y la observación.')
      return
    }
    setBusy(true)
    await onSave({ ...entry, name: entry.name.trim(), text: entry.text.trim() }, place)
    setBusy(false)
  }
  async function photo(file?: File) {
    const request = ++photoRequest.current
    if (!file) {
      setLoadingPhoto(false)
      patch({ photo: undefined })
      return
    }
    setLoadingPhoto(true)
    try {
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('Usa una foto JPEG, PNG o WebP.')
      const bitmap = await createImageBitmap(file)
      bitmap.close()
      if (request === photoRequest.current) patch({ photo: { file, name: file.name } })
    } catch (cause) {
      if (request === photoRequest.current) setError(cause instanceof Error ? cause.message : 'No se pudo abrir la foto.')
    } finally { if (request === photoRequest.current) setLoadingPhoto(false) }
  }
  return <form className="grid min-w-0 gap-3 px-2 pt-2" onSubmit={event => { event.preventDefault(); void save(!initial.anchor && Boolean(allowPlacement)) }}>
    <div className="grid gap-1 text-sm"><span>Visita</span><Choice label="Visita" value={entry.visitId} options={visits.map(visit => ({ value: visit.id, label: visit.name }))} onChange={visitId => patch({ visitId })} className="w-full" /></div>
    <label className="grid gap-1 text-sm">Nombre<Input value={entry.name} onChange={event => patch({ name: event.target.value })} required /></label>
    <label className="grid gap-1 text-sm">Observación<Textarea value={entry.text} onChange={event => patch({ text: event.target.value })} required rows={3} /></label>
    <div className="grid grid-cols-2 gap-3">
      <div className="grid min-w-0 gap-1 text-sm"><span>Estancia</span><RoomChoice rooms={rooms} value={entry.room} onChange={room => patch({ room })} /></div>
      <div className="grid min-w-0 gap-1 text-sm"><span>Estado</span><Choice label="Estado" value={entry.status} options={choices(observationStatuses)} onChange={status => patch({ status })} className="w-full" /></div>
      <label className="grid min-w-0 gap-1 text-sm">Responsable<Input value={entry.owner} onChange={event => patch({ owner: event.target.value })} /></label>
      <label className="grid min-w-0 gap-1 text-sm">Fecha<Input type="date" value={entry.date} onChange={event => patch({ date: event.target.value })} required /></label>
    </div>
    <div className="grid gap-1 text-sm"><span>Producto relacionado</span><Choice label="Producto relacionado" value={entry.purchaseId} options={[{ value: '', label: 'Sin producto' }, ...purchases.map(item => ({ value: item.id, label: item.name }))]} onChange={purchaseId => patch({ purchaseId })} className="w-full" /></div>
    <div className="grid gap-1 text-sm"><span>Tarea relacionada</span><Choice label="Tarea relacionada" value={entry.taskId} options={[{ value: '', label: 'Sin tarea' }, ...tasks.map(task => ({ value: task.id, label: task.name }))]} onChange={taskId => patch({ taskId })} className="w-full" /></div>
    <div className="grid gap-2">
      {entry.photo && <div className="grid gap-1 justify-items-start"><Photo file={entry.photo.file} name={entry.photo.name} /><Button type="button" size="sm" variant="outline" onClick={() => { void photo(); resetPhotoInput(value => value + 1) }}>Quitar foto</Button></div>}
      <FileUploadCompact key={photoInput} accept="image/jpeg,image/png,image/webp" multiple={false} maxFiles={1} maxSize={8 * 1024 * 1024}
        buttonLabel={entry.photo ? 'Cambiar foto' : 'Añadir foto'} emptyLabel="Suelta una foto aquí" showCount={false}
        onFilesChange={files => { void photo(files[0]?.file instanceof File ? files[0].file : undefined) }} />
    </div>
    {error && <p role="alert" className="text-destructive text-sm">{error}</p>}
    <div className="flex flex-wrap items-center gap-2">
      <Button type="submit" disabled={busy || loadingPhoto}>{initial.anchor || !allowPlacement ? 'Guardar observación' : 'Guardar y colocar'}</Button>
      {onLocate && <Button type="button" variant="outline" onClick={onLocate}>Localizar</Button>}
      {allowMove && <Button type="button" variant="outline" disabled={busy || loadingPhoto} onClick={() => { void save(true) }}>Mover referencia</Button>}
    </div>
  </form>
}
