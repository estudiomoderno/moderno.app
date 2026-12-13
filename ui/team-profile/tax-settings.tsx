import { useState, type ReactNode } from 'react';
import { CircleAlertIcon } from 'lucide-react';
import { layouts } from './licensed/account-settings-layouts';
import { SettingField } from './licensed/account-setting-field';
import { TaxFieldSwitch } from './licensed/tax-field-7';
import { SaveFailureAlert } from './save-failure-alert';
import { SettingsPhoneField } from './settings-phone-field';
import { Alert, AlertDescription } from './vendor/reui/alert';
import { Button } from './vendor/reui/button';
import { Field, FieldGroup, FieldLabel, FieldLegend, FieldSeparator, FieldSet } from './vendor/reui/field';
import { Frame, FrameDescription, FrameFooter, FrameHeader, FramePanel, FrameTitle } from './vendor/reui/frame';
import { Input } from './vendor/reui/input';
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from './vendor/reui/select';

type Props = {
  values: Record<string, string | number | boolean>;
  countries: string[];
  currencies: string[];
  countryCodes: Record<string, string>;
  bankChoices: string[];
  canSave: boolean;
  busy: boolean;
  message: string;
  error: boolean;
  failedSave: boolean;
  container?: HTMLElement;
  edit: (key: string, value: string | boolean) => void;
  save: (form?: HTMLFormElement) => void;
};

const idFor = (key: string) => 'settings-' + key;

function SettingsFrame({ title, description, children, footer }: {
  title: string;
  description: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const styles = layouts.settings;
  return <Frame className={styles.frame.replace(' max-w-3xl', '')}>
    <FrameHeader className={styles.heading}>
      <FrameTitle role="heading" aria-level={2}>{title}</FrameTitle>
      <FrameDescription>{description}</FrameDescription>
    </FrameHeader>
    <FramePanel className={styles.panel}>
      <FieldGroup className={styles.fields}>{children}</FieldGroup>
    </FramePanel>
    {footer && <FrameFooter className={styles.footer}>{footer}</FrameFooter>}
  </Frame>;
}

function SettingsFields({ legend, children }: { legend: string; children: ReactNode }) {
  return <FieldSet className="w-full gap-3">
    <FieldLegend className="sr-only">{legend}</FieldLegend>
    <FieldGroup className="gap-3">{children}</FieldGroup>
  </FieldSet>;
}

function FiscalInput({ field, label, values, busy, edit, percent = false }: Pick<Props, 'values' | 'busy' | 'edit'> & {
  field: string;
  label: string;
  percent?: boolean;
}) {
  const id = idFor(field);
  return <Field>
    <FieldLabel htmlFor={id}>{label}</FieldLabel>
    <Input id={id} type={percent ? 'number' : 'text'} defaultValue={String(values[field] ?? '')} disabled={busy}
      onChange={event => edit(field, event.currentTarget.value)}
      {...(percent ? { min: 0, max: 100, step: 'any', inputMode: 'decimal' as const } : { maxLength: 500 })} />
  </Field>;
}

function FiscalSelect({ field, label, options, values, busy, edit, container }: Pick<Props, 'values' | 'busy' | 'edit' | 'container'> & {
  field: string;
  label: string;
  options: string[];
}) {
  const id = idFor(field);
  const existing = String(values[field] ?? '');
  const [selected, setSelected] = useState(existing);
  const available = [...new Set([existing, ...options])];
  return <Field>
    <FieldLabel htmlFor={id}>{label}</FieldLabel>
    <Select value={selected} disabled={busy} onValueChange={value => {
      if (value === null) return;
      setSelected(value);
      edit(field, value);
    }}>
      <SelectTrigger id={id} className="w-full"><SelectValue>{selected || 'Seleccionar'}</SelectValue></SelectTrigger>
      <SelectContent container={container}>
        <SelectGroup>{available.map(value => <SelectItem key={value} value={value}>{value || 'Sin seleccionar'}</SelectItem>)}</SelectGroup>
      </SelectContent>
    </Select>
  </Field>;
}

export function TaxSettings(props: Props) {
  const { values, countries, currencies, bankChoices, canSave, busy, message, error, failedSave, container, edit, save } = props;
  const inputProps = { values, busy, edit };
  const selectProps = { ...inputProps, container };
  const [paymentIban, setPaymentIban] = useState(String(values.paymentIban ?? ''));
  function changeIban(value: string) {
    setPaymentIban(value);
    edit('paymentIban', value);
  }

  return <form id="settings-form" data-account-view="impuestos" className="flex flex-col gap-5" onSubmit={event => {
    event.preventDefault();
    save(event.currentTarget);
  }}>
    <SettingsFrame title="Configuración fiscal" description="Impuestos y datos de facturación de tu estudio.">
      <SettingField title="País y divisa" description="Configuración que se aplicará a los nuevos documentos." contentClassName="@md/field-group:w-[22rem]">
        <SettingsFields legend="País y divisa">
          <FiscalSelect field="country" label="País fiscal" options={countries} {...selectProps} />
          <FiscalSelect field="currency" label="Divisa" options={currencies} {...selectProps} />
        </SettingsFields>
      </SettingField>
      <SettingField title="Impuestos y retención" description="Valores predeterminados para las operaciones del estudio." contentClassName="@md/field-group:w-[22rem]" last>
        <SettingsFields legend="Impuestos y retención">
          <FiscalInput field="taxName" label="Nombre del impuesto" {...inputProps} />
          <FiscalInput field="vat" label="Impuesto por defecto (%)" percent {...inputProps} />
          <FiscalInput field="irpf" label="Retención por defecto (%)" percent {...inputProps} />
          <FieldSeparator />
          <TaxFieldSwitch id={idFor('retention')} title="Aplicar retención" description="Utiliza la retención por defecto en los nuevos documentos."
            checked={values.retention === true} disabled={busy} onChange={checked => edit('retention', checked)} />
        </SettingsFields>
      </SettingField>
    </SettingsFrame>

    <SettingsFrame title="Emisor de documentos" description="Datos para tus facturas y presupuestos.">
      <SettingField title="Identificación" description="Datos fiscales del emisor." contentClassName="@md/field-group:w-[22rem]">
        <SettingsFields legend="Identificación del emisor">
          <FiscalInput field="emitter_name" label="Razón social" {...inputProps} />
          <FiscalInput field="emitter_nif" label="NIF / CIF" {...inputProps} />
        </SettingsFields>
      </SettingField>
      <SettingField title="Dirección y contacto" description="Datos que figurarán en los documentos." contentClassName="@md/field-group:w-[22rem]">
        <SettingsFields legend="Dirección y contacto del emisor">
          <FiscalInput field="emitter_addr" label="Dirección" {...inputProps} />
          <FiscalInput field="emitter_city" label="Ciudad" {...inputProps} />
          <FiscalSelect field="emitter_country" label="País" options={countries} {...selectProps} />
          <Field>
            <FieldLabel htmlFor={idFor('emitter_phone')}>Teléfono</FieldLabel>
            <SettingsPhoneField id={idFor('emitter_phone')} initial={String(values.emitter_phone ?? '')} busy={busy} container={container}
              countryCodes={props.countryCodes} phoneCountry={String(values.country ?? '')} onChange={value => edit('emitter_phone', value)} />
          </Field>
        </SettingsFields>
      </SettingField>
      <SettingField title="Margen y numeración" description="Margen predeterminado y prefijos de los nuevos documentos." contentClassName="@md/field-group:w-[22rem]" last>
        <SettingsFields legend="Margen y numeración">
          <FiscalInput field="margin" label="Margen por defecto (%)" percent {...inputProps} />
          <FiscalInput field="fc" label="Serie de facturas" {...inputProps} />
          <FiscalInput field="ps" label="Serie de presupuestos" {...inputProps} />
        </SettingsFields>
      </SettingField>
    </SettingsFrame>

    <SettingsFrame title="Pagos por transferencia" description="La cuenta se usará en los nuevos documentos. Los anteriores conservan sus datos."
      footer={<Button type="submit" disabled={!canSave || busy}>Guardar cambios</Button>}>
      <SettingField title="Cuenta bancaria" description="Cuenta que se indicará al solicitar el pago por transferencia." contentClassName="@md/field-group:w-[22rem]" last>
        <SettingsFields legend="Cuenta bancaria para nuevos documentos">
          <Field>
            <FieldLabel htmlFor={idFor('paymentIban')}>IBAN</FieldLabel>
            <Input id={idFor('paymentIban')} value={paymentIban} maxLength={500} disabled={busy} onChange={event => changeIban(event.currentTarget.value)} />
          </Field>
          {bankChoices.length > 0 && <div className="flex flex-col gap-2">
            <p className="text-muted-foreground text-xs">Hay dos cuentas anteriores distintas. Elige cuál usar para los nuevos documentos o escribe otra arriba.</p>
            {bankChoices.map(iban => <Button key={iban} type="button" variant="outline" disabled={busy} aria-pressed={paymentIban === iban}
              className="h-auto min-h-9 justify-start whitespace-normal break-all" onClick={() => changeIban(iban)}>Usar {iban}</Button>)}
          </div>}
        </SettingsFields>
      </SettingField>
    </SettingsFrame>

    {failedSave ? <SaveFailureAlert detail={message} retry={() => save()} retrying={busy} /> : error && <Alert variant="destructive" role="alert">
      <CircleAlertIcon aria-hidden="true" />
      <AlertDescription>{message}</AlertDescription>
    </Alert>}
  </form>;
}
