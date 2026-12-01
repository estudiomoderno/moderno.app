/* Adapted from @reui/solution-files-1. */
import { EllipsisIcon, FileTextIcon } from 'lucide-react';
import { Badge } from '../../vendor/reui/badge';
import { Button } from '../../vendor/reui/button';
import { IconTile } from '../../vendor/reui/icon-tile';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '../../vendor/reui/dropdown-menu';
import { Item, ItemContent, ItemFooter } from './item';

type Tile = {
  id: string;
  name: string;
  kind: string;
  note?: string;
  date?: string;
  open: () => void;
  actions?: { label: string; run: () => void }[];
};

export function FileCardGrid({ rows, container }: { rows: Tile[]; container: HTMLElement }) {
  return (
    <div className="grid grid-cols-1 gap-3 px-4 min-[350px]:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
      {rows.map(row => (
        <Item key={row.id} variant="outline"
          className="group/tile h-full min-w-0 flex-col flex-nowrap items-stretch gap-0! overflow-hidden p-0!">
          <div className="bg-muted/30 relative flex min-h-28 items-center justify-center">
            <IconTile variant="elevated" aria-hidden="true"><FileTextIcon /></IconTile>
            {!!row.actions?.length && <DropdownMenu>
              <DropdownMenuTrigger render={<Button type="button" variant="ghost" size="icon-sm"
                className="absolute end-2 top-2" aria-label={'Opciones de ' + row.name}><EllipsisIcon /></Button>} />
              <DropdownMenuContent container={container} align="end">
                {row.actions.map(action => <DropdownMenuItem key={action.label} onClick={action.run}>{action.label}</DropdownMenuItem>)}
              </DropdownMenuContent>
            </DropdownMenu>}
          </div>
          <ItemContent className="min-w-0 gap-1.5 p-3">
            <div className="flex min-h-10 min-w-0 items-start gap-0.5">
              <Button type="button" variant="ghost" onClick={row.open}
                className="hover:text-primary text-foreground h-auto min-w-0 justify-start p-0 text-start text-sm transition-colors">
                <span className="line-clamp-2 whitespace-normal leading-5 font-medium">{row.name}</span>
              </Button>
            </div>
            <div className="text-muted-foreground flex min-w-0 items-center gap-1.5 text-xs">
              <Badge variant="outline" className="font-normal">{row.kind}</Badge>
            </div>
          </ItemContent>
          {(row.note || row.date) && <ItemFooter className="mt-auto basis-auto! items-center justify-between gap-2 border-t px-3 py-2">
            {row.note && <span className="text-muted-foreground min-w-0 text-xs">{row.note}</span>}
            {row.date && <span className="text-muted-foreground shrink-0 text-xs">{row.date}</span>}
          </ItemFooter>}
        </Item>
      ))}
    </div>
  );
}
