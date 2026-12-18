import { useId, useRef, useState } from "react"
import { AlertCircleIcon, Trash2Icon } from "lucide-react"
import { AddressSearch } from "./address-search"
import { RelaySheet } from "./licensed/relay-sheet"
import { SettingsPhoneField } from "./settings-phone-field"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogMedia, AlertDialogTitle } from "./vendor/reui/alert-dialog"
import { Alert, AlertDescription } from "./vendor/reui/alert"
import { Button } from "./vendor/reui/button"
import { Field, FieldLabel, FieldLegend, FieldSet } from "./vendor/reui/field"
import { Input } from "./vendor/reui/input"
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from "./vendor/reui/input-group"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./vendor/reui/select"

export type ContactDraft = Record<"number" | "type" | "trade" | "brand" | "name" | "fiscal" | "nif" | "addr" | "cp" | "city" | "province" | "placeId" | "country" | "phone" | "email", string>
type Option = { value: string; label: string }
export type ContactEditorOptions = {
  draft: ContactDraft
  editing: boolean
  workspaces: Option[]
  types: string[]
  countries: string[]
  countryCodes: Record<string, string>
  phoneCountry: string
  prefix: (type: string) => string
  nextNumber: (type: string) => string
  usedBy: (type: string, value: string) => string | null
  trades: (type: string) => string[]
  addTrade: (type: string, value: string) => void
  onSave: (draft: ContactDraft) => string | null
  onDelete: () => void
}
type Place = Partial<Record<"street" | "number" | "city" | "cp" | "province" | "placeId" | "country", string>>

export function AgendaContactSheet({ options, container, onClose }: {
  options: ContactEditorOptions; container: HTMLElement; onClose: () => void
}) {
  const formId = useId()
  const [draft, setDraft] = useState(options.draft)
  const [newTrade, setNewTrade] = useState<string | null>(null)
  const [error, setError] = useState("")
  const [addressBusy, setAddressBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const numberInput = useRef<HTMLInputElement>(null)
  const tradeEnabled = draft.type === "Contratista" || draft.type === "Técnico"
  const taken = options.usedBy(draft.type, draft.number)
  const update = (key: keyof ContactDraft, value: string) => {
    setError("")
    setDraft(current => ({ ...current, [key]: value, ...(key === "addr" ? { placeId: "" } : {}) }))
  }
  function pickType(type: string) {
    if (type === draft.type) return
    setNewTrade(null)
    setError("")
    setDraft(current => ({ ...current, type, trade: "", number: options.nextNumber(type) }))
  }
  function addTrade() {
    const value = newTrade?.trim()
    if (!value) return
    options.addTrade(draft.type, value)
    setNewTrade(null)
    update("trade", value)
  }
  function addressSelected(place: Place) {
    setDraft(current => ({ ...current, addr: [place.street, place.number].filter(Boolean).join(" "),
      city: place.city || "", cp: place.cp || "", province: place.province || "", placeId: place.placeId || "",
      country: place.country && options.countries.includes(place.country) ? place.country : current.country }))
  }
  function submit() {
    const problem = options.onSave(draft)
    if (problem) {
      setError(problem)
      if (taken) { numberInput.current?.focus(); numberInput.current?.select() }
    }
  }
  function input(key: keyof ContactDraft, label: string, autoComplete?: string, placeholder?: string) {
    const id = "cl" + key[0].toUpperCase() + key.slice(1)
    return <Field><FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input id={id} value={draft[key]} autoComplete={autoComplete} placeholder={placeholder}
        onChange={event => update(key, event.currentTarget.value)} />
    </Field>
  }
  function select(key: keyof ContactDraft, label: string, items: Option[], pick = (value: string) => update(key, value), placeholder?: string) {
    return <Field><FieldLabel htmlFor={`cl${key}`}>{label}</FieldLabel>
      <Select items={items} value={draft[key] || null} onValueChange={value => { if (value) pick(value) }}>
        <SelectTrigger id={`cl${key}`} className="w-full"><SelectValue placeholder={placeholder} /></SelectTrigger>
        <SelectContent container={container} alignItemWithTrigger={false}>
          {items.map(item => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}
        </SelectContent>
      </Select>
    </Field>
  }
  return <><RelaySheet title={options.editing ? "Editar contacto" : "Nuevo contacto"} container={container} formId={formId} fullScreenMobile
    description={options.editing ? options.draft.name : "Datos de contacto y clasificación."}
    submitLabel={options.editing ? "Guardar cambios" : "Añadir"} disabled={addressBusy} onClose={onClose} onSubmit={submit}
    headerActions={options.editing && <Button type="button" size="icon-sm" variant="ghost" title="Eliminar contacto"
      aria-label="Eliminar contacto" onClick={() => setConfirmDelete(true)}><Trash2Icon aria-hidden="true" /></Button>}>
    <div className="grid grid-cols-2 items-start gap-4">
      <Field data-invalid={Boolean(taken) || undefined}>
        <FieldLabel htmlFor="clNum">ID</FieldLabel>
        <InputGroup><InputGroupAddon><InputGroupText>{options.prefix(draft.type)} -</InputGroupText></InputGroupAddon>
          <InputGroupInput id="clNum" ref={numberInput} type="number" min="1" step="1" value={draft.number}
            aria-invalid={Boolean(taken) || undefined} aria-describedby={taken ? "clNumWarn" : undefined} onChange={event => update("number", event.currentTarget.value)} />
        </InputGroup>
        <span id="clNumWarn" role="status" className="text-(color:--moderno-danger-text) text-xs">{taken ? `Ocupado por ${taken}` : ""}</span>
      </Field>
      {select("type", "Tipo", options.types.map(value => ({ value, label: value })), pickType)}
    </div>
    {tradeEnabled && <div className="space-y-2">
      {select("trade", "Oficio", Array.from(new Set([draft.trade, ...options.trades(draft.type)])).filter(Boolean).map(value => ({ value, label: value })), undefined, "Seleccionar oficio")}
      {newTrade === null ? <Button type="button" variant="ghost" size="sm" onClick={() => setNewTrade("")}>Nuevo oficio</Button> :
        <Field><FieldLabel htmlFor="clTradeNew">Nuevo oficio</FieldLabel>
          <InputGroup>
            <InputGroupInput id="clTradeNew" value={newTrade} onChange={event => setNewTrade(event.currentTarget.value)}
              onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); addTrade() } }} />
            <InputGroupAddon align="inline-end"><Button type="button" size="sm" variant="ghost" onClick={addTrade}>Añadir</Button></InputGroupAddon>
          </InputGroup>
        </Field>}
    </div>}
    {input("name", "Nombre", "name", "Estudio Ola")}
    {draft.type !== "Team" && input("fiscal", "Nombre fiscal", "organization", "Estudio Ola S.L.")}
    {draft.type === "Cliente" && options.workspaces.length > 1 && select("brand", "Espacio de trabajo del cliente", options.workspaces)}
    {draft.type !== "Team" && <FieldSet><FieldLegend>Datos fiscales</FieldLegend>{input("nif", "NIF / CIF", "off", "B00000000")}</FieldSet>}
    <FieldSet>
      <FieldLegend>Dirección</FieldLegend>
      <AddressSearch onSelect={addressSelected} onBusy={setAddressBusy} cancelRevision={0} />
      {input("addr", "Dirección", "street-address", "Calle, número y ciudad")}
      <div className="grid grid-cols-2 gap-4">
        {input("cp", "Código postal", "postal-code", "23001")}
        {input("city", "Ciudad", "address-level2", "Jaén")}
      </div>
      {select("country", "País", options.countries.map(value => ({ value, label: value })))}
    </FieldSet>
    <Field><FieldLabel htmlFor="clPhone">Teléfono</FieldLabel>
      <SettingsPhoneField id="clPhone" initial={draft.phone} busy={false} countryCodes={options.countryCodes}
        phoneCountry={options.phoneCountry} container={container} onChange={value => update("phone", value)} />
    </Field>
    {input("email", "Email", "email", "hola@cliente.com")}
    {error && <Alert variant="destructive"><AlertCircleIcon aria-hidden="true" /><AlertDescription>{error}</AlertDescription></Alert>}
  </RelaySheet>
  <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
    <AlertDialogContent container={container} size="sm">
      <AlertDialogHeader>
        <AlertDialogMedia className="bg-destructive/10 text-destructive dark:bg-destructive/20"><Trash2Icon aria-hidden="true" /></AlertDialogMedia>
        <AlertDialogTitle>Eliminar contacto</AlertDialogTitle>
        <AlertDialogDescription>¿Eliminar a «{options.draft.name}» de la agenda? Sus facturas y proyectos no se tocan.</AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel variant="ghost">Cancelar</AlertDialogCancel>
        <AlertDialogAction variant="destructive" onClick={options.onDelete}>Eliminar contacto</AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog></>
}
