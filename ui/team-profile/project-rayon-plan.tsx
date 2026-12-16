import { useId, useRef, useState } from "react"
import { EllipsisVerticalIcon, ExternalLinkIcon, FileTextIcon, LinkIcon, PencilIcon, UnlinkIcon } from "lucide-react"
import { RelaySheet, RelaySheetRow } from "./licensed/relay-sheet"
import { SaveFailureAlert } from "./save-failure-alert"
import { AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "./vendor/reui/alert-dialog"
import { Button, buttonVariants } from "./vendor/reui/button"
import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from "./vendor/reui/card"
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuTrigger } from "./vendor/reui/dropdown-menu"
import { FieldError } from "./vendor/reui/field"
import { Input } from "./vendor/reui/input"
import { InputGroup, InputGroupAddon, InputGroupInput } from "./vendor/reui/input-group"
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup } from "./vendor/reui/item"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./vendor/reui/select"

type Fields = { url: string; name: string }
type RayonLink = Fields & { id: string; hasPdf?: boolean }
type FieldErrorResult = {field: keyof Fields; message: string}

export type RayonResourcesProps = {
  links: RayonLink[];
  activeId?: string | null;
  onSelect: (id: string) => void;
  onPdf: (id: string) => void;
  onEdit: (id: string) => void;
  onRemove: (id: string) => void;
  container: HTMLElement;
}

function RayonExternalLink({ url, size = "sm" }: { url: string; size?: "xs" | "sm" }) {
  return <a data-slot="button" className={buttonVariants({ variant: "outline", size })} href={url} target="_blank" rel="noopener noreferrer">
    <ExternalLinkIcon data-icon="inline-start" aria-hidden="true" />Abrir en Rayon
  </a>
}

export function RayonResources({ links, activeId, onSelect, onPdf, onEdit, onRemove, container }: RayonResourcesProps) {
  if (!links.length) return null
  return (
    <ItemGroup aria-label="Planos de Rayon">
      {links.map(link => (
        <Item key={link.id} variant="outline" size="xs" className="min-w-0 cursor-pointer flex-col items-stretch gap-1" data-rayon-resource={link.id}
          onClick={event => {
            if (event.target instanceof Element && event.currentTarget.contains(event.target) && !event.target.closest('button, a')) onSelect(link.id)
          }}>
          <ItemContent className="min-w-0">
            <Button type="button" variant={activeId === link.id ? "secondary" : "ghost"} size="xs"
              aria-current={activeId === link.id ? "true" : undefined} title={link.name}
              className="w-full min-w-0 justify-start" onClick={() => onSelect(link.id)}>
              <span className="truncate">{link.name}</span>
            </Button>
            <ItemDescription>Rayon</ItemDescription>
          </ItemContent>
          <ItemActions className="justify-between">
            <RayonExternalLink url={link.url} size="xs" />
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button size="icon-xs" variant="ghost" aria-label={"Opciones de " + link.name} />}>
                <EllipsisVerticalIcon aria-hidden="true" />
              </DropdownMenuTrigger>
              <DropdownMenuContent container={container} align="end">
                <DropdownMenuGroup>
                  <DropdownMenuItem onClick={() => onPdf(link.id)}>
                    <FileTextIcon aria-hidden="true" />{link.hasPdf ? "Sustituir PDF" : "Añadir vista en PDF"}
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => onEdit(link.id)}><PencilIcon aria-hidden="true" />Editar enlace</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => onRemove(link.id)}><UnlinkIcon aria-hidden="true" />Desvincular</DropdownMenuItem>
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </ItemActions>
        </Item>
      ))}
    </ItemGroup>
  )
}

type DialogProps = { container: HTMLElement; onClose: () => void }

export function RayonPlanPlaceholder({ link, onPdf }: { link: RayonLink; onPdf: () => void }) {
  return <div data-rayon-placeholder className="flex h-full w-full items-center justify-center p-4">
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle role="heading" aria-level={2} className="break-words">{link.name}</CardTitle>
        <CardDescription>Visualiza una copia del plano en PDF o abre el modelo en Rayon.</CardDescription>
      </CardHeader>
      <CardFooter className="flex-wrap gap-2">
        <Button type="button" size="sm" onClick={onPdf}><FileTextIcon data-icon="inline-start" aria-hidden="true" />Añadir vista en PDF</Button>
        <RayonExternalLink url={link.url} />
      </CardFooter>
    </Card>
  </div>
}

export function RayonPlanActions({ link, onPdf }: { link: RayonLink; onPdf: () => void }) {
  return <div data-rayon-actions className="flex flex-wrap items-center gap-2" role="group" aria-label="Acciones del plano de Rayon">
    <RayonExternalLink url={link.url} size="xs" />
    <Button type="button" variant="outline" size="xs" onClick={onPdf}>
      <FileTextIcon data-icon="inline-start" aria-hidden="true" />Sustituir PDF
    </Button>
  </div>
}

export function RayonPlanPdfSheet({ link, choices, currentKey, canUpload, onSave, onClose, container }: DialogProps & {
  link: RayonLink;
  choices: { key: string; name: string }[];
  currentKey?: string | null;
  canUpload: boolean;
  onSave: (input: { key?: string; file?: File }) => Promise<void>;
}) {
  const formId = useId()
  const selectId = formId + "-document"
  const fileId = formId + "-file"
  const fileInput = useRef<HTMLInputElement>(null)
  const submitting = useRef(false)
  const [key, setKey] = useState<string | null>(null)
  const [file, setFile] = useState<File>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const available = choices.filter(choice => choice.key !== currentKey)
  const selectedKey = available.find(choice => choice.key === key)?.key
  const selection = file ? { file } : selectedKey ? { key: selectedKey } : undefined
  const title = currentKey ? "Sustituir PDF" : "Añadir vista en PDF"

  async function submit() {
    if (!selection || submitting.current) return
    submitting.current = true
    setBusy(true)
    setError("")
    try {
      await onSave(selection)
    } catch (cause) {
      setError(cause instanceof Error && cause.message ? cause.message : "No se pudo asociar el PDF. Vuelve a intentarlo.")
    } finally {
      submitting.current = false
      setBusy(false)
    }
  }

  return <RelaySheet title={title} description={link.name} formId={formId} container={container}
    submitLabel={title} onClose={onClose} onSubmit={() => void submit()} busy={busy} disabled={!selection} fullScreenMobile>
    {available.length > 0 && <RelaySheetRow title="Elegir PDF del proyecto" htmlFor={selectId}>
      <Select value={selectedKey ?? null} items={available.map(choice => ({ value: choice.key, label: choice.name }))}
        disabled={busy} onValueChange={value => {
          setKey(value)
          setFile(undefined)
          if (fileInput.current) fileInput.current.value = ""
          setError("")
        }}>
        <SelectTrigger id={selectId} className="w-full"><SelectValue placeholder="Seleccionar PDF" /></SelectTrigger>
        <SelectContent container={container} alignItemWithTrigger={false}>
          {available.map(choice => <SelectItem key={choice.key} value={choice.key}>{choice.name}</SelectItem>)}
        </SelectContent>
      </Select>
    </RelaySheetRow>}
    {canUpload && <RelaySheetRow title="Subir PDF" htmlFor={fileId}>
      <Input id={fileId} ref={fileInput} type="file" accept=".pdf,application/pdf" disabled={busy} onChange={event => {
        const selected = event.currentTarget.files?.[0]
        setFile(selected)
        if (selected) setKey(null)
        setError("")
      }} />
    </RelaySheetRow>}
    {!canUpload && !available.length && <p className="text-sm text-muted-foreground">Pide a un administrador que suba el PDF del plano al proyecto.</p>}
    {error && <SaveFailureAlert detail={error} retry={() => void submit()} retrying={busy} />}
  </RelaySheet>
}

export function RayonPlanSheet({ initial, onSave, onClose, container }: DialogProps & {
  initial: Fields | null;
  onSave: (value: Fields) => Promise<FieldErrorResult | undefined>;
}) {
  const formId = useId()
  const [values, setValues] = useState(initial ?? { url: "", name: "" })
  const [fieldError, setFieldError] = useState<FieldErrorResult>()
  const [saveError, setSaveError] = useState("")
  const [busy, setBusy] = useState(false)
  const submitting = useRef(false)
  const urlInput = useRef<HTMLInputElement>(null)
  const nameInput = useRef<HTMLInputElement>(null)
  const urlId = formId + "-url"
  const nameId = formId + "-name"
  const urlError = fieldError?.field === "url"
  const nameError = fieldError?.field === "name"

  function change(field: keyof Fields, value: string) {
    setValues(previous => ({ ...previous, [field]: value }))
    if (fieldError?.field === field) setFieldError(undefined)
  }

  async function submit() {
    if (submitting.current) return
    submitting.current = true
    setBusy(true)
    setFieldError(undefined)
    setSaveError("")
    try {
      const error = await onSave(values)
      if (error) {
        setFieldError(error)
        requestAnimationFrame(() => (error.field === "url" ? urlInput : nameInput).current?.focus())
      }
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Vuelve a intentarlo.")
    } finally {
      submitting.current = false
      setBusy(false)
    }
  }

  return (
    <RelaySheet title={initial ? "Editar enlace de Rayon" : "Vincular plano de Rayon"} formId={formId} container={container}
      submitLabel={initial ? "Guardar enlace" : "Vincular plano"} onClose={onClose} onSubmit={() => void submit()} busy={busy} fullScreenMobile>
      <RelaySheetRow title="Enlace de Rayon" htmlFor={urlId} align="start">
        {/* ReUI c-input-group-4, prefix icon adapted from Search to Link. */}
        <InputGroup>
          <InputGroupAddon><LinkIcon aria-hidden="true" /></InputGroupAddon>
          <InputGroupInput id={urlId} ref={urlInput} value={values.url} onChange={event => change("url", event.currentTarget.value)}
            placeholder="https://…" inputMode="url" autoComplete="off" autoCapitalize="none" spellCheck={false} readOnly={busy}
            aria-invalid={urlError || undefined} aria-describedby={urlId + "-hint" + (urlError ? " " + urlId + "-error" : "")} />
        </InputGroup>
        <p id={urlId + "-hint"} className="mt-1.5 text-xs text-muted-foreground">Pega el enlace de Compartir de tu modelo de Rayon</p>
        {urlError && <FieldError id={urlId + "-error"} role="alert" className="mt-1.5">{fieldError.message}</FieldError>}
      </RelaySheetRow>
      <RelaySheetRow title="Nombre (opcional)" htmlFor={nameId}>
        <Input id={nameId} ref={nameInput} value={values.name} onChange={event => change("name", event.currentTarget.value)}
          placeholder="Plano de Rayon" readOnly={busy} aria-invalid={nameError || undefined} aria-describedby={nameError ? nameId + "-error" : undefined} />
        {nameError && <FieldError id={nameId + "-error"} role="alert" className="mt-1.5">{fieldError.message}</FieldError>}
      </RelaySheetRow>
      {saveError && <SaveFailureAlert detail={saveError} retry={() => void submit()} retrying={busy} />}
    </RelaySheet>
  )
}

export function RayonPlanUnlink({ name, onRemove, onClose, container }: DialogProps & { name: string; onRemove: () => Promise<void> }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const removing = useRef(false)
  async function submit() {
    if (removing.current) return
    removing.current = true
    setBusy(true)
    setError("")
    try {
      await onRemove()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Vuelve a intentarlo.")
    } finally {
      removing.current = false
      setBusy(false)
    }
  }
  return (
    <AlertDialog open onOpenChange={open => { if (!open && !busy) onClose() }}>
      <AlertDialogContent container={container}>
        <AlertDialogHeader>
          <AlertDialogTitle>Desvincular plano de Rayon</AlertDialogTitle>
          <AlertDialogDescription>Se quitará «{name}» de los recursos de Moderno.app. El modelo seguirá en Rayon.</AlertDialogDescription>
        </AlertDialogHeader>
        {error && <SaveFailureAlert detail={error} retry={() => void submit()} retrying={busy} />}
        <AlertDialogFooter>
          <Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancelar</Button>
          <Button type="button" variant="destructive" disabled={busy} onClick={() => void submit()}>Desvincular plano</Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
