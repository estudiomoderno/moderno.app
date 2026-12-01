import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDownToLine, ChevronDown, ChevronLeft, ChevronRight, Maximize, Minimize, Minus, PanelLeft, Pencil, Plus, Printer, Scan, Search, Share2, StretchHorizontal, Trash2, X } from 'lucide-react';
import { CalendarPortal } from './calendar-ui/portal';
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from './calendar-ui/dropdown-menu';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './calendar-ui/select';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from './calendar-ui/tooltip';
import { Button } from './vendor/reui/button';
import { ButtonGroup, ButtonGroupText } from './vendor/reui/button-group';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './vendor/reui/dialog';
import { Input } from './vendor/reui/input';
import { ScrollArea, ScrollBar } from './vendor/reui/scroll-area';

type Pdf = {
  numPages: number;
  getPage: (page: number) => Promise<any>;
};
type PageSize = { width: number; height: number };
type Artifact = { pdf: Pdf; TextLayer: any; size: PageSize; pageSizes?: PageSize[] };
type ViewerProps = {
  container: HTMLElement;
  title: string;
  artifact?: Artifact;
  status: string;
  error?: string;
  options: { value: string; label: string }[];
  template: string;
  onTemplate: (value: string) => void;
  onClose: () => void;
  onEdit?: () => void;
  editLabel: string;
  onSave?: () => void;
  saveLabel?: string;
  onDownload: () => void;
  onPrint: () => Promise<boolean>;
  onShare?: () => Promise<boolean>;
  onRemove?: () => void;
  onFallback?: () => void;
};
type Icon = React.ComponentType<React.SVGProps<SVGSVGElement>>;
type Match = { page: number; items: number[] };

function Tool({ label, icon: Glyph, ...props }: { label: string; icon: Icon } & React.ComponentProps<typeof Button>) {
  return <Tooltip>
    <TooltipTrigger render={<Button type="button" variant="ghost" size="icon-sm" aria-label={label} {...props} />}>
      <Glyph aria-hidden="true" />
    </TooltipTrigger>
    <TooltipContent>{label}</TooltipContent>
  </Tooltip>;
}

function Sheet({ artifact, index, width, height, root, miniature = false, marks }: {
  artifact: Artifact; index: number; width: number; height: number; root: HTMLElement | null; miniature?: boolean; marks?: number[];
}) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const textBox = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!root || !box.current) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { root, rootMargin: miniature ? '96px' : '320px' });
    observer.observe(box.current);
    return () => observer.disconnect();
  }, [root, miniature]);

  useEffect(() => {
    if (!visible || !canvas.current || !width) return;
    const surface = canvas.current;
    const layerBox = textBox.current;
    let cancelled = false;
    let drawing: any;
    let layer: any;
    setError(false);
    (async () => {
      const page = await artifact.pdf.getPage(index);
      if (cancelled) return;
      const scale = width / page.getViewport({ scale: 1 }).width;
      const density = Math.min(window.devicePixelRatio || 1, 2, 3600 / Math.max(width, height));
      const viewport = page.getViewport({ scale });
      surface.width = Math.ceil(viewport.width * density);
      surface.height = Math.ceil(viewport.height * density);
      drawing = page.render({ canvas: surface, viewport, transform: [density, 0, 0, density, 0, 0], background: '#fff' });
      const paint = drawing.promise;
      if (layerBox) {
        layerBox.replaceChildren();
        const staged = document.createElement('div');
        staged.className = 'pdf-text-layer';
        staged.style.setProperty('--total-scale-factor', String(scale));
        layerBox.append(staged);
        layer = new artifact.TextLayer({ textContentSource: page.streamTextContent(), container: staged, viewport });
        await Promise.all([paint, layer.render()]);
      } else await paint;
    })().catch(() => { if (!cancelled) setError(true); });
    return () => {
      cancelled = true;
      drawing?.cancel();
      layer?.cancel();
      layerBox?.replaceChildren();
      surface.width = surface.height = 0;
    };
  }, [artifact, index, visible, width, height]);

  useEffect(() => {
    if (!textBox.current) return;
    let moved = false;
    const mark = () => {
      const layer = textBox.current?.firstElementChild;
      if (!layer) return;
      Array.from(layer.querySelectorAll('span[role="presentation"]')).forEach((span, i) => span.classList.toggle('pdf-search-match', marks?.includes(i) ?? false));
      const hit = layer.querySelector('.pdf-search-match');
      if (!hit || !root || moved) return;
      const bounds = root.getBoundingClientRect();
      const position = hit.getBoundingClientRect();
      if (position.top < bounds.top || position.bottom > bounds.bottom) {
        root.scrollTop += position.top - bounds.top - root.clientHeight / 3;
      }
      moved = true;
    };
    const observer = new MutationObserver(mark);
    observer.observe(textBox.current, { childList: true, subtree: true });
    mark();
    return () => observer.disconnect();
  }, [marks, root]);

  return <div ref={box} className={miniature ? 'pdf-miniature' : 'pdf-sheet'} style={{ width, height }} data-page={miniature ? undefined : index} aria-label={miniature ? undefined : 'Página ' + index}>
    {visible && <canvas ref={canvas} aria-hidden="true" />}
    {!miniature && <div ref={textBox} className="pdf-text-container" />}
    {error && !miniature && <span className="pdf-page-error" role="status">No se pudo mostrar la página.</span>}
  </div>;
}

const normalize = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('es').replace(/\s+/gu, ' ');

async function findMatches(artifact: Artifact, term: string, cancelled: () => boolean) {
  const matches: Match[] = [];
  for (let pageNumber = 1; pageNumber <= artifact.pdf.numPages && !cancelled(); pageNumber++) {
    const page = await artifact.pdf.getPage(pageNumber);
    const { items } = await page.getTextContent();
    let content = '';
    const starts: number[] = [];
    for (const item of items) {
      if (!('str' in item)) continue;
      if (item.str) {
        starts.push(content.length);
        content += normalize(item.str);
      }
      if (item.hasEOL && !content.endsWith(' ')) content += ' ';
    }
    for (let start = content.indexOf(term); start !== -1; start = content.indexOf(term, start + term.length)) {
      const from = starts.findIndex((offset, i) => offset <= start && (starts[i + 1] ?? Infinity) > start);
      if (from < 0) continue;
      const itemIndices = [from];
      for (let i = from + 1; i < starts.length && starts[i] < start + term.length; i++) itemIndices.push(i);
      matches.push({ page: pageNumber, items: itemIndices });
    }
  }
  return matches;
}

export function DocumentPdfViewer(props: ViewerProps) {
  const { artifact, container, title, status, error, options, template, onTemplate, onClose, onEdit, editLabel, onSave, saveLabel, onDownload, onPrint, onShare, onRemove, onFallback } = props;
  const [thumbs, setThumbs] = useState(() => matchMedia('(min-width: 860px)').matches);
  const [page, setPage] = useState(1);
  const [fit, setFit] = useState<'width' | 'page' | null>('width');
  const [zoom, setZoom] = useState(1);
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });
  const [viewport, setViewport] = useState<HTMLElement | null>(null);
  const [thumbViewport, setThumbViewport] = useState<HTMLElement | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [search, setSearch] = useState(false);
  const [query, setQuery] = useState('');
  const [matches, setMatches] = useState<Match[]>([]);
  const [match, setMatch] = useState(0);
  const [findStatus, setFindStatus] = useState('');
  const [action, setAction] = useState('');
  const findViewport = useCallback((node: HTMLDivElement | null) => {
    setViewport(node?.closest<HTMLElement>('[data-slot="scroll-area-viewport"]') ?? null);
  }, []);
  const findThumbnails = useCallback((node: HTMLDivElement | null) => {
    setThumbViewport(node?.closest<HTMLElement>('[data-slot="scroll-area-viewport"]') ?? null);
  }, []);
  const searchInput = useRef<HTMLInputElement>(null);
  const targetPage = useRef(1);
  const total = artifact?.pdf.numPages ?? 0;
  const ready = !!artifact;
  const pageSize = (index: number) => artifact?.pageSizes?.[index - 1] ?? artifact?.size ?? { width: 595, height: 842 };
  function scaleFor(size: PageSize) {
    const horizontal = (dimensions.width - 32) / size.width;
    const vertical = (dimensions.height - 32) / size.height;
    if (fit) return Math.max(.1, Math.min(3, fit === 'page' ? Math.min(horizontal, vertical) : horizontal));
    return zoom;
  }
  const scale = scaleFor(pageSize(page));
  const currentMatch = matches[match];

  function jump(index: number) {
    const next = Math.max(1, Math.min(index, total || 1));
    targetPage.current = next;
    setPage(next);
    const sheet = viewport?.querySelector<HTMLElement>('[data-page="' + next + '"]');
    if (sheet && viewport) viewport.scrollTop += sheet.getBoundingClientRect().top - viewport.getBoundingClientRect().top - 16;
  }

  useEffect(() => {
    const node = viewport;
    if (!node) return;
    const observer = new ResizeObserver(() => setDimensions({ width: node.clientWidth, height: node.clientHeight }));
    observer.observe(node);
    const scroll = () => {
      const viewportBounds = node.getBoundingClientRect();
      let largest = 0;
      let activeIndex = 0;
      for (const sheet of node.querySelectorAll<HTMLElement>('[data-page]')) {
        const bounds = sheet.getBoundingClientRect();
        if (bounds.top >= viewportBounds.bottom) break;
        const height = Math.min(bounds.bottom, viewportBounds.bottom) - Math.max(bounds.top, viewportBounds.top);
        if (height > largest) {
          largest = height;
          activeIndex = Number(sheet.dataset.page);
        }
      }
      if (activeIndex) {
        targetPage.current = activeIndex;
        setPage(targetPage.current);
      }
    };
    node.addEventListener('scroll', scroll, { passive: true });
    return () => { observer.disconnect(); node.removeEventListener('scroll', scroll); };
  }, [viewport]);

  useEffect(() => {
    setMatches([]);
    setMatch(0);
    jump(1);
  }, [artifact]);

  useEffect(() => { if (viewport && artifact) jump(targetPage.current); }, [fit, zoom, dimensions]);

  useEffect(() => {
    const update = () => setFullscreen(document.fullscreenElement === container || (container.getRootNode() as ShadowRoot).fullscreenElement === container);
    document.addEventListener('fullscreenchange', update);
    return () => {
      document.removeEventListener('fullscreenchange', update);
      if (document.fullscreenElement && (container.getRootNode() as ShadowRoot).fullscreenElement === container) {
        document.exitFullscreen?.().catch(() => {});
      }
    };
  }, [container]);

  useEffect(() => { if (search) searchInput.current?.focus(); }, [search]);

  useEffect(() => {
    const term = normalize(query.trim());
    setMatches([]);
    setMatch(0);
    if (!search || !artifact || !term) {
      setFindStatus('');
      return;
    }
    let cancelled = false;
    setFindStatus('Buscando…');
    const timer = setTimeout(() => {
      findMatches(artifact, term, () => cancelled).then(result => {
        if (cancelled) return;
        setMatches(result);
        setFindStatus(result.length ? '' : 'Sin resultados');
        if (result.length) jump(result[0].page);
      }).catch(() => { if (!cancelled) setFindStatus('Búsqueda no disponible'); });
    }, 170);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [artifact, query, search, viewport]);

  function goMatch(delta: number) {
    if (!matches.length) return;
    const next = (match + delta + matches.length) % matches.length;
    setMatch(next);
    jump(matches[next].page);
  }

  function adjustZoom(change: number) {
    setZoom(Math.max(.1, Math.min(3, Math.round((scale + change) * 100) / 100)));
    setFit(null);
  }

  async function run(label: string, runAction: () => Promise<boolean>) {
    if (action === 'Preparando impresión…' || action === 'Compartiendo…') return;
    setAction(label);
    try { setAction(await runAction() ? '' : 'No se pudo completar la acción.'); }
    catch { setAction('No se pudo completar la acción.'); }
  }

  async function toggleFullscreen() {
    try {
      if (fullscreen) await document.exitFullscreen();
      else await container.requestFullscreen();
    } catch { setAction('Pantalla completa no disponible.'); }
  }

  const printing = action === 'Preparando impresión…';
  return <CalendarPortal.Provider value={container}>
    <TooltipProvider delay={350}>
      <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
        <DialogContent container={container} showCloseButton={false} className="document-pdf-viewer flex w-full flex-col overflow-hidden p-0" onKeyDown={event => {
          if (ready && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'f') {
            event.preventDefault();
            setSearch(true);
            searchInput.current?.focus();
          }
        }}>
          <DialogHeader className="bg-background sticky top-0 z-10 shrink-0 border-b px-6 py-4">
            <div className="flex min-w-0 items-center justify-between gap-2">
              <DialogTitle className="truncate" title={title}>{title}</DialogTitle>
              <DialogClose render={<Button type="button" variant="ghost" size="icon-sm" aria-label="Cerrar visor PDF" />}><X aria-hidden="true" /></DialogClose>
            </div>
            <DialogDescription className="sr-only">Vista previa del documento PDF</DialogDescription>
          </DialogHeader>
          <div className="pdf-toolbar bg-background shrink-0 border-b" aria-label="Herramientas del PDF">
            <div className="pdf-tools" role="group" aria-label="Páginas">
              <Tool label="Miniaturas" icon={PanelLeft} disabled={!ready} aria-pressed={thumbs} onClick={() => setThumbs(value => !value)} />
              <ButtonGroup aria-label="Navegación">
                <Tool label="Página anterior" icon={ChevronLeft} variant="outline" disabled={!ready || page <= 1} onClick={() => jump(page - 1)} />
                <ButtonGroupText className="justify-center tabular-nums"><span aria-live="polite">{ready ? page + ' / ' + total : '– / –'}</span></ButtonGroupText>
                <Tool label="Página siguiente" icon={ChevronRight} variant="outline" disabled={!ready || page >= total} onClick={() => jump(page + 1)} />
              </ButtonGroup>
              <Tool label="Buscar texto" icon={Search} disabled={!ready} aria-pressed={search} onClick={() => setSearch(value => !value)} />
            </div>
            <div className="pdf-tools" role="group" aria-label="Zoom y pantalla">
              <ButtonGroup aria-label="Zoom">
                <Tool label="Alejar" icon={Minus} variant="outline" disabled={!ready || scale <= .1} onClick={() => adjustZoom(-.15)} />
                <ButtonGroupText className="w-16 justify-center tabular-nums">{ready ? Math.round(scale * 100) + '%' : '–'}</ButtonGroupText>
                <Tool label="Acercar" icon={Plus} variant="outline" disabled={!ready || scale >= 3} onClick={() => adjustZoom(.15)} />
              </ButtonGroup>
              <Tool label="Ajustar al ancho" icon={StretchHorizontal} disabled={!ready} aria-pressed={fit === 'width'} onClick={() => setFit('width')} />
              <Tool label="Ajustar a página" icon={Scan} disabled={!ready} aria-pressed={fit === 'page'} onClick={() => setFit('page')} />
              {document.fullscreenEnabled && container.requestFullscreen &&
                <Tool label={fullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'} icon={fullscreen ? Minimize : Maximize} disabled={!ready} onClick={toggleFullscreen} />}
            </div>
            <div className="pdf-tools pdf-actions" role="group" aria-label="Acciones del documento">
              {options.length > 0 && <Select value={template} items={options} disabled={printing} onValueChange={value => { if (value) onTemplate(value as string); }}>
                <SelectTrigger aria-label="Diseño PDF" size="sm"><SelectValue /></SelectTrigger>
                <SelectContent>{options.map(option => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent>
              </Select>}
              <DropdownMenu>
                <DropdownMenuTrigger render={<Button type="button" variant="outline" size="sm" disabled={!ready || printing} aria-label="Acciones PDF" />}>
                  <span>Acciones</span><ChevronDown aria-hidden="true" />
                </DropdownMenuTrigger>
                <DropdownMenuContent className="w-48" align="end">
                  {onShare && <><DropdownMenuGroup>
                    <DropdownMenuLabel>Compartir</DropdownMenuLabel>
                    <DropdownMenuItem onClick={() => { void run('Compartiendo…', onShare); }}><Share2 />Compartir PDF</DropdownMenuItem>
                  </DropdownMenuGroup><DropdownMenuSeparator /></>}
                  <DropdownMenuGroup>
                    <DropdownMenuLabel>Exportar</DropdownMenuLabel>
                    <DropdownMenuItem onClick={onDownload}><ArrowDownToLine />Descargar PDF</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => { void run('Preparando impresión…', onPrint); }}><Printer />Imprimir documento</DropdownMenuItem>
                  </DropdownMenuGroup>
                  {onRemove && <><DropdownMenuSeparator /><DropdownMenuItem variant="destructive" onClick={onRemove}><Trash2 />Quitar archivo</DropdownMenuItem></>}
                </DropdownMenuContent>
              </DropdownMenu>
              {onEdit && <Tool label={editLabel} icon={Pencil} disabled={printing} onClick={onEdit} />}
              {onSave && <Button type="button" size="sm" disabled={!ready || printing} onClick={onSave}>{saveLabel}</Button>}
            </div>
          </div>
          {search && <form className="pdf-search bg-background shrink-0 border-b" role="search" onSubmit={event => { event.preventDefault(); goMatch(1); }}>
            <Input ref={searchInput} aria-label="Buscar en el PDF" value={query} onChange={event => setQuery(event.target.value)} placeholder="Buscar en el PDF" />
            <span className="text-muted-foreground text-xs tabular-nums" aria-live="polite">{matches.length ? (match + 1) + ' / ' + matches.length : findStatus}</span>
            <Tool label="Resultado anterior" icon={ChevronLeft} disabled={!matches.length} onClick={() => goMatch(-1)} />
            <Tool label="Resultado siguiente" icon={ChevronRight} disabled={!matches.length} onClick={() => goMatch(1)} />
            <Tool label="Cerrar búsqueda" icon={X} onClick={() => setSearch(false)} />
          </form>}
          {(error || status || action) && <div role="status" className="pdf-status bg-background shrink-0 border-b text-sm text-muted-foreground">{error || status || action}{onFallback && <Button type="button" variant="outline" size="sm" onClick={onFallback}>Abrir archivo original</Button>}</div>}
          <div className="pdf-workspace">
            {ready && thumbs && <aside className="pdf-thumbs" aria-label="Miniaturas de páginas">
              <ScrollArea className="size-full">
                <div ref={findThumbnails} className="pdf-thumbs-list">
                  {Array.from({ length: total }, (_, i) => <Button key={i} type="button" variant="ghost" aria-label={'Ir a la página ' + (i + 1)}
                    aria-current={page === i + 1 ? 'page' : undefined} onClick={() => jump(i + 1)}>
                    <Sheet artifact={artifact} index={i + 1} width={66} height={Math.ceil(66 * pageSize(i + 1).height / pageSize(i + 1).width)} root={thumbViewport} miniature />
                    <span>{i + 1}</span>
                  </Button>)}
                </div>
              </ScrollArea>
            </aside>}
            <ScrollArea className="pdf-scroll min-h-0 min-w-0 flex-1">
              <div ref={findViewport} className="pdf-pages" aria-label="Páginas del documento">
                {ready && dimensions.width > 0 && Array.from({ length: total }, (_, i) => {
                  const size = pageSize(i + 1);
                  const ratio = scaleFor(size);
                  return <Sheet key={i} artifact={artifact} index={i + 1} width={Math.floor(size.width * ratio)} height={Math.floor(size.height * ratio)}
                    root={viewport} marks={currentMatch?.page === i + 1 ? currentMatch.items : undefined} />;
                })}
              </div>
              <ScrollBar orientation="horizontal" />
            </ScrollArea>
          </div>
        </DialogContent>
      </Dialog>
    </TooltipProvider>
  </CalendarPortal.Provider>;
}
