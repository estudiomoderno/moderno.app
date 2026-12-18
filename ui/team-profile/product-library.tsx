import { useId, useRef, useState, type KeyboardEvent, type PointerEvent } from "react"
import {
  EllipsisIcon, FolderIcon, GripVerticalIcon, ImageIcon, LinkIcon, PackageIcon, PlusIcon, SearchIcon, SlidersHorizontalIcon,
} from "lucide-react"
import { Badge } from "./vendor/reui/badge"
import { Button } from "./vendor/reui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "./vendor/reui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "./vendor/reui/dropdown-menu"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "./vendor/reui/empty-nova"
import { Input } from "./vendor/reui/input"
import { InputGroup, InputGroupAddon, InputGroupInput } from "./vendor/reui/input-group"
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "./vendor/reui/popover"
import { Skeleton } from "./vendor/reui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./vendor/reui/tabs"
import { LibraryProductCard, LibraryProductGrid } from "./licensed/product-library/layout"
import { ProductFilterSelect, ProductImage, ProductName, ProductSupplier, type LoadProductImage } from "./product-presentation"

type Filters = { cat: string; sup: string; min: string; max: string }
type View = "study" | "brands"
type Product = {
  key: string; name: string; supplier: string; reference: string; category: string; image: string;
  price: string; unit: string; suggestedCategory: boolean; action: "project" | "save" | null;
}
type Category = { name: string; count: number; image: string }
type Props = {
  container: HTMLElement; view: View; filters: Filters; query: string; canManage: boolean; loading: boolean;
  unavailable: boolean; products: Product[]; count: number; categories: Category[];
  suppliers: string[]; currency: string; canAdd: boolean;
  onView: (view: View) => void; onQuery: (query: string) => void; onFilter: (filters: Filters) => void;
  onOpen: (key: string) => void; onAction: (key: string, action: "project" | "save") => void;
  onAdd: () => void; onCapture: () => void; onMore: () => void; onRetry: () => void;
  onCategoryAdd: (name: string) => boolean;
  onCategoryRename: (name: string) => void; onCategoryImage: (name: string, file: File) => void;
  onCategoryMove: (name: string, offset: number) => void;
  onCategoryDrag: (event: PointerEvent<HTMLButtonElement>) => void;
  loadImage: LoadProductImage;
}
const defaultFilters: Filters = { cat: "", sup: "", min: "", max: "" }

function LibraryFilters({ container, filters, categories, suppliers, currency, onFilter }: Props) {
  const rangeErrorId = useId()
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState(filters)
  const count = Object.values(filters).filter(Boolean).length
  const badRange = draft.min !== "" && draft.max !== "" && Number(draft.min) > Number(draft.max)
  return <Popover open={open} onOpenChange={next => { if (next) setDraft(filters); setOpen(next) }}>
    <PopoverTrigger render={<Button type="button" variant="outline" aria-label="Filtrar productos" data-filtered={count > 0 || undefined} />}>
      <SlidersHorizontalIcon aria-hidden="true" /> Filtros {count > 0 && <Badge variant="secondary">{count}</Badge>}
    </PopoverTrigger>
    <PopoverContent container={container} align="start" className="w-72 max-w-[calc(100vw-2rem)]">
      <form className="flex flex-col gap-3" onSubmit={event => {
        event.preventDefault()
        if (!badRange) { onFilter(draft); setOpen(false) }
      }}>
        <PopoverTitle>Filtrar productos</PopoverTitle>
        <ProductFilterSelect label="Categoría" all="Todas las categorías" container={container}
          options={categories.map(({ name }) => ({ id: name, label: name }))}
          value={draft.cat} onValue={cat => setDraft({ ...draft, cat })} />
        <ProductFilterSelect label="Proveedor" all="Todos los proveedores" container={container}
          options={suppliers.map(name => ({ id: name, label: name }))}
          value={draft.sup} onValue={sup => setDraft({ ...draft, sup })} />
        <div className="grid grid-cols-2 gap-2">
          <label className="flex min-w-0 flex-col gap-1.5 text-sm font-medium">Desde ({currency})
            <Input type="number" step="any" min={0} value={draft.min} onChange={event => setDraft({ ...draft, min: event.target.value })} />
          </label>
          <label className="flex min-w-0 flex-col gap-1.5 text-sm font-medium">Hasta ({currency})
            <Input type="number" step="any" min={0} value={draft.max} aria-invalid={badRange || undefined}
              aria-describedby={badRange ? rangeErrorId : undefined}
              onChange={event => setDraft({ ...draft, max: event.target.value })} />
          </label>
        </div>
        {badRange && <p id={rangeErrorId} role="alert" className="text-(color:--moderno-danger-text) text-sm">El máximo debe ser igual o mayor que el mínimo.</p>}
        <div className="flex justify-between gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={() => { onFilter(defaultFilters); setOpen(false) }}>Restablecer</Button>
          <Button type="submit" size="sm" disabled={badRange}>Aplicar</Button>
        </div>
      </form>
    </PopoverContent>
  </Popover>
}

function Categories({ categories, filters, canManage, container, onFilter, onCategoryAdd, onCategoryRename,
  onCategoryImage, onCategoryMove, onCategoryDrag, loadImage }: Props) {
  const [name, setName] = useState("")
  const imageInput = useRef<HTMLInputElement>(null)
  const imageTarget = useRef("")
  function moveWithKey(event: KeyboardEvent<HTMLButtonElement>, category: string) {
    if (!["ArrowLeft", "ArrowUp", "ArrowRight", "ArrowDown"].includes(event.key)) return
    event.preventDefault()
    onCategoryMove(category, ["ArrowLeft", "ArrowUp"].includes(event.key) ? -1 : 1)
  }
  return <section aria-label="Categorías de productos" className="flex flex-col gap-3 rounded-xl border p-3">
    {categories.length > 0 && <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,13rem),1fr))] gap-2">
      {categories.map((category, index) => <div key={category.name} data-category={category.name}
        className="flex min-w-0 items-center gap-1 rounded-lg border p-1">
        {canManage && <Button type="button" variant="ghost" size="icon-sm" className="shrink-0 touch-none cursor-grab"
          aria-label={`Mover categoría ${category.name}`} onPointerDown={onCategoryDrag} onKeyDown={event => moveWithKey(event, category.name)}>
          <GripVerticalIcon aria-hidden="true" />
        </Button>}
        <Button type="button" variant={filters.cat === category.name ? "secondary" : "ghost"} aria-pressed={filters.cat === category.name}
          className="min-w-0 flex-1 justify-start" onClick={() => onFilter({ ...filters, cat: filters.cat === category.name ? "" : category.name })}>
          <span className="bg-muted relative grid size-6 shrink-0 place-items-center overflow-hidden rounded-sm">
            {category.image ? <ProductImage key={category.image} source={category.image} loadImage={loadImage} /> : <FolderIcon className="size-4" aria-hidden="true" />}
          </span>
          <span className="truncate">{category.name}</span>
          <span className="text-muted-foreground ms-auto text-xs">{category.count}</span>
        </Button>
        {canManage && <DropdownMenu>
          <DropdownMenuTrigger render={<Button type="button" size="icon-sm" variant="ghost" aria-label={`Opciones de ${category.name}`} />}>
            <EllipsisIcon aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuContent container={container} align="end">
            <DropdownMenuItem onClick={() => onCategoryRename(category.name)}>Renombrar</DropdownMenuItem>
            <DropdownMenuItem onClick={() => { imageTarget.current = category.name; imageInput.current?.click() }}>
              <ImageIcon aria-hidden="true" /> Cambiar imagen
            </DropdownMenuItem>
            <DropdownMenuItem disabled={index === 0} onClick={() => onCategoryMove(category.name, -1)}>Mover antes</DropdownMenuItem>
            <DropdownMenuItem disabled={index === categories.length - 1} onClick={() => onCategoryMove(category.name, 1)}>Mover después</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>}
      </div>)}
    </div>}
    {canManage && <form className="flex flex-wrap gap-2" onSubmit={event => {
      event.preventDefault()
      if (onCategoryAdd(name)) setName("")
    }}>
      <Input value={name} onChange={event => setName(event.target.value)} aria-label="Nombre de la nueva categoría"
        placeholder="Nombre de la nueva categoría" className="min-w-0 flex-1" />
      <Button type="submit" variant="outline" disabled={!name.trim()}><PlusIcon aria-hidden="true" /> Crear categoría</Button>
      <input ref={imageInput} type="file" accept="image/*" hidden onChange={event => {
        const file = event.target.files?.[0]
        if (file && imageTarget.current) onCategoryImage(imageTarget.current, file)
        event.target.value = ""
      }} />
    </form>}
  </section>
}

export function ProductLibrary(props: Props) {
  const { view, query, filters, canAdd, loading, unavailable, products, count, onFilter, onQuery,
    onView, loadImage, onOpen, onAction, onAdd, onCapture, onMore, onRetry } = props
  const [showCategories, setShowCategories] = useState(false)
  const [selected, setSelected] = useState("")
  const study = view === "study"
  const brandDetail = study ? undefined : products.find(product => product.key === selected)
  const activeFilters = Object.values(filters).some(Boolean)
  function openProduct(key: string) { if (study) onOpen(key); else setSelected(key) }
  return <section aria-labelledby="product-library-heading" className="flex min-w-0 flex-col gap-4 font-sans">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <h1 id="product-library-heading" className="text-foreground text-xl font-semibold tracking-tight">Productos</h1>
      {study && canAdd && <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" onClick={onCapture}><LinkIcon aria-hidden="true"/>Capturar producto</Button>
        <Button type="button" onClick={onAdd}><PlusIcon aria-hidden="true" /> Añadir producto</Button>
      </div>}
    </header>
    <Tabs value={view} onValueChange={value => onView(value as View)} className="flex-col gap-4">
      <TabsList aria-label="Biblioteca de productos" className="self-start">
        <TabsTrigger value="study">Mi estudio</TabsTrigger>
        <TabsTrigger value="brands">Marcas</TabsTrigger>
      </TabsList>
      <TabsContent value={view} className="flex min-w-0 flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <InputGroup className="min-w-0 flex-1 basis-52">
            <InputGroupInput type="search" value={query} onChange={event => onQuery(event.target.value)}
              aria-label="Buscar producto" placeholder={study ? "Buscar por nombre, proveedor o referencia" : "Buscar por nombre, marca o referencia"} />
            <InputGroupAddon><SearchIcon aria-hidden="true" /></InputGroupAddon>
          </InputGroup>
          {study && <><LibraryFilters {...props} />
            <Button type="button" variant="outline" aria-expanded={showCategories}
              onClick={() => setShowCategories(value => !value)}><FolderIcon aria-hidden="true" /> Categorías</Button></>}
          {!loading && !unavailable && <span className="text-muted-foreground text-sm tabular-nums" role="status">
            {count} {count === 1 ? "producto" : "productos"}
          </span>}
        </div>
        {study && showCategories && <Categories {...props} />}
        {study && activeFilters && <div className="flex flex-wrap items-center gap-2">
          {filters.cat && <Badge variant="outline">{filters.cat}</Badge>}
          {filters.sup && <Badge variant="outline">{filters.sup}</Badge>}
          {(filters.min || filters.max) && <Badge variant="outline">
            {[filters.min && `Desde ${filters.min}`, filters.max && `Hasta ${filters.max}`].filter(Boolean).join(" · ")} {props.currency}
          </Badge>}
          <Button type="button" size="sm" variant="ghost" onClick={() => onFilter(defaultFilters)}>Quitar filtros</Button>
        </div>}
        {loading ? <div role="status" aria-label="Cargando productos"><LibraryProductGrid>
          {Array.from({ length: 4 }, (_, index) => <div key={index} aria-hidden="true" className="space-y-3">
            <Skeleton className="aspect-square" /><Skeleton className="h-4 w-2/3" /><Skeleton className="h-4 w-1/3" />
          </div>)}
        </LibraryProductGrid></div> : products.length > 0 ? <>
          <LibraryProductGrid>{products.map(product => <LibraryProductCard key={product.key} data-library-product={product.key}
            brand={<ProductSupplier name={product.supplier} />}
            title={<ProductName name={product.name} onOpen={() => openProduct(product.key)} />}
            reference={product.reference || undefined} price={product.price || "Por confirmar"}
            unit={product.unit ? <span className="text-muted-foreground text-xs font-normal">{product.price ? "/ " : ""}{product.unit}</span> : null}
            photoLabel={`Abrir ficha de ${product.name}`} onOpen={() => openProduct(product.key)}
            image={<ProductImage key={product.image} source={product.image} loadImage={loadImage} />}
            mediaActions={<>
              {product.suggestedCategory && <Badge className="absolute top-3 left-3" variant="secondary">Categoría sugerida</Badge>}
              {product.action && <DropdownMenu>
                <DropdownMenuTrigger render={<Button type="button" variant="secondary" size="icon-sm"
                  aria-label={`Opciones de ${product.name}`} className="absolute top-3 right-3" />}>
                  <EllipsisIcon aria-hidden="true" />
                </DropdownMenuTrigger>
                <DropdownMenuContent container={props.container} align="end">
                  <DropdownMenuItem onClick={() => openProduct(product.key)}>Abrir ficha</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => product.action && onAction(product.key, product.action)}>
                    {product.action === "project" ? "Usar en proyecto" : "Guardar en Mi estudio"}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>}
            </>}
          />)}</LibraryProductGrid>
          {count > products.length && <Button type="button" variant="outline" className="self-center" onClick={onMore}>Mostrar más productos</Button>}
        </> : <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon"><PackageIcon aria-hidden="true" /></EmptyMedia>
            <EmptyTitle>{unavailable ? "No se pudo cargar el catálogo" : query || (study && activeFilters) ? "No hay productos con esos criterios" : study ? "Tu biblioteca está vacía" : "Todavía no hay catálogos de marcas"}</EmptyTitle>
            <EmptyDescription>{unavailable ? "Comprueba la conexión e inténtalo de nuevo." : query || (study && activeFilters)
              ? "Prueba con otra búsqueda o ajusta los filtros."
              : study ? "Añade un producto aquí o guárdalo desde una lista de compra." : "Las marcas publicadas aparecerán aquí."}</EmptyDescription>
          </EmptyHeader>
          {unavailable && <EmptyContent><Button type="button" variant="outline" onClick={onRetry}>Reintentar</Button></EmptyContent>}
        </Empty>}
      </TabsContent>
    </Tabs>
    <Dialog open={Boolean(brandDetail)} onOpenChange={open => { if (!open) setSelected("") }}>
      {brandDetail && <DialogContent container={props.container}>
        <DialogHeader>
          <DialogTitle>{brandDetail.name}</DialogTitle>
          <DialogDescription>{[brandDetail.supplier, brandDetail.reference].filter(Boolean).join(" · ") || "Catálogo de marcas"}</DialogDescription>
        </DialogHeader>
        <div className="bg-muted relative aspect-square max-h-[45dvh] overflow-hidden rounded-lg">
          <ProductImage key={brandDetail.image} source={brandDetail.image} loadImage={loadImage} />
        </div>
        {(brandDetail.price || brandDetail.unit) && <p className="text-sm font-medium">
          {[brandDetail.price, brandDetail.unit].filter(Boolean).join(" / ")}
        </p>}
        <DialogFooter showCloseButton>
          {brandDetail.action === "save" && <Button type="button" onClick={() => {
            setSelected("")
            requestAnimationFrame(() => onAction(brandDetail.key, "save"))
          }}>Guardar en Mi estudio</Button>}
        </DialogFooter>
      </DialogContent>}
    </Dialog>
  </section>
}
