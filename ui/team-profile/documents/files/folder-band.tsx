/* Adapted from @reui/solution-files-1. */
import { FolderIcon } from 'lucide-react';
import { IconTile } from '../../vendor/reui/icon-tile';
import { Button } from '../../vendor/reui/button';
import type { Folder } from '../types';

export function FolderBand({ folders, onOpen, counts }: { folders: Folder[]; onOpen: (id: string) => void; counts: Map<string, number> }) {
  if (!folders.length) return null;
  return (
    <div className="flex flex-col gap-2 px-4">
      <p className="text-muted-foreground text-xs font-medium">Carpetas</p>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {folders.map(folder => (
          <Button key={folder.id} type="button" variant="outline"
            className="h-auto w-full justify-start! gap-2.5 px-2.5 py-2 text-start! font-normal" onClick={() => onOpen(folder.id)}>
            <IconTile variant="elevated" aria-hidden="true"><FolderIcon /></IconTile>
            <span className="flex min-w-0 flex-col items-start gap-0.5">
              <span className="text-foreground w-full truncate text-sm font-medium">{folder.name}</span>
              <span className="text-muted-foreground flex items-center gap-1.5 text-xs tabular-nums">
                {counts.get(folder.id) ?? 0} documentos
              </span>
            </span>
          </Button>
        ))}
      </div>
    </div>
  );
}
