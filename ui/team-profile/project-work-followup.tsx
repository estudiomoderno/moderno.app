import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { ArrowDownIcon, ArrowUpIcon, ChevronDownIcon, ChevronRightIcon, CopyIcon, EllipsisIcon, PencilIcon, PlusIcon, Trash2Icon } from 'lucide-react'
import { useTable, type ColumnDef } from '@tanstack/react-table'
import { BoardMetric, CompletionCell, ObraChapterBand, ObraFollowupFrame, ObraFollowupToolbar } from './licensed/project-work-followup/layout'
import { Badge } from './vendor/reui/badge'
import { Button } from './vendor/reui/button'
import { Checkbox } from './vendor/reui/checkbox'
import { DataGrid, DataGridContainer, dataGridFeatures, type DataGridFeatures } from './vendor/reui/data-grid/data-grid'
import { DataGridTable } from './vendor/reui/data-grid/data-grid-table'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from './vendor/reui/dropdown-menu'
import { Empty, EmptyContent, EmptyHeader, EmptyTitle } from './vendor/reui/empty-nova'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './vendor/reui/select'

export type WorkStatus = 'pending' | 'active' | 'done'
export const workStatuses: Record<WorkStatus, string> = {pending:'Pendiente',active:'En ejecución',done:'Terminado'}
export type Work = { key: string; chapter: string; title: string; description: string; assignee: string;
 start: string; end: string; color: string; progress: number; status: WorkStatus; done: boolean; late: boolean }
export type Chapter = {key:string;title:string;start:string;end:string;color:string;progress:number|null;works:Work[]}
export type RecordAction = 'edit'|'add'|'delete'|'duplicate'|'up'|'down'
export type RecordActions = (action:RecordAction,key:string)=>void

export function WorkState({work}: {work:Work}) {
  return <div className="flex items-center gap-1.5">
    <Badge variant={work.done?'success':work.status==='active'?'info':'secondary'} radius="full"
      className={work.status==='pending'?'bg-(--moderno-field) text-(--moderno-muted)':undefined}>{workStatuses[work.status]}</Badge>
    {work.late&&<Badge variant="destructive" radius="full">Retrasado</Badge>}
  </div>
}
export function WorkSelect({label,value,items,onChange,container,id,disabled=false}: {label:string;value:string;items:{value:string;label:string}[];
 onChange:(value:string)=>void;container:HTMLElement;id?:string;disabled?:boolean}) {
  return <Select disabled={disabled} value={value} items={items} onValueChange={next=>{if(typeof next==='string')onChange(next)}}>
    <SelectTrigger id={id} aria-label={label} className="min-w-0"><SelectValue/></SelectTrigger>
    <SelectContent alignItemWithTrigger={false} container={container}>{items.map(item=><SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}</SelectContent>
  </Select>
}
export function WorkActions({row,onAction,container,index,total,editable}: {row:Work|Chapter;onAction:RecordActions;container:HTMLElement;index?:number;total?:number;editable:boolean}) {
  const chapter='works' in row;
  return <div className="flex shrink-0 items-center gap-1" data-obra-actions>
    {chapter&&editable&&<Button size="icon-xs" type="button" variant="ghost" title="Añadir trabajo" aria-label={'Añadir trabajo en '+row.title}
      onClick={event=>{event.stopPropagation();onAction('add',row.key)}}><PlusIcon aria-hidden="true"/></Button>}
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button type="button" size="icon-xs" variant="ghost" aria-label={'Acciones de '+row.title} onClick={event=>event.stopPropagation()}/>}
       ><EllipsisIcon aria-hidden="true"/></DropdownMenuTrigger>
      <DropdownMenuContent container={container} align="end">
        <DropdownMenuItem onClick={()=>onAction('edit',row.key)}><PencilIcon/>{editable?chapter?'Editar capítulo':'Editar trabajo':chapter?'Ver capítulo':'Ver trabajo'}</DropdownMenuItem>
        {chapter&&editable&&<>
          <DropdownMenuItem disabled={index===0} onClick={()=>onAction('up',row.key)}><ArrowUpIcon/>Subir capítulo</DropdownMenuItem>
          <DropdownMenuItem disabled={index===(total??0)-1} onClick={()=>onAction('down',row.key)}><ArrowDownIcon/>Bajar capítulo</DropdownMenuItem>
          <DropdownMenuItem onClick={()=>onAction('duplicate',row.key)}><CopyIcon/>Duplicar capítulo</DropdownMenuItem>
        </>}
        {editable&&<><DropdownMenuSeparator/><DropdownMenuItem variant="destructive" onClick={()=>onAction('delete',row.key)}><Trash2Icon/>{chapter?'Eliminar capítulo':'Eliminar trabajo'}</DropdownMenuItem></>}
      </DropdownMenuContent>
    </DropdownMenu>
  </div>
}
const formatDate=(date:string)=>/^\d{4}-\d{2}-\d{2}$/.test(date)?date.split('-').reverse().join('/'):'—'
const text=(value:string)=>value.toLocaleLowerCase('es').normalize('NFD').replace(/\p{Diacritic}/gu,'')
const dateColumn = (id:'start'|'end',title:string):ColumnDef<DataGridFeatures,Work>=>({
  id,header:title,size:105,cell:({row})=><span className="text-muted-foreground whitespace-nowrap tabular-nums">{formatDate(row.original[id])}</span>,
})

function ChapterTable({chapter,visible,closed,controls,columns,selectedWork}: {chapter:Chapter;visible:Work[];closed:boolean;controls:ReactNode;columns:ColumnDef<DataGridFeatures,Work>[];selectedWork:string}) {
  const rowSelection=useMemo(()=>selectedWork?{[selectedWork]:true}:{},[selectedWork])
  const table=useTable({features:dataGridFeatures,manualPagination:true,enableSorting:false,data:visible,columns,getRowId:row=>row.key,
    enableRowSelection:true,state:{rowSelection}})
  const headingId='obra-seguimiento-'+chapter.key
  return <section aria-labelledby={headingId}>
    <ObraChapterBand headingId={headingId} title={chapter.title} tint={chapter.color} count={chapter.works.length} average={chapter.progress} controls={controls}/>
    {!closed&&(visible.length?<DataGrid table={table} recordCount={visible.length}
      tableLayout={{dense:true,rowBorder:true,headerBorder:true,headerBackground:false,columnsVisibility:false,columnsResizable:false,width:'fixed'}}
      tableClassNames={{
        bodyRow:'[&>td]:h-12 data-[state=selected]:bg-(--moderno-selection) data-[state=selected]:hover:bg-(--moderno-selection) data-[state=selected]:text-(--moderno-selection-text) data-[state=selected]:[&_[data-obra-work-title]]:text-(--moderno-selection-text)',
        edgeCell:'first:ps-3 last:pe-3 lg:first:ps-4 lg:last:pe-4',
      }}>
      <DataGridContainer className="overflow-x-auto"><div className="min-w-[795px]"><DataGridTable/></div></DataGridContainer>
    </DataGrid>:<p className="text-muted-foreground px-4 py-4 text-sm">Este capítulo todavía no tiene trabajos.</p>)}
  </section>
}
export function ProjectWorkFollowup({chapters,closed,onFold,onAction,onToggle,editable,container,emptyAction}: {
 chapters:Chapter[];closed:string[];onFold:(key:string)=>void;onAction:RecordActions;onToggle:(key:string,done:boolean)=>void;editable:boolean;container:HTMLElement;emptyAction?:ReactNode
}) {
  const [query,search]=useState(''),[chapter,filterChapter]=useState(''),[person,filterPerson]=useState(''),[state,filterState]=useState(''),[late,filterLate]=useState(false)
  const [selectedWork,selectWork]=useState('')
  const workAction=useCallback<RecordActions>((action,key)=>{
    if(action==='edit'&&key.startsWith('work:'))selectWork(key)
    onAction(action,key)
  },[onAction])
  const works=chapters.flatMap(entry=>entry.works)
  const assignees=[...new Set(works.map(work=>work.assignee).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'es'))
  const activeFilters=Boolean(query.trim()||chapter||person||state||late)
  const visible=chapters.filter(entry=>!chapter||chapter===entry.key).map(entry=>({chapter:entry,works:entry.works.filter(work=>
    (!person||work.assignee===person)&&(!state||work.status===state)&&(!late||work.late)&&
    text([work.title,work.description,work.assignee,entry.title].join(' ')).includes(text(query.trim()))
  )})).filter(entry=>entry.works.length||!activeFilters||!entry.chapter.works.length&&Boolean(chapter)&&!person&&!state&&!late&&!query.trim())
  const progress=works.length?Math.round(works.reduce((sum,work)=>sum+work.progress,0)/works.length):null
  const columns=useMemo<ColumnDef<DataGridFeatures,Work>[]>(()=>[
    {id:'done',size:54,header:()=> <span className="sr-only">Terminado</span>,cell:({row})=><Checkbox checked={row.original.done} disabled={!editable}
      aria-label={'Marcar como terminado '+row.original.title} onCheckedChange={done=>onToggle(row.original.key,done===true)}/>},
    {id:'name',header:'Trabajo',size:200,cell:({row})=><Button variant="link" size="sm" className="h-auto max-w-full justify-start p-0 text-start" data-obra-work-title onClick={()=>workAction('edit',row.original.key)}>
      <span className="truncate" title={row.original.title}>{row.original.title}</span></Button>},
    {id:'assignee',header:'Responsable o industrial',size:155,cell:({row})=><span className="block truncate" title={row.original.assignee}>{row.original.assignee||'—'}</span>},
    {id:'state',header:'Estado',size:160,cell:({row})=><WorkState work={row.original}/>},
    dateColumn('start','Inicio'),dateColumn('end','Fin'),
    {id:'progress',header:'Ejecución',size:147,cell:({row})=><CompletionCell completion={row.original.progress}/>},
    {id:'actions',header:'Acciones',size:74,cell:({row})=><WorkActions row={row.original} onAction={workAction} {...{editable,container}}/>},
  ],[workAction,onToggle,editable,container])
  const toolbarContent=<ObraFollowupToolbar searchQuery={query} setSearchQuery={search}>
    <WorkSelect label="Filtrar por capítulo" value={chapter} items={[{value:'',label:'Capítulos'},...chapters.map(entry=>({value:entry.key,label:entry.title}))]} onChange={filterChapter} container={container}/>
    <WorkSelect label="Filtrar por responsable" value={person} items={[{value:'',label:'Responsables'},...assignees.map(entry=>({value:entry,label:entry}))]} onChange={filterPerson} container={container}/>
    <WorkSelect label="Filtrar por estado" value={state} items={[{value:'',label:'Estados'},...Object.entries(workStatuses).map(([value,label])=>({value,label}))]} onChange={filterState} container={container}/>
    <Button type="button" variant={late?'secondary':'outline'} aria-pressed={late} onClick={()=>filterLate(!late)}>Retrasados</Button>
    {activeFilters&&<Button type="button" variant="ghost" onClick={()=>{search('');filterChapter('');filterPerson('');filterState('');filterLate(false)}}>Limpiar filtros</Button>}
  </ObraFollowupToolbar>
  return <ObraFollowupFrame toolbarContent={toolbarContent} metrics={<>
    <BoardMetric label="Trabajos" value={String(works.length)}/>
    <BoardMetric label="Avance de ejecución" value={progress===null?'—':progress+'%'} variant={progress===100?'success':progress===null?'secondary':'info'}/>
  </>}>
    {!visible.length?<Empty className="border-t"><EmptyHeader><EmptyTitle>{activeFilters?'No hay trabajos que coincidan':'Todavía no hay capítulos de obra'}</EmptyTitle></EmptyHeader>
      {!chapters.length&&emptyAction&&<EmptyContent>{emptyAction}</EmptyContent>}</Empty>:
      visible.map(entry=>{
        const row=entry.chapter,isClosed=closed.includes(row.key)
        return <ChapterTable key={row.key} chapter={row} visible={entry.works} closed={isClosed} columns={columns} selectedWork={selectedWork} controls={<>
          <Button size="icon-xs" type="button" variant="ghost" aria-expanded={!isClosed} aria-label={(isClosed?'Desplegar ':'Contraer ')+row.title} onClick={()=>onFold(row.key)}>
            {isClosed?<ChevronRightIcon/>:<ChevronDownIcon/>}</Button>
          <WorkActions row={row} index={chapters.indexOf(row)} total={chapters.length} {...{onAction,editable,container}}/>
        </>}/>
      })}
  </ObraFollowupFrame>
}
