import { useId, useState, type FormEvent } from 'react'
import { LockIcon, Trash2Icon } from 'lucide-react'
import { RelaySheet } from './licensed/relay-sheet'
import { Alert, AlertDescription } from './vendor/reui/alert'
import { Autocomplete, AutocompleteContent, AutocompleteEmpty, AutocompleteInput, AutocompleteItem, AutocompleteList } from './vendor/reui/autocomplete'
import { Button } from './vendor/reui/button'
import { Field, FieldLabel, FieldLegend, FieldSet } from './vendor/reui/field'
import { Input } from './vendor/reui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './vendor/reui/select'
import { Separator } from './vendor/reui/separator'
import { Textarea } from './vendor/reui/textarea'

type LineFields = Record<'name' | 'cap' | 'desc' | 'qty' | 'unit' | 'price' | 'cost' | 'provider', string>
type PriceChoice = { name: string; current: string; next: string; error?: string; canUpdateCatalog: boolean }
type Props = {
  kind: 'factura' | 'presupuesto'; reference: string;
  editing: boolean; initial: LineFields; chapters: string[]; suppliers: string[]; units: [string, string][];
  format: (value: number) => string; canSaveLibrary: boolean; container: HTMLElement;
  onClose: () => void; onSave: (fields: LineFields, scope?: 'document' | 'catalog') => PriceChoice | null;
  onSaveLibrary: (fields: LineFields) => Promise<void>; onRemove: () => void;
}

function SuggestedText({ id, label, value, options, onChange, container }: {
  id: string; label: string; value: string; options: string[];
  onChange: (value: string) => void; container: HTMLElement;
}) {
  return <Field>
    <FieldLabel htmlFor={id}>{label}</FieldLabel>
    <Autocomplete items={options} value={value} onValueChange={onChange}>
      <AutocompleteInput id={id} autoComplete="off" />
      <AutocompleteContent container={container}>
        <AutocompleteEmpty>Sin coincidencias</AutocompleteEmpty>
        <AutocompleteList>{(option: string) => <AutocompleteItem key={option} value={option}>{option}</AutocompleteItem>}</AutocompleteList>
      </AutocompleteContent>
    </Autocomplete>
  </Field>
}

export function DocumentLineSheet({ kind, reference, editing, initial, chapters, suppliers, units, format, canSaveLibrary, container,
  onClose, onSave, onSaveLibrary, onRemove }: Props) {
  const formId = useId()
  const [values, setValues] = useState(initial)
  const [choice, setChoice] = useState<PriceChoice | null>(null)
  const [error, setError] = useState('')
  const [stored, setStored] = useState(false)
  const [storing, setStoring] = useState(false)
  const id = (field: keyof LineFields) => `${formId}-${field}`
  const update = (field: keyof LineFields, value: string) => {
    setValues(current => ({ ...current, [field]: value }))
    setError('')
    setStored(false)
  }
  const [qty, price] = [values.qty, values.price].map(value => value.trim() ? Number(value.replace(',', '.')) : NaN)
  const amount = qty >= 0 && price >= 0 && Number.isFinite(qty * price) ? format(qty * price) : '—'
  const submitLabel = editing ? 'Guardar cambios' : 'Añadir línea'
  const documentLabel = kind === 'factura' ? 'Factura' : 'Presupuesto'
  const saveTarget = kind === 'factura' ? 'la factura' : 'el presupuesto'
  function act(action: () => void) {
    setError('')
    try { action() }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'No se pudo completar la acción.') }
  }
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    act(() => setChoice(onSave(values)))
  }
  async function store() {
    setStoring(true)
    setError('')
    try { await onSaveLibrary(values); setStored(true) }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'No se pudo guardar en la Biblioteca.') }
    finally { setStoring(false) }
  }
  function decimal(field: 'qty' | 'price' | 'cost', label: string) {
    return <Field>
      <FieldLabel htmlFor={id(field)}>{label}</FieldLabel>
      <Input id={id(field)} inputMode="decimal" value={values[field]} required={field !== 'cost'}
        onChange={event => update(field, event.currentTarget.value)} />
    </Field>
  }
  const footer = choice ? <>
    <Button type="button" variant="outline" className="w-full" onClick={() => { setChoice(null); setError('') }}>Volver a la línea</Button>
    <Button type="button" className="w-full" onClick={() => act(() => { onSave(values, 'document') })}>Solo este documento</Button>
    {choice.canUpdateCatalog && <Button type="button" variant="outline" className="col-span-2 w-full"
      onClick={() => act(() => { onSave(values, 'catalog') })}>Actualizar catálogo del estudio</Button>}
  </> : <>
    {(editing || canSaveLibrary) && <div className="col-span-2 flex flex-wrap items-center justify-between gap-2">
      {editing && <Button type="button" size="sm" variant="ghost" className="text-destructive" disabled={storing} onClick={() => act(onRemove)}>
        <Trash2Icon aria-hidden="true" />Quitar
      </Button>}
      {canSaveLibrary && <Button type="button" size="sm" variant="ghost" className="ml-auto" disabled={stored || storing}
        onClick={() => void store()}>Guardar en biblioteca</Button>}
    </div>}
    <Button type="button" variant="outline" className="w-full" disabled={storing} onClick={onClose}>Cancelar</Button>
    <Button type="submit" form={formId} className="w-full" disabled={storing}>{submitLabel}</Button>
  </>

  return <RelaySheet container={container} title={editing ? 'Editar línea' : 'Nueva línea'} fullScreenMobile finalFocus={false}
    description={reference ? `${documentLabel} ${reference}` : documentLabel}
    formId={formId} onClose={onClose} onSubmit={choice ? undefined : save} footer={footer} busy={storing}>
    {choice ? <FieldSet className="gap-3">
      <FieldLegend>¿Dónde aplicar este precio?</FieldLegend>
      <p className="text-sm font-medium">{choice.name}</p>
      <dl className="grid grid-cols-2 gap-3 text-sm">
        <div><dt className="text-muted-foreground">Precio del catálogo</dt><dd>{choice.current}</dd></div>
        <div><dt className="text-muted-foreground">Nuevo precio</dt><dd>{choice.next}</dd></div>
      </dl>
      {choice.canUpdateCatalog && <p className="text-muted-foreground text-sm">La actualización del catálogo se aplicará al guardar {saveTarget}.</p>}
      {choice.error && <p className="text-muted-foreground text-sm">{choice.error}</p>}
    </FieldSet> : <>
      <FieldSet className="gap-3">
        <Field><FieldLabel htmlFor={id('name')}>Concepto</FieldLabel>
          <Input id={id('name')} value={values.name} onChange={event => update('name', event.currentTarget.value)} required />
        </Field>
        <SuggestedText id={id('cap')} label="Capítulo" value={values.cap} options={chapters} container={container} onChange={value => update('cap', value)} />
        <Field><FieldLabel htmlFor={id('desc')}>Detalle (opcional)</FieldLabel>
          <Textarea id={id('desc')} rows={3} value={values.desc} onChange={event => update('desc', event.currentTarget.value)} />
        </Field>
      </FieldSet>
      <FieldSet className="gap-3">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {decimal('qty', 'Cantidad')}
          <Field><FieldLabel htmlFor={id('unit')}>Unidad</FieldLabel>
            <Select value={values.unit} onValueChange={value => { if (value) update('unit', value) }}>
              <SelectTrigger id={id('unit')} className="w-full"><SelectValue>{units.find(([key]) => key === values.unit)?.[1]}</SelectValue></SelectTrigger>
              <SelectContent container={container} alignItemWithTrigger={false}>
                {units.map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
          <div className="col-span-2 sm:col-span-1">{decimal('price', 'Precio unitario')}</div>
        </div>
        <div className="bg-muted flex items-center justify-between gap-2 rounded-md px-3 py-2 text-sm">
          <span>Importe de la línea</span><output className="font-medium tabular-nums" aria-label="Importe de la línea">{amount}</output>
        </div>
      </FieldSet>
      <Separator />
      <FieldSet className="gap-3">
        <FieldLegend className="flex items-center gap-2"><LockIcon className="size-3.5" aria-hidden="true" />Información interna</FieldLegend>
        <div className="grid gap-3 sm:grid-cols-2">
          {decimal('cost', 'Coste interno')}
          <SuggestedText id={id('provider')} label="Proveedor o constructor" value={values.provider} options={suppliers}
            container={container} onChange={value => update('provider', value)} />
        </div>
      </FieldSet>
    </>}
    {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
  </RelaySheet>
}
