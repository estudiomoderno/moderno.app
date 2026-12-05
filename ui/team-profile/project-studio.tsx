import { useState } from 'react';
import { Button } from './vendor/reui/button';
import { ButtonGroup } from './vendor/reui/button-group';
import { Input } from './vendor/reui/input';
import { Textarea } from './vendor/reui/textarea';
import { ScrollArea } from './vendor/reui/scroll-area';
import { Separator } from './vendor/reui/separator';
import { Tabs, TabsList, TabsTrigger } from './vendor/reui/tabs';
import { Checkbox } from './vendor/reui/checkbox';
import { Tooltip, TooltipTrigger, TooltipContent } from './vendor/reui/tooltip';
import { MapIcon, FilesIcon, ShoppingCartIcon, WalletIcon, ListChecksIcon, CalendarIcon, HardHatIcon, NotebookPenIcon, StickyNoteIcon, MessagesSquareIcon, PresentationIcon, UsersIcon, PanelLeftIcon, UploadIcon, XIcon, EyeIcon, DownloadIcon } from 'lucide-react';

const icons:any = {planos:MapIcon,archivos:FilesIcon,listas:ShoppingCartIcon,fin:WalletIcon,tareas:ListChecksIcon,calobra:CalendarIcon,obra:HardHatIcon,diario:NotebookPenIcon,notas:StickyNoteIcon,conversaciones:MessagesSquareIcon,pres:PresentationIcon,cliente:UsersIcon};

function Action({label,children,container,tooltipSide,...props}:any){
 return <Tooltip><TooltipTrigger render={<Button type="button" size="icon-sm" variant="ghost" aria-label={label} {...props}/>}>{children}</TooltipTrigger><TooltipContent container={container} side={tooltipSide}>{label}</TooltipContent></Tooltip>;
}

export function ProjectStudioControls(p:any){
 const [query,setQuery]=useState('');
 if(p.kind==='dock'){
  const items=p.groups.flatMap((g:any)=>g.items);
  const move=(event:any)=>{
   if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(event.key))return;
   const current=items.findIndex((i:any)=>i.key===event.target.dataset.section);
   if(current<0)return;event.preventDefault();
   const next=event.key==='Home'?0:event.key==='End'?items.length-1:(current+(['ArrowLeft','ArrowUp'].includes(event.key)?-1:1)+items.length)%items.length;
   p.onKeyboardSection(items[next].key);
  };
  return <div className="studio-dock bg-background text-foreground flex items-center gap-1" role="tablist" aria-label="Secciones del proyecto" onKeyDown={move}>
   {p.groups.map((group:any,index:number)=><div className="flex items-center gap-1" key={group.label}>
    {index>0&&<Separator orientation="vertical" className="h-10"/>}
    <ButtonGroup orientation="vertical" aria-label={group.label}>
     {group.items.map((item:any)=>{const Icon=icons[item.key];return <Action key={item.key} label={item.label} container={p.container} role="tab" data-section={item.key} id={'project-tab-'+item.key} aria-selected={p.section===item.key} aria-controls="project-tab-panel" tabIndex={p.section===item.key||!items.some((i:any)=>i.key===p.section)&&item===items[0]?0:-1} variant={p.section===item.key?'secondary':'ghost'} onClick={()=>p.onSection(item.key)}><Icon/></Action>;})}
    </ButtonGroup>
   </div>)}
  </div>;
 }
 if(p.kind==='shopping-toolbar')return <Tabs value={p.mode} onValueChange={p.onMode}><TabsList aria-label="Vista de compras"><TabsTrigger value="list">Lista completa</TabsTrigger><TabsTrigger value="plan">Con plano</TabsTrigger></TabsList></Tabs>;
 if(p.kind==='resources'){
  if(!p.open)return <Action label="Abrir recursos" container={p.container} tooltipSide="right" data-resource-toggle="" aria-expanded={false} onClick={()=>p.onResources(true)}><PanelLeftIcon/></Action>;
  const visibility=p.visibility;
  const visible=visibility?.open;
  const matches=p.plans.filter((item:any)=>item.name.toLocaleLowerCase().includes(query.toLocaleLowerCase()));
  return <section aria-label="Recursos" className="flex h-full min-h-0 flex-col gap-3 bg-background text-foreground">
   <div className="flex items-center justify-between gap-2"><h2 className="text-sm font-semibold">Recursos</h2><Action label="Cerrar recursos" container={p.container} data-resource-toggle="" aria-expanded={true} onClick={()=>p.onResources(false)}><XIcon/></Action></div>
   {!visible&&<Input type="search" value={query} onChange={event=>setQuery(event.target.value)} placeholder="Buscar plano" aria-label="Buscar plano"/>}
   <ScrollArea className="min-h-0 flex-1">
    {visible?<PlanVisibility visibility={visibility}/>:<div className="flex flex-col gap-1">
   {matches.map((item:any)=><Button key={item.key} type="button" variant={p.selected===item.key?'secondary':'ghost'} size="sm" className="justify-start" aria-current={p.selected===item.key?'true':undefined} title={item.name} disabled={!item.available} onClick={()=>p.onSelect(item.key)}><MapIcon/><span className="truncate">{item.name}</span></Button>)}
   {!p.plans.length&&<p className="text-muted-foreground text-sm">Todavía no hay planos.</p>}
   {p.plans.length>0&&!matches.length&&<p className="text-muted-foreground text-sm">No hay coincidencias.</p>}
    </div>}
   </ScrollArea>
   <Separator/>
   <div className="flex flex-col gap-1">
    {visibility&&<Button type="button" size="sm" variant={visible?'secondary':'ghost'} aria-expanded={!!visible} onClick={visibility.toggle}><EyeIcon/>Visibilidad del plano</Button>}
    {p.library!==undefined&&<Button type="button" size="sm" variant="ghost" onClick={()=>p.onLibrary(!p.library)}>{p.library?<MapIcon/>:<FilesIcon/>}{p.library?'Volver al plano':'Gestionar archivos'}</Button>}
    <Button type="button" variant="outline" size="sm" onClick={p.onUpload}><UploadIcon/>Subir plano</Button>
    <Button type="button" variant="ghost" size="sm" onClick={()=>p.onSection('archivos')}><FilesIcon/>Documentos del proyecto</Button>
   </div>
  </section>;
 }
 if(p.kind==='error')return <div className="flex flex-col items-center justify-center gap-4 p-6 text-foreground"><p role="alert" className="text-sm">{p.message}</p><Button type="button" size="sm" variant="outline" onClick={p.onRetry}>Reintentar</Button></div>;
 if(p.kind==='empty')return <div className="flex min-h-64 flex-col items-center justify-center gap-4 text-foreground"><MapIcon className="size-8 text-muted-foreground"/><div className="text-center"><h2 className="text-sm font-semibold">{p.hasPlans?'Selecciona un plano':'Tu espacio de trabajo'}</h2><p className="text-sm text-muted-foreground">{p.hasPlans?'Abre un plano desde Recursos.':'Sube el primer plano para empezar.'}</p></div><Button type="button" size="sm" onClick={p.hasPlans?p.onResources:p.onUpload}>{p.hasPlans?'Elegir plano':'Subir plano'}</Button></div>;
 if(p.kind==='notes')return <section className="studio-notes flex flex-col gap-4 text-foreground" aria-label="Notas del proyecto"><div className="flex items-center justify-between gap-3"><div className="flex flex-col gap-1"><h2 className="text-sm font-semibold">Notas</h2><p className="text-xs text-muted-foreground">Notas internas del proyecto. No se comparten con el cliente.</p></div><Button type="button" size="sm" disabled={p.busy||!p.dirty||p.readOnly} onClick={p.onSave}>{p.busy?'Guardando…':'Guardar notas'}</Button></div><Textarea aria-label="Notas internas del proyecto" value={p.value} onChange={event=>p.onChange(event.target.value)} readOnly={p.busy||p.readOnly} placeholder="Escribe tus notas…" className="min-h-96 text-base leading-relaxed"/><p role={p.error?'alert':'status'} className="text-sm text-muted-foreground">{p.readOnly?'Se conserva el contenido original. Este formato todavía no se puede editar aquí.':p.error||p.status||(p.dirty?'Cambios sin guardar':'Sin cambios pendientes')}</p></section>;
 return null;
}

function PlanVisibility({visibility:p}:any){
 return <div className="flex flex-col gap-4">
  {p.available?<>
   <label className="flex items-center gap-2 text-sm"><Checkbox checked={p.base} onCheckedChange={(value)=>p.onVisible('base',value)}/>Documento base</label>
   {p.annotationsAvailable&&<label className="flex items-center gap-2 text-sm"><Checkbox checked={p.annotations} onCheckedChange={(value)=>p.onVisible('annotations',value)}/>Anotaciones de Moderno.app</label>}
   {p.layers?.length>0&&<div className="flex flex-col gap-2"><h3 className="text-xs text-muted-foreground">Capas del DXF · solo consulta</h3>{p.layers.map((layer:any)=><span className="text-sm" key={layer.name}>{layer.name}</span>)}</div>}
   <p className="text-xs text-muted-foreground">Ocultar solo cambia la vista. No elimina el archivo ni sus anotaciones.</p>
   <Button type="button" size="sm" variant="outline" onClick={p.onDownload}><DownloadIcon/>Descargar original</Button>
  </>:<p className="text-sm text-muted-foreground">Abre un plano para ver sus opciones.</p>}
 </div>;
}
