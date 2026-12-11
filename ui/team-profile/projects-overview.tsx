import {useEffect,useMemo,useRef,useState,type MouseEvent,type KeyboardEvent,type ReactNode} from 'react';
import {type ColumnDef,useTable} from '@tanstack/react-table';
import {
 ArchiveIcon,ArchiveRestoreIcon,ArrowDownUpIcon,ArrowRightIcon,BellIcon,CalendarDaysIcon,
 ChevronDownIcon,CopyIcon,EllipsisIcon,FolderIcon,LayoutGridIcon,ListFilterIcon,
 ListIcon,PaletteIcon,PencilIcon,PlusIcon,Trash2Icon,XIcon,
} from 'lucide-react';
import {Badge,type BadgeProps} from './vendor/reui/badge';
import {Button,buttonVariants} from './vendor/reui/button';
import {ButtonGroup} from './vendor/reui/button-group';
import {Card,CardContent} from './vendor/reui/card';
import {
 DropdownMenu,DropdownMenuCheckboxItem,DropdownMenuContent,DropdownMenuGroup,DropdownMenuItem,
 DropdownMenuLabel,DropdownMenuRadioGroup,DropdownMenuRadioItem,DropdownMenuSeparator,DropdownMenuTrigger,
} from './vendor/reui/dropdown-menu';
import {Empty,EmptyContent,EmptyDescription,EmptyHeader,EmptyMedia,EmptyTitle} from './vendor/reui/empty-nova';
import {Input} from './vendor/reui/input';
import {ToggleGroup,ToggleGroupItem} from './vendor/reui/toggle-group';
import {Tooltip,TooltipContent,TooltipProvider,TooltipTrigger} from './vendor/reui/tooltip';
import {DataGrid,dataGridFeatures,type DataGridFeatures} from './vendor/reui/data-grid/data-grid';
import {DataGridPagination} from './vendor/reui/data-grid/data-grid-pagination';
import {DataGridScrollArea} from './vendor/reui/data-grid/data-grid-scroll-area';
import {DataGridTable} from './vendor/reui/data-grid/data-grid-table';
import {deadlineCard} from './licensed/project-deadline-styles';

type Display='visual'|'list';
type Order='reference'|'reference-desc'|'name'|'name-desc'|'client'|'status';
type Action='new'|'archive-view'|'open'|'task'|'edit'|'appearance'|'duplicate'|'archive'|'delete';
type Cover={source:string;private:boolean;x:number;y:number};
export type ProjectRow={
 id:number;num:string;name:string;client:string;status:string;href:string;search:string;
 color:string|null;icon:string;cover:Cover|null;notices:{index:number;title:string;date:string}[];
 progress:{done:number;total:number;percent:number}|null;nextDue:string|null;
};
type OverviewProps={
 scope:string;rows:ProjectRow[];query:string;archived:boolean;view:Display;
 canArchive:boolean;canDelete:boolean;container:HTMLElement;
 onQuery:(query:string)=>void;onView:(view:Display)=>void;
 onAction:(action:Action,id?:number,index?:number,menuScroll?:number)=>void;
 resolveCover:(source:string)=>Promise<string|false|null>;
};
type ProjectActionsProps=Pick<OverviewProps,'canArchive'|'canDelete'|'container'|'onAction'>;
type ProjectPresentationProps=ProjectActionsProps & Pick<OverviewProps,'resolveCover'> & {row:ProjectRow;onlyOpen?:boolean};

const modes=[
 {id:'visual',label:'Visual',Icon:LayoutGridIcon},
 {id:'list',label:'Lista',Icon:ListIcon},
] as const;
const orderLabels:Record<Order,string>={
 reference:'Referencia ascendente','reference-desc':'Referencia descendente',name:'Nombre (A–Z)',
 'name-desc':'Nombre (Z–A)',client:'Cliente (A–Z)',status:'Estado (A–Z)',
};
const statusVariants:Record<string,BadgeProps['variant']>={
 'En progreso':'info-light','En proceso':'info-light',Entregado:'success-light',
 Finalizado:'success-light',Archivado:'secondary',Pendiente:'warning-light',
};
const collator=/* @__PURE__ */ new Intl.Collator('es',{sensitivity:'base',numeric:true});
const displayDate=(value:string)=>value.split('-').reverse().join('/');
const normalize=(value:string)=>value.trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const modified=(event:MouseEvent|KeyboardEvent)=>event.ctrlKey||event.metaKey||event.shiftKey||event.altKey;
const identityLabel=(row:ProjectRow)=>[row.num,row.name].filter(Boolean).join(' ');
const pageSize=30;
const projectCardGrid='grid grid-cols-[repeat(auto-fill,minmax(min(100%,16rem),1fr))] items-stretch justify-items-center gap-4 p-px';

function ProjectLink({row,onAction,className,children}:{row:ProjectRow;onAction:OverviewProps['onAction'];className?:string;children:ReactNode}){
 return <a href={row.href} className={className} title={row.name} aria-label={'Abrir proyecto '+identityLabel(row)}
  onClick={event=>{if(!modified(event)){event.preventDefault();onAction('open',row.id);}}}
  onKeyDown={event=>{if(event.key===' '&&!modified(event)){event.preventDefault();onAction('open',row.id);}}}>
  {children}
 </a>;
}

function ProjectStatus({status}:{status:string}){
 return status?<Badge variant={statusVariants[status]??'outline'}>{status}</Badge>:null;
}

function ProjectProgress({progress}:{progress:ProjectRow['progress']}){
 if(!progress)return null;
 return <span className="text-muted-foreground text-xs tabular-nums"
  aria-label={progress.percent+' % completado. '+progress.done+' de '+progress.total+' tareas completadas'}>
  {progress.done}/{progress.total} {progress.total===1?'tarea':'tareas'} · {progress.percent} %
 </span>;
}

function ProjectPhoto({cover,resolveCover,large=false,color=null,icon=''}:{cover:Cover|null;resolveCover:OverviewProps['resolveCover'];large?:boolean;color?:string|null;icon?:string}){
 const frame=useRef<HTMLSpanElement>(null);
 const [loaded,setLoaded]=useState('');
 const [failed,setFailed]=useState('');
 const source=cover?.source;
 const url=cover?.private?loaded:source;
 useEffect(()=>{
  if(!cover?.private||!source||!frame.current)return;
  let alive=true;
  const observer=new IntersectionObserver(entries=>{
   if(!entries.some(entry=>entry.isIntersecting))return;
   observer.disconnect();
   void resolveCover(source).then(result=>{if(alive&&result)setLoaded(result);}).catch(()=>{});
  },{rootMargin:'160px'});
  observer.observe(frame.current);
  return ()=>{alive=false;observer.disconnect();};
 },[cover?.private,source,resolveCover]);

 return <span ref={frame} className={large?'relative flex h-full w-full items-center justify-center bg-muted':'relative flex h-full w-full items-center justify-center'} aria-hidden="true" style={{backgroundColor:color||undefined}}>
  {icon?<span className={large?'text-3xl':'text-base'}>{icon}</span>:<FolderIcon className={large?'size-8 text-foreground/65':undefined}/>}
  {url&&failed!==url&&<img src={url} alt="" width={1000} height={800} loading="lazy" decoding="async"
   className="absolute inset-0 h-full w-full object-cover" style={{objectPosition:cover?.x+'% '+cover?.y+'%'}}
   onError={()=>setFailed(url)}/>}
 </span>;
}

function ProjectNotices({row,container,onAction}:Pick<ProjectPresentationProps,'row'|'container'|'onAction'>){
 if(!row.notices.length)return null;
 const count=row.notices.length;
 return <DropdownMenu>
  <DropdownMenuTrigger render={<Button type="button" variant="ghost" size="sm"
   aria-label={'Avisos de '+identityLabel(row)+': '+count}/>}>
   <BellIcon aria-hidden="true"/><Badge variant="warning-light" size="xs">{count>99?'99+':count}</Badge>
  </DropdownMenuTrigger>
  <DropdownMenuContent align="end" className="w-56" container={container}>
   <DropdownMenuGroup>
    <DropdownMenuLabel>{count===1?'Tarea vencida':'Tareas vencidas'}</DropdownMenuLabel>
    {row.notices.map(notice=><DropdownMenuItem key={notice.index} onClick={()=>onAction('task',row.id,notice.index)}>
     <div className="flex min-w-0 flex-col"><span className="truncate">{notice.title}</span><span className="text-muted-foreground text-xs">{displayDate(notice.date)}</span></div>
    </DropdownMenuItem>)}
   </DropdownMenuGroup>
  </DropdownMenuContent>
 </DropdownMenu>;
}

function ProjectMenu({row,container,onAction,canArchive,canDelete}:Omit<ProjectPresentationProps,'resolveCover'>){
 const menuScroll=useRef<number|undefined>(undefined);
 return <DropdownMenu onOpenChange={open=>{if(open)menuScroll.current=document.querySelector<HTMLElement>('.main')?.scrollTop;}}>
  <DropdownMenuTrigger render={<Button type="button" variant="outline" size="icon-sm"
   data-project-edit-origin={row.id} aria-label={'Acciones de '+identityLabel(row)}/>}>
   <EllipsisIcon aria-hidden="true"/>
  </DropdownMenuTrigger>
  <DropdownMenuContent className="w-48" align="end" container={container}>
   <DropdownMenuGroup>
    <DropdownMenuLabel>Acciones</DropdownMenuLabel>
    <DropdownMenuItem onClick={()=>onAction('open',row.id)}><ArrowRightIcon/>Abrir proyecto</DropdownMenuItem>
    <DropdownMenuItem onClick={()=>onAction('edit',row.id,undefined,menuScroll.current)}><PencilIcon/>Editar datos</DropdownMenuItem>
    <DropdownMenuItem onClick={()=>onAction('appearance',row.id)}><PaletteIcon/>Personalizar proyecto</DropdownMenuItem>
    <DropdownMenuItem onClick={()=>onAction('duplicate',row.id)}><CopyIcon/>Duplicar proyecto</DropdownMenuItem>
    {canArchive&&<DropdownMenuItem onClick={()=>onAction('archive',row.id)}>
     {row.status==='Archivado'?<ArchiveRestoreIcon/>:<ArchiveIcon/>}
     {row.status==='Archivado'?'Desarchivar proyecto':'Archivar proyecto'}
    </DropdownMenuItem>}
   </DropdownMenuGroup>
   {canDelete&&row.status!=='Archivado'&&<><DropdownMenuSeparator/><DropdownMenuItem variant="destructive" onClick={()=>onAction('delete',row.id)}>
    <Trash2Icon/>Eliminar proyecto
   </DropdownMenuItem></>}
  </DropdownMenuContent>
 </DropdownMenu>;
}

function ProjectDue({date}:{date:string|null}){
 return date?<span className={'flex min-w-0 items-center gap-1 '+deadlineCard.due} title="Próxima tarea">
  <CalendarDaysIcon className="size-3.5" aria-hidden="true"/>
  <time dateTime={date}>{displayDate(date)}</time>
 </span>:null;
}

function ProjectCardText({text,container}:{text:string;container:HTMLElement}){
 const ref=useRef<HTMLSpanElement>(null);
 const [truncated,setTruncated]=useState(false);
 useEffect(()=>{
  if(!ref.current)return;
  const element=ref.current,check=()=>setTruncated(element.scrollWidth>element.clientWidth);
  const observer=new ResizeObserver(check);
  observer.observe(element);
  check();
  return ()=>observer.disconnect();
 },[text]);
 return <Tooltip>
  <TooltipTrigger render={<span ref={ref} className="block h-5 min-w-0 truncate" tabIndex={truncated?0:undefined}/>}>{text}</TooltipTrigger>
  {truncated&&<TooltipContent className="max-w-72 wrap-anywhere" container={container}>{text}</TooltipContent>}
 </Tooltip>;
}

/* Card 7 preserves its inset media, metadata, typography and full-width action. */
function VisualProject(props:ProjectPresentationProps){
 const {row,resolveCover,onAction,container,onlyOpen}=props;
 return <Card className="h-full w-full min-w-0 max-w-xs" data-project-id={row.id}>
  <CardContent className="flex h-full flex-col gap-4">
   <div className="relative aspect-[4/3] w-full overflow-hidden rounded-lg" style={{backgroundColor:row.color||undefined}}>
    <ProjectPhoto key={row.cover?.source} cover={row.cover} resolveCover={resolveCover} large color={row.color} icon={row.icon}/>
   </div>
   <div className="grid h-12 min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
    <div className="flex min-w-0 flex-col items-start gap-0.5">
     <div className="h-5"><ProjectStatus status={row.status}/></div>
     <div className="flex min-w-0 items-center gap-1">
      <span className="size-2 shrink-0 rounded-full" style={{backgroundColor:row.color||undefined}} aria-hidden="true"/>
      <span className="text-secondary-foreground truncate text-xs font-medium">{row.num}</span>
     </div>
    </div>
    {!onlyOpen&&<div className="grid grid-cols-[2.75rem_1.75rem] items-center justify-items-end gap-1">
     <div><ProjectNotices {...props}/></div><ProjectMenu {...props}/>
    </div>}
   </div>
   <div className="text-foreground min-w-0 text-sm">
    <h2 className="font-medium"><ProjectCardText text={row.name} container={container}/></h2>
    <div className="text-muted-foreground"><ProjectCardText text={row.client} container={container}/></div>
    <div className="flex h-5 min-w-0 items-center gap-2 whitespace-nowrap"><ProjectProgress progress={row.progress}/><ProjectDue date={row.nextDue}/></div>
   </div>
   <ProjectLink row={row} onAction={onAction}
    className={buttonVariants({className:'mt-auto w-full'})}>Abrir proyecto<ArrowRightIcon aria-hidden="true"/></ProjectLink>
  </CardContent>
 </Card>;
}

export type ProjectSearchResultsProps=Pick<OverviewProps,'resolveCover'|'container'> & {
 rows:ProjectRow[];query:string;onOpen:(id:number)=>void;
};

function SearchCards({rows,onOpen,resolveCover,container}:ProjectSearchResultsProps){
 const [limit,setLimit]=useState(pageSize);
 const open:OverviewProps['onAction']=(action,id)=>{if(action==='open'&&id!=null)onOpen(id);};
 return <TooltipProvider>
  {rows.length?<div className="flex min-w-0 flex-col gap-3">
   <div className={projectCardGrid}>{rows.slice(0,limit).map(row=><VisualProject key={row.id} {...{row,resolveCover,container}}
    onAction={open} canArchive={false} canDelete={false} onlyOpen/>)}</div>
   {rows.length>limit&&<Button type="button" variant="outline" className="self-center" onClick={()=>setLimit(current=>current+pageSize)}>Mostrar más proyectos</Button>}
  </div>:<Empty className="border" role="status">
   <EmptyHeader><EmptyMedia variant="icon"><FolderIcon aria-hidden="true"/></EmptyMedia>
    <EmptyTitle>No hay proyectos activos que coincidan</EmptyTitle>
    <EmptyDescription>Prueba con otro nombre, número de referencia o cliente.</EmptyDescription>
   </EmptyHeader>
  </Empty>}
 </TooltipProvider>;
}

export function ProjectSearchResults(props:ProjectSearchResultsProps){
 return <SearchCards key={props.query} {...props}/>;
}

function ProjectToolbar({query,setQuery,statuses,selectedStatuses,onStatus,attention,onAttention,clear,archived,mode,setMode,order,setOrder,container,onAction}:{
 query:string;setQuery:(value:string)=>void;statuses:string[];selectedStatuses:string[];onStatus:(status:string,checked:boolean)=>void;
 attention:boolean;onAttention:(checked:boolean)=>void;clear:()=>void;archived:boolean;
 mode:Display;setMode:(mode:Display)=>void;order:Order;setOrder:(order:Order)=>void;
 container:HTMLElement;onAction:OverviewProps['onAction'];
}){
 const filterCount=selectedStatuses.length+Number(attention);
 return <header className="flex min-w-0 flex-col gap-3">
  <div className="flex flex-wrap items-center justify-between gap-2">
   <h1 className="text-lg font-semibold tracking-tight">{archived?'Proyectos archivados':'Proyectos'}</h1>
   <Button type="button" onClick={()=>onAction('new')}><PlusIcon aria-hidden="true"/>Nuevo proyecto</Button>
  </div>
  <div className="flex min-w-0 flex-wrap items-center gap-2">
   <div className="flex min-w-0 flex-[1_1_29rem] flex-wrap items-center gap-2">
   <ButtonGroup className="min-w-[min(100%,17rem)] flex-1" role="search" aria-label="Buscar proyectos">
    <DropdownMenu>
     <DropdownMenuTrigger render={<Button variant="outline" aria-label={filterCount?'Filtros ('+filterCount+')':'Filtros'}/>}>
      <ListFilterIcon aria-hidden="true"/>Filtros{filterCount>0&&<Badge size="xs" variant="secondary">{filterCount}</Badge>}
      <ChevronDownIcon aria-hidden="true"/>
     </DropdownMenuTrigger>
     <DropdownMenuContent align="start" className="w-56" container={container}>
      <DropdownMenuGroup>
       <DropdownMenuLabel>Estado del proyecto</DropdownMenuLabel>
       {statuses.map(status=><DropdownMenuCheckboxItem key={status} checked={selectedStatuses.includes(status)}
        onCheckedChange={checked=>onStatus(status,checked)} closeOnClick={false}>{status}</DropdownMenuCheckboxItem>)}
      </DropdownMenuGroup>
      {statuses.length>0&&<DropdownMenuSeparator/>}
      <DropdownMenuCheckboxItem checked={attention} onCheckedChange={onAttention} closeOnClick={false}>Con tareas vencidas</DropdownMenuCheckboxItem>
      {filterCount>0&&<DropdownMenuItem onClick={clear}><XIcon aria-hidden="true"/>Quitar filtros</DropdownMenuItem>}
     </DropdownMenuContent>
    </DropdownMenu>
    <Input className="min-w-0 flex-1" type="search" aria-label="Buscar por proyecto o cliente" placeholder="Buscar proyecto o cliente"
     value={query} onChange={event=>setQuery(event.currentTarget.value)}/>
    <Button type="button" variant="outline" size="icon" aria-label="Limpiar búsqueda" disabled={!query} onClick={()=>setQuery('')}>
     <XIcon aria-hidden="true"/>
    </Button>
   </ButtonGroup>
   <DropdownMenu>
    <DropdownMenuTrigger render={<Button type="button" variant="outline" aria-label={'Ordenar proyectos: '+orderLabels[order]}/>}>
     <ArrowDownUpIcon aria-hidden="true"/>Ordenar<ChevronDownIcon aria-hidden="true"/>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="start" className="w-52" container={container}>
     <DropdownMenuRadioGroup value={order} onValueChange={value=>setOrder(value as Order)}>
      {(Object.entries(orderLabels) as [Order,string][]).map(([id,label])=><DropdownMenuRadioItem key={id} value={id} closeOnClick>{label}</DropdownMenuRadioItem>)}
     </DropdownMenuRadioGroup>
    </DropdownMenuContent>
   </DropdownMenu>
   </div>
   <div className="ml-auto flex shrink-0 items-center justify-end gap-2">
   <Button type="button" variant={archived?'secondary':'outline'} aria-pressed={archived}
    onClick={()=>{clear();onAction('archive-view');}}>
    <ArchiveIcon aria-hidden="true"/>{archived?'Proyectos activos':'Archivados'}
   </Button>
   <ToggleGroup value={[mode]} variant="outline" aria-label="Vista de proyectos"
    onValueChange={value=>{if(modes.some(option=>option.id===value[0]))setMode(value[0] as Display);}}>
    {modes.map(({id,label,Icon})=><Tooltip key={id}>
     <TooltipTrigger render={<ToggleGroupItem value={id} aria-label={label}/>}>
      <Icon aria-hidden="true"/>
     </TooltipTrigger>
     <TooltipContent container={container}>{label}</TooltipContent>
    </Tooltip>)}
   </ToggleGroup>
   </div>
  </div>
 </header>;
}

function projectColumns(actions:ProjectActionsProps & Pick<OverviewProps,'resolveCover'>):ColumnDef<DataGridFeatures,ProjectRow>[]{
 return [
  {accessorKey:'name',header:'Proyecto',size:230,cell:({row})=><ProjectLink row={row.original} onAction={actions.onAction}
   className="text-foreground hover:text-primary flex min-w-0 items-center gap-2 font-medium"><span className="size-5 shrink-0 overflow-hidden rounded-sm border bg-muted" style={{borderColor:row.original.color||undefined}}><ProjectPhoto key={row.original.cover?.source} cover={row.original.cover} resolveCover={actions.resolveCover} color={row.original.color} icon={row.original.icon}/></span><span className="truncate">{row.original.name}</span></ProjectLink>},
  {accessorKey:'num',header:'Referencia',size:100},
  {accessorKey:'client',header:'Cliente',size:164},
  {accessorKey:'status',header:'Estado',size:120,cell:({row})=><ProjectStatus status={row.original.status}/>},
  {id:'due',header:'Próxima tarea',size:120,cell:({row})=><ProjectDue date={row.original.nextDue}/>},
  {id:'progress',header:'Avance',size:122,cell:({row})=><ProjectProgress progress={row.original.progress}/>},
  {id:'actions',header:()=> <span className="sr-only">Acciones</span>,size:120,cell:({row})=>
   <div className="flex items-center justify-end gap-1"><ProjectNotices row={row.original} {...actions}/><ProjectMenu row={row.original} {...actions}/></div>},
 ];
}

function ordered(rows:ProjectRow[],order:Order){
 if(order==='reference')return rows;
 if(order==='reference-desc')return rows.slice().reverse();
 const field=order==='name-desc'?'name':order;
 return rows.slice().sort((a,b)=>{
  const left=a[field],right=b[field];
  if(!left||!right)return Number(!left)-Number(!right);
  return collator.compare(left,right)*(order==='name-desc'?-1:1);
 });
}

function Overview({rows,query:initialQuery,archived,view,container,onQuery,onView,onAction,canArchive,canDelete,resolveCover}:OverviewProps){
 const [query,setQuery]=useState(initialQuery);
 const [mode,setMode]=useState(view);
 const [order,setOrder]=useState<Order>('reference');
 const [statuses,setStatuses]=useState<string[]>([]);
 const [attention,setAttention]=useState(false);
 const [page,setPage]=useState(0);
 const results=useRef<HTMLElement>(null);
 const term=normalize(query);
 useEffect(()=>{setQuery(initialQuery);},[initialQuery,rows]);
 const statusOptions=useMemo(()=>[...new Set(rows.filter(row=>archived?row.status==='Archivado':row.status!=='Archivado').map(row=>row.status).filter(Boolean))]
  .sort(collator.compare),[rows,archived]);
 const {matched,activeCount,archiveMatches}=useMemo(()=>{
  const visible=rows.filter(row=>(!term||row.search.includes(term))&&(!statuses.length||statuses.includes(row.status))&&(!attention||row.notices.length>0));
  const active=ordered(visible.filter(row=>archived?row.status==='Archivado':row.status!=='Archivado'),order);
  const hits=!archived&&term?ordered(visible.filter(row=>row.status==='Archivado'),order):[];
  return {matched:hits.length?[...active,...hits]:active,activeCount:active.length,archiveMatches:hits.length};
 },[rows,statuses,attention,archived,order,term]);
 const actions={onAction,canArchive,canDelete,container};
 const columns=useMemo(()=>projectColumns({onAction,canArchive,canDelete,container,resolveCover}),[onAction,canArchive,canDelete,container,resolveCover]);
 const pageCount=Math.max(1,Math.ceil(matched.length/pageSize));
 const pagination={pageIndex:Math.min(page,pageCount-1),pageSize};
 const table=useTable({
  features:dataGridFeatures,data:matched,columns,pageCount,autoResetPageIndex:false,
  enableSorting:false,getRowId:row=>String(row.id),
  state:{pagination,columnPinning:{start:['name'],end:[]}},
  onPaginationChange:update=>{
   setPage((typeof update==='function'?update(pagination):update).pageIndex);
   requestAnimationFrame(()=>results.current?.scrollIntoView({block:'start'}));
  },
 });
 const visible=table.getRowModel().rows.map(row=>row.original);
 const active=archived?visible:visible.filter(row=>row.status!=='Archivado');
 const archivedRows=archived?[]:visible.filter(row=>row.status==='Archivado');
 function search(value:string){setQuery(value);onQuery(value);setPage(0);}
 function clearFilters(){setStatuses([]);setAttention(false);setPage(0);}
 return <TooltipProvider>
  <div className="text-foreground flex min-w-0 flex-col gap-4 pb-20">
   <ProjectToolbar query={query} setQuery={search} statuses={statusOptions} selectedStatuses={statuses}
    onStatus={(status,checked)=>{setStatuses(current=>checked?[...new Set([...current,status])]:current.filter(item=>item!==status));setPage(0);}}
    attention={attention} onAttention={checked=>{setAttention(checked);setPage(0);}} clear={clearFilters}
    archived={archived} mode={mode} setMode={value=>{setMode(value);onView(value);}} order={order}
    setOrder={value=>{setOrder(value);setPage(0);}} {...{container,onAction}}/>
   <section ref={results} aria-label="Resultados de proyectos" className="flex min-w-0 flex-col gap-4">
    {!matched.length?<Empty role="status" className="border">
     <EmptyHeader><EmptyMedia variant="icon"><FolderIcon aria-hidden="true"/></EmptyMedia>
      <EmptyTitle>{query||statuses.length||attention?'No hay proyectos que coincidan':archived?'Todavía no hay proyectos archivados':'Todavía no hay proyectos'}</EmptyTitle>
      <EmptyDescription>{query||statuses.length||attention?'Prueba con otro nombre, número de referencia o cliente.':null}</EmptyDescription>
     </EmptyHeader>
     {(query||statuses.length||attention)?<EmptyContent><Button variant="outline" onClick={()=>{search('');clearFilters();}}>Limpiar búsqueda y filtros</Button></EmptyContent>:null}
    </Empty>:<DataGrid table={table} recordCount={matched.length}
     tableLayout={{dense:true,cellBorder:true,columnsPinnable:true,width:'fixed'}}
     i18n={{labels:{previousPage:'Página anterior',nextPage:'Página siguiente',goToPage:page=>'Ir a la página '+page,
      paginationInfo:({from,to,count})=>from+'–'+to+' de '+count+' proyectos'}}}>
     {!activeCount&&archiveMatches>0&&<p role="status" className="text-muted-foreground text-sm">Hay coincidencias en proyectos archivados.</p>}
     {mode==='list'?<Card aria-label="Lista de proyectos" className="min-w-0 has-data-[slot=data-grid-table]:py-0">
      <DataGridScrollArea orientation="horizontal"><DataGridTable/></DataGridScrollArea>
     </Card>:<>
      {active.length>0&&<div className={projectCardGrid}>{active.map(row=><VisualProject key={row.id} {...{row,resolveCover,...actions}}/>)}</div>}
      {archivedRows.length>0&&<div className="flex flex-col gap-3">
       <h2 className="text-sm font-medium">Archivados <Badge variant="outline">{archiveMatches}</Badge></h2>
       <div className={projectCardGrid}>{archivedRows.map(row=><VisualProject key={row.id} {...{row,resolveCover,...actions}}/>)}</div>
      </div>}
     </>}
     <DataGridPagination sizes={[]} moreLimit={3}/>
    </DataGrid>}
   </section>
  </div>
 </TooltipProvider>;
}

export function ProjectsOverview(props:OverviewProps){
 return <Overview key={props.scope} {...props}/>;
}
