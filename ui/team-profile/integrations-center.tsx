import { useId, useLayoutEffect, useRef, useState } from 'react';
import { BoxIcon, CalendarDaysIcon, CircuitBoardIcon, EllipsisVerticalIcon, FolderIcon, MailIcon, MessageCircleIcon, PlugZapIcon, PlusIcon, SearchIcon, SparklesIcon, XIcon } from 'lucide-react';
import { layouts } from './licensed/integrations-layouts';
import { RelaySheet, RelaySheetRow } from './licensed/relay-sheet';
import { categories, filterIntegrations, integrations, type Integration } from './integrations-catalog';
import { Alert, AlertDescription } from './vendor/reui/alert';
import { Badge } from './vendor/reui/badge';
import { Button, buttonVariants } from './vendor/reui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuTrigger } from './vendor/reui/dropdown-menu';
import { Field } from './vendor/reui/field';
import { Frame, FrameDescription, FrameFooter, FrameHeader, FramePanel, FrameTitle } from './vendor/reui/frame';
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from './vendor/reui/input-group';
import { Item, ItemActions, ItemContent, ItemDescription, ItemMedia, ItemTitle } from './vendor/reui/item';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './vendor/reui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './vendor/reui/tabs';

const icons = {
  archivos: FolderIcon, correo: MailIcon, calendarios: CalendarDaysIcon, comunicacion: MessageCircleIcon,
  planos: BoxIcon, ia: SparklesIcon, automatizaciones: CircuitBoardIcon, captura: BoxIcon,
};

const catalogStatus: Record<string, string> = {
  rayon: '', 'apple-calendar': '', openai: 'Servicio de Moderno',
  whatsapp: 'Business planificada', clipper: 'Extensión planificada', autodesk: 'Conexión planificada',
};

type Connection = { id: string; provider: 'gmail' | 'apple-calendar'; account: string; status: 'connected' | 'review' | 'issued'; };
type Action = 'projects' | 'contacts' | 'products' | 'calendar' | 'calendarExport' | 'appleOpen' | 'appleRotate' | 'appleRevoke' | 'mail' | 'gmailConnect' | 'mailDisconnect';
type Feedback = { url: string; webcal: string };
type Controls = { tab: 'catalog' | 'connections'; query: string; category: string };
type Props = {
  container: HTMLElement;
  controls: Controls;
  mailError: string;
  connections: Connection[];
  appleAvailable: boolean;
  production: boolean;
  canOpen: { projects: boolean; contacts: boolean; products: boolean; calendar: boolean; mail: boolean };
  loading: boolean;
  onChange: (controls: Controls) => void;
  onAction: (action: Action, id?: string) => Promise<Feedback | undefined>;
  onRetry: () => void;
};

type Selection = { item: Integration; connection?: Connection };
type Primary = { label: string; confirmation: string; action: Action };

function primary(item: Integration, { canOpen, appleAvailable }: Props, connection?: Connection): Primary | null {
  if (item.id === 'rayon' && canOpen.projects) return { label: 'Vincular enlace', confirmation: 'Abrir Proyectos', action: 'projects' };
  if (item.id === 'autodesk' && canOpen.projects) return { label: 'Subir archivo', confirmation: 'Abrir Proyectos', action: 'projects' };
  if (item.id === 'whatsapp' && canOpen.contacts) return { label: 'Abrir Agenda', confirmation: 'Abrir Agenda', action: 'contacts' };
  if (item.id === 'clipper' && canOpen.products) return { label: 'Abrir Productos', confirmation: 'Abrir Productos', action: 'products' };
  if (item.id === 'gmail' && canOpen.mail) {
    if (connection?.status === 'connected') return { label: 'Abrir Mail', confirmation: 'Abrir Mail', action: 'mail' };
    const label = connection ? 'Reconectar cuenta' : 'Conectar cuenta';
    return { label, confirmation: 'Continuar a Mail', action: 'gmailConnect' };
  }
  if (item.id === 'apple-calendar' && canOpen.calendar) {
    if (appleAvailable) return { label: 'Suscribirse', confirmation: 'Mostrar enlace', action: 'appleOpen' };
    return { label: 'Exportar calendario', confirmation: 'Descargar .ics', action: 'calendarExport' };
  }
  return null;
}

const liveDetails: Record<string, string> = {
  gmail: 'Continúa en Mail para autorizar tu buzón personal con Google. La conexión pertenece a quien la autoriza y sus mensajes se consultan en Mail.',
  'apple-calendar': 'Descarga un archivo .ics para importar tus citas en Apple Calendar. El archivo corresponde al momento de la exportación. Las citas se editan en Moderno.',
  clipper: 'Abre Productos o Compras para importar desde una URL, revisar la captura y elegir el destino. La extensión de Chrome sigue planificada.',
  openai: 'Las funciones de OpenAI están disponibles desde el Secretario cuando el estudio tiene acceso. Moderno gestiona el servicio y aplica los permisos del módulo desde el que se consulta.',
};

function Logo({ item, type }: { item: Integration; type?: string }) {
  const Icon = type ? icons[type as keyof typeof icons] : item.id === 'gmail' ? MailIcon : CalendarDaysIcon;
  return item.logo
    ? <img src={item.logo} className="size-6 object-contain" alt="" />
    : <Icon aria-hidden="true" className="size-5" />;
}

function ConnectionBadge({ status }: { status: Connection['status'] }) {
  return <Badge variant="outline">
    <span className={'size-1.5 rounded-full ' + (status === 'review' ? 'bg-warning' : 'bg-success')} aria-hidden="true" />
    {{ connected: 'Conectada', review: 'Requiere reconexión', issued: 'Enlace emitido' }[status]}
  </Badge>;
}

function Details({ selection, props, close, trigger }: {
  selection: Selection; props: Props; close: () => void; trigger: HTMLElement | null;
}) {
  const { item, connection } = selection;
  const formId = useId();
  const [busy, setBusy] = useState(false);
  const acting = useRef(false);
  const [notice, setNotice] = useState('');
  const [copyState, setCopyState] = useState(false);
  const [link, setLink] = useState<Feedback>();
  const [confirm, setConfirm] = useState<'appleRevoke' | 'appleRotate' | 'mailDisconnect'>();
  useLayoutEffect(() => {
    const root = props.container.getRootNode();
    if (!(root instanceof ShadowRoot)) return;
    root.host.setAttribute('data-integration-sheet-open', '');
    return () => root.host.removeAttribute('data-integration-sheet-open');
  }, [props.container]);
  const action = primary(item, props, connection);
  const detail = props.production ? liveDetails[item.id] ?? item.detail : item.detail;
  const confirmText = confirm === 'mailDisconnect'
    ? 'Moderno dejará de leer y enviar correo con esta cuenta y retirará la credencial guardada. Tus mensajes y archivos permanecerán en Gmail.'
    : confirm === 'appleRotate' ? 'El enlace anterior dejará de actualizarse. Después tendrás que suscribirte con el enlace nuevo.'
    : 'Los calendarios suscritos con el enlace actual dejarán de actualizarse. Las citas de Moderno se conservarán.';

  async function run(action: Action) {
    if (acting.current) return;
    acting.current = true;
    setBusy(true);
    setNotice('');
    try {
      const result = await props.onAction(action, connection?.id);
      if (result) { setLink(result); setCopyState(false); setConfirm(undefined); }
      else close();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'La operación no se ha podido completar. Vuelve a intentarlo.');
    } finally { acting.current = false; setBusy(false); }
  }

  return <RelaySheet container={props.container} formId={formId} title={item.name} description={item.description}
    fullScreenMobile busy={busy} onClose={close} finalFocus={() => trigger?.isConnected ? trigger : undefined}
    onSubmit={() => { const selectedAction = confirm ?? action?.action; if (selectedAction) void run(selectedAction); }}
    footer={<>
      <Button type="button" className="w-full" variant="outline" disabled={busy} onClick={confirm ? () => { setConfirm(undefined); setNotice(''); } : close}>{confirm ? 'Cancelar' : 'Cerrar'}</Button>
      {confirm ? <Button type="submit" form={formId} disabled={busy} variant={confirm === 'appleRotate' ? 'default' : 'destructive'}>
        {confirm === 'mailDisconnect' ? 'Desconectar' : confirm === 'appleRotate' ? 'Renovar enlace' : 'Revocar enlace'}
      </Button> : !link && action ? <Button type="submit" form={formId} disabled={busy}>{action.confirmation}</Button> : null}
    </>}>
    <dl className="space-y-3 text-sm">
      <div><dt className="font-medium">Dónde se utiliza</dt><dd className="text-muted-foreground">{item.module}</dd></div>
      <div><dt className="font-medium">Ámbito</dt><dd className="text-muted-foreground">{item.scope}</dd></div>
      {connection && <div><dt className="font-medium">Cuenta o servicio</dt><dd className="text-muted-foreground break-all">{connection.account}</dd></div>}
    </dl>
    <p className="text-muted-foreground text-sm">{detail}</p>
    {action?.action === 'calendarExport' && <Button type="button" size="sm" variant="outline" disabled={busy}
      onClick={() => void run('calendar')}>Abrir Calendario</Button>}
    {link && <RelaySheetRow title="Enlace privado" htmlFor={formId + '-url'} hint="Cualquier persona con el enlace puede consultar el calendario que comparte.">
      <div className="flex flex-wrap gap-2">
        <a data-slot="button" className={buttonVariants({ variant: 'outline', size: 'sm' })} href={link.webcal}>Abrir en Apple Calendar</a>
        <Button type="button" size="sm" variant="outline" onClick={async () => {
          try { await navigator.clipboard.writeText(link.url); setCopyState(true); setNotice(''); }
          catch { setNotice('Copia el enlace desde el campo de texto.'); }
        }}>{copyState ? 'Copiado' : 'Copiar enlace'}</Button>
      </div>
      <InputGroup className="mt-2"><InputGroupInput readOnly value={link.url} id={formId + '-url'} onFocus={event => event.currentTarget.select()} /></InputGroup>
      <p className="mt-1 text-xs text-muted-foreground">También puedes pegar el enlace en Archivo → Nueva suscripción a calendario de Apple Calendar.</p>
    </RelaySheetRow>}
    {confirm && <Alert variant={confirm === 'appleRotate' ? 'default' : 'destructive'}><AlertDescription>{confirmText}</AlertDescription></Alert>}
    {!confirm && connection?.provider === 'gmail' && <Button type="button" variant="outline" onClick={() => setConfirm('mailDisconnect')}>Desconectar cuenta</Button>}
    {!confirm && connection?.provider === 'apple-calendar' && <div className="flex flex-wrap gap-2">
      <Button type="button" variant="outline" disabled={busy} onClick={() => setConfirm('appleRotate')}>Renovar enlace</Button>
      <Button type="button" variant="outline" disabled={busy} onClick={() => setConfirm('appleRevoke')}>Revocar enlace</Button>
    </div>}
    {notice && <Alert variant="destructive" role="alert"><AlertDescription>{notice}</AlertDescription></Alert>}
  </RelaySheet>;
}

export function IntegrationsCenter(props: Props) {
  const { controls, onChange, connections } = props;
  const [selection, setSelection] = useState<Selection>();
  const trigger = useRef<HTMLElement | null>(null);
  const open = (item: Integration, button: HTMLElement | null, connection?: Connection) => { trigger.current = button; setSelection({ item, connection }); };
  const categoryChoices = [{ id: 'all', label: 'Todos los tipos' }, ...categories];
  const groups = filterIntegrations(controls.query, controls.category);
  const g = layouts.gallery;
  const list = layouts.list;
  const row = layouts.row;

  return <section className={g.root + ' mx-auto text-start'} aria-labelledby="integrations-heading" data-integrations-center>
    <header className={g.header}>
      <div className={g.heading}>
        <h1 className={g.title} id="integrations-heading">Integraciones</h1>
        <p className={g.subtitle}>Vincula herramientas externas y administra los accesos que has autorizado.</p>
      </div>
    </header>
    <Tabs value={controls.tab} onValueChange={tab => {
      if (tab === 'catalog' || tab === 'connections') onChange({ tab, query: '', category: 'all' });
    }}>
      <TabsList aria-label="Integraciones">
        <TabsTrigger value="catalog">Catálogo</TabsTrigger>
        <TabsTrigger value="connections">Mis conexiones</TabsTrigger>
      </TabsList>
      <TabsContent value="catalog" className="space-y-5">
        <div className="flex flex-wrap items-center gap-2">
          <Field className={layouts.input.wrapper + ' min-w-0 flex-1'}>
            <InputGroup>
              <InputGroupAddon><SearchIcon aria-hidden="true" /></InputGroupAddon>
              <InputGroupInput aria-label="Buscar integraciones" placeholder="Buscar por nombre o función" value={controls.query}
                onChange={event => onChange({ ...controls, query: event.currentTarget.value })} />
              {controls.query && <InputGroupAddon align="inline-end"><InputGroupButton type="button" size="icon-xs" aria-label="Limpiar búsqueda"
                onClick={event => { onChange({ ...controls, query: '' }); event.currentTarget.closest('[data-slot=input-group]')?.querySelector('input')?.focus(); }}>
                <XIcon aria-hidden="true" />
              </InputGroupButton></InputGroupAddon>}
            </InputGroup>
          </Field>
          <Select value={controls.category} onValueChange={category => { if (typeof category === 'string') onChange({ ...controls, category }); }}>
            <SelectTrigger aria-label="Tipo de integración"><SelectValue>{categoryChoices.find(category => category.id === controls.category)?.label}</SelectValue></SelectTrigger>
            <SelectContent container={props.container} alignItemWithTrigger={false}>
              {categoryChoices.map(category => <SelectItem key={category.id} value={category.id}>{category.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        {groups.length === 0 && <p className={g.subtitle} role="status">No se han encontrado integraciones.</p>}
        {groups.map(category => <section key={category.id} className="space-y-2" aria-labelledby={'integration-group-' + category.id}>
          <h2 className="text-sm font-semibold" id={'integration-group-' + category.id}>{category.label}</h2>
          <div className={g.grid}>
            {category.entries.map(item => {
              const connection = connections.find(connection => connection.provider === item.id);
              const action = primary(item, props, connection);
              const status = props.production && item.id === 'gmail' ? '' : catalogStatus[item.id] ?? 'Planificada';
              return <Frame key={item.id} className="flex flex-col" data-integration={item.id}>
                <FramePanel className={g.panel + ' flex-1'}>
                  <div className={g.top}><Item className={g.media}><ItemMedia variant="icon" className={g.logo}><Logo item={item} type={category.id} /></ItemMedia></Item></div>
                  <div className="space-y-1">
                    <h3 className="text-sm font-semibold">{item.name}</h3>
                    <p className={g.description}>{item.description}</p>
                  </div>
                </FramePanel>
                <FrameFooter className={g.footer + ' flex-wrap gap-2'}>
                  {connection ? <ConnectionBadge status={connection.status} />
                    : status && <Badge variant="outline">{status}</Badge>}
                  <Button type="button" size="sm" variant={connection ? 'outline' : action ? 'default' : 'ghost'}
                    aria-label={(connection ? 'Configurar' : action?.label ?? 'Ver requisitos') + ' · ' + item.name}
                    onClick={event => open(item, event.currentTarget, connection)}>
                    {action && <PlugZapIcon aria-hidden="true" />}{connection ? 'Configurar' : action?.label ?? 'Ver requisitos'}
                  </Button>
                </FrameFooter>
              </Frame>;
            })}
          </div>
        </section>)}
      </TabsContent>
      <TabsContent value="connections">
        <Frame className={list.root}>
          <FrameHeader className={list.header + ' flex-wrap gap-2'}>
            <div className={list.heading}>
              <FrameTitle>Mis conexiones</FrameTitle>
              <FrameDescription>Gestiona las cuentas y servicios que has autorizado.</FrameDescription>
            </div>
            <Button type="button" className={list.action} onClick={() => onChange({ tab: 'catalog', query: '', category: 'all' })}>
              <span className={list.actionLabel}>Ver catálogo</span><PlusIcon className={list.actionIcon} aria-hidden="true" />
            </Button>
          </FrameHeader>
          <FramePanel className={layouts.group.root}>
            {props.loading && <p role="status" className={layouts.group.description}>Consultando conexiones…</p>}
            {props.mailError && <Alert variant="destructive" role="alert">
              <AlertDescription>{props.mailError} <Button size="xs" type="button" variant="outline" disabled={props.loading} onClick={props.onRetry}>Reintentar</Button></AlertDescription>
            </Alert>}
            {!props.loading && !props.mailError && !connections.length && <p className={layouts.group.description}>Todavía no tienes conexiones autorizadas en este espacio.</p>}
            {connections.map(connection => {
              const item = integrations.find(entry => entry.id === connection.provider);
              if (!item) return null;
              return <Item size="sm" key={connection.id} className={row.root + ' min-w-0 flex-wrap'}>
                <ItemMedia className={row.media}><Item className={row.icon}><Logo item={item} /></Item></ItemMedia>
                <ItemContent className="min-w-0">
                  <ItemTitle>{item.name}</ItemTitle>
                  <ItemDescription className="break-all">{connection.account} · Personal</ItemDescription>
                </ItemContent>
                <ItemActions className={row.actions}>
                  <ConnectionBadge status={connection.status} />
                  <DropdownMenu>
                    <DropdownMenuTrigger render={<Button type="button" variant="outline" size="icon-xs" aria-label={'Acciones de ' + item.name} />}>
                      <EllipsisVerticalIcon aria-hidden="true" />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="min-w-44" container={props.container}>
                      <DropdownMenuGroup><DropdownMenuItem onClick={() => open(item, null, connection)}>Configurar</DropdownMenuItem></DropdownMenuGroup>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </ItemActions>
              </Item>;
            })}
          </FramePanel>
        </Frame>
      </TabsContent>
    </Tabs>
    {selection && <Details selection={selection} props={props} close={() => setSelection(undefined)} trigger={trigger.current} />}
  </section>;
}
