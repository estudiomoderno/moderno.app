import { useId, useRef, useState } from "react"
import { Trash2Icon } from "lucide-react"
import { RelaySheet } from "./licensed/relay-sheet"
import { Alert, AlertDescription } from "./vendor/reui/alert"
import { AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogMedia, AlertDialogTitle } from "./vendor/reui/alert-dialog"
import { Button } from "./vendor/reui/button"
import { Field, FieldDescription, FieldLabel } from "./vendor/reui/field"
import { Input } from "./vendor/reui/input"

export function ProjectPlanOptions({ initial, extension, container, onSave, onRemove, onClose }: {
  initial: string; extension: string; container: HTMLElement; onSave: (name: string) => boolean;
  onRemove: () => boolean; onClose: () => void;
}) {
  const id = useId()
  const [name, setName] = useState(initial)
  const [removing, setRemoving] = useState(false)
  const [error, setError] = useState("")
  const cancel = useRef<HTMLButtonElement>(null)
  function action(save: boolean) {
    if (save && !name.trim()) {
      setError("Escribe un nombre para el plano.")
      return
    }
    if (!(save ? onSave(name) : onRemove())) {
      setRemoving(false)
      setError("El plano ha cambiado. Cierra las opciones y vuelve a abrirlo.")
    }
  }
  return <>
    <RelaySheet title="Editar plano" description="Nombre y gestión del plano." container={container} formId={id} onClose={onClose} onSubmit={() => action(true)}
      fullScreenMobile footer={<>
        <Button type="button" variant="outline" className="col-span-2 text-destructive" onClick={() => setRemoving(true)}>Eliminar</Button>
        <Button type="button" variant="outline" onClick={onClose}>Cancelar</Button>
        <Button type="submit" form={id}>Guardar</Button>
      </>}>
      <Field>
        <FieldLabel htmlFor={id + "-name"}>Nombre del plano</FieldLabel>
        <Input id={id + "-name"} aria-describedby={id + "-extension"} required maxLength={240} value={name} onChange={event => { setName(event.target.value); setError("") }} />
        <FieldDescription id={id + "-extension"}>{extension ? `Formato del archivo: ${extension}` : "El archivo original se conserva."}</FieldDescription>
      </Field>
      {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
    </RelaySheet>
    {removing && <AlertDialog open onOpenChange={setRemoving}>
      <AlertDialogContent size="sm" container={container} initialFocus={cancel}>
        <AlertDialogHeader>
          <AlertDialogMedia className="bg-destructive/10 text-destructive dark:bg-destructive/20 dark:text-destructive"><Trash2Icon aria-hidden="true" /></AlertDialogMedia>
          <AlertDialogTitle>¿Eliminar este plano?</AlertDialogTitle>
          <AlertDialogDescription>Se quitará «{initial}{extension}» del proyecto.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <Button ref={cancel} type="button" variant="ghost" onClick={() => setRemoving(false)}>Cancelar</Button>
          <Button type="button" variant="destructive" onClick={() => action(false)}>Confirmar eliminación</Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>}
  </>
}
