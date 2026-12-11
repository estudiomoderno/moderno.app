import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ProjectSearchInput } from '@/app-shell-source/c-input-group-4';
import type { ProjectSearch } from './app-shell-workspace';

type MountedCards = NonNullable<ReturnType<ProjectSearch['mount']>>;
type CardProps = Parameters<MountedCards['update']>[0];

/* The cards share the same root adapter as the main Projects index so their styles and private covers are reused. */
function SearchCards({ mount, ...props }: CardProps & { mount: ProjectSearch['mount'] }) {
  const slot = useRef<HTMLDivElement>(null);
  const cards = useRef<MountedCards | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  useLayoutEffect(() => {
    const host = document.createElement('div');
    slot.current?.append(host);
    let live = true;
    function recover() { if (live) setUnavailable(true); }
    try {
      cards.current = mount(host, recover);
      if (!cards.current) recover();
    } catch { recover(); }
    return () => {
      live = false;
      const mounted = cards.current;
      cards.current = null;
      queueMicrotask(() => { mounted?.unmount(); host.remove(); });
    };
  }, [mount]);
  useLayoutEffect(() => { cards.current?.update(props); });
  return <>
    <div ref={slot} hidden={unavailable} />
    {unavailable && <p className="text-muted-foreground text-sm" role="alert">No se pudieron cargar las tarjetas de proyectos.</p>}
  </>;
}

export function ProjectSearchDialog({open, onOpenChange, search}: {
  open: boolean; onOpenChange: (open: boolean) => void; search: ProjectSearch;
}) {
  const [query, setQuery] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const results = useRef<HTMLDivElement>(null);
  const resultsId = useId();
  const rows = useMemo(() => open ? search.rows(query) : [], [open, query, search]);
  useLayoutEffect(() => { if (results.current) results.current.scrollTop = 0; }, [query]);

  function close(next: boolean) {
    if (!next) setQuery('');
    onOpenChange(next);
  }
  function select(id: number) {
    close(false);
    search.open(id);
  }
  return <Dialog open={open} onOpenChange={close}>
    <DialogContent initialFocus={input} className="max-h-[min(85dvh,48rem)] grid-rows-[auto_auto_minmax(0,1fr)] overflow-hidden sm:max-w-[min(calc(100vw-2rem),64rem)]">
      <DialogHeader className="sr-only">
        <DialogTitle>Buscar proyecto</DialogTitle>
        <DialogDescription>Busca proyectos activos por nombre, referencia o cliente.</DialogDescription>
      </DialogHeader>
      <div className="flex min-w-0 pe-8" role="search" aria-label="Buscar proyectos activos">
        <ProjectSearchInput input={input} value={query} resultsId={resultsId} onChange={setQuery}
          onClear={() => { setQuery(''); input.current?.focus({preventScroll:true}); }}
          onKeyDown={event => {
            if (event.key === 'Enter' && !event.nativeEvent.isComposing && rows.length) {
              event.preventDefault();
              select(rows[0].id);
            }
          }} />
      </div>
      <p className="text-muted-foreground text-sm" role="status" aria-live="polite">{rows.length} {rows.length === 1 ? 'proyecto activo' : 'proyectos activos'}</p>
      <div id={resultsId} ref={results} role="region" aria-label="Proyectos encontrados" className="min-h-0 overflow-y-auto overscroll-contain">
        {open && <SearchCards mount={search.mount} rows={rows} query={query} onOpen={select} />}
      </div>
    </DialogContent>
  </Dialog>;
}
