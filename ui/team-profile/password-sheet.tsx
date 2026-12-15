import { useState, type FormEvent } from 'react'
import { CircleAlertIcon } from 'lucide-react'
import { RelaySheet, RelaySheetRow } from './licensed/relay-sheet'
import { Alert, AlertDescription } from './vendor/reui/alert'
import { Input } from './vendor/reui/input'

export function PasswordSheet({ mode, email = '', container, onClose, onSubmit }: {
  mode: 'request' | 'reset'
  email?: string
  container?: HTMLElement
  onClose: () => void
  onSubmit: (data: FormData) => Promise<string | null>
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const requesting = mode === 'request'
  async function submit(event: FormEvent<HTMLFormElement>) {
    const data = new FormData(event.currentTarget)
    setError('')
    setBusy(true)
    try {
      const problem = await onSubmit(data)
      if (problem) setError(problem)
      else onClose()
    } catch {
      setError('No se pudo completar la solicitud. Vuelve a intentarlo.')
    } finally { setBusy(false) }
  }
  return <RelaySheet title={requesting ? 'Recuperar contraseña' : 'Elige tu nueva contraseña'}
    description={requesting ? 'Escribe el correo de tu cuenta. Si te registraste sin confirmar el correo, solicita y abre el enlace en un navegador donde ya hayas iniciado sesión.' : undefined}
    container={container} formId="auth-password-sheet" onClose={onClose} onSubmit={submit}
    busy={busy} fullScreenMobile
    submitLabel={requesting ? (busy ? 'Enviando…' : 'Enviar enlace') : (busy ? 'Guardando…' : 'Guardar contraseña')}>
    {requesting ? <RelaySheetRow title="Tu correo" htmlFor="rstMail">
      <Input id="rstMail" name="email" type="email" autoComplete="email" defaultValue={email}
        placeholder="correo@ejemplo.com" required disabled={busy} />
    </RelaySheetRow> : <>
      <RelaySheetRow title="Nueva contraseña" htmlFor="np1">
        <Input id="np1" name="password" type="password" autoComplete="new-password" minLength={8}
          placeholder="Mínimo 8 caracteres" required disabled={busy} />
      </RelaySheetRow>
      <RelaySheetRow title="Repite la contraseña" htmlFor="np2">
        <Input id="np2" name="confirmation" type="password" autoComplete="new-password" required disabled={busy} />
      </RelaySheetRow>
    </>}
    {error && <Alert variant="destructive" role="alert">
      <CircleAlertIcon aria-hidden="true" /><AlertDescription>{error}</AlertDescription>
    </Alert>}
  </RelaySheet>
}
