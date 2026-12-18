import { useEffect, useMemo, useRef, useState } from 'react'
import { addDays, differenceInCalendarDays, format, isMatch, isValid, parseISO, startOfDay } from 'date-fns'
import { es } from 'date-fns/locale/es'
import { CalendarRangeIcon, DownloadIcon, EllipsisIcon, FolderOpenIcon, PlusIcon, SaveIcon, Settings2Icon, Share2Icon } from 'lucide-react'
import { CalendarPortal } from './calendar-ui/portal'
import { mountComponent } from './component-host'
import { ProjectTimeline, WorkResourceLabel } from './licensed/project-work-gantt/layout'
import { WorkViewSelector } from './licensed/project-work-followup/layout'
import { Button } from './vendor/reui/button'
import { Empty, EmptyContent, EmptyHeader, EmptyTitle, EmptyMedia } from './vendor/reui/empty-nova'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from './vendor/reui/dropdown-menu'
import type { GanttColumn } from './vendor/reui/gantt/gantt'
import type { GanttEvent, GanttProposedUpdate, GanttResource, GanttSlotDraft } from './vendor/reui/gantt/gantt-types'
import { ProjectWorkFollowup, WorkActions, WorkState, type Chapter, type Work, type RecordActions } from './project-work-followup'
import { ProjectWorkForm, type WorkAction, type WorkDialog, type WorkViewContext } from './project-work-form'
import { ProjectWorkImport } from './project-work-import'

const i18n = { labels: {
  today: 'Hoy', previous: 'Periodo anterior', next: 'Periodo siguiente', allDay: 'Todo el día',
  loading: 'Cargando obra', resources: 'Capítulos y trabajos', goToDate: 'Ir a una fecha',
  selectView: 'Escala del cronograma', zoomIn: 'Acercar', zoomOut: 'Alejar', resizePanel: 'Ajustar panel',
  progress: (percent: number) => percent + '% de ejecución',
  durationDays: (days: number) => days === 1 ? '1 día' : days + ' días',
  jumpToBar: (title: string) => 'Ver ' + title, continues: 'continúa',
  scheduleHint:'Planificar',scheduleHintDrag:'Arrastra para planificar',
  scales: { day: 'Día', week: 'Semana', month: 'Mes', quarter: 'Trimestre', year: 'Año' },
} }
const iso=(value:Date)=>format(value,'yyyy-MM-dd')
const readDate = (value: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !isMatch(value, 'yyyy-MM-dd')) return undefined
  const date = parseISO(value)
  return isValid(date) ? date : undefined
}
const zoomRange = { min: 0.5, max: 3 }
type Props = {
  container: HTMLElement;chapters: Chapter[];context: WorkViewContext;editable: boolean;busy: boolean;treeDefault:number
  importOptions: Omit<Parameters<typeof ProjectWorkImport>[0], 'container'|'onImport'|'onClose'>
  share:string;versions:Record<string,string>;exportable:boolean
  onContext: (patch: Partial<WorkViewContext>) => void;onCommit:(action:WorkAction)=>Promise<void>;onExport:()=>void
}
type Node = {row:Chapter|Work;chapter:boolean;start?:Date;end?:Date;index:number}
function timelineData(chapters: Chapter[],editable:boolean) {
  const events: GanttEvent[] = [],resources: GanttResource[] = [],selected: string[] = []
  const nodes = new Map<string,Node>()
  let earliest: Date | undefined
  function resource(row: Chapter | Work, chapter: boolean,index:number,children?: GanttResource[]): GanttResource {
    const start=readDate(row.start),end=readDate(row.end)
    nodes.set(row.key, {row,chapter,start,end,index})
    if ('done' in row&&row.done) selected.push(row.key)
    if (start && end && end >= start) {
      if (!earliest || start < earliest) earliest = start
      events.push({ id:row.key,resourceId:row.key,title:row.title,start,end:addDays(end,1),allDay:true,
        readOnly:!editable,color:row.color,progress:row.progress??undefined,
      })
    }
    return { id:row.key,title:row.title,color:row.color,children }
  }
  for(const [index,chapter] of chapters.entries()){
    const children=chapter.works.map((work,i)=>resource(work,false,i))
    resources.push(resource(chapter,true,index,children))
  }
  return {events,resources,selected,nodes,earliest}
}
function gestureDates(update:GanttProposedUpdate,node:Node){
  if(!node.start||!node.end||!isValid(update.start)||!isValid(update.end)||update.end<=update.start)return null
  if(update.resourceId&&update.resourceId!==node.row.key)return null
  let start=iso(update.start),end=iso(addDays(update.end,-1))
  if(update.source==='drag'||update.source==='keyboard')end=iso(addDays(update.start,differenceInCalendarDays(node.end,node.start)))
  else if(update.source==='resize-start')end=node.row.end
  else if(update.source==='resize-end')start=node.row.start
  return end<start?null:{start,end,beforeStart:iso(update.event.start),beforeEnd:iso(addDays(update.event.end,-1))}
}
function slotDates(slot:GanttSlotDraft){
  const endDay=startOfDay(slot.end)
  return {start:iso(slot.start),end:iso(endDay.getTime()===slot.end.getTime()&&endDay>startOfDay(slot.start)?addDays(endDay,-1):endDay)}
}

function ProjectWorkGantt({chapters,context,editable,busy,treeDefault,versions,importOptions,share,exportable,onContext,onCommit,onExport,container}:Props) {
  const {events,resources,selected,nodes,earliest}=useMemo(()=>timelineData(chapters,editable),[chapters,editable])
  const date=useMemo(()=>readDate(context.date)??earliest??new Date(),[context.date,earliest])
  const [dialog,open]=useState<WorkDialog|'import'|null>(null),[error,setError]=useState('')
  const busyRef=useRef(false)
  useEffect(()=>{
    const root=container.getRootNode()
    if(!(root instanceof ShadowRoot)||!dialog)return
    root.host.setAttribute('data-obra-editor','')
    return ()=>root.host.removeAttribute('data-obra-editor')
  },[container,dialog])
  async function commit(change:WorkAction) {
    if(!editable||busy||busyRef.current)throw Error('Espera a que termine el guardado actual.')
    busyRef.current=true;setError('')
    try{await onCommit(change)}finally{busyRef.current=false}
  }
  const run=(change:WorkAction)=>{void commit(change).catch(cause=>setError(cause instanceof Error?cause.message:'No se pudo guardar el cambio.'))}
  const createChapter=()=>open({kind:'chapter',action:{type:'chapter'}})
  const importChapters=()=>open('import')
  const importButton=<Button type="button" variant="outline" disabled={busy} onClick={importChapters}><FolderOpenIcon aria-hidden="true"/>Importar capítulos</Button>
  function edit(key:string,range?:{start:string;end:string}){
    const current=nodes.get(key)
    if(!current)return
    open({...current.row,...range,kind:current.chapter?'chapter':'work',action:{type:current.chapter?'chapter':'work',key,expected:versions[key]}})
  }
  const recordAction:RecordActions=(action,key)=>{
    const current=nodes.get(key);if(!current)return
    if(action==='edit'){edit(key);return}
    if(!editable||busy)return
    if(action==='add'){open({kind:'work',chapter:key,action:{type:'work'}});return}
    if(action==='delete'){open({kind:'delete',title:current.row.title,action:{type:'delete',key,expected:versions[key]}});return}
    if(action==='duplicate'){run({type:'duplicate',key,expected:versions[key]});return}
    run({type:'reorder',key,value:{step:action==='up'?-1:1}})
  }
  function changeSelected(next: string[]) {
    if(!editable||busy)return
    const removed=selected.find(key=>!next.includes(key)),added=next.find(key=>!selected.includes(key))
    const key=removed??added
    if(key&&nodes.get(key)?.chapter===false)run({type:'toggle',key,value:{done:added===key}})
  }
  const onToggle=(key:string,done:boolean)=>run({type:'toggle',key,value:{done}})
  const columns:GanttColumn[]=[
    {id:'status',title:'Estado',width:103,render:({resource})=>{
      const node=nodes.get(resource.id)
      return node&&!node.chapter&&<WorkState work={node.row as Work}/>
    }},
    ...(['start','end'] as const).map<GanttColumn>(key=>({id:key,title:key==='start'?'Inicio':'Fin',width:64,render:({resource})=>{
      const value=nodes.get(resource.id)?.[key]
      return <Button type="button" variant="link" size="xs" className="text-muted-foreground h-auto min-w-0 justify-start p-0"
        aria-label={`Editar ${key==='start'?'inicio':'fin'} de ${resource.title}`} title={value?format(value,'dd/MM/yyyy'):undefined}
        onClick={event=>{event.stopPropagation();edit(resource.id)}}>{value?format(value,'d MMM',{locale:es}):'—'}</Button>
    }})),
  ]
  const canEdit=editable&&!busy
  function proposal(update:GanttProposedUpdate){
    const node=nodes.get(String(update.event.id))
    return canEdit&&node&&update.allDay?gestureDates(update,node):null
  }
  const total=chapters.flatMap(chapter=>chapter.works)
  const percent=total.length?Math.round(total.reduce((sum,work)=>sum+work.progress,0)/total.length):null

  return <CalendarPortal.Provider value={container}>
    <div className={`obra-workspace flex min-w-0 flex-col ${context.view==='followup'?'h-[var(--studio-tool-height,auto)]':''}`}>
      <div className="border-border bg-background flex shrink-0 flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          {editable&&<Button type="button" disabled={busy} onClick={createChapter}><PlusIcon aria-hidden="true"/>Nuevo capítulo</Button>}
          {editable&&importButton}
          {context.view==='timeline'&&percent!==null&&<span className="text-muted-foreground px-1 text-xs tabular-nums">{percent}% de ejecución</span>}
        </div>
        <div className="ms-auto flex items-center gap-2">
          <WorkViewSelector value={context.view} onChange={view=>onContext({view})}/>
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button type="button" variant="outline" size="icon" aria-label="Acciones de Obra"/>}><EllipsisIcon aria-hidden="true"/></DropdownMenuTrigger>
            <DropdownMenuContent container={container} align="end">
              {editable&&<>
                <DropdownMenuItem disabled={busy} onClick={importChapters}><FolderOpenIcon/>Cargar plantilla de obra</DropdownMenuItem>
                <DropdownMenuItem disabled={!chapters.length||busy} onClick={()=>open({kind:'save-template',title:'Obra',action:{type:'save-template'}})}><SaveIcon/>Guardar como plantilla</DropdownMenuItem>
              </>}
              <DropdownMenuItem disabled={!exportable} onClick={onExport}><DownloadIcon/>Exportar cronograma</DropdownMenuItem>
              <DropdownMenuItem disabled={!share} onClick={()=>open({kind:'share'})}><Share2Icon/>Compartir con contratistas</DropdownMenuItem>
              <DropdownMenuSeparator/>
              <DropdownMenuItem onClick={()=>open({kind:'settings'})}><Settings2Icon/>Ajustes de planificación</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      {error&&<p role="alert" className="text-destructive px-4 py-2 text-sm">{error}</p>}
      {context.view==='followup'?<ProjectWorkFollowup {...{chapters,container,editable:canEdit,onAction:recordAction,onToggle}}
        emptyAction={editable?importButton:undefined}
        closed={context.closed} onFold={key=>onContext({closed:context.closed.includes(key)?context.closed.filter(item=>item!==key):[...context.closed,key]})}/>:
        <ProjectTimeline events={events} resources={resources} date={date} scale={context.scale} locale={es} weekStartsOn={1}
          selectedRows={selected} onSelectedRowsChange={changeSelected} rowCheckboxes={editable}
          collapsedGroups={context.closed} onCollapsedGroupsChange={closed=>onContext({closed})}
          onDateChange={value=>onContext({date:iso(value)})} onScaleChange={scale=>onContext({scale})}
          zoom={context.zoom} onZoomChange={zoom=>onContext({zoom})} zoomControl zoomRange={zoomRange}
          treePanel={{width:context.treeWidth??treeDefault,minWidth:155,resizable:true,onWidthChange:treeWidth=>onContext({treeWidth})}}
          columns={columns} interactions={{drag:canEdit,resize:canEdit,selectSlot:canEdit}} scheduleMode="single" i18n={i18n}
          scrollbars="custom" interval={60} snapDuration={60} barLabel="outside" timelineLines="both"
          offscreenIndicators infiniteScroll summaryBars nowIndicator offDays
          navButtonVariant="ghost" navButtonSize="sm"
          parentScheduling displayScheduleHint={canEdit} displayCreateTaskHint={false} dragCreate={canEdit}
          enforceCanDropEvent canDropEvent={update=>Boolean(proposal(update))}
          onEventUpdate={update=>{const value=proposal(update);if(value)run({type:'dates',key:String(update.event.id),value});return false}}
          onSelectSlot={slot=>{if(canEdit&&slot.resourceId)edit(slot.resourceId,slotDates(slot))}}
          onEventClick={(occurrence,event)=>{
            if(event.target instanceof Element&&event.target.closest('[data-slot=gantt-resize-handle]'))return
            edit(String(occurrence.event.id))
          }}
          renderResourceLabel={({resource})=>{
            const node=nodes.get(resource.id)
            if(!node)return null
            const row=node.row
            return <div className="flex min-w-0 flex-1 items-center justify-between gap-1">
              <div className="min-w-0 flex-1"><WorkResourceLabel title={row.title} chapter={node.chapter} done={'done' in row&&row.done} rollup={node.chapter?row.progress:null}/></div>
              <WorkActions {...{row,onAction:recordAction,container,index:node.index,total:chapters.length,editable:canEdit}}/>
            </div>
          }}>
          {chapters.length===0?<Empty className="flex-1 border-0"><EmptyHeader><EmptyMedia variant="icon"><CalendarRangeIcon aria-hidden="true"/></EmptyMedia>
            <EmptyTitle>Todavía no hay capítulos de obra</EmptyTitle></EmptyHeader>{editable&&<EmptyContent>{importButton}</EmptyContent>}</Empty>:undefined}
        </ProjectTimeline>}
      {dialog==='import'?<ProjectWorkImport {...importOptions} container={container}
        onImport={chapters=>commit({type:'import',value:{chapters}})} onClose={()=>open(null)}/>:
        dialog&&<ProjectWorkForm {...{chapters,container,context,onContext,commit,share,editable}} modal={dialog} onClose={()=>open(null)}/>}
    </div>
  </CalendarPortal.Provider>
}

export function mount(host: HTMLElement, onError?: () => void, onReady?: () => void) {
  return mountComponent(host,ProjectWorkGantt,onError,onReady)
}
