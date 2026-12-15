import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { ArrowRightIcon, DownloadIcon, FolderIcon, GripIcon, PlusIcon, PrinterIcon, UsersIcon } from 'lucide-react';
import { Button } from './vendor/reui/button';
import { Spinner } from './vendor/reui/spinner';
import { ShoppingCategoryGrid, ShoppingCategoryTile, categoryImage } from './licensed/shopping-categories/layout';

type Room = {id:string; index:number; name:string; icon:string; images:string[]; count:number};
type Kind = 'estancia' | 'pav' | 'otra';
type Group = {kind:Kind; label:string; addLabel:string; rooms:Room[]};
type MoveEvent = KeyboardEvent<HTMLButtonElement> | PointerEvent<HTMLButtonElement>;
type LoadImage = (image:HTMLImageElement, source:string) => Promise<void>;

function itemCount(count:number){return `${count.toLocaleString('es-ES')} producto${count===1?'':'s'}`;}

function ListCoverImage({source,visible,load,onResult}:{source:string;visible:boolean;load:LoadImage;onResult:(ok:boolean)=>void}){
 const image = useRef<HTMLImageElement>(null);
 const lastResult = useRef(onResult);
 lastResult.current=onResult;
 useEffect(()=>{
  const element=image.current;
  if(!element)return;
  let active=true;
  const finish=(ok:boolean)=>{if(active)lastResult.current(ok);};
  Promise.resolve().then(()=>{if(active)return load(element,source);}).then(()=>finish(true),()=>finish(false));
  return ()=>{active=false;};
 },[load,source]);
 return <span hidden={!visible} className="relative min-w-0 overflow-hidden">
  <img ref={image} alt="" decoding="async" draggable={false} className={categoryImage}/>
 </span>;
}

function ListCover({room,loadImage}:{room:Room;loadImage:LoadImage}){
 const cover=useRef<HTMLDivElement>(null);
 const [near, setNear]=useState(false);
 const [results,setResults]=useState<Record<string,boolean>>({});

 useEffect(()=>{
  if(!room.images.length||near||!cover.current)return;
  if(typeof IntersectionObserver!=='function'){setNear(true);return;}
  const observer=new IntersectionObserver(entries=>{
   if(entries.some(entry=>entry.isIntersecting)){observer.disconnect();setNear(true);}
  },{rootMargin:'180px'});
  observer.observe(cover.current);
  return ()=>observer.disconnect();
 },[near,room.images.length]);

 const selected=near ? room.images.filter(image=>results[image]!==false).slice(0,5) : [];
 const visible=selected.filter(image=>results[image]===true);
 const pending=selected.length>visible.length;
 const layout=visible.length===5
  ? 'grid-cols-6 grid-rows-2 [&>span:not([hidden]):nth-child(-n+3)]:col-span-2 [&>span:not([hidden]):nth-child(n+4)]:col-span-3'
  : visible.length>=2 ? 'grid-cols-2' : 'grid-cols-1';

 return <div ref={cover} className="dl-mosaic absolute inset-0" aria-busy={pending||undefined} data-shopping-image-state={pending?'loading':visible.length?'ready':'fallback'}>
  <div className={`absolute inset-0 grid auto-rows-fr gap-1 ${layout}`}>
   {selected.map(source=><ListCoverImage key={source} source={source} load={loadImage} visible={results[source]===true}
    onResult={ok=>setResults(previous=>({...previous,[source]:ok}))}/>)}
  </div>
  {pending ? <div className="text-muted-foreground absolute bottom-2 right-2 grid size-8 place-items-center rounded-full bg-background/90" role="status" aria-label="Cargando imágenes"><Spinner/></div> : null}
  {visible.length===0&&!pending ? <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-muted-foreground" aria-hidden="true">
   {room.icon?<span className="block [&>svg]:size-8" dangerouslySetInnerHTML={{__html:room.icon}}/>:<FolderIcon className="size-8"/>}
   <span className="text-xs font-medium tabular-nums">{itemCount(room.count)}</span>
  </div> : null}
 </div>;
}

export function ShoppingListIndex({groups,canMove,collaboration,onOpen,onCreate,onExport,onPrint,onCollaborate,onMove,loadImage}:{
 groups:Group[];canMove:boolean;collaboration:boolean;onOpen:(index:number)=>void;onCreate:(kind:Kind)=>void;
 onExport:()=>void;onPrint:()=>void;onCollaborate?:()=>void;onMove:(event:MoveEvent,index:number)=>void;loadImage:LoadImage;
}){
 const collaborationLabel=collaboration?'Desactivar colaboración con cliente':'Colaborar con cliente';
 return <section data-shopping-list-index className="@container flex w-full flex-col gap-6 text-foreground">
  <header className="shopping-list-header flex flex-wrap items-center justify-between gap-3">
   <h2 className="text-xl font-semibold tracking-tight">Listas de compra</h2>
   <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Acciones de listas de compra">
    <Button variant="outline" size="icon-sm" data-shopping-action="export" aria-label="Descargar" title="Descargar" onClick={onExport}><DownloadIcon aria-hidden="true"/></Button>
    <Button variant="outline" size="icon-sm" data-shopping-action="print" aria-label="Imprimir" title="Imprimir" onClick={onPrint}><PrinterIcon aria-hidden="true"/></Button>
    {onCollaborate&&<Button variant={collaboration?'secondary':'outline'} size="icon-sm" data-shopping-action="collaborate" aria-label={collaborationLabel} title={collaborationLabel} aria-pressed={collaboration} onClick={onCollaborate}><UsersIcon aria-hidden="true"/></Button>}
    <Button size="sm" data-shopping-action="create" onClick={()=>onCreate('estancia')}><PlusIcon aria-hidden="true"/>Nueva lista</Button>
   </div>
  </header>
  {groups.map(group=><section key={group.kind} className="flex flex-col gap-3">
   {group.kind!=='estancia'&&<div className="flex flex-wrap items-center justify-between gap-2">
    <h3 className="text-base font-semibold">{group.label}</h3>
    <Button size="sm" variant="outline" onClick={()=>onCreate(group.kind)}><PlusIcon aria-hidden="true"/>{group.addLabel}</Button>
   </div>}
   <ShoppingCategoryGrid label={group.label}>
    {group.rooms.map(room=><ShoppingCategoryTile key={room.id} name={room.name} index={room.index} count={itemCount(room.count)} cover={<ListCover room={room} loadImage={loadImage}/>} actions={<>
     <Button type="button" variant="ghost" aria-label={`Abrir ${room.name}`} className="group/open absolute inset-0 z-10 size-full rounded-md hover:bg-transparent!" onClick={()=>onOpen(room.index)}>
      <span className="pointer-events-none absolute top-1/3 left-1/2 inline-flex -translate-x-1/2 translate-y-2 items-center gap-1.5 rounded-md bg-primary px-3 py-2 text-primary-foreground opacity-0 transition-[opacity,transform] duration-300 ease-out group-focus-visible/open:translate-y-0 group-focus-visible/open:opacity-100 group-hover/tile:translate-y-0 group-hover/tile:opacity-100 motion-reduce:transition-none">Abrir lista<ArrowRightIcon className="size-4" aria-hidden="true"/></span>
     </Button>
     {canMove&&<Button type="button" variant="outline" size="icon-sm" className="shopping-room-grip absolute top-2 right-2 z-20 touch-none cursor-grab transition-colors active:cursor-grabbing" aria-label={`Mover ${room.name}`} title="Arrastra para ordenar; también puedes usar las flechas del teclado" onPointerDown={event=>onMove(event,room.index)} onKeyDown={event=>onMove(event,room.index)}><GripIcon aria-hidden="true"/></Button>}
    </>}/>)}
   </ShoppingCategoryGrid>
  </section>)}
  {groups.every(group=>!group.rooms.length)&&<p className="text-sm text-muted-foreground">Aún no hay listas de compra.</p>}
 </section>;
}
