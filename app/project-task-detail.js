/* The project task record owns its location, independently of the plan file. */
const ModernoProjectTaskDetail=(()=>{
 'use strict';
 let active=null;
 const canPlace=()=>['admin','miembro','colaborador'].includes(_accessRole);
 const same=(a,b)=>ModernoSync.canonical(a)===ModernoSync.canonical(b);
 const taskByKey=(p,id)=>(p?.tasks||[]).find(task=>String(task.id)===String(id));
 async function reference(pid,collection,file){
  if(!file||!['files','obraPlanos'].includes(collection)||!fileSrc(file))return null;
  const fingerprint=Array.from(
   new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(fileSrc(file)))),
   byte=>byte.toString(16).padStart(2,'0')).join('');
  const fileId=file.id!=null&&file.id!==''?'id:'+file.id:'legacy:'+fingerprint;
  return {projectId:String(pid),collection,fileId,revision:'sha256:'+fingerprint};
 }
 function location(value){
  return value&&typeof value.projectId==='string'&&['files','obraPlanos'].includes(value.collection)&&
   /^(id:.+|legacy:[a-f0-9]{64})$/.test(value.fileId)&&/^sha256:[a-f0-9]{64}$/.test(value.revision)&&
   Number.isInteger(value.page)&&value.page>=1&&[value.x,value.y].every(n=>Number.isFinite(n)&&n>=0&&n<=1)?value:null;
 }
 function matches(value,ref){
  return !!ref&&['projectId','collection','fileId','revision'].every(key=>value[key]===ref[key]);
 }
 function values(t){
  return {title:String(t?.title||''),description:String(t?.description||''),status:KCOLS.some(([id])=>id===t?.col)?t.col:'pend',
   priority:t?.important?'important':'normal',collaboratorIds:taskAssignees(t),dueDate:ModernoDaily.due(t?.due).date};
 }
 function members(names){
  const users=new Map((state.users||[]).filter(user=>user&&!user.removed).map(user=>[user.name,user.avatar]));
  if(state.sessionUser?.avatar)users.set(meName(),state.sessionUser.avatar);
  return [...new Set([...teamMembers().map(member=>member.name),...names])].filter(Boolean).map(name=>({
   id:name,name,initials:name.trim().split(/\s+/).slice(0,2).map(part=>part[0]).join('').toUpperCase(),src:users.get(name)||undefined,
  }));
 }
 function nextId(p){
  let id=Date.now();
  while(taskByKey(p,id))id++;
  return id;
 }
 async function photoTaskId(ref){
  const hash=new DataView(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(ref)));
  // Keep the numeric task ID contract and converge concurrent creations of the same photo.
  return 2**52+(hash.getUint32(0)&0xfffff)*2**32+hash.getUint32(4);
 }
 const saveLocation=(p,task,value,expected,allowed)=>{
  if(!canPlace()||!allowed()||!task||!same(task.planLocation,expected))throw Error('La ubicación ha cambiado o tu sesión no permite editarla.');
  const next={...task};
  if(value)next.planLocation=value;else delete next.planLocation;
  return store(p,task,next,allowed);
 };
 async function store(p,previous,next,allowed){
  if(!allowed())throw Error('La tarea o tu acceso al proyecto ha cambiado.');
  const tasks=p.tasks??=[],index=previous?tasks.indexOf(previous):tasks.length;
  if(index<0)throw Error('La tarea ha cambiado. Vuelve a abrirla.');
  const before=projectChangeStart(p);
  tasks[index]=next;
  try{
   await persistEditorCopy();
   if(!allowed()||p.tasks!==tasks||!tasks.includes(next))throw Error('La tarea ha cambiado durante el guardado.');
  }catch(error){
   if(tasks[index]===next){if(previous)tasks[index]=previous;else tasks.splice(index,1);}
   throw error;
  }
  projectChangeEnd(p,before);
  if(next.col==='listo'&&previous?.col!=='listo')taskReleaseCheck(p,next);
  cloudDirty();
  render();
  return next;
 }
 function close(entry=active){
  if(!entry||active!==entry)return;
  active=null;entry.component?.unmount();entry.host.remove();
 }
 function validate(){if(active&&!active.allowed())close(active);}
 async function open(p,id,{getProject,pin=null,photoRef='',section,findPlan,navigate,canLocate}){
  if(active||!getProject())return;
  const creating=id==null,task=taskByKey(p,id);
  if(!creating&&!task)return;
  const photo=photoRef?projectDiaryAttachment(p,photoRef):null;
  if(photoRef&&(!creating||!photo))return;
  const focus=document.activeElement?.shadowRoot?.activeElement||document.activeElement;
  const stored=location(task?.planLocation);
  const plan=stored?await findPlan(stored):null;
  const photoId=photo?await photoTaskId(String(p.id)+'/'+photoRef):null;
  if(active||!getProject()||(!creating&&taskByKey(getProject(),id)!==task))return;
  const host=document.createElement('div');host.className='studio-task-detail-host';host.dataset.projectTaskDetail='';document.body.append(host);
  const session=fileViewIdentity(),openedIn=section();
  const allowed=()=>Boolean(getProject())&&fileViewIdentity()===session&&section()===openedIn;
  const entry={host,allowed,busy:false};active=entry;
  const current=()=>taskByKey(getProject(),id);
  const valid=()=>active===entry&&allowed();
  const get=()=>{
   if(!valid()||entry.busy)throw Error('La tarea o el proyecto ha cambiado.');
   const latest=current();
   if(!creating&&!latest)throw Error('La tarea ya no está disponible.');
   return latest;
  };
  const change=async (project,previous,next)=>{
   entry.busy=true;
   try{return await store(project,previous,next,()=>valid()&&getProject()===project);}
   finally{entry.busy=false;}
  };
  const placementView=pin?{name:pin.name,page:pin.value.page,available:true}:
   stored?{name:plan?.file.name||'Revisión del plano no disponible',page:stored.page,available:Boolean(plan?.available)}:null;
  let baseline=values(task),locationBaseline=task?.planLocation;
  const onClose=()=>queueMicrotask(()=>{
   if(active!==entry)return;
   const next=entry.afterClose;
   close(entry);
   _rtFlushRerender();
   if(entry.allowed())next?.();
  });
  entry.component=ModernoProfileComponent.mountProjectStudio(host,()=>{onClose();toast('No se pudo abrir el detalle de la tarea.');});
  const files=photo?[{name:photo.file.name||'Foto de la visita',available:true}]:
   (task?.files||[]).map(raw=>{const file=tkFileObj(raw,p);return {name:file.name||'Archivo adjunto',available:Boolean(!file.subiendo&&fileSrc(file))};});
  entry.component.update({kind:'task-detail',creating,fromPhoto:Boolean(photo),initial:baseline,location:placementView,canLocate,canEditLocation:canPlace(),
   members:members(baseline.collaboratorIds),comments:(task?.comments||[]).filter(entry=>entry&&typeof entry.txt==='string'),
   files,
   finalFocus:()=>focus?.isConnected?focus:null,onClose,
   onSave:async (patch,confirmed,locate)=>{
    const previous=get(),project=getProject(),latest=values(previous);
    if(Object.keys(patch).some(key=>!same(latest[key],baseline[key])))throw Error('Otra edición cambió estos datos. Vuelve a abrir el detalle.');
    const fields={...latest,...patch};
    if(!fields.title.trim())throw Error('Escribe el nombre de la tarea.');
    const next={...previous,id:previous?.id??photoId??nextId(project),type:previous?.type||'Diseño',title:fields.title.trim(),
     description:fields.description,col:fields.status,due:fields.dueDate,important:fields.priority==='important'};
    if(previous&&Object.hasOwn(previous,'done')&&Object.hasOwn(patch,'status'))next.done=fields.status==='listo';
    taskSetAssignees(next,fields.collaboratorIds);
    if(creating&&pin){if(!canPlace()||!await pin.valid())throw Error('El plano ha cambiado. Selecciona de nuevo el punto.');next.planLocation=pin.value;}
    if(photo){
     const currentPhoto=projectDiaryAttachment(project,photoRef)?.file;
     if(!currentPhoto||fileSrc(currentPhoto)!==fileSrc(photo.file))throw Error('La foto ha cambiado. Vuelve a abrir la visita.');
     if(taskByKey(project,photoId)||projectDiaryTaskLinks(project).has(photoRef))throw Error('Ya se ha creado una tarea desde esta foto.');
     if(locate&&(!canLocate||!canPlace()))throw Error('Ya no puedes ubicar la tarea en este plano.');
     next.files=[{name:currentPhoto.name||'Foto de la visita',type:currentPhoto.type||'',src:photoRef}];
    }
    if(!confirmed&&next.col!=='pend'&&(!previous||previous.col==='pend')&&taskBlocked(project,next)){
     const error=Error('Hay tareas previas sin terminar. Confirma para cambiar el estado igualmente.');
     error.code='task-dependencies';throw error;
    }
    const saved=await change(project,previous,next);
    if(photo&&locate)entry.afterClose=()=>navigate({id:String(saved.id),place:true,expected:saved.planLocation});
    baseline=values(saved);
    return baseline;
   },
   onComment:async text=>{
    const previous=get(),comment=taskComment(text);
    const next=await change(getProject(),previous,{...previous,comments:tkMergeComments(previous.comments,[comment])});
    return next.comments;
   },
   onFile:index=>{
    if(!valid()||entry.busy)return;
    if(photo){
     const attachment=projectDiaryAttachment(getProject(),photoRef)?.file;
     if(attachment&&index===0)void taskOpenAttachment(attachment,()=>valid()&&projectDiaryAttachment(getProject(),photoRef)?.file===attachment);
     return;
    }
    const project=getProject(),latest=current(),file=latest?.files?.[index];
    if(file)wsOpenAttachment(project.id,project.tasks.indexOf(latest),index,()=>valid()&&current()?.files?.[index]===file);
   },
   onLocation:async action=>{
    const latest=get();
    if(action!=='view'&&!canPlace())throw Error('Tu sesión no permite cambiar ubicaciones.');
    if(!same(latest.planLocation,locationBaseline))throw Error('La ubicación ha cambiado. Vuelve a abrir la tarea.');
    if(action==='remove'){
     entry.busy=true;
     const project=getProject();
     try{await saveLocation(project,latest,null,locationBaseline,()=>valid()&&getProject()===project);locationBaseline=undefined;return null;}
     finally{entry.busy=false;}
    }
    const value=location(latest.planLocation),row=value&&await findPlan(value);
    if(!valid()||current()!==latest)throw Error('La tarea o el proyecto ha cambiado.');
    if(action==='view'&&!row?.available)throw Error('La revisión del plano ya no está disponible.');
    // Let the Sheet close and release focus before changing the underlying project tool.
    entry.afterClose=()=>navigate({id,value,row,place:action==='locate',expected:locationBaseline});
    return null;
   },
   onMore:()=>queueMicrotask(()=>{
    if(!valid()||entry.busy)return;
    const project=getProject(),latest=current();
    if(!latest)return;
    close(entry);
    taskModal(project.id,project.tasks.indexOf(latest));
   }),
  });
 }
 return {reference,location,matches,saveLocation,open,validate,canPlace};
})();
