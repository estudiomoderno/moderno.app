import { useRef, type FormEvent } from 'react';
import { ArrowLeftIcon, CircleAlertIcon, CreditCardIcon, MoonIcon, ReceiptTextIcon, SunIcon, UploadIcon, UserCircleIcon } from 'lucide-react';
import { layouts } from './licensed/account-settings-layouts';
import { SettingField } from './licensed/account-setting-field';
import { SettingsSection } from './licensed/account-billing-section';
import { AccountNotificationPreferences } from './account-notification-preferences';
import { SaveFailureAlert } from './save-failure-alert';
import { Alert, AlertDescription } from './vendor/reui/alert';
import { Avatar, AvatarFallback, AvatarImage } from './vendor/reui/avatar';
import { Button } from './vendor/reui/button';
import { Card, CardContent, CardFooter } from './vendor/reui/card';
import { Combobox, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxList } from './vendor/reui/combobox';
import { Field, FieldDescription, FieldGroup, FieldLabel } from './vendor/reui/field';
import { Frame, FrameFooter, FrameHeader, FramePanel, FrameTitle } from './vendor/reui/frame';
import { Input } from './vendor/reui/input';
import { InputGroup, InputGroupInput } from './vendor/reui/input-group';
import { Separator } from './vendor/reui/separator';
import { ToggleGroup, ToggleGroupItem } from './vendor/reui/toggle-group';

type Props = {
  page: 'cuenta' | 'facturacion' | 'preferencias';
  values: Record<string, string | boolean>;
  canSave: boolean;
  canEditEmail: boolean;
  dark: boolean;
  busy: boolean;
  message: string;
  error: boolean;
  failedSave: boolean;
  preferences: [string, string][];
  container?: HTMLElement;
  edit: (key: string, value: string | boolean) => void;
  upload: (file: File) => void;
  save: (form?: HTMLFormElement) => void;
  showProfile: () => void;
  showNotifications: () => void;
  setDark: (dark: boolean) => void;
};

const zones = ['UTC', ...Intl.supportedValuesOf('timeZone')];

function PageFeedback({ message, error, failedSave, busy, save }: Props) {
  if (failedSave) return <SaveFailureAlert detail={message} retry={() => save()} retrying={busy} />;
  if (error) return <Alert variant="destructive" role="alert">
    <CircleAlertIcon aria-hidden="true" />
    <AlertDescription>{message}</AlertDescription>
  </Alert>;
  return <p id="settings-status" role="status" className={message ? 'text-muted-foreground text-sm' : 'sr-only'}>{message}</p>;
}

function Profile(props: Props) {
  const { values, edit, upload, busy, canSave, canEditEmail, save, container } = props;
  const fileInput = useRef<HTMLInputElement>(null);
  const p = layouts.profile, image = layouts.photo;
  const currentZone = String(values.timezone ?? '');
  const timezoneOptions = currentZone && !zones.includes(currentZone) ? [currentZone, ...zones] : zones;
  const avatar = typeof values.avatar === 'string' ? values.avatar : undefined;
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    save(event.currentTarget);
  }
  return <section className={p.page}>
    <PageFeedback {...props} />
    <form id="settings-form" onSubmit={submit}>
      <Card className={p.card}>
        <CardContent className={p.body}>
          <div className={image.row}>
            <div className={image.media}>
              <Avatar className={image.avatar}>
                <AvatarImage className="settings-photo" src={avatar || undefined} alt="Foto de perfil" referrerPolicy="no-referrer" />
                <AvatarFallback className={image.fallback}><UserCircleIcon aria-hidden="true" className={image.icon} /></AvatarFallback>
              </Avatar>
            </div>
            <div className={image.content}>
              <div className={image.heading}>
                <h2 className={image.title}>Foto de perfil</h2>
                <p className="text-muted-foreground text-sm">JPG, PNG o WebP · hasta 5 MB</p>
              </div>
              <div className={image.actions}>
                <Button type="button" size="sm" disabled={busy} onClick={() => fileInput.current?.click()}><UploadIcon aria-hidden="true" /> Elegir imagen</Button>
                <input ref={fileInput} id="settings-photo" type="file" accept="image/png,image/jpeg,image/webp" className={image.input}
                  aria-label="Elegir foto de perfil" tabIndex={-1} disabled={busy} onChange={event => {
                    const file = event.currentTarget.files?.[0];
                    event.currentTarget.value = '';
                    if (file) upload(file);
                  }} />
              </div>
            </div>
          </div>
          <Separator className={p.divider} />
          <section className={p.section} aria-labelledby="account-identity">
            <div className={p.sectionHeading}>
              <h2 id="account-identity" className={p.sectionTitle}>Datos personales</h2>
            </div>
            <FieldGroup className={p.grid}>
              <Field className={p.field}>
                <FieldLabel htmlFor="settings-first">Nombre</FieldLabel>
                <Input id="settings-first" defaultValue={String(values.first ?? '')} disabled={busy} maxLength={500}
                  required autoComplete="given-name" onChange={event => edit('first', event.currentTarget.value)} />
              </Field>
              <Field className={p.field}>
                <FieldLabel htmlFor="settings-last">Apellidos</FieldLabel>
                <Input id="settings-last" defaultValue={String(values.last ?? '')} disabled={busy} maxLength={500}
                  autoComplete="family-name" onChange={event => edit('last', event.currentTarget.value)} />
              </Field>
              <Field className={p.field}>
                <FieldLabel htmlFor="settings-email">Correo electrónico</FieldLabel>
                <InputGroup className="w-full">
                  <InputGroupInput id="settings-email" type="email" defaultValue={String(values.email ?? '')} disabled={busy}
                    readOnly={!canEditEmail} maxLength={500} autoComplete="email" required
                    onChange={event => edit('email', event.currentTarget.value)} />
                </InputGroup>
                <FieldDescription>{canEditEmail ? 'Se usa para iniciar sesión. Si cambias la dirección, tendrás que confirmarla por correo.' : 'El administrador del estudio puede ayudarte a cambiar tu dirección.'}</FieldDescription>
              </Field>
            </FieldGroup>
          </section>
          <Separator className={p.divider} />
          <section className={p.section} aria-labelledby="account-region">
            <div className={p.sectionHeading}>
              <h2 id="account-region" className={p.sectionTitle}>Preferencias regionales</h2>
            </div>
            <FieldGroup className={p.grid}>
              <Field className={p.field}>
                <FieldLabel htmlFor="settings-timezone">Zona horaria</FieldLabel>
                <Combobox items={timezoneOptions} defaultValue={currentZone} disabled={busy}
                  onValueChange={value => { if (typeof value === 'string' && timezoneOptions.includes(value)) edit('timezone', value); }}>
                  <ComboboxInput id="settings-timezone" placeholder="Buscar zona horaria" className="w-full" disabled={busy} />
                  <ComboboxContent container={container}>
                    <ComboboxEmpty>No se encontraron zonas horarias.</ComboboxEmpty>
                    <ComboboxList>{(zone: string) => <ComboboxItem key={zone} value={zone}>{zone}</ComboboxItem>}</ComboboxList>
                  </ComboboxContent>
                </Combobox>
              </Field>
            </FieldGroup>
          </section>
        </CardContent>
        <CardFooter className={p.footer}>
          <div className="flex w-full justify-end">
            <Button type="submit" disabled={!canSave || busy}>Guardar cambios</Button>
          </div>
        </CardFooter>
      </Card>
    </form>
  </section>;
}

function Billing({ showProfile }: Props) {
  const { billing: b, plan, invoices } = layouts;
  return <section className={b.page.replace(' max-w-3xl', '')}>
    <div className={`${b.header} justify-end`}>
      <Button type="button" variant="outline" className={b.back} onClick={showProfile}>
        <ArrowLeftIcon aria-hidden="true" /> Volver al perfil
      </Button>
    </div>
    <SettingsSection title="Plan">
      <div className={b.cards}>
        <Card className={plan.card}>
          <CardContent className={plan.body}>
            <div className={plan.identity}>
              <span className="grid size-10 shrink-0 place-items-center rounded-lg border bg-muted text-muted-foreground"><CreditCardIcon className="size-5" aria-hidden="true" /></span>
              <div className={plan.copy}>
                <p className={plan.label}>Suscripción de Moderno.app</p>
                <p className={plan.description}>Tu estudio todavía no tiene datos de suscripción disponibles.</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </SettingsSection>
    <SettingsSection title="Facturas de la suscripción">
      <Card className={invoices.card}>
        <CardContent className="flex items-center gap-4 px-5 py-5 sm:px-6">
          <ReceiptTextIcon className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
          <p className="text-sm text-muted-foreground">No tienes facturas de la suscripción.</p>
        </CardContent>
      </Card>
    </SettingsSection>
  </section>;
}

function Preferences(props: Props) {
  const { values, edit, dark, setDark, showNotifications, preferences, canSave, busy, save } = props;
  const s = layouts.settings;
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    save(event.currentTarget);
  }
  return <section className="w-full space-y-6">
    <PageFeedback {...props} />
    <form id="settings-form" className="flex flex-col gap-5" onSubmit={submit}>
      <Frame variant="ghost" className="w-full bg-transparent p-0">
        <FrameHeader>
          <FrameTitle role="heading" aria-level={2}>Preferencias generales</FrameTitle>
        </FrameHeader>
        <FramePanel className={s.panel}>
          <FieldGroup className={s.fields}>
            <SettingField title="Apariencia" description="Se aplica en este navegador." contentClassName="items-start @md/field-group:items-end" last>
              <ToggleGroup multiple={false} value={[dark ? 'dark' : 'light']} variant="outline" size="sm" aria-label="Apariencia"
                className="max-w-full flex-wrap"
                onValueChange={value => { if (value.includes('dark')) setDark(true); else if (value.includes('light')) setDark(false); }}>
                <ToggleGroupItem value="light"><SunIcon aria-hidden="true" /> Claro</ToggleGroupItem>
                <ToggleGroupItem value="dark"><MoonIcon aria-hidden="true" /> Oscuro</ToggleGroupItem>
              </ToggleGroup>
            </SettingField>
            <Separator />
            <SettingField title="Idioma de la aplicación" description="Idioma disponible en Moderno.app." contentClassName="items-start @md/field-group:items-end" last>
              <span className="text-sm text-muted-foreground">Español</span>
            </SettingField>
          </FieldGroup>
        </FramePanel>
      </Frame>
      <Frame variant="ghost" className="w-full bg-transparent p-0">
        <FrameHeader>
          <FrameTitle role="heading" aria-level={2}>Notificaciones</FrameTitle>
        </FrameHeader>
        <FramePanel>
          <AccountNotificationPreferences {...{ preferences, values, busy, edit, showNotifications }} />
        </FramePanel>
        <FrameFooter className={s.footer}>
          <Button type="submit" disabled={!canSave || busy}>Guardar cambios</Button>
        </FrameFooter>
      </Frame>
    </form>
  </section>;
}

export function AccountSettings(props: Props) {
  if (props.page === 'facturacion') return <Billing {...props} />;
  if (props.page === 'preferencias') return <Preferences {...props} />;
  return <Profile {...props} />;
}
