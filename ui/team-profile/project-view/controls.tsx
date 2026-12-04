import type { ComponentProps, ReactNode } from 'react'
import { Button } from '../vendor/reui/button'
import { ButtonGroup } from '../vendor/reui/button-group'
import { Separator } from '../vendor/reui/separator'
import { ToggleGroup, ToggleGroupItem } from '../vendor/reui/toggle-group'
import { Tooltip, TooltipContent, TooltipTrigger } from '../vendor/reui/tooltip'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../vendor/reui/select'
import { Combobox, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxList } from '../vendor/reui/combobox'
import { MaximizeIcon, MoonIcon, RotateCcwIcon, SunIcon, UploadIcon } from 'lucide-react'
import type { Tool } from './canvas'

export const planIcon = (name: string) => '/brand/icons/plan-viewer/' + encodeURIComponent(name) + '.svg'
export const projectIcon = (name: string) => '/brand/project-icons/' + encodeURIComponent(name) + '.svg'
const Icon = ({ src }: { src: string }) => <img className="pv-icon" src={src} alt="" draggable={false} />
export function IconButton({ label, children, ...props }: ComponentProps<typeof Button> & { label: string }) {
  return (
    <Tooltip>
      <TooltipTrigger render={<Button type="button" variant="ghost" size="icon-sm" aria-label={label} {...props} />}>
        {children}
      </TooltipTrigger>
      <TooltipContent side="top">{label}</TooltipContent>
    </Tooltip>
  )
}

const tools: { id: Tool; label: string; icon: string }[] = [
  { id: 'select', label: 'Seleccionar', icon: 'Selector' },
  { id: 'pan', label: 'Desplazar', icon: 'Desplazar' },
  { id: 'place', label: 'Colocar referencia', icon: 'Etiqueta' },
]

// ReUI Pro whiteboard-1/whiteboard-controls.tsx · ToggleItem.
function ToolToggle({ value, label, icon, disabled }: {
  value: Tool; label: string; icon: ReactNode; disabled?: boolean
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <ToggleGroupItem
            value={value}
            aria-label={label}
            disabled={disabled}
            className="px-0"
          />
        }
      >
        {icon}
      </TooltipTrigger>
      <TooltipContent side="top">{label}</TooltipContent>
    </Tooltip>
  )
}

// ReUI Pro whiteboard-1 · canvas control groups and tooltips, moved to Moderno's bottom dock.
export function Dock({ tool, placementAvailable, zoom, active, onTool, onZoom, onFit, onOpen }: {
  tool: Tool; placementAvailable: boolean; zoom: number; active?: string
  onTool: (value: Tool) => void; onZoom: (factor: number) => void; onFit: () => void; onOpen: (panel: 'plans' | 'purchases' | 'visits' | 'annotationList' | 'layers') => void
}) {
  return (
    <footer className="pv-tools" aria-label="Herramientas inferiores del proyecto">
      <nav className="flex items-center gap-1 rounded-xl border bg-background p-1" aria-label="Menú inferior del proyecto">
        <IconButton label="Planos" onClick={() => onOpen('plans')} aria-pressed={active === 'plans'}><Icon src={projectIcon('Planos')} /></IconButton>
        <IconButton label="Compras" onClick={() => onOpen('purchases')} aria-pressed={active === 'purchases'}><Icon src={projectIcon('Compras')} /></IconButton>
        <IconButton label="Visitas de obra" onClick={() => onOpen('visits')} aria-pressed={active === 'visits'}><Icon src={projectIcon('Obra')} /></IconButton>
        <IconButton label="Anotaciones" onClick={() => onOpen('annotationList')} aria-pressed={active === 'annotationList'}><Icon src={planIcon('Comentar')} /></IconButton>
      </nav>
      <div className="flex min-w-0 items-center gap-1 rounded-xl border bg-background p-1">
        <ToggleGroup aria-label="Herramienta del lienzo" value={[tool]}
          onValueChange={(value: string[]) => { if (value[0]) onTool(value[0] as Tool) }}
          variant="outline" size="sm" spacing={0}>
          {tools.map(item => <ToolToggle key={item.id} value={item.id} label={item.label}
            disabled={item.id === 'place' && !placementAvailable} icon={<Icon src={planIcon(item.icon)} />} />)}
        </ToggleGroup>
        <Separator orientation="vertical" className="mx-1 h-4 self-center" />
        <ButtonGroup aria-label="Zoom del documento">
          <IconButton label="Alejar" onClick={() => onZoom(1 / 1.25)} disabled={zoom <= .5}><Icon src={planIcon('zoom-out')} /></IconButton>
          <IconButton label="Ajustar a pantalla" onClick={onFit}><MaximizeIcon /></IconButton>
          <IconButton label="Ampliar" onClick={() => onZoom(1.25)} disabled={zoom >= 5}><Icon src={planIcon('zoom-in')} /></IconButton>
        </ButtonGroup>
        <span className="pv-tool-label text-muted-foreground min-w-10 text-right text-xs tabular-nums" aria-label="Zoom actual">{Math.round(zoom * 100)} %</span>
        <Separator orientation="vertical" className="mx-1 h-4 self-center" />
        <IconButton label="Capas" onClick={() => onOpen('layers')} aria-pressed={active === 'layers'}><Icon src={planIcon('Capas')} /></IconButton>
      </div>
    </footer>
  )
}

export function Choice({ label, value, options, onChange, className }: {
  label: string; value: string; options: { value: string; label: string }[]; onChange: (value: string) => void; className?: string
}) {
  return (
    <Select items={options} value={value} onValueChange={next => { if (next !== null) onChange(next) }}>
      <SelectTrigger aria-label={label} className={className} size="sm"><SelectValue /></SelectTrigger>
      <SelectContent>
        {options.map(option => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
      </SelectContent>
    </Select>
  )
}
export const choices = (values: readonly string[]) => values.map(value => ({ value, label: value }))

export function RoomChoice({ rooms, value, onChange }: { rooms: string[]; value: string; onChange: (value: string) => void }) {
  return (
    <Combobox items={rooms} value={value} onValueChange={next => { if (next) onChange(next) }}>
      <ComboboxInput className="w-full" aria-label="Estancia" placeholder="Buscar estancia" />
      <ComboboxContent>
        <ComboboxEmpty>No hay estancias que coincidan.</ComboboxEmpty>
        <ComboboxList>{(room: string) => <ComboboxItem key={room} value={room}>{room}</ComboboxItem>}</ComboboxList>
      </ComboboxContent>
    </Combobox>
  )
}

export function UtilityButtons({ dark, onTheme, onUpload, onReset }: {
  dark: boolean; onTheme: () => void; onUpload: () => void; onReset: () => void
}) {
  return <div className="flex shrink-0 items-center gap-1">
    <IconButton label="Cargar plano de prueba" onClick={onUpload}><UploadIcon /></IconButton>
    <IconButton label={dark ? 'Modo claro' : 'Modo oscuro'} onClick={onTheme}>{dark ? <SunIcon /> : <MoonIcon />}</IconButton>
    <IconButton label="Restablecer prueba" onClick={onReset}><RotateCcwIcon /></IconButton>
  </div>
}
