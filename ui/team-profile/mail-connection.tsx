import type { ComponentProps } from 'react';
import { AlertCircleIcon, MailIcon, ShieldCheckIcon } from 'lucide-react';
import { RelaySheet, RelaySheetRow } from './licensed/relay-sheet';
import { Alert, AlertDescription, AlertTitle } from './vendor/reui/alert';
import { Button } from './vendor/reui/button';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from './vendor/reui/empty-nova';
import { Field, FieldLabel } from './vendor/reui/field';
import { Input } from './vendor/reui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './vendor/reui/select';
import { Spinner } from './vendor/reui/spinner';

type Provider = 'gmail' | 'icloud' | 'server';
type WelcomeProps = { loading: boolean; error: string; onOpen: (provider: Provider) => void; onRetry: () => void };
type SetupProps = { provider: Provider; title: string; description: string; secureDescription: string; error: string; busy: boolean;
  container?: HTMLElement; onClose: () => void; onSubmit: (form: HTMLFormElement) => void };

export function MailWelcome({ loading, error, onOpen, onRetry }: WelcomeProps) {
  if (loading) return <div role="status" className="text-muted-foreground flex items-center justify-center gap-2 text-sm">
    <Spinner role="presentation" aria-label={undefined} aria-hidden="true" /> Cargando Mail…
  </div>;
  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon"><MailIcon aria-hidden="true" /></EmptyMedia>
        <EmptyTitle role="heading" aria-level={1}>Conecta tu correo</EmptyTitle>
        <EmptyDescription>Añade una cuenta para consultar y enviar correo desde Moderno.app.</EmptyDescription>
      </EmptyHeader>
      <EmptyContent className="max-w-none gap-4">
        <div className="flex flex-wrap justify-center gap-2" role="group" aria-label="Servicios de correo">
          <Button type="button" data-mail-provider="gmail" onClick={() => onOpen('gmail')}>Conectar Gmail</Button>
          <Button type="button" data-mail-provider="icloud" variant="outline" onClick={() => onOpen('icloud')}>Conectar iCloud Mail</Button>
          <Button type="button" data-mail-provider="server" variant="outline" onClick={() => onOpen('server')}>Configurar servidor externo</Button>
        </div>
        {error && <div className="flex w-full max-w-sm flex-col items-center gap-2 text-start">
          <Alert variant="destructive"><AlertCircleIcon aria-hidden="true" /><AlertDescription>{error}</AlertDescription></Alert>
          <Button variant="outline" size="sm" type="button" onClick={onRetry}>Volver a cargar</Button>
        </div>}
      </EmptyContent>
    </Empty>
  );
}

function MailField({ label, name, ...props }: ComponentProps<typeof Input> & { label: string; name: string }) {
  const id = 'mail-connection-' + name;
  return <Field><FieldLabel htmlFor={id}>{label}</FieldLabel><Input id={id} name={name} required {...props} /></Field>;
}

const securityChoices = [{ value: 'tls', label: 'SSL / TLS' }, { value: 'starttls', label: 'STARTTLS' }];

function SecurityField({ protocol, container, disabled }: { protocol: 'IMAP' | 'SMTP'; container?: HTMLElement; disabled: boolean }) {
  const name = protocol.toLowerCase() + 'Security';
  const id = 'mail-connection-' + name;
  return <Field>
    <FieldLabel htmlFor={id}>Seguridad {protocol}</FieldLabel>
    <Select name={name} defaultValue="tls" items={securityChoices} disabled={disabled}>
      <SelectTrigger id={id} className="w-full"><SelectValue /></SelectTrigger>
      <SelectContent container={container}>
        {securityChoices.map(choice => <SelectItem key={choice.value} value={choice.value}>{choice.label}</SelectItem>)}
      </SelectContent>
    </Select>
  </Field>;
}

export function MailSetup({ provider, title, description, secureDescription, error, busy, container, onClose, onSubmit }: SetupProps) {
  return <RelaySheet title={title} description={description}
    formId="mail-provider-form" container={container} fullScreenMobile busy={busy} onClose={onClose}
    submitLabel={busy ? 'Comprobando…' : provider === 'gmail' ? 'Continuar con Google' : 'Comprobar y conectar'}
    onSubmit={event => onSubmit(event.currentTarget)}>
    <Alert role="note"><ShieldCheckIcon aria-hidden="true" /><AlertTitle>Conexión segura</AlertTitle><AlertDescription>{secureDescription}</AlertDescription></Alert>
    {provider === 'gmail' ? <div className="space-y-2">
      <h3 className="text-sm font-medium">Continuar con Google</h3>
      <p className="text-muted-foreground text-sm">Google solicitará permiso para leer y organizar mensajes, enviar correo y sincronizar remitentes y destinatarios.</p>
    </div> : <fieldset className="grid min-w-0 gap-4" disabled={busy}>
      {provider === 'server' && <MailField label="Nombre del remitente" name="displayName" autoComplete="name" placeholder="Estudio Moderno" />}
      <MailField label={provider === 'icloud' ? 'Correo de iCloud' : 'Dirección de correo'} name="email" type="email" autoComplete="username" />
      {provider === 'server' && <>
        <div className="grid grid-cols-[minmax(0,1fr)_6rem] gap-3">
          <MailField label="Servidor IMAP" name="imapHost" placeholder="imap.tuservidor.com" autoComplete="off" />
          <MailField label="Puerto IMAP" name="imapPort" type="number" inputMode="numeric" defaultValue={993} min={1} max={65535} />
        </div>
        <SecurityField protocol="IMAP" container={container} disabled={busy} />
        <div className="grid grid-cols-[minmax(0,1fr)_6rem] gap-3">
          <MailField label="Servidor SMTP" name="smtpHost" placeholder="smtp.tuservidor.com" autoComplete="off" />
          <MailField label="Puerto SMTP" name="smtpPort" type="number" inputMode="numeric" defaultValue={465} min={1} max={65535} />
        </div>
        <SecurityField protocol="SMTP" container={container} disabled={busy} />
        <MailField label="Usuario" name="user" autoComplete="username" />
      </>}
      <RelaySheetRow title={provider === 'icloud' ? 'Contraseña específica para aplicaciones' : 'Contraseña'} htmlFor="mail-connection-password" align="start">
        <Input id="mail-connection-password" name="password" type="password" autoComplete="new-password" required />
      </RelaySheetRow>
      {provider === 'icloud' && <p className="text-muted-foreground text-sm">Crea esta contraseña en account.apple.com. Usa una contraseña específica para Moderno.app.</p>}
    </fieldset>}
    {error && <Alert variant="destructive"><AlertCircleIcon aria-hidden="true" /><AlertDescription>{error}</AlertDescription></Alert>}
  </RelaySheet>;
}
