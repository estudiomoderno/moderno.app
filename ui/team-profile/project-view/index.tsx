import { useEffect, useRef, useState, type ReactNode } from 'react'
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
import { Choice, choices, Dock, IconButton, planIcon, projectIcon, UtilityButtons } from './controls'
import { ContextPanel, Layers } from './context-panel'
import { PurchaseDetails, ObservationForm, VisitTimeline } from './details'
import { PurchasesGrid } from './purchases'
import { example, floors, formattedDate, recoverTrial, saveTrial, today, type Anchor, type Observation, type Plan, type Purchase, type Trial } from './model'
import { downloadBlob, validatePlan } from './plan'

type Panel = 'plans' | 'purchases' | 'purchase' | 'visits' | 'visit' | 'newVisit' | 'observation' | 'layers' | 'annotationList' | 'annotation' | 'upload'
type Placement = { kind: 'purchase'; id: string } | { kind: 'observation'; entry: Observation }
const panelTitles: Record<Panel, string> = {
  plans: 'Documentos del plano', purchases: 'Compras', purchase: 'Ficha de compra',
  visits: 'Visitas de obra', visit: 'Historial de la visita', newVisit: 'Nueva visita',
  observation: 'Observación de obra', layers: 'Capas', annotationList: 'Anotaciones', annotation: 'Anotación del plano', upload: 'Cargar plano de prueba',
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

function ProjectView({ scope }: { scope: string }) {
  const [data, setData] = useState<Trial>()
  const [panel, setPanel] = useState<Panel>()
  const [selected, setSelected] = useState<string>()
  const [visitId, setVisitId] = useState('visita-inicial')
  const [observation, setObservation] = useState<Observation>()
  const [placement, setPlacement] = useState<Placement>()
  const [camera, setCamera] = useState(fitCamera)
  const [tool, setTool] = useState<Tool>('select')
  const [pages, setPages] = useState(0)
  const [mobile, setMobile] = useState(() => matchMedia('(max-width: 699px)').matches)
  const [dark, setDark] = useState(() => matchMedia('(prefers-color-scheme: dark)').matches)
  const [resetting, setResetting] = useState(false)
  const [resetBusy, setResetBusy] = useState(false)
  const [feedback, setFeedback] = useState({ text: '', error: false })
  const savingPlacement = useRef(false)
  const shell = useRef<HTMLDivElement>(null)

  useEffect(() => {
    recoverTrial(scope).then(setData).catch(() => setFeedback({ text: 'No se pudo leer el almacenamiento de la prueba. Comprueba los permisos de almacenamiento del navegador y vuelve a cargar.', error: true }))
    const media = matchMedia('(max-width: 699px)')
    const update = () => setMobile(media.matches)
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [scope])
  useEffect(() => { document.documentElement.classList.toggle('dark', dark) }, [dark])
  useEffect(() => {
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || mobile || resetting) return
      if (panel) setPanel(undefined)
      else if (tool === 'place') {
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
    try {
      setData(await saveTrial(scope, update))
      setFeedback({ text: message, error: false })
      return true
    } catch {
      setFeedback({ text: 'No se pudo guardar en este navegador. Comprueba el espacio disponible y vuelve a intentarlo.', error: true })
      return false
    }
  }

  if (!data) return <div className="grid h-full place-items-center px-6 text-center"><p role={feedback.error ? 'alert' : 'status'}>{feedback.text || 'Abriendo Vista proyecto…'}</p></div>
  const plan = data.documents.find(record => record.id === data.documentId)!
  const floor = plan.floor || floors[Math.min(data.page - 1, floors.length - 1)]
  const purchase = data.purchases.find(record => 'purchase:' + record.id === selected)
  const visit = data.visits.find(record => record.id === visitId) ?? data.visits[0]
  const annotation = data.annotations.find(record => 'annotation:' + record.id === selected)
  const markers: Marker[] = [
    ...(data.layers.purchases ? data.purchases.flatMap(item => item.anchor ? [{ key: 'purchase:' + item.id, label: item.name, anchor: item.anchor, icon: projectIcon('Compras') }] : []) : []),
    ...(data.layers.visits ? data.observations.flatMap(item => item.anchor ? [{ key: 'observation:' + item.id, label: item.name, anchor: item.anchor, icon: planIcon('Comentar') }] : []) : []),
    ...(data.layers.annotations ? data.annotations.map(item => ({ key: 'annotation:' + item.id, label: item.name, anchor: item.anchor, icon: planIcon('Texto') })) : []),
  ]

  function show(view: Panel) {
    setPanel(current => current === view ? undefined : view)
  }
  async function openDocument(documentId: string, page = 1, focus?: Anchor, layer?: keyof Trial['layers']) {
    const changed = documentId !== data!.documentId || page !== data!.page
    if (changed || (layer && !data!.layers[layer])) {
      const ok = await persist(current => ({
        ...current, documentId, page,
        layers: layer ? { ...current.layers, [layer]: true } : current.layers,
      }))
      if (!ok) return
      if (documentId !== data!.documentId) setPages(0)
    }
    if (focus) setCamera(value => ({ ...value, x: focus.x, y: focus.y }))
    else if (changed) setCamera(fitCamera)
  }
  function locate(anchor: Anchor, layer: keyof Trial['layers']) {
    void openDocument(anchor.documentId, anchor.page, anchor, layer)
  }
  function openPurchase(id: string, locateOnOpen = true) {
    const item = data!.purchases.find(record => record.id === id)
    if (!item) return
    setSelected('purchase:' + id)
    setPanel('purchase')
    setTool('select')
    if (locateOnOpen && item.anchor) locate(item.anchor, 'purchases')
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
    if (key.startsWith('purchase:')) { openPurchase(key.slice(9), false); return }
    setSelected(key)
    setPanel('annotation')
  }
  function newObservation(linked?: Purchase) {
    setObservation({
      id: crypto.randomUUID(), visitId: visit.id, name: '', text: '', room: linked?.room ?? 'Vestíbulo',
      status: 'Abierta', owner: linked?.owner ?? '', date: today(), purchaseId: linked?.id ?? '', taskId: '',
    })
    setPanel('observation')
  }

  function beginPlacement(target: Placement) {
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
        if (await persist(current => ({
          ...current, layers: { ...current.layers, purchases: true },
          purchases: current.purchases.map(item => item.id === target.id ? { ...item, anchor } : item),
        }), 'Referencia guardada.')) setSelected('purchase:' + target.id)
        else return
      } else {
        const updated = { ...target.entry, anchor }
        if (!await persist(current => ({
          ...upsertObservation(current, updated), layers: { ...current.layers, visits: true },
        }), 'Observación guardada.')) return
        setObservation(updated)
        setSelected('observation:' + updated.id)
      }
      setTool('select')
      setPlacement(undefined)
    } finally { savingPlacement.current = false }
  }
  function changeTool(next: Tool) {
    if (next === 'place' && purchase) { beginPlacement({ kind: 'purchase', id: purchase.id }); return }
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
        return <Layers values={data!.layers} onChange={(id, checked) => { void persist(current => ({ ...current, layers: { ...current.layers, [id]: checked } })) }} />
      case 'purchases':
        return <PurchasesGrid purchases={data!.purchases} onOpen={openPurchase}
          onSave={patch => persist(current => ({
            ...current, purchases: current.purchases.map(item => {
              const changes = patch[item.id]
              return changes ? { ...item, ...changes, name: changes.name?.trim() ?? item.name, quantity: changes.quantity === undefined ? item.quantity : Number(changes.quantity) } : item
            }),
          }), 'Compras guardadas.')} />
      case 'purchase':
        return purchase && <PurchaseDetails key={purchase.id} item={purchase}
          onChange={patch => persist(current => ({ ...current, purchases: current.purchases.map(item => item.id === purchase.id ? { ...item, ...patch } : item) }), 'Compra guardada.')}
          onLocate={() => { if (purchase.anchor) locate(purchase.anchor, 'purchases'); if (mobile) setPanel(undefined) }}
          onPlace={() => beginPlacement({ kind: 'purchase', id: purchase.id })}
          onRemove={() => { void persist(current => ({ ...current, purchases: current.purchases.map(item => item.id === purchase.id ? { ...item, anchor: undefined } : item) }), 'Referencia quitada. La compra se conserva.') }}
          observations={data!.observations.filter(item => item.purchaseId === purchase.id)}
          onObservation={() => newObservation(purchase)} onOpenObservation={item => openObservation(item)} />
      case 'visits':
        return <div className="grid gap-2 p-2">
          <Button size="sm" className="justify-self-start" onClick={() => setPanel('newVisit')}>Iniciar visita</Button>
          {[...data!.visits].sort((a, b) => b.date.localeCompare(a.date)).map(item =>
            <Button key={item.id} variant="outline" className="h-auto min-h-10 justify-between gap-2 whitespace-normal text-left" onClick={() => { setVisitId(item.id); setPanel('visit') }}>
              <span>{item.name}</span><span className="text-muted-foreground shrink-0 text-xs">{formattedDate(item.date)}</span>
            </Button>)}
        </div>
      case 'newVisit':
        return <VisitForm onSave={async (name, date) => {
          const id = crypto.randomUUID()
          const next = { id, name, date, documentId: plan.id, page: data!.page }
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
        return observation && <ObservationForm key={observation.id} initial={observation} visits={data!.visits} purchases={data!.purchases}
          onSave={async (entry, place) => {
            if (place) { beginPlacement({ kind: 'observation', entry }); return true }
            const saved = await persist(current => upsertObservation(current, entry), 'Observación guardada.')
            if (saved) { setObservation(entry); setVisitId(entry.visitId) }
            return saved
          }}
          onLocate={observation.anchor ? () => { locate(observation.anchor!, 'visits'); if (mobile) setPanel(undefined) } : undefined}
          allowMove={Boolean(observation.anchor)}
        />
      case 'annotationList':
        return <div className="grid gap-2 p-2">{data!.annotations.map(item =>
          <Button key={item.id} variant="outline" className="justify-start" onClick={() => { setSelected('annotation:' + item.id); locate(item.anchor, 'annotations'); setPanel('annotation') }}>{item.name}</Button>)}</div>
      case 'annotation':
        return annotation && <div className="grid gap-3 p-2">
          <h3 className="font-medium">{annotation.name}</h3><p className="text-muted-foreground text-sm">{annotation.text}</p>
          <Button variant="outline" size="sm" className="justify-self-start" onClick={() => { locate(annotation.anchor, 'annotations'); if (mobile) setPanel(undefined) }}>Localizar en el plano</Button>
        </div>
      case 'upload':
        return <UploadPlan onUpload={async next => {
          const saved = await persist(current => ({ ...current, documents: [...current.documents, next], documentId: next.id, page: 1 }), 'Plano original guardado.')
          if (saved) { setPages(0); setCamera(fitCamera); setPanel(undefined) }
          return saved
        }} />
      case 'plans':
        return <div className="grid gap-2 p-2">
          <Button size="sm" className="justify-self-start" onClick={() => setPanel('upload')}>Cargar plano de prueba</Button>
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

  const allDocuments = data.documents.map(item => ({ value: item.id, label: item.name }))
  const floorOptions = choices(plan.floor ? [plan.floor] : floors)
  return <div ref={shell} className="pv-shell">
    {/* ReUI Pro whiteboard-1 board-toolbar · compact header and grouped document actions. */}
    <header className="bg-background @container/header z-20 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 border-b px-3 py-1.5">
      <div className="pv-header-identity flex min-w-0 flex-1 items-center gap-2">
        <img src={dark ? '/brand/moderno_app_simbolo_blanco.svg' : '/brand/moderno_app_simbolo_negro.svg'} className="size-4 shrink-0" alt="" />
        <h1 className="text-sm font-medium whitespace-nowrap">Vista proyecto</h1>
        <span className="text-muted-foreground min-w-0 truncate text-xs">Casa Lirio</span>
      </div>
      <UtilityButtons dark={dark} onTheme={() => setDark(value => !value)} onUpload={() => show('upload')} onReset={() => setResetting(true)} />
      <div className="pv-document-bar flex min-w-0 flex-wrap items-center gap-1.5" aria-label="Documento y revisión">
        <Choice label="Planta" value={floor} options={floorOptions} onChange={value => { if (!plan.floor) void openDocument(plan.id, floors.indexOf(value) + 1) }} />
        <Choice label="Documento" value={plan.id} options={allDocuments} className="pv-document-picker" onChange={id => { void openDocument(id) }} />
        <Badge variant="outline" aria-label={'Revisión ' + plan.revision}>{plan.revision}</Badge>
        {pages > 1 && <ButtonGroup className="items-center" aria-label="Páginas del plano">
          <IconButton label="Página anterior" onClick={() => { void openDocument(plan.id, data.page - 1) }} disabled={data.page <= 1}><ChevronLeftIcon /></IconButton>
          <span className="px-1 text-xs tabular-nums" aria-label={'Página ' + data.page + ' de ' + pages}>{data.page}/{pages}</span>
          <IconButton label="Página siguiente" onClick={() => { void openDocument(plan.id, data.page + 1) }} disabled={data.page >= pages}><ChevronRightIcon /></IconButton>
        </ButtonGroup>}
      </div>
    </header>
    <main className="pv-viewport" aria-label="Área de trabajo">
      <PlanCanvas key={plan.id} plan={plan} page={data.page} camera={camera} tool={tool} markers={markers} selected={selected} mobile={mobile}
        onCamera={setCamera} onPages={setPages} onMarker={openMarker} onPlace={anchor => { void placeAt(anchor) }} />
      <div className="pointer-events-none absolute start-3 top-3 flex max-w-[calc(100%-1.5rem)] flex-wrap items-center gap-2">
        <Badge variant="outline" className="bg-background">{scope === 'state' ? 'Moderno Prueba' : 'Vista preliminar'}</Badge>
        <span className="bg-background text-muted-foreground rounded-md border px-2 py-1 text-xs">Datos ficticios · Guardado en este navegador</span>
      </div>
      {tool === 'place' && <div className="bg-background absolute inset-x-3 bottom-3 z-10 mx-auto flex w-fit max-w-[calc(100%-1.5rem)] items-center gap-2 rounded-lg border p-2 text-xs">
        Pulsa en el plano para fijar la referencia.
        <Button size="sm" variant="outline" onClick={() => changeTool('select')}>Cancelar</Button>
      </div>}
      {feedback.text && !(feedback.error && panel) && <div role={feedback.error ? 'alert' : 'status'} className="pv-feedback bg-background rounded-lg border p-2 text-xs">{feedback.text}</div>}
      {panel && <ContextPanel title={panelTitles[panel]} mobile={mobile} wide={panel === 'purchases'} onClose={() => setPanel(undefined)}
        onBack={parentPanel[panel] ? () => setPanel(parentPanel[panel]) : undefined}>
        {feedback.error && <p role="alert" className="text-destructive px-2 py-1 text-sm">{feedback.text}</p>}
        {currentPanel()}
      </ContextPanel>}
    </main>
    <Dock tool={tool} placementAvailable={Boolean(purchase || placement)} zoom={camera.zoom} active={panel}
      onTool={changeTool} onZoom={zoom} onFit={() => setCamera(fitCamera)} onOpen={show} />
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
            const saved = await persist(example, 'Prueba restablecida.')
            setResetBusy(false)
            if (!saved) return
            setPanel(undefined); setSelected(undefined); setPlacement(undefined); setObservation(undefined)
            setVisitId('visita-inicial'); setCamera(fitCamera); setTool('select'); setResetting(false)
          }}>Restablecer prueba</Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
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
  createRoot(document.getElementById('project-view')!).render(<TooltipProvider delay={300}><ProjectView scope={scope} /></TooltipProvider>)
} else {
  location.replace('/es/finanzas/vista-proyecto')
}
