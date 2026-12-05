import {useEffect,useMemo,useRef,useState,type MouseEvent,type KeyboardEvent,type ReactNode} from 'react';
import {type ColumnDef,useTable} from '@tanstack/react-table';
import {
 ArchiveIcon,ArchiveRestoreIcon,ArrowDownUpIcon,ArrowRightIcon,BellIcon,CalendarDaysIcon,
 ChevronDownIcon,Columns2Icon,CopyIcon,EllipsisIcon,FolderIcon,LayoutGridIcon,ListFilterIcon,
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
import {Item,ItemActions,ItemContent,ItemDescription,ItemMedia,ItemTitle} from './vendor/reui/item';
import {ToggleGroup,ToggleGroupItem} from './vendor/reui/toggle-group';
import {Tooltip,TooltipContent,TooltipProvider,TooltipTrigger} from './vendor/reui/tooltip';
import {DataGrid,dataGridFeatures,type DataGridFeatures} from './vendor/reui/data-grid/data-grid';
import {DataGridPagination} from './vendor/reui/data-grid/data-grid-pagination';
import {DataGridScrollArea} from './vendor/reui/data-grid/data-grid-scroll-area';
import {DataGridTable} from './vendor/reui/data-grid/data-grid-table';
import {deadlineCard} from './licensed/project-deadline-styles';

type Display='compact'|'visual'|'list';
type Order='reference'|'reference-desc'|'name'|'name-desc'|'client'|'status';
type Action='new'|'archive-view'|'open'|'task'|'edit'|'appearance'|'duplicate'|'archive'|'delete';
type Cover={source:string;private:boolean;x:number;y:number};
type ProjectRow={
 id:number;num:string;name:string;client:string;status:string;href:string;search:string;
 cover:Cover|null;notices:{index:number;title:string;date:string}[];
 progress:{done:number;total:number;percent:number}|null;nextDue:string|null;
};
type OverviewProps={
 scope:string;rows:ProjectRow[];query:string;archived:boolean;view:Display;
 canArchive:boolean;canDelete:boolean;container:HTMLElement;
 onQuery:(query:string)=>void;onView:(view:Display)=>void;
 onAction:(action:Action,id?:number,index?:number)=>void;
 resolveCover:(source:string)=>Promise<string|false|null>;
};
type ProjectActionsProps=Pick<OverviewProps,'canArchive'|'canDelete'|'container'|'onAction'>;
type ProjectPresentationProps=ProjectActionsProps & Pick<OverviewProps,'resolveCover'> & {row:ProjectRow};

const modes=[
 {id:'compact',label:'Compacta',Icon:Columns2Icon},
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

function ProjectPhoto({cover,resolveCover,large=false}:{cover:Cover|null;resolveCover:OverviewProps['resolveCover'];large?:boolean}){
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

 return <span ref={frame} className={large?'relative flex h-full w-full items-center justify-center bg-muted':'relative flex h-full w-full items-center justify-center'} aria-hidden="true">
  <FolderIcon className={large?'size-8 text-muted-foreground':undefined}/>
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
 return <DropdownMenu>
  <DropdownMenuTrigger render={<Button type="button" variant="outline" size="icon-sm"
   aria-label={'Acciones de '+identityLabel(row)}/>}>
   <EllipsisIcon aria-hidden="true"/>
  </DropdownMenuTrigger>
  <DropdownMenuContent className="w-48" align="end" container={container}>
   <DropdownMenuGroup>
    <DropdownMenuLabel>Acciones</DropdownMenuLabel>
    <DropdownMenuItem onClick={()=>onAction('open',row.id)}><ArrowRightIcon/>Abrir proyecto</DropdownMenuItem>
    <DropdownMenuItem onClick={()=>onAction('edit',row.id)}><PencilIcon/>Editar datos</DropdownMenuItem>
    <DropdownMenuItem onClick={()=>onAction('appearance',row.id)}><PaletteIcon/>Personalizar proyecto</DropdownMenuItem>
    <DropdownMenuItem onClick={()=>onAction('duplicate',row.id)}><CopyIcon/>Duplicar proyecto</DropdownMenuItem>
    {canArchive&&<DropdownMenuItem onClick={()=>onAction('archive',row.id)}>
     {row.status==='Archivado'?<ArchiveRestoreIcon/>:<ArchiveIcon/>}
     {row.status==='Archivado'?'Desarchivar proyecto':'Archivar proyecto'}
    </DropdownMenuItem>}
   </DropdownMenuGroup>
   {canDelete&&<><DropdownMenuSeparator/><DropdownMenuItem variant="destructive" onClick={()=>onAction('delete',row.id)}>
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

function CompactProject(props:ProjectPresentationProps){
 const {row,resolveCover,onAction}=props;
 return <Card className="min-w-0 has-data-[slot=item]:py-0" size="sm" data-project-id={row.id}>
  <Item size="sm" className="min-w-0 flex-nowrap">
   {row.cover?<ItemMedia variant="image"><ProjectPhoto key={row.cover.source} cover={row.cover} resolveCover={resolveCover}/></ItemMedia>:
    <ItemMedia variant="icon" className={'p-0 '+deadlineCard.icon}><FolderIcon aria-hidden="true"/></ItemMedia>}
   <ItemContent className="min-w-0">
    <ItemTitle className="max-w-full">
     <ProjectLink row={row} onAction={onAction} className={deadlineCard.title+' min-w-0 truncate'}>{row.name}</ProjectLink>
    </ItemTitle>
    <div className={deadlineCard.details+' min-w-0 flex-wrap'}>
     {row.num&&<span className="text-muted-foreground text-xs">{row.num}</span>}
     {row.num&&row.client&&<span className={deadlineCard.separator} aria-hidden="true"/>}
     {row.client&&<ItemDescription className={deadlineCard.client+' min-w-0 truncate'} title={row.client}>{row.client}</ItemDescription>}
    </div>
    <div className="flex flex-wrap items-center gap-1.5">
     <ProjectStatus status={row.status}/><ProjectProgress progress={row.progress}/><ProjectDue date={row.nextDue}/>
    </div>
   </ItemContent>
   <ItemActions className="shrink-0 flex-col items-end gap-1">
    <ProjectMenu {...props}/><ProjectNotices {...props}/>
   </ItemActions>
  </Item>
 </Card>;
}

/* Card 7 keeps its inset image, rhythm, metadata row and full-width action. */
function VisualProject(props:ProjectPresentationProps){
 const {row,resolveCover,onAction}=props;
 return <Card className="w-full max-w-xs" data-project-id={row.id}>
  <CardContent className="flex h-full flex-col gap-4">
   <div className="relative h-48 w-full overflow-hidden rounded-lg">
    <ProjectPhoto key={row.cover?.source} cover={row.cover} resolveCover={resolveCover} large/>
   </div>
   <div className="flex items-center justify-between gap-5">
    <div className="flex min-w-0 flex-wrap items-center gap-1">
     <ProjectStatus status={row.status}/><span className="text-secondary-foreground text-xs font-medium">{row.num}</span>
    </div>
    <div className="flex shrink-0 items-center gap-1"><ProjectNotices {...props}/><ProjectMenu {...props}/></div>
   </div>
   <div className="text-foreground min-w-0 text-sm">
    <h2 className="line-clamp-2 font-medium wrap-anywhere" title={row.name}>{row.name}</h2>
    {row.client&&<p className="text-muted-foreground truncate" title={row.client}>{row.client}</p>}
    <div className="flex flex-wrap items-center gap-2"><ProjectProgress progress={row.progress}/><ProjectDue date={row.nextDue}/></div>
   </div>
   <ProjectLink row={row} onAction={onAction}
    className={buttonVariants({className:'mt-auto'})}>Abrir proyecto<ArrowRightIcon aria-hidden="true"/></ProjectLink>
  </CardContent>
 </Card>;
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
   <ButtonGroup className="w-full max-w-xs" role="search" aria-label="Buscar proyectos">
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
 </header>;
}

function projectColumns(actions:ProjectActionsProps):ColumnDef<DataGridFeatures,ProjectRow>[]{
 return [
  {accessorKey:'name',header:'Proyecto',size:230,cell:({row})=><ProjectLink row={row.original} onAction={actions.onAction}
   className="text-foreground hover:text-primary block truncate font-medium">{row.original.name}</ProjectLink>},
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
 const columns=useMemo(()=>projectColumns({onAction,canArchive,canDelete,container}),[onAction,canArchive,canDelete,container]);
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
 const Tile=mode==='visual'?VisualProject:CompactProject;
 const grid=mode==='visual'
  ?'grid grid-cols-[repeat(auto-fill,minmax(min(100%,14rem),1fr))] justify-items-center gap-4'
  :'grid grid-cols-[repeat(auto-fill,minmax(min(100%,19rem),1fr))] gap-3';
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
      {active.length>0&&<div className={grid}>{active.map(row=><Tile key={row.id} {...{row,resolveCover,...actions}}/>)}</div>}
      {archivedRows.length>0&&<div className="flex flex-col gap-3">
       <h2 className="text-sm font-medium">Archivados <Badge variant="outline">{archiveMatches}</Badge></h2>
       <div className={grid}>{archivedRows.map(row=><Tile key={row.id} {...{row,resolveCover,...actions}}/>)}</div>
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
