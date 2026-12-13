import { useRef, useState, type FormEvent, type ReactNode } from 'react'
import { CircleAlertIcon, ImageIcon, PlusIcon, UploadIcon, XIcon } from 'lucide-react'
import { accountTeamLayouts } from './licensed/account-team-layouts'
import { SettingRow } from './licensed/account-team-setting-row'
import { TeamUpgrade } from './licensed/team-upgrade/team-upgrade'
import { SaveFailureAlert } from './save-failure-alert'
import { SettingsPhoneField } from './settings-phone-field'
import { SettingsTeamGrid, type TeamActions, type TeamSnapshot } from './settings-team-grid'
import { Alert, AlertDescription } from './vendor/reui/alert'
import { Avatar, AvatarFallback, AvatarImage } from './vendor/reui/avatar'
import { Badge } from './vendor/reui/badge'
import { Button } from './vendor/reui/button'
import { FieldGroup } from './vendor/reui/field'
import { Frame, FrameDescription, FrameFooter, FrameHeader, FramePanel, FrameTitle } from './vendor/reui/frame'
import { Input } from './vendor/reui/input'
import { InputGroup, InputGroupAddon, InputGroupText } from './vendor/reui/input-group'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './vendor/reui/select'
import { Textarea } from './vendor/reui/textarea'

type StudioAction = 'workspace' | 'import' | 'history' | 'trash' | 'sync'
type Workspace = { id: string; name: string; current: boolean }

type Props = {
  page: 'estudio' | 'equipo'
  values: Record<string, string | boolean>
  busy: boolean
  canSave: boolean
  message: string
  error: boolean
  failedSave: boolean
  save: (form?: HTMLFormElement) => unknown
  edit: (key: string, value: string) => void
  upload: (file: File) => void
  countries: string[]
  countryCodes: Record<string, string>
  phoneCountry?: string
  workspaces: Workspace[]
  studioAction: (action: StudioAction, workspaceId?: string) => void
  team?: TeamSnapshot
  teamActions?: TeamActions
  showTeamPlans?: () => void
  container?: HTMLElement
}

const { workspace, image } = accountTeamLayouts

function StudyFrame({ title, description, children, footer }: {
  title: string; description?: string; children: ReactNode; footer?: ReactNode
}) {
  return <Frame spacing="sm">
    <FrameHeader>
      <FrameTitle className={workspace.title} role="heading" aria-level={2}>{title}</FrameTitle>
      {description && <FrameDescription>{description}</FrameDescription>}
    </FrameHeader>
    <FramePanel className={workspace.panel}>
      <FieldGroup className={workspace.fields}>{children}</FieldGroup>
    </FramePanel>
    {footer && <FrameFooter className={workspace.footer}>{footer}</FrameFooter>}
  </Frame>
}

function StudyLogo({ value, busy, upload, clear }: {
  value: string; busy: boolean; upload: Props['upload']; clear: () => void
}) {
  const fileInput = useRef<HTMLInputElement>(null)
  const [removed, setRemoved] = useState<string | null>(null)
  const logo = removed === value ? '' : value
  return <div className={image.row}>
    <div className={image.avatarWrap}>
      <Avatar className="size-10 border rounded-lg after:rounded-lg">
        <AvatarImage src={logo || undefined} alt="Logo del estudio" className="rounded-lg" referrerPolicy="no-referrer" />
        <AvatarFallback className="bg-muted text-muted-foreground rounded-lg">
          <ImageIcon aria-hidden="true" className={image.fallbackIcon} />
        </AvatarFallback>
      </Avatar>
    </div>
    <div className={image.actions}>
      <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => fileInput.current?.click()}>
        <UploadIcon aria-hidden="true" /> {logo ? 'Cambiar imagen' : 'Elegir imagen'}
      </Button>
      <input ref={fileInput} id="settings-photo" type="file" accept="image/png,image/jpeg,image/webp" className={image.input}
        aria-label="Elegir logo del estudio" tabIndex={-1} disabled={busy} onChange={event => {
          const file = event.currentTarget.files?.[0]
          event.currentTarget.value = ''
          if (file) upload(file)
        }} />
    </div>
    {logo && <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => { clear(); setRemoved(value) }}>
      <XIcon aria-hidden="true" /> Quitar imagen
    </Button>}
  </div>
}

function Study(props: Props) {
  const { values, edit, upload, busy, canSave, save, countries, workspaces, studioAction, message, error, failedSave, container } = props
  const value = (key: string) => String(values[key] ?? '')
  const row = (key: string, title: string, options: {type?: string; required?: boolean; last?: boolean} = {}) =>
    <SettingRow title={title} labelFor={'settings-' + key} last={options.last}>
      <Input id={'settings-' + key} type={options.type || 'text'} defaultValue={value(key)} maxLength={500}
        required={options.required} disabled={busy} onChange={event => edit(key, event.currentTarget.value)} />
    </SettingRow>
  const country = (key: string, title: string, last?: boolean) => {
    const current = value(key)
    const choices = [...new Set([current, '', ...countries])]
    return <SettingRow title={title} labelFor={'settings-' + key} last={last}>
      <Select defaultValue={current} items={choices.map(choice => ({ value: choice, label: choice || 'Sin seleccionar' }))}
        disabled={busy} onValueChange={selected => edit(key, selected ?? '')}>
        <SelectTrigger id={'settings-' + key} className="w-full"><SelectValue /></SelectTrigger>
        <SelectContent container={container}>
          {choices.map(choice => <SelectItem key={choice} value={choice}>{choice || 'Sin seleccionar'}</SelectItem>)}
        </SelectContent>
      </Select>
    </SettingRow>
  }
  const submit = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); save(event.currentTarget) }
  return <form id="settings-form" className={workspace.wrapper} data-account-view="estudio" onSubmit={submit}>
    {failedSave ? <SaveFailureAlert detail={message} retry={() => save()} retrying={busy} /> : error ?
      <Alert variant="destructive" role="alert"><CircleAlertIcon aria-hidden="true" /><AlertDescription>{message}</AlertDescription></Alert> :
      <p id="settings-status" role="status" className={message ? 'text-muted-foreground text-sm' : 'sr-only'}>{message}</p>}
    <StudyFrame title="Información del estudio" description="Identidad y datos del estudio.">
      <SettingRow title="Logo del estudio" description="JPG, PNG o WebP · hasta 5 MB" labelFor="settings-photo">
        <StudyLogo value={value('logo')} busy={busy} upload={upload} clear={() => edit('logo', '')} />
      </SettingRow>
      {row('name', 'Nombre del estudio', { required: true })}
      {row('type', 'Tipo de estudio')}
      {row('location', 'Localización')}
      {country('country', 'País')}
      {row('taxId', 'Identificación fiscal')}
      {row('web', 'Página web')}
      {row('instagram', 'Instagram')}
      {row('facebook', 'Facebook')}
      <SettingRow title="Sobre el estudio" labelFor="settings-about" last>
        <Textarea id="settings-about" defaultValue={value('about')} disabled={busy} onChange={event => edit('about', event.currentTarget.value)} />
      </SettingRow>
    </StudyFrame>
    <StudyFrame title="Contacto" description="Correo, teléfono y dirección del estudio."
      footer={<Button type="submit" disabled={busy || !canSave}>Guardar cambios</Button>}>
      {row('email', 'Correo de contacto', { type: 'email' })}
      <SettingRow title="Teléfono" labelFor="settings-phone">
        <SettingsPhoneField id="settings-phone" initial={value('phone')} busy={busy} countryCodes={props.countryCodes}
          phoneCountry={props.phoneCountry} container={container} onChange={next => edit('phone', next)} />
      </SettingRow>
      {row('address', 'Dirección')}
      {row('address2', 'Dirección adicional')}
      {row('city', 'Ciudad')}
      {row('postcode', 'Código postal')}
      {row('province', 'Provincia')}
      {country('contactCountry', 'País de contacto', true)}
    </StudyFrame>
    <StudyFrame title="Espacios de trabajo" description="Gestiona las marcas y áreas del estudio."
      footer={<Button type="button" variant="outline" disabled={busy} onClick={() => studioAction('workspace')}><PlusIcon aria-hidden="true" /> Añadir espacio de trabajo</Button>}>
      {workspaces.map((item, index) => <SettingRow title={item.name} key={item.id} last={index === workspaces.length - 1}
        titleAddon={item.current ? <Badge variant="outline" size="sm">Actual</Badge> : undefined}>
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => studioAction('workspace', item.id)} aria-label={'Editar ' + item.name}>Editar</Button>
      </SettingRow>)}
    </StudyFrame>
    <StudyFrame title="Acceso y datos">
      <SettingRow title="Dirección de acceso" description="Las direcciones personalizadas todavía no están disponibles.">
        <InputGroup className={workspace.inputGroup}><InputGroupAddon><InputGroupText>app.moderno.app</InputGroupText></InputGroupAddon></InputGroup>
      </SettingRow>
      <SettingRow title="Datos del estudio" last>
        <div className="flex flex-wrap gap-2">
          {([['import','Importar datos'], ['history','Historial de versiones'], ['trash','Papelera'], ['sync','Estado de guardado']] as const)
            .map(([action, label]) => <Button type="button" key={action} variant="outline" size="sm" disabled={busy} onClick={() => studioAction(action)}>{label}</Button>)}
        </div>
      </SettingRow>
    </StudyFrame>
  </form>
}

export function StudyTeamSettings(props: Props) {
  if (props.page === 'estudio') return <Study {...props} />
  return <div className="space-y-4">
    {props.showTeamPlans && <TeamUpgrade onPlans={props.showTeamPlans} container={props.container} />}
    {props.team && props.teamActions && <SettingsTeamGrid team={props.team} actions={props.teamActions} container={props.container} />}
  </div>
}
