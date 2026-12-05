import { useMemo, useState } from 'react';
import { useTable, type ColumnDef } from '@tanstack/react-table';
import { ClipboardListIcon, PlusIcon } from 'lucide-react';
import { Badge } from './vendor/reui/badge';
import { Button } from './vendor/reui/button';
import { Card } from './vendor/reui/card';
import { DataGrid, dataGridFeatures } from './vendor/reui/data-grid/data-grid';
import { DataGridPagination } from './vendor/reui/data-grid/data-grid-pagination';
import { DataGridScrollArea } from './vendor/reui/data-grid/data-grid-scroll-area';
import { DataGridTable } from './vendor/reui/data-grid/data-grid-table';
import { Empty, EmptyHeader, EmptyTitle, EmptyMedia } from './vendor/reui/empty-nova';
import { Input } from './vendor/reui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './vendor/reui/select';

type Task = {id:string;title:string;assignees:string[];due:string;state:string;important:boolean};
type Filters = {query:string;state:string;page:number};
type Status = {id:string;label:string};
const normalize=(value:string)=>value.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLocaleLowerCase('es');

export function ProjectTaskList({tasks,statuses,initialFilters,onFilters,onOpen,onNew,container}:{
 tasks:Task[];statuses:Status[];initialFilters:Filters;onFilters:(filters:Filters)=>void;onOpen:(id:string)=>void;onNew:()=>void;container:HTMLElement;
}){
 const [filters,setFilters]=useState(initialFilters);
 const byState=new Map(statuses.map(status=>[status.id,status.label]));
 const update=(next:Partial<Filters>)=>{const value={...filters,...next};setFilters(value);onFilters(value);};
 const rows=useMemo(()=>{
  const query=normalize(filters.query.trim());
  return tasks.filter(task=>(!filters.state||task.state===filters.state)&&(!query||normalize([task.title,...task.assignees].join(' ')).includes(query)));
 },[tasks,filters.query,filters.state]);
 const columns=useMemo<ColumnDef<Task>[]>(()=>[
  {accessorKey:'title',header:'Tarea',size:280,cell:({row})=><div className="flex min-w-0 flex-wrap items-center gap-2">
   <Button variant="link" onClick={()=>onOpen(row.original.id)} className="h-auto whitespace-normal p-0 text-start">{row.original.title}</Button>
   {row.original.important&&<Badge variant="warning-light">Importante</Badge>}
  </div>},
  {accessorKey:'assignees',header:'Responsables',size:190,cell:({row})=>row.original.assignees.join(', ')||'Sin asignar'},
  {accessorKey:'due',header:'Vencimiento',size:110,cell:({row})=>row.original.due?<time dateTime={row.original.due}>{row.original.due.split('-').reverse().join('/')}</time>:'Sin fecha'},
  {accessorKey:'state',header:'Estado',size:130,cell:({row})=><Badge variant="outline">{statuses.find(status=>status.id===row.original.state)?.label||'Sin estado'}</Badge>},
 ],[onOpen,statuses]);
 const pageSize=25;
 const pageCount=Math.max(1,Math.ceil(rows.length/pageSize));
 const pagination={pageIndex:Math.min(filters.page,pageCount-1),pageSize};
 const table=useTable({
  features:dataGridFeatures,data:rows,columns,getRowId:row=>row.id,enableSorting:false,autoResetPageIndex:false,
  pageCount,state:{pagination},onPaginationChange:change=>update({page:(typeof change==='function'?change(pagination):change).pageIndex}),
 });
 return <section aria-label="Lista de tareas del proyecto" className="flex min-w-0 flex-col gap-3">
  <div className="flex flex-wrap items-center gap-2">
   <Input type="search" className="w-full sm:max-w-xs" aria-label="Buscar tareas del proyecto" placeholder="Buscar por tarea o responsable" value={filters.query} onChange={event=>update({query:event.target.value,page:0})}/>
   <Select value={filters.state||'all'} onValueChange={value=>update({state:value&&value!=='all'?value:'',page:0})}>
    <SelectTrigger aria-label="Filtrar tareas por estado"><SelectValue>{byState.get(filters.state)||'Todos los estados'}</SelectValue></SelectTrigger>
    <SelectContent container={container}><SelectItem value="all">Todos los estados</SelectItem>{statuses.map(status=><SelectItem key={status.id} value={status.id}>{status.label}</SelectItem>)}</SelectContent>
   </Select>
   <Button className="ml-auto" onClick={onNew}><PlusIcon aria-hidden="true"/>Nueva tarea</Button>
  </div>
  {rows.length?<Card className="min-w-0 has-data-[slot=data-grid-table]:py-0">
   <DataGrid table={table} recordCount={rows.length} tableLayout={{dense:true,width:'fixed'}}
    i18n={{labels:{previousPage:'Página anterior',nextPage:'Página siguiente',goToPage:page=>'Ir a la página '+page,paginationInfo:({from,to,count})=>from+'–'+to+' de '+count+' tareas'}}}>
    <DataGridScrollArea orientation="horizontal"><DataGridTable/></DataGridScrollArea>
    {pageCount>1&&<DataGridPagination sizes={[]}/>}
   </DataGrid>
  </Card>:<Empty role="status" className="border"><EmptyHeader><EmptyMedia variant="icon"><ClipboardListIcon aria-hidden="true"/></EmptyMedia>
   <EmptyTitle>{tasks.length?'No hay tareas que coincidan':'Todavía no hay tareas'}</EmptyTitle></EmptyHeader></Empty>}
 </section>;
}
