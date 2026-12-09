import {useEffect,useRef,useState} from 'react'
import {ArchiveIcon,FolderIcon,PlusIcon,Trash2Icon,XIcon} from 'lucide-react'
import {ProjectAddressFields} from './project-address-fields'
import {dialog9} from './licensed/project-dialog-9'
import {RelaySheet} from './licensed/relay-sheet'
import {Button} from './vendor/reui/button'
import {Field,FieldGroup,FieldLabel} from './vendor/reui/field'
import {Input} from './vendor/reui/input'
import {Dialog,DialogClose,DialogContent,DialogDescription,DialogFooter,DialogHeader,DialogTitle} from './vendor/reui/dialog'
import {ScrollArea} from './vendor/reui/scroll-area'
import {Select,SelectContent,SelectItem,SelectTrigger,SelectValue} from './vendor/reui/select'
import {Autocomplete,AutocompleteContent,AutocompleteEmpty,AutocompleteInput,AutocompleteItem,AutocompleteList} from './vendor/reui/autocomplete'
import {AlertDialog,AlertDialogAction,AlertDialogCancel,AlertDialogContent,AlertDialogDescription,AlertDialogFooter,AlertDialogHeader,AlertDialogMedia,AlertDialogTitle} from './vendor/reui/alert-dialog'

type Choice={value:string;label:string}
export function ProjectSelect({id,value,options,change,container}:{id:string;value:string;options:Choice[];change:(value:string)=>void;container:HTMLElement}){
 return <Select value={value} items={options} onValueChange={option=>{if(typeof option==='string')change(option)}}>
  <SelectTrigger id={id} className="w-full"><SelectValue/></SelectTrigger>
  <SelectContent alignItemWithTrigger={false} container={container}>
   {options.map(option=><SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
  </SelectContent>
 </Select>
}

export function ProjectForm({mode,draft,brands,types,clients,code,cover,onChange,onSave,onCancel,onNewClient,container}:any){
 const editing=mode==='edit',prefix=editing?'ep':'np';
 const [values,setValues]=useState(draft),name=useRef<HTMLInputElement>(null);
 const [addressBusy,setAddressBusy]=useState(false),[addressRevision,setAddressRevision]=useState(0);
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const addressKeys=['street','number','address2','city','province','cp','country'];
 useEffect(()=>{
  const viewport=window.visualViewport;
  if(!editing||!viewport)return;
  function syncViewport(){
   if(viewport&&viewport.scale===1){
    container.style.setProperty('--project-edit-height',`${viewport.height}px`);
    container.style.setProperty('--project-edit-top',`${viewport.offsetTop}px`);
    container.style.setProperty('--project-edit-width',`${viewport.width}px`);
   }
  }
  syncViewport();
  viewport.addEventListener('resize',syncViewport);
  viewport.addEventListener('scroll',syncViewport);
  return ()=>{
   viewport.removeEventListener('resize',syncViewport);
   viewport.removeEventListener('scroll',syncViewport);
   container.style.removeProperty('--project-edit-height');
   container.style.removeProperty('--project-edit-top');
   container.style.removeProperty('--project-edit-width');
  };
 },[editing,container]);
 function change(key:string,value:string){
  const address=addressKeys.includes(key);
  if(address){setAddressRevision(n=>n+1);setAddressBusy(false);}
  setValues((old:any)=>({...old,[key]:value,...(address?{placeId:''}:{})}));
  onChange(key,value);
 }
 function selectAddress(address:any){
  for(const key of [...addressKeys.filter(key=>key!=='address2'),'placeId'])onChange(key,address[key]||'');
  setValues((old:any)=>({...old,...address}));
 }
 async function submit(event:React.FormEvent){
  event.preventDefault();
  if(addressBusy||busy)return;
  setBusy(true);setError('');
  try{await onSave();}catch(e){setError(e instanceof Error?e.message:'No se pudo guardar el proyecto.');}
  finally{setBusy(false);}
 }
 const title=editing?'Editar proyecto':'Nuevo proyecto';
 const states=[...new Set(['En progreso','En revisión','Entregado',...(draft.status?[draft.status]:[])])];
 const typeOptions=[...new Set<string>([...types,...(draft.type?[draft.type]:[])])];
 const fields=<FieldGroup className={editing?undefined:dialog9.fields}>
       {!editing&&brands.length>1&&<Field><FieldLabel htmlFor="np-series">Serie</FieldLabel><ProjectSelect id="np-series" value={values.brand} options={brands.map((brand:any)=>({value:brand.key,label:brand.name}))} change={value=>change('brand',value)} container={container}/></Field>}
       <div className={editing?"grid grid-cols-[minmax(0,1fr)_5.5rem] gap-3":"grid gap-3 sm:grid-cols-[minmax(0,1fr)_8rem]"}>
        <Field><FieldLabel htmlFor={prefix+'-name'}>Nombre del proyecto</FieldLabel><Input ref={name} id={prefix+'-name'} value={values.name} onChange={event=>change('name',event.currentTarget.value)} autoComplete="off" maxLength={200} required/></Field>
        <Field><FieldLabel htmlFor={prefix+'-code'}>PR</FieldLabel><Input id={prefix+'-code'} value={editing?code:brands.find((b:any)=>b.key===values.brand)?.code||''} readOnly/></Field>
       </div>
       {editing&&<Field><FieldLabel htmlFor="ep-status">Estado</FieldLabel><ProjectSelect id="ep-status" value={values.status} options={states.map(value=>({value,label:value}))} change={value=>change('status',value)} container={container}/></Field>}
       <Field><FieldLabel htmlFor={prefix+'-client'}>Cliente</FieldLabel><div className="flex min-w-0 items-center gap-2">
        <Autocomplete items={clients} value={values.client} onValueChange={value=>change('client',value)}>
         <AutocompleteInput id={prefix+'-client'} className="min-w-0 grow" placeholder="Buscar cliente" autoComplete="off"/>
         <AutocompleteContent container={container}><AutocompleteEmpty>No hay clientes que coincidan</AutocompleteEmpty><AutocompleteList>{(client:string)=><AutocompleteItem key={client} value={client}>{client}</AutocompleteItem>}</AutocompleteList></AutocompleteContent>
        </Autocomplete>
        <Button type="button" variant="outline" size="icon" aria-label="Crear cliente nuevo" onClick={onNewClient}><PlusIcon aria-hidden="true"/></Button>
       </div></Field>
       <ProjectAddressFields prefix={prefix} values={values} onChange={change} onSelect={selectAddress} onBusy={setAddressBusy} cancelRevision={addressRevision}/>
       <Field><FieldLabel htmlFor={prefix+'-type'}>Tipo de proyecto</FieldLabel><ProjectSelect id={prefix+'-type'} value={values.type||''} options={[{value:'',label:'Seleccionar tipo'},...typeOptions.map(value=>({value,label:value}))]} change={value=>change('type',value)} container={container}/></Field>
       {editing&&<Field><FieldLabel htmlFor="ep-tags">Etiquetas</FieldLabel><Input id="ep-tags" value={values.tags} onChange={event=>change('tags',event.currentTarget.value)} placeholder="Reforma, vivienda…"/></Field>}
       {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
 </FieldGroup>;
 if(editing)return <RelaySheet container={container} title={title} formId="edit-project-form" onClose={onCancel} onSubmit={submit}
  className="project-edit-panel" busy={busy} disabled={!values.name.trim()||addressBusy} fullScreenMobile finalFocus={false}>
  {fields}
 </RelaySheet>;
 return <Dialog open onOpenChange={(open,details)=>{if(!open)details.cancel();}}>
  <DialogContent container={container} data-project-form={mode} className={dialog9.content} initialFocus={name} finalFocus={false} showCloseButton={false}>
   <DialogClose render={<Button type="button" variant="ghost" size="icon-sm" className={dialog9.close+' z-10'} aria-label="Cerrar edición" disabled={busy}/>} onClick={onCancel}><XIcon aria-hidden="true"/></DialogClose>
   <DialogTitle className="sr-only">{title}</DialogTitle>
   <DialogDescription className="sr-only">Datos, cliente y ubicación del proyecto.</DialogDescription>
   <div className="grid min-h-0 flex-col">
    <ScrollArea className={dialog9.scroll}>
     <div className="p-5 pb-0">
      <div className="relative flex min-h-24 items-center gap-3 overflow-hidden rounded-lg border bg-muted p-4 pe-14">
       {cover&&<img src={cover} alt="" className="absolute inset-0 size-full object-cover opacity-25"/>}
       <FolderIcon className="relative size-5 shrink-0" aria-hidden="true"/>
       <span className="relative text-base font-semibold">{title}</span>
      </div>
     </div>
     <form id="dialog-9-project-form" className={dialog9.form} onSubmit={submit} autoComplete="on">
      {fields}
     </form>
    </ScrollArea>
   </div>
   <DialogFooter className={dialog9.footer}>
    <DialogClose render={<Button type="button" variant="outline" disabled={busy}/>} onClick={onCancel}>Cancelar</DialogClose>
    <Button type="submit" form="dialog-9-project-form" disabled={!values.name.trim()||addressBusy||busy}><PlusIcon aria-hidden="true"/>{busy?'Guardando…':'Crear proyecto'}</Button>
   </DialogFooter>
  </DialogContent>
 </Dialog>;
}

type ManagementProps={
 mode:'appearance'|'duplicate'|'archive'|'delete';
 project:{num:string;name:string};draft:any;brands:Choice[];palette:string[];
 onCancel:()=>void;onSave:(values:any)=>Promise<void>;preparePhoto:(file:File)=>Promise<string>;container:HTMLElement;
}
const identity=(project:ManagementProps['project'])=>[project.num,project.name].filter(Boolean).join(' · ');
export function ProjectManagement(props:ManagementProps){
 const {mode,project,onCancel,onSave,container}=props;
 const [values,setValues]=useState(props.draft);
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const [photosBusy,setPhotosBusy]=useState(false);
 const change=(patch:any)=>setValues((prior:any)=>({...prior,...patch}));
 const run=async()=>{
  if(busy||photosBusy)return;
  setBusy(true);setError('');
  try{await onSave(values);}catch(e){setError(e instanceof Error?e.message:'No se pudo completar la operación.');}
  finally{setBusy(false);}
 };
 const close=(open:boolean,details:{cancel:()=>void})=>{if(!open){details.cancel();if(!busy&&!photosBusy)onCancel();}};
 if(mode==='archive'||mode==='delete'){
  const archive=mode==='archive';
  const title=archive?'Archivar proyecto':'Eliminar proyecto';
  const action=archive?'Archivar proyecto':'Eliminar';
  const message=archive?'El proyecto dejará de aparecer entre los proyectos activos. Podrás recuperarlo posteriormente desde Proyectos archivados.':'El proyecto se moverá a la Papelera y podrás recuperarlo desde allí.';
  return <AlertDialog open onOpenChange={close}>
   <AlertDialogContent container={container} size={archive?'default':'sm'} finalFocus={false}>
    <AlertDialogHeader>
     <AlertDialogMedia className={archive?undefined:'bg-destructive/10 text-destructive dark:bg-destructive/20 dark:text-destructive'}>{archive?<ArchiveIcon aria-hidden="true"/>:<Trash2Icon aria-hidden="true"/>}</AlertDialogMedia>
     <AlertDialogTitle>{title}</AlertDialogTitle>
     <AlertDialogDescription><strong className="block wrap-anywhere text-foreground">{identity(project)}</strong>{message}</AlertDialogDescription>
    </AlertDialogHeader>
    {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
    <AlertDialogFooter><AlertDialogCancel variant={archive?'outline':'ghost'} disabled={busy}>Cancelar</AlertDialogCancel><AlertDialogAction variant={archive?'default':'destructive'} disabled={busy} onClick={run}>{busy?'Procesando…':action}</AlertDialogAction></AlertDialogFooter>
   </AlertDialogContent>
  </AlertDialog>
 }
 const appearance=mode==='appearance',title=appearance?'Personalizar proyecto':'Duplicar proyecto';
 const photos=Array.isArray(values.folderPhotos)?values.folderPhotos:[];
 const color=/^#[0-9a-f]{6}$/i.test(values.color||'')?values.color:'#F5F2EC';
 async function addPhotos(files:File[]){
  if(!files.length)return;
  if(files.length>3-photos.length){setError('Puedes añadir hasta 3 fotos.');return;}
  setPhotosBusy(true);setError('');
  try{change({folderPhotos:[...photos,...await Promise.all(files.map(props.preparePhoto))]});}
  catch(e){setError(e instanceof Error?e.message:'No se pudo preparar la imagen.');}
  finally{setPhotosBusy(false);}
 }
 return <Dialog open onOpenChange={close}>
  <DialogContent container={container} showCloseButton={false} finalFocus={false}>
   <DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription>{identity(project)}</DialogDescription></DialogHeader>
   <div className="-mx-4 px-4 no-scrollbar max-h-[70vh] overflow-y-auto">
    <form id="project-management-form" onSubmit={event=>{event.preventDefault();void run();}}>
     <FieldGroup>
      {appearance?<>
       <div aria-label="Vista previa del proyecto" className="relative flex aspect-[4/3] items-center justify-center overflow-hidden rounded-lg border" style={{backgroundColor:color}}>
        {photos[0]?<img src={photos[0]} alt="" className="size-full object-cover"/>:values.icon?<span className="text-3xl">{values.icon}</span>:<FolderIcon aria-hidden="true" className="size-8 text-foreground/65"/>}
       </div>
       <Field><FieldLabel>Color de la carpeta</FieldLabel><div className="flex flex-wrap gap-2">{props.palette.map(swatch=><Button key={swatch} type="button" variant="outline" size="icon-sm" aria-label={'Color '+swatch} aria-pressed={color.toLowerCase()===swatch.toLowerCase()} onClick={()=>change({color:swatch})}><span className="size-4 rounded-full border" style={{backgroundColor:swatch}} aria-hidden="true"/></Button>)}</div></Field>
       <div className="grid grid-cols-2 gap-3">
        <Field><FieldLabel htmlFor="project-color">Otro color</FieldLabel><Input id="project-color" type="color" value={color} onChange={event=>change({color:event.currentTarget.value})}/></Field>
        <Field><FieldLabel htmlFor="project-color-code">Código de color</FieldLabel><Input id="project-color-code" maxLength={7} placeholder="#F5F2EC" value={values.color||''} onChange={event=>change({color:event.currentTarget.value})}/></Field>
       </div>
       <Button type="button" variant="outline" onClick={()=>change({color:null})}>Usar beige suave</Button>
       <Field><FieldLabel htmlFor="project-photos">Fotos de la carpeta</FieldLabel>
        <Input id="project-photos" type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={photosBusy||photos.length>=3} onChange={event=>{const files=Array.from(event.currentTarget.files||[]);event.currentTarget.value='';void addPhotos(files);}}/>
        {photos.length>0&&<div className="grid grid-cols-3 gap-2">{photos.map((photo:string,index:number)=><div key={index} className="relative"><img src={photo} alt={'Foto '+(index+1)} className="aspect-square w-full rounded-md border object-cover"/><Button type="button" variant="outline" size="icon-xs" className="absolute right-1 top-1" aria-label={'Quitar foto '+(index+1)} disabled={photosBusy} onClick={()=>change({folderPhotos:photos.filter((_:string,i:number)=>i!==index)})}><XIcon aria-hidden="true"/></Button></div>)}</div>}
       </Field>
      </>:<>
       <Field><FieldLabel htmlFor="project-copy-name">Nombre del nuevo proyecto</FieldLabel><Input id="project-copy-name" required maxLength={200} value={values.name} onChange={event=>change({name:event.currentTarget.value})}/></Field>
       <Field><FieldLabel htmlFor="project-copy-brand">Serie</FieldLabel><ProjectSelect id="project-copy-brand" value={values.brand} options={props.brands} change={brand=>change({brand})} container={container}/></Field>
       <p className="text-muted-foreground text-sm">Se copian las tareas, listas de compra, estancias, color y etiquetas. Los documentos contables, cobros y pagos permanecen en el original.</p>
      </>}
      {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
     </FieldGroup>
    </form>
   </div>
   <DialogFooter><DialogClose render={<Button variant="outline" type="button" disabled={busy||photosBusy}/>}>Cancelar</DialogClose><Button form="project-management-form" type="submit" disabled={busy||photosBusy||appearance&&Boolean(values.color)&&!/^#?[0-9a-f]{6}$/i.test(values.color)}>{busy?'Guardando…':appearance?'Guardar cambios':'Duplicar proyecto'}</Button></DialogFooter>
  </DialogContent>
 </Dialog>;
}
