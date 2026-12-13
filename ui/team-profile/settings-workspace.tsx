import type { ComponentProps } from 'react';
import { AccountSettings } from './account-settings';
import { accountTeamLayouts } from './licensed/account-team-layouts';
import { StudyTeamSettings } from './settings-study-team';
import { TaxSettings } from './tax-settings';

const pages = {
  preferencias: ['Preferencias', 'Gestiona la apariencia, el idioma y las preferencias de notificaciones.'],
  cuenta: ['Mi cuenta', 'Edita tus datos de acceso y tu zona horaria en Moderno.app.'],
  estudio: ['Estudio', 'Gestiona la identidad, los datos de contacto y los espacios de trabajo de tu estudio.'],
  equipo: ['Equipo', 'Gestiona los miembros, las invitaciones y los permisos del estudio.'],
  facturacion: ['Facturación', 'Consulta la suscripción de tu estudio y sus facturas de Moderno.app.'],
  impuestos: ['Impuestos', 'Configura los impuestos y los datos de facturación de tu estudio.'],
} as const;
const accountViews: Partial<Record<keyof typeof pages, string>> = {
  preferencias: 'ajustes', cuenta: 'perfil', facturacion: 'facturacion',
};

type Props = ComponentProps<typeof AccountSettings>
  | ComponentProps<typeof StudyTeamSettings>
  | (ComponentProps<typeof TaxSettings> & { page: 'impuestos' });

function SettingsPanel(props: Props) {
  switch (props.page) {
    case 'estudio':
    case 'equipo':
      return <StudyTeamSettings key={props.page} {...props} />;
    case 'impuestos':
      return <TaxSettings {...props} />;
    default:
      return <AccountSettings key={props.page} {...props} />;
  }
}

export function SettingsWorkspace(props: Props) {
  const { shell } = accountTeamLayouts;
  const [title, description] = pages[props.page];
  return (
    <section className={`${shell.root} mx-auto text-start`} data-settings-workspace data-settings-page={props.page}
      data-account-view={accountViews[props.page]}>
      <header>
        <h1 className={shell.title}>{title}</h1>
        <p className={shell.description}>{description}</p>
      </header>
      <div className={shell.content}>
        <SettingsPanel {...props} />
      </div>
    </section>
  );
}
