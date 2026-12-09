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
   priority:t?.important?'important':'normal',collaboratorIds:taskAssignees(t),dueDate:ModernoDaily.due(t?.due).date,
   type:String(t?.type||'Diseño'),subtasks:(t?.subs||[]).map(s=>({txt:String(s.txt||''),done:Boolean(s.done)})),
   dependencies:(t?.deps||[]).map(String),amount:t?.amount!=null?String(t.amount):'',createEntry:Boolean(t?.acc)};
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
 async function store(p,previous,next,allowed,accountEntry){
  if(!allowed())throw Error('La tarea o tu acceso al proyecto ha cambiado.');
  const tasks=p.tasks??=[],index=previous?tasks.indexOf(previous):tasks.length;
  if(index<0)throw Error('La tarea ha cambiado. Vuelve a abrirla.');
  const before=projectChangeStart(p);
  tasks[index]=next;
  if(accountEntry)state.entries.push(accountEntry);
  try{
   await persistEditorCopy();
   if(!allowed()||p.tasks!==tasks||!tasks.includes(next))throw Error('La tarea ha cambiado durante el guardado.');
  }catch(error){
   if(tasks[index]===next){if(previous)tasks[index]=previous;else tasks.splice(index,1);}
   if(accountEntry&&state.entries.includes(accountEntry))state.entries=state.entries.filter(entry=>entry!==accountEntry);
   throw error;
  }
  projectChangeEnd(p,before);
  if(next.col==='listo'&&previous?.col!=='listo')taskReleaseCheck(p,next);
  cloudDirty();
  render();
  return next;
 }
 const allowedFileName=file=>typeof file?.name==='string'&&file.name.trim()&&typeof file.arrayBuffer==='function'&&file.size>0&&file.size<=50*1024*1024;
 const uploaded=new WeakMap();
 async function prepareFiles(input,allowed){
  if(!Array.isArray(input)||input.some(file=>!allowedFileName(file)))throw Error('Selecciona archivos de hasta 50 MB.');
  const owner=fileViewIdentity(),before=()=>owner===fileViewIdentity()&&allowed();
  const bucket=sb&&ESTUDIO_ID?sb.storage.from('archivos'):null;
  const ready=[];
  const discard=async()=>{
   if(!bucket||owner!==fileViewIdentity()||!ready.length)return;
   try{
    const linked=JSON.stringify(state.projects||[]);
    const unused=ready.filter(entry=>!linked.includes(entry.path));
    if(!unused.length)return;
    const {error}=await bucket.remove(unused.map(entry=>entry.path));
    if(!error)for(const entry of unused)uploaded.delete(entry.file);
   }catch{}
  };
  try{
   const files=[];
   for(const file of input){
    if(!before())throw Error('El proyecto o tu acceso ha cambiado.');
    const type=file.type||'application/octet-stream';
    const extension=(file.name.match(/\.([a-z0-9]{1,10})$/i)?.[1]||'bin').toLowerCase();
    let url;
    if(bucket){
     let entry=uploaded.get(file);
     if(!entry||entry.owner!==owner){
      const path=ESTUDIO_ID+'/'+crypto.randomUUID()+'.'+extension;
      entry={file,path,owner,stored:false};uploaded.set(file,entry);
     }
     ready.push(entry);
     if(!entry.stored){
      const retry=entry.attempted;entry.attempted=true;
      const {error}=await bucket.upload(entry.path,file,{contentType:type,cacheControl:'31536000',upsert:false});
      // Only a retry can find the exact random path reserved for this file.
      if(error&&!(retry&&Number(error.statusCode)===409))throw Error('No se pudo subir «'+file.name+'». Revisa la conexión y vuelve a intentarlo.');
      entry.stored=true;
     }
     url=bucket.getPublicUrl(entry.path)?.data?.publicUrl;
    }else url=await _readDataURL(file);
    if(!url||!before())throw Error('No se pudo preparar «'+file.name+'».');
    files.push({name:file.name,type,url,when:hoyEs(),...(_accessRole==='colaborador'?{}:{size:file.size})});
   }
   return {files,discard};
  }catch(error){await discard();throw error;}
 }
 function withoutTask(visit,id){
  const items=visit.items.filter(item=>String(item?.id)!==id);
  return items.length===visit.items.length?visit:{...visit,items};
 }
 async function removeTask(project,task,allowed){
  if(!allowed()||!canPlace()||!project.tasks.includes(task))throw Error('La tarea o tu acceso al proyecto ha cambiado.');
  const id=String(task.id),before=projectChangeStart(project),previous=project.tasks,oldEvents=project.events;
  const tasks=previous.filter(item=>item!==task).map(item=>{
   if(!Array.isArray(item.deps)||!item.deps.some(dep=>String(dep)===id))return item;
   return {...item,deps:item.deps.filter(dep=>String(dep)!==id)};
  });
  const events=oldEvents?.map(visit=>visit.cat==='diario-obra'&&Array.isArray(visit.items)?withoutTask(visit,id):visit);
  project.tasks=tasks;
  if(events)project.events=events;
  try { await persistEditorCopy(); }
  catch(error){
   if(project.tasks===tasks)project.tasks=previous;
   if(events&&project.events===events)project.events=oldEvents;
   throw error;
  }
  projectChangeEnd(project,before);
  cloudDirty();
  render();
 }
 async function transferFile(file,allowed,download=false){
  const owner=fileViewIdentity(),source=await fileResolveForView(file);
  if(!source||owner!==fileViewIdentity()||!allowed())return;
  let blob=source.startsWith('data:')?_dataUrlBlob(source):null;
  if(!blob){
   const response=await fetch(source,{credentials:'omit',referrerPolicy:'no-referrer'});
   if(!response.ok)throw Error('No se pudo descargar el archivo.');
   blob=await response.blob();
  }
  if(owner!==fileViewIdentity()||!allowed())return;
  const url=URL.createObjectURL(blob);
  const inline=/^(image\/(png|jpeg|gif|webp|avif)|application\/pdf|text\/plain)(;|$)/i.test(blob.type);
  if(download||!inline)Object.assign(document.createElement('a'),{href:url,download:file.name||'archivo'}).click();
  else window.open(url,'_blank','noopener');
  setTimeout(()=>URL.revokeObjectURL(url),60000);
 }
 function close(entry=active){
  if(!entry||active!==entry)return;
  active=null;entry.component?.unmount();entry.host.remove();
 }
 function validate(){if(active&&!active.allowed())close(active);}
 async function open(p,id,{getProject,pin=null,photoRef='',section,findPlan,navigate,canLocate,draft=null,defaults={},onClose:afterClose}){
  if(active||!getProject())return;
  const creating=Boolean(draft)||id==null,task=creating?draft?.task||defaults:taskByKey(p,id);
  if(!creating&&!task)return;
  const photo=photoRef?projectDiaryAttachment(p,photoRef):null;
  if(photoRef&&(!creating||!photo))return;
  const focus=document.activeElement?.shadowRoot?.activeElement||document.activeElement;
  const stored=location(task?.planLocation);
  const plan=stored?await findPlan(stored):null;
  const photoId=photo?await photoTaskId(String(p.id)+'/'+photoRef):null;
  const draftFile=draft?.photo;
  const referenceFile=draftFile?.src?{name:draftFile.name||'Foto de la visita',type:draftFile.type||'',src:draftFile.src}:
   photo?{name:photo.file.name||'Foto de la visita',type:photo.file.type||'',src:photoRef}:null;
  if(active||!getProject()||(!creating&&taskByKey(getProject(),id)!==task))return;
  const host=document.createElement('div');host.className='studio-task-detail-host';host.dataset.projectTaskDetail='';document.body.append(host);
  const session=fileViewIdentity(),openedIn=section();
  const allowed=()=>Boolean(getProject())&&fileViewIdentity()===session&&section()===openedIn;
  const entry={host,allowed,busy:false};active=entry;
  const current=()=>creating?task:taskByKey(getProject(),id);
  const valid=()=>active===entry&&allowed();
  const get=()=>{
   if(!valid()||entry.busy)throw Error('La tarea o el proyecto ha cambiado.');
   const latest=current();
   if(!creating&&!latest)throw Error('La tarea ya no está disponible.');
   return latest;
  };
  const change=async (project,previous,next,accountEntry)=>{
   entry.busy=true;
   try{return await store(project,previous,next,()=>valid()&&getProject()===project,accountEntry);}
   finally{entry.busy=false;}
  };
  const placementView=pin?{name:pin.name,page:pin.value.page,available:true}:
   stored?{name:plan?.file.name||'Revisión del plano no disponible',page:stored.page,available:Boolean(plan?.available)}:null;
  let baseline=values(task),locationBaseline=task?.planLocation, comments=task?.comments||[];
  if(_accessRole==='colaborador'||draft){baseline.amount='';baseline.createEntry=false;}
  let draftFiles=[...(task?.files||[])];
  if(referenceFile&&!draftFiles.some(file=>file.src===referenceFile.src))draftFiles.unshift(referenceFile);
  const ownFiles=()=>creating?draftFiles:current()?.files||[];
  const rawAt=index=>ownFiles()[index];
  const fileAt=index=>{
   const raw=rawAt(index);
   if(!raw)return null;
   if(draftFile&&raw.src===draftFile.src&&draftFile.preview)return {name:raw.name,type:raw.type,url:draftFile.preview};
   return tkFileObj(raw,getProject());
  };
  const getFiles=()=>ownFiles().map((raw,index)=>{
   const file=fileAt(index),preview=draftFile&&raw.src===draftFile.src?draftFile.preview:undefined;
   return {name:file?.name||'Archivo adjunto',type:file?.type||'',size:file?.size||0,preview,available:Boolean(!file?.subiendo&&fileSrc(file))};
  });
  const finance=!draft&&_accessRole!=='colaborador'&&canView('contabilidad');
  const onClose=()=>queueMicrotask(()=>{
   if(active!==entry)return;
   const next=entry.afterClose;
   close(entry);
   _rtFlushRerender();
   if(entry.allowed()){
    next?.();
    draft?.onClose?.({navigated:Boolean(next)});
    afterClose?.({navigated:Boolean(next)});
   }
  });
  entry.component=ModernoProfileComponent.mountProjectStudio(host,()=>{onClose();toast('No se pudo abrir el detalle de la tarea.');});
  const props={kind:'task-detail',creating,staging:Boolean(draft),fromPhoto:Boolean(photo||draftFile),onPlan:Boolean(pin),initial:baseline,location:placementView,canLocate,canEditLocation:canPlace(),locale:APP_LOCALE(),finance,
   members:members(baseline.collaboratorIds),comments:comments.filter(entry=>entry&&typeof entry.txt==='string'),
   files:getFiles(),pendingFiles:draft?.pendingFiles||[],dependencies:(p.tasks||[]).filter(other=>other!==task).map(other=>({
    id:String(other.id),title:other.title||'Tarea',disabled:Boolean(task.id&&depWouldCycle(p,task.id,other.id))})),
   finalFocus:()=>focus?.isConnected?focus:null,onClose,
   onSave:async (patch,confirmed,locate,pendingFiles)=>{
    const previous=get(),project=getProject(),latest=values(previous);
    if(!creating&&Object.keys(patch).some(key=>key!=='amount'&&key!=='createEntry'&&!same(latest[key],baseline[key])))throw Error('Otra edición cambió estos datos. Vuelve a abrir el detalle.');
    const fields={...latest,...patch};
    if(!fields.title.trim())throw Error('Escribe el nombre de la tarea.');
    const key=previous?.id??photoId??nextId(project);
    const next={...previous,id:key,type:String(fields.type||'Diseño'),title:fields.title.trim(),description:fields.description,col:fields.status,
     due:fields.dueDate,important:fields.priority==='important',comments:tkMergeComments(previous?.comments,comments),
     subs:fields.subtasks.filter(sub=>String(sub.txt).trim()).map(sub=>({txt:String(sub.txt).trim(),done:Boolean(sub.done)})),
     deps:(project.tasks||[]).filter(other=>String(other.id)!==String(key)&&fields.dependencies.includes(String(other.id))&&
      ((previous?.deps||[]).includes(other.id)||!depWouldCycle(project,key,other.id))).map(other=>other.id)};
    if(finance){
     if(!creating&&['amount','createEntry'].some(field=>Object.hasOwn(patch,field)&&!same(latest[field],baseline[field])))throw Error('Otra edición cambió los datos contables.');
     const amount=fields.amount===''?null:Number(fields.amount);
     if(amount!==null&&(!Number.isFinite(amount)||amount<0))throw Error('Indica un importe válido.');
     next.amount=amount;next.acc=Boolean(fields.createEntry);
    }else if(!draft&&_accessRole==='colaborador'){
     delete next.amount;delete next.acc;
    }
    if(previous&&Object.hasOwn(previous,'done')&&Object.hasOwn(patch,'status'))next.done=fields.status==='listo';
    taskSetAssignees(next,fields.collaboratorIds);
    if(creating&&pin){if(!canPlace()||!await pin.valid())throw Error('El plano ha cambiado. Selecciona de nuevo el punto.');next.planLocation=pin.value;}
    if(photo){
     const currentPhoto=projectDiaryAttachment(project,photoRef)?.file;
     if(!currentPhoto||fileSrc(currentPhoto)!==fileSrc(photo.file))throw Error('La foto ha cambiado. Vuelve a abrir la visita.');
     if(taskByKey(project,photoId)||projectDiaryTaskLinks(project).has(photoRef))throw Error('Ya se ha creado una tarea desde esta foto.');
     if(locate&&(!canLocate||!canPlace()))throw Error('Ya no puedes ubicar la tarea en este plano.');
    }
    if(!confirmed&&next.col!=='pend'&&(!previous||previous.col==='pend')&&taskBlocked(project,next)){
     const error=Error('Hay tareas previas sin terminar. Confirma para cambiar el estado igualmente.');
     error.code='task-dependencies';throw error;
    }
    if(draft){
     next.files=draftFiles;
     await draft.onSave(next,{locate,pendingFiles});
     if(locate&&draft.onLocate)entry.afterClose=()=>draft.onLocate(next);
     return values(next);
    }
    let ready;
    if(creating){
     entry.busy=true;
     try{
      ready=await prepareFiles(pendingFiles||[],()=>valid()&&getProject()===project);
      if(taskByKey(project,key))throw Error('Ya se ha guardado esta tarea.');
      next.files=[...draftFiles,...ready.files];
     }catch(error){await ready?.discard();throw error;}
     finally{entry.busy=false;}
    }
    const accountEntry=finance&&next.acc&&next.amount&&!state.entries.some(entry=>entry.concept?.startsWith(next.title+' · '+project.num))?
     {id:Date.now(),concept:next.title+' · '+project.num+' '+project.name,brand:project.brand,kind:'in',amount:next.amount,status:'pend',date:hoyEs(),link:project.num}:null;
    let saved;
    try { saved=await change(project,creating?null:previous,next,accountEntry); }
    catch(error){await ready?.discard();throw error;}
    if(photo&&locate)entry.afterClose=()=>navigate({id:String(saved.id),place:true,expected:saved.planLocation});
    baseline=values(saved);
    return baseline;
   },
   onComment:async text=>{
    const previous=get(),comment=taskComment(text);
    if(creating){comments=tkMergeComments(comments,[comment]);return comments;}
    const next=await change(getProject(),previous,{...previous,comments:tkMergeComments(previous.comments,[comment])});
    comments=next.comments;
    return next.comments;
   },
   onFile:index=>{
    if(!valid()||entry.busy)return;
    const raw=rawAt(index),file=fileAt(index);
    if(!file)return;
    if(draftFile&&raw.src===draftFile.src&&draftFile.preview){if(draftFile.onOpen)draftFile.onOpen();else window.open(draftFile.preview,'_blank','noopener');return;}
    void transferFile(file,()=>valid()&&rawAt(index)===raw).catch(error=>toast(error.message));
   },
   onDownload:index=>{
    const raw=rawAt(index),file=fileAt(index);
    if(valid()&&file)void transferFile(file,()=>valid()&&rawAt(index)===raw,true).catch(error=>toast(error.message));
   },
   onResolveFile:async index=>{
    const raw=rawAt(index),file=fileAt(index);
    if(!file||!valid())return null;
    const source=await fileResolveForView(file);
    return valid()&&rawAt(index)===raw?source||null:null;
   },
   onAddFiles:async input=>{
    const previous=get(),project=getProject();
    if(creating)throw Error('Guarda la tarea para añadir los archivos pendientes.');
    entry.busy=true;
    let ready;
    try{
     ready=await prepareFiles(input,()=>valid()&&getProject()===project&&current()===previous);
     await store(project,previous,{...previous,files:[...(previous.files||[]),...ready.files]},()=>valid()&&getProject()===project);
     return getFiles();
    }catch(error){await ready?.discard();throw error;}
    finally{entry.busy=false;}
   },
   onRemoveFile:async index=>{
    const previous=get(),raw=rawAt(index);
    if(!raw)throw Error('El adjunto ya no está disponible.');
    // Drop the link only: existing attachment objects may belong to another tool or revision.
    const files=ownFiles().filter((_,at)=>at!==index);
    if(creating)draftFiles=files;
    else await change(getProject(),previous,{...previous,files});
    return getFiles();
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
   onCalendar:(title,due)=>{if(valid())icsDownload('tarea.ics',buildICS([{title,date:due}],title));},
   onDelete:!creating&&canPlace()?async()=>{
    const latest=get(),project=getProject();entry.busy=true;
    try{await removeTask(project,latest,()=>valid()&&getProject()===project);}
    finally{entry.busy=false;}
   }:undefined,
  };
  entry.component.update(props);
  if(!creating)entry.refreshComments=()=>{
   if(!valid())return;
   const next=tkMergeComments(comments,current()?.comments);
   if(same(next,comments))return;
   comments=next;
   entry.component.update({...props,comments});
  };
 }
 return {reference,location,matches,saveLocation,open,validate,canPlace,prepareFiles,transferFile,refreshComments:()=>active?.refreshComments?.()};
})();
