import { useEffect, useState } from 'react';
import { BellIcon, CheckIcon, CircleAlertIcon, DownloadIcon, SendIcon } from 'lucide-react';
import { Toaster, toast } from 'sonner';
import { Alert, AlertDescription, AlertTitle } from './vendor/reui/alert';
import { Badge } from './vendor/reui/badge';
import { Button } from './vendor/reui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from './vendor/reui/dropdown-menu';
import { Spinner } from './vendor/reui/spinner';

type Notice = { key: string; category: string; title: string; detail: string; read: boolean; active: boolean };

// @reui/c-dropdown-menu-17 (Base Nova). The example items are replaced by accessible records and their history.
export function Notifications({ entries, onOpen, onReadAll, onClear, container }: {
  entries: Notice[]; onOpen: (key:string)=>void; onReadAll: ()=>void; onClear: ()=>void; container: HTMLElement;
}) {
  const unread = entries.filter(entry => !entry.read);
  const read = entries.filter(entry => entry.read);
  const label = unread.length ? `Notificaciones (${unread.length})` : 'Notificaciones';
  const notice = (entry: Notice) => <DropdownMenuItem key={entry.key} onClick={() => onOpen(entry.key)}>
    <span className="min-w-0 flex-1 whitespace-normal break-words">
      <span className="block text-xs text-muted-foreground">{entry.category}{!entry.active && ' · Resuelto'}</span>
      <span className="block">{entry.title}</span>
      {entry.detail && <span className="block text-xs text-muted-foreground">{entry.detail}</span>}
    </span>
    {!entry.read && <CheckIcon aria-hidden="true"/>}
  </DropdownMenuItem>;

  return <DropdownMenu>
    <DropdownMenuTrigger render={<Button variant="ghost" size="icon" aria-label={label} title={label} data-notification-trigger className="relative"/>}>
      <BellIcon aria-hidden="true"/>
      {unread.length > 0 && <Badge variant="destructive" size="xs" aria-hidden="true" className="absolute -end-1 -top-1 rounded-full px-1">{unread.length > 99 ? '99+' : unread.length}</Badge>}
    </DropdownMenuTrigger>
    <DropdownMenuContent align="start" className="w-56" container={container}>
      <DropdownMenuGroup>
        <DropdownMenuLabel>Notificaciones</DropdownMenuLabel>
        {!entries.length && <DropdownMenuLabel>Todavía no hay notificaciones</DropdownMenuLabel>}
        {unread.length > 0 && <DropdownMenuItem onClick={onReadAll}>Marcar todas como leídas</DropdownMenuItem>}
        {unread.map(notice)}
      </DropdownMenuGroup>
      {read.length > 0 && <DropdownMenuGroup>
        <DropdownMenuLabel>Historial</DropdownMenuLabel>
        {read.map(notice)}
        <DropdownMenuItem onClick={onClear}>Vaciar historial</DropdownMenuItem>
      </DropdownMenuGroup>}
    </DropdownMenuContent>
  </DropdownMenu>;
}

// @reui/c-spinner-9 and @reui/c-alert-4 (Base Nova).
export function SyncFeedback({ mode, title, detail, retry, retrying, details }: {
  mode: string; title: string; detail: string; retry: ()=>void; retrying: boolean; details: ()=>void;
}) {
  if (mode === 'saving') return <div className="mx-auto flex w-full max-w-xs flex-col gap-3">
    <div className="flex items-center gap-2" role="status" aria-live="polite">
      <Spinner className="size-3.5" role="presentation" aria-hidden="true"/>
      <span className="text-muted-foreground text-sm">{title}…</span>
    </div>
  </div>;
  if (mode !== 'err') return null;
  return <Alert variant="destructive">
    <CircleAlertIcon aria-hidden="true"/>
    <AlertTitle>{title}</AlertTitle>
    <AlertDescription>
      <p>{detail}</p>
      <div className="mt-1 flex flex-wrap items-center gap-2">
        <Button type="button" size="sm" variant="outline" disabled={retrying} onClick={retry}>{retrying && <Spinner className="size-3.5" aria-hidden="true"/>}{retrying ? 'Reintentando…' : 'Reintentar'}</Button>
        <Button type="button" size="sm" variant="ghost" onClick={details}>Ver detalles y copias</Button>
      </div>
    </AlertDescription>
  </Alert>;
}

export function ActionToasts() {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => document.body.classList.contains('dark') ? 'dark' : 'light');
  useEffect(() => {
    const observer = new MutationObserver(() => setTheme(document.body.classList.contains('dark') ? 'dark' : 'light'));
    observer.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);
  return <Toaster position="top-right" theme={theme} duration={2800} dir="ltr" containerAriaLabel="Confirmaciones de acciones"/>;
}

// @reui/c-sonner-19. Use its icon slot with the action reported by the caller.
export function actionToast(message: string) {
  const Icon = /descargad[oa]/i.test(message) ? DownloadIcon : /enviad[oa]/i.test(message) ? SendIcon : /error|no se|no he|⚠/i.test(message) ? CircleAlertIcon : CheckIcon;
  toast(message, { icon: <Icon className="size-4" aria-hidden="true"/> });
}
