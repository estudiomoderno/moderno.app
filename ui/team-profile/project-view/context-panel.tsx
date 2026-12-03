import type { ReactNode } from 'react'
import { ArrowLeftIcon, XIcon } from 'lucide-react'
import { Button } from '../vendor/reui/button'
import { ScrollArea } from '../vendor/reui/scroll-area'
import { Sheet, SheetContent, SheetClose, SheetHeader, SheetTitle, SheetDescription } from '../vendor/reui/sheet'
import { Field, FieldContent, FieldDescription, FieldLabel } from '../vendor/reui/field'
import { Switch } from '../vendor/reui/switch'
import type { Layer, Trial } from './model'

type PanelProps = { title: string; mobile: boolean; wide?: boolean; children: ReactNode; onClose: () => void; onBack?: () => void }

// ReUI Pro sheet-9 · same inset sheet, fixed header, and ScrollArea as the source.
export function ContextPanel({ title, mobile, wide, children, onClose, onBack }: PanelProps) {
  const back = onBack && <Button variant="ghost" size="icon-sm" aria-label="Volver al listado" onClick={onBack}><ArrowLeftIcon /></Button>
  const scroll = <div className="min-h-0 flex-1">
    <ScrollArea className="h-full">
      <div className="flex min-h-full min-w-0 flex-col px-2 pt-2 pb-6">{children}</div>
    </ScrollArea>
  </div>
  if (!mobile) return (
    <aside className="pv-panel" data-wide={wide} aria-labelledby="pv-panel-title">
      <div className="flex min-h-12 shrink-0 items-center justify-between gap-2 border-b px-4">
        <div className="flex min-w-0 items-center gap-2">{back}<h2 id="pv-panel-title" className="text-base font-semibold">{title}</h2></div>
        <Button type="button" variant="ghost" size="icon-sm" aria-label="Cerrar panel" onClick={onClose}><XIcon /></Button>
      </div>
      {scroll}
    </aside>
  )
  return (
    <Sheet open onOpenChange={open => { if (!open) onClose() }}>
      <SheetContent side="bottom" showCloseButton={false}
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

const layerOptions: { id: Layer; label: string; description: string }[] = [
  { id: 'purchases', label: 'Compras', description: 'Referencias de productos en el plano.' },
  { id: 'visits', label: 'Visitas', description: 'Observaciones registradas en obra.' },
  { id: 'annotations', label: 'Anotaciones', description: 'Notas de trabajo sobre el plano.' },
]

// ReUI Pro sheet-6 · original view customizer switch rows in the shared panel.
export function Layers({ values, onChange }: { values: Trial['layers']; onChange: (id: Layer, checked: boolean) => void }) {
  return <div className="px-3">
    {layerOptions.map(item => {
      const switchId = 'view-customizer-' + item.id
      return <Field key={item.id} orientation="horizontal" className="border-b py-3 last:border-b-0">
        <FieldContent className="min-w-0 gap-0.5">
          <FieldLabel htmlFor={switchId} className="cursor-pointer truncate text-sm font-medium">{item.label}</FieldLabel>
          <FieldDescription className="text-muted-foreground truncate text-xs">{item.description}</FieldDescription>
        </FieldContent>
        <Switch id={switchId} size="sm" checked={values[item.id]} onCheckedChange={checked => onChange(item.id, checked)} />
      </Field>
    })}
  </div>
}
