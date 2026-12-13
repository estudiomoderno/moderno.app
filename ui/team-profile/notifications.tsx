import { useEffect, useState } from 'react';
import { BellIcon, CheckIcon, CircleAlertIcon, DownloadIcon, SendIcon } from 'lucide-react';
import { Toaster, toast } from 'sonner';
import { Badge } from './vendor/reui/badge';
import { Button } from './vendor/reui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from './vendor/reui/dropdown-menu';
import { SaveFailureAlert } from './save-failure-alert';

type Notice = { key: string; category: string; title: string; detail: string };

// @reui/c-dropdown-menu-17 (Base Nova). Only pending notifications go in this menu.
export function Notifications({ entries, error, loading, marking, onOpen, onReadAll, onRetry, onShow, container }: {
  entries: Notice[]; error: string; loading: boolean; marking: boolean;
  onOpen: (key:string)=>void; onReadAll: ()=>void; onRetry: ()=>void; onShow: ()=>void; container: HTMLElement;
}) {
  const label = entries.length ? `Notificaciones (${entries.length})` : 'Notificaciones';
  const notice = (entry: Notice) => <DropdownMenuItem key={entry.key} disabled={marking} onClick={() => onOpen(entry.key)}>
    <span className="min-w-0 flex-1 whitespace-normal break-words">
      <span className="block text-xs text-muted-foreground">{entry.category}</span>
      <span className="block">{entry.title}</span>
      {entry.detail && <span className="block text-xs text-muted-foreground">{entry.detail}</span>}
    </span>
    <CheckIcon aria-hidden="true"/>
  </DropdownMenuItem>;

  return <DropdownMenu onOpenChange={open => { if (open) onShow(); }}>
    <DropdownMenuTrigger render={<Button variant="ghost" size="icon" aria-label={label} title={label} data-notification-trigger className="relative"/>}>
      <BellIcon aria-hidden="true"/>
      {entries.length > 0 && <Badge variant="destructive" size="xs" aria-hidden="true" className="absolute -end-1 -top-1 rounded-full px-1">{entries.length > 99 ? '99+' : entries.length}</Badge>}
    </DropdownMenuTrigger>
    <DropdownMenuContent align="start" className="w-56" container={container}>
      <DropdownMenuGroup>
        <DropdownMenuLabel>Notificaciones</DropdownMenuLabel>
        {error && <>
          <DropdownMenuLabel><span role="alert" className="whitespace-normal">{error}</span></DropdownMenuLabel>
          <DropdownMenuItem closeOnClick={false} onClick={onRetry}>Reintentar</DropdownMenuItem>
        </>}
        {loading && <DropdownMenuLabel><span role="status">Consultando notificaciones…</span></DropdownMenuLabel>}
        {!error && !loading && entries.length === 0 && <DropdownMenuLabel>No tienes notificaciones nuevas</DropdownMenuLabel>}
        {entries.length > 0 && <DropdownMenuItem closeOnClick={false} disabled={marking} onClick={onReadAll}>Marcar todas como leídas</DropdownMenuItem>}
        {entries.map(notice)}
      </DropdownMenuGroup>
    </DropdownMenuContent>
  </DropdownMenu>;
}

export function SyncFeedback({ mode, detail, retry, retrying, details }: {
  mode: string; detail: string; retry: ()=>void; retrying: boolean; details?: ()=>void;
}) {
  if (mode !== 'err') return null;
  return <SaveFailureAlert detail={detail} retry={retry} retrying={retrying}>
    {details && <Button type="button" size="sm" variant="ghost" onClick={details}>Ver detalles y copias</Button>}
  </SaveFailureAlert>;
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
