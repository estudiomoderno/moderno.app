import { useId, useLayoutEffect, useRef, useState } from 'react';
import { SearchIcon, XIcon } from 'lucide-react';
import { cn } from 'cn';
import { layouts } from './licensed/integrations-layouts';
import { RelaySheet, RelaySheetRow } from './licensed/relay-sheet';
import { categories, filterIntegrations, integrations, type Integration } from './integrations-catalog';
import { Alert, AlertDescription } from './vendor/reui/alert';
import { Badge } from './vendor/reui/badge';
import { Button, buttonVariants } from './vendor/reui/button';
import { Field } from './vendor/reui/field';
import { Frame, FrameFooter, FramePanel } from './vendor/reui/frame';
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from './vendor/reui/input-group';
import { Item, ItemMedia } from './vendor/reui/item';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './vendor/reui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './vendor/reui/tabs';

const monochromeLogos = new Set(['apple-calendar', 'anthropic', 'openai', 'webhooks']);

type Connection = { id: string; provider: 'gmail' | 'apple-calendar'; account: string; status: 'connected' | 'review' | 'issued'; };
type Action = 'projects' | 'contacts' | 'products' | 'calendar' | 'calendarExport' | 'appleOpen' | 'appleRotate' | 'appleRevoke' | 'mail' | 'gmailConnect' | 'mailDisconnect';
type Feedback = { url: string; webcal: string };
type Controls = { query: string; category: string };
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

function Logo({ item }: { item: Integration }) {
  return <img src={item.logo} width={24} height={24} className={cn('size-6 object-contain', monochromeLogos.has(item.id) && 'dark:invert')} alt="" />;
}

function Details({ item, props, close, trigger }: {
  item: Integration; props: Props; close: () => void; trigger: HTMLElement | null;
}) {
  const accounts = props.connections.filter(connection => connection.provider === item.id);
  const preferred = accounts.find(connection => connection.status === 'connected') ?? accounts[0];
  const [accountId, setAccountId] = useState(preferred?.id);
  const connection = accountId ? accounts.find(account => account.id === accountId) : preferred;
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
    onSubmit={() => { const selectedAction = confirm ? connection && confirm : action?.action; if (selectedAction) void run(selectedAction); }}
    footer={<>
      <Button type="button" className="w-full" variant="outline" disabled={busy} onClick={confirm ? () => { setConfirm(undefined); setNotice(''); } : close}>{confirm ? 'Cancelar' : 'Cerrar'}</Button>
      {confirm ? <Button type="submit" form={formId} disabled={busy || !connection} variant={confirm === 'appleRotate' ? 'default' : 'destructive'}>
        {confirm === 'mailDisconnect' ? 'Desconectar' : confirm === 'appleRotate' ? 'Renovar enlace' : 'Revocar enlace'}
      </Button> : !link && action ? <Button type="submit" form={formId} disabled={busy}>{action.confirmation}</Button> : null}
    </>}>
    <dl className="space-y-3 text-sm">
      <div><dt className="font-medium">Dónde se utiliza</dt><dd className="text-muted-foreground">{item.module}</dd></div>
      <div><dt className="font-medium">Ámbito</dt><dd className="text-muted-foreground">{item.scope}</dd></div>
      {connection && accounts.length === 1 && <div><dt className="font-medium">Cuenta o servicio</dt><dd className="text-muted-foreground break-all">{connection.account}</dd></div>}
      {connection && accounts.length > 1 && <div>
        <dt className="font-medium" id={formId + '-account-label'}>Cuenta o servicio</dt>
        <dd className="mt-1">
          <Select value={connection.id} disabled={busy || Boolean(confirm)} onValueChange={id => {
            if (typeof id === 'string') { setAccountId(id); setNotice(''); }
          }}>
            <SelectTrigger aria-labelledby={formId + '-account-label'} className="max-w-full">
              <SelectValue>{connection.account}</SelectValue>
            </SelectTrigger>
            <SelectContent container={props.container} alignItemWithTrigger={false}>
              {accounts.map(account => <SelectItem key={account.id} value={account.id}>{account.account}</SelectItem>)}
            </SelectContent>
          </Select>
        </dd>
      </div>}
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
  const [selection, setSelection] = useState<Integration>();
  const trigger = useRef<HTMLElement | null>(null);
  const search = useRef<HTMLInputElement>(null);
  const categoryChoices = [
    { id: 'all', label: 'Todas', count: integrations.length },
    ...categories.map(({ id, label, entries }) => ({ id, label, count: entries.length })),
  ];
  const cards = filterIntegrations(controls.query, controls.category).flatMap(category =>
    category.entries.map(item => ({ item, typeLabel: category.label })));
  const g = layouts.gallery;

  return <section className={cn(g.root, 'mx-auto max-w-6xl min-w-0 text-start')} aria-labelledby="integrations-heading" data-integrations-center>
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className={g.heading}>
        <h1 className={g.title} id="integrations-heading">Integraciones</h1>
        <p className={g.subtitle}>Vincula herramientas externas y administra los accesos que has autorizado.</p>
      </div>
      <Field className={cn(layouts.input.wrapper, 'w-full min-w-0')}>
        <InputGroup>
          <InputGroupAddon><SearchIcon aria-hidden="true" /></InputGroupAddon>
          <InputGroupInput ref={search} aria-label="Buscar integraciones" placeholder="Buscar por nombre o función" value={controls.query}
            onChange={event => onChange({ ...controls, query: event.currentTarget.value })} />
          {controls.query && <InputGroupAddon align="inline-end"><InputGroupButton type="button" size="icon-xs" aria-label="Limpiar búsqueda"
            onClick={() => { onChange({ ...controls, query: '' }); search.current?.focus(); }}>
            <XIcon aria-hidden="true" />
          </InputGroupButton></InputGroupAddon>}
        </InputGroup>
      </Field>
    </header>
    <Tabs value={controls.category} onValueChange={category => {
      if (typeof category === 'string') onChange({ ...controls, category });
    }} className="min-w-0 gap-4">
      <div className="w-full min-w-0 overflow-x-auto overscroll-x-contain pb-2" data-integration-filters>
        <TabsList aria-label="Tipo de integración" className="h-auto! min-w-max justify-start gap-1.5 bg-transparent p-1 xl:gap-1 xl:px-0.5">
          {categoryChoices.map(category => <TabsTrigger key={category.id} value={category.id}
            data-integration-filter={category.id} aria-label={category.label}
            aria-description={`${category.count} ${category.count === 1 ? 'integración' : 'integraciones'}`}
            className={cn(layouts.tabs.trigger, 'group/filter h-8 flex-none gap-1.5 rounded-full border-border bg-background px-2 text-xs text-foreground data-active:border-primary! data-active:bg-primary! data-active:text-primary-foreground! data-active:shadow-none! xl:gap-1 xl:px-[5px]')}>
            {category.label}
            <Badge variant="outline" size="sm" className="rounded-full px-1 group-data-active/filter:border-current/25 group-data-active/filter:bg-transparent group-data-active/filter:text-current">
              {category.count}
            </Badge>
          </TabsTrigger>)}
        </TabsList>
      </div>
      <TabsContent value={controls.category} className="min-w-0 space-y-4">
        {props.mailError && <Alert variant="destructive" role="alert">
          <AlertDescription>{props.mailError} <Button size="xs" type="button" variant="outline" disabled={props.loading} onClick={props.onRetry}>Reintentar</Button></AlertDescription>
        </Alert>}
        {!cards.length && <p className={g.subtitle} role="status">No se han encontrado integraciones.</p>}
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,15rem),1fr))] gap-5" data-integrations-grid>
          {cards.map(({ item, typeLabel }) => {
            const linked = connections.filter(connection => connection.provider === item.id);
            const connected = linked.find(connection => connection.status === 'connected');
            const action = primary(item, props, connected ?? linked[0]);
            const canConnect = action?.action === 'gmailConnect' || (action?.action === 'appleOpen' && !linked.length);
            const label = connected ? 'Configurar' : canConnect ? 'Conectar' : 'Ver detalles';
            return <Frame key={item.id} variant="ghost" className="min-w-0 bg-transparent p-0" data-integration={item.id}>
              <FramePanel className="flex min-w-0 flex-col gap-3 rounded-xl p-4 shadow-none">
                <div className="flex min-w-0 items-center gap-3">
                  <Item className={cn(g.media, 'border-0 shadow-none')}>
                    <ItemMedia variant="icon" className={g.logo}><Logo item={item} /></ItemMedia>
                  </Item>
                  <div className="min-w-0">
                    <h2 className="text-sm font-semibold">{item.name}</h2>
                    <p className="text-muted-foreground text-xs">{typeLabel}</p>
                  </div>
                </div>
                <p className={g.description}>{item.description}</p>
                <FrameFooter className={cn(g.footer, 'mt-auto min-w-0 flex-wrap gap-2 p-0')}>
                  <Button type="button" size="sm" variant={canConnect && !connected ? 'default' : 'outline'}
                    aria-label={label + ' · ' + item.name} onClick={event => { trigger.current = event.currentTarget; setSelection(item); }}>
                    {label}
                  </Button>
                  {connected && <Badge variant={layouts.connected} className="bg-(--success)" data-integration-connected>Conectada</Badge>}
                </FrameFooter>
              </FramePanel>
            </Frame>;
          })}
        </div>
      </TabsContent>
    </Tabs>
    {selection && <Details key={selection.id} item={selection} props={props} close={() => setSelection(undefined)} trigger={trigger.current} />}
  </section>;
}
