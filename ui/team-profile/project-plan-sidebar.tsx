import { useMemo, useRef } from "react"
import { hotkeysCoreFeature, syncDataLoaderFeature } from "@headless-tree/core"
import { useTree } from "@headless-tree/react"
import { ChevronDownIcon, EllipsisVerticalIcon, FilesIcon, HardHatIcon, HistoryIcon, ListChecksIcon, MapIcon, MessagesSquareIcon, NotebookPenIcon, PencilIcon, PlusIcon, ShoppingCartIcon, StickyNoteIcon, UploadIcon, WalletIcon } from "lucide-react"
import { InnerSidebar, InnerNavButton } from "./licensed/project-plan-sidebar"
import { Button } from "./vendor/reui/button"
import { ButtonGroup } from "./vendor/reui/button-group"
import { Checkbox } from "./vendor/reui/checkbox"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "./vendor/reui/collapsible"
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem,
  DropdownMenuLabel, DropdownMenuPortal, DropdownMenuSeparator, DropdownMenuSub,
  DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger,
} from "./vendor/reui/dropdown-menu"
import { ScrollArea } from "./vendor/reui/scroll-area"
import { Separator } from "./vendor/reui/separator"
import { Tooltip, TooltipContent, TooltipTrigger } from "./vendor/reui/tooltip"
import { Tree, TreeItem, TreeItemLabel } from "./vendor/reui/tree"

type Version = { key: string; name: string; version: number; available: boolean }
type Plan = Version & { active: boolean; history: Version[] }
type Layer = { name: string; visible: boolean }
type SidebarProps = {
  plans: Plan[];
  cadLayers: Layer[];
  projectLayers: Layer[];
  expanded: { dwg: boolean; project: boolean };
  onExpand: (section: "dwg" | "project", open: boolean) => void;
  busy: boolean;
  onSelect: (key: string) => void;
  onAdd: (files: File[]) => void;
  onUpdate: (key: string, file: File) => void;
  onEdit: (key: string) => void;
  onCadLayer: (name: string, visible: boolean) => void;
  onProjectLayer: (name: string, visible: boolean) => void;
  container: HTMLElement;
}

function PlanIcon() {
  return <MapIcon aria-hidden="true" />
}

// ReUI c-tree-7 (base-nova). The catalogue's sample permissions become plan layers.
function LayerTree({ title, layers, onChange }: { title: string; layers: Layer[]; onChange: (name: string, enabled: boolean) => void }) {
  const items = useMemo(() => new Map(layers.map((layer, index) => ["layer-" + index, layer])), [layers])
  const indent = 24
  const tree = useTree({
    indent,
    rootItemId: "layers",
    getItemName: item => item.getItemData()?.name ?? title,
    isItemFolder: item => item.getId() === "layers",
    dataLoader: {
      getItem: id => items.get(id),
      getChildren: id => id === "layers" ? [...items.keys()] : [],
    },
    features: [syncDataLoaderFeature, hotkeysCoreFeature],
  })

  return (
    <div className="mx-auto w-full grow place-self-start lg:w-xs lg:max-w-full">
      <Tree indent={indent} tree={tree} toggleIconType="plus-minus" aria-label={title}>
        {tree.getItems().map(item => {
          const layer = items.get(item.getId())
          if (!layer) return null
          return (
            <TreeItem key={item.getId()} item={item} render={<div />}>
              <TreeItemLabel className="not-in-data-[folder=true]:ps-5">
                <span className="flex items-center gap-2">
                  <Checkbox
                    aria-label={layer.name}
                    checked={layer.visible}
                    onCheckedChange={enabled => onChange(layer.name, enabled)}
                    className="size-3.5"
                    onClick={event => event.stopPropagation()}
                  />
                  <span className="min-w-0 break-words">{layer.name}</span>
                </span>
              </TreeItemLabel>
            </TreeItem>
          )
        })}
      </Tree>
    </div>
  )
}

// ReUI c-dropdown-menu-12 (base-nova), with the original trigger and grouped actions.
function PlanActions({ plan, busy, onUpdate, onEdit, onSelect, container }: Pick<SidebarProps, "busy" | "onUpdate" | "onEdit" | "onSelect" | "container"> & { plan: Plan }) {
  const updateInput = useRef<HTMLInputElement>(null)
  return (
    <div className="flex flex-none items-center justify-center">
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="outline" size="icon" aria-label={"Opciones de " + plan.name} disabled={busy} />}>
          <EllipsisVerticalIcon aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-48" align="end" container={container}>
          <DropdownMenuGroup>
            <DropdownMenuLabel>Acciones del plano</DropdownMenuLabel>
            <DropdownMenuItem onClick={() => updateInput.current?.click()}><UploadIcon />Actualizar plano</DropdownMenuItem>
            <DropdownMenuItem onClick={() => onEdit(plan.key)}><PencilIcon />Editar datos</DropdownMenuItem>
          </DropdownMenuGroup>
          {plan.history.length > 0 && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger><HistoryIcon />Versiones anteriores</DropdownMenuSubTrigger>
                  <DropdownMenuPortal container={container}>
                    <DropdownMenuSubContent className="max-w-60">
                      {plan.history.map(version => (
                        <DropdownMenuItem key={version.key} disabled={!version.available} onClick={() => onSelect(version.key)}>
                          <span className="truncate" title={version.name}>{version.version} · {version.name}</span>
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuSubContent>
                  </DropdownMenuPortal>
                </DropdownMenuSub>
              </DropdownMenuGroup>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <input ref={updateInput} type="file" accept=".pdf,.dwg" aria-label={"Actualizar " + plan.name} hidden onChange={event => {
        const file = event.currentTarget.files?.[0]
        event.currentTarget.value = ""
        if (file) onUpdate(plan.key, file)
      }} />
    </div>
  )
}

export function ProjectPlanSidebar(props: SidebarProps) {
  const input = useRef<HTMLInputElement>(null)
  const content = (
    <div className="max-h-full min-h-0 grow">
      <ScrollArea className="h-full grow">
        <nav className="flex flex-col gap-2.5 px-2 pt-4 pb-3" aria-label="Planos y capas">
          <div className="flex flex-col gap-1">
            <div className="text-muted-foreground flex h-6 items-center px-2 text-xs">
              <span>Planos</span>
              <span className="ml-auto flex items-center">
                <Tooltip>
                  <TooltipTrigger render={<Button type="button" variant="ghost" size="icon-xs" aria-label="Añadir plano" className="text-muted-foreground hover:text-foreground" disabled={props.busy} onClick={() => input.current?.click()} />}>
                    <PlusIcon aria-hidden="true" />
                  </TooltipTrigger>
                  <TooltipContent container={props.container}>Añadir plano</TooltipContent>
                </Tooltip>
                <input ref={input} type="file" accept=".pdf,.dwg" aria-label="Añadir archivos de planos" multiple hidden onChange={event => {
                  const files = Array.from(event.currentTarget.files ?? [])
                  event.currentTarget.value = ""
                  props.onAdd(files)
                }} />
              </span>
            </div>
            <div className="flex flex-col gap-0.5">
              {props.plans.map(plan => (
                <div key={plan.key} className="flex items-center gap-1">
                  <div className="min-w-0 flex-1" title={plan.name} aria-current={plan.active ? "true" : undefined}>
                    <InnerNavButton
                      item={{ label: plan.name, icon: <PlanIcon /> }}
                      isActive={plan.active}
                      onClick={() => props.onSelect(plan.key)}
                    />
                  </div>
                  <PlanActions {...props} plan={plan} />
                </div>
              ))}
            </div>
          </div>
          {props.cadLayers.length > 0 && (
            <LayerSection title="Capas DWG" icon="stack-light" layers={props.cadLayers} onChange={props.onCadLayer}
              open={props.expanded.dwg} onOpenChange={open => props.onExpand("dwg", open)} />
          )}
          <LayerSection title="Capas del proyecto" icon="cards-three-light" layers={props.projectLayers} onChange={props.onProjectLayer}
            open={props.expanded.project} onOpenChange={open => props.onExpand("project", open)} />
        </nav>
      </ScrollArea>
    </div>
  )
  return (
    <div className="bg-muted dark:bg-background flex h-full flex-col overflow-hidden">
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <InnerSidebar label="Planos">{content}</InnerSidebar>
        <div className="bg-muted dark:bg-background border-border/60 flex flex-1 grow flex-col overflow-hidden border-l md:hidden">{content}</div>
      </div>
      <div className="shrink-0 pb-[var(--studio-plan-zoom-clearance,0px)] has-[[data-plan-zoom]:empty]:hidden">
        <Separator data-horizontal="" />
        <div data-plan-zoom className="flex justify-center p-2" />
      </div>
    </div>
  )
}

// ReUI c-collapsible-3: keep the original chevron and panel transition.
function LayerSection({ title, icon, layers, onChange, open, onOpenChange }: {
  title: string; icon: string; layers: Layer[]; onChange: (name: string, visible: boolean) => void;
  open: boolean; onOpenChange: (open: boolean) => void;
}) {
  return (
    <Collapsible render={<section />} className="flex flex-col gap-1" aria-label={title}
      open={open} onOpenChange={onOpenChange}>
      <CollapsibleTrigger render={<Button type="button" variant="ghost" size="xs" className="text-muted-foreground h-6 w-full justify-between px-2 font-normal" />}>
        <span className="flex items-center gap-2">
          <img src={"/brand/planos/" + icon + ".svg"} alt="" className="size-4 dark:invert" />
          <span>{title}</span>
        </span>
        <ChevronDownIcon aria-hidden="true" className="text-muted-foreground size-4 shrink-0 transition-transform in-aria-expanded:rotate-180" />
      </CollapsibleTrigger>
      <CollapsibleContent className="h-(--collapsible-panel-height) overflow-hidden transition-[height] duration-200 ease-out data-ending-style:h-0 data-starting-style:h-0 motion-reduce:transition-none">
        <LayerTree title={title} layers={layers} onChange={onChange} />
      </CollapsibleContent>
    </Collapsible>
  )
}

export function ProjectPlanDock({ section, open, onPlans, onTasks, onShopping, onWork, onDiary, onNotes, onDocuments, onFinance, onConversation, conversationUnread, container }: {
  section: string; open?: boolean; onPlans: () => void; onTasks: () => void; onShopping: () => void; onWork: () => void; onDiary?: () => void; onNotes: () => void; onDocuments: () => void; onFinance?: () => void; onConversation?: () => void; conversationUnread: number; container: HTMLElement;
}) {
  return (
    <div className="studio-dock bg-background text-foreground flex items-center gap-1">
      <ButtonGroup aria-label="Herramientas del proyecto">
        <Tooltip>
          <TooltipTrigger render={
            <Button type="button" variant={open || section === "planos" && open === undefined ? "secondary" : "ghost"}
              size="icon-sm" aria-label="Planos" aria-expanded={open} aria-pressed={open === undefined ? section === "planos" : undefined}
              aria-controls={open === undefined ? undefined : "studio-plan-sidebar"} onClick={onPlans} />
          }>
            <PlanIcon />
          </TooltipTrigger>
          <TooltipContent container={container}>Planos</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger render={<Button type="button" variant={section === "tareas" ? "secondary" : "ghost"}
            size="icon-sm" aria-label="Tareas" aria-pressed={section === "tareas"} onClick={onTasks} />}>
            <ListChecksIcon aria-hidden="true" />
          </TooltipTrigger>
          <TooltipContent container={container}>Tareas</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger render={<Button type="button" variant={section === "listas" ? "secondary" : "ghost"}
            size="icon-sm" aria-label="Compras" aria-pressed={section === "listas"} onClick={onShopping} />}>
            <ShoppingCartIcon aria-hidden="true" />
          </TooltipTrigger>
          <TooltipContent container={container}>Compras</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger render={<Button type="button" variant={section === "obra" ? "secondary" : "ghost"}
            size="icon-sm" aria-label="Obra" aria-pressed={section === "obra"} onClick={onWork} />}>
            <HardHatIcon aria-hidden="true" />
          </TooltipTrigger>
          <TooltipContent container={container}>Obra</TooltipContent>
        </Tooltip>
        {onDiary && <Tooltip>
          <TooltipTrigger render={<Button type="button" variant={section === "diario" ? "secondary" : "ghost"}
            size="icon-sm" aria-label="Diario de obra" aria-pressed={section === "diario"} onClick={onDiary} />}>
            <NotebookPenIcon aria-hidden="true" />
          </TooltipTrigger>
          <TooltipContent container={container}>Diario de obra</TooltipContent>
        </Tooltip>}
        <Tooltip>
          <TooltipTrigger render={<Button type="button" variant={section === "notas" ? "secondary" : "ghost"}
            size="icon-sm" aria-label="Notas" aria-pressed={section === "notas"} onClick={onNotes} />}>
            <StickyNoteIcon aria-hidden="true" />
          </TooltipTrigger>
          <TooltipContent container={container}>Notas</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger render={<Button type="button" variant={section === "archivos" ? "secondary" : "ghost"}
            size="icon-sm" aria-label="Documentos" aria-pressed={section === "archivos"} onClick={onDocuments} />}>
            <FilesIcon aria-hidden="true" />
          </TooltipTrigger>
          <TooltipContent container={container}>Documentos</TooltipContent>
        </Tooltip>
        {onFinance && <Tooltip>
          <TooltipTrigger render={<Button type="button" variant={section === "fin" ? "secondary" : "ghost"}
            size="icon-sm" aria-label="Finanzas" aria-pressed={section === "fin"} onClick={onFinance} />}>
            <WalletIcon aria-hidden="true" />
          </TooltipTrigger>
          <TooltipContent container={container}>Finanzas</TooltipContent>
        </Tooltip>}
        {onConversation && <Tooltip>
          <TooltipTrigger render={<Button type="button" variant={section === "conversaciones" ? "secondary" : "ghost"}
            size="icon-sm" className="relative" aria-label="Conversaciones" aria-description={conversationUnread ? conversationUnread + " sin leer" : undefined}
            aria-pressed={section === "conversaciones"} onClick={onConversation} />}>
            <MessagesSquareIcon aria-hidden="true" />
            {conversationUnread > 0 && <span aria-hidden="true" className="bg-primary absolute end-0.5 top-0.5 size-1.5 rounded-full" />}
          </TooltipTrigger>
          <TooltipContent container={container}>{conversationUnread ? "Conversaciones · " + conversationUnread + " sin leer" : "Conversaciones"}</TooltipContent>
        </Tooltip>}
      </ButtonGroup>
    </div>
  )
}
