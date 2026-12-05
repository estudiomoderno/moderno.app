import { Button } from './vendor/reui/button';
import { ButtonGroup } from './vendor/reui/button-group';
import { Textarea } from './vendor/reui/textarea';
import { Separator } from './vendor/reui/separator';
import { Tabs, TabsList, TabsTrigger } from './vendor/reui/tabs';
import { Tooltip, TooltipTrigger, TooltipContent } from './vendor/reui/tooltip';
import { MapIcon, FilesIcon, ShoppingCartIcon, WalletIcon, ListChecksIcon, CalendarIcon, HardHatIcon, NotebookPenIcon, StickyNoteIcon, MessagesSquareIcon, PresentationIcon, UsersIcon, UploadIcon } from 'lucide-react';

const icons:any = {planos:MapIcon,archivos:FilesIcon,listas:ShoppingCartIcon,fin:WalletIcon,tareas:ListChecksIcon,calobra:CalendarIcon,obra:HardHatIcon,diario:NotebookPenIcon,notas:StickyNoteIcon,conversaciones:MessagesSquareIcon,pres:PresentationIcon,cliente:UsersIcon};

function Action({label,children,container,...props}:any){
 return <Tooltip><TooltipTrigger render={<Button type="button" size="icon-sm" variant="ghost" aria-label={label} {...props}/>}>{children}</TooltipTrigger><TooltipContent container={container}>{label}</TooltipContent></Tooltip>;
}

export function ProjectStudioControls(p:any){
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
 if(p.kind==='error')return <div className="flex flex-col items-center justify-center gap-4 p-6 text-foreground"><p role="alert" className="text-sm">{p.message}</p><Button type="button" size="sm" variant="outline" onClick={p.onRetry}>Reintentar</Button></div>;
 if(p.kind==='empty')return <div className="flex min-h-64 flex-col items-center justify-center gap-4 text-foreground"><MapIcon className="size-8 text-muted-foreground"/><div className="text-center"><h2 className="text-sm font-semibold">Tu espacio de trabajo</h2><p className="text-sm text-muted-foreground">Sube el primer plano para empezar.</p></div><Button type="button" size="sm" onClick={p.onUpload}>Subir plano</Button></div>;
 if(p.kind==='notes')return <section className="studio-notes flex flex-col gap-4 text-foreground" aria-label="Notas del proyecto"><div className="flex items-center justify-between gap-3"><div className="flex flex-col gap-1"><h2 className="text-sm font-semibold">Notas</h2><p className="text-xs text-muted-foreground">Notas internas del proyecto. No se comparten con el cliente.</p></div><Button type="button" size="sm" disabled={p.busy||!p.dirty||p.readOnly} onClick={p.onSave}>{p.busy?'Guardando…':'Guardar notas'}</Button></div><Textarea aria-label="Notas internas del proyecto" value={p.value} onChange={event=>p.onChange(event.target.value)} readOnly={p.busy||p.readOnly} placeholder="Escribe tus notas…" className="min-h-96 text-base leading-relaxed"/><p role={p.error?'alert':'status'} className="text-sm text-muted-foreground">{p.readOnly?'Se conserva el contenido original. Este formato todavía no se puede editar aquí.':p.error||p.status||(p.dirty?'Cambios sin guardar':'Sin cambios pendientes')}</p></section>;
 return null;
}
