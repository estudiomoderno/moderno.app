import { Button } from './vendor/reui/button';
import { Field, FieldContent, FieldDescription, FieldGroup, FieldLegend, FieldSeparator, FieldSet, FieldTitle } from './vendor/reui/field';
import { Switch } from './vendor/reui/switch';

type Props = {
  preferences: [string, string][];
  values: Record<string, string | boolean>;
  busy: boolean;
  edit: (key: string, value: boolean) => void;
  showNotifications: () => void;
};

// ReUI Base Nova, @reui/c-field-10 — Notification preferences form.
// https://reui.io/r/base-nova/c-field-10.json (source SHA-256 a4e24c8787e50a47e522a9c51b98738344dd13a2a7839859bf165a1fe0bc373a)
export function AccountNotificationPreferences({ preferences, values, busy, edit, showNotifications }: Props) {
  return (
    <FieldGroup>
      <FieldSet>
        <FieldLegend variant="label">En la aplicación</FieldLegend>
        <FieldGroup className="gap-4">
          <Field orientation="responsive">
            <FieldContent>
              <FieldTitle>Actividad en la aplicación</FieldTitle>
              <FieldDescription>Consulta los avisos de tu estudio.</FieldDescription>
            </FieldContent>
            <div className="flex shrink-0 @md/field-group:self-center">
              <Button type="button" variant="outline" onClick={showNotifications}>Ver notificaciones</Button>
            </div>
          </Field>
        </FieldGroup>
      </FieldSet>
      <FieldSeparator />
      <FieldSet>
        <FieldLegend variant="label">Preferencias de correo</FieldLegend>
        <FieldDescription>Las preferencias se guardan para cuando se activen los avisos de tareas por correo.</FieldDescription>
        <FieldGroup className="gap-4">
          {preferences.map(([key, title]) => (
            <Field key={key} orientation="responsive">
              <FieldContent>
                <FieldTitle id={`settings-${key}-label`}>{title}</FieldTitle>
              </FieldContent>
              <div className="flex shrink-0 justify-end @md/field-group:self-center">
                <Switch
                  id={`settings-${key}`}
                  aria-labelledby={`settings-${key}-label`}
                  defaultChecked={values[key] === true}
                  disabled={busy}
                  onCheckedChange={value => edit(key, value)}
                />
              </div>
            </Field>
          ))}
        </FieldGroup>
      </FieldSet>
    </FieldGroup>
  );
}
