/* Project metadata and lifecycle. Permanent removal is authorized by the database. */
var ModernoProjectManagement=(()=>{
 'use strict';
 let deletionStatus={owner:'',pending:[],available:false,loading:false};
 const palette=['#F5F2EC','#E4E1DA','#D3DDC8','#C9DFF2','#F2D3BE','#F6CBDD','#F8E88F','#3A2C27'];
 const current=id=>byBrand(state.projects.filter(p=>!p.tpl&&p.id===id))[0];
 const allowed=(project,mode)=>Boolean(project&&!_accessLoading&&canView('proyecto')&&['admin','miembro','colaborador'].includes(_accessRole)
  &&(!(mode==='archive'||mode==='restore'||mode==='purge')||_accessRole==='admin')
  &&(mode!=='delete'||_accessRole!=='colaborador'&&project.status!=='Archivado')
  &&(mode!=='purge'||deletionStatus.owner===fileViewIdentity()&&deletionStatus.available&&Boolean(sb)&&project.status==='Archivado'&&typeof project.num==='string'&&project.num.length>0&&project.num.length<=80));
 function normalizedColor(value){
  if(!value)return null;
  const color='#'+String(value).replace(/^#/,'').toUpperCase();
  if(!/^#[\dA-F]{6}$/.test(color))throw Error('Escribe un código de color de seis caracteres.');
  return color;
 }
 async function persistFields(project,values,before,valid=()=>true){
  const original=new Map(Object.keys(values).map(key=>[key,{exists:Object.hasOwn(project,key),value:project[key]}]));
  const hadComments=Object.hasOwn(project,'comments'),commentCount=project.comments?.length||0;
  for(const [key,value] of Object.entries(values)){
   if(value===undefined)delete project[key];else project[key]=value;
  }
  projectChangeEnd(project,before);
  const added=project.comments?.[commentCount];
  try{await persistEditorCopy();}
  catch(error){
   if(valid()){
    for(const [key,prior] of original){if(prior.exists)project[key]=prior.value;else delete project[key];}
    if(added&&project.comments?.includes(added))project.comments.splice(project.comments.indexOf(added),1);
    if(!hadComments&&!project.comments?.length)delete project.comments;
   }
   throw error;
  }
  if(!valid())return false;
  cloudDirty();
  return true;
 }
 function makeCopy(source,brand,name,num){
  const id=Math.max(Date.now(),Math.max(0,...state.projects.map(p=>Number(p.id)||0))+1);
  const p={id,num:projPre(brand)+'-'+num,brand,name,tpl:false,client:null,status:'En progreso',curPhase:0,
   tasks:cloneTasksWithDeps(source.tasks,t=>{t.col='pend';t.done=false;delete t.visitPhotoSource;}),
   rooms:(source.rooms||[]).map(r=>roomCloneData(r,-1)),color:source.color||null,icon:source.icon||'',
   tags:[...(source.tags||[])],folderPhotos:[...folderPhotoSources(source)],createdBy:meName(),createdByMail:meMail(),createdAt:new Date().toISOString()};
  return p;
 }
 async function duplicate(source,draft,valid){
  const brand=draft.brand,name=draft.name.trim();
  if(!visibleWsOrder().includes(brand))throw Error('Selecciona una serie disponible.');
  if(!name||name.length>200)throw Error('Escribe un nombre de hasta 200 caracteres.');
  const num=ModernoNewProject.nextNumber(brand),previous=state.counters[brand],project=makeCopy(source,brand,name,num);
  state.counters[brand]=Math.max(num,Number(previous)||0);state.projects.push(project);
  try{await persistEditorCopy();}
  catch(error){if(valid()){state.projects=state.projects.filter(p=>p!==project);if(state.counters[brand]===num)state.counters[brand]=previous;}throw error;}
  if(valid()){closeModal();cloudDirty();projectOpen(project.id);}
 }
 async function softDelete(project,valid){
  const deletedFromProjects={by:state.sessionUser?.id||null,date:hoyEs()};
  const sameProject=()=>valid.owner===fileViewIdentity()&&current(project.id)===project&&allowed(project,'edit');
  if(await persistFields(project,{status:'Archivado',statusBeforeArchive:project.status||'En progreso',deletedFromProjects},projectChangeStart(project),sameProject)){
   closeModal();go('proyectos');toast('Proyecto movido a la Papelera');
  }
 }
 async function archive(project,valid){
  if(project.status==='Archivado')throw Error('El proyecto ya está archivado.');
  if(await persistFields(project,{status:'Archivado',statusBeforeArchive:project.status||'En progreso'},projectChangeStart(project),valid)){
   closeModal();render();toast('Proyecto archivado');
  }
 }
 function canRestoreFromTrash(project){
  const by=project?.deletedFromProjects?.by;
  return Boolean(project?.status==='Archivado'&&project.deletedFromProjects&&allowed(project,'edit')&&
   (_accessRole==='admin'||_accessRole==='miembro'&&by&&by===state.sessionUser?.id));
 }
 function trashed(){return byBrand(state.projects.filter(project=>!project.tpl&&canRestoreFromTrash(project)));}
 async function restore(id,fromTrash=false){
  const project=current(id);if(project?.status!=='Archivado'||!(fromTrash?canRestoreFromTrash(project):allowed(project,'restore')))return false;
  const owner=fileViewIdentity();
  try{
   if(!await persistFields(project,{status:project.statusBeforeArchive||'En progreso',statusBeforeArchive:undefined,deletedFromProjects:undefined},projectChangeStart(project),()=>owner===fileViewIdentity()))return false;
   render();toast('Proyecto recuperado');return true;
  }catch(error){toast(error.message);return false;}
 }
 async function finishPurge(id,owner){
  const params={p_estudio:ESTUDIO_ID,p_proyecto:String(id)};
  const result=await sb.rpc('app_archivos_borrado_proyecto',params);
  if(result.error)throw Error(result.error.message);
  if(owner!==fileViewIdentity())throw Error('La sesión ha cambiado.');
  const paths=Array.isArray(result.data)?result.data:[];
  for(let offset=0;offset<paths.length;offset+=100){
   if(owner!==fileViewIdentity())throw Error('La sesión ha cambiado.');
   const {error}=await sb.storage.from('archivos').remove(paths.slice(offset,offset+100));
   if(error)throw Error('El proyecto se eliminó. Quedan archivos pendientes de retirar. '+error.message);
  }
  if(owner!==fileViewIdentity())throw Error('La sesión ha cambiado.');
  const done=await sb.rpc('app_fin_borrado_proyecto',params);
  if(done.error)throw Error(done.error.message);
 }
 async function purgeRun(project,confirmation,valid){
  if(!valid()||confirmation!==project.num)throw Error('Escribe la referencia exacta del proyecto archivado.');
  if(_cloudBusy)throw Error('Espera a que termine el guardado en nube.');
  await cloudFlush();
  if(!valid()||_cloudBusy||_cloudHash.proyectos!==canon(state.projects)||!_cloudSeen.proyectos)throw Error('Guarda y sincroniza los cambios pendientes antes de eliminar el proyecto.');
  const owner=valid.owner,study=ESTUDIO_ID;
  const {data,error}=await sb.rpc('app_borrar_proyecto_archivado',{p_estudio:study,p_proyecto:String(project.id),p_referencia:confirmation,p_version:_cloudSeen.proyectos});
  if(error)throw Error(error.code==='PGRST202'?'La eliminación definitiva aún no está disponible en este entorno.':error.message);
  if(owner!==fileViewIdentity())return;
  if(!Array.isArray(data?.proyectos)||!data?.updated_at)throw Error('El servidor no pudo confirmar los cambios. Actualiza el listado.');
  deletionStatus.pending=[...deletionStatus.pending.filter(item=>item.id!==String(project.id)),{id:String(project.id),referencia:confirmation}];
  const removedByServer=state.projects.filter(item=>item.id!==project.id);
  if(_cloudHash.proyectos===canon(state.projects)){
   cloudApplyRemote('proyectos',data.proyectos,data.updated_at);
  }else{
   state.projects=removedByServer;
   _cloudHash.proyectos=canon(data.proyectos);_cloudSeen.proyectos=data.updated_at;_cloudCount.proyectos=data.proyectos.length;
  }
  state.trash=state.trash.filter(item=>(item.kind!=='Proyecto'||item.data?.id!==project.id)&&(item.kind!=='Archivo'||item.data?.pid!==project.id));
  persistSoon();closeModal();go('proyectos');
  try{await finishPurge(project.id,owner);if(owner===fileViewIdentity()){void cloudPoll(['agenda']);deletionStatus.pending=deletionStatus.pending.filter(item=>item.id!==String(project.id));ModernoProjectsOverview.refresh();toast('Proyecto eliminado definitivamente');}}
  catch(error){if(owner===fileViewIdentity())toast(error.message);}
 }
 function open(id,mode){
  const project=current(id);
  if(!allowed(project,mode))return;
  const owner=fileViewIdentity();
  const valid=()=>owner===fileViewIdentity()&&current(id)===project&&allowed(project,mode);
  valid.owner=owner;
  const close=()=>queueMicrotask(closeModal);
  const draft={name:project.name+' (copia)',brand:project.brand,color:project.color||null,icon:project.icon||'',folderPhotos:[...folderPhotoSources(project)]};
  const brands=visibleWsOrder().map(value=>({value,label:BRAND[value]?.name||value}));
  return ModernoNewProject.mount('mountProjectManagement',{mode,project:{name:project.name,num:project.num},draft,brands,palette,
   preparePhoto:folderPhotoThumbnail,onCancel:close,onSave:async values=>{
    if(!valid())throw Error('La sesión o el proyecto han cambiado.');
    switch(mode){
     case 'appearance':
      if(await persistFields(project,{color:normalizedColor(values.color),folderPhotos:folderPhotoSources(values)},projectChangeStart(project),valid)){
       closeModal();render();toast('Personalización guardada');
      }
      break;
     case 'archive':await archive(project,valid);break;
     case 'delete':await softDelete(project,valid);break;
     case 'duplicate':await duplicate(project,values,valid);break;
     case 'purge':await purgeRun(project,values.confirmation,valid);break;
    }
   }});
 }
 function stateForOverview(){
  const owner=fileViewIdentity();
  if(deletionStatus.owner===owner)return deletionStatus;
  const status=deletionStatus={owner,pending:[],available:false,loading:false};
  if(_accessRole!=='admin'||!sb||!ESTUDIO_ID||_accessLoading)return status;
  status.loading=true;
  queueMicrotask(async()=>{
   if(deletionStatus!==status||fileViewIdentity()!==owner)return;
   try{
    const {data,error}=await sb.rpc('app_proyectos_borrado_estado',{p_estudio:ESTUDIO_ID});
    if(!error&&Array.isArray(data)){status.available=true;status.pending=data;}
   }catch{}
   finally{status.loading=false;if(deletionStatus===status&&fileViewIdentity()===owner)ModernoProjectsOverview.refresh();}
  });
  return status;
 }
 async function retryFiles(){
  const status=stateForOverview(),owner=status.owner;if(!status.available||status.loading)return;
  status.loading=true;ModernoProjectsOverview.refresh();
  try{
   for(const item of [...status.pending]){
    await finishPurge(item.id,owner);
    if(owner!==fileViewIdentity())return;
    status.pending=status.pending.filter(pending=>pending!==item);
   }
   toast('Archivos pendientes retirados');
  }catch(error){if(owner===fileViewIdentity())toast(error.message);}
  finally{status.loading=false;if(owner===fileViewIdentity())ModernoProjectsOverview.refresh();}
 }
 return {open,restore,trashed,persistFields,purge:id=>open(id,'purge'),stateForOverview,retryFiles};

})();
