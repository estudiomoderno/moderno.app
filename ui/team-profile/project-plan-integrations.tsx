import { useRef, useState } from "react"
import { PlusIcon } from "lucide-react"
import { Pattern as ProjectPlansEmpty } from "./project-plans-empty"
import { Button } from "./vendor/reui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "./vendor/reui/dialog"
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "./vendor/reui/item"
import { Separator } from "./vendor/reui/separator"
import { Tooltip, TooltipContent, TooltipTrigger } from "./vendor/reui/tooltip"

const providers = [
  { name: "Rayon Design", description: "Vincula tus planos de Rayon.", logo: "/brand/planos/integraciones/rayon.avif" },
  { name: "AutoCAD", description: "Vincula tus planos de AutoCAD.", logo: null },
]

// ReUI Base Nova c-item-11. The demo content is replaced with the two plan providers.
// https://reui.io/r/base-nova/c-item-11.json · SHA-256: 4be1997087941964bb31c3e359bb1b5f71790468189be9c2e2118e3c7bcb0bed
function PlanIntegrationOptions({ onRayon }: { onRayon?: () => void }) {
  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-2">
      <div className="text-muted-foreground flex items-center gap-3 text-xs">
        <Separator className="min-w-0 flex-1" data-horizontal="" />
        <span>O vincula tus planos</span>
        <Separator className="min-w-0 flex-1" data-horizontal="" />
      </div>
      <ItemGroup className="@container" aria-label="Integraciones de planos">
        {providers.map(provider => (
          <Item key={provider.name} variant="outline" size="xs" role="listitem" className="flex-nowrap">
            {provider.logo && (
              <ItemMedia variant="icon" className="relative min-w-4 max-w-10 grow basis-0 self-stretch! translate-y-0!">
                <img src={provider.logo} alt="" className="absolute inset-0 size-full object-contain" />
              </ItemMedia>
            )}
            <ItemContent className="min-w-0 @min-[290px]:grow-0 @min-[290px]:basis-[max-content]">
                <ItemTitle>{provider.name}</ItemTitle>
              <ItemDescription>{provider.description}</ItemDescription>
            </ItemContent>
            <ItemActions className="ml-auto">
              <Button variant="outline" size="sm" disabled={provider.name !== "Rayon Design" || !onRayon}
                onClick={provider.name === "Rayon Design" ? onRayon : undefined}
                aria-label={provider.name === "Rayon Design" ? "Vincular plano de Rayon" : "Vincular " + provider.name}>
                {provider.name === "Rayon Design" ? "Vincular plano de Rayon" : "Vincular"}
              </Button>
            </ItemActions>
          </Item>
        ))}
      </ItemGroup>
    </div>
  )
}

export function ProjectPlansStart({ onUpload, onRayon, showIntegrations = true }: {
  onUpload: (files: File[]) => void;
  onRayon?: () => void;
  showIntegrations?: boolean;
}) {
  return (
    <div className="mx-auto w-full max-w-[30rem]" data-plan-start="">
      <ProjectPlansEmpty onUpload={onUpload} />
      {showIntegrations && <div className="px-4 pb-4"><PlanIntegrationOptions onRayon={onRayon} /></div>}
    </div>
  )
}

export function ProjectPlanAdd({ busy, onAdd, onRayon, container }: {
  busy: boolean;
  onAdd: (files: File[]) => void;
  onRayon?: () => void;
  container: HTMLElement;
}) {
  const [open, setOpen] = useState(false)
  const input = useRef<HTMLInputElement>(null)

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Tooltip>
        <TooltipTrigger render={<DialogTrigger render={
          <Button type="button" variant="ghost" size="icon-xs" aria-label="Añadir plano" className="text-muted-foreground hover:text-foreground" disabled={busy} />
        } />}>
          <PlusIcon aria-hidden="true" />
        </TooltipTrigger>
        <TooltipContent container={container}>Añadir plano</TooltipContent>
      </Tooltip>
      <DialogContent container={container}>
        <DialogHeader>
          <DialogTitle>Añadir plano</DialogTitle>
        </DialogHeader>
        <div className="flex items-center justify-between gap-2">
          <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => input.current?.click()}>
            Subir archivos
          </Button>
          <span className="text-muted-foreground text-xs">PDF, DWG</span>
          <input ref={input} type="file" accept=".pdf,.dwg" aria-label="Añadir archivos de planos" multiple hidden onChange={event => {
            const files = Array.from(event.currentTarget.files ?? [])
            event.currentTarget.value = ""
            if (files.length === 0) return
            setOpen(false)
            onAdd(files)
          }} />
        </div>
        <PlanIntegrationOptions onRayon={onRayon ? () => { setOpen(false); queueMicrotask(onRayon) } : undefined} />
      </DialogContent>
    </Dialog>
  )
}
