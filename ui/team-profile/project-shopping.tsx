import { useEffect, useRef, useState, type DragEvent, type KeyboardEvent, type PointerEvent } from "react"
import {
  ArrowLeftIcon, ChevronDownIcon, EllipsisIcon, FolderIcon, Grid2X2Icon, GripVerticalIcon,
  ImageIcon, LinkIcon, ListIcon, MessageCircleIcon, PencilIcon, PlusIcon, SearchIcon,
  SlidersHorizontalIcon, LibraryIcon, ExternalLinkIcon, FileDownIcon, Settings2Icon,
} from "lucide-react"
import { Accordion } from "./vendor/reui/accordion"
import { Badge } from "./vendor/reui/badge"
import { Button } from "./vendor/reui/button"
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup,
  DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "./vendor/reui/dropdown-menu"
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "./vendor/reui/empty-nova"
import { Input } from "./vendor/reui/input"
import { InputGroup, InputGroupAddon, InputGroupInput } from "./vendor/reui/input-group"
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "./vendor/reui/popover"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./vendor/reui/select"
import { Separator } from "./vendor/reui/separator"
import { ToggleGroup, ToggleGroupItem } from "./vendor/reui/toggle-group"
import { GridProduct, ProductGrid, WishlistGroups, WishlistLayout, WishlistProduct, WishlistSection } from "./licensed/project-shopping/layout"

type Filters = { label: string; supplier: string; min: string; max: string; status: string }
type Choice = { id: string; label: string }
type AddSource = "url" | "library" | "manual"
type ProductAction = "edit" | "photo"
type RoomAction = "overview" | "create" | "settings" | "export" | "board" | "refresh" | "margin" | "section"
type SectionAction = "rename" | "delete" | "up" | "down"
type Product = {
  key: string; section: number; index: number; name: string; supplier: string; image: string;
  url: string; quantity: string; total: string; status: string;
  clientAdded: boolean; cursor: string; details: [string, string][]; note: string;
  comments: { author: string; text: string; date: string }[];
}
type Section = { id: string; index: number; name: string; description: string; count: number; total: string; products: Product[] }
type Props = {
  container: HTMLElement; name: string; room: string; rooms: Choice[]; moods: Choice[]; onMood: (id: string | null) => void; total: string; count: number;
  cost: string; gain: string; margin: string; initial: { filters: Filters; query: string; view: string; sort: string; closed: string[]; limit: number };
  labels: Choice[]; suppliers: Choice[]; statuses: Choice[]; sorts: Choice[]; canRefresh: boolean; canOrganize: boolean;
  onRoom: (id: string) => void; onAction: (action: RoomAction) => void;
  onSection: (index: number, action: SectionAction) => void; onAdd: (index: number, source: AddSource) => void;
  onProduct: (product: Product, action: ProductAction) => void; loadImage: (img: HTMLImageElement, source: string) => Promise<void>;
  onState: (patch: Partial<Props["initial"]>) => void;
  getSections: (sort: string, query: string, filters: Filters, limit: number) => { sections: Section[]; remaining: number; matches: number };
  onMove: (event: PointerEvent<HTMLButtonElement> | KeyboardEvent<HTMLButtonElement>, product: Product) => void;
  onDrag: (event: DragEvent<HTMLElement>, product: Product, phase: "start" | "drop" | "end") => void;
}
const clearFilters: Filters = { label: "", supplier: "", min: "", max: "", status: "" };
const addActions = [
  ["url", LinkIcon, "Añadir producto desde un enlace"],
  ["library", LibraryIcon, "Añadir producto de la biblioteca"],
  ["manual", PlusIcon, "Añadir producto en blanco"],
] as const;

function ShoppingImage({ product, loadImage, grid }: { product: Product; loadImage: Props["loadImage"]; grid: boolean }) {
  const img = useRef<HTMLImageElement>(null);
  const [result, setResult] = useState<"loading" | "ready" | "failed">("loading");
  useEffect(() => {
    const node = img.current;
    if (!node?.parentElement || !product.image) return;
    let active = true;
    const load = () => {
      observer?.disconnect();
      void loadImage(node, product.image).then(
        () => { if (active) setResult("ready"); },
        () => { if (active) setResult("failed"); },
      );
    };
    const observer = typeof IntersectionObserver === "function" ? new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) load();
    }, { rootMargin: "300px" }) : null;
    if (observer) observer.observe(node.parentElement);
    else load();
    return () => { active = false; observer?.disconnect(); };
  }, [product.image, loadImage]);

  return <>
    {product.image && <img ref={img} alt="" draggable={false} decoding="async" hidden={result !== "ready"}
      className={grid
        ? "absolute inset-0 size-full object-cover transition-transform duration-500 ease-out motion-safe:group-hover/media:scale-105 motion-reduce:transition-none"
        : "absolute inset-0 h-full w-full object-cover transition-transform duration-500 ease-out group-hover/row:scale-105"}
    />}
    {(!product.image || result === "failed") && <span className="text-muted-foreground absolute inset-0 grid place-items-center" role="img"
      aria-label={product.image ? "Imagen no disponible" : "Sin imagen"}><ImageIcon className="size-5" aria-hidden="true" /></span>}
  </>;
}

function FilterSelect({ label, options, value, onValue, container }: {
  label: string; options: Choice[]; value: string; onValue: (value: string) => void; container: HTMLElement;
}) {
  const items = [{ id: "", label: "Todos" }, ...options];
  return <label className="flex min-w-0 flex-col gap-1.5 text-sm font-medium">{label}
    <Select value={value} onValueChange={next => onValue(next ?? "")}>
      <SelectTrigger aria-label={label} className="w-full"><SelectValue>{items.find(item => item.id === value)?.label ?? "Todos"}</SelectValue></SelectTrigger>
      <SelectContent alignItemWithTrigger={false} container={container}>{items.map(item => <SelectItem key={item.id} value={item.id}>{item.label}</SelectItem>)}</SelectContent>
    </Select>
  </label>;
}

function ShoppingFilters({ filters, onFilters, labels, suppliers, statuses, container }: {
  filters: Filters; onFilters: (next: Filters) => void; labels: Choice[]; suppliers: Choice[];
  statuses: Choice[]; container: HTMLElement;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(filters);
  const count = Object.values(filters).filter(Boolean).length;
  return <Popover open={open} onOpenChange={next => { if (next) setDraft(filters); setOpen(next); }}>
    <PopoverTrigger render={<Button type="button" variant="outline" aria-label="Filtrar productos" />}>
      <SlidersHorizontalIcon aria-hidden="true" /> Filtros {count > 0 && <Badge variant="secondary">{count}</Badge>}
    </PopoverTrigger>
    <PopoverContent container={container} align="start" className="w-72 max-w-[calc(100vw-2rem)]">
      <form className="flex flex-col gap-3" onSubmit={event => {
        event.preventDefault(); onFilters(draft); setOpen(false);
      }}>
        <PopoverTitle>Filtrar productos</PopoverTitle>
        <FilterSelect label="Sección o etiqueta" options={labels} value={draft.label} container={container}
          onValue={label => setDraft({ ...draft, label })} />
        <FilterSelect label="Proveedor" options={suppliers} value={draft.supplier} container={container}
          onValue={supplier => setDraft({ ...draft, supplier })} />
        <FilterSelect label="Estado" options={statuses} value={draft.status} container={container}
          onValue={status => setDraft({ ...draft, status })} />
        <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-1.5 text-sm font-medium">Precio desde
            <Input type="number" step="any" value={draft.min} onChange={event => setDraft({ ...draft, min: event.target.value })} />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-medium">Precio hasta
            <Input type="number" step="any" value={draft.max} onChange={event => setDraft({ ...draft, max: event.target.value })} />
          </label>
        </div>
        <div className="flex justify-between gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={() => { onFilters(clearFilters); setOpen(false); }}>Restablecer</Button>
          <Button type="submit" size="sm">Aplicar</Button>
        </div>
      </form>
    </PopoverContent>
  </Popover>;
}

function ProductComments({ product, container }: { product: Product; container: HTMLElement }) {
  const count = product.comments.length;
  return <Popover>
    <PopoverTrigger render={<Button type="button" variant="ghost" size="sm" aria-label={`Comentarios de ${product.name}, ${count}`} />}>
      <MessageCircleIcon aria-hidden="true" /> {count}
    </PopoverTrigger>
    <PopoverContent container={container} align="end" className="w-72 max-w-[calc(100vw-2rem)]">
      <PopoverTitle>Comentarios</PopoverTitle>
      {count ? <ul className="flex max-h-56 flex-col gap-3 overflow-y-auto text-sm">
        {product.comments.map((comment, index) => <li key={index} className="min-w-0 break-words">
          <p className="font-medium">{comment.author} {comment.date && <span className="text-muted-foreground text-xs">{comment.date}</span>}</p>
          <p className="whitespace-pre-wrap">{comment.text}</p>
        </li>)}
      </ul> : <p className="text-muted-foreground text-sm">Sin comentarios</p>}
    </PopoverContent>
  </Popover>;
}

function ProductPresentation({ product, view, movable, props }: { product: Product; view: string; movable: boolean; props: Props }) {
  const rows = view === "rows";
  const Presentation = rows ? WishlistProduct : GridProduct;
  const comments = <ProductComments product={product} container={props.container} />;
  const edit = () => props.onProduct(product, "edit");
  const grip = movable && <Button type="button" variant="ghost" size="icon-sm" className="shopping-product-grip touch-none cursor-grab"
    aria-label={`Mover ${product.name}`} title="Mover con el puntero o las flechas del teclado"
    onPointerDown={event => props.onMove(event, product)} onKeyDown={event => props.onMove(event, product)}>
    <GripVerticalIcon aria-hidden="true" />
  </Button>;
  const editButton = <Button type="button" size="icon-sm" variant={rows ? "ghost" : "secondary"}
    aria-label={`Editar ${product.name}`} onClick={edit}><PencilIcon aria-hidden="true" /></Button>;
  const brand = product.supplier && <p className={rows
    ? "text-muted-foreground text-xs font-medium break-words"
    : "text-muted-foreground text-xs font-medium tracking-wide uppercase break-words"}>{product.supplier}</p>;
  const status = product.status && <Badge variant={product.status === "Aprobado" || product.status === "Instalado" ? "success-light" : "outline"}>{product.status}</Badge>;
  return <Presentation
    data-shopping-section={product.section} data-shopping-item={product.index} data-cursor-product={product.cursor || undefined}
    draggable={movable}
    onDragStart={event => props.onDrag(event, product, "start")}
    onDragOver={event => { if (movable) event.preventDefault(); }}
    onDrop={event => props.onDrag(event, product, "drop")}
    onDragEnd={event => props.onDrag(event, product, "end")}
    photoLabel={`Ver imagen de ${product.name}`} onPhoto={() => props.onProduct(product, "photo")}
    image={<ShoppingImage key={product.image} product={product} grid={!rows} loadImage={props.loadImage} />}
    brand={brand}
    title={<button type="button" className="hover:text-primary w-fit max-w-full text-left break-words underline-offset-2 transition-colors hover:underline" onClick={edit}>{product.name}</button>}
    price={product.total}
    actions={rows ? <>{comments}{grip}{editButton}</> : <div className="absolute top-3 right-3 flex items-center gap-1">{grip}{editButton}</div>}
    content={rows ? <>
      <div className="flex min-w-0 flex-wrap items-center gap-2 text-xs">
        {status}
        {product.clientAdded && <Badge variant="outline">Añadido por el cliente</Badge>}
        {product.url && <a className="text-muted-foreground hover:text-primary inline-flex items-center gap-1 underline-offset-2 hover:underline"
          href={product.url} target="_blank" rel="noopener noreferrer" draggable={false}>
          Enlace de compra <ExternalLinkIcon className="size-3" aria-hidden="true" />
        </a>}
      </div>
      <dl className="text-muted-foreground grid grid-cols-1 gap-x-3 gap-y-1.5 text-xs sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {product.details.map(([label, value]) => <div key={label} className="min-w-0 break-words">
          <dt className="font-medium">{label}</dt><dd className="text-foreground">{value || "—"}</dd>
        </div>)}
        {product.note && <div className="col-span-full min-w-0 break-words">
          <dt className="font-medium">Nota interna</dt><dd className="text-foreground whitespace-pre-wrap">{product.note}</dd>
        </div>}
      </dl>
    </> : <span className="text-muted-foreground ml-auto flex min-w-0 flex-wrap items-center justify-end gap-x-2 text-xs font-normal">
      {product.quantity} {comments}
    </span>}
  />;
}

function SectionActions({ section, props }: { section: Section; props: Props }) {
  return <div className="flex flex-wrap gap-2">
    {addActions.map(([source, Icon, label]) => <Button key={source} type="button" variant="outline" size="sm" onClick={() => props.onAdd(section.index, source)}>
      <Icon aria-hidden="true" /> {label}
    </Button>)}
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger render={<Button type="button" variant="outline" size="sm" aria-label={`Más opciones de ${section.name}`} />}>
        <EllipsisIcon aria-hidden="true" /> Más
      </DropdownMenuTrigger>
      <DropdownMenuContent container={props.container} className="w-max">
        <DropdownMenuItem onClick={() => props.onAction("section")}>Nueva sección</DropdownMenuItem>
        {props.canOrganize && <>
          <DropdownMenuItem onClick={() => props.onSection(section.index, "rename")}>Renombrar sección</DropdownMenuItem>
          <DropdownMenuItem onClick={() => props.onSection(section.index, "up")}>Subir sección</DropdownMenuItem>
          <DropdownMenuItem onClick={() => props.onSection(section.index, "down")}>Bajar sección</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onClick={() => props.onSection(section.index, "delete")}>Eliminar sección</DropdownMenuItem>
        </>}
      </DropdownMenuContent>
    </DropdownMenu>
  </div>;
}

export function ProjectShopping(props: Props) {
  const { container, initial, onState, onAction } = props;
  const [query, setQuery] = useState(initial.query);
  const [filters, setFilters] = useState(initial.filters);
  const [sort, setSort] = useState(initial.sort);
  const [view, setView] = useState(initial.view);
  const [closed, setClosed] = useState(initial.closed);
  const [limit, setLimit] = useState(initial.limit);
  const root = useRef<HTMLDivElement>(null);
  const { sections, remaining, matches } = props.getSections(sort, query, filters, limit);
  const hasFilters = Object.values(filters).some(Boolean);
  const rows = view === "rows";
  function changeFilters(next: Filters) {
    setFilters(next); setLimit(60); onState({ filters: next, limit: 60 });
  }
  function changeClosed(next: string[]) {
    setClosed(next); onState({ closed: next });
  }
  function jump(id: string) {
    changeClosed(closed.filter(key => key !== id));
    requestAnimationFrame(() => root.current?.querySelector(`#${id}`)?.scrollIntoView({
      block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    }));
  }
  const title = <h1 className="text-foreground flex min-w-0 items-center gap-1 text-2xl font-semibold tracking-tight sm:text-3xl">
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger render={<Button type="button" variant="ghost"
        className="h-auto min-w-0 justify-start gap-2 px-0 py-1 text-inherit font-semibold whitespace-normal text-left"
        aria-label={`Cambiar lista: ${props.name}`} data-shopping-picker />}>
        <span className="min-w-0 break-words">{props.name}</span> <ChevronDownIcon aria-hidden="true" className="shrink-0" />
      </DropdownMenuTrigger>
      <DropdownMenuContent container={container} className="w-72 max-w-[calc(100vw-2rem)]">
        <DropdownMenuRadioGroup value={props.room} onValueChange={props.onRoom}>
          <DropdownMenuLabel>Listas de compra</DropdownMenuLabel>
          {props.rooms.map(room => <DropdownMenuRadioItem closeOnClick key={room.id} value={room.id} className="break-words">{room.label}</DropdownMenuRadioItem>)}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => onAction("create")}><PlusIcon aria-hidden="true" /> Crear nueva lista</DropdownMenuItem>
        <DropdownMenuItem onClick={() => onAction("overview")}><ArrowLeftIcon aria-hidden="true" /> Todas las listas</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  </h1>;
  const summary = <>
    <p className="text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
      <span>{props.count} {props.count === 1 ? "producto" : "productos"}</span>
      <span aria-hidden="true" className="bg-muted-foreground/40 size-1 shrink-0 rounded-full" />
      <span>Presupuesto total <strong data-shopping-total className="text-foreground font-semibold tabular-nums">{props.total}</strong></span>
    </p>
    {props.cost && <p className="text-muted-foreground text-xs tabular-nums">Coste {props.cost} · Beneficio {props.gain}{props.margin && ` · Margen general ${props.margin}`}</p>}
  </>;
  const actions = <div className="flex flex-wrap items-center gap-2">
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger render={<Button type="button" variant="outline" />}>
        <ImageIcon aria-hidden="true" /> Visuales y moodboards <ChevronDownIcon aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent container={container} className="w-56">
        <DropdownMenuItem onClick={() => onAction("board")}>Visual de la lista</DropdownMenuItem>
        {(props.moods.length > 0 || props.canOrganize) && <DropdownMenuSeparator />}
        {props.moods.map(mood => <DropdownMenuItem key={mood.id} onClick={() => props.onMood(mood.id)}>{mood.label}</DropdownMenuItem>)}
        {props.canOrganize && <DropdownMenuItem onClick={() => props.onMood(null)}>Nuevo moodboard</DropdownMenuItem>}
      </DropdownMenuContent>
    </DropdownMenu>
    <Button type="button" variant="outline" size="icon" aria-label="Exportar lista" title="Exportar lista" onClick={() => onAction("export")}><FileDownIcon aria-hidden="true" /></Button>
    <Button type="button" variant="outline" size="icon" aria-label="Ajustes de la lista" title="Ajustes de la lista" onClick={() => onAction("settings")}><Settings2Icon aria-hidden="true" /></Button>
  </div>;
  return <div ref={root} data-shopping-peer-root className="text-foreground min-w-0 pb-16">
    <WishlistLayout title={title} summary={summary} actions={actions}>
      <div className="mb-6 flex min-w-0 flex-wrap items-center gap-2">
        <InputGroup className="min-w-0 flex-[1_1_100%] sm:flex-[1_1_15rem]">
          <InputGroupAddon><SearchIcon aria-hidden="true" /></InputGroupAddon>
          <InputGroupInput type="search" placeholder="Buscar productos" aria-label="Buscar producto por nombre, SKU o proveedor" value={query}
            onChange={event => { const next = event.target.value; setQuery(next); setLimit(60); onState({ query: next, limit: 60 }); }} />
        </InputGroup>
        <ShoppingFilters {...props} filters={filters} onFilters={changeFilters} />
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger render={<Button type="button" variant="outline" disabled={!sections.length} />}>Ir a la sección <ChevronDownIcon aria-hidden="true" /></DropdownMenuTrigger>
          <DropdownMenuContent container={container} className="w-56 max-w-[calc(100vw-2rem)]">
            {sections.map(section => <DropdownMenuItem key={section.id} onClick={() => jump(section.id)}>{section.name}</DropdownMenuItem>)}
          </DropdownMenuContent>
        </DropdownMenu>
        <ToggleGroup variant="outline" spacing={0} value={[view]} aria-label="Vista de productos" onValueChange={values => {
          if (values[0]) { setView(values[0]); onState({ view: values[0] }); }
        }}>
          <ToggleGroupItem value="rows" aria-label="Vista lista" title="Vista lista"><ListIcon aria-hidden="true" /></ToggleGroupItem>
          <ToggleGroupItem value="cards" aria-label="Vista cuadrícula" title="Vista cuadrícula"><Grid2X2Icon aria-hidden="true" /></ToggleGroupItem>
        </ToggleGroup>
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger render={<Button type="button" variant="outline" size="icon" aria-label="Ajustes de visualización" title="Ajustes de visualización" />}>
            <SlidersHorizontalIcon aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuContent container={container} align="end" className="w-56">
            <DropdownMenuRadioGroup value={sort} onValueChange={next => { setSort(next); setLimit(60); onState({ sort: next, limit: 60 }); }}>
              <DropdownMenuLabel>Ordenar productos</DropdownMenuLabel>
              {props.sorts.map(item => <DropdownMenuRadioItem closeOnClick key={item.id} value={item.id}>{item.label}</DropdownMenuRadioItem>)}
            </DropdownMenuRadioGroup>
            {(props.canRefresh || props.canOrganize) && <DropdownMenuSeparator />}
            {props.canRefresh && <DropdownMenuItem onClick={() => onAction("refresh")}>Actualizar precios web</DropdownMenuItem>}
            {props.canOrganize && <DropdownMenuItem onClick={() => onAction("margin")}>Margen general</DropdownMenuItem>}
          </DropdownMenuContent>
        </DropdownMenu>
        <Button type="button" variant="ghost" onClick={() => onAction("section")}><PlusIcon aria-hidden="true" /> Nueva sección</Button>
      </div>
      {(hasFilters || query) && <div className="text-muted-foreground mb-4 flex flex-wrap items-center gap-2 text-sm" role="status">
        <span>{matches} {matches === 1 ? "producto encontrado" : "productos encontrados"}</span>
        {hasFilters && <Button type="button" variant="ghost" size="sm" onClick={() => changeFilters(clearFilters)}>Quitar filtros</Button>}
      </div>}
      {sections.length ? <WishlistGroups>
        <Accordion multiple className="space-y-3 border-0" value={sections.filter(section => !closed.includes(section.id)).map(section => section.id)}
          onValueChange={value => changeClosed([
            ...closed.filter(id => !sections.some(section => section.id === id)),
            ...sections.filter(section => !value.includes(section.id)).map(section => section.id),
          ])}>
          {sections.map(section => {
            const products = section.products.map(product => <ProductPresentation key={product.key} product={product}
              view={view} movable={props.canOrganize && sort === "manual"} props={props} />);
            return <WishlistSection key={section.id} id={section.id} name={section.name}
              icon={<FolderIcon aria-hidden="true" className="text-muted-foreground size-4" />}
              count={`${section.count} ${section.count === 1 ? "producto" : "productos"}`} total={section.total} description={section.description}>
              <Separator />
              <div id={`shopping-section-${section.index}`} className="flex min-w-0 flex-col gap-4 p-3 sm:p-4">
                {rows ? <ul className="shopping-product-grid divide-border divide-y" role="list">
                  {products.map((product, index) => <li key={section.products[index].key} className="py-3 sm:py-4">{product}</li>)}
                </ul> : products.length > 0 && <ProductGrid>{products}</ProductGrid>}
                {section.count === 0 && <p className="text-muted-foreground text-sm">Esta sección no tiene productos.</p>}
                <SectionActions section={section} props={props} />
              </div>
            </WishlistSection>;
          })}
        </Accordion>
      </WishlistGroups> : <Empty>
        <EmptyHeader>
          <EmptyTitle>{query || hasFilters ? "No se encontraron productos" : "Sin secciones"}</EmptyTitle>
          <EmptyDescription>{query || hasFilters ? "Ajusta la búsqueda o los filtros." : "Crea una sección para añadir productos a esta lista."}</EmptyDescription>
        </EmptyHeader>
      </Empty>}
      {remaining > 0 && <div className="mt-4"><Button type="button" variant="outline" onClick={() => { setLimit(limit + 60); onState({ limit: limit + 60 }); }}>Mostrar más productos</Button></div>}
    </WishlistLayout>
  </div>;
}
