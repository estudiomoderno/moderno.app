/* One plan for Obra, its calendar projections and both project views. */
(function(root){
 'use strict';
 const colors=['#E8C9B8','#E2E2E0','#B7D3F2','#F2E3B3','#CBBBF2','#F6D0DC','#BFD9C8'];
 const saving=new WeakSet();
 const statuses={pending:'Pendiente',active:'En ejecución',done:'Terminado'};
 const list=value=>Array.isArray(value)?value:[];
 function validDate(value){
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
  const date=new Date(value+'T00:00:00Z');
  return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value;
 }
 const color=(value,fallback)=>/^#[0-9a-f]{6}$/i.test(value||'')?value:fallback;
 // Work status is its execution percentage. The legacy done flag remains available to the portals.
 function progress(work){
  const value=Number.isFinite(work.status)?work.status:work.progress;
  return work.done?100:Number.isFinite(value)&&value>=0&&value<100?Math.min(99,Math.round(value)):0;
 }
 const status=value=>value===100?'done':value===0?'pending':'active';
 const average=rows=>rows.length?Math.round(rows.reduce((total,row)=>total+row.progress,0)/rows.length):null;
 const idOf=record=>['string','number'].includes(typeof record.id)&&String(record.id).trim()?record.id:null;
 function identify(records,used,namespace){
  const reserved=new Set(records.map(idOf).filter(id=>id!==null).map(String));
  return records.map((record,index)=>{
   let id=idOf(record);
   if(id===null||used.has(String(id))){
    id=`${namespace}-${index}`;
    while(reserved.has(id)||used.has(id))id+='-';
   }
   used.add(String(id));return {...record,id};
  });
 }
 function records(chapters){
  const workIds=new Set();
  return identify(list(chapters),new Set(),'obra-capitulo').map((chapter,index)=>({
   ...chapter,items:identify(list(chapter.items),workIds,'obra-trabajo-'+index),
  }));
 }
 function rows(chapters,today){
  return records(chapters).map((chapter,index)=>{
   const tint=color(chapter.color,colors[index%colors.length]);
   const works=chapter.items.map(work=>{
    const percent=progress(work);
    return {key:'work:'+work.id,chapter:'chapter:'+chapter.id,title:String(work.t||'Trabajo'),
     description:String(work.description||''),assignee:String(work.assignee||''),start:work.start||'',end:work.end||'',
     color:color(work.color,tint),progress:percent,status:status(percent),done:percent===100,late:percent<100&&validDate(work.end)&&work.end<today};
   });
   return {key:'chapter:'+chapter.id,title:String(chapter.name||'Capítulo de obra'),start:chapter.start||'',end:chapter.end||'',
    color:tint,works,progress:average(works)};
  });
 }
 function calendarRows(project){
  return rows(project.obraF,'').flatMap((chapter,index)=>[
   {key:chapter.key,index,kind:'phase',title:chapter.title,start:chapter.start,end:chapter.end,color:chapter.color},
   ...chapter.works.map(work=>({key:work.key,kind:'work',title:work.title,start:work.start,end:work.end,color:work.color})),
  ]).filter(row=>validDate(row.start)&&validDate(row.end)&&row.start<=row.end);
 }
 function dates(value){
  const start=value.start||'',end=value.end||'';
  if(start&&!validDate(start)||end&&!validDate(end))throw Error('Indica fechas válidas.');
  if(start&&end&&end<start)throw Error('La fecha de fin no puede ser anterior a la de inicio.');
  return {start,end};
 }
 function name(value){
  const title=String(value||'').trim();
  if(!title||title.length>200)throw Error('Indica un nombre de entre 1 y 200 caracteres.');
  return title;
 }
 function workValues(value){
  const percent=typeof value.progress==='string'&&!value.progress.trim()?NaN:Number(value.progress);
  if(value.progress==null||!Number.isInteger(percent)||percent<0||percent>100||status(percent)!==value.status)
   throw Error('Indica un porcentaje coherente con el estado. En ejecución debe estar entre 1 % y 99 %.');
  return {t:name(value.title),description:String(value.description||'').trim().slice(0,4000),
   assignee:String(value.assignee||'').trim().slice(0,200),...dates(value),done:percent===100,status:percent};
 }
 function chapterValues(value){
  const tint=color(value.color,null);
  if(!tint)throw Error('Selecciona un color válido.');
  return {name:name(value.title),color:tint,...dates(value)};
 }
 function resolve(plan,key){
  for(const [index,chapter] of plan.entries()){
   if('chapter:'+chapter.id===key)return {chapter,index,record:chapter};
   const workIndex=chapter.items.findIndex(work=>'work:'+work.id===key);
   if(workIndex>=0)return {chapter,index,workIndex,record:chapter.items[workIndex]};
  }
  throw Error('El capítulo o trabajo ya no está disponible.');
 }
 function version(row){
  return JSON.stringify([row.key,row.chapter,row.title,row.color,row.start,row.end,row.description,row.assignee,row.status,row.progress]);
 }
 function apply(chapters,change,newId){
  const plan=records(chapters);
  const {type,key,value=change}=change;
  const row=key?resolve(plan,key):null;
  if(change.expected!==undefined){
   const snapshot=rows(plan,'').flatMap(chapter=>[chapter,...chapter.works]).find(row=>row.key===key);
   if(!snapshot||version(snapshot)!==change.expected)throw Error('Otra edición cambió este registro. Vuelve a abrirlo antes de guardar.');
  }
  switch(type){
   case 'chapter':
    if(row?.workIndex!=null)throw Error('Selecciona un capítulo válido.');
    if(row)Object.assign(row.chapter,chapterValues(value));
    else plan.push({id:newId(),items:[],...chapterValues(value)});
    break;
   case 'work': {
    const target=resolve(plan,value.chapter);
    if(target.workIndex!=null||row&&row.workIndex==null)throw Error('Selecciona un trabajo y un capítulo válidos.');
    const destination=target.chapter;
    const values=workValues(value);
    if(!row)destination.items.push({id:newId(),...values});
    else{
     Object.assign(row.record,values);
     if(destination!==row.chapter)destination.items.push(...row.chapter.items.splice(row.workIndex,1));
    }
    break;
   }
   case 'dates':
    if(!row||String(row.record.start||'')!==value.beforeStart||String(row.record.end||'')!==value.beforeEnd)
     throw Error('Las fechas han cambiado. Repite el ajuste sobre la planificación actual.');
    Object.assign(row.record,dates(value));
    break;
   case 'toggle':
    if(row?.workIndex==null||typeof value.done!=='boolean')throw Error('Selecciona un trabajo válido.');
    Object.assign(row.record,{done:value.done,status:value.done?100:0});break;
   case 'reorder': {
    if(!row||row.workIndex!=null)throw Error('Selecciona un capítulo válido.');
    const next=row.index+value.step;
    if(![-1,1].includes(value.step)||!plan[next])return plan;
    plan.splice(next,0,...plan.splice(row.index,1));break;
   }
   case 'duplicate': {
    if(!row||row.workIndex!=null)throw Error('Selecciona un capítulo válido.');
    const chapter=row.chapter;
    const items=chapter.items.map(work=>({id:newId(),t:work.t,description:work.description||'',assignee:work.assignee||'',
     start:work.start||'',end:work.end||'',done:Boolean(work.done),status:progress(work)}));
    plan.splice(row.index+1,0,{id:newId(),name:String(chapter.name||'Capítulo').slice(0,192)+' (copia)',
     color:chapter.color,start:chapter.start||'',end:chapter.end||'',items});break;
   }
   case 'delete':
    if(row.workIndex==null)plan.splice(row.index,1);
    else row.chapter.items.splice(row.workIndex,1);
    break;
   case 'template':
    plan.push(...template(value.chapters).map(chapter=>({...chapter,id:newId(),items:chapter.items.map(work=>({...work,id:newId()}))})));break;
   default:throw Error('Acción de Obra desconocida.');
  }
  return plan;
 }
 function template(chapters){
  return list(chapters).map((chapter,index)=>({name:chapter.name,color:color(chapter.color,colors[index%colors.length]),
   items:list(chapter.items).map(work=>({t:work.t,description:work.description||'',done:false,status:0}))}));
 }
 async function persist(project,change,valid){
  if(!valid())throw Error('El proyecto o la sesión han cambiado.');
  if(saving.has(project))throw Error('Espera a que termine el guardado actual.');
  const before=project.obraF;
  const after=apply(before,change,()=>crypto.randomUUID());
  saving.add(project);
  project.obraF=after;
  try{await persistEditorCopy();}catch(error){
   if(project.obraF===after){if(before===undefined)delete project.obraF;else project.obraF=before;}
   throw error;
  }finally{saving.delete(project);}
  if(state.projects.includes(project))cloudDirty();
 }
 const api={colors,statuses,average,rows,records,calendarRows,validDate,version,apply,template,persist};
 root.ModernoProjectWork=api;
 if(typeof module!=='undefined')module.exports=api;
})(globalThis);
