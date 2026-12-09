import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';
import workCore from '../app/project-work-core.js';
const source=fs.readFileSync(new URL('../app/calendar-ui.js',import.meta.url),'utf8');
const html=fs.readFileSync(new URL('../app/index.html',import.meta.url),'utf8');
const nativeDrop=html.slice(html.indexOf('function calSpanDrop('),html.indexOf('/* Filtro de proyecto del calendario:'));
function fixture({work=false}={}){
 let props,hidden=false;const calls=[];
 const target={append(){}},native={setAttribute(){hidden=true;},removeAttribute(){hidden=false;},set hidden(v){hidden=v;}};
 const host=()=>({className:'',dataset:{reuiReady:'true'},remove(){},isConnected:true});
 const mount=()=>({update(p){props=p;},unmount(){calls.push(['unmount']);}});
 const state={view:'calendario',sessionUser:{id:'fictional'},myRole:'admin',brandFilter:'a',account:{weekend:'vs',showWeekends:false},cal:{view:'mes',off:0,showTasks:true,showObra:true,events:[{title:'Cita ficticia 10:30',date:'2026-10-22'},{title:'Fecha inválida',date:'2026-02-31'}]},projects:[{id:1,brand:'a',num:'PR-1',name:'Ficticio',tasks:[{title:'Entrega',due:'2026-10-22'},{title:'Inválida',due:'2026-02-31'}],obraF:[{name:'Fase',start:'2026-10-20',end:'2026-10-24'}]},{id:2,brand:'b',name:'Otro ámbito',tasks:[{title:'No visible',due:'2026-10-22'}]},{id:3,brand:'a',tpl:true},{id:4,brand:'a',status:'Archivado'}]};
 if(work){state.view='proyecto';state.projTab='calobra';state.currentProject=1;}
 const iso=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
 const ctx=vm.createContext({crypto:webcrypto,ModernoProjectWorkCore:workCore,ModernoDaily:{escape:s=>String(s)},modal:s=>calls.push(['modal',s]),closeModal:()=>calls.push(['close']),state,ESTUDIO_ID:'fictional',_accessRole:'admin',_accessLoading:false,_calDrag:null,Date,console,queueMicrotask,
  window:{ModernoCalendarComponent:{mount}},ModernoCalendarComponent:{mount},document:{getElementById:()=>target,querySelector:s=>s==='.calendar-native'?native:null,createElement:host,head:{append(){assert.fail('No network needed');}}},
  canView:()=>true,byBrand:items=>items.filter(p=>p.brand===state.brandFilter),WorkflowPolish:{iso,eventInfo:d=>calls.push(['event',d])},
  taskAssignees:t=>t.assignees||[],projectDiaryAccess:()=>ctx._accessRole==='admin',
  projectDiaryEntries:p=>(p.events||[]).filter(e=>e.cat==='diario-obra'),projectDiaryOpen:(...a)=>calls.push(['diary',...a]),
  vCalendar:()=>'<calendar-original>',render(){calls.push(['render']);},calProjMatch:q=>state.projects.find(p=>p.id===1&&q==='PR-1'),
  taskModal:(...a)=>calls.push(['task',...a]),obraPlanModal:(...a)=>calls.push(['phase',...a]),calDayMenu:d=>calls.push(['day',d]),calNew:()=>calls.push(['new']),toast:m=>calls.push(['toast',m]),persistSoon:()=>calls.push(['persist']),obraSnap:id=>calls.push(['snap',id])
 });vm.runInContext(nativeDrop,ctx);vm.runInContext(source,ctx);return {ctx,state,calls,props:()=>props,hidden:()=>hidden};
}
test('calendar adapter preserves records, inclusive phase end, timed appointments and project scope',()=>{
 const f=fixture(),before=JSON.stringify(f.state),p=f.props();
 assert.equal(p.events.length,3);assert.deepEqual(Array.from(p.events,e=>e.title),['Entrega','Fase','Cita ficticia 10:30']);assert.equal(p.projects.length,1);
 assert.equal(p.events[1].end.getDate(),25);assert.equal(p.events[0].allDay,true);assert.equal(p.events[0].draggable,false);assert.equal(p.events[2].allDay,false);assert.equal(p.events[2].start.getHours(),10);assert.equal(p.events[2].start.getMinutes(),30);
 assert.equal(p.showWeekends,false);assert.deepEqual([...p.weekendDays],[5,6]);assert.equal(JSON.stringify(f.state),before);assert.equal(f.calls.length,0);
});
test('calendar actions delegate to native forms and reject stale or out-of-scope records',()=>{
 const f=fixture(),p=f.props();p.onEventClick({event:p.events[0]});p.onEventClick({event:p.events[1]});p.onEventClick({event:p.events[2]});
 assert.deepEqual(f.calls,[['task',1,0],['phase',1,0],['event','2026-10-22']]);
 f.state.projects[0].tasks.splice(0,1);p.onEventClick({event:p.events[0]});assert.equal(f.calls.length,3);
 f.state.brandFilter='b';p.onEventClick({event:p.events[1]});p.onNew();assert.equal(f.calls.length,3);
});
test('phase moves retain local dates across the autumn DST boundary using the existing write handler',async()=>{
 const previous=process.env.TZ;process.env.TZ='Europe/Madrid';
 try{const f=fixture(),event=f.props().events.find(e=>e.data.kind==='phase');const u={event,source:'drag',allDay:true,start:new Date('2026-10-24T00:00:00'),end:new Date('2026-10-29T00:00:00')};assert.equal(f.props().canDropEvent(u),true);assert.equal(f.props().onEventUpdate(u),false);await Promise.resolve();
  assert.equal(f.state.projects[0].obraF[0].start,'2026-10-24');assert.equal(f.state.projects[0].obraF[0].end,'2026-10-28');assert.equal(f.calls.filter(c=>c[0]==='persist').length,1);
 }finally{if(previous===undefined)delete process.env.TZ;else process.env.TZ=previous;}
});
test('resizing preserves the inclusive end and rejects left resize, tasks, invalid ranges and stale phase proposals',async()=>{
 const f=fixture(),event=f.props().events.find(e=>e.data.kind==='phase'),base={event,source:'resize-end',allDay:true,start:new Date('2026-10-20T00:00:00'),end:new Date('2026-10-28T00:00:00')};
 for(const u of [{...base,source:'resize-start'},{...base,allDay:false},{...base,end:base.start},{...base,event:f.props().events[0]}])assert.equal(f.props().canDropEvent(u),false);
 f.props().onEventUpdate(base);await Promise.resolve();assert.equal(f.state.projects[0].obraF[0].end,'2026-10-27');assert.equal(f.props().canDropEvent(base),false);
});
test('navigation settings and disabling the presentation never persist calendar records',()=>{
 const f=fixture(),before=JSON.stringify({projects:f.state.projects,events:f.state.cal.events});f.props().onView('week');f.props().onDate(new Date('2027-01-01T00:00:00'));f.props().onToggle('showTasks');f.ctx.ModernoCalendarUI.setEnabled(false);
 assert.equal(f.hidden(),false);assert.equal(JSON.stringify({projects:f.state.projects,events:f.state.cal.events}),before);assert.equal(f.calls.filter(c=>c[0]==='persist').length,0);
});

test('calendar callbacks cannot act through a loading session, external role, changed identity or an open form',()=>{
 for(const mode of ['loading','role','identity','form']){const f=fixture(),p=f.props();if(mode==='loading')f.ctx._accessLoading=true;else if(mode==='role')f.ctx._accessRole='cliente';else if(mode==='identity')f.state.sessionUser.id='different';else{const original=f.ctx.document.querySelector;f.ctx.document.querySelector=s=>s==='.overlay.open,dialog[open]'?{}:original(s);}
  p.onNew();p.onEventClick({event:p.events[0]});assert.equal(f.calls.some(c=>['new','task','phase','persist'].includes(c[0])),false);
 }
});


test('work calendar exposes current project tasks and phases and keeps global calendar settings unchanged',()=>{
 const f=fixture({work:true}),before=JSON.stringify(f.state),p=f.props();
 assert.equal(p.work,true);assert.deepEqual(Array.from(p.events,e=>e.title),['Entrega','Fase']);assert.equal(p.projects.length,1);
 p.onView('days');p.onDate(new Date('2027-01-03T00:00:00'));p.onFilter('');p.onToggle('showTasks');
 assert.equal(f.props().view,'days');assert.equal(JSON.stringify(f.state),before);assert.equal(f.calls.length,0);
 f.ctx.ModernoCalendarUI.setEnabled(false);assert.equal(f.hidden(),false);
});
test('work dates appear once in the calendar and follow Obra without changing appointments or tasks',()=>{
 const f=fixture({work:true}),project=f.state.projects[0],phase=project.obraF[0];
 phase.items=[
  {id:'work-1',t:'Acabados',start:'2026-10-24',end:'2026-10-26',status:'in-progress:42',done:false},
  {id:'work-2',t:'Sin fecha',done:false},
 ];
 f.ctx.render();
 const first=f.props().events.filter(event=>event.data.kind==='work');
 assert.equal(first.length,1);
 assert.equal(first[0].title,'Acabados');
 assert.equal(first[0].end.getDate(),27);
 assert.equal(first[0].draggable,false);
 const projectWork=workCore.snapshot(project).chapters[0].works[0];
 const beforeCalendar=JSON.stringify(f.state.cal.events),beforeTasks=JSON.stringify(project.tasks);
 const update=workCore.applyChanges(project,{kind:'schedule',key:projectWork.key,
  start:'2026-10-26',end:'2026-10-27',previousStart:'2026-10-24',previousEnd:'2026-10-26'});
 assert.equal(update.ok,true);
 project.obraF=update.changed.obraF;
 f.ctx.render();
 const changed=f.props().events.filter(event=>event.data.kind==='work');
 assert.equal(changed.length,1);
 assert.equal(changed[0].id,first[0].id);
 assert.equal(changed[0].start.getDate(),26);
 assert.equal(changed[0].end.getDate(),28);
 assert.equal(JSON.stringify(f.state.cal.events),beforeCalendar);
 assert.equal(JSON.stringify(project.tasks),beforeTasks);
 f.props().onToggle('showObra');
 assert.ok(!f.props().events.some(event=>event.data.kind==='work'));
});
test('the diary projection uses the same visit record without exposing its contents or enabling rescheduling',()=>{
 const f=fixture({work:true});
 const record={id:'visit-example',cat:'diario-obra',date:'2026-10-22',txt:'Notas privadas'};
 f.state.projects[0].events=[record];f.ctx.render();const p=f.props();
 const event=p.events.find(e=>e.data.kind==='diary');
 assert.equal(event.title,'Visita de obra · Ficticio');assert.equal(event.draggable,false);
 assert.equal(p.canDropEvent({event,source:'drag',allDay:true,start:event.start,end:event.end}),false);
 p.onEventClick({event});assert.deepEqual(f.calls.at(-1),['diary',1,record.id]);
 p.onToggle('showDiary');assert.equal(f.props().events.some(e=>e.data.kind==='diary'),false);
 assert.equal(f.state.projects[0].events[0],record);
});
test('old work calendar callbacks cannot edit another project, another section or another session',async()=>{
 for(const mode of ['project','section','session','loading']){
  const f=fixture({work:true}),p=f.props(),event=p.events.find(e=>e.data.kind==='phase'),before=JSON.stringify(f.state.projects);
  if(mode==='project')f.state.currentProject=2;else if(mode==='section')f.state.projTab='obra';else if(mode==='session')f.state.sessionUser.id='other';else f.ctx._accessLoading=true;
  p.onNew();p.onEventClick({event});p.onEventUpdate({event,source:'drag',allDay:true,start:new Date('2026-10-24T00:00:00'),end:new Date('2026-10-29T00:00:00')});await Promise.resolve();
  assert.equal(JSON.stringify(f.state.projects),before);assert.equal(f.calls.filter(c=>['modal','phase','persist'].includes(c[0])).length,0);
 }
});
test('work phase creation validates inclusive dates and delegates persistence without changing other records',()=>{
 const f=fixture({work:true}),other=JSON.stringify(f.state.projects.slice(1)),events=JSON.stringify(f.state.cal.events),alert={textContent:''};
 f.props().onNew();assert.match(f.calls[0][1],/Nueva fase de obra/);
 const form={elements:{title:{value:'Fase nueva'},start:{value:'2026-10-24'},end:{value:'2026-10-23'}},querySelector:()=>alert};
 assert.equal(f.ctx.ModernoCalendarUI.savePhase(form),false);assert.equal(f.state.projects[0].obraF.length,1);
 form.elements.end.value='2026-10-28';assert.equal(f.ctx.ModernoCalendarUI.savePhase(form),true);
 const phase=f.state.projects[0].obraF[1];assert.equal(phase.start,'2026-10-24');assert.equal(phase.end,'2026-10-28');assert.ok(phase.id);assert.equal(f.calls.filter(c=>c[0]==='persist').length,1);
 assert.equal(JSON.stringify(f.state.projects.slice(1)),other);assert.equal(JSON.stringify(f.state.cal.events),events);assert.equal(f.ctx.ModernoCalendarUI.savePhase(form),false);
});
test('leaving the work calendar between a drag callback and its deferred write prevents mutation',async()=>{
 const f=fixture({work:true}),p=f.props(),event=p.events.find(e=>e.data.kind==='phase'),before=JSON.stringify(f.state.projects);
 p.onEventUpdate({event,source:'drag',allDay:true,start:new Date('2026-10-24T00:00:00'),end:new Date('2026-10-29T00:00:00')});f.state.projTab='listas';await Promise.resolve();assert.equal(JSON.stringify(f.state.projects),before);
});
