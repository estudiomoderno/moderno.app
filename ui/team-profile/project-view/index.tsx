import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { ArrowDownToLineIcon, ChevronLeftIcon, ChevronRightIcon, FileTextIcon, MapPinIcon } from 'lucide-react'
import { Button } from '../vendor/reui/button'
import { ButtonGroup } from '../vendor/reui/button-group'
import { Badge } from '../vendor/reui/badge'
import { Input } from '../vendor/reui/input'
import { TooltipProvider } from '../vendor/reui/tooltip'
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '../vendor/reui/alert-dialog'
import { FileUploadCompact } from '../file-upload-compact'
import { PlanCanvas, fitCamera, type Marker, type Tool } from './canvas'
import { Choice, choices, Dock, IconButton, planIcon, projectIcon, ProjectActions, type DockKey } from './controls'
import { ContextPanel, Layers } from './context-panel'
import { PurchaseDetails, ObservationForm, VisitTimeline } from './details'
import { initialPurchaseFilters, PurchaseList } from './purchase-list'
import { NativePane } from './native-pane'
import { ProjectTabs } from './project-tabs'
import { mergeNative, nativeSnapshot } from './native-model'
import { example, floors, formattedDate, recoverTrial, saveTrial, today, references, initialLocks, exampleArea, frameKey, tasks, projectScope, type DemoProject, type Area, type Anchor, type NativeSnapshot, type Observation, type Plan, type Purchase, type Trial } from './model'
import { downloadBlob, validatePlan, type CadLayer } from './plan'

type Panel = 'plans' | 'purchases' | 'purchase' | 'visits' | 'visit' | 'newVisit' | 'observation' | 'layers' | 'annotationList' | 'annotation' | 'upload' | 'task'
type Placement = { kind: 'purchase'; id: string; referenceId?: string } | { kind: 'observation'; entry: Observation } | { kind: 'task' | 'annotation'; id: string }
const panelTitles: Record<Panel, string> = {
  plans: 'Documentos del plano', purchases: 'Compras', purchase: 'Ficha de compra',
  visits: 'Visitas de obra', visit: 'Historial de la visita', newVisit: 'Nueva visita',
  observation: 'Observación de obra', layers: 'Capas', annotationList: 'Anotaciones', annotation: 'Anotación del plano', upload: 'Cargar plano de prueba', task: 'Ficha de tarea',
}
const parentPanel: Partial<Record<Panel, Panel>> = { purchase: 'purchases', visit: 'visits', newVisit: 'visits', observation: 'visit', annotation: 'annotationList', upload: 'plans' }

function UploadPlan({ onUpload }: { onUpload: (plan: Plan) => Promise<boolean> }) {
  const [floor, setFloor] = useState(floors[0])
  const [file, setFile] = useState<File>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit() {
    if (!file || busy) return
    setBusy(true)
    setError('')
    try { await onUpload(await validatePlan(file, floor)) }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'No se pudo abrir el documento.') }
    finally { setBusy(false) }
  }
  return <form className="grid gap-3 p-2" onSubmit={event => { event.preventDefault(); void submit() }}>
    <p className="text-muted-foreground text-sm">Usa un PDF o DXF ASCII 2D ficticio de hasta 50 MB. El original y sus referencias se guardan por separado en este navegador.</p>
    <div className="grid gap-1 text-sm"><span>Planta del documento</span><Choice label="Planta del documento" value={floor} options={choices(floors)} onChange={setFloor} className="w-full" /></div>
    <FileUploadCompact accept=".pdf,.dxf,application/pdf" multiple={false} maxFiles={1} maxSize={50 * 1024 * 1024}
      buttonLabel="Elegir archivo" emptyLabel="Suelta el plano aquí" showCount={false}
      onFilesChange={files => { setFile(files[0]?.file instanceof File ? files[0].file : undefined); setError('') }} />
    {error && <p role="alert" className="text-destructive text-sm">{error}</p>}
    <Button className="justify-self-start" disabled={!file || busy} type="submit">{busy ? 'Comprobando documento…' : 'Abrir plano'}</Button>
  </form>
}

function VisitForm({ onSave }: { onSave: (name: string, date: string) => Promise<boolean> }) {
  const [name, setName] = useState('')
  const [date, setDate] = useState(today)
  const [busy, setBusy] = useState(false)
  return <form className="grid gap-3 p-2" onSubmit={async event => {
    event.preventDefault()
    if (!name.trim() || !date || busy) return
    setBusy(true)
    await onSave(name.trim(), date)
    setBusy(false)
  }}>
    <label className="grid gap-1 text-sm">Nombre de la visita<Input autoFocus required value={name} onChange={event => setName(event.target.value)} /></label>
    <label className="grid gap-1 text-sm">Fecha de visita<Input type="date" required value={date} onChange={event => setDate(event.target.value)} /></label>
    <Button className="justify-self-start" type="submit" disabled={!name.trim() || !date || busy}>Crear visita</Button>
  </form>
}

function ProjectView({ scope, project, active, header, dark, onTheme }: {
  scope: string; project: DemoProject; active: boolean; header: HTMLElement | null; dark: boolean; onTheme: () => void
}) {
  const [data, setData] = useState<Trial>()
  const [panel, setPanel] = useState<Panel>()
  const [selected, setSelected] = useState<string>()
  const [selectedRef, setSelectedRef] = useState<string>()
  const [cadLayers, setCadLayers] = useState<CadLayer[]>([])
  const [nativeTab, setNativeTab] = useState<{ key: DockKey; title: string; data: NativeSnapshot; roomId?: number }>()
  const [pendingSaves, setPendingSaves] = useState(0)
  const [hasSaved, setHasSaved] = useState(false)
  const [purchaseFilters, setPurchaseFilters] = useState(initialPurchaseFilters)
  const [viewport, setViewport] = useState<HTMLElement | null>(null)

  const [visitId, setVisitId] = useState('visita-inicial')
  const [observation, setObservation] = useState<Observation>()
  const [placement, setPlacement] = useState<Placement>()
  const [camera, setCamera] = useState(fitCamera)
  const [tool, setTool] = useState<Tool>('select')
  const [pages, setPages] = useState(0)
  const [mobile, setMobile] = useState(() => matchMedia('(max-width: 699px)').matches)
  const [resetting, setResetting] = useState(false)
  const [resetBusy, setResetBusy] = useState(false)
  const [feedback, setFeedback] = useState({ text: '', error: false })
  const savingPlacement = useRef(false)
  const shell = useRef<HTMLDivElement>(null)

  useEffect(() => {
    recoverTrial(scope, project).then(setData).catch(() => setFeedback({ text: 'No se pudo leer el almacenamiento de la prueba. Comprueba los permisos de almacenamiento del navegador y vuelve a cargar.', error: true }))
    const media = matchMedia('(max-width: 699px)')
    const update = () => setMobile(media.matches)
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [scope, project])
  useEffect(() => {
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || mobile || resetting) return
      if (panel) setPanel(undefined)
      else if (tool === 'place' || tool === 'crop') {
        if (placement?.kind === 'observation') {
          setObservation(placement.entry)
          setPanel('observation')
        }
        setPlacement(undefined)
        setTool('select')
      }
    }
    shell.current?.addEventListener('keydown', onEscape)
    const node = shell.current
    return () => node?.removeEventListener('keydown', onEscape)
  }, [panel, tool, mobile, resetting, placement, data !== undefined])

  async function persist(update: (value: Trial) => Trial, message = '') {
    setPendingSaves(value => value + 1)
    try {
      setData(await saveTrial(scope, project, update))
      setFeedback({ text: message, error: false })
      setHasSaved(true)
      return true
    } catch {
      setFeedback({ text: 'No se pudo guardar en este navegador. Comprueba el espacio disponible y vuelve a intentarlo.', error: true })
      return false
    } finally { setPendingSaves(value => value - 1) }
  }

  if (!data) return <div className="grid h-full place-items-center px-6 text-center"><p role={feedback.error ? 'alert' : 'status'}>{feedback.text || 'Abriendo Vista proyecto…'}</p></div>
  const plan = data.documents.find(record => record.id === data.documentId)
  const floor = plan?.floor || floors[Math.min(data.page - 1, floors.length - 1)]
  const locks = { ...initialLocks, ...data.locked }
  const cropId = frameKey(data.documentId, data.page)
  const crop = data.crops?.[cropId]
  const area = crop?.full ? undefined : crop?.area ?? (plan?.id === 'casa-lirio' ? exampleArea : undefined)
  const purchase = data.purchases.find(record => 'purchase:' + record.id === selected)
  const purchaseRefs = purchase ? references(purchase) : []
  const currentRef = purchaseRefs.find(item => item.id === selectedRef) ?? purchaseRefs.find(item => item.documentId === data.documentId && item.page === data.page) ?? purchaseRefs[0]
  const visit = data.visits.find(record => record.id === visitId) ?? data.visits[0]
  const annotation = data.annotations.find(record => 'annotation:' + record.id === selected)
  const projectTasks = data.native?.project.tasks.map(item => ({ id: String(item.id), name: item.title, status: item.col }))
    ?? tasks.map(item => ({ ...item, status: 'pend' }))
  const task = projectTasks.find(item => 'task:' + item.id === selected)
  const taskAnchors = data.taskAnchors ?? example(project).taskAnchors!
  const markers: Marker[] = [
    ...(data.layers.purchases ? data.purchases.flatMap(item => references(item).map(ref => ({
      key: 'purchase:' + item.id + ':' + ref.id, group: 'purchase:' + item.id,
      label: item.name, anchor: ref, icon: projectIcon('Compras'),
    }))) : []),
    ...(data.layers.tasks !== false ? projectTasks.flatMap(item => taskAnchors[item.id] ? [{
      key: 'task:' + item.id, label: item.name, anchor: taskAnchors[item.id], icon: projectIcon('Tareas'),
    }] : []) : []),
    ...(data.layers.visits ? data.observations.flatMap(item => item.anchor ? [{ key: 'observation:' + item.id, label: item.name, anchor: item.anchor, icon: planIcon('Comentar') }] : []) : []),
    ...(data.layers.annotations ? data.annotations.map(item => ({ key: 'annotation:' + item.id, label: item.name, anchor: item.anchor, icon: planIcon('Texto') })) : []),
  ]
  const cadHidden = data.cadHidden?.[data.documentId] ?? []

  function openNative(key: DockKey, title: string, room?: Purchase) {
    if (nativeTab) return
    const snapshot = nativeSnapshot(data!, project)
    const roomId = room && snapshot.project.rooms.find(item => item.name === room.room)?.id
    setNativeTab({ key, title, roomId, data: snapshot })
  }
  function projectTool(key: DockKey, title: string) {
    if (nativeTab) return
    if (key === 'listas') show('purchases')
    else if (key === 'planos') show('plans')
    else if (key === 'diario') show('visits')
    else openNative(key, key === 'ai' ? 'Secretario' : title)
  }
  function setArea(next?: Area) {
    void persist(current => ({
      ...current, crops: { ...current.crops, [cropId]: { area: next ?? crop?.area ?? exampleArea, full: !next } },
    })).then(saved => { if (saved) { setTool('select'); setCamera(fitCamera) } })
  }
  function show(view: Panel) {
    setPanel(current => current === view ? undefined : view)
  }
  async function openDocument(documentId: string, page = 1, focus?: Anchor, layer?: keyof Trial['layers']) {
    const changed = documentId !== data!.documentId || page !== data!.page
    const key = frameKey(documentId, page)
    const targetCrop = data!.crops?.[key]
    const targetArea = targetCrop?.full ? undefined : targetCrop?.area ?? (documentId === 'casa-lirio' ? exampleArea : undefined)
    const outside = Boolean(focus && targetArea && (focus.x < targetArea.x || focus.y < targetArea.y || focus.x > targetArea.x + targetArea.width || focus.y > targetArea.y + targetArea.height))
    if (changed || (layer && data!.layers[layer] === false) || outside) {
      const ok = await persist(current => ({
        ...current, documentId, page,
        layers: layer ? { ...current.layers, [layer]: true } : current.layers,
        crops: outside && targetArea ? {...current.crops, [key]: { area: targetArea, full: true }} : current.crops,
      }))
      if (!ok) return
      if (documentId !== data!.documentId) setPages(0)
    }
    const fit = outside ? undefined : targetArea
    if (focus) setCamera(value => ({ ...value, x: focus.x - (fit ? fit.x + fit.width / 2 - .5 : 0), y: focus.y - (fit ? fit.y + fit.height / 2 - .5 : 0) }))
    else if (changed) setCamera(fitCamera)
  }
  function locate(anchor: Anchor, layer: keyof Trial['layers']) {
    void openDocument(anchor.documentId, anchor.page, anchor, layer)
  }
  function selectPurchase(item: Purchase, ref?: string) {
    setSelected('purchase:' + item.id)
    setSelectedRef(ref)
    setTool('select')
  }
  function locatePurchase(item: Purchase) {
    const refs = references(item)
    const ref = refs.find(entry => entry.documentId === data!.documentId && entry.page === data!.page) ?? refs[0]
    selectPurchase(item, ref?.id)
    if (ref) locate(ref, 'purchases')
    if (mobile) setPanel(undefined)
  }
  function openObservation(item: Observation, locateOnOpen = true) {
    setObservation(item)
    setVisitId(item.visitId)
    setSelected('observation:' + item.id)
    setPanel('observation')
    setTool('select')
    if (locateOnOpen && item.anchor) locate(item.anchor, 'visits')
  }
  function openMarker(key: string) {
    const item = data!.observations.find(record => 'observation:' + record.id === key)
    if (item) { openObservation(item, false); return }
    const product = data!.purchases.find(record => key.startsWith('purchase:' + record.id + ':'))
    if (product) {
      selectPurchase(product, key.slice(('purchase:' + product.id + ':').length))
      setPanel('purchase')
      return
    }
    setSelected(key)
    setPanel(key.startsWith('task:') ? 'task' : 'annotation')
  }
  function newObservation(linked?: Purchase) {
    setObservation({
      id: crypto.randomUUID(), visitId: visit.id, name: '', text: '', room: linked?.room ?? 'Vestíbulo',
      status: 'Abierta', owner: linked?.owner ?? '', date: today(), purchaseId: linked?.id ?? '', taskId: '',
    })
    setPanel('observation')
  }

  function beginPlacement(target: Placement) {
    const layer = target.kind === 'purchase' ? 'purchases' : target.kind === 'observation' ? 'visits' : target.kind === 'task' ? 'tasks' : 'annotations'
    if (!plan || locks[layer]) return
    setPlacement(target)
    setTool('place')
    setPanel(undefined)
  }
  async function placeAt(anchor: Anchor) {
    if (savingPlacement.current) return
    const target = placement ?? (purchase && { kind: 'purchase' as const, id: purchase.id })
    if (!target) return
    savingPlacement.current = true
    try {
      if (target.kind === 'purchase') {
        const ref = { ...anchor, id: target.referenceId ?? crypto.randomUUID() }
        if (await persist(current => ({
          ...current, layers: { ...current.layers, purchases: true },
          purchases: current.purchases.map(item => item.id === target.id ? {
            ...item, anchor: undefined, references: [...references(item).filter(entry => entry.id !== ref.id), ref],
          } : item),
        }), 'Referencia guardada.')) { setSelected('purchase:' + target.id); setSelectedRef(ref.id) }
        else return
      } else if (target.kind === 'observation') {
        const updated = { ...target.entry, anchor }
        if (!await persist(current => ({
          ...upsertObservation(current, updated), layers: { ...current.layers, visits: true },
        }), 'Observación guardada.')) return
        setObservation(updated)
        setSelected('observation:' + updated.id)
      } else if (target.kind === 'task') {
        if (!await persist(current => ({ ...current, layers: { ...current.layers, tasks: true },
          taskAnchors: { ...(current.taskAnchors ?? taskAnchors), [target.id]: anchor } }), 'Referencia guardada.')) return
      } else {
        if (!await persist(current => ({ ...current, layers: { ...current.layers, annotations: true },
          annotations: current.annotations.map(item => item.id === target.id ? { ...item, anchor } : item) }), 'Referencia guardada.')) return
      }
      setTool('select')
      setPlacement(undefined)
    } finally { savingPlacement.current = false }
  }
  function changeTool(next: Tool) {
    if (next === 'place' && purchase) { beginPlacement({ kind: 'purchase', id: purchase.id, referenceId: currentRef?.id }); return }
    if (next !== 'place') {
      if (tool === 'place' && placement?.kind === 'observation') {
        setObservation(placement.entry)
        setPanel('observation')
      }
      setPlacement(undefined)
      setTool(next)
    }
  }
  function zoom(factor: number) {
    setCamera(value => ({ ...value, zoom: Math.min(5, Math.max(.5, value.zoom * factor)) }))
  }
  function currentPanel(): ReactNode {
    switch (panel) {
      case 'layers':
        return <Layers values={data!.layers} locked={locks} grid={Boolean(data!.grid)} cad={cadLayers} hidden={cadHidden}
          onGrid={grid => { void persist(current => ({ ...current, grid })) }}
          onChange={(id, checked) => { void persist(current => ({ ...current, layers: { ...current.layers, [id]: checked } })) }}
          onLock={(id, checked) => { void persist(current => ({ ...current, locked: { ...initialLocks, ...current.locked, [id]: checked } })) }}
          onCadChange={(id, checked) => { void persist(current => ({
            ...current, cadHidden: { ...current.cadHidden, [data!.documentId]: checked ? cadHidden.filter(value => value !== id) : [...cadHidden, id] },
          })) }} />
      case 'purchases':
        return <PurchaseList purchases={data!.purchases} selected={purchase?.id} filters={purchaseFilters} onFilters={setPurchaseFilters} onSelect={item => selectPurchase(item)}
          onOpen={item => { selectPurchase(item); setPanel('purchase') }}
          onLocate={locatePurchase} onFull={() => openNative('listas', 'Lista completa de compras', purchase)} />
      case 'purchase':
        return purchase && <PurchaseDetails key={purchase.id} item={purchase} canPlace={Boolean(plan && !locks.purchases)}
          reference={currentRef} referenceCount={purchaseRefs.length}
          onChange={patch => persist(current => ({ ...current, purchases: current.purchases.map(item => item.id === purchase.id ? { ...item, ...patch } : item) }), 'Compra guardada.')}
          onLocate={() => { if (currentRef) locate(currentRef, 'purchases'); if (mobile) setPanel(undefined) }}
          onPlace={() => beginPlacement({ kind: 'purchase', id: purchase.id, referenceId: currentRef?.id })}
          onAdd={() => beginPlacement({ kind: 'purchase', id: purchase.id })}
          onRemove={() => { void persist(current => ({
            ...current, purchases: current.purchases.map(item => item.id === purchase.id ? {
              ...item, anchor: undefined, references: references(item).filter(ref => ref.id !== currentRef?.id),
            } : item),
          }), 'Referencia quitada. La compra se conserva.') }}
          observations={data!.observations.filter(item => item.purchaseId === purchase.id)}
          onObservation={() => newObservation(purchase)} onOpenObservation={item => openObservation(item)} />
      case 'task':
        return task && <div className="grid gap-3 p-2">
          <h3 className="font-medium">{task.name}</h3>
          <Badge variant="outline" className="justify-self-start">{({ pend: 'Pendiente', prog: 'En progreso', rev: 'En revisión', done: 'Lista' } as Record<string, string>)[task.status] ?? task.status}</Badge>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => openNative('tareas', 'Tareas')}>Abrir tablero de tareas</Button>
            <Button size="sm" variant="outline" disabled={!plan || locks.tasks} onClick={() => beginPlacement({ kind: 'task', id: task.id })}>Mover referencia</Button>
          </div>
        </div>
      case 'visits':
        return <div className="grid gap-2 p-2">
          <div className="flex flex-wrap gap-2"><Button size="sm" onClick={() => setPanel('newVisit')}>Iniciar visita</Button><Button size="sm" variant="outline" onClick={() => openNative('diario', 'Diario de obra')}>Abrir diario completo</Button></div>
          {[...data!.visits].sort((a, b) => b.date.localeCompare(a.date)).map(item =>
            <Button key={item.id} variant="outline" className="h-auto min-h-10 justify-between gap-2 whitespace-normal text-left" onClick={() => { setVisitId(item.id); setPanel('visit') }}>
              <span>{item.name}</span><span className="text-muted-foreground shrink-0 text-xs">{formattedDate(item.date)}</span>
            </Button>)}
        </div>
      case 'newVisit':
        return <VisitForm onSave={async (name, date) => {
          const id = crypto.randomUUID()
          const next = { id, name, date, documentId: data!.documentId, page: data!.page }
          const saved = await persist(current => ({ ...current, visits: [...current.visits, next] }), 'Visita guardada.')
          if (saved) { setVisitId(id); setPanel('visit') }
          return saved
        }} />
      case 'visit':
        return <div className="grid gap-4 p-2">
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => newObservation()}>Registrar observación</Button>
            <Button size="sm" variant="outline" onClick={() => { void openDocument(visit.documentId, visit.page); if (mobile) setPanel(undefined) }}><MapPinIcon /> Abrir plano de la visita</Button>
          </div>
          <p className="text-muted-foreground text-xs">{data!.documents.find(item => item.id === visit.documentId)?.name} · Página {visit.page}</p>
          <VisitTimeline visit={visit} entries={data!.observations.filter(item => item.visitId === visit.id).sort((a, b) => a.date.localeCompare(b.date))} onOpen={item => openObservation(item)} />
        </div>
      case 'observation':
        return observation && <ObservationForm key={observation.id} initial={observation} visits={data!.visits} purchases={data!.purchases} tasks={projectTasks}
          onSave={async (entry, place) => {
            if (place && plan && !locks.visits) { beginPlacement({ kind: 'observation', entry }); return true }
            const saved = await persist(current => upsertObservation(current, entry), 'Observación guardada.')
            if (saved) { setObservation(entry); setVisitId(entry.visitId) }
            return saved
          }}
          onLocate={observation.anchor ? () => { locate(observation.anchor!, 'visits'); if (mobile) setPanel(undefined) } : undefined}
          allowMove={Boolean(observation.anchor && !locks.visits && plan)}
          allowPlacement={Boolean(!locks.visits && plan)}
        />
      case 'annotationList':
        return <div className="grid gap-2 p-2">{data!.annotations.map(item =>
          <Button key={item.id} variant="outline" className="justify-start" onClick={() => { setSelected('annotation:' + item.id); locate(item.anchor, 'annotations'); setPanel('annotation') }}>{item.name}</Button>)}</div>
      case 'annotation':
        return annotation && <div className="grid gap-3 p-2">
          <h3 className="font-medium">{annotation.name}</h3><p className="text-muted-foreground text-sm">{annotation.text}</p>
          <Button variant="outline" size="sm" className="justify-self-start" onClick={() => { locate(annotation.anchor, 'annotations'); if (mobile) setPanel(undefined) }}>Localizar en el plano</Button>
          <Button size="sm" variant="outline" className="justify-self-start" disabled={!plan || locks.annotations} onClick={() => beginPlacement({ kind: 'annotation', id: annotation.id })}>Mover referencia</Button>
        </div>
      case 'upload':
        return <UploadPlan onUpload={async next => {
          const saved = await persist(current => ({ ...current, documents: [...current.documents, next], documentId: next.id, page: 1 }), 'Plano original guardado.')
          if (saved) { setPages(0); setCamera(fitCamera); setPanel(undefined) }
          return saved
        }} />
      case 'plans':
        return <div className="grid gap-2 p-2">
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => setPanel('upload')}>Cargar plano de prueba</Button>
            {plan?.format === 'PDF' && <>
              <Button size="sm" variant="outline" onClick={() => { setTool('crop'); setPanel(undefined) }}>Definir área de trabajo</Button>
              {area && <Button size="sm" variant="outline" onClick={() => setArea()}>Ver documento completo</Button>}
              {crop?.full && <Button size="sm" variant="outline" onClick={() => setArea(crop.area)}>Volver al área de trabajo</Button>}
            </>}
            <Button size="sm" variant="outline" onClick={() => show('annotationList')}>Anotaciones</Button>
          </div>
          {data!.documents.map(item => <div key={item.id} className="flex min-w-0 items-center gap-1 rounded-lg border p-1">
            <Button variant="ghost" className="min-w-0 flex-1 justify-start" onClick={() => { void openDocument(item.id); if (mobile) setPanel(undefined) }}><FileTextIcon /> <span className="min-w-0 truncate">{item.name}</span></Button>
            <IconButton label={'Descargar original · ' + item.name} onClick={() => {
              if (item.file) downloadBlob(item.file, item.name)
              else {
                const link = document.createElement('a')
                link.href = '/brand/vista-proyecto/example.pdf'
                link.download = item.name
                link.click()
              }
            }}><ArrowDownToLineIcon /></IconButton>
          </div>)}
        </div>
      default: return null
    }
  }

  const documentsBySeries = new Map<string, Plan>()
  for (const document of data.documents) {
    const series = document.series ?? document.id
    if (!documentsBySeries.has(series)) documentsBySeries.set(series, document)
  }
  const allDocuments = [{ value: '', label: 'Sin plano' }, ...[...documentsBySeries].map(([value, item]) => ({ value, label: item.name }))]
  const revisions = plan?.series ? data.documents.filter(item => item.series === plan.series) : []
  const floorOptions = choices(plan?.floor ? [plan.floor] : floors)
  const pagination = plan && pages > 1 ? {
    page: data.page, count: pages, onPage: (page: number) => { void openDocument(plan.id, page) },
  } : undefined
  const saveStatus = pendingSaves ? 'Guardando…' : feedback.error ? 'Error al guardar' : hasSaved ? 'Guardado en este navegador' : 'Prueba local'
  return <div ref={shell} className="pv-shell">
    {/* ReUI Pro whiteboard-1 board-toolbar · compact header and grouped document actions. */}
    {header && createPortal(<>
      <div className="pv-document-bar" aria-label="Documento y revisión">
        {plan && <Choice label="Planta" value={floor} options={floorOptions} className="pv-floor-picker"
          onChange={value => { if (!plan.floor) void openDocument(plan.id, floors.indexOf(value) + 1) }} />}
        <Choice label="Documento" value={plan?.series ?? data.documentId} options={allDocuments} className="pv-document-picker"
          onChange={id => { void openDocument(documentsBySeries.get(id)?.id ?? '') }} />
        {revisions.length > 1 ? <Choice label="Revisión" value={data.documentId} options={revisions.map(item => ({ value: item.id, label: item.revision }))}
          className="pv-revision-picker" onChange={id => { void openDocument(id, data.page) }} />
          : plan && <Badge variant="outline" aria-label={'Revisión ' + plan.revision}>{plan.revision}</Badge>}
        {pagination && !mobile && <ButtonGroup className="items-center" aria-label="Páginas del plano">
          <IconButton label="Página anterior" onClick={() => pagination.onPage(data.page - 1)} disabled={data.page <= 1}><ChevronLeftIcon /></IconButton>
          <span className="px-1 text-xs tabular-nums" aria-label={'Página ' + data.page + ' de ' + pages}>{data.page}/{pages}</span>
          <IconButton label="Página siguiente" onClick={() => pagination.onPage(data.page + 1)} disabled={data.page >= pages}><ChevronRightIcon /></IconButton>
        </ButtonGroup>}
      </div>
      <span className="pv-save text-muted-foreground text-xs" role="status" title={saveStatus}><span>{saveStatus}</span></span>
      <ProjectActions dark={dark} onTheme={onTheme} onUpload={() => show('upload')} onReset={() => setResetting(true)}
        pages={mobile ? pagination : undefined} nativeOpen={Boolean(nativeTab)} />
    </>, header)}
    <main ref={setViewport} className="pv-viewport" aria-label="Área de trabajo">
      {plan ? <PlanCanvas key={plan.id} plan={plan} page={data.page} camera={camera} tool={tool} markers={markers} selected={selected} mobile={mobile}
        area={area} grid={data.grid} baseVisible={data.layers.base !== false} baseLocked={locks.base} cadHidden={cadHidden} onCadLayers={setCadLayers}
        onCamera={setCamera} onPages={setPages} onMarker={openMarker} onPlace={anchor => { void placeAt(anchor) }} onCrop={setArea} />
        : <div className="absolute inset-0 grid place-items-center">
          <Button variant="outline" onClick={() => show('upload')}>Cargar un plano</Button>
        </div>}
      {(tool === 'place' || tool === 'crop') && <div className="bg-background absolute inset-x-3 bottom-3 z-10 mx-auto flex w-fit max-w-[calc(100%-1.5rem)] items-center gap-2 rounded-lg border p-2 text-xs">
        {tool === 'place' ? 'Pulsa en el plano para fijar la referencia.' : 'Marca dos esquinas opuestas del área de trabajo.'}
        <Button size="sm" variant="outline" onClick={() => changeTool('select')}>Cancelar</Button>
      </div>}
      {feedback.text && !(feedback.error && panel) && <div role={feedback.error ? 'alert' : 'status'} className={feedback.error ? 'pv-feedback bg-background rounded-lg border p-2 text-xs' : 'sr-only'}>{feedback.text}</div>}
      {panel && (!nativeTab || !mobile) && <ContextPanel title={panelTitles[panel]} mobile={mobile} active={active} container={viewport}
        wide={panel === 'purchases'} onClose={() => setPanel(undefined)}
        onBack={parentPanel[panel] ? () => setPanel(parentPanel[panel]) : undefined}>
        {feedback.error && <p role="alert" className="text-destructive px-2 py-1 text-sm">{feedback.text}</p>}
        {currentPanel()}
      </ContextPanel>}
      {nativeTab && <NativePane key={nativeTab.key} title={nativeTab.title} tab={nativeTab.key} data={nativeTab.data} roomId={nativeTab.roomId}
        onEdit={snapshot => persist(current => mergeNative(current, snapshot))}
        onClose={() => setNativeTab(undefined)} />}
    </main>
    <div inert={Boolean(nativeTab)}>
      <Dock tool={tool} placementAvailable={Boolean(plan && ((purchase && !locks.purchases) || placement))} zoom={camera.zoom} active={panel} nativeActive={nativeTab?.key}
        onTool={changeTool} onZoom={zoom} onFit={() => setCamera(fitCamera)} onOpen={show} onProject={projectTool} />
    </div>
    <AlertDialog open={resetting} onOpenChange={open => { if (!resetBusy) setResetting(open) }}>
      <AlertDialogContent className="max-w-[calc(100%-2rem)] sm:max-w-sm">
        <AlertDialogHeader>
          <AlertDialogTitle>¿Restablecer la prueba?</AlertDialogTitle>
          <AlertDialogDescription>Se recuperará el plano de ejemplo. Se quitarán de este navegador los planos, fotos y cambios que hayas añadido a Vista proyecto.</AlertDialogDescription>
          {feedback.error && <p role="alert" className="text-destructive text-sm">{feedback.text}</p>}
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={resetBusy}>Cancelar</AlertDialogCancel>
          <Button disabled={resetBusy} onClick={async () => {
            setResetBusy(true)
            const saved = await persist(() => example(project), 'Prueba restablecida.')
            setResetBusy(false)
            if (!saved) return
            setPanel(undefined); setSelected(undefined); setPlacement(undefined); setObservation(undefined)
            setVisitId('visita-inicial'); setCamera(fitCamera); setTool('select'); setPurchaseFilters(initialPurchaseFilters); setResetting(false)
          }}>Restablecer prueba</Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
}

function ProjectWorkspace({ scope }: { scope: string }) {
  const [dark, setDark] = useState(() => matchMedia('(prefers-color-scheme: dark)').matches)
  useEffect(() => { document.documentElement.classList.toggle('dark', dark) }, [dark])
  const parentWindow = window.parent === window ? undefined : window.parent as Window & { ModernoTrialShell?: { toggleMenu(): void } }
  return <ProjectTabs onMenu={parentWindow?.ModernoTrialShell?.toggleMenu}>
    {(project, active, header) => <ProjectView project={project} scope={projectScope(scope, project)}
      active={active} header={header} dark={dark} onTheme={() => setDark(value => !value)} />}
  </ProjectTabs>
}

function upsertObservation(current: Trial, entry: Observation): Trial {
  return {
    ...current,
    observations: current.observations.some(item => item.id === entry.id)
      ? current.observations.map(item => item.id === entry.id ? entry : item)
      : [...current.observations, entry],
  }
}
function previewScope() {
  if (document.documentElement.hasAttribute('data-standalone')) return 'state'
  if (window.parent === window) return null
  try {
    const context: unknown = JSON.parse(decodeURIComponent(location.hash.slice(1)))
    if (Array.isArray(context) && context.length === 2 && context.every(value => typeof value === 'string' && /^[a-z0-9_-]{1,80}$/i.test(value))) {
      return JSON.stringify(context)
    }
  } catch { /* An incomplete embed returns to the application entry. */ }
  return null
}

const scope = previewScope()
if (scope) {
  createRoot(document.getElementById('project-view')!).render(<TooltipProvider delay={300}><ProjectWorkspace scope={scope} /></TooltipProvider>)
} else {
  location.replace('/es/pruebas')
}
