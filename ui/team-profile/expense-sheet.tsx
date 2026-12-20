import { useId, useRef, useState, type FormEvent } from 'react'
import { CircleAlertIcon, DownloadIcon, FileIcon, MaximizeIcon, PaperclipIcon, PlusIcon, XIcon } from 'lucide-react'
import { RelaySheet } from './licensed/relay-sheet'
import { productDialog2Body } from './licensed/project-shopping-form/layout'
import { Alert, AlertDescription } from './vendor/reui/alert'
import { Attachment, AttachmentAction, AttachmentActions, AttachmentContent, AttachmentDescription, AttachmentMedia, AttachmentTitle } from './vendor/reui/attachment'
import { Autocomplete, AutocompleteContent, AutocompleteEmpty, AutocompleteInput, AutocompleteItem, AutocompleteList } from './vendor/reui/autocomplete'
import { Button } from './vendor/reui/button'
import { BudgetDateSelector } from './vendor/reui/c-date-selector-2'
import { Checkbox } from './vendor/reui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from './vendor/reui/dialog'
import { Field, FieldDescription, FieldLabel } from './vendor/reui/field'
import { Input } from './vendor/reui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './vendor/reui/select'
import { formatBytes, useFileUpload, type FileWithPreview } from './hooks/use-file-upload'

export type ExpenseFields = Record<'concept' | 'supplier' | 'amount' | 'vat' | 'date' | 'retention' | 'project' | 'brand' | 'recurrence' | 'status', string> & { withRetention: boolean }
type Option = { value: string; label: string }
type Reading = { fields: Partial<ExpenseFields>; message: string }
type Breakdown = { base: number; vatAmount: number; retentionAmount: number; total: number } | null
type Props = {
  container: HTMLElement; visible: boolean; initial: ExpenseFields; suppliers: string[]; brands: Option[]; projects: Option[];
  title: string; existingAttachment: { name: string; size?: number } | null;
  retentionLabel: string; currency: string; canCreateSupplier: boolean; besideSecretary: boolean;
  validateFile: (file: File) => string | undefined; finalFocus: HTMLElement | null;
  format: (value: number) => string; breakdown: (fields: ExpenseFields) => Breakdown;
  readFile: (file: File) => Promise<Reading>; onClose: () => void;
  onNewSupplier: (select: (supplier: string) => void) => void;
  onSave: (fields: ExpenseFields, file: File | null) => Promise<void>;
}
type ImagePreview = {
  imagePreview: true; container: HTMLElement; title: string; name: string; source: string; summary: string; finalFocus: HTMLElement | null;
  onClose: () => void; onExpand: () => void; onDownload: () => void; onRemove: () => void;
}

const recurrence = [{ value: 'none', label: 'No' }, { value: 'mensual', label: 'Mensual' }, { value: 'anual', label: 'Anual' }]
const statuses = [{ value: 'pend', label: 'Pendiente' }, { value: 'cobr', label: 'Pagado' }]

export function ExpenseSheet(props: Props | ImagePreview) {
  return 'imagePreview' in props ? <ExpenseImageDialog {...props} /> : <ExpenseEditor {...props} />
}

function ExpenseImageDialog({ container, title, name, source, summary, finalFocus, onClose, onExpand, onDownload, onRemove }: ImagePreview) {
  const [unavailable, setUnavailable] = useState(false)
  return <Dialog open onOpenChange={open => { if (!open) onClose() }}>
    <DialogContent container={container} finalFocus={() => finalFocus}
      className="max-h-[calc(100dvh-2rem)] grid-rows-[auto_minmax(0,1fr)_auto] sm:max-w-xl">
      <DialogHeader>
        <DialogTitle className="break-words pr-8 leading-normal">{title}</DialogTitle>
        <DialogDescription>{summary}</DialogDescription>
      </DialogHeader>
      <div className={`${productDialog2Body} min-h-0 space-y-3`}>
        <p className="text-muted-foreground break-words">{name}</p>
        {unavailable ? <Alert variant="destructive"><CircleAlertIcon aria-hidden="true" /><AlertDescription>No se pudo cargar la imagen.</AlertDescription></Alert>
          : <img src={source} alt={name} onError={() => setUnavailable(true)} className="mx-auto block max-h-[48dvh] w-full rounded-md object-contain" />}
      </div>
      <DialogFooter className="flex-wrap">
        <Button type="button" variant="outline" onClick={onExpand}><MaximizeIcon aria-hidden="true" /> Pantalla completa</Button>
        <Button type="button" variant="outline" onClick={onDownload}><DownloadIcon aria-hidden="true" /> Descargar</Button>
        <Button type="button" variant="destructive" onClick={onRemove}>Quitar archivo</Button>
        <Button type="button" onClick={onClose}>Cerrar</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
}

function ExpenseEditor({ visible, initial, title, existingAttachment, suppliers, brands, projects, currency, retentionLabel, container,
  validateFile, finalFocus, canCreateSupplier, besideSecretary, readFile, format, breakdown, onClose, onNewSupplier, onSave }: Props) {
  const formId = useId()
  const [values, setValues] = useState(initial)
  const latestFile = useRef<File | null>(null)
  const submitting = useRef(false)
  const [reading, setReading] = useState(false)
  const [report, setReport] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [queued, setQueued] = useState(false)
  const disabled = busy || queued
  const identifier = (field: string) => `${formId}-${field}`
  const change = <K extends keyof ExpenseFields>(key: K, value: ExpenseFields[K]) => {
    setValues(current => ({ ...current, [key]: value }))
    setError('')
  }
  async function attachmentChanged(next: FileWithPreview[]) {
    const selected = next[0]?.file
    const file = selected instanceof File ? selected : null
    latestFile.current = file
    setError('')
    setReport('')
    setReading(Boolean(file))
    if (!file) return
    try {
      const { fields, message } = await readFile(file)
      if (latestFile.current !== file) return
      setValues(current => ({ ...current, ...fields }))
      setReport(message)
    } catch (cause) {
      if (latestFile.current === file) setReport(cause instanceof Error ? cause.message : 'Completa los datos de la factura.')
    } finally {
      if (latestFile.current === file) setReading(false)
    }
  }
  const [{ files, errors, isDragging }, upload] = useFileUpload({
    accept: '.pdf,image/*,.heic', maxFiles: 1, multiple: false, maxSize: Infinity, validateFile, onFilesChange: attachmentChanged,
  })
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current || reading) return
    submitting.current = true
    setBusy(true)
    setError('')
    try { await onSave(values, latestFile.current) }
    catch (cause) {
      setQueued(Boolean((cause as Error & { queued?: boolean })?.queued))
      setError(cause instanceof Error ? cause.message : 'No se pudo guardar el gasto. Vuelve a intentarlo.')
    } finally {
      setBusy(false)
      submitting.current = false
    }
  }
  function select(key: 'project' | 'brand' | 'recurrence' | 'status', label: string, options: Option[]) {
    return <Field>
      <FieldLabel htmlFor={identifier(key)}>{label}</FieldLabel>
      <Select items={options} value={values[key]} disabled={disabled} onValueChange={value => { if (value !== null) change(key, String(value)) }}>
        <SelectTrigger id={identifier(key)} className="w-full"><SelectValue /></SelectTrigger>
        <SelectContent container={container} align="start" alignItemWithTrigger={false} className="max-w-(--anchor-width) min-w-(--anchor-width)">
          {options.map(option => <SelectItem value={option.value} key={option.value}>{option.label}</SelectItem>)}
        </SelectContent>
      </Select>
    </Field>
  }
  function number(key: 'amount' | 'vat' | 'retention', label: string, step: string) {
    return <Field>
      <FieldLabel htmlFor={identifier(key)}>{label}</FieldLabel>
      <Input id={identifier(key)} type="number" step={step} inputMode="decimal" min={key === 'amount' ? undefined : '0'}
        placeholder={key === 'amount' ? '0,00' : undefined} value={values[key]} disabled={disabled || reading}
        onChange={event => change(key, event.currentTarget.value)} />
    </Field>
  }
  if (!visible) return null
  const totals = breakdown(values)
  return <RelaySheet title={title} formId={formId} container={container} fullScreenMobile finalFocus={() => finalFocus}
    className={besideSecretary ? "lg:right-[calc(var(--secretary-width)+2.5rem)]" : undefined}
    busy={busy} disabled={reading} submitLabel="Guardar gasto" onClose={onClose} onSubmit={submit}>
    {(error || errors.length > 0) && <Alert variant="destructive"><CircleAlertIcon aria-hidden="true" />
      <AlertDescription>{error || errors[0]}</AlertDescription>
    </Alert>}
    <Field>
      <FieldLabel>Factura o justificante</FieldLabel>
      <div className={`flex items-center gap-3 rounded-lg border border-dashed p-3 ${isDragging ? 'border-primary bg-primary/5' : 'border-border'}`}
        onDragEnter={disabled ? undefined : upload.handleDragEnter} onDragLeave={disabled ? undefined : upload.handleDragLeave}
        onDragOver={disabled ? event => event.preventDefault() : upload.handleDragOver}
        onDrop={disabled ? event => event.preventDefault() : upload.handleDrop}>
        <input {...upload.getInputProps()} className="sr-only" tabIndex={-1} aria-label="Factura o justificante" disabled={disabled} />
        <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={upload.openFileDialog}>
          <PaperclipIcon aria-hidden="true" />{files.length || existingAttachment ? 'Cambiar archivo' : 'Seleccionar archivo'}
        </Button>
        <span className="text-muted-foreground text-xs">PDF o imagen. También puedes arrastrar el archivo.</span>
      </div>
      {!files.length && existingAttachment && <Attachment size="sm" state="done">
        <AttachmentMedia variant="icon"><FileIcon aria-hidden="true" /></AttachmentMedia>
        <AttachmentContent><AttachmentTitle>{existingAttachment.name}</AttachmentTitle>
          {typeof existingAttachment.size === 'number' && <AttachmentDescription>{formatBytes(existingAttachment.size)}</AttachmentDescription>}
        </AttachmentContent>
      </Attachment>}
      {files.map(item => <Attachment key={item.id} size="sm" state={reading ? 'processing' : 'done'}>
        <AttachmentMedia variant={item.preview ? 'image' : 'icon'}>{item.preview ? <img src={item.preview} alt="" /> : <FileIcon />}</AttachmentMedia>
        <AttachmentContent><AttachmentTitle>{item.file.name}</AttachmentTitle><AttachmentDescription>{formatBytes(item.file.size)}</AttachmentDescription></AttachmentContent>
        <AttachmentActions><AttachmentAction type="button" disabled={disabled} aria-label="Quitar justificante" onClick={() => upload.removeFile(item.id)}><XIcon /></AttachmentAction></AttachmentActions>
      </Attachment>)}
      {(reading || report) && <FieldDescription role="status">{reading ? 'Leyendo el justificante…' : report}</FieldDescription>}
    </Field>
    <Field>
      <FieldLabel htmlFor={identifier('concept')}>Concepto</FieldLabel>
      <Input id={identifier('concept')} value={values.concept} disabled={disabled || reading} onChange={event => change('concept', event.currentTarget.value)} />
    </Field>
    <Field>
      <FieldLabel htmlFor={identifier('supplier')}>Proveedor</FieldLabel>
      <div className="flex items-center gap-2">
        <Autocomplete items={suppliers} value={values.supplier} onValueChange={value => change('supplier', value)} disabled={disabled || reading}>
          <AutocompleteInput id={identifier('supplier')} autoComplete="off" placeholder="Busca en Agenda o escribe el nombre" />
          <AutocompleteContent container={container}>
            <AutocompleteEmpty>Sin coincidencias</AutocompleteEmpty>
            <AutocompleteList>{(supplier: string) => <AutocompleteItem value={supplier} key={supplier}>{supplier}</AutocompleteItem>}</AutocompleteList>
          </AutocompleteContent>
        </Autocomplete>
        {canCreateSupplier && <Button type="button" variant="outline" aria-label="Nuevo proveedor" disabled={disabled || reading}
          onClick={() => onNewSupplier(supplier => change('supplier', supplier))}><PlusIcon aria-hidden="true" /> Nuevo</Button>}
      </div>
    </Field>
    <div className="grid grid-cols-2 gap-3">
      {number('amount', `Importe total (${currency})`, '0.01')}
      {number('vat', 'IVA / impuesto (%)', '0.1')}
    </div>
    <Field>
      <FieldLabel htmlFor={identifier('date')}>Fecha</FieldLabel>
      <BudgetDateSelector id={identifier('date')} label="Fecha" value={values.date} disabled={disabled || reading}
        onChange={value => change('date', value)} container={container} />
    </Field>
    {retentionLabel && <>
      <Field orientation="horizontal">
        <Checkbox id={identifier('withRetention')} checked={values.withRetention} disabled={disabled} onCheckedChange={value => change('withRetention', value)} />
        <FieldLabel htmlFor={identifier('withRetention')}>Aplicar {retentionLabel}</FieldLabel>
      </Field>
      {values.withRetention && number('retention', `${retentionLabel} (%)`, 'any')}
    </>}
    {totals && <dl className="grid grid-cols-2 gap-x-3 gap-y-1 rounded-lg border p-3 text-sm tabular-nums">
      <dt>Base imponible</dt><dd className="text-end">{format(totals.base)}</dd>
      <dt>IVA / impuesto</dt><dd className="text-end">{format(totals.vatAmount)}</dd>
      {totals.retentionAmount !== 0 && <><dt>{retentionLabel}</dt><dd className="text-end">−{format(totals.retentionAmount)}</dd></>}
      <dt className="font-medium">Total a pagar</dt><dd className="text-end font-medium">{format(totals.total)}</dd>
    </dl>}
    {select('project', 'Proyecto (opcional)', projects)}
    {brands.length > 0 && select('brand', 'Marca', brands)}
    {select('recurrence', 'Recurrencia', recurrence)}
    {select('status', 'Estado', statuses)}
  </RelaySheet>
}
