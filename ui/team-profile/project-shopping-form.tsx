import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { AlertCircleIcon, ExternalLinkIcon, FileIcon, ImageIcon, LinkIcon, PencilIcon, PlusIcon, Trash2Icon } from 'lucide-react'
import { RelaySheet } from './licensed/relay-sheet'
import { InsetSeparator, ProductRow, ProductThumbnailUpload, productAlert5Media, productCarouselLayout, productDialog2Body } from './licensed/project-shopping-form/layout'
import { Carousel, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious } from './licensed/project-shopping-form/carousel'
import { Alert, AlertDescription } from './vendor/reui/alert'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogMedia, AlertDialogTitle } from './vendor/reui/alert-dialog'
import { Badge } from './vendor/reui/badge'
import { Button, buttonVariants } from './vendor/reui/button'
import { Checkbox } from './vendor/reui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from './vendor/reui/dialog'
import { Field, FieldGroup, FieldLabel, FieldLegend, FieldSet } from './vendor/reui/field'
import { Input } from './vendor/reui/input'
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from './vendor/reui/input-group'
import { Item, ItemActions, ItemContent, ItemMedia, ItemTitle } from './vendor/reui/item'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './vendor/reui/select'
import { Spinner } from './vendor/reui/spinner'
import { Textarea } from './vendor/reui/textarea'

interface PanelProps { container: HTMLElement; onClose: () => void }
interface RoomFormProps extends PanelProps {
  kind: 'room-form'; title: string; placeholder: string; name: string; icon: string;
  icons: {key:string;svg:string}[]; onSave: (values: {name:string;icon:string}) => void
}
type LoadImage = (element: HTMLImageElement, source: string) => void | Promise<unknown>
interface ProductDetails extends PanelProps { kind: 'product'; title: string; url: string; fields: [string, string][]; images: string[]; loadImage: LoadImage; onEdit: () => void }
interface CaptureImage { id: string; previewUrl?: string; failed?: boolean }
interface CaptureResult {
  id: string; name: string; category: string; categories: string[]; unit: string; images: CaptureImage[]; where: string;
  compatible: boolean; room: string; details: [string, unknown][]; dimensions: string; variant: boolean;
  description: string; domain: string; capturedAt: string; tax: string
}
interface CaptureRevision { name: string; category: string; unit: string; useSourcePrice: boolean; primaryImage: string | null }
interface CaptureProps extends PanelProps {
  kind: 'capture'; url: string; roomName: string; library?: boolean; hasPrevious: boolean; message?: string; error?: boolean; busy?: boolean;
  result?: CaptureResult; onCapture: (url: string) => void; onRead: () => void; onAdd: (revision: CaptureRevision) => void
}
type LibraryValues = Record<'name'|'url'|'supplier'|'sku'|'category'|'price'|'cost'|'qty'|'unit'|'margin',string>
interface LibraryEditorProps extends PanelProps {
  kind:'library-editor'; title:string; initial:LibraryValues; image:string; initialPhoto:File|null;
  categories:string[]; suppliers:string[]; units:{value:string;label:string}[];
  loadImage:LoadImage; money:(value:number)=>string; adjustAmount:(values:LibraryValues,field?:'price'|'cost')=>LibraryValues;
  onSave:(values:LibraryValues,photo:File|null)=>Promise<void>; onCapture?:(values:LibraryValues,photo:File|null)=>void;
  onCategoryAdd:(name:string)=>boolean; onUse?:()=>void; onDelete?:()=>void
}
interface LibraryDestinationProps extends PanelProps {
  kind:'library-destination'; title:string; projects:{id:string;name:string;rooms:{id:string;name:string}[]}[];
  onSave:(project:string,room:string)=>void;
}
interface Attachment { name: string; data?: string; type?: string }
interface Assets { image: string; files: (Attachment | string)[]; libId: number | string | null }
type Values = Record<'name' | 'url' | 'supplier' | 'sku' | 'label' | 'price' | 'cost' | 'qty' | 'unit' | 'margin' | 'dims' | 'material' | 'color' | 'desc' | 'plazo' | 'note', string>
interface Draft extends Assets { values: Values; photo: File | null; pendingFiles: File[] }
interface Comparison { note: string; master: string | null; fields: { key: keyof Values; label: string; value: string }[] }
interface EditorProps extends PanelProps {
  kind: 'editor'; title: string; itemName: string; values: Values; initial: Assets; status: string; suggestion: string;
  showCost: boolean; labelLocked: boolean; units: { value: string; label: string }[]; suppliers: string[]; labels: string[];
  loadImage: LoadImage; money: (value: number) => string; adjustAmount: (values: Values, field?: 'price' | 'cost') => Values;
  onSave: (draft: Draft) => Promise<void>; onDelete?: () => void; onLibrary?: (draft: Draft) => Promise<Assets>;
  compare: (id: Assets['libId']) => Comparison | null;
  actions: [string, string][]; onAction: (action: string) => void; download: (file: Attachment) => void
}

function StoredImage({ source, alt, loadImage, className }: { source: string; alt: string; loadImage: LoadImage; className: string }) {
  const img = useRef<HTMLImageElement>(null)
  const [unavailable, setUnavailable] = useState(false)
  useEffect(() => {
    if (!img.current || !source) return
    let live = true
    Promise.resolve(loadImage(img.current, source)).catch(() => { if (live) setUnavailable(true) })
    return () => { live = false }
  }, [source, loadImage])
  return unavailable ? <div className="text-muted-foreground flex min-h-24 items-center justify-center gap-2 text-sm" role="img" aria-label="Imagen no disponible"><ImageIcon className="size-4" /> Imagen no disponible</div> :
    <img ref={img} alt={alt} className={className} onError={() => setUnavailable(true)} />
}
function InfoList({ values }: { values: [string, unknown][] }) {
  return <dl className="grid grid-cols-2 gap-3 text-sm">{values.filter(([, value]) => value!=null && value!=='').map(([label, value]) => <div key={label} className="min-w-0">
    <dt className="text-muted-foreground text-xs">{label}</dt><dd className="break-words font-medium">{String(value)}</dd>
  </div>)}</dl>
}
function ProductViewer({ title, url, fields, images, loadImage, container, onClose, onEdit }: ProductDetails) {
  const media = (source: string, index: number) => <StoredImage key={source} {...{source,loadImage}} alt={`${title}, imagen ${index+1}`} className="mx-auto block max-h-[48dvh] w-full rounded-md object-contain" />
  return <Dialog open onOpenChange={open => { if (!open) onClose() }}>
    <DialogContent container={container} className="max-h-[calc(100dvh-2rem)] grid-rows-[auto_minmax(0,1fr)_auto] sm:max-w-xl">
      <DialogHeader>
        <DialogTitle className="pr-8 break-words leading-normal">{title}</DialogTitle>
        <DialogDescription>Ficha del producto</DialogDescription>
      </DialogHeader>
      <div className={`${productDialog2Body} min-h-0 space-y-4`}>
        {images.length > 1 ? <Carousel className={`${productCarouselLayout} relative mx-auto w-full max-w-full`} opts={{align:'start'}} aria-label="Fotografías del producto">
          <CarouselContent>{images.map((source,index) => <CarouselItem key={source}>{media(source,index)}</CarouselItem>)}</CarouselContent>
          <div className="mt-3 flex justify-center gap-2"><CarouselPrevious className="static translate-x-0 translate-y-0" aria-label="Imagen anterior"/><CarouselNext className="static translate-x-0 translate-y-0" aria-label="Imagen siguiente"/></div>
        </Carousel> : images[0] ? media(images[0],0) : <p className="text-muted-foreground">Sin fotografías.</p>}
        <InfoList values={fields} />
      </div>
      <DialogFooter>
        {url && <a href={url} target="_blank" rel="noopener noreferrer" data-slot="button" className={buttonVariants({ variant: 'outline' })}><ExternalLinkIcon/> Abrir enlace</a>}
        <Button type="button" onClick={onEdit}><PencilIcon/> Editar</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
}
function Choice({ id, value, options, container, disabled, onChange }: { id: string; value: string; options: { value: string; label: string }[]; container: HTMLElement; disabled?: boolean; onChange: (value: string) => void }) {
  const items = options.some(item => item.value===value) ? options : [...options,{value,label:value}]
  return <Select value={value} items={items} disabled={disabled} onValueChange={next=>{if(typeof next==='string')onChange(next)}}>
    <SelectTrigger id={id} className="w-full min-w-0"><SelectValue/></SelectTrigger>
    <SelectContent alignItemWithTrigger={false} container={container}>{items.map(option=><SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent>
  </Select>
}
function CapturedProduct({ result, busy, container }: Pick<CaptureProps,'busy'|'container'> & {result:CaptureResult}) {
  const [name,setName]=useState(result.name),[chosenCategory,setCategory]=useState<string>(),[unit,setUnit]=useState(result.unit)
  const [chosenImage,setImage]=useState<string|null>(),[useSourcePrice,setUsePrice]=useState(result.compatible)
  const [decoded,setDecoded]=useState<Record<string,boolean>>({})
  const category=chosenCategory??result.category
  const primaryImage=chosenImage&&decoded[chosenImage]?chosenImage:null
  function imageLoaded(id:string,available:boolean) {
    setDecoded(previous=>({...previous,[id]:available}))
    if(available)setImage(current=>current===undefined?id:current)
  }
  return <div className="space-y-4" data-capture-editable="">
    <input type="hidden" name="category" value={category}/><input type="hidden" name="primaryImage" value={primaryImage??''}/><input type="hidden" name="useSourcePrice" value={String(useSourcePrice)}/>
    <p className="text-muted-foreground"><span className="text-foreground font-medium">Destino</span> {result.where}</p>
    <FieldGroup className="gap-3">
      <Field><FieldLabel htmlFor="clip-name">Nombre</FieldLabel><Input id="clip-name" name="name" value={name} onChange={event=>setName(event.target.value)} required maxLength={500} disabled={busy}/></Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field><FieldLabel htmlFor="clip-category">Categoría</FieldLabel><Choice id="clip-category" value={category} options={result.categories.map(value=>({value,label:value}))} onChange={setCategory} container={container} disabled={busy}/></Field>
        <Field><FieldLabel htmlFor="clip-unit">Unidad de venta</FieldLabel><Input id="clip-unit" name="unit" value={unit} onChange={event=>setUnit(event.target.value)} required maxLength={40} disabled={busy}/></Field>
      </div>
    </FieldGroup>
    {result.room && <p className="text-muted-foreground text-xs">Estancia sugerida {result.room}</p>}
    <InfoList values={[["Variante",result.variant?'Verificada':'Por comprobar'],['Origen',result.domain],['IVA',result.tax],['Medidas',result.dimensions],...result.details]} />
    <FieldSet className="gap-2">
      <FieldLegend>Imágenes del producto</FieldLegend>
      {result.images.length ? <>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{result.images.map(({id,previewUrl,failed},index)=>{
          const available=!!decoded[id]&&!failed,unavailable=failed||decoded[id]===false
          return <Button type="button" key={id} aria-label={`Usar imagen ${index+1} como portada`} aria-pressed={primaryImage===id}
            data-capture-image-state={available?'available':unavailable?'failed':'loading'} variant={primaryImage===id?'secondary':'outline'}
            className="flex h-auto min-w-0 flex-col gap-1 p-1.5" disabled={busy||!available} onClick={()=>setImage(id)}>
            {previewUrl&&!unavailable ? <img src={previewUrl} alt="" decoding="async" referrerPolicy="no-referrer"
              onLoad={()=>imageLoaded(id,true)} onError={()=>imageLoaded(id,false)} className="aspect-square w-full rounded-sm object-contain" /> :
              <span className="text-muted-foreground flex aspect-square w-full items-center justify-center">{unavailable?<ImageIcon aria-hidden="true"/>:<Spinner aria-hidden="true"/>}</span>}
            <span className="text-xs">{unavailable?'No disponible':!available?'Cargando…':primaryImage===id?'Portada':'Elegir portada'}</span>
          </Button>
        })}</div>
        <Button type="button" size="sm" variant="ghost" className="w-fit" aria-pressed={chosenImage===null} disabled={busy} onClick={()=>setImage(null)}>Sin portada</Button>
      </> : <p className="text-muted-foreground text-sm">No se encontraron imágenes. Puedes añadir una después.</p>}
    </FieldSet>
    {result.description && <details><summary className="cursor-pointer font-medium">Descripción de la tienda</summary><p className="text-muted-foreground mt-2 whitespace-pre-wrap break-words">{result.description}</p></details>}
    {result.compatible ? <Field orientation="horizontal"><Checkbox id="clip-use-price" checked={useSourcePrice} onCheckedChange={setUsePrice} disabled={busy}/>
      <FieldLabel htmlFor="clip-use-price">Usar el precio de origen en euros con IVA incluido</FieldLabel></Field> :
      <p className="text-muted-foreground text-xs">El precio de origen conserva su moneda e impuestos. Puedes confirmar el importe en la ficha.</p>}
  </div>
}
function RoomForm({container,onClose,title,placeholder,name:initialName,icon:initialIcon,icons,onSave}:RoomFormProps) {
  const [name,setName]=useState(initialName),[icon,setIcon]=useState(initialIcon)
  return <RelaySheet {...{container,onClose,title}} fullScreenMobile formId="shopping-room-create" submitLabel="Crear" onSubmit={()=>onSave({name,icon})}>
    <FieldGroup className="space-y-4 px-5 pt-4 sm:px-6">
      <Field><FieldLabel htmlFor="nrName">Nombre</FieldLabel><Input id="nrName" value={name} onChange={event=>setName(event.target.value)} placeholder={placeholder} autoComplete="off"/></Field>
      <FieldSet className="gap-2"><FieldLegend>Icono</FieldLegend>
        <div className="grid grid-cols-5 gap-2 sm:grid-cols-7">
          {icons.map(item=><Button type="button" size="icon" key={item.key} variant={icon===item.key?'secondary':'outline'} aria-pressed={icon===item.key}
            aria-label={`Icono ${item.key}`} title={item.key} className="w-full min-w-0" onClick={()=>setIcon(item.key)}>
            <span aria-hidden="true" className="inline-flex [&_svg]:size-4" dangerouslySetInnerHTML={{__html:item.svg}}/>
          </Button>)}
        </div>
      </FieldSet>
    </FieldGroup>
  </RelaySheet>
}

function CaptureDialog({ container, onClose, url, roomName, library, hasPrevious, message, error, busy, result, onCapture, onRead, onAdd }: CaptureProps) {
  const [value,setValue]=useState(url)
  function confirm(event:FormEvent<HTMLFormElement>){
    if(!result)return
    const revision = new FormData(event.currentTarget)
    onAdd({name:String(revision.get('name')??''),category:String(revision.get('category')??''),unit:String(revision.get('unit')??''),
      useSourcePrice:revision.get('useSourcePrice')==='true',primaryImage:String(revision.get('primaryImage')??'')||null})
  }
  return <RelaySheet {...{container,onClose}} busy={!!busy&&!!result} fullScreenMobile title="Añadir producto desde URL" description={library?'Destino: Biblioteca':`Lista de destino: ${roomName}`}
    formId="shopping-captured-product" onSubmit={confirm} disabled={!!busy||!result} submitLabel={library?'Guardar en Biblioteca':'Añadir a la lista'}>
      <div className="space-y-4 px-5 pt-4 sm:px-6">
        <div>
          <Field><FieldLabel htmlFor="clip-url">Enlace del producto</FieldLabel>
            <InputGroup><InputGroupAddon><LinkIcon aria-hidden="true"/></InputGroupAddon>
              <InputGroupInput id="clip-url" type="text" inputMode="url" autoComplete="off" placeholder="https://…" value={value} onChange={event=>setValue(event.target.value)} disabled={busy}
                onKeyDown={event=>{if(event.key==='Enter'){event.preventDefault();if(!busy && !event.nativeEvent.isComposing)onCapture(value)}}} />
            </InputGroup>
          </Field>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button type="button" size="sm" disabled={busy} onClick={()=>onCapture(value)}>{busy&&<Spinner aria-hidden="true"/>}Obtener datos</Button>
            {hasPrevious && <Button type="button" size="sm" variant="ghost" onClick={onRead} disabled={busy}>Consultar última captura</Button>}
          </div>
        </div>
        {message && (error ? <Alert variant="destructive"><AlertCircleIcon aria-hidden="true"/><AlertDescription>{message}</AlertDescription></Alert> :
          <p role="status" className="text-muted-foreground text-sm">{message}</p>)}
        {result && <CapturedProduct key={result.id} {...{result,busy,container}}/>}
      </div>
  </RelaySheet>
}

function LibraryEditor({container,onClose,title,initial,image,initialPhoto,categories:initialCategories,suppliers,units,loadImage,money,adjustAmount,onSave,onCapture,onUse,onDelete,onCategoryAdd}:LibraryEditorProps){
  const [values,setValues]=useState(initial),[photo,setPhoto]=useState<File|null>(initialPhoto),[busy,setBusy]=useState(false),[error,setError]=useState('')
  const [photoPreview,setPhotoPreview]=useState('')
  const [categories,setCategories]=useState(initialCategories),[addingCategory,setAddingCategory]=useState(false),[categoryName,setCategoryName]=useState('')
  const upload=useRef<HTMLInputElement>(null),lastAmount=useRef<'price'|'cost'|undefined>(undefined),locked=useRef(false)
  useEffect(()=>{
    const preview=photo?URL.createObjectURL(photo):''
    setPhotoPreview(preview)
    if(preview)return ()=>URL.revokeObjectURL(preview)
  },[photo])
  function change(key:keyof LibraryValues,value:string){
    if(key==='price'||key==='cost')lastAmount.current=key
    setValues(previous=>{
      const next={...previous,[key]:value}
      return key==='cost'||key==='price'||key==='margin'?adjustAmount(next,lastAmount.current):next
    })
  }
  const field=(key:keyof LibraryValues,id:string,label:string,attrs:React.ComponentProps<typeof Input>={})=><Field>
    <FieldLabel htmlFor={id}>{label}</FieldLabel><Input {...attrs} id={id} value={values[key]} disabled={busy} onChange={event=>change(key,event.target.value)}/>
  </Field>
  async function save(){
    if(locked.current)return
    locked.current=true;setBusy(true);setError('')
    try{await onSave(values,photo)}catch(cause){setError(cause instanceof Error?cause.message:'No se pudo guardar el producto.')}
    finally{locked.current=false;setBusy(false)}
  }
  function addCategory(){
    const name=categoryName.trim()
    if(!name||!onCategoryAdd(name))return
    setCategories(previous=>[...new Set([...previous,name])]);change('category',name);setAddingCategory(false);setCategoryName('')
  }
  const formId='shopping-library-editor',numeric={type:'number',step:'any',min:0}
  const price=Number(values.price),cost=Number(values.cost),qty=Number(values.qty)
  const total=price*qty,gain=(price-cost)*qty
  return <RelaySheet {...{container,onClose,title,formId,busy}} fullScreenMobile onSubmit={()=>void save()} submitLabel="Guardar"
    footer={<>
      {onUse&&<Button type="button" variant="outline" disabled={busy} onClick={onUse}>Usar en proyecto</Button>}
      {onDelete&&<Button type="button" variant="destructive" disabled={busy} onClick={onDelete}>Eliminar</Button>}
      <Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancelar</Button><Button type="submit" form={formId} disabled={busy}>Guardar</Button>
    </>}>
    <FieldGroup className="space-y-4 px-5 pt-4 sm:px-6">
      {error&&<Alert variant="destructive"><AlertCircleIcon aria-hidden="true"/><AlertDescription>{error}</AlertDescription></Alert>}
      {field('url','lbUrl','URL de la tienda',{inputMode:'url',placeholder:'https://…'})}
      {onCapture&&<Button type="button" variant="outline" size="sm" className="self-start" disabled={busy} onClick={()=>onCapture(values,photo)}><LinkIcon aria-hidden="true"/>Importar producto</Button>}
      <Field><FieldLabel htmlFor="lbCat">Categoría</FieldLabel><div className="flex gap-2">
        <Choice id="lbCat" value={values.category} options={categories.map(value=>({value,label:value}))} container={container} disabled={busy} onChange={value=>change('category',value)}/>
        <Button type="button" variant="outline" size="icon" aria-label="Nueva categoría" aria-expanded={addingCategory} onClick={()=>setAddingCategory(value=>!value)} disabled={busy}><PlusIcon aria-hidden="true"/></Button>
      </div></Field>
      {addingCategory&&<Field><FieldLabel htmlFor="lbNewCatInp">Nombre de la nueva categoría</FieldLabel><div className="flex gap-2">
        <Input id="lbNewCatInp" value={categoryName} onChange={event=>setCategoryName(event.target.value)} onKeyDown={event=>{if(event.key==='Enter'){event.preventDefault();addCategory()}}}/>
        <Button type="button" onClick={addCategory} disabled={!categoryName.trim()||busy}>Crear</Button>
      </div></Field>}
      <Field><FieldLabel htmlFor="lbImgFile">Foto</FieldLabel>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" className="size-16 overflow-hidden p-0" aria-label="Cambiar foto" disabled={busy} onClick={()=>upload.current?.click()}>
            {photoPreview?<img src={photoPreview} alt="" className="size-full object-contain"/>:
              image?<StoredImage key={image} source={image} alt="" loadImage={loadImage} className="size-full object-contain"/>:<ImageIcon aria-hidden="true"/>}
          </Button>
          {photo&&<span className="text-muted-foreground text-sm">{photo.name}</span>}
          <input ref={upload} id="lbImgFile" type="file" accept="image/*" className="sr-only" tabIndex={-1} onChange={event=>setPhoto(event.target.files?.[0]??null)}/>
          <Button type="button" variant="outline" disabled={busy} onClick={()=>upload.current?.click()}><ImageIcon aria-hidden="true"/>Subir imagen</Button>
        </div>
      </Field>
      {field('name','lbN','Nombre')}
      <div className="grid gap-3 sm:grid-cols-2">
        {field('supplier','lbS','Proveedor',{list:'shopping-library-suppliers',placeholder:'De tu agenda o libre'})}
        <datalist id="shopping-library-suppliers">{suppliers.map(supplier=><option key={supplier} value={supplier}/>)}</datalist>
        {field('sku','lbK','SKU')}
        {field('price','lbP','Precio cliente (€)',{...numeric,required:true})}
        {field('cost','lbC','Coste profesional (€)',numeric)}
        {field('qty','lbQty','Unidades',{...numeric,required:true})}
        <Field><FieldLabel htmlFor="lbU">Unidad</FieldLabel><Choice id="lbU" value={values.unit} options={units} container={container} disabled={busy} onChange={value=>change('unit',value)}/></Field>
      </div>
      {price>0&&qty>0?<p className="text-sm tabular-nums">
        {qty} {units.find(unit=>unit.value===values.unit)?.label??values.unit} × {money(price)} = <strong>{money(total)}</strong>
        {cost>0&&cost<price&&<> · Margen: <strong>{money(gain)}</strong> ({Math.round((price-cost)/price*100)}%)</>}
      </p>:<p className="text-muted-foreground text-sm">Pon unidades y precio para ver el total</p>}
      {field('margin','lbMgInp','Margen comercial (%)',{type:'number',step:'any',placeholder:'Libre'})}
      <div className="flex flex-wrap gap-1.5">
        {['','0','5','10','15','20'].map(margin=><Button type="button" size="sm" key={margin} variant={values.margin===margin?'secondary':'outline'} aria-pressed={values.margin===margin} onClick={()=>change('margin',margin)} disabled={busy}>{margin?`${margin}%`:'Libre'}</Button>)}
        {values.margin===''&&price>0&&cost>0&&<p className="text-muted-foreground self-center text-sm">Margen resultante: {Math.round((price/cost-1)*1000)/10}% ({money(price-cost)})</p>}
      </div>
    </FieldGroup>
  </RelaySheet>
}

function LibraryDestination({container,onClose,title,projects,onSave}:LibraryDestinationProps){
  const [project,setProject]=useState(projects[0]?.id||''),[room,setRoom]=useState(projects[0]?.rooms[0]?.id||'')
  const rooms=projects.find(item=>item.id===project)?.rooms||[]
  return <RelaySheet {...{container,onClose,title}} fullScreenMobile formId="shopping-library-destination" submitLabel="Añadir a la lista" disabled={!room} onSubmit={()=>onSave(project,room)}>
    <FieldGroup className="space-y-4 px-5 pt-4 sm:px-6">
      <Field><FieldLabel htmlFor="luP">Proyecto</FieldLabel><Choice id="luP" container={container} value={project}
        options={projects.map(item=>({value:item.id,label:item.name}))} onChange={value=>{setProject(value);setRoom(projects.find(item=>item.id===value)?.rooms[0]?.id||'')}}/></Field>
      <Field><FieldLabel htmlFor="luR">Lista</FieldLabel><Choice id="luR" container={container} value={room}
        options={rooms.map(item=>({value:item.id,label:item.name}))} onChange={setRoom}/></Field>
    </FieldGroup>
  </RelaySheet>
}

function Editor({ container, onClose, title, itemName, values: initialValues, initial, status, suggestion, showCost, labelLocked, units, suppliers, labels, loadImage, money, adjustAmount, onSave, onDelete, onLibrary, compare, actions, onAction, download }: EditorProps) {
  const formId='shopping-product-form'
  const [values,setValues]=useState(initialValues),[assets,setAssets]=useState(initial),[photo,setPhoto]=useState<File|null>(null),[pendingFiles,setFiles]=useState<File[]>([])
  const [uploadKey,setUploadKey]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState(''),[note,setNote]=useState(''),[destructive,confirmDelete]=useState(false)
  const [review,setReview]=useState<{master:string|null;before:Values;fields:Comparison['fields']} | null>(null)
  const [picks,setPicks]=useState<(keyof Values)[]>([])
  const submitLock=useRef(false),lastAmount=useRef<'price'|'cost'|undefined>(undefined),pendingInput=useRef<HTMLInputElement>(null)
  const restoreDelete=useRef<HTMLButtonElement>(null)
  const dirty=JSON.stringify(values)!==JSON.stringify(initialValues)||assets!==initial||Boolean(photo)||Boolean(pendingFiles.length)
  const origin=compare(assets.libId)
  const price=Number(values.price),cost=Number(values.cost),qty=Number(values.qty),validTotal=values.price!==''&&values.qty!==''&&[price,qty].every(Number.isFinite)
  function change(key:keyof Values,value:string){
    if(key==='price'||key==='cost')lastAmount.current=key
    setValues(previous=>{
      const next={...previous,[key]:value}
      return showCost&&['price','cost','margin'].includes(key)?adjustAmount(next,lastAmount.current):next
    })
  }
  function text(id:string,key:keyof Values,label:string,list?:string){
    return <Field className="gap-2"><FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input id={id} value={values[key]} onChange={event=>change(key,event.target.value)} list={list} readOnly={key==='label'&&labelLocked} disabled={busy}/></Field>
  }
  function amount(id:string,key:'price'|'cost'|'margin'|'qty',label:string,symbol?:string){
    const props={id,type:'number',step:'any',min:key==='margin'?undefined:0,value:values[key],disabled:busy,
      onFocus:()=>{if(key==='price'||key==='cost')lastAmount.current=key},
      onChange:(event:React.ChangeEvent<HTMLInputElement>)=>change(key,event.target.value)}
    return <Field className="gap-2"><FieldLabel htmlFor={id}>{label}</FieldLabel>
      {symbol ? <InputGroup><InputGroupAddon><InputGroupText>{symbol}</InputGroupText></InputGroupAddon><InputGroupInput {...props}/></InputGroup> : <Input {...props}/>}</Field>
  }
  const draft=():Draft=>({...assets,values,photo,pendingFiles})
  async function commit(library=false){
    if(submitLock.current)return
    submitLock.current=true;setBusy(true);setError('');setNote('')
    try{
      if(library&&onLibrary){setAssets(await onLibrary(draft()));setFiles([]);setPhoto(null);setUploadKey(key=>key+1);setNote('Producto añadido a tu biblioteca. Guarda la ficha para conservar el vínculo.');return}
      await onSave(draft())
    }catch(cause){setError(cause instanceof Error?cause.message:'No se pudo guardar el producto.')}
    finally{submitLock.current=false;setBusy(false)}
  }
  const close=()=>{if(!submitLock.current&&!destructive)onClose()}
  function startReview(){if(origin?.master){setPicks([]);setReview({master:origin.master,before:values,fields:origin.fields.filter(field=>field.value!==values[field.key])})}}
  function applyReview(){
    if(!review||!origin?.master||origin.master!==review.master){setError('La biblioteca ha cambiado. Revisa las diferencias de nuevo.');startReview();return}
    if(picks.some(key=>values[key]!==review.before[key])){setError('El formulario ha cambiado. Revisa las diferencias de nuevo.');startReview();return}
    const changes=review.fields.filter(field=>picks.includes(field.key))
    setValues(previous=>({...previous,...Object.fromEntries(changes.map(field=>[field.key,field.value])),...(picks.some(key=>key==='price'||key==='cost')?{margin:''}:{})}))
    setError('');setNote(`${changes.length} campos aplicados. Guarda la ficha para conservarlos.`);setReview(null)
  }
  function run(action:string){
    if(dirty){setError('Guarda los cambios de la ficha antes de usar esta acción.');return}
    try{onAction(action)}catch(cause){setError(cause instanceof Error?cause.message:'No se pudo completar la acción.')}
  }
  const group=(label:string,children:ReactNode)=><section aria-label={label} className="min-w-0"><h3 className="px-5 text-sm font-medium sm:px-6">{label}</h3>{children}</section>
  return <>
    <RelaySheet {...{title,formId,container,busy}} fullScreenMobile onClose={close} onSubmit={event=>{event.preventDefault();void commit()}}
      footer={<>
        {onLibrary&&<Button type="button" variant="outline" className={`${onDelete ? '' : 'col-span-2'} h-auto min-h-9 whitespace-normal`} disabled={busy} onClick={()=>void commit(true)}>Añadir a mi biblioteca</Button>}
        {onDelete&&<Button type="button" ref={restoreDelete} variant="destructive" className={`${onLibrary ? '' : 'col-span-2'} h-auto min-h-9 whitespace-normal`} disabled={busy} onClick={()=>confirmDelete(true)}>Eliminar producto</Button>}
        <Button type="button" variant="outline" disabled={busy} onClick={close}>Cancelar</Button>
        <Button type="submit" form={formId} disabled={busy}>Guardar</Button>
      </>}>
      {error&&<Alert variant="destructive"><AlertCircleIcon aria-hidden="true"/><AlertDescription>{error}</AlertDescription></Alert>}
      {note&&<p role="status" className="text-muted-foreground text-sm">{note}</p>}
      {group('Producto',<>
        <ProductRow title="Fotografías" description="Imagen de portada" htmlFor="itImgFile" align="start">
          {assets.image&&!photo&&<StoredImage key={assets.image} source={assets.image} alt="Imagen del producto" loadImage={loadImage} className="mb-2 size-20 rounded-lg border object-contain"/>}
          <ProductThumbnailUpload key={uploadKey} inputId="itImgFile" maxFiles={1} maxSize={Number.POSITIVE_INFINITY} multiple={false}
            onFilesChange={files=>{if(!busy)setPhoto(files[0]?.file instanceof File?files[0].file:null)}}/>
        </ProductRow>
        <InsetSeparator/>
        <div className="space-y-3 px-5 pt-4 sm:px-6">
          {text('itName','name','Nombre')}{text('itUrl','url','URL de la tienda')}
          <div className="grid gap-3 sm:grid-cols-2">{text('itSup','supplier','Proveedor','it-suppliers')}{text('itSku','sku','Referencia / variante')}</div>
          <datalist id="it-suppliers">{suppliers.map(supplier=><option key={supplier} value={supplier}/>)}</datalist>
          {text('itLabel','label','Etiqueta (opcional)','shopping-label-options')}
          <datalist id="shopping-label-options">{labels.map(label=><option key={label} value={label}/>)}</datalist>
        </div>
      </>)}
      <InsetSeparator/>
      {group('Características',<div className="space-y-3 px-5 pt-4 sm:px-6">
        {text('itDims','dims','Dimensiones estándar o a medida')}
        <div className="grid gap-3 sm:grid-cols-2">{text('itMat','material','Material / acabado')}{text('itCol','color','Color')}</div>
        <Field className="gap-2"><FieldLabel htmlFor="itDesc">Descripción</FieldLabel><Textarea id="itDesc" value={values.desc} onChange={event=>change('desc',event.target.value)} rows={3} disabled={busy}/></Field>
      </div>)}
      <InsetSeparator/>
      {group('Precios y cantidades',<div className="space-y-3 px-5 pt-4 sm:px-6">
        <div className="grid gap-3 sm:grid-cols-2">{amount('itPrice','price','Precio cliente (€)','€')}{showCost&&amount('itCost','cost','Coste profesional (€)','€')}</div>
        {showCost&&<div className="space-y-2">
          {amount('itMgInp','margin','Margen comercial personalizado','%')}
          <div aria-label="Margen comercial" className="flex flex-wrap gap-1.5">{[0,5,10,15,20].map(value=><Button type="button" key={value} size="xs" disabled={busy}
            variant={values.margin===String(value)?'secondary':'outline'} aria-pressed={values.margin===String(value)} onClick={()=>change('margin',String(value))}>{value}%</Button>)}</div>
          <input type="hidden" id="itMgV" value={values.margin}/>
          {values.margin===''&&cost>0&&price>0&&<p className="text-muted-foreground text-xs">Margen resultante {Math.round((price/cost-1)*1000)/10} %</p>}
        </div>}
        <div className="grid gap-3 sm:grid-cols-2">{amount('itQty','qty','Unidades')}<Field className="gap-2"><FieldLabel htmlFor="itUnit">Unidad</FieldLabel>
          <Choice id="itUnit" value={values.unit} options={units} onChange={value=>change('unit',value)} container={container} disabled={busy}/></Field></div>
        <p id="itSum" role="status" className="bg-muted rounded-lg px-3 py-2 text-sm">{validTotal?<>
          Importe total <strong>{money(qty*price)}</strong>{showCost&&cost>0&&cost<price&&<> · Beneficio {money((price-cost)*qty)}</>}
        </>:'Indica el precio y la cantidad para calcular el total.'}</p>
        {suggestion&&<p className="text-muted-foreground text-xs">{suggestion}</p>}
      </div>)}
      <InsetSeparator/>
      {group('Información adicional',<div className="space-y-3 px-5 pt-4 sm:px-6">
        {status&&<p className="text-sm">Estado <Badge variant="outline">{status}</Badge></p>}
        {text('itPlz','plazo','Plazo de entrega')}
        <Field className="gap-2"><FieldLabel htmlFor="itNote">Nota interna</FieldLabel><Textarea id="itNote" value={values.note} onChange={event=>change('note',event.target.value)} rows={2} disabled={busy}/></Field>
        <FieldSet className="gap-2"><FieldLegend>Archivos adjuntos</FieldLegend>
          <div id="itFilesBox" className="space-y-2">
            {assets.files.map((file,index)=>{
              const name=typeof file==='string'?file:file.name
              return <Item key={index} variant="outline" className="gap-2 p-2"><ItemMedia variant="icon"><FileIcon aria-hidden="true"/></ItemMedia><ItemContent><ItemTitle className="break-all">{name}</ItemTitle></ItemContent>
                <ItemActions>{typeof file==='object'&&file.data&&<Button type="button" variant="ghost" size="xs" disabled={busy} onClick={()=>download(file)}>Descargar</Button>}
                  <Button type="button" variant="ghost" size="icon-xs" aria-label={`Quitar ${name}`} disabled={busy} onClick={()=>setAssets(previous=>({...previous,files:previous.files.filter((_,position)=>position!==index)}))}><Trash2Icon/></Button></ItemActions>
              </Item>
            })}
            {pendingFiles.map((file,index)=><Item key={file.name+index} variant="outline" className="gap-2 p-2"><ItemContent><ItemTitle className="break-all">{file.name}</ItemTitle></ItemContent>
              <ItemActions><Button type="button" variant="ghost" size="icon-xs" disabled={busy} aria-label={`Quitar ${file.name}`} onClick={()=>setFiles(current=>current.filter((_,position)=>position!==index))}><Trash2Icon/></Button></ItemActions>
            </Item>)}
          </div>
          <Input ref={pendingInput} id="itAttachFiles" type="file" multiple hidden className="hidden" tabIndex={-1} aria-label="Seleccionar archivos" disabled={busy} onChange={event=>{const selected=Array.from(event.target.files||[]);event.target.value='';setFiles(current=>[...current,...selected]);}}/>
          <Button type="button" variant="outline" size="sm" className="self-start" disabled={busy} onClick={()=>pendingInput.current?.click()}><PlusIcon/> Añadir archivo</Button>
        </FieldSet>
        {origin&&<div className="space-y-2"><p className="text-muted-foreground text-xs">{origin.note}</p>
          {origin.master&&<Button type="button" variant="outline" size="sm" onClick={startReview} disabled={busy}>Revisar datos de biblioteca</Button>}
          {review&&(review.fields.length?<div className="space-y-3">
            {review.fields.map(({key,label,value},index)=><Field key={key} orientation="horizontal"><Checkbox id={`itMasterPick${index}`} checked={picks.includes(key)} disabled={busy} onCheckedChange={checked=>setPicks(current=>checked?[...current,key]:current.filter(id=>id!==key))}/>
              <FieldLabel htmlFor={`itMasterPick${index}`} className="block break-all">{label}<span className="text-muted-foreground block text-xs">{review.before[key]||'Sin dato'} → {value||'Sin dato'}</span></FieldLabel></Field>)}
            <Button type="button" variant="outline" size="sm" disabled={busy||!picks.length} onClick={applyReview}>Aplicar selección al formulario</Button>
          </div>:<p className="text-muted-foreground text-xs">No hay diferencias en los campos disponibles.</p>)}
        </div>}
        {!!actions.length&&<div className="flex flex-wrap gap-2">{actions.map(([key,label])=><Button type="button" key={key} variant="outline" size="sm" disabled={busy} onClick={()=>run(key)}>{label}</Button>)}</div>}
      </div>)}
    </RelaySheet>
    {onDelete&&<AlertDialog open={destructive} onOpenChange={confirmDelete}>
      <AlertDialogContent id="shopping-product-delete" size="sm" container={container} finalFocus={restoreDelete}>
        <AlertDialogHeader><AlertDialogMedia className={productAlert5Media}><Trash2Icon aria-hidden="true"/></AlertDialogMedia>
          <AlertDialogTitle>¿Eliminar producto?</AlertDialogTitle><AlertDialogDescription>Se eliminará «{itemName}» de esta lista. Los archivos de la biblioteca se conservan.</AlertDialogDescription></AlertDialogHeader>
        <AlertDialogFooter><AlertDialogCancel variant="ghost">Cancelar</AlertDialogCancel><AlertDialogAction variant="destructive" onClick={()=>{
          try{onDelete()}catch(cause){setError(cause instanceof Error?cause.message:'No se pudo eliminar el producto.');confirmDelete(false)}
        }}>Eliminar producto</AlertDialogAction></AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>}
  </>
}

export function ProjectShoppingForm(props: ProductDetails|CaptureProps|EditorProps|RoomFormProps|LibraryEditorProps|LibraryDestinationProps) {
  if(props.kind==='room-form')return <RoomForm {...props}/>
  if(props.kind==='library-editor')return <LibraryEditor {...props}/>
  if(props.kind==='library-destination')return <LibraryDestination {...props}/>
  if(props.kind==='product')return <ProductViewer {...props}/>
  if(props.kind==='capture')return <CaptureDialog {...props}/>
  return <Editor {...props}/>
}
