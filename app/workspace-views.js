/* The ReUI screens use the current router, records and permissions. */
var ModernoWorkspaceViews=(()=>{
 'use strict';
 const selector='#moderno-workspace-view';
 const slotViews=new Set(['home','workspace','calendario']);
 const calendars=[
  {id:'agenda',name:'Agenda',color:'#525252'},
  {id:'tareas',name:'Tareas',color:'#2563eb'},
  {id:'obra',name:'Obra',color:'#c2410c'},
  {id:'diario',name:'Visitas de obra',color:'#0f766e'},
 ];
 const weekdays=[0,6], fridaySaturday=[5,6];
 const screens=new Map();
 const teamAvatars=new Map();
 let owner='', assets, failed=false, popups=null, taskProject=null;
 const identity=()=>JSON.stringify([typeof ESTUDIO_ID==='undefined'?'':ESTUDIO_ID,state.sessionUser?.id,state.sessionUser?.mail,_accessRole,state.brandFilter]);
 const active=view=>!_accessLoading&&state.view===view&&
  ['admin','miembro','colaborador'].includes(_accessRole)&&Boolean(state.sessionUser?.id||state.sessionUser?.mail)&&
  canView(view)&&document.getElementById('loginScreen')?.style.display!=='grid';
 const guarded=(view,scope,action)=>(...args)=>{
  if(!active(view)||scope!==identity()||document.querySelector('.overlay.open,dialog[open]'))return false;
  return action(...args);
 };
 const scopedProjects=()=>byBrand((state.projects||[]).filter(p=>!p.tpl&&p.status!=='Archivado'));
 const normalize=value=>String(value||'').toLowerCase().trim().normalize('NFD').replace(/\p{Diacritic}/gu,'');
 const initials=value=>String(value||'').trim().split(/\s+/).slice(0,2).map(part=>part.charAt(0)).join('').toUpperCase();
 const fmtDate=new Intl.DateTimeFormat('es-ES',{day:'numeric',month:'short'});
 const fmtTime=new Intl.DateTimeFormat('es-ES',{hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
 const iso=date=>WorkflowPolish.iso(date);
 const goodDate=value=>value instanceof Date&&Number.isFinite(value.getTime());
 const parseDate=(value,time='00:00')=>{
  if(!/^\d{4}-\d{2}-\d{2}$/.test(value||'')||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))return null;
  const date=new Date(value+'T'+time+':00');
  return goodDate(date)&&iso(date)===value?date:null;
 };
 function shift(date,days){
  const result=new Date(date);
  result.setDate(result.getDate()+days);
  return result;
 }
 function assigneePhotos(){
  const photo=window.ModernoHeaderPresence?.photo||(()=> '');
  const roster=teamMembers();
  const viewer=state.sessionUser;
  const records=(state.users||[]).filter(member=>member&&!member.removed);
  const presence=teamPresence?.snapshot();
  if(presence?.study===ESTUDIO_ID&&presence.key===viewer?.mail){
   for(const member of presence.members){
    teamAvatars.set(member.user,{name:normalize(member.name),avatar:photo(member.avatar)});
   }
  }
  const resolved=new Map();
  return name=>{
   const key=normalize(name);
   if(!key)return '';
   if(!resolved.has(key)){
    const matching=roster.filter(member=>normalize(member.name)===key||normalize(member.email)===key);
    let url='';
    if(matching.length<2){
     const email=normalize(matching[0]?.email);
     if(email?email===normalize(viewer?.mail):[viewer?.name,viewer?.mail].some(value=>normalize(value)===key))url=photo(viewer?.avatar);
     if(!url){
      const stored=records.filter(member=>email?normalize(member.email)===email:normalize(member.name)===key);
      if(stored.length===1)url=photo(stored[0].avatar)||photo(stored[0].avatar_url);
     }
     if(!url){
      const label=normalize(matching[0]?.name)||key;
      const peers=[...teamAvatars.values()].filter(member=>member.name===label);
      if(peers.length===1)url=peers[0].avatar;
     }
    }
    resolved.set(key,url);
   }
   return resolved.get(key);
  };
 }
 function closeTaskProject(entry=taskProject){
  if(!entry||taskProject!==entry)return;
  taskProject=null;
  entry.component?.unmount();
  entry.host.remove();
 }
 function pickTaskProject(column, projects, scope){
  if(taskProject)return;
  const mount=window.ModernoProfileComponent?.mountTaskProjectSheet;
  if(!mount){wsNewTask(column,projects);return;}
  const entry={host:document.createElement('div'),component:null};
  taskProject=entry;
  entry.host.className='workspace-task-project-host';
  entry.host.dataset.reuiModalOpen='';
  document.body.append(entry.host);
  const valid=()=>taskProject===entry&&active('workspace')&&identity()===scope;
  const recover=()=>queueMicrotask(()=>{
   if(!valid())return;
   closeTaskProject(entry);
   wsNewTask(column,scopedProjects());
  });
  try{
   entry.component=mount(entry.host,recover);
   entry.component.update({
    projects:projects.map(({id,num,name})=>({value:String(id),label:[num,name].filter(Boolean).join(' · ')})),
    onClose:()=>closeTaskProject(entry),
    onContinue:id=>{
     if(!valid())return;
     const project=scopedProjects().find(item=>String(item.id)===id);
     if(!project)return;
     closeTaskProject(entry);
     taskModal(project.id,-1,column);
    },
   });
  }catch(error){recover(error);}
 }
 function board(scope){
  const columns=new Set(KCOLS.map(([name])=>name)), map=new Map(), tasks=[];
  const photoFor=assigneePhotos();
  for(const project of scopedProjects()){
   for(const [index,task] of (project.tasks||[]).entries()){
    const id=project.id+':'+index+':'+(task.id??'');
    map.set(id,{project,index,task});
    const name=taskAssignees(task)[0], date=parseDate(task.due), due=ModernoDaily.due(task.due);
    const column=task.done?'listo':columns.has(task.col)?task.col:'pend';
    tasks.push({
     id,column,subject:String(task.title||'Sin título'),ticketId:String(project.num||''),company:String(project.name||'Proyecto'),
     search:normalize([task.title,project.name,project.num,project.client,...taskAssignees(task)].join(' ')),
     priority:task.important?'high':'normal',slaTimer:date?fmtDate.format(date):'Sin fecha',
     slaState:column==='listo'?'cleared':!date?'paused':due.kind==='overdue'?'risk':due.kind==='today'?'watch':'normal',
     assignee:name?{id:name,name,initials:initials(name),avatar:photoFor(name),role:''}:undefined,
    });
   }
  }
  function resolve(id){
   const record=map.get(id);
   if(record&&scopedProjects().includes(record.project)&&record.project.tasks?.[record.index]===record.task)return record;
   return null;
  }
  return {
   tasks,
   onOpen:guarded('workspace',scope,id=>{const record=resolve(id);if(record)taskModal(record.project.id,record.index);}),
   onNew:guarded('workspace',scope,column=>{
    const projects=scopedProjects();
    if(!columns.has(column))return;
    if(projects.length)pickTaskProject(column,projects,scope);
    else toast('Crea un proyecto para añadir tareas.');
   }),
   onMove:guarded('workspace',scope,(id,column)=>{
    const record=resolve(id);
    if(!record||!columns.has(column))return;
    const {project,task}=record, before=projectChangeStart(project), previous=task.col;
    task.col=column;
    if('done' in task)task.done=column==='listo';
    if(previous===column)persistSoon();
    else projectChangeEnd(project,before);
    render();
   }),
  };
 }
 function calendar(scope){
  const config=state.cal??={view:'mes',off:0,showTasks:true,g:false,a:false,events:[]};
  const events=[], records=new Map();
  function add(id,title,start,end,resourceId,record,options={}){
   if(!start||!end||end<=start)return;
   records.set(id,record);
   const color=calendars.find(calendar=>calendar.id===resourceId).color;
   events.push({
    id,title:String(title||'Actividad'),start,end,resourceId,color,allDay:true,
    readOnly:true,draggable:false,resizable:false,...options,
   });
  }
  for(const project of scopedProjects()){
   for(const [index,task] of (project.tasks||[]).entries()){
    const start=parseDate(task.due);
    if(start)add('task:'+project.id+':'+index,task.title,start,shift(start,1),'tareas',{project,index,ref:task,kind:'task'});
   }
   for(const row of ModernoProjectWork.calendarRows(project)){
    const start=parseDate(row.start),end=parseDate(row.end);
    if(start&&end)add('obra:'+project.id+':'+row.key,row.title,start,shift(end,1),'obra',
     {...row,project},{readOnly:false,draggable:true,resizable:true,color:row.color});
   }
   if(projectDiaryAccess())for(const visit of projectDiaryEntries(project)){
    const start=parseDate(visit.date);
    if(start&&visit.id)add('diary:'+project.id+':'+visit.id,'Visita de obra · '+project.name,start,shift(start,1),'diario',{project,ref:visit,kind:'diary'});
   }
  }
  for(const [index,event] of (config.events||[]).entries()){
   const inferred=/\b([01]\d|2[0-3]):[0-5]\d\b/.exec(String(event.title||''))?.[0];
   const time=event.allDay===true?'':event.startTime||inferred||'';
   const start=parseDate(event.date,time||'00:00');
   if(!start)continue;
   const end=event.endTime&&time?parseDate(event.endDate||event.date,event.endTime):
    time?new Date(start.getTime()+3600000):shift(parseDate(event.endDate)||start,1);
   const editable=!event.src;
   add('event:'+index,event.title,start,end,'agenda',{kind:'event',index,ref:event},{
    allDay:!time,readOnly:!editable,draggable:editable,resizable:editable,
    data:{description:event.description,location:event.location},
   });
  }
  function resolve(id){
   const record=records.get(id);
   if(!record)return null;
   if(record.kind==='event')return state.cal.events?.[record.index]===record.ref?record:null;
   if(!scopedProjects().includes(record.project))return null;
   if(record.kind==='diary')return projectDiaryEntries(record.project).includes(record.ref)?record:null;
   if(record.kind==='phase'||record.kind==='work')return ModernoProjectWork.calendarRows(record.project).some(row=>row.key===record.key&&row.start===record.start&&row.end===record.end)?record:null;
   return record.project.tasks?.[record.index]===record.ref?record:null;
  }
  async function change(previous,next){
   // Calendar drag, row edit and the details sheet each commit one change.
   const after=new Map(next.map(event=>[event.id,event]));
   const changes=previous.filter(event=>after.get(event.id)!==event);
   const known=new Set(previous.map(event=>event.id));
   const added=next.filter(event=>!known.has(event.id));
   if(changes.length+added.length!==1)return;
   const old=changes[0], updated=old?after.get(old.id):added[0], record=old?resolve(old.id):null;
   if(old&&!record||old?.readOnly)return;
   if(!updated){
    if(record.kind!=='event'||record.ref.src)return;
    state.cal.events.splice(record.index,1);
   }else{
    if(!goodDate(updated.start)||!goodDate(updated.end)||updated.end<=updated.start)return;
    const date=iso(updated.start), endDate=iso(updated.allDay?shift(updated.end,-1):updated.end);
    if(record?.kind==='phase'||record?.kind==='work'){
     if(!updated.allDay||updated.resourceId!=='obra')return;
     try{
      await ModernoProjectWork.persist(record.project,{type:'dates',key:record.key,value:{start:date,end:endDate,beforeStart:record.start,beforeEnd:record.end}},
       ()=>active('calendario')&&scope===identity()&&resolve(old.id)===record);
      if(active('calendario')&&scope===identity())render();
     }catch(error){if(active('calendario')&&scope===identity()){render();toast(error.message);}}
     return;
    }else{
     if(updated.resourceId!=='agenda'||record&&record.kind!=='event'||record?.ref.src)return;
     const fields={
      title:String(updated.title||'Sin título'),date,endDate,allDay:Boolean(updated.allDay),src:null,
      startTime:updated.allDay?'':fmtTime.format(updated.start),endTime:updated.allDay?'':fmtTime.format(updated.end),
      description:String(updated.data?.description||''),location:String(updated.data?.location||''),
     };
     if(record)Object.assign(record.ref,fields);
     else (state.cal.events||=[]).push(fields);
    }
   }
   persistSoon();
   render();
  }
  return {
   events,calendars,hidden:[...(!config.showTasks?['tareas']:[]),...(config.showObra===false?['obra']:[])],
   weekendDays:state.account?.weekend==='vs'?fridaySaturday:weekdays,
   onChange:guarded('calendario',scope,change),
   onOpen:guarded('calendario',scope,event=>{
    const record=resolve(event.id);
    if(!record||record.kind==='event'||record.kind==='work')return false;
    if(record.kind==='task')taskModal(record.project.id,record.index);
    else if(record.kind==='diary')projectDiaryOpen(record.project.id,record.ref.id);
    else obraPlanModal(record.project.id,record.index);
    return true;
   }),
  };
 }
 function chat(){
  const member=state.sessionUser, name=member.name||member.mail||'Usuario';
  return {viewer:{name,initials:initials(name),avatar:window.ModernoHeaderPresence?.photo?.(member.avatar)||''},session:window.ModernoSecretaryCorner};
 }
 function markup(view){
  return '<div id="moderno-workspace-view" data-screen="'+view+'"></div>';
 }
 function load(){
  assets??=Promise.all([
   ['link','href','/brand/reui-workspace.css?v=2101'],
   ['script','src','/reui-workspace.js?v=2101'],
  ].map(([tag,attr,url])=>new Promise((resolve,reject)=>{
   const element=document.createElement(tag);
   if(tag==='link')element.rel='stylesheet';
   element[attr]=url;
   element.onload=resolve;
   element.onerror=reject;
   document.head.append(element);
  }))).then(refresh,fail);
 }
 function clear(view){
  const record=screens.get(view);
  if(!record)return;
  screens.delete(view);
  record.component.unmount();
  record.host.remove();
 }
 function fail(error){
  failed=true;
  for(const view of screens.keys())clear(view);
  const slot=document.querySelector(selector);
  console.warn('Se conserva la vista anterior de Moderno.app.',error);
  if(slot)render();
 }
 function reveal(slot){
  slot.dataset.live='true';
 }
 function refresh(){
  try{
   const scope=identity(), view=state.view, slot=document.querySelector(selector);
   if(taskProject&&(scope!==owner||!active('workspace')))closeTaskProject();
   if(scope!==owner){
    for(const key of screens.keys())clear(key);
    teamAvatars.clear();
    owner=scope;
   }
   for(const key of screens.keys())if(key!==view&&key!=='home')clear(key);
   if(failed||!slotViews.has(view)||slot?.dataset.screen!==view||!active(view)){
    if(!active(view)&&view==='home')clear('home');
    return;
   }
   if(view==='home'&&!window.ModernoSecretaryCorner)return;
   if(!window.ModernoReuiWorkspace){load();return;}
   if(!popups){
    popups=document.createElement('div');
    popups.id='moderno-workspace-popups';
    popups.className='reui-workspace-ui';
    document.body.append(popups);
   }
   let record=screens.get(view);
   if(!record){
    const host=document.createElement('div');
    host.className='reui-workspace-ui';
    host.dataset.workspaceScreen=view;
    record={
     host,ready:false,
     component:ModernoReuiWorkspace.mount(host,()=>{record.ready=true;if(host.isConnected)reveal(host.parentElement);},fail),
    };
    screens.set(view,record);
   }
   slot.append(record.host);
   if(record.ready)reveal(slot);
   record.component.update({view,props:view==='workspace'?board(scope):view==='calendario'?calendar(scope):chat()});
  }catch(error){fail(error);}
 }
 const taskView=vWorkspace, calendarView=vCalendar;
 vWorkspace=function(){return !failed&&active('workspace')?markup('workspace'):taskView.apply(this,arguments);};
 vCalendar=function(){return !failed&&active('calendario')?markup('calendario'):calendarView.apply(this,arguments);};
 const renderView=render;
 render=function(){const result=renderView.apply(this,arguments);refresh();return result;};
 document.addEventListener('moderno:secretary-corner-ready',refresh);
 document.addEventListener('moderno:team-presence',()=>{if(active('workspace'))refresh();});
 refresh();
 return {home:()=>!failed&&active('home')?markup('home'):''};
})();
