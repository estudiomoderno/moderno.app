import {lazy,Suspense,useCallback,useRef,useState,type ReactNode} from 'react';
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {ArrowDownIcon,ArrowUpIcon,EllipsisIcon,FileTextIcon,NotebookPenIcon,PanelLeftIcon,PencilIcon,PlusIcon} from 'lucide-react';
import {Toaster} from 'sonner';
import {NotesSidebar} from '../licensed/project-notes/sidebar/pattern';
import {Button} from '../vendor/reui/button';
import {Dialog,DialogContent,DialogDescription,DialogFooter,DialogHeader,DialogTitle} from '../vendor/reui/dialog';
import {DropdownMenu,DropdownMenuContent,DropdownMenuItem,DropdownMenuTrigger} from '../vendor/reui/dropdown-menu';
import {Empty,EmptyHeader,EmptyMedia,EmptyTitle} from '../vendor/reui/empty-nova';
import {Input} from '../vendor/reui/input';
import {Select,SelectContent,SelectItem,SelectTrigger,SelectValue} from '../vendor/reui/select';
import {Textarea} from '../vendor/reui/textarea';
import type {CanvasPage,DocumentPage,Notebook,NotePage,NotesConnection,NotesValue,Status} from './types';

const RichText=lazy(()=>import('../licensed/project-notes/rich/rich-text-editor').then(module=>({default:module.RichTextEditor})));
const Board=lazy(()=>import('./board'));
Object.assign(window,{EXCALIDRAW_ASSET_PATH:'/brand/project-notes/assets/'});
const colors={'Gris':'#71717a','Rojo':'#e11d48','Naranja':'#ea580c','Amarillo':'#ca8a04','Verde':'#16a34a','Azul':'#2563eb','Violeta':'#7c3aed'};
type Editing={type:'notebook';id?:string;label:string;color:string}|{type:'page';id?:string;book:string;label:string;kind:NotePage['type']};
type FrameState={value:NotesValue;readOnly:boolean;status:Status;dark:boolean;generation:number};

function Choice({value,options,label,change}:{value:string;options:{value:string;label:string}[];label:string;change:(value:string)=>void}){
 return <Select value={value} items={options} onValueChange={next=>{if(next!=null)change(String(next));}}>
  <SelectTrigger aria-label={label} className="w-full"><SelectValue/></SelectTrigger>
  <SelectContent>{options.map(option=><SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent>
 </Select>;
}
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
 const [sidebar,setSidebar]=useState(false);
 const [dialog,setDialog]=useState<Editing|null>(null);
 const [error,setError]=useState('');
 const [switching,setSwitching]=useState(false);
 const latest=useRef(state.value);latest.current=state.value;
 const selected=findPage(state.value,selection)?.page;
 const legacySelected=selection==='legacy';
 const legacy=state.status.legacy;
 const readOnly=state.readOnly;
 const message=(legacySelected&&error===legacy.error?'':error)||state.status.error||(readOnly?'El formato guardado se conserva en solo lectura.':'');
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
  if(id===selection){setSidebar(false);return;}
  if(switching)return;
  setSwitching(true);setError('');
  try{
   registry.current?.();
   if(legacySelected&&legacy.dirty&&!legacy.readOnly&&!(await config.saveLegacy()))throw Error('Espera a que se guarde la nota anterior.');
   if(!readOnly&&!(await config.save()))throw Error('Los cuadernos todavía no se han guardado.');
   if(config.valid()){setSelection(id);config.select(id);setSidebar(false);}
  }catch(reason){setError(reason instanceof Error?reason.message:'No se pudieron guardar los cambios.');}
  finally{setSwitching(false);}
 }
 const save=()=>void config.save().catch(reason=>setError(reason.message));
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
   else target.pages.push({id,label,type:'canvas',content:{elements:[],files:[]}});
  });
  setDialog(null);
  if(dialog.type==='page'&&!dialog.id)void changePage(id);
 }
 function bookMenu(id:string){
  if(readOnly)return null;
  const index=state.value.books.findIndex(book=>book.id===id),book=state.value.books[index];
  return <ItemMenu label={'Acciones del cuaderno '+book.label}>
   <DropdownMenuItem onClick={()=>editPage(book)}><PlusIcon/> Nueva página</DropdownMenuItem>
   <DropdownMenuItem onClick={()=>editNotebook(book)}><PencilIcon/> Renombrar o cambiar color</DropdownMenuItem>
   <DropdownMenuItem disabled={index===0} onClick={()=>update(value=>reorder(value.books,index,-1))}><ArrowUpIcon/> Subir cuaderno</DropdownMenuItem>
   <DropdownMenuItem disabled={index===state.value.books.length-1} onClick={()=>update(value=>reorder(value.books,index,1))}><ArrowDownIcon/> Bajar cuaderno</DropdownMenuItem>
  </ItemMenu>;
 }
 function pageMenu(id:string){
  if(readOnly)return null;
  const found=findPage(state.value,id);if(!found)return null;
  const {book,page}=found,index=book.pages.indexOf(page);
  function move(delta:number){update(value=>{const current=findPage(value,id);if(current)reorder(current.book.pages,current.book.pages.indexOf(current.page),delta);});}
  return <ItemMenu label={'Acciones de '+page.label}>
   <DropdownMenuItem onClick={()=>editPage(book,page)}><PencilIcon/> Renombrar o mover</DropdownMenuItem>
   <DropdownMenuItem disabled={index===0} onClick={()=>move(-1)}><ArrowUpIcon/> Subir página</DropdownMenuItem>
   <DropdownMenuItem disabled={index===book.pages.length-1} onClick={()=>move(1)}><ArrowDownIcon/> Bajar página</DropdownMenuItem>
  </ItemMenu>;
 }
 const sections=state.value.books.map(book=>({id:book.id,label:book.label,color:book.color,
  items:book.pages.map(page=>({id:page.id,label:page.label,type:page.type,isActive:page.id===selection}))}));
 const heading=<div className="flex items-center justify-between gap-2 px-1 pb-1">
  <span className="flex min-w-0 items-center gap-2 text-sm font-medium"><NotebookPenIcon className="size-4 shrink-0" aria-hidden="true"/> Cuadernos</span>
  <div className="flex items-center gap-1">
   {!readOnly&&<Button type="button" size="icon-sm" variant="ghost" onClick={()=>editNotebook()} aria-label="Nuevo cuaderno"><PlusIcon aria-hidden="true"/></Button>}
   <Button type="button" size="icon-sm" variant="ghost" className="md:hidden" onClick={()=>setSidebar(false)} aria-label="Cerrar cuadernos"><PanelLeftIcon aria-hidden="true"/></Button>
  </div>
 </div>;
 const legacyLink=<Button type="button" variant={legacySelected?'secondary':'ghost'} className="mx-2 justify-start" onClick={()=>void changePage('legacy')} aria-current={legacySelected?'page':undefined}><FileTextIcon aria-hidden="true"/> Notas anteriores</Button>;
 return <>
  <NotesSidebar sections={sections} open={sidebar} header={heading} legacy={legacyLink} onSelect={id=>void changePage(id)} bookActions={bookMenu} pageActions={pageMenu}>
   <div className="flex min-h-0 flex-1 flex-col overflow-hidden" aria-label="Notas del proyecto">
    <div className="flex shrink-0 items-center gap-2 border-b px-3 py-1 md:hidden">
     <Button type="button" size="sm" variant="ghost" onClick={()=>setSidebar(true)}><PanelLeftIcon aria-hidden="true"/> Cuadernos</Button>
    </div>
    {message&&<p role="alert" className="text-destructive px-3 py-2 text-sm">{message}</p>}
    {legacySelected ? <section className="flex min-h-0 flex-1 flex-col gap-3 p-4">
     <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-sm font-semibold">Notas anteriores</h2>
      <Button type="button" size="sm" disabled={legacy.busy||!legacy.dirty||legacy.readOnly} onClick={()=>{setError('');void config.saveLegacy().catch(reason=>setError(reason.message));}}>Guardar notas</Button></div>
     <Textarea className="min-h-[10rem] flex-1 resize-none text-base leading-relaxed" aria-label="Notas internas del proyecto" value={legacy.value} readOnly={legacy.busy||legacy.readOnly} onChange={event=>config.editLegacy(event.target.value)} placeholder="Escribe tus notas…"/>
     <p role={legacy.error?'alert':'status'} className={legacy.error?'text-destructive text-sm':'text-muted-foreground text-sm'}>{legacy.readOnly?'Se conserva el contenido original en solo lectura.':legacy.error||legacy.status||(legacy.dirty?'Cambios sin guardar':'Sin cambios pendientes')}</p>
    </section> : selected ? <Suspense fallback={<p role="status" className="p-4 text-sm">Cargando editor…</p>}>
     {selected.type==='document'?<RichText key={selected.id+':'+state.generation} title={selected.label} content={selected.content} status={status}
       save={save} readOnly={readOnly} upload={config.upload} load={config.load} onSave={content=>update(value=>{const page=findPage(value,selected.id)?.page;if(page?.type==='document')(page as DocumentPage).content=content;})}/>
       :<Board key={selected.id+':'+state.generation} title={selected.label} content={selected.content} dark={state.dark} readOnly={readOnly} capture={capture}
        save={save} load={config.load} onChange={content=>update(value=>{const page=findPage(value,selected.id)?.page;if(page?.type==='canvas')(page as CanvasPage).content=content;})}/>}
     {selected.type==='canvas'&&<p role="status" className="text-muted-foreground shrink-0 border-t px-3 py-1 text-xs">{{saved:'Guardado',pending:'Cambios pendientes',saving:'Guardando…',error:'Error de guardado'}[status]}</p>}
    </Suspense> : <Empty className="m-4"><EmptyHeader><EmptyMedia variant="icon"><NotebookPenIcon aria-hidden="true"/></EmptyMedia><EmptyTitle>Selecciona una página</EmptyTitle></EmptyHeader></Empty>}
   </div>
  </NotesSidebar>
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
