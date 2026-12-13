import { useId, useRef, useState } from "react"
import { EllipsisVerticalIcon, ExternalLinkIcon, LinkIcon, PencilIcon, UnlinkIcon } from "lucide-react"
import { RelaySheet, RelaySheetRow } from "./licensed/relay-sheet"
import { SaveFailureAlert } from "./save-failure-alert"
import { AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "./vendor/reui/alert-dialog"
import { Button, buttonVariants } from "./vendor/reui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuTrigger } from "./vendor/reui/dropdown-menu"
import { FieldError } from "./vendor/reui/field"
import { Input } from "./vendor/reui/input"
import { InputGroup, InputGroupAddon, InputGroupInput } from "./vendor/reui/input-group"
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "./vendor/reui/item"

type Fields = { url: string; name: string }
type RayonLink = Fields & { id: string }
type FieldErrorResult = {field: keyof Fields; message: string}

export type RayonResourcesProps = {
  links: RayonLink[];
  onEdit: (id: string) => void;
  onRemove: (id: string) => void;
  container: HTMLElement;
}

export function RayonResources({ links, onEdit, onRemove, container }: RayonResourcesProps) {
  if (!links.length) return null
  return (
    <ItemGroup aria-label="Planos de Rayon">
      {links.map(link => (
        <Item key={link.id} variant="outline" size="xs" className="min-w-0 flex-col items-stretch gap-1" data-rayon-resource={link.id}>
          <ItemContent className="min-w-0">
            <ItemTitle title={link.name} className="max-w-full truncate">{link.name}</ItemTitle>
            <ItemDescription>Rayon</ItemDescription>
          </ItemContent>
          <ItemActions className="justify-between">
            <a data-slot="button" className={buttonVariants({ variant: "outline", size: "xs" })} href={link.url} target="_blank" rel="noopener noreferrer">
              <ExternalLinkIcon data-icon="inline-start" aria-hidden="true" />Abrir en Rayon
            </a>
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button size="icon-xs" variant="ghost" aria-label={"Opciones de " + link.name} />}>
                <EllipsisVerticalIcon aria-hidden="true" />
              </DropdownMenuTrigger>
              <DropdownMenuContent container={container} align="end">
                <DropdownMenuGroup>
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
