import { Button } from "./vendor/reui/button"
import { Alert, AlertTitle } from "./vendor/reui/alert"
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuTrigger } from "./vendor/reui/context-menu"

export function ProjectTaskPlanLayer({ container, markers, onOpen, onCreate }: {
  container: HTMLElement
  markers: { id: string; title: string; x: number; y: number }[]
  onOpen: (id: string) => void
  onCreate: () => void
}) {
  return (
    <>
      {markers.map(marker => <Button key={marker.id} type="button" size="icon-sm" variant="outline"
        className="bg-background pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2"
        style={{ left: marker.x * 100 + "%", top: marker.y * 100 + "%" }}
        data-task-marker={marker.id} aria-label={"Abrir tarea: " + marker.title} title={marker.title}
        onClick={() => onOpen(marker.id)}>
        <img src="/brand/planos/check-square-offset-light.svg" alt="" className="size-5 dark:invert" />
      </Button>)}
      <ContextMenu>
        <ContextMenuTrigger render={<span />} className="pointer-events-none absolute start-0 top-0 size-px" aria-hidden="true" tabIndex={-1} />
        <ContextMenuContent className="pointer-events-auto min-w-40" container={container}>
          <ContextMenuItem onClick={onCreate}>Crear tarea aquí</ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>
    </>
  )
}

export function ProjectTaskPlacement({ onCancel }: { onCancel: () => void }) {
  return (
    <Alert className="flex items-center justify-between gap-2">
      <AlertTitle>Marca un punto en el plano</AlertTitle>
      <Button type="button" variant="ghost" size="sm" onClick={onCancel}>Cancelar</Button>
    </Alert>
  )
}
