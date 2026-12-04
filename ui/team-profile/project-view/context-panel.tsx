import { useId, type ReactNode } from 'react'
import { ArrowLeftIcon, EyeIcon, EyeOffIcon, LockIcon, UnlockIcon, XIcon } from 'lucide-react'
import { Button } from '../vendor/reui/button'
import { ScrollArea } from '../vendor/reui/scroll-area'
import { Sheet, SheetContent, SheetClose, SheetHeader, SheetTitle, SheetDescription } from '../vendor/reui/sheet'
import { useTree } from '@headless-tree/react'
import { hotkeysCoreFeature, selectionFeature, syncDataLoaderFeature } from '@headless-tree/core'
import { Tree, TreeItem, TreeItemLabel } from './reui-tree'
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from './reui-resizable'
import { IconButton } from './controls'
import type { CadLayer } from './plan'
import { Switch } from '../vendor/reui/switch'
import type { Layer, Trial } from './model'

type PanelProps = { title: string; mobile: boolean; active: boolean; container: HTMLElement | null; wide?: boolean; children: ReactNode; onClose: () => void; onBack?: () => void }

// ReUI Pro sheet-9 · same inset sheet, fixed header, and ScrollArea as the source.
export function ContextPanel({ title, mobile, active, container, wide, children, onClose, onBack }: PanelProps) {
  const titleId = useId()
  const back = onBack && <Button variant="ghost" size="icon-sm" aria-label="Volver al listado" onClick={onBack}><ArrowLeftIcon /></Button>
  const scroll = <div className="min-h-0 flex-1">
    <ScrollArea className="h-full">
      <div className="flex min-h-full min-w-0 flex-col px-2 pt-2 pb-6">{children}</div>
    </ScrollArea>
  </div>
  if (!mobile) return (
    <ResizablePanelGroup orientation="horizontal" className="pv-panel-track">
      <ResizablePanel minSize="28%" />
      <ResizableHandle withHandle className="pv-panel-handle" />
      <ResizablePanel defaultSize={wide ? '430px' : '340px'} minSize="255px" maxSize="66%" className="pv-panel-container">
    <aside className="pv-panel" data-wide={wide} aria-labelledby={titleId}>
      <div className="flex min-h-12 shrink-0 items-center justify-between gap-2 border-b px-4">
        <div className="flex min-w-0 items-center gap-2">{back}<h2 id={titleId} className="text-base font-semibold">{title}</h2></div>
        <Button type="button" variant="ghost" size="icon-sm" aria-label="Cerrar panel" onClick={onClose}><XIcon /></Button>
      </div>
      {scroll}
    </aside>
      </ResizablePanel>
    </ResizablePanelGroup>
  )
  return (
    <Sheet open modal={false} disablePointerDismissal onOpenChange={open => { if (!open && active) onClose() }}>
      <SheetContent side="bottom" showCloseButton={false} container={container ?? undefined}
        className="pv-sheet inset-y-4 right-4 left-auto h-[calc(100svh-2rem)] w-[min(32rem,calc(100vw-2rem))] max-w-none overflow-hidden rounded-xl p-0 outline-none">
        <SheetHeader className="shrink-0 p-0">
          <div className="flex min-h-12 items-center justify-between gap-2 border-b px-4">
            <div className="flex min-w-0 items-center gap-2">{back}<SheetTitle className="min-w-0 text-base font-semibold">{title}</SheetTitle></div>
            <div className="flex shrink-0 items-center gap-1">
              <SheetClose aria-label="Cerrar panel" render={<Button type="button" variant="ghost" size="icon-sm"><XIcon /></Button>} />
            </div>
          </div>
          <SheetDescription className="sr-only">Consulta y edita el contexto del plano de prueba.</SheetDescription>
        </SheetHeader>
        {scroll}
      </SheetContent>
    </Sheet>
  )
}

const layerOptions: { id: Layer; label: string }[] = [
  { id: 'base', label: 'Plano base' },
  { id: 'purchases', label: 'Compras' },
  { id: 'tasks', label: 'Tareas' },
  { id: 'visits', label: 'Visitas de obra' },
  { id: 'annotations', label: 'Anotaciones y mediciones' },
]
type LayerRow = { name: string; children?: string[]; layer?: Layer; cad?: string }

export function Layers({ values, locked, grid, cad, hidden, onGrid, onChange, onLock, onCadChange }: {
  values: Trial['layers']; locked: Record<Layer, boolean>; grid: boolean; cad: CadLayer[]; hidden: string[]
  onGrid: (enabled: boolean) => void; onChange: (id: Layer, checked: boolean) => void; onLock: (id: Layer, checked: boolean) => void
  onCadChange: (id: string, checked: boolean) => void
}) {
  const gridId = useId()
  const rows: Record<string, LayerRow> = Object.fromEntries(layerOptions.map(item => [item.id, { name: item.label, layer: item.id }]))
  const cadItems = cad.map(({ name }, index) => {
    const id = 'native-layer-' + index
    rows[id] = { name, cad: name }
    return id
  })
  rows.moderno = { name: 'Moderno', children: layerOptions.map(item => item.id) }
  rows.cad = { name: 'Capas nativas DXF', children: cadItems }
  rows.root = { name: 'Capas del plano', children: cad.length ? ['moderno', 'cad'] : ['moderno'] }
  const tree = useTree<LayerRow>({
    rootItemId: 'root',
    initialState: { expandedItems: ['moderno', 'cad'] },
    getItemName: item => item.getItemData().name,
    isItemFolder: item => Boolean(item.getItemData().children),
    dataLoader: { getItem: id => rows[id], getChildren: id => rows[id].children ?? [] },
    features: [syncDataLoaderFeature, selectionFeature, hotkeysCoreFeature],
  })
  return <div className="grid gap-3 p-2">
    <Tree tree={tree} indent={14} aria-label="Capas del plano">
      {tree.getItems().map(item => {
        const row = item.getItemData()
        const layer = row.layer
        const visible = layer ? values[layer] !== false : !hidden.includes(row.cad ?? '')
        return <div key={item.getId()} className="relative">
          <TreeItem item={item} className={layer || row.cad !== undefined ? 'pe-18' : undefined}><TreeItemLabel>{row.name}</TreeItemLabel></TreeItem>
          {(layer || row.cad !== undefined) && <div className="absolute inset-y-0 end-1 flex items-center gap-1">
            <IconButton label={(visible ? 'Ocultar ' : 'Mostrar ') + row.name} aria-pressed={visible}
              onClick={() => layer ? onChange(layer, !visible) : onCadChange(row.cad!, !visible)}>{visible ? <EyeIcon /> : <EyeOffIcon />}</IconButton>
            {layer && <IconButton label={(locked[layer] ? 'Desbloquear ' : 'Bloquear ') + row.name} aria-pressed={locked[layer]}
              onClick={() => onLock(layer, !locked[layer])}>{locked[layer] ? <LockIcon /> : <UnlockIcon />}</IconButton>}
          </div>}
        </div>
      })}
    </Tree>
    <div className="flex items-center justify-between border-t px-3 pt-3">
      <label htmlFor={gridId} className="text-sm">Cuadrícula</label>
      <Switch id={gridId} size="sm" checked={grid} onCheckedChange={onGrid} />
    </div>
  </div>
}
