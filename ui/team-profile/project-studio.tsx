import { useState } from 'react';
import { Button } from './vendor/reui/button';
import { ButtonGroup } from './vendor/reui/button-group';
import { Input } from './vendor/reui/input';
import { Textarea } from './vendor/reui/textarea';
import { ScrollArea } from './vendor/reui/scroll-area';
import { Separator } from './vendor/reui/separator';
import { Tabs, TabsList, TabsTrigger } from './vendor/reui/tabs';
import { Checkbox } from './vendor/reui/checkbox';
import { Tooltip, TooltipTrigger, TooltipContent } from './calendar-ui/tooltip';
import { MapIcon, FilesIcon, ShoppingCartIcon, WalletIcon, ListChecksIcon, CalendarIcon, HardHatIcon, NotebookPenIcon, StickyNoteIcon, MessagesSquareIcon, PresentationIcon, UsersIcon, PanelLeftIcon, UploadIcon, XIcon, LayoutDashboardIcon, WrenchIcon, EyeIcon, DownloadIcon } from 'lucide-react';

const icons:any = {planos:MapIcon,archivos:FilesIcon,listas:ShoppingCartIcon,fin:WalletIcon,tareas:ListChecksIcon,calobra:CalendarIcon,obra:HardHatIcon,diario:NotebookPenIcon,notas:StickyNoteIcon,conversaciones:MessagesSquareIcon,pres:PresentationIcon,cliente:UsersIcon};

function Action({label,children,container,...props}:any){
 return <Tooltip><TooltipTrigger render={<Button type="button" size="icon-sm" variant="ghost" aria-label={label} {...props}/>}>{children}</TooltipTrigger><TooltipContent container={container}>{label}</TooltipContent></Tooltip>;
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
 if(p.kind==='header')return <div className="flex items-center gap-1"><Action label="Resumen del proyecto" container={p.container} onClick={()=>p.onSection('proyecto')}><LayoutDashboardIcon/></Action>{p.utilities&&<Action label="Utilidades" container={p.container} onClick={()=>p.onSection('utilidades')}><WrenchIcon/></Action>}</div>;
 if(p.kind==='toolbar')return <div className="studio-toolbar flex flex-wrap items-center gap-2 text-foreground">
  {p.canvas&&<Action label={p.resources?'Cerrar recursos':'Abrir recursos'} container={p.container} aria-expanded={p.resources} onClick={p.onResources}><PanelLeftIcon/></Action>}
  {p.shopping&&<Tabs value={p.mode} onValueChange={p.onMode}><TabsList aria-label="Vista de compras"><TabsTrigger value="list">Lista completa</TabsTrigger><TabsTrigger value="plan">Con plano</TabsTrigger></TabsList></Tabs>}
  {!p.shopping&&<span className="text-sm font-medium">Planos</span>}
  {p.canvas&&<div className="ml-auto flex items-center gap-1"><Action label="Visibilidad del plano" container={p.container} aria-expanded={p.visibility} onClick={p.onVisibility}><EyeIcon/></Action><Action label="Gestionar archivos y revisiones" container={p.container} onClick={p.onLibrary}><FilesIcon/></Action><Action label="Subir plano" container={p.container} onClick={p.onUpload}><UploadIcon/></Action></div>}
 </div>;
 if(p.kind==='resources')return <div className="flex h-full min-h-0 flex-col gap-3 bg-background text-foreground">
  <div className="flex items-center justify-between gap-2"><h2 className="text-sm font-semibold">Recursos</h2><Action label="Cerrar recursos" container={p.container} onClick={p.onClose}><XIcon/></Action></div>
  <Input type="search" value={query} onChange={event=>setQuery(event.target.value)} placeholder="Buscar plano" aria-label="Buscar plano"/>
  <ScrollArea className="min-h-0 flex-1"><div className="flex flex-col gap-1">
   {p.plans.filter((item:any)=>item.name.toLocaleLowerCase().includes(query.toLocaleLowerCase())).map((item:any)=><Button key={item.key} type="button" variant={p.selected===item.key?'secondary':'ghost'} size="sm" className="justify-start" aria-current={p.selected===item.key?'true':undefined} title={item.name} disabled={!item.available} onClick={()=>p.onSelect(item.key)}><MapIcon/><span className="truncate">{item.name}</span></Button>)}
   {!p.plans.length&&<p className="text-muted-foreground text-sm">Todavía no hay planos.</p>}
   {p.plans.length>0&&!p.plans.some((item:any)=>item.name.toLocaleLowerCase().includes(query.toLocaleLowerCase()))&&<p className="text-muted-foreground text-sm">No hay coincidencias.</p>}
  </div></ScrollArea>
  <Separator/><Button type="button" variant="outline" size="sm" onClick={p.onUpload}><UploadIcon/>Subir plano</Button><Button type="button" variant="ghost" size="sm" onClick={()=>p.onSection('archivos')}><FilesIcon/>Documentos del proyecto</Button>
 </div>;
 if(p.kind==='error')return <div className="flex flex-col items-center justify-center gap-4 p-6 text-foreground"><p role="alert" className="text-sm">{p.message}</p><Button type="button" size="sm" variant="outline" onClick={p.onRetry}>Reintentar</Button></div>;
 if(p.kind==='empty')return <div className="flex min-h-64 flex-col items-center justify-center gap-4 text-foreground"><MapIcon className="size-8 text-muted-foreground"/><div className="text-center"><h2 className="text-sm font-semibold">{p.hasPlans?'Selecciona un plano':'Tu espacio de trabajo'}</h2><p className="text-sm text-muted-foreground">{p.hasPlans?'Abre un plano desde Recursos.':'Sube el primer plano para empezar.'}</p></div><Button type="button" size="sm" onClick={p.hasPlans?p.onResources:p.onUpload}>{p.hasPlans?'Elegir plano':'Subir plano'}</Button></div>;
 if(p.kind==='visibility')return <div className="flex flex-col gap-4 bg-background text-foreground"><div className="flex items-center justify-between"><h2 className="text-sm font-semibold">Visibilidad</h2><Action label="Cerrar visibilidad" container={p.container} onClick={p.onClose}><XIcon/></Action></div>{p.available?<><label className="flex items-center gap-2 text-sm"><Checkbox checked={p.base} onCheckedChange={(value)=>p.onVisible('base',value)}/>Documento base</label>{p.annotationsAvailable&&<label className="flex items-center gap-2 text-sm"><Checkbox checked={p.annotations} onCheckedChange={(value)=>p.onVisible('annotations',value)}/>Anotaciones de Moderno.app</label>}{p.layers?.length>0&&<div className="flex flex-col gap-2"><h3 className="text-xs text-muted-foreground">Capas del DXF · solo consulta</h3>{p.layers.map((layer:any)=><span className="text-sm" key={layer.name}>{layer.name}</span>)}</div>}<p className="text-xs text-muted-foreground">Ocultar solo cambia la vista. No elimina el archivo ni sus anotaciones.</p><Button type="button" size="sm" variant="outline" onClick={p.onDownload}><DownloadIcon/>Descargar original</Button></>:<p className="text-sm text-muted-foreground">Abre un plano para ver sus opciones.</p>}</div>;
 if(p.kind==='notes')return <section className="studio-notes flex flex-col gap-4 text-foreground" aria-label="Notas del proyecto"><div className="flex items-center justify-between gap-3"><div className="flex flex-col gap-1"><h2 className="text-sm font-semibold">Notas</h2><p className="text-xs text-muted-foreground">Notas internas del proyecto. No se comparten con el cliente.</p></div><Button type="button" size="sm" disabled={p.busy||!p.dirty||p.readOnly} onClick={p.onSave}>{p.busy?'Guardando…':'Guardar notas'}</Button></div><Textarea aria-label="Notas internas del proyecto" value={p.value} onChange={event=>p.onChange(event.target.value)} readOnly={p.busy||p.readOnly} placeholder="Escribe tus notas…" className="min-h-96 text-base leading-relaxed"/><p role={p.error?'alert':'status'} className="text-sm text-muted-foreground">{p.readOnly?'Se conserva el contenido original. Este formato todavía no se puede editar aquí.':p.error||p.status||(p.dirty?'Cambios sin guardar':'Sin cambios pendientes')}</p></section>;
 return null;
}
