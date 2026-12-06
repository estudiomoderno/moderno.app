import { ProjectPlanSidebar, ProjectPlanDock } from "./project-plan-sidebar";
import { Pattern as ProjectPlansEmpty } from "./project-plans-empty";
import { useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { Button } from './vendor/reui/button';
import { ButtonGroup, ButtonGroupText } from './vendor/reui/button-group';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './vendor/reui/card';
import { Checkbox } from './vendor/reui/checkbox';
import { Combobox, ComboboxCollection, ComboboxContent, ComboboxEmpty, ComboboxGroup, ComboboxInput, ComboboxItem, ComboboxLabel, ComboboxList, ComboboxSeparator } from './vendor/reui/combobox';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from './vendor/reui/empty-nova';
import { Field } from './vendor/reui/field';
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from './vendor/reui/resizable';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from './vendor/reui/sheet';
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
import { ArrowLeftIcon, ArrowRightIcon, LayersIcon, MapIcon, MaximizeIcon, MinusIcon, PlusIcon, FilesIcon, ShoppingCartIcon, WalletIcon, ListChecksIcon, CalendarIcon, HardHatIcon, NotebookPenIcon, StickyNoteIcon, MessagesSquareIcon, PresentationIcon, UsersIcon, UploadIcon } from 'lucide-react';

const icons:any = {planos:MapIcon,archivos:FilesIcon,listas:ShoppingCartIcon,fin:WalletIcon,tareas:ListChecksIcon,calobra:CalendarIcon,obra:HardHatIcon,diario:NotebookPenIcon,notas:StickyNoteIcon,conversaciones:MessagesSquareIcon,pres:PresentationIcon,cliente:UsersIcon};

function Action({label,children,container,...props}:any){
 return <Tooltip><TooltipTrigger render={<Button type="button" size="icon-sm" variant="ghost" aria-label={label} {...props}/>}>{children}</TooltipTrigger><TooltipContent container={container}>{label}</TooltipContent></Tooltip>;
}

type Plan = {key:string;name:string;available:boolean};
type PlanGroup = {label:string;items:Plan[]};
type PlanLayers = {base:boolean;annotations:boolean;readOnly:boolean;layers:{name:string}[]};
function PlanToolbar({groups,selection,layers,onSelect,onUpload,onVisibility,container}:{
 groups:PlanGroup[];selection:Plan|null;layers:PlanLayers|null;
 onSelect:(key:string)=>void;onUpload:()=>void;onVisibility:(layer:'base'|'annotations',value:boolean)=>void;container:HTMLElement;
}){
 return <div className="flex min-w-0 items-center gap-2">
  <Field className="min-w-0 max-w-xs flex-1">
   <Combobox items={groups} value={selection} itemToStringLabel={item=>item.name} isItemEqualToValue={(item,value)=>item.key===value.key}
    onValueChange={item=>{if(item&&item.key!==selection?.key)onSelect(item.key);}}>
    <ComboboxInput aria-label="Seleccionar plano" placeholder="Buscar o seleccionar un plano"/>
    <ComboboxContent container={container}>
     <ComboboxEmpty>No se encontraron planos.</ComboboxEmpty>
     <ComboboxList>
      {(group:PlanGroup)=><ComboboxGroup key={group.label} items={group.items}>
       <ComboboxLabel>{group.label}</ComboboxLabel>
       <ComboboxCollection>{(item:Plan)=><ComboboxItem key={item.key} value={item} disabled={!item.available}>{item.name}</ComboboxItem>}</ComboboxCollection>
       <ComboboxSeparator className="group-last/combobox-group:hidden"/>
      </ComboboxGroup>}
     </ComboboxList>
    </ComboboxContent>
   </Combobox>
  </Field>
  <Button type="button" variant="outline" size="icon" aria-label="Subir plano" title="Subir plano" onClick={onUpload}><UploadIcon aria-hidden="true"/></Button>
  {layers&&<Sheet>
   <SheetTrigger render={<Button type="button" variant="outline" size="icon" aria-label="Capas del plano" title="Capas del plano"/>}><LayersIcon aria-hidden="true"/></SheetTrigger>
   <SheetContent container={container}>
    <SheetHeader>
     <SheetTitle>Capas del plano</SheetTitle>
     <SheetDescription>Controla lo que aparece en el visor.</SheetDescription>
    </SheetHeader>
    <div className="flex flex-col gap-4 overflow-auto p-4 text-sm">
     <label className="flex items-center gap-2"><Checkbox checked={layers.base} onCheckedChange={value=>onVisibility('base',value)}/>Plano original</label>
     {!layers.readOnly&&<label className="flex items-center gap-2"><Checkbox checked={layers.annotations} onCheckedChange={value=>onVisibility('annotations',value)}/>Anotaciones</label>}
     {layers.layers.length>0&&<div className="flex flex-col gap-2"><h3 className="font-medium">Capas del DXF · solo consulta</h3>
      <ul className="text-muted-foreground">{layers.layers.map(layer=><li key={layer.name}>{layer.name}</li>)}</ul>
     </div>}
    </div>
   </SheetContent>
  </Sheet>}
 </div>;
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

const narrowSplit=window.matchMedia('(max-width:760px)');
const getSplitOrientation=()=>narrowSplit.matches;
function observeSplitWidth(update:()=>void){
 narrowSplit.addEventListener('change',update);
 return ()=>narrowSplit.removeEventListener('change',update);
}
function ShoppingSplit({sizes,onResize}:{
 sizes:{horizontal:number;vertical:number};onResize:(orientation:'horizontal'|'vertical',value:number)=>void;
}){
 const narrow=useSyncExternalStore(observeSplitWidth,getSplitOrientation);
 const orientation=narrow?'vertical':'horizontal';
 return <ResizablePanelGroup orientation={orientation}
  onLayoutChanged={(layout,details)=>{if(details.isUserInteraction)onResize(orientation,(details.requestedLayout??layout).list);}}>
  <ResizablePanel id="plan" defaultSize={(100-sizes[orientation])+'%'} minSize="25%">
   <slot name="plan"/>
  </ResizablePanel>
  <ResizableHandle withHandle aria-label="Cambiar tamaño de plano y lista de compras"/>
  <ResizablePanel id="list" defaultSize={sizes[orientation]+'%'} minSize="30%">
   <slot name="list"/>
  </ResizablePanel>
 </ResizablePanelGroup>;
}

export function ProjectStudioControls(p:any){
 if(p.kind==='plan-toolbar')return <PlanToolbar {...p}/>;
 if(p.kind==='plan-navigation')return <PlanNavigation {...p}/>;
 if(p.kind==='shopping-split')return <ShoppingSplit {...p}/>;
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
 if(p.kind==='shopping-toolbar')return <Tabs value={p.mode} onValueChange={p.onMode}><TabsList aria-label="Vista de compras"><TabsTrigger value="list">Lista completa</TabsTrigger><TabsTrigger value="plan">Con plano</TabsTrigger></TabsList></Tabs>;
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
