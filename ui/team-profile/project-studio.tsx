import { ProjectPlanSidebar } from "./project-plan-sidebar";
import { ProjectPlansStart } from "./project-plan-integrations";
import { RayonPlanActions, RayonPlanPdfSheet, RayonPlanPlaceholder, RayonPlanSheet, RayonPlanUnlink } from './project-rayon-plan';
import { ProjectToolsDock } from "./project-tools-dock";
import { createPortal } from 'react-dom';
import { Button } from './vendor/reui/button';
import { ButtonGroup, ButtonGroupText } from './vendor/reui/button-group';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './vendor/reui/card';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from './vendor/reui/empty-nova';
import { ProjectShopping } from './project-shopping';
import { ShoppingListIndex } from './shopping-list-index';
import { ProjectTaskList } from './project-task-list';
import { Page as ProjectTaskBoard } from './licensed/project-task-board/page';
import { ProjectTaskDetail } from './project-task-detail';
import { ProjectTaskPlanLayer, ProjectTaskPlacement } from './project-task-plan-layer';
import { ProjectDiary } from './project-diary';
import { ProjectDiaryEditor } from './project-diary-editor';
import { ProjectFiles } from './project-files';
import { PresentationCreate, PresentationIndex, PresentationSelection, PresentationToolbar } from './project-presentations';
import { ProjectPlanOptions } from './project-plan-options';
import { Textarea } from './vendor/reui/textarea';
import { SaveFailureAlert } from './save-failure-alert';
import { Tabs, TabsList, TabsTrigger } from './vendor/reui/tabs';
import { ArrowLeftIcon, ArrowRightIcon, MapIcon, MaximizeIcon, MinusIcon, PlusIcon } from 'lucide-react';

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
 if(p.kind==='project-shopping-index')return <ShoppingListIndex {...p}/>;
 if(p.kind==='presentation-index')return <PresentationIndex {...p}/>;
 if(p.kind==='presentation-toolbar')return <PresentationToolbar {...p}/>;
 if(p.kind==='presentation-selection')return <PresentationSelection {...p}/>;
 if(p.kind==='presentation-create')return <PresentationCreate {...p}/>;
 if(p.kind==='task-list')return <ProjectTaskList {...p}/>;
 if(p.kind==='task-board')return <ProjectTaskBoard {...p}/>;
 if(p.kind==='task-detail')return <ProjectTaskDetail {...p}/>;
 if(p.kind==='task-plan-layer')return <ProjectTaskPlanLayer {...p}/>;
 if(p.kind==='task-placement')return <ProjectTaskPlacement {...p}/>;
 if(p.kind==='diary')return <ProjectDiary {...p}/>;
 if(p.kind==='diary-editor')return <ProjectDiaryEditor {...p}/>;
 if(p.kind==='files')return <ProjectFiles {...p}/>;
 if(p.kind==='finance-chat-error')return <div className="flex items-center justify-between gap-3 p-4" role="alert"><span>No se pudo abrir la conversación.</span><Button variant="outline" onClick={p.onBack}>Reintentar</Button></div>;
 if(p.kind==='tasks-toolbar')return <Tabs value={p.mode} onValueChange={p.onMode}><TabsList aria-label="Vista de tareas"><TabsTrigger value="board">Tablero</TabsTrigger><TabsTrigger value="list">Lista</TabsTrigger></TabsList></Tabs>;
 if(p.kind==='project-tools')return <ProjectToolsDock {...p}/>;
 if(p.kind==='error')return <div className="flex flex-col items-center justify-center gap-4 p-6 text-foreground"><p role="alert" className="text-sm">{p.message}</p><Button type="button" size="sm" variant="outline" onClick={p.onRetry}>Reintentar</Button></div>;
 if(p.kind==='plan-sidebar')return <ProjectPlanSidebar {...p}/>;
 if(p.kind==='plans-empty')return <ProjectPlansStart onUpload={p.onUpload} onRayon={p.onRayon} showIntegrations={p.showIntegrations}/>;
 if(p.kind==='plan-rayon-editor')return <RayonPlanSheet {...p}/>;
 if(p.kind==='plan-rayon-unlink')return <RayonPlanUnlink {...p}/>;
 if(p.kind==='plan-rayon-placeholder')return <RayonPlanPlaceholder {...p}/>;
 if(p.kind==='plan-rayon-actions')return <RayonPlanActions {...p}/>;
 if(p.kind==='plan-rayon-pdf')return <RayonPlanPdfSheet key={p.link.id} {...p}/>;
 if(p.kind==='plan-options')return <ProjectPlanOptions {...p}/>;
 if(p.kind==='empty')return <div className="flex items-center justify-center p-4">
  <Card className="w-full max-w-md">
   <CardHeader><CardTitle>Planos del proyecto</CardTitle><CardDescription>PDF, imágenes y planos CAD compatibles.</CardDescription></CardHeader>
   <CardContent><Empty>
    <EmptyHeader><EmptyMedia variant="icon"><MapIcon aria-hidden="true"/></EmptyMedia><EmptyTitle>Sin planos</EmptyTitle><EmptyDescription>Sube el primer plano para empezar.</EmptyDescription></EmptyHeader>
    <EmptyContent><Button size="sm" onClick={p.onUpload}>Subir plano</Button></EmptyContent>
   </Empty></CardContent>
  </Card>
 </div>;
 if(p.kind==='notes')return <section className="studio-notes flex flex-col gap-4 text-foreground" aria-label="Notas del proyecto">
  <div className="flex items-center justify-between gap-3">
   <div className="flex flex-col gap-1"><h2 className="text-sm font-semibold">Notas</h2><p className="text-xs text-muted-foreground">Notas internas del proyecto. No se comparten con el cliente.</p></div>
   <Button type="button" size="sm" disabled={p.busy||!p.dirty||p.readOnly} onClick={p.onSave}>Guardar notas</Button>
  </div>
  {p.error&&<SaveFailureAlert detail={p.error} retry={p.onSave} retrying={p.busy}/>}
  <Textarea aria-label="Notas internas del proyecto" value={p.value} onChange={event=>p.onChange(event.target.value)} readOnly={p.busy||p.readOnly} placeholder="Escribe tus notas…" className="min-h-96 text-base leading-relaxed"/>
  {p.readOnly&&<p className="text-sm text-muted-foreground">Se conserva el contenido original. Este formato todavía no se puede editar aquí.</p>}
 </section>;
 return null;
}
