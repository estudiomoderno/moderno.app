import type { ComponentProps, ReactNode } from 'react'
import { Button } from '../vendor/reui/button'
import { ButtonGroup } from '../vendor/reui/button-group'
import { Separator } from '../vendor/reui/separator'
import { ToggleGroup, ToggleGroupItem } from '../vendor/reui/toggle-group'
import { Tooltip, TooltipContent, TooltipTrigger } from '../vendor/reui/tooltip'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../vendor/reui/select'
import { Combobox, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxList } from '../vendor/reui/combobox'
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '../vendor/reui/dropdown-menu'
import { ChevronLeftIcon, ChevronRightIcon, EllipsisIcon, MaximizeIcon, MoonIcon, RotateCcwIcon, SunIcon, UploadIcon } from 'lucide-react'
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

// Order and labels match projectTabsHtml in app/project-ui.js.
export const dockGroups = [
  [['tareas', 'Tareas', 'Tareas'], ['listas', 'Compras', 'Compras'], ['ai', 'AI Asistente', 'Ai Asistente'], ['conversaciones', 'Conversaciones', 'Conversacion']],
  [['planos', 'Planos', 'Planos'], ['obra', 'Obra', 'Obra'], ['diario', 'Diario', 'Diario'], ['calobra', 'Calendario', 'Calendario']],
  [['estudio', 'Estudio de Diseño', 'Estudio'], ['pres', 'Presentaciones', 'Presentaciones'], ['mediciones', 'Mediciones', 'Mediciones'], ['utilidades', 'Utilidades', 'Utilidades']],
  [['fin', 'Finanzas', 'Finanzas'], ['cliente', 'Portal Cliente', 'Portal Cliente'], ['archivos', 'Documentos', 'Documentos'], ['ajustes', 'Ajustes (Editar)', 'Ajustes']],
] as const
export type DockKey = typeof dockGroups[number][number][0]

// ReUI Pro whiteboard-1 · canvas control groups and tooltips, moved to Moderno's bottom dock.
export function Dock({ tool, placementAvailable, zoom, active, onTool, onZoom, onFit, onOpen, onProject, nativeActive }: {
  tool: Tool; placementAvailable: boolean; zoom: number; active?: string; nativeActive?: DockKey
  onTool: (value: Tool) => void; onZoom: (factor: number) => void; onFit: () => void; onOpen: (panel: 'layers') => void; onProject: (key: DockKey, title: string) => void
}) {
  return (
    <footer className="pv-tools" aria-label="Herramientas inferiores del proyecto">
      <nav className="pv-project-dock" aria-label="Menú inferior del proyecto">
        {dockGroups.map((entries, index) => <div key={index} className="pv-project-dock-group">
          {entries.map(([key, label, icon]) => {
            const unavailable = key === 'estudio' || key === 'mediciones'
            const shown = nativeActive === key || (key === 'listas' && ['purchases', 'purchase'].includes(active ?? ''))
              || key === 'planos' && ['plans', 'upload'].includes(active ?? '') || key === 'diario' && ['visits', 'visit', 'newVisit', 'observation'].includes(active ?? '')
            return <IconButton key={key} label={label} aria-pressed={shown} aria-disabled={unavailable || undefined}
              title={unavailable ? label + ' · No disponible todavía' : undefined} onClick={() => { if (!unavailable) onProject(key, label) }}>
              <Icon src={projectIcon(icon)} />
            </IconButton>
          })}
        </div>)}
      </nav>
      <div className="flex min-w-0 items-center gap-1 rounded-xl border bg-background p-1">
        <ToggleGroup aria-label="Herramienta del lienzo" value={tool === 'crop' ? [] : [tool]}
          onValueChange={(value: string[]) => { if (value[0]) onTool(value[0] as Tool) }}
          variant="outline" size="sm" spacing={0}>
          {tools.map(item => <ToolToggle key={item.id} value={item.id} label={item.label}
            disabled={item.id === 'place' && !placementAvailable} icon={<Icon src={planIcon(item.icon)} />} />)}
        </ToggleGroup>
        <Separator orientation="vertical" className="mx-1 h-4 self-center" />
        <ButtonGroup aria-label="Zoom del documento">
          <IconButton label="Alejar" onClick={() => onZoom(1 / 1.25)} disabled={zoom <= .5}><Icon src={planIcon('zoom-out')} /></IconButton>
          <IconButton label="Ajustar plano" onClick={onFit}><MaximizeIcon /></IconButton>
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

export function ProjectActions({ dark, onTheme, onUpload, onReset, pages, nativeOpen }: {
  dark: boolean; onTheme: () => void; onUpload: () => void; onReset: () => void
  pages?: { page: number; count: number; onPage: (page: number) => void }; nativeOpen: boolean
}) {
  return <DropdownMenu>
    <Tooltip>
      <TooltipTrigger render={<DropdownMenuTrigger render={<Button type="button" variant="ghost" size="icon-sm"
        className="shrink-0" aria-label="Acciones del proyecto" />} />}>
        <EllipsisIcon />
      </TooltipTrigger>
      <TooltipContent>Acciones del proyecto</TooltipContent>
    </Tooltip>
    <DropdownMenuContent align="end" className="w-52">
      {pages && <>
        <DropdownMenuGroup>
          <DropdownMenuLabel>Página {pages.page} de {pages.count}</DropdownMenuLabel>
          <DropdownMenuItem disabled={pages.page <= 1} onClick={() => pages.onPage(pages.page - 1)}><ChevronLeftIcon /> Página anterior</DropdownMenuItem>
          <DropdownMenuItem disabled={pages.page >= pages.count} onClick={() => pages.onPage(pages.page + 1)}><ChevronRightIcon /> Página siguiente</DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
      </>}
      <DropdownMenuItem disabled={nativeOpen} onClick={onUpload}><UploadIcon /> Cargar plano de prueba</DropdownMenuItem>
      <DropdownMenuItem onClick={onTheme}>{dark ? <SunIcon /> : <MoonIcon />}{dark ? 'Modo claro' : 'Modo oscuro'}</DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem disabled={nativeOpen} onClick={onReset}><RotateCcwIcon /> Restablecer prueba</DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
}
