import { ProjectPlanSidebar, ProjectPlanDock } from "./project-plan-sidebar";
import { Pattern as ProjectPlansEmpty } from "./project-plans-empty";
import { createPortal } from 'react-dom';
import { Button } from './vendor/reui/button';
import { ButtonGroup, ButtonGroupText } from './vendor/reui/button-group';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './vendor/reui/card';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from './vendor/reui/empty-nova';
import { ProjectShopping } from './project-shopping';
import { ProjectTaskList } from './project-task-list';
import { Page as ProjectTaskBoard } from './licensed/project-task-board/page';
import { ProjectTaskDetail } from './project-task-detail';
import { ProjectTaskPlanLayer, ProjectTaskPlacement } from './project-task-plan-layer';
import { ProjectDiary } from './project-diary';
import { ProjectFiles } from './project-files';
import { ProjectFinanceSummary } from './finance-insights';
import { Textarea } from './vendor/reui/textarea';
import { Separator } from './vendor/reui/separator';
import { Tabs, TabsList, TabsTrigger } from './vendor/reui/tabs';
import { Tooltip, TooltipTrigger, TooltipContent } from './vendor/reui/tooltip';
import { ArrowLeftIcon, ArrowRightIcon, MapIcon, MaximizeIcon, MinusIcon, PlusIcon, FilesIcon, ShoppingCartIcon, WalletIcon, ListChecksIcon, CalendarIcon, HardHatIcon, NotebookPenIcon, StickyNoteIcon, MessagesSquareIcon, PresentationIcon, UsersIcon } from 'lucide-react';

const icons:any = {planos:MapIcon,archivos:FilesIcon,listas:ShoppingCartIcon,fin:WalletIcon,tareas:ListChecksIcon,calobra:CalendarIcon,obra:HardHatIcon,diario:NotebookPenIcon,notas:StickyNoteIcon,conversaciones:MessagesSquareIcon,pres:PresentationIcon,cliente:UsersIcon};

function Action({label,children,container,...props}:any){
 return <Tooltip><TooltipTrigger render={<Button type="button" size="icon-sm" variant="ghost" aria-label={label} {...props}/>}>{children}</TooltipTrigger><TooltipContent container={container}>{label}</TooltipContent></Tooltip>;
}

function PlanNavigation({page,pages,zoom,onPage,onZoom,onFit,zoomTarget}:{
 page:number;pages:number;zoom:number;onPage:(page:number)=>void;onZoom:(step:number)=>void;onFit:()=>void;zoomTarget?:HTMLElement|null;
}){
 const zoomControls=(
  <ButtonGroup aria-label="Zoom del plano" className={zoomTarget?"w-full *:min-w-0 *:flex-[1_1_25%]":undefined}>
   <Button type="button" variant="outline" size="icon" aria-label="Alejar" title="Alejar" disabled={zoom<=.25} onClick={()=>onZoom(-.25)}><MinusIcon aria-hidden="true"/></Button>
   <ButtonGroupText className={zoomTarget?"justify-center":"w-16 justify-center"} aria-live="polite">{Math.round(zoom*100)}%</ButtonGroupText>
   <Button type="button" variant="outline" size="icon" aria-label="Acercar" title="Acercar" disabled={zoom>=4} onClick={()=>onZoom(.25)}><PlusIcon aria-hidden="true"/></Button>
   <Button type="button" variant="outline" size="icon" aria-label="Ajustar" title="Ajustar" onClick={onFit}><MaximizeIcon aria-hidden="true"/></Button>
  </ButtonGroup>
 );
 return <div className="flex flex-wrap items-center gap-2">
  {pages>1&&<ButtonGroup aria-label="Páginas del plano">
   <Button type="button" variant="outline" size="icon-sm" aria-label="Página anterior" title="Página anterior" disabled={page<=1} onClick={()=>onPage(page-1)}><ArrowLeftIcon aria-hidden="true"/></Button>
   <ButtonGroupText className="whitespace-nowrap" aria-live="polite">{page} de {pages}</ButtonGroupText>
   <Button type="button" variant="outline" size="icon-sm" aria-label="Página siguiente" title="Página siguiente" disabled={page>=pages} onClick={()=>onPage(page+1)}><ArrowRightIcon aria-hidden="true"/></Button>
  </ButtonGroup>}
  {zoomTarget?createPortal(zoomControls,zoomTarget):zoomControls}
 </div>;
}

export function ProjectStudioControls(p:any){
 if(p.kind==='plan-navigation')return <PlanNavigation {...p}/>;
 if(p.kind==='project-shopping')return <ProjectShopping {...p}/>;
 if(p.kind==='task-list')return <ProjectTaskList {...p}/>;
 if(p.kind==='task-board')return <ProjectTaskBoard {...p}/>;
 if(p.kind==='task-detail')return <ProjectTaskDetail {...p}/>;
 if(p.kind==='task-plan-layer')return <ProjectTaskPlanLayer {...p}/>;
 if(p.kind==='task-placement')return <ProjectTaskPlacement {...p}/>;
 if(p.kind==='diary')return <ProjectDiary {...p}/>;
 if(p.kind==='files')return <ProjectFiles {...p}/>;
 if(p.kind==='finance-summary')return <ProjectFinanceSummary {...p}/>;
 if(p.kind==='work-toolbar')return <Tabs value={p.mode} onValueChange={p.onMode}><TabsList aria-label="Vista de obra"><TabsTrigger value="phases">Seguimiento de fases</TabsTrigger><TabsTrigger value="gantt">Cronograma</TabsTrigger></TabsList></Tabs>;
 if(p.kind==='tasks-toolbar')return <Tabs value={p.mode} onValueChange={p.onMode}><TabsList aria-label="Vista de tareas"><TabsTrigger value="board">Tablero</TabsTrigger><TabsTrigger value="list">Lista</TabsTrigger></TabsList></Tabs>;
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
 if(p.kind==='error')return <div className="flex flex-col items-center justify-center gap-4 p-6 text-foreground"><p role="alert" className="text-sm">{p.message}</p><Button type="button" size="sm" variant="outline" onClick={p.onRetry}>Reintentar</Button></div>;
 if(p.kind==='plan-sidebar')return <ProjectPlanSidebar {...p}/>;
 if(p.kind==='plan-dock')return <ProjectPlanDock {...p}/>;
 if(p.kind==='plans-empty')return <ProjectPlansEmpty onUpload={p.onUpload}/>;
 if(p.kind==='empty')return <div className="flex items-center justify-center p-4">
  <Card className="w-full max-w-md">
   <CardHeader><CardTitle>Planos del proyecto</CardTitle><CardDescription>PDF, imágenes y planos CAD compatibles.</CardDescription></CardHeader>
   <CardContent><Empty>
    <EmptyHeader><EmptyMedia variant="icon"><MapIcon aria-hidden="true"/></EmptyMedia><EmptyTitle>Sin planos</EmptyTitle><EmptyDescription>Sube el primer plano para empezar.</EmptyDescription></EmptyHeader>
    <EmptyContent><Button size="sm" onClick={p.onUpload}>Subir plano</Button></EmptyContent>
   </Empty></CardContent>
  </Card>
 </div>;
 if(p.kind==='notes')return <section className="studio-notes flex flex-col gap-4 text-foreground" aria-label="Notas del proyecto"><div className="flex items-center justify-between gap-3"><div className="flex flex-col gap-1"><h2 className="text-sm font-semibold">Notas</h2><p className="text-xs text-muted-foreground">Notas internas del proyecto. No se comparten con el cliente.</p></div><Button type="button" size="sm" disabled={p.busy||!p.dirty||p.readOnly} onClick={p.onSave}>{p.busy?'Guardando…':'Guardar notas'}</Button></div><Textarea aria-label="Notas internas del proyecto" value={p.value} onChange={event=>p.onChange(event.target.value)} readOnly={p.busy||p.readOnly} placeholder="Escribe tus notas…" className="min-h-96 text-base leading-relaxed"/><p role={p.error?'alert':'status'} className="text-sm text-muted-foreground">{p.readOnly?'Se conserva el contenido original. Este formato todavía no se puede editar aquí.':p.error||p.status||(p.dirty?'Cambios sin guardar':'Sin cambios pendientes')}</p></section>;
 return null;
}
