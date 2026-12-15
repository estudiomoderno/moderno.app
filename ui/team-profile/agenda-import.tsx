import { useId, useRef, useState } from "react"
import { AlertCircleIcon, ContactRoundIcon } from "lucide-react"
import { RelaySheet } from "./licensed/relay-sheet"
import { Alert, AlertDescription } from "./vendor/reui/alert"
import { Field, FieldLabel } from "./vendor/reui/field"
import { Input } from "./vendor/reui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./vendor/reui/select"
import { Item, ItemContent, ItemMedia, ItemTitle, ItemDescription } from "./vendor/reui/item"
import { Spinner } from "./vendor/reui/spinner"

export type ImportedContact = {
  name: string; fiscal: string; phone: string; email: string; nif: string
  addr: string; city: string; cp?: string; country?: string; notes?: string
}

const types = [
  { value: "Cliente", label: "Clientes" },
  { value: "Proveedor", label: "Proveedores" },
  { value: "Contratista", label: "Contratistas" },
  { value: "Técnico", label: "Técnicos" },
  { value: "Team", label: "Equipo" },
]

export function AgendaImport({container, parseImport, onImport, onClose}: {
  container: HTMLElement
  parseImport: (filename: string, text: string) => ImportedContact[]
  onImport: (rows: ImportedContact[], type: string) => void
  onClose: () => void
}) {
  const formId = useId()
  const [type, setType] = useState("Cliente")
  const [rows, setRows] = useState<ImportedContact[]>([])
  const [reading, setReading] = useState(false)
  const [error, setError] = useState("")
  const selection = useRef(0)

  async function read(file?: File) {
    const request = ++selection.current
    setRows([])
    setError("")
    setReading(Boolean(file))
    if (!file) return
    try {
      const parsed = parseImport(file.name, await file.text())
      if (request !== selection.current) return
      setRows(parsed)
      if (!parsed.length) setError("No se encontraron contactos. Comprueba que el CSV tenga una columna de nombre.")
    } catch {
      if (request === selection.current) setError("No se pudo leer el archivo de contactos.")
    } finally {
      if (request === selection.current) setReading(false)
    }
  }

  return <RelaySheet container={container} title="Importar contactos" formId={formId} fullScreenMobile
    description="Selecciona contactos de un archivo CSV o vCard."
    disabled={reading || !rows.length} submitLabel={rows.length ? `Importar ${rows.length}` : "Importar"}
    onSubmit={() => { if (!reading && rows.length) onImport(rows, type) }}
    onClose={() => { ++selection.current; onClose() }}>
    <Field>
      <FieldLabel htmlFor={formId + "-type"}>Tipo de contacto</FieldLabel>
      <Select items={types} value={type} onValueChange={value => { if (value) setType(value) }}>
        <SelectTrigger id={formId + "-type"}><SelectValue /></SelectTrigger>
        <SelectContent container={container} alignItemWithTrigger={false}>
          {types.map(option => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
        </SelectContent>
      </Select>
    </Field>
    <Field>
      <FieldLabel htmlFor={formId + "-file"}>Archivo de contactos</FieldLabel>
      <Input id={formId + "-file"} type="file" accept=".csv,.vcf,.txt" onChange={event => void read(event.target.files?.[0])} />
    </Field>
    {reading && <div role="status" className="flex items-center gap-2 text-sm"><Spinner />Leyendo contactos…</div>}
    {error && <Alert variant="destructive"><AlertCircleIcon aria-hidden="true" /><AlertDescription>{error}</AlertDescription></Alert>}
    {rows.length > 0 && <section aria-label="Vista previa de contactos" className="space-y-2" aria-live="polite">
      <h3 className="text-sm font-medium">{rows.length} {rows.length === 1 ? "contacto" : "contactos"}</h3>
      {rows.slice(0, 10).map((row, index) => <Item key={index} variant="outline" size="sm">
        <ItemMedia variant="icon"><ContactRoundIcon aria-hidden="true" /></ItemMedia>
        <ItemContent>
          <ItemTitle className="wrap-anywhere">{row.name}</ItemTitle>
          {(row.phone || row.email) && <ItemDescription className="wrap-anywhere">{row.phone || row.email}</ItemDescription>}
        </ItemContent>
      </Item>)}
      {rows.length > 10 && <p className="text-muted-foreground text-sm">Y {rows.length - 10} más.</p>}
    </section>}
  </RelaySheet>
}
