import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { FolderOpenIcon, PanelLeftIcon, PlusIcon, XIcon } from 'lucide-react'
import { Button } from '../vendor/reui/button'
import { Combobox, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxList, ComboboxTrigger } from '../vendor/reui/combobox'
import { ScrollArea, ScrollBar } from '../vendor/reui/scroll-area'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../vendor/reui/tabs'
import { Tooltip, TooltipContent, TooltipTrigger } from '../vendor/reui/tooltip'
import { IconButton } from './controls'
import { demoProjects, type DemoProject } from './model'
import { nativeEditorIsOpen } from './native-pane'

type OpenProjects = { open: string[]; active: string | null; visited: string[] }
const initialTabs: OpenProjects = {
  open: demoProjects.slice(0, 2).map(project => project.id),
  active: demoProjects[0].id,
  visited: [demoProjects[0].id],
}

function selectProject(tabs: OpenProjects, id: string | null): OpenProjects {
  if (!id) return { ...tabs, active: null }
  return {
    open: tabs.open.includes(id) ? tabs.open : [...tabs.open, id],
    active: id,
    visited: tabs.visited.includes(id) ? tabs.visited : [...tabs.visited, id],
  }
}

// ReUI Combobox with the same button/popover pattern as the document project picker.
function AddProject({ onSelect }: { onSelect: (id: string) => boolean }) {
  const [open, setOpen] = useState(false)
  return <Combobox<DemoProject> items={demoProjects} value={null} open={open} onOpenChange={setOpen}
    itemToStringLabel={project => project.code + ' ' + project.name}
    onValueChange={project => { if (project && onSelect(project.id)) setOpen(false) }}>
    <Tooltip>
      <TooltipTrigger render={<ComboboxTrigger aria-label="Abrir otro proyecto"
        className="[&>svg:last-child]:hidden" render={<Button type="button" variant="ghost" size="icon-sm" />} />}>
        <PlusIcon />
      </TooltipTrigger>
      <TooltipContent>Abrir otro proyecto</TooltipContent>
    </Tooltip>
    <ComboboxContent align="end" className="w-[min(18rem,var(--available-width))] min-w-0" aria-label="Proyectos de prueba">
      <ComboboxInput aria-label="Buscar proyecto de prueba" placeholder="Código o nombre…" showTrigger={false} />
      <ComboboxEmpty>No hay proyectos que coincidan.</ComboboxEmpty>
      <ComboboxList>
        {(project: DemoProject) => <ComboboxItem key={project.id} value={project} aria-label={project.name}>
          <div className="min-w-0 whitespace-normal">
            <div>{project.name}</div>
            <div className="text-muted-foreground text-xs">{project.code}</div>
          </div>
        </ComboboxItem>}
      </ComboboxList>
    </ComboboxContent>
  </Combobox>
}

export function ProjectTabs({ onMenu, children }: {
  onMenu?: () => void
  children: (project: DemoProject, active: boolean, header: HTMLDivElement | null) => ReactNode
}) {
  const [tabs, setTabs] = useState(initialTabs)
  const [header, setHeader] = useState<HTMLDivElement | null>(null)
  const [message, setMessage] = useState('')
  const workspace = useRef<HTMLDivElement>(null)
  const focusTab = useRef(false)

  useLayoutEffect(() => {
    const target = workspace.current?.querySelector<HTMLElement>('[role=tab][aria-selected=true]')
    target?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    if (focusTab.current) {
      (target ?? workspace.current?.querySelector<HTMLElement>('button[aria-label="Abrir otro proyecto"]'))?.focus({ preventScroll: true })
      focusTab.current = false
    }
  }, [tabs])

  function canLeave() {
    const activeFrame = workspace.current?.querySelector<HTMLIFrameElement>('[role=tabpanel]:not([inert]) .pv-native-frame') ?? null
    if (!nativeEditorIsOpen(activeFrame)) return true
    setMessage('Guarda o cierra la ventana de edición antes de cambiar de proyecto.')
    return false
  }

  function openProject(id: string) {
    if (id !== tabs.active && !canLeave()) return false
    setMessage('')
    setTabs(current => selectProject(current, id))
    return true
  }

  function closeProject(id: string) {
    if (id === tabs.active && !canLeave()) return
    focusTab.current = true
    setMessage('')
    setTabs(current => {
      const index = current.open.indexOf(id)
      const next = id === current.active ? current.open[index + 1] ?? current.open[index - 1] ?? null : current.active
      return selectProject({ ...current, open: current.open.filter(value => value !== id) }, next)
    })
  }

  return <Tabs ref={workspace} value={tabs.active} onValueChange={id => { if (typeof id === 'string') openProject(id) }}
    className="pv-workspace" aria-label="Vista proyecto">
    <header className="pv-workspace-header bg-background border-b">
      <div className="pv-tabs-row">
        {onMenu && <IconButton label="Menú principal" className="shrink-0" onClick={onMenu}><PanelLeftIcon /></IconButton>}
        {/* ReUI c-scroll-area-2 · one horizontal viewport for the icon tabs from c-tabs-5. */}
        <ScrollArea className="pv-tab-scroll">
          <TabsList aria-label="Proyectos abiertos" className="pv-tabs-list">
            {tabs.open.map(id => {
              const project = demoProjects.find(item => item.id === id)!
              return <div key={id} role="presentation" className="pv-project-tab">
                <Tooltip>
                  <TooltipTrigger render={<TabsTrigger value={id} className="min-w-0" onKeyDown={event => {
                    if (event.key === 'Delete') { event.preventDefault(); closeProject(id) }
                  }} />}>
                    <FolderOpenIcon aria-hidden="true" />
                    <span className="pv-tab-name truncate">{project.name}</span>
                  </TooltipTrigger>
                  <TooltipContent>{project.name}</TooltipContent>
                </Tooltip>
                <IconButton label={'Cerrar pestaña de ' + project.name} size="icon-xs" className="shrink-0" onClick={() => closeProject(id)}>
                  <XIcon />
                </IconButton>
              </div>
            })}
          </TabsList>
          <ScrollBar orientation="horizontal" />
        </ScrollArea>
        <AddProject onSelect={openProject} />
      </div>
      {tabs.active && <div className="pv-header-controls" ref={setHeader} />}
    </header>
    {message && <p role="alert" className="bg-background text-destructive border-b px-3 py-1 text-xs">{message}</p>}
    {!tabs.active && <div className="text-muted-foreground grid flex-1 place-content-center p-4 text-center text-sm">Usa «Abrir otro proyecto» para volver al plano.</div>}
    {tabs.visited.map(id => {
      const project = demoProjects.find(item => item.id === id)!
      const active = tabs.active === id
      return <TabsContent key={id} value={id} keepMounted className="pv-project-content">
        {children(project, active, active ? header : null)}
      </TabsContent>
    })}
  </Tabs>
}
