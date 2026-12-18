import {lazy,Suspense,useCallback,useRef,useState,type ReactNode} from 'react';
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {ArrowDownIcon,ArrowUpIcon,CopyIcon,DownloadIcon,EllipsisIcon,FileTextIcon,NotebookPenIcon,PanelLeftIcon,PencilIcon,PlusIcon,Trash2Icon} from 'lucide-react';
import {Toaster} from 'sonner';
import {NotebookTree} from './notebook-tree';
import {Button} from '../vendor/reui/button';
import {AlertDialog,AlertDialogContent,AlertDialogDescription,AlertDialogFooter,AlertDialogHeader,AlertDialogTitle} from '../vendor/reui/alert-dialog';
import {Dialog,DialogContent,DialogDescription,DialogFooter,DialogHeader,DialogTitle} from '../vendor/reui/dialog';
import {DropdownMenu,DropdownMenuContent,DropdownMenuItem,DropdownMenuTrigger} from '../vendor/reui/dropdown-menu';
import {Empty,EmptyHeader,EmptyMedia,EmptyTitle} from '../vendor/reui/empty-nova';
import {Input} from '../vendor/reui/input';
import {Textarea} from '../vendor/reui/textarea';
import {Choice} from './notes-choice';
import {SaveFailureAlert} from '../save-failure-alert';
import type {CanvasPage,DocumentPage,Notebook,NotePage,NotesConnection,NotesValue,Status} from './types';

const RichText=lazy(()=>import('../licensed/project-notes/rich/rich-text-editor').then(module=>({default:module.RichTextEditor})));
const Board=lazy(()=>import('./board'));
Object.assign(window,{EXCALIDRAW_ASSET_PATH:'/brand/project-notes/assets/'});
const colors={'Gris':'#71717a','Rojo':'#e11d48','Naranja':'#ea580c','Amarillo':'#ca8a04','Verde':'#16a34a','Azul':'#2563eb','Violeta':'#7c3aed'};
type Editing={type:'notebook';id?:string;label:string;color:string}|{type:'page';id?:string;book:string;label:string;kind:NotePage['type']};
type Deleting={type:'notebook'|'page';id:string;label:string};
type FrameState={value:NotesValue;readOnly:boolean;status:Status;dark:boolean;generation:number};

function ItemMenu({label,children}:{label:string;children:ReactNode}){
 return <DropdownMenu>
  <DropdownMenuTrigger render={<Button type="button" variant="ghost" size="icon-xs" aria-label={label}/>}><EllipsisIcon aria-hidden="true"/></DropdownMenuTrigger>
  <DropdownMenuContent align="end" className="w-44">{children}</DropdownMenuContent>
 </DropdownMenu>;
}
function reorder<T>(items:T[],index:number,delta:number){
 const next=index+delta;if(next<0||next>=items.length)return;
 const [item]=items.splice(index,1);items.splice(next,0,item);
}
function findPage(value:NotesValue,id:string){
 for(const book of value.books){const page=book.pages.find(page=>page.id===id);if(page)return {book,page};}
 return null;
}
function Workspace({config,state,onValue,registry}:{config:NotesConnection;state:FrameState;onValue:(value:NotesValue)=>void;registry:{current:(()=>void)|null}}){
 const [selection,setSelection]=useState(config.selection);
 const [sidebar,setSidebar]=useState(()=>matchMedia('(min-width: 48rem)').matches);
 const [dialog,setDialog]=useState<Editing|null>(null);
 const [deleting,setDeleting]=useState<Deleting|null>(null);
 const [error,setError]=useState('');
 const [switching,setSwitching]=useState(false);
 const [exporting,setExporting]=useState(false);
 const latest=useRef(state.value);latest.current=state.value;
 const selected=findPage(state.value,selection)?.page;
 const legacySelected=selection==='legacy';
 const legacy=state.status.legacy;
 const readOnly=state.readOnly;
 const saveError=state.status.error||(legacySelected&&legacy.error)||'';
 const message=(legacySelected&&error===legacy.error?'':error)||
  (state.status.recovery?'Hay un borrador de otra versión del cuaderno. Descárgalo para conservar ambas versiones.':'')||
  (readOnly?'El formato guardado se conserva en solo lectura.':'');
 const capture=useCallback((callback:(()=>void)|null)=>{registry.current=callback;},[registry]);
 const status=state.status.error?'error':state.status.busy?'saving':state.status.dirty?'pending':'saved';
 function update(mutate:(next:NotesValue)=>void){
  if(readOnly||!config.valid())return;
  const next=structuredClone(latest.current);mutate(next);
  if(JSON.stringify(next)===JSON.stringify(latest.current))return;
  latest.current=next;
  onValue(next);config.change(next);
 }
 async function changePage(id:string){
  const narrow=!matchMedia('(min-width: 48rem)').matches;
  if(id===selection){if(narrow)setSidebar(false);return;}
  if(switching)return;
  setSwitching(true);setError('');
  try{
   registry.current?.();
   if(legacySelected&&legacy.dirty&&!legacy.readOnly&&!(await config.saveLegacy()))throw Error('Espera a que se guarde la nota anterior.');
   if(!readOnly&&!(await config.save()))throw Error('Los cuadernos todavía no se han guardado.');
   if(config.valid()){setSelection(id);config.select(id);if(narrow)setSidebar(false);}
  }catch(reason){setError(reason instanceof Error?reason.message:'No se pudieron guardar los cambios.');}
  finally{setSwitching(false);}
 }
 const save=()=>{
  setError('');
  void config.save().catch(reason=>setError(reason.message));
 };
 function editNotebook(book?:Notebook){
  setDialog({type:'notebook',id:book?.id,label:book?.label||'',color:book?.color||colors.Gris});
 }
 function editPage(book:Notebook,page?:NotePage){
  setDialog({type:'page',id:page?.id,book:book.id,label:page?.label||'',kind:page?.type||'document'});
 }
 function submit(){
  if(!dialog?.label.trim())return;
  const label=dialog.label.trim(),id=dialog.id??crypto.randomUUID();
  if(dialog.type==='notebook')update(value=>{
   const book=value.books.find(book=>book.id===id);
   if(book){book.label=label;book.color=dialog.color;}else value.books.push({id,label,color:dialog.color,pages:[]});
  });
  else update(value=>{
   const target=value.books.find(book=>book.id===dialog.book);
   if(!target)return;
   const current=findPage(value,id);
   if(current){
    current.page.label=label;
    if(current.book!==target){current.book.pages.splice(current.book.pages.indexOf(current.page),1);target.pages.push(current.page);}
   }else if(dialog.kind==='document')target.pages.push({id,label,type:'document',content:{type:'doc',content:[{type:'paragraph'}]}});
   else target.pages.push({id,label,type:'canvas',content:{elements:[],files:[]},paper:{format:'portrait',pattern:'grid'}});
  });
  setDialog(null);
  if(dialog.type==='page'&&!dialog.id)void changePage(id);
 }
 function duplicatePage(id:string){
  registry.current?.();
  const newId=crypto.randomUUID();
  update(value=>{
   const found=findPage(value,id);if(!found)return;
   const copy=structuredClone(found.page);copy.id=newId;copy.label=copy.label+' (copia)';
   found.book.pages.splice(found.book.pages.indexOf(found.page)+1,0,copy);
  });
 }
 function remove(){
  if(!deleting)return;
  registry.current?.();
  const selectedWillBeRemoved=deleting.type==='page'?selection===deleting.id:
   latest.current.books.find(book=>book.id===deleting.id)?.pages.some(page=>page.id===selection);
  update(value=>{
   if(deleting.type==='notebook')value.books=value.books.filter(book=>book.id!==deleting.id);
   else{const found=findPage(value,deleting.id);if(found)found.book.pages=found.book.pages.filter(page=>page.id!==deleting.id);}
  });
  setDeleting(null);
  if(selectedWillBeRemoved){const next=latest.current.books.flatMap(book=>book.pages)[0]?.id||'legacy';setSelection(next);config.select(next);}
 }
 async function exportPages(pages:NotePage[],name:string,format:'png'|'pdf'){
  if(exporting)return;
  setExporting(true);setError('');registry.current?.();
  const latestPages=pages.map(page=>findPage(latest.current,page.id)?.page||page);
  try{const module=await import('./note-export');await module.exportNotes(latestPages,name,format,config.load,state.dark);}
  catch(reason){setError(reason instanceof Error?reason.message:'No se pudieron exportar las notas.');}
  finally{setExporting(false);}
 }
 function bookMenu(id:string){
  const index=state.value.books.findIndex(book=>book.id===id),book=state.value.books[index];
  return <ItemMenu label={'Acciones del cuaderno '+book.label}>
   {!readOnly&&<>
    <DropdownMenuItem onClick={()=>editPage(book)}><PlusIcon/> Nueva página</DropdownMenuItem>
    <DropdownMenuItem onClick={()=>editNotebook(book)}><PencilIcon/> Renombrar o cambiar color</DropdownMenuItem>
    <DropdownMenuItem disabled={index===0} onClick={()=>update(value=>reorder(value.books,index,-1))}><ArrowUpIcon/> Subir cuaderno</DropdownMenuItem>
    <DropdownMenuItem disabled={index===state.value.books.length-1} onClick={()=>update(value=>reorder(value.books,index,1))}><ArrowDownIcon/> Bajar cuaderno</DropdownMenuItem>
   </>}
   <DropdownMenuItem disabled={!book.pages.length||exporting} onClick={()=>void exportPages(book.pages,book.label,'pdf')}><DownloadIcon/> Exportar cuaderno en PDF</DropdownMenuItem>
   {!readOnly&&<DropdownMenuItem variant="destructive" onClick={()=>setDeleting({type:'notebook',id,label:book.label})}><Trash2Icon/> Eliminar cuaderno</DropdownMenuItem>}
  </ItemMenu>;
 }
 function pageMenu(id:string){
  const found=findPage(state.value,id);if(!found)return null;
  const {book,page}=found,index=book.pages.indexOf(page);
  function move(delta:number){update(value=>{const current=findPage(value,id);if(current)reorder(current.book.pages,current.book.pages.indexOf(current.page),delta);});}
  return <ItemMenu label={'Acciones de '+page.label}>
   {!readOnly&&<>
    <DropdownMenuItem onClick={()=>editPage(book,page)}><PencilIcon/> Renombrar o mover</DropdownMenuItem>
    <DropdownMenuItem onClick={()=>duplicatePage(id)}><CopyIcon/> Duplicar página</DropdownMenuItem>
    <DropdownMenuItem disabled={index===0} onClick={()=>move(-1)}><ArrowUpIcon/> Subir página</DropdownMenuItem>
    <DropdownMenuItem disabled={index===book.pages.length-1} onClick={()=>move(1)}><ArrowDownIcon/> Bajar página</DropdownMenuItem>
   </>}
   <DropdownMenuItem disabled={exporting} onClick={()=>void exportPages([page],page.label,'png')}><DownloadIcon/> Exportar como imagen</DropdownMenuItem>
   <DropdownMenuItem disabled={exporting} onClick={()=>void exportPages([page],page.label,'pdf')}><DownloadIcon/> Exportar en PDF</DropdownMenuItem>
   {!readOnly&&<DropdownMenuItem variant="destructive" onClick={()=>setDeleting({type:'page',id,label:page.label})}><Trash2Icon/> Eliminar página</DropdownMenuItem>}
  </ItemMenu>;
 }
 const heading=<div className="flex items-center justify-between gap-2 px-1 pb-1">
  <span className="flex min-w-0 items-center gap-2 text-sm font-medium"><NotebookPenIcon className="size-4 shrink-0" aria-hidden="true"/> Cuadernos</span>
  <div className="flex items-center gap-1">
   {!readOnly&&<Button type="button" size="icon-sm" variant="ghost" onClick={()=>editNotebook()} aria-label="Nuevo cuaderno"><PlusIcon aria-hidden="true"/></Button>}
   <Button type="button" size="icon-sm" variant="ghost" onClick={()=>setSidebar(false)} aria-label="Cerrar cuadernos"><PanelLeftIcon aria-hidden="true"/></Button>
  </div>
 </div>;
 const legacyLink=<Button type="button" variant={legacySelected?'secondary':'ghost'} className="mx-2 justify-start" onClick={()=>void changePage('legacy')} aria-current={legacySelected?'page':undefined}><FileTextIcon aria-hidden="true"/> Notas anteriores</Button>;
 return <>
  <NotebookTree books={state.value.books} selection={selection} open={sidebar} header={heading} legacy={legacyLink} onSelect={id=>void changePage(id)} bookActions={bookMenu} pageActions={pageMenu}>
   <div className="flex min-h-0 flex-1 flex-col overflow-hidden" aria-label="Notas del proyecto">
    {!sidebar&&<div className="flex shrink-0 items-center gap-2 border-b px-2 py-1">
     <Button type="button" size="sm" variant="ghost" onClick={()=>setSidebar(true)}><PanelLeftIcon aria-hidden="true"/> Cuadernos</Button>
    </div>}
    {saveError&&<div className="shrink-0 p-2"><SaveFailureAlert detail={saveError}
     retrying={state.status.busy||Boolean(legacySelected&&legacy.busy)}
     retry={state.status.error?save:()=>void config.saveLegacy().catch(()=>{})}/></div>}
    {message&&message!==saveError&&<div className="flex shrink-0 items-center gap-2 px-2 py-1 text-sm"><p role="alert" className="text-destructive">{message}</p>
     {state.status.recovery&&<Button type="button" size="sm" variant="outline" onClick={()=>void import('./note-export').then(module=>module.downloadNote(new Blob([state.status.recovery!],{type:'text/plain'}),'borrador-notas.txt'))}>Descargar borrador</Button>}</div>}
    {legacySelected ? <section data-project-notes-legacy className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4">
     <h2 className="text-sm font-semibold">Notas anteriores</h2>
     <Textarea className="min-h-[10rem] flex-1 resize-none text-base leading-relaxed" aria-label="Notas internas del proyecto" value={legacy.value} readOnly={legacy.readOnly} onChange={event=>config.editLegacy(event.target.value)} placeholder="Escribe tus notas…"/>
     {legacy.readOnly&&<p className="text-muted-foreground text-sm">Se conserva el contenido original en solo lectura.</p>}
    </section> : selected ? <Suspense fallback={<p role="status" className="p-4 text-sm">Cargando editor…</p>}>
     {selected.type==='document'?<RichText key={selected.id+':'+state.generation} title={selected.label} content={selected.content} status={status}
       save={save} readOnly={readOnly} upload={config.upload} load={config.load} onSave={content=>update(value=>{const page=findPage(value,selected.id)?.page;if(page?.type==='document')(page as DocumentPage).content=content;})}/>
       :<Board key={selected.id+':'+state.generation} page={selected} config={config} dark={state.dark} readOnly={readOnly} capture={capture}
        onChange={content=>update(value=>{const page=findPage(value,selected.id)?.page;if(page?.type==='canvas')page.content=content;})}
        onPaper={paper=>update(value=>{const page=findPage(value,selected.id)?.page;if(page?.type==='canvas')page.paper=paper;})}
        onPreview={preview=>update(value=>{const page=findPage(value,selected.id)?.page;if(page?.type==='canvas')page.preview=preview;})}/>}
    </Suspense> : <Empty className="m-4"><EmptyHeader><EmptyMedia variant="icon"><NotebookPenIcon aria-hidden="true"/></EmptyMedia><EmptyTitle>Selecciona una página</EmptyTitle></EmptyHeader></Empty>}
   </div>
  </NotebookTree>
  <AlertDialog open={Boolean(deleting)} onOpenChange={open=>{if(!open)setDeleting(null);}}>
   {deleting&&<AlertDialogContent>
    <AlertDialogHeader><AlertDialogTitle>{deleting.type==='page'?'Eliminar página':'Eliminar cuaderno'}</AlertDialogTitle>
     <AlertDialogDescription>¿Quieres eliminar «{deleting.label}»{deleting.type==='notebook'?' y todas sus páginas':''}?</AlertDialogDescription></AlertDialogHeader>
    <AlertDialogFooter><Button type="button" variant="outline" onClick={()=>setDeleting(null)}>Cancelar</Button><Button type="button" variant="destructive" onClick={remove}>Eliminar</Button></AlertDialogFooter>
   </AlertDialogContent>}
  </AlertDialog>
  <Dialog open={!!dialog} onOpenChange={open=>{if(!open)setDialog(null);}}>
   {dialog&&<DialogContent>
    <DialogHeader><DialogTitle>{dialog.type==='notebook'?(dialog.id?'Editar cuaderno':'Nuevo cuaderno'):(dialog.id?'Editar página':'Nueva página')}</DialogTitle>
     <DialogDescription>Organiza las notas del proyecto.</DialogDescription></DialogHeader>
    <form className="flex flex-col gap-3" onSubmit={event=>{event.preventDefault();submit();}}>
     <label className="flex flex-col gap-1 text-sm">Nombre<Input value={dialog.label} maxLength={160} required autoFocus onChange={event=>setDialog({...dialog,label:event.target.value})}/></label>
     {dialog.type==='notebook'?<Choice label="Color del cuaderno" value={dialog.color} options={Object.entries(colors).map(([label,value])=>({label,value}))} change={color=>setDialog({...dialog,color})}/>
      :<><Choice label="Cuaderno de la página" value={dialog.book} options={state.value.books.map(book=>({label:book.label,value:book.id}))} change={book=>setDialog({...dialog,book})}/>
       {!dialog.id&&<Choice label="Tipo de página" value={dialog.kind} options={[{label:'Documento',value:'document'},{label:'Lienzo',value:'canvas'}]} change={kind=>setDialog({...dialog,kind:kind as NotePage['type']})}/>}</>}
     <DialogFooter><Button type="button" variant="outline" onClick={()=>setDialog(null)}>Cancelar</Button><Button type="submit" disabled={!dialog.label.trim()}>Guardar</Button></DialogFooter>
    </form>
   </DialogContent>}
  </Dialog>
  <Toaster position="bottom-right"/>
 </>;
}

function connect(config:NotesConnection){
 const target=document.getElementById('notes-root');if(!target)throw Error('No se encontró el espacio de Notas.');
 const root=createRoot(target),registry={current:null as (()=>void)|null};
 let state:FrameState={value:config.value,readOnly:config.readOnly,status:{busy:false,dirty:false,legacy:config.legacy},dark:false,generation:0};
 function paint(){root.render(<Workspace config={config} state={state} onValue={value=>{state={...state,value};paint();}} registry={registry}/>);}
 flushSync(paint);
 return {capture:()=>registry.current?.(),status:(status:Status)=>{state={...state,status};paint();},
  theme:(dark:boolean)=>{document.documentElement.classList.toggle('dark',dark);state={...state,dark};paint();},
  replace:(value:NotesValue,readOnly:boolean)=>{state={...state,value,readOnly,generation:state.generation+1};paint();}};
}
Object.assign(window,{ModernoNotesFrame:{connect}});
