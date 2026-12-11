// Moderno.app adaptation of the licensed form-3 layout, using the application document actions.
import { Fragment, useState, type ReactNode } from "react"
import { format, isValid, parseISO } from "date-fns"
import { es } from "date-fns/locale"
import { CalendarIcon, EyeIcon, EyeOffIcon, GripVerticalIcon, HashIcon, PencilIcon, PlusIcon, SaveIcon, Trash2Icon, XIcon } from "lucide-react"
import { InvoiceSection } from "./licensed/invoice-section"
import { Badge } from "./vendor/reui/badge"
import { Button } from "./vendor/reui/button"
import { Calendar } from "./vendor/reui/calendar"
import { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "./vendor/reui/card"
import { BudgetDateSelector } from "./vendor/reui/c-date-selector-2"
import { Combobox, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxList } from "./vendor/reui/combobox"
import { Field, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "./vendor/reui/field"
import { Input } from "./vendor/reui/input"
import { InputGroup, InputGroupAddon, InputGroupInput } from "./vendor/reui/input-group"
import { Popover, PopoverContent, PopoverTrigger } from "./vendor/reui/popover"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./vendor/reui/select"
import { Separator } from "./vendor/reui/separator"
import { Switch } from "./vendor/reui/switch"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./vendor/reui/table"
import { Textarea } from "./vendor/reui/textarea"

type Option = { value: string; label: string; detail?: string }
type Chapter = { label: string; heading: boolean; hidden: boolean; closed: boolean; subtotal: string; items: Line[] }
type Line = { index: number; name: string; detail: string; unit: string; quantity: number; price: number | string; total: string; hidden: boolean; internal: string }
type Adjustment = { id: string; label: string; on: boolean; percent: number }
type Measure = { label: string; amount: string }
type CostGroup = { label: string; sales: string; cost: string; gain: string; margin: string; missing: number }
type DocumentFormProps = {
  container: HTMLElement; invoice: boolean; title: string; reference: string; status: string; series: string
  brand: string; brands: Option[]; issuer: string; emitterTaxId: string; payment: string
  customer: string; customers: Option[]; project: string; projects: Option[]
  template: string; templates: Option[]
  number: number; date: string; endDate: string; legend: string; chapterSummary: boolean
  dateError?: string; endDateError?: string
  chapters: Chapter[]; adjustments: Adjustment[]; summary: Measure[]; costs: CostGroup[]
  onField: (field: string, value: string | number | boolean) => void
  onAction: (action: string, value?: string | number) => void
  onDropLine: (source: number, destination: number) => void
}

function FormField({ label, id, children }: { label: string; id: string; children: ReactNode }) {
  return <Field><FieldLabel htmlFor={id}>{label}</FieldLabel>{children}</Field>
}

function SelectField({ id, options, value, onChange, container }: {
  id: string; options: Option[]; value: string; onChange: (value: string) => void; container: HTMLElement
}) {
  return <Select items={options} value={value} onValueChange={next => { if (next !== null) onChange(next) }}>
    <SelectTrigger id={id} className="w-full"><SelectValue /></SelectTrigger>
    <SelectContent container={container} alignItemWithTrigger={false}>
      {options.map(option => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
    </SelectContent>
  </Select>
}

function SearchField({ id, placeholder, options, value, onChange, container }: {
  id: string; placeholder: string; options: Option[]; value: string; onChange: (value: string) => void; container: HTMLElement
}) {
  const selected = options.find(item => item.value === value) ?? null
  return <Combobox items={options} value={selected} itemToStringLabel={item => item.label}
    itemToStringValue={item => item.value} isItemEqualToValue={(a, b) => a.value === b.value}
    onValueChange={item => onChange(item?.value ?? "")}>
    <ComboboxInput id={id} placeholder={placeholder} className="w-full" showClear />
    <ComboboxContent container={container} className="w-(--anchor-width) min-w-(--anchor-width)">
      <ComboboxEmpty>Sin resultados</ComboboxEmpty>
      <ComboboxList>{(item: Option) => <ComboboxItem key={item.value} value={item}>
        <span className="flex min-w-0 flex-col">
          <span className="truncate">{item.label}</span>
          {item.detail && <span className="text-muted-foreground truncate text-xs">{item.detail}</span>}
        </span>
      </ComboboxItem>}</ComboboxList>
    </ComboboxContent>
  </Combobox>
}

function DocumentDate({ id, label, value, minimum, onChange, container }: {
  id: string; label: string; value: string; minimum?: string; onChange: (value: string) => void; container: HTMLElement
}) {
  const [open, setOpen] = useState(false)
  const parsed = parseISO(value);
  const date = isValid(parsed) ? parsed : undefined
  return <div className="flex min-w-0 gap-1.5">
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={<Button type="button" id={id} variant="outline"
        className="min-w-0 flex-1 justify-between font-normal" aria-label={label}>
        <span className="truncate">{date ? format(date, "LLL dd, y", { locale: es }) : "Elegir fecha"}</span>
        <CalendarIcon data-icon="inline-end" className="text-muted-foreground/80" />
      </Button>} />
      <PopoverContent className="w-auto p-0" align="start" container={container}>
        <Calendar mode="single" locale={es} selected={date} defaultMonth={date ?? (minimum ? parseISO(minimum) : undefined)}
          disabled={minimum ? { before: parseISO(minimum) } : undefined}
          onSelect={next => { if (next) { onChange(format(next, "yyyy-MM-dd")); setOpen(false) } }} />
      </PopoverContent>
    </Popover>
    {minimum && value && <Button type="button" size="icon" variant="ghost" aria-label={`Quitar ${label.toLowerCase()}`} onClick={() => onChange("")}><XIcon /></Button>}
  </div>
}

function NumericField({ label, value, onCommit, id, min = 0, max, step = "any" }: {
  label: string; value: number | string; onCommit: (value: number) => void; id?: string; min?: number; max?: number; step?: string
}) {
  const [text, setText] = useState<string | null>(null)
  return <Input id={id} aria-label={label} type="number" value={text ?? value} min={min} max={max} step={step}
    onChange={event => {
      setText(event.currentTarget.value)
      const candidate = event.currentTarget.valueAsNumber
      if (Number.isFinite(candidate) && candidate >= min && (max === undefined || candidate <= max)) onCommit(candidate)
    }}
    onBlur={event => {
      const candidate = event.currentTarget.valueAsNumber
      if (text !== null && Number.isFinite(candidate)) onCommit(Math.min(max ?? Infinity, Math.max(min, candidate)))
      setText(null)
    }}
    onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); event.currentTarget.blur() } }} />
}

function DocumentLines({ form }: { form: DocumentFormProps }) {
  const { chapters, onAction, onDropLine, onField } = form
  return <InvoiceSection title="Partidas" description="Organiza las líneas y los capítulos del documento."
    action={<Button type="button" variant="outline" onClick={() => onAction("addLine")}><PlusIcon data-icon="inline-start" />Añadir línea</Button>}>
    <div className="flex flex-wrap gap-2">
      <Button type="button" variant="outline" onClick={() => onAction("catalog")}>Catálogo</Button>
      <Button type="button" variant="outline" onClick={() => onAction("library")}>Biblioteca</Button>
      <Button type="button" variant="outline" onClick={() => onAction("projectItems")}>Fichas del proyecto</Button>
      {chapters.some(chapter => chapter.heading) && <>
        <Button type="button" variant="ghost" onClick={() => onAction("openChapters")}>Desplegar capítulos</Button>
        <Button type="button" variant="ghost" onClick={() => onAction("closeChapters")}>Plegar capítulos</Button>
      </>}
    </div>
    <div className="rounded-lg border">
      <Table aria-label="Partidas del documento" className="min-w-[820px]">
        <TableHeader><TableRow>
          <TableHead className="w-10"><span className="sr-only">Orden</span></TableHead>
          <TableHead className="w-[42%]">Partida</TableHead><TableHead className="w-24">Cantidad</TableHead>
          <TableHead className="w-36">Precio ud.</TableHead><TableHead className="w-32 text-right">Importe</TableHead>
          <TableHead className="w-28"><span className="sr-only">Acciones</span></TableHead>
        </TableRow></TableHeader>
        <TableBody>
          {chapters.length === 0 && <TableRow><TableCell colSpan={6} className="text-muted-foreground py-6 text-center">Añade una partida para empezar.</TableCell></TableRow>}
          {chapters.map(chapter => <Fragment key={chapter.label}>
            {chapter.heading && <TableRow className="bg-muted/40">
              <TableCell colSpan={4}>
                <Button type="button" variant="ghost" aria-expanded={!chapter.closed}
                  onClick={() => onAction("toggleChapter", chapter.label)}>{chapter.label}</Button>
              </TableCell>
              <TableCell className="text-right font-medium">{chapter.subtotal}</TableCell>
              <TableCell><Button type="button" variant="ghost" size="icon-sm"
                aria-label={(chapter.hidden ? "Mostrar " : "Ocultar ") + chapter.label}
                onClick={() => onAction("hideChapter", chapter.label)}>{chapter.hidden ? <EyeOffIcon /> : <EyeIcon />}</Button></TableCell>
            </TableRow>}
            {!chapter.closed && chapter.items.map(line => <TableRow key={line.index} className={line.hidden ? "opacity-60" : undefined}
              onDragOver={event => { if (event.dataTransfer.types.includes("application/moderno-line")) event.preventDefault() }}
              onDrop={event => {
                event.preventDefault()
                const value = event.dataTransfer.getData("application/moderno-line")
                if (value) onDropLine(Number(value), line.index)
              }}>
              <TableCell>
                <span draggable title="Arrastrar para mover" className="text-muted-foreground inline-flex cursor-grab p-1"
                  onDragStart={event => { event.dataTransfer.effectAllowed = "move"; event.dataTransfer.setData("application/moderno-line", String(line.index)) }}>
                  <GripVerticalIcon className="size-4" aria-hidden="true" />
                </span>
              </TableCell>
              <TableCell className="whitespace-normal">
                <button type="button" className="text-start font-medium break-words hover:underline"
                  onClick={() => onAction("editLine", line.index)}>{line.name || "Sin concepto"}</button>
                {line.detail && <p className="text-muted-foreground line-clamp-2 text-xs break-words">{line.detail}</p>}
                {line.internal && <p className="text-muted-foreground text-xs">Interno · {line.internal}</p>}
              </TableCell>
              <TableCell><NumericField label={`Cantidad de ${line.name}`} value={line.quantity}
                onCommit={value => onField("qty:" + line.index, value)} /><span className="text-muted-foreground text-xs">{line.unit}</span></TableCell>
              <TableCell><NumericField label={`Precio de ${line.name}`} value={line.price}
                onCommit={value => onField("price:" + line.index, value)} /></TableCell>
              <TableCell className="text-right tabular-nums">{line.total}</TableCell>
              <TableCell>
                <div className="flex justify-end gap-0.5">
                  <Button type="button" variant="ghost" size="icon-sm" aria-label={`Editar ${line.name}`} onClick={() => onAction("editLine", line.index)}><PencilIcon /></Button>
                  <Button type="button" variant="ghost" size="icon-sm" aria-label={(line.hidden ? "Mostrar " : "Ocultar ") + line.name}
                    onClick={() => onAction("hideLine", line.index)}>{line.hidden ? <EyeOffIcon /> : <EyeIcon />}</Button>
                  <Button type="button" variant="ghost" size="icon-sm" aria-label={`Quitar ${line.name}`} onClick={() => onAction("removeLine", line.index)}><Trash2Icon /></Button>
                </div>
              </TableCell>
            </TableRow>)}
          </Fragment>)}
        </TableBody>
      </Table>
    </div>
  </InvoiceSection>
}

function DocumentCostSummary({ costs, container }: { costs: CostGroup[]; container: HTMLElement }) {
  if (!costs.length) return null
  return <Popover>
    <PopoverTrigger render={<Button type="button" variant="outline">Resumen interno de ganancia</Button>} />
    <PopoverContent container={container} align="start" className="w-[min(32rem,calc(100vw-2rem))]">
      <Table aria-label="Ganancia por capítulo"><TableHeader><TableRow>
        {["Capítulo", "Venta", "Coste", "Ganancia", "Margen"].map(label => <TableHead key={label}>{label}</TableHead>)}
      </TableRow></TableHeader><TableBody>
        {costs.map((cost, index) => <TableRow key={index}>
          <TableCell>{cost.label}{cost.missing > 0 && <span className="text-muted-foreground block text-xs">{cost.missing} sin coste</span>}</TableCell>
          <TableCell>{cost.sales}</TableCell><TableCell>{cost.cost}</TableCell><TableCell>{cost.gain}</TableCell><TableCell>{cost.margin}</TableCell>
        </TableRow>)}
      </TableBody></Table>
      <p className="text-muted-foreground mt-2 text-xs">El margen solo incluye las líneas que tienen coste.</p>
    </PopoverContent>
  </Popover>
}

export function DocumentForm(form: DocumentFormProps) {
  const { invoice, title, reference, series, status, container, onAction, onField } = form
  return <div className="bg-background flex w-full min-w-0 flex-col">
    <header className="document-form-toolbar border-border bg-background sticky top-0 z-20 flex min-h-14 w-full shrink-0 items-center justify-between gap-3 border-b px-4 max-sm:flex-wrap max-sm:py-2">
      <div className="flex min-w-0 items-center gap-2">
        <Button type="button" variant="ghost" size="icon" aria-label={invoice ? "Volver a Facturas" : "Volver a Presupuestos"} onClick={() => onAction("back")}><XIcon /></Button>
        <Separator orientation="vertical" className="ms-2 me-4 h-4 w-px shrink-0" />
        <h1 className="text-foreground truncate text-base leading-5 font-medium">{title}</h1>
        <Badge variant="outline" className="hidden sm:inline-flex">{status}</Badge>
      </div>
      <div className="ms-auto flex shrink-0 items-center gap-2">
        <Button type="button" variant="ghost" onClick={() => onAction("preview")}><EyeIcon data-icon="inline-start" />Vista previa</Button>
        <Button type="button" variant="outline" aria-label="Guardar borrador" onClick={() => onAction("draft")}>
          <SaveIcon data-icon="inline-start" /><span className="max-sm:sr-only">Guardar borrador</span>
        </Button>
        <Button type="button" onClick={() => onAction("save")}>Guardar</Button>
      </div>
    </header>

    <div className="flex flex-1 justify-center px-4 py-7 sm:px-8 sm:py-9 lg:px-10">
      <div className="w-full min-w-0 max-w-5xl">
        <Card className="gap-0 p-0">
          <CardHeader className="gap-1 px-5 py-5 sm:px-6">
            <CardTitle>{invoice ? "Datos de la factura" : "Datos del presupuesto"}</CardTitle>
            <CardDescription>{reference}</CardDescription>
            <CardAction className="flex items-center gap-1.5 self-center"><Badge variant="outline">{status}</Badge></CardAction>
          </CardHeader>
          <Separator className="h-px" />
          <CardContent className="flex flex-col gap-7 px-5 py-5 sm:px-6 sm:py-6">
            <FieldSet className="gap-0">
              <FieldLegend className="sr-only">{title}</FieldLegend>
              <FieldGroup className="gap-7">
                <InvoiceSection title="Datos del documento" description="Emisor, destinatario, proyecto y referencia.">
                  <FieldGroup className="grid gap-4 md:grid-cols-2">
                    <FormField id="document-brand" label="Emisor (marca)">
                      <SelectField id="document-brand" value={form.brand} options={form.brands} container={container} onChange={value => onField("brand", value)} />
                      <span className="text-muted-foreground text-xs">{[form.issuer, form.emitterTaxId].filter(Boolean).join(" · ")}</span>
                    </FormField>
                    <FormField id="document-number" label="Número de serie">
                      <InputGroup>
                        <InputGroupAddon><HashIcon aria-hidden="true" />{series}</InputGroupAddon>
                        <InputGroupInput id="document-number" type="number" min="1" step="1" defaultValue={form.number}
                          onChange={event => {
                            const next = event.currentTarget.valueAsNumber
                            if (Number.isSafeInteger(next) && next >= 1 && next !== form.number) onField("number", next)
                          }}
                          onBlur={event => {
                            const value = event.currentTarget.valueAsNumber
                            const next = Number.isFinite(value) ? Math.max(1, Math.floor(value)) : form.number
                            event.currentTarget.value = String(next)
                            if (next !== form.number) onField("number", next)
                          }} />
                      </InputGroup>
                    </FormField>
                    <FormField id="document-customer" label={invoice ? "Cliente o proveedor" : "Cliente"}>
                      <SearchField id="document-customer" placeholder={invoice ? "Busca un cliente o proveedor…" : "Busca un cliente…"}
                        options={form.customers} value={form.customer} container={container} onChange={value => onField("customer", value)} />
                      <div className="flex flex-wrap gap-2">
                        <Button type="button" variant="outline" size="sm" disabled={!form.customer} onClick={() => onAction("editCustomer")}>Editar contacto</Button>
                        <Button type="button" variant="outline" size="sm" onClick={() => onAction("createCustomer")}>Nuevo contacto</Button>
                      </div>
                    </FormField>
                    <FormField id="document-project" label="Proyecto (opcional)">
                      <SearchField id="document-project" placeholder="Busca número o nombre del proyecto…"
                        options={form.projects} value={form.project} container={container} onChange={value => onField("project", value)} />
                    </FormField>
                    {form.templates.length > 0 && <FormField id="document-pdf-template" label="Plantilla PDF">
                      <SelectField id="document-pdf-template" value={form.template} options={form.templates} container={container}
                        onChange={value => onAction("template", value)} />
                    </FormField>}
                  </FieldGroup>
                </InvoiceSection>
                <Separator className="h-px" />
                <InvoiceSection title="Fechas y pago">
                  <FieldGroup className="grid gap-4 md:grid-cols-3">
                    <FormField id="document-date" label="Fecha de emisión">
                      {invoice
                        ? <DocumentDate id="document-date" label="Fecha de emisión" value={form.date}
                            container={container} onChange={value => onField("date", value)} />
                        : <BudgetDateSelector id="document-date" label="Fecha de emisión" value={form.date} required
                            error={form.dateError} container={container} onChange={value => onField("date", value)} />}
                      <FieldError id="document-date-error">{form.dateError}</FieldError>
                    </FormField>
                    <FormField id="document-end-date" label={invoice ? "Vencimiento del cobro" : "Válido hasta"}>
                      {invoice
                        ? <DocumentDate id="document-end-date" label="Vencimiento del cobro" value={form.endDate}
                            minimum={form.date} container={container} onChange={value => onField("end", value)} />
                        : <BudgetDateSelector id="document-end-date" label="Válido hasta" value={form.endDate}
                            minimum={form.date} error={form.endDateError} container={container} onChange={value => onField("end", value)} />}
                      <FieldError id="document-end-date-error">{form.endDateError}</FieldError>
                      {invoice && <Button type="button" variant="outline" size="sm" onClick={() => onAction("due30")}>+30 días</Button>}
                    </FormField>
                    <FormField id="document-payment" label="Transferencia (IBAN)">
                      <Input id="document-payment" value={form.payment} placeholder="—" readOnly />
                    </FormField>
                  </FieldGroup>
                </InvoiceSection>
                <Separator className="h-px" />
                <DocumentLines form={form} />
                <Separator className="h-px" />
                <InvoiceSection title="Importes y condiciones">
                  <div className="grid min-w-0 gap-5 lg:grid-cols-[1fr_21rem] lg:items-start">
                    <div className="flex min-w-0 flex-col gap-4">
                      {form.adjustments.map(adj => <div key={adj.id} className="document-adjustment grid grid-cols-[minmax(0,1fr)_5rem_auto] items-center gap-3">
                        <label className="text-sm font-medium" htmlFor={"document-toggle-" + adj.id}>{adj.label}</label>
                        <NumericField label={adj.label + " (%)"} value={adj.percent} max={adj.id === "disc" ? 100 : undefined}
                          onCommit={value => onField("percent:" + adj.id, value)} />
                        <Switch id={"document-toggle-" + adj.id} checked={adj.on} onCheckedChange={value => onField("toggle:" + adj.id, value)} />
                      </div>)}
                      <div className="flex items-center justify-between gap-3">
                        <label className="text-sm font-medium" htmlFor="document-chapter-summary">Resumir capítulos</label>
                        <Switch id="document-chapter-summary" checked={form.chapterSummary} onCheckedChange={value => onField("capSummary", value)} />
                      </div>
                      <FormField id="document-legend" label="Leyenda">
                        <Textarea id="document-legend" rows={3} defaultValue={form.legend} onChange={event => onField("legend", event.currentTarget.value)} />
                      </FormField>
                    </div>
                    <dl className="bg-background/70 grid gap-2.5 rounded-md border p-3 text-sm backdrop-blur-sm" data-document-totals>
                      {form.summary.map(row => <div key={row.label} className="flex justify-between gap-3 last:border-t last:pt-2 last:font-semibold">
                        <dt>{row.label}</dt><dd className="text-end tabular-nums">{row.amount}</dd>
                      </div>)}
                    </dl>
                  </div>
                </InvoiceSection>
              </FieldGroup>
            </FieldSet>
          </CardContent>
          <Separator className="h-px" />
          <CardFooter className="flex-wrap items-center gap-2 px-5 py-5 sm:px-6">
            <Button type="button" variant="outline" onClick={() => onAction("collaborators")}>Exportar partes a colaboradores</Button>
            <DocumentCostSummary costs={form.costs} container={container} />
          </CardFooter>
        </Card>
      </div>
    </div>
  </div>
}
