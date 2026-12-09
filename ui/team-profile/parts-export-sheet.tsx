import { useId, useRef, useState } from "react"
import { CircleAlertIcon, FileTextIcon, UserRoundIcon } from "lucide-react"
import { RelaySheet } from "./licensed/relay-sheet"
import { Alert, AlertDescription } from "./vendor/reui/alert"
import { Button } from "./vendor/reui/button"
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "./vendor/reui/item"

type Part = { name: string; trade: string; phone: string; lines: number; total: string }

export function PartsExportSheet({ container, parts, onExport, onClose }: {
  container?: HTMLElement
  parts: Part[]
  onExport: (name: string) => Promise<void>
  onClose: () => void
}) {
  const formId = useId()
  const exportInProgress = useRef(false)
  const [exporting, setExporting] = useState<string | null>(null)
  const [errors, setErrors] = useState(() => new Map<string, string>())

  async function exportPart(name: string) {
    if (exportInProgress.current) return
    exportInProgress.current = true
    setExporting(name)
    setErrors(current => {
      const next = new Map(current)
      next.delete(name)
      return next
    })
    try {
      await onExport(name)
    } catch (error) {
      const message = error instanceof Error ? error.message : "No se pudo preparar el PDF."
      setErrors(current => new Map(current).set(name, message))
    } finally {
      exportInProgress.current = false
      setExporting(null)
    }
  }

  return (
    <RelaySheet container={container} title="Exportar partes a colaboradores" formId={formId} onClose={onClose}
      busy={exporting !== null} footer={false} fullScreenMobile className="sm:w-[min(36rem,calc(100vw-2rem))]"
      description="El parte usa el coste de cada línea. Si falta el coste, se usa el precio de venta y la línea se marca con un asterisco (*)">
      {parts.length ? (
        <ItemGroup className="gap-2" aria-label="Colaboradores">
          {parts.map(({ name, trade, phone, lines, total }) => {
            const detail = [trade, phone].filter(Boolean).join(" · ")
            const error = errors.get(name)
            // Base Nova c-item-2. Keep the outline Item, icon, content and action slots.
            return (
              <Item key={name} role="listitem" variant="outline"
                className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 lg:grid-cols-[minmax(0,1fr)_auto_auto]">
                <div className="flex min-w-0 items-center gap-3">
                  <ItemMedia variant="icon"><UserRoundIcon aria-hidden="true" /></ItemMedia>
                  <ItemContent className="min-w-0">
                    <ItemTitle title={name} className="block w-full truncate">{name}</ItemTitle>
                    {detail && <ItemDescription title={detail}>{detail}</ItemDescription>}
                  </ItemContent>
                </div>
                <ItemContent className="shrink-0 items-end text-right">
                  <ItemDescription>{lines} {lines === 1 ? "línea" : "líneas"}</ItemDescription>
                  <ItemDescription className="whitespace-nowrap">Total del parte</ItemDescription>
                  <ItemTitle className="whitespace-nowrap tabular-nums">{total}</ItemTitle>
                </ItemContent>
                <ItemActions className="justify-end max-lg:col-span-2">
                  <Button type="button" variant="outline" size="sm" disabled={exporting !== null} aria-busy={exporting === name}
                    onClick={() => void exportPart(name)}>
                    <FileTextIcon aria-hidden="true" />
                    {exporting === name ? "Preparando PDF…" : error ? "Reintentar exportación" : "Exportar su parte"}
                  </Button>
                </ItemActions>
                {error && <Alert variant="destructive" className="col-span-full">
                  <CircleAlertIcon aria-hidden="true" /><AlertDescription>{error}</AlertDescription>
                </Alert>}
              </Item>
            )
          })}
        </ItemGroup>
      ) : <p className="text-sm text-muted-foreground">Para exportar un parte, asigna un colaborador a alguna línea del presupuesto</p>}
    </RelaySheet>
  )
}
