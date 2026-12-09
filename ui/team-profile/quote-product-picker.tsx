import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { CircleAlertIcon, SearchIcon } from 'lucide-react'
import { RelaySheet } from './licensed/relay-sheet'
import { Alert, AlertDescription } from './vendor/reui/alert'
import { Badge } from './vendor/reui/badge'
import { Button } from './vendor/reui/button'
import { Checkbox } from './vendor/reui/checkbox'
import { Combobox, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxList } from './vendor/reui/combobox'
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from './vendor/reui/empty-nova'
import { Field, FieldLabel } from './vendor/reui/field'
import { InputGroup, InputGroupAddon, InputGroupInput } from './vendor/reui/input-group'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './vendor/reui/select'
import { Spinner } from './vendor/reui/spinner'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './vendor/reui/table'

interface Project { id: string; name: string }
type Mode = 'included' | 'excluded'
interface Row {
  id: string; name: string; reference: string; description: string; image: string;
  group: string; groupId: string; qty: string; unit: string; price: string; mode: Mode | null; disabled: string;
}
interface Props {
  container: HTMLElement; title: string; source: 'library' | 'project'; project: string; projects: Project[];
  rows: Row[]; taxName: string; taxRate: number; inheritedMode: Mode | null;
  onClose: () => void; onProject: (id: string) => void; onAdd: (ids: string[], mode: Mode | null) => Promise<void>;
  loadImage: (element: HTMLImageElement, source: string) => Promise<unknown>;
}
const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
const formId = 'quote-product-picker-form'
const pageSize = 60

function Thumbnail({ source, loadImage }: { source: string; loadImage: Props['loadImage'] }) {
  const ref = useRef<HTMLImageElement>(null)
  const [unavailable, setUnavailable] = useState(false)
  useEffect(() => {
    const image = ref.current
    if (!image) return
    let live = true
    function load() { if (image) void loadImage(image, source).catch(() => { if (live) setUnavailable(true) }) }
    if (typeof IntersectionObserver !== 'function') { load(); return () => { live = false } }
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return
      observer.disconnect()
      load()
    }, { rootMargin: '100px' })
    observer.observe(image)
    return () => { live = false; observer.disconnect() }
  }, [source, loadImage])
  return unavailable ? null : <span className="bg-muted flex size-7 shrink-0 items-center justify-center overflow-hidden rounded-sm sm:size-9">
    <img ref={ref} alt="" className="size-full object-contain" />
  </span>
}

/* The original Base Nova c-table-11 table and thumbnail/name cell, with the columns used by quotes. */
function ProductRows({ rows, grouped, selected, toggle, loadImage, busy }: {
  rows: Row[]; grouped: boolean; selected: Set<string>; toggle: (id: string, checked: boolean) => void; loadImage: Props['loadImage']; busy: boolean;
}) {
  const groups = new Map<string, { name: string; lines: Row[] }>()
  for (const row of rows) {
    const key = grouped ? row.groupId : ''
    const group = groups.get(key) || { name: row.group, lines: [] }
    group.lines.push(row)
    groups.set(key, group)
  }
  return <Table aria-label="Partidas disponibles" className="table-fixed">
    <TableHeader><TableRow>
      <TableHead className="w-8"><span className="sr-only">Seleccionar</span></TableHead>
      <TableHead>Partida</TableHead>
      <TableHead className="w-11 text-right text-xs sm:w-16 sm:text-sm" aria-label="Cantidad">Cant.</TableHead>
      <TableHead className="w-10 text-right text-xs sm:w-16 sm:text-sm" aria-label="Unidad">Ud.</TableHead>
      <TableHead className="w-21 text-right text-xs sm:w-28 sm:text-sm" aria-label="Precio unitario">Precio ud.</TableHead>
    </TableRow></TableHeader>
    {[...groups].map(([key, group]) => <TableBody key={key}>
      {grouped && <TableRow className="bg-muted/50"><TableCell colSpan={5} className="whitespace-normal font-medium">{group.name}</TableCell></TableRow>}
      {group.lines.map((row, index) => <TableRow key={`${row.id}:${index}`} data-state={selected.has(row.id) ? 'selected' : undefined}>
        <TableCell><Checkbox aria-label={`Seleccionar ${row.name}`} checked={selected.has(row.id)} disabled={busy || Boolean(row.disabled)}
          onCheckedChange={value => toggle(row.id, value)} /></TableCell>
        <TableCell className="whitespace-normal">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            {row.image && <Thumbnail key={row.image} source={row.image} loadImage={loadImage} />}
            <div className="flex min-w-0 flex-col">
              <span className="break-words text-sm font-medium">{row.name}</span>
              {row.reference && <span className="text-muted-foreground truncate font-mono text-xs" title={row.reference}>{row.reference}</span>}
              {row.description && <span className="text-muted-foreground line-clamp-2 text-xs" title={row.description}>{row.description}</span>}
              {row.disabled && <Badge variant="outline" size="sm" className="h-auto whitespace-normal">{row.disabled}</Badge>}
            </div>
          </div>
        </TableCell>
        <TableCell className="whitespace-normal px-1 text-right tabular-nums [overflow-wrap:anywhere] sm:px-2">{row.qty}</TableCell>
        <TableCell className="whitespace-normal break-words px-1 text-right text-xs sm:px-2 sm:text-sm">{row.unit}</TableCell>
        <TableCell className="whitespace-normal px-1 text-right text-sm font-medium tabular-nums [overflow-wrap:anywhere] sm:px-2">{row.price}</TableCell>
      </TableRow>)}
    </TableBody>)}
  </Table>
}

export function QuoteProductPicker({ container, title, source, project, projects, rows, taxName, taxRate, inheritedMode, onClose, onProject, onAdd, loadImage }: Props) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<string | null>(null)
  const [selected, setSelected] = useState<Set<string>>(() => new Set())
  const [mode, setMode] = useState<Mode | null>(null)
  const [limit, setLimit] = useState(pageSize)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const saving = useRef(false)
  const pickingProject = source === 'project' && !project
  const categories = useMemo(() => [...new Set(rows.map(row => row.group))].sort((a, b) => a.localeCompare(b)), [rows])
  const tokens = normalize(query).split(/\s+/).filter(Boolean)
  const filtered = rows.filter(row => (!category || row.group === category)
    && tokens.every(token => normalize(`${row.name} ${row.reference}`).includes(token)))
  const needsTax = !inheritedMode && rows.some(row => selected.has(row.id) && !row.mode)
  const submitLabel = selected.size === 1 ? 'Añadir 1 partida' : `Añadir ${selected.size} partidas`
  function toggle(id: string, checked: boolean) {
    setError('')
    setSelected(previous => {
      const next = new Set(previous)
      if (checked) next.add(id)
      else next.delete(id)
      return next
    })
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving.current || !selected.size || needsTax && !mode) return
    saving.current = true
    setBusy(true)
    setError('')
    try { await onAdd([...selected], mode) }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'No se pudieron añadir las partidas.') }
    finally { saving.current = false; setBusy(false) }
  }
  return <RelaySheet title={title} formId={formId} container={container} fullScreenMobile busy={busy} onClose={onClose}
    onSubmit={submit} className="sm:w-[min(42rem,calc(100vw-2rem))]"
    footer={<>
      {error && <Alert variant="destructive" className="col-span-2"><CircleAlertIcon aria-hidden="true"/><AlertDescription>{error}</AlertDescription></Alert>}
      {needsTax && <Field className="col-span-2 gap-1.5">
        <FieldLabel htmlFor="quote-product-tax">{taxName} de los precios sin criterio registrado ({taxRate} %)</FieldLabel>
        <Select value={mode} disabled={busy} onValueChange={value => { if (value === 'included' || value === 'excluded') setMode(value) }}>
          <SelectTrigger id="quote-product-tax" className="w-full"><SelectValue placeholder="Indicar si incluye el impuesto" /></SelectTrigger>
          <SelectContent alignItemWithTrigger={false} container={container}>
            <SelectItem value="included">{taxName} incluido</SelectItem><SelectItem value="excluded">{taxName} excluido</SelectItem>
          </SelectContent>
        </Select>
      </Field>}
      <Button type="button" variant="outline" onClick={onClose} disabled={busy}>Cancelar</Button>
      <Button type="submit" form={formId} disabled={pickingProject || busy || !selected.size || needsTax && !mode}>
        {busy && <Spinner aria-hidden="true" />}{submitLabel}
      </Button>
    </>}>
    {pickingProject ? <Field className="min-w-0 gap-2">
      <FieldLabel htmlFor="quote-product-project">Seleccionar proyecto</FieldLabel>
      {projects.length ? <Combobox items={projects} itemToStringLabel={item => item.name} itemToStringValue={item => item.id}
        onValueChange={item => {
          if (!item) return
          try { onProject(item.id); setError('') }
          catch (failure) { setError(failure instanceof Error ? failure.message : 'No se pudo seleccionar el proyecto.') }
        }}>
        <ComboboxInput id="quote-product-project" placeholder="Número o nombre del proyecto" className="w-full" />
        <ComboboxContent container={container} className="w-(--anchor-width) min-w-(--anchor-width)">
          <ComboboxEmpty>No hay proyectos con ese nombre o referencia.</ComboboxEmpty>
          <ComboboxList>{(item: Project) => <ComboboxItem key={item.id} value={item}>{item.name}</ComboboxItem>}</ComboboxList>
        </ComboboxContent>
      </Combobox> : <p className="text-muted-foreground text-sm">No hay proyectos activos disponibles.</p>}
    </Field> : <>
      {project && <p className="text-muted-foreground text-sm">{project}</p>}
      <div className="grid min-w-0 gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
        <InputGroup className="min-w-0">
          <InputGroupAddon><SearchIcon aria-hidden="true" /></InputGroupAddon>
          <InputGroupInput type="search" value={query} aria-label="Buscar por nombre o referencia" placeholder="Buscar por nombre o referencia"
            disabled={busy} onChange={event => { setQuery(event.target.value); setLimit(pageSize) }} />
        </InputGroup>
        {source === 'library' && categories.length > 1 && <Select items={[{ value: '', label: 'Todas las categorías' }, ...categories.map(value => ({ value, label: value }))]}
          value={category || ''} disabled={busy} onValueChange={value => { setCategory(value); setLimit(pageSize) }}>
          <SelectTrigger aria-label="Capítulo o categoría" className="max-w-full sm:max-w-44"><SelectValue /></SelectTrigger>
          <SelectContent alignItemWithTrigger={false} container={container}>
            <SelectItem value="">Todas las categorías</SelectItem>
            {categories.map(value => <SelectItem key={value} value={value}>{value}</SelectItem>)}
          </SelectContent>
        </Select>}
      </div>
      {filtered.length ? <div className="mx-auto flex w-full max-w-2xl flex-col rounded-lg border">
        <ProductRows rows={filtered.slice(0, limit)} grouped={source === 'project'} {...{ selected, toggle, loadImage, busy }} />
        {filtered.length > limit && <Button type="button" variant="ghost" className="self-center my-2" disabled={busy} onClick={() => setLimit(value => value + pageSize)}>Mostrar más</Button>}
      </div> : <Empty><EmptyHeader>
        <EmptyTitle>{rows.length ? 'Sin resultados' : 'No hay partidas disponibles'}</EmptyTitle>
        <EmptyDescription>{rows.length ? 'Prueba a cambiar la búsqueda o el filtro.' : 'Las partidas disponibles aparecerán aquí.'}</EmptyDescription>
      </EmptyHeader></Empty>}
    </>}
  </RelaySheet>
}
