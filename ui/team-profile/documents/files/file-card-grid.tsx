/* Library cards and row actions adapted from @reui/solution-files-1. */
import { EllipsisIcon, FileTextIcon } from 'lucide-react';
import { Badge } from '../../vendor/reui/badge';
import { Button } from '../../vendor/reui/button';
import { IconTile } from '../../vendor/reui/icon-tile';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '../../vendor/reui/dropdown-menu';
import { Item, ItemContent, ItemFooter } from './item';

export type LibraryEntry = {
  id: string;
  name: string;
  kind: string;
  description?: string;
  note?: string;
  client?: string;
  project?: string;
  status?: string;
  date?: string;
  updated?: number;
  template?: boolean;
  open: () => void;
  actions?: { label: string; run: () => void }[];
};

export function FileCardGrid({ rows, container, view }: { rows: LibraryEntry[]; container: HTMLElement; view: 'grid' | 'list' }) {
  const list = view === 'list';
  return (
    <div role="list" aria-label="Resultados de la biblioteca" data-view={view}
      className={list ? 'flex min-w-0 flex-col gap-2' : 'office-card-grid grid min-w-0 grid-cols-1 gap-3'}>
      {rows.map(row => (
        <Item key={row.id} role="listitem" variant="outline"
          className={list
            ? 'flex min-w-0 flex-nowrap items-start gap-3 p-3'
            : 'flex h-full min-w-0 flex-col flex-nowrap items-stretch gap-0! p-0!'}>
          <div className={list ? 'shrink-0' : 'bg-muted/30 relative flex min-h-24 items-center justify-center rounded-t-lg'}>
            <IconTile variant="elevated" aria-hidden="true"><FileTextIcon /></IconTile>
            {!list && <EntryMenu row={row} container={container} floating />}
          </div>
          <ItemContent className={list ? 'min-w-0 gap-1.5' : 'min-w-0 gap-1.5 p-3'}>
            {row.template ? <h3 className="text-sm leading-5 font-medium wrap-anywhere">{row.name}</h3>
              : <Button type="button" variant="ghost" onClick={row.open}
                  className="h-auto w-fit max-w-full min-w-0 justify-start p-0 text-start text-sm leading-5 whitespace-normal wrap-anywhere">
                  {row.name}
                </Button>}
            {row.description && <p className="text-muted-foreground text-sm wrap-anywhere">{row.description}</p>}
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              <Badge variant="outline" className="h-auto max-w-full font-normal whitespace-normal wrap-anywhere">{row.kind}</Badge>
              {row.status && <Badge variant="secondary" className="font-normal">{row.status}</Badge>}
            </div>
            {(row.client || row.project) && <dl className="text-muted-foreground grid min-w-0 gap-1 text-xs wrap-anywhere">
              {row.client && <div><dt className="inline font-medium">Cliente </dt><dd className="inline">{row.client}</dd></div>}
              {row.project && <div><dt className="inline font-medium">Proyecto </dt><dd className="inline">{row.project}</dd></div>}
            </dl>}
            {row.note && <p className="text-muted-foreground text-xs wrap-anywhere">{row.note}</p>}
            {list && row.date && <p className="text-muted-foreground text-xs">{row.date}</p>}
            {list && row.template && <TemplateAction row={row} />}
          </ItemContent>
          {list && <EntryMenu row={row} container={container} />}
          {!list && (row.template || row.date) && <ItemFooter className="mt-auto basis-auto! flex-wrap items-center justify-between gap-2 border-t px-3 py-2">
            {row.date && <span className="text-muted-foreground text-xs">{row.date}</span>}
            {row.template && <TemplateAction row={row} />}
          </ItemFooter>}
        </Item>
      ))}
    </div>
  );
}

function TemplateAction({ row }: { row: LibraryEntry }) {
  return <Button type="button" variant="outline" size="sm" className="w-fit" aria-label={'Usar plantilla: ' + row.name} onClick={row.open}>Usar plantilla</Button>;
}

function EntryMenu({ row, container, floating }: { row: LibraryEntry; container: HTMLElement; floating?: boolean }) {
  if (!row.actions?.length) return null;
  return <DropdownMenu>
    <DropdownMenuTrigger render={<Button type="button" variant="ghost" size="icon-sm"
      className={floating ? 'absolute end-2 top-2' : 'shrink-0'} aria-label={'Opciones de ' + row.name}><EllipsisIcon /></Button>} />
    <DropdownMenuContent container={container} align="end">
      {row.actions.map(action => <DropdownMenuItem key={action.label} onClick={action.run}>{action.label}</DropdownMenuItem>)}
    </DropdownMenuContent>
  </DropdownMenu>;
}
