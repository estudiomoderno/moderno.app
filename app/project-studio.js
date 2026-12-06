/* Project workspace composition. Records, uploads, editors and save contracts stay owned by the app. */
window.ModernoProjectStudio=(()=>{
 'use strict';
 const contexts=new Map(),components=new Map();let owner='',current=null,notes=null,retained=null,pendingDockFocus=null,ganttModule;
 const identity=()=>JSON.stringify([ESTUDIO_ID,state.sessionUser?.id,state.sessionUser?.mail,_accessRole,state.brandFilter]);
 const eligible=()=>!_accessLoading&&!state.portalAnon&&['admin','miembro','colaborador'].includes(_accessRole)&&Boolean(state.sessionUser?.id||state.sessionUser?.mail)&&canView('proyecto');
 const project=()=>eligible()?byBrand(state.projects||[]).find(p=>String(p.id)===String(state.currentProject)):null;
 const section=()=>state.view==='estancia'?'listas':projectTabKey(state.projTab);
 const inProject=()=>['proyecto','estancia'].includes(state.view)&&project();
 const groups=()=>[
  ['Planos y archivos',[['planos','Planos'],['archivos','Documentos']]],
  ['Compras y economía',[['listas','Compras'],['fin','Finanzas']]],
  ['Organización',[['tareas','Tareas'],['calobra','Calendario']]],
  ['Seguimiento de obra',[['obra','Obra'],['diario','Diario de obra']]],
  ['Información del equipo',[['notas','Notas'],['conversaciones','Conversaciones']]],
  ['Entrega al cliente',[['pres','Presentaciones'],['cliente','Portal cliente']]],
 ].map(([label,items])=>({label,items:items.filter(([key])=>(key!=='fin'||myAccessLevel()!=='colab')&&(key!=='conversaciones'||canView(key))).map(([key,label])=>({key,label}))}));
 function context(){
  const id=String(state.currentProject);
  if(!contexts.has(id)){
   const saved=globalThis.ModernoProjectWorkspace?.planState?.(id);
   contexts.set(id,{
    selected:saved?.selected??null,mode:'list',library:false,views:new Map(),visibility:new Map(),
    planPanel:saved?.panel??null,projectLayers:{obra:true,productos:true,tareas:true},layerSections:{dwg:true,project:true},uploading:false,shoppingSizes:{horizontal:44,vertical:48},
    taskView:'board',taskBoardFilter:'all',taskFilters:{query:'',state:'',page:0},taskPlacement:null,taskFocus:null,
    fileFilters:{query:'',format:'',view:'grid',page:0},
    workView:'phases',workTimeline:{scale:'month',date:''},
   });
  }
  return contexts.get(id);
 }
 function savePlanContext(ctx){
  globalThis.ModernoProjectWorkspace?.savePlanState?.(state.currentProject,ctx.selected,ctx.planPanel);
 }
 function closePlanTab(id){
  const ctx=contexts.get(String(id));
  if(ctx){ctx.planPanel=null;ctx.taskPlacement=null;ctx.taskFocus=null;}
 }
 function plans(p){return ['files','obraPlanos'].flatMap(collection=>(p[collection]||[]).map((file,index)=>({key:collection+':'+String(file.id??index),collection,index,file,type:ModernoProjectDocuments.type(file),available:!file.subiendo&&Boolean(fileSrc(file))})).filter(item=>collection==='obraPlanos'||ModernoProjectDocuments.category(item.file)==='planos'));}
 const layerLabels={obra:'Obra',productos:'Productos',tareas:'Tareas'};
 function planGroups(rows){
  const groups=new Map();
  for(const row of rows){
   const id=row.file.planGroupId||row.key;
   if(!groups.has(id))groups.set(id,[]);
   groups.get(id).push(row);
  }
  return [...groups.values()].map(group=>group.sort((a,b)=>(b.file.planVersion||1)-(a.file.planVersion||1)||
    String(b.file.planUpdatedAt||'').localeCompare(String(a.file.planUpdatedAt||''))));
 }
 function planVisibility(ctx,key){
  return {...ctx.visibility.get(key),projectLayers:ctx.projectLayers};
 }
 function placePlanZoom(sidebar){
  if(current?.sidebar!==sidebar||!sidebar.isConnected)return;
  const target=!sidebar.hidden&&sidebar.dataset.reuiReady==='true'?sidebar.shadowRoot?.querySelector('[data-plan-zoom]'):null;
  projectPlanDialog?.setZoomTarget?.(target);
 }
 function paintPlanDock(dock,p,ctx,sidebar){
  const activeSection=section(),own=identity();
  const valid=()=>dock.isConnected&&inProject()===p&&section()===activeSection&&identity()===own;
  mount(dock,{kind:'plan-dock',section:activeSection,open:sidebar?ctx.planPanel:undefined,
   onPlans:()=>{
    if(!valid())return;
    if(activeSection!=='planos'){projTab('planos');return;}
    if(sidebar){ctx.planPanel=!ctx.planPanel;savePlanContext(ctx);paintPlanSidebar();}
   },
   onTasks:()=>{
    if(!valid()||activeSection==='tareas'&&ctx.taskView==='board')return;
    ctx.taskView='board';
    if(activeSection==='tareas')render();
    else projTab('tareas');
   },
  });
 }
 function paintPlanSidebar(){
  if(!current?.sidebar?.isConnected)return;
  const session=current,{p,context:ctx,sidebar,dock,canvas}=session;
  const valid=()=>current===session&&sidebar.isConnected&&inProject()===p&&section()==='planos';
  const details=projectPlanDialog?.details(),cadState=ctx.visibility.get(ctx.selected)?.cadLayers||{};
  sidebar.hidden=!ctx.planPanel;
  paintPlanDock(dock,p,ctx,sidebar);
  if(!ctx.planPanel){placePlanZoom(sidebar);return;}
  const groups=planGroups(plans(p));
  const version=row=>({key:row.key,name:row.file.name||'Plano',version:row.file.planVersion||1,available:row.available});
  mount(sidebar,{kind:'plan-sidebar',
   plans:groups.map(([latest,...history])=>({...version(latest),active:[latest,...history].some(row=>row.key===ctx.selected),history:history.map(version)})),
   busy:ctx.uploading,
   cadLayers:details?.nativeDwg?details.layers.map(layer=>({...layer,visible:Object.hasOwn(cadState,layer.name)?cadState[layer.name]:layer.visible})):[],
   projectLayers:Object.entries(layerLabels).map(([key,name])=>({name,visible:ctx.projectLayers[key]})),
   expanded:ctx.layerSections,
   onExpand:(key,open)=>{if(valid()){ctx.layerSections={...ctx.layerSections,[key]:open};paintPlanSidebar();}},
   onSelect:key=>{if(valid())select(key);},
   onAdd:files=>{if(valid()&&!ctx.uploading)uploadPlans(p,canvas,files);},
   onUpdate:(key,file)=>{if(valid())updateRevision(p,ctx,key,file);},
   onEdit:key=>{const row=plans(p).find(item=>item.key===key);if(valid()&&row)ModernoPlanOptions.open(p.id,row.index,row.collection);},
   onCadLayer:(name,value)=>{
    if(!valid()||!details?.nativeDwg||!details.layers.some(layer=>layer.name===name))return;
    const visibility=ctx.visibility.get(ctx.selected);
    ctx.visibility.set(ctx.selected,{...visibility,cadLayers:{...visibility?.cadLayers,[name]:value}});
    projectPlanDialog?.visibility(planVisibility(ctx,ctx.selected));paintPlanSidebar();
   },
   onProjectLayer:(name,value)=>{
    const entry=Object.entries(layerLabels).find(([,label])=>label===name);
    if(!valid()||!entry)return;
    ctx.projectLayers={...ctx.projectLayers,[entry[0]]:value};
    projectPlanDialog?.visibility(planVisibility(ctx,ctx.selected));paintPlanSidebar();
   },
  });
  placePlanZoom(sidebar);
 }
 async function updateRevision(p,ctx,key,file){
  const target=plans(p).find(row=>row.key===key);
  if(!target||ctx.uploading)return;
  if(!/\.(pdf|dwg)$/i.test(file.name)){toast('Selecciona un archivo PDF o DWG.');return;}
  if(file.size>50*1024*1024){toast('Límite de archivo: 50 MB.');return;}
  const own=identity(),fileOwner=fileViewIdentity(),selected=ctx.selected;
  const allowed=()=>identity()===own&&fileViewIdentity()===fileOwner&&eligible()&&byBrand(state.projects||[]).includes(p)&&
   p[target.collection]?.includes(target.file)&&(target.collection==='obraPlanos'||ModernoProjectDocuments.category(target.file)==='planos');
  ctx.uploading=true;paintPlanSidebar();
  toast('Subiendo nueva versión…');
  try{
   const data=await fileUp(file);
   if(!allowed())return;
   if(!data)throw Error('No se pudo subir la nueva versión.');
   // Keep old revisions in their original records, including their annotations and historical shares.
   const previousGroup=target.file.planGroupId;
   const group=planGroups(plans(p)).find(rows=>rows.some(row=>row.file===target.file));
   const groupId=previousGroup||crypto.randomUUID();
   const id=crypto.randomUUID();
   const next={id,name:file.name,type:file.type||'',size:file.size,data,when:hoyEs(),cat:'plano',cli:false,
    planGroupId:groupId,planVersion:(group?.[0].file.planVersion||1)+1,planUpdatedAt:new Date().toISOString()};
   target.file.planGroupId=groupId;
   (p.files??=[]).push(next);
   try{await persistEditorCopy();}
   catch(error){
    const index=p.files.indexOf(next);
    if(index>=0)p.files.splice(index,1);
    if(previousGroup===undefined)delete target.file.planGroupId;
    else target.file.planGroupId=previousGroup;
    throw error;
   }
   if(!allowed())return;
   cloudDirty();toast('Nueva versión guardada en este navegador. Consulta el estado de sincronización.');
   if(inProject()===p&&section()==='planos'&&ctx.selected===selected)select('files:'+id);
  }catch(error){if(allowed())toast(error.message||'No se pudo guardar la nueva versión.');}
  finally{ctx.uploading=false;paintPlanSidebar();}
 }
 function focusDock(host){
  if(!pendingDockFocus||host.dataset.reuiReady!=='true')return;
  const key=pendingDockFocus;
  // The host can still be hidden while its ReUI stylesheet settles.
  const focus=attempt=>{if(!host.isConnected||pendingDockFocus!==key||section()!==key)return;
   const target=host.shadowRoot.querySelector('[data-section="'+key+'"]');
   if(target&&getComputedStyle(target).visibility==='visible'){target.focus({preventScroll:true});pendingDockFocus=null;}
   else if(attempt<60)requestAnimationFrame(()=>focus(attempt+1));
  };
  requestAnimationFrame(()=>focus(0));
 }
 function mount(host,props,factory=ModernoProfileComponent.mountProjectStudio){
  let c=components.get(host);
  if(!c){
   c=factory(host,()=>{
    if(props.kind==='dock'){const replacement=document.createElement('div');replacement.innerHTML=projectTabsHtml(section());host.replaceWith(replacement.firstElementChild);return;}
    if(props.kind==='shopping-split'){
     const layout=host.parentElement;
     if(layout){layout.classList.remove('is-adjustable');host.replaceWith(props.canvas,props.list);}
     return;
    }
    if(['diary','files','work-gantt','finance-summary'].includes(props.kind)){props.native.hidden=false;host.remove();return;}
    if(props.kind==='task-board'){for(const child of props.native)child.hidden=false;host.remove();return;}
    if(props.kind==='plan-sidebar'){delete host.dataset.reuiReady;queueMicrotask(()=>placePlanZoom(host));}
    host.textContent='No se ha podido cargar este panel. Recarga cuando hayas guardado tus cambios.';
   },()=>{if(props.kind==='dock')focusDock(host);if(props.kind==='plan-sidebar')placePlanZoom(host);if(['diary','files','finance-summary'].includes(props.kind)&&host.isConnected)props.native.hidden=true;});
   components.set(host,c);
  }
  c.update(props);if(props.kind==='dock')focusDock(host);return c;
 }
 function cleanup(){for(const [host,c] of components)if(!host.isConnected){c.unmount();components.delete(host);}}
 function host(parent,cls){const node=document.createElement('div');node.className=cls;parent.append(node);return node;}
 function guard(action){
  if(globalThis.ModernoUnsavedChanges?.active())return true;
  if(navigate(action))return true;
  if(projectPlanDialog?.navigate){projectPlanDialog.navigate(action);return true;}
  return false;
 }
 function upload(){if(!inProject())return;const p=project(),input=document.createElement('input');input.type='file';input.multiple=true;input.accept='.pdf,.dxf,.dwg,image/png,image/jpeg,image/webp';const own=identity();input.onchange=()=>{if(identity()===own&&project()?.id===p.id&&input.files.length)addFiles(p.id,input.files,'planos');};input.click();}
 function select(key){
  if(!inProject())return;const ctx=context();if(ctx.selected===key&&projectPlanDialog?.details?.())return;
  if(guard(()=>select(key)))return;ctx.selected=key;ctx.library=false;savePlanContext(ctx);render();
 }
 function openFromGallery(pid,index,collection){
  if(!current?.gallery||!current.layout.isConnected||project()?.id!==pid)return false;
  const item=plans(current.p).find(item=>item.collection===collection&&item.index===index);
  if(!item?.available)return false;
  select(item.key);
  return true;
 }
 function mode(value){if(!inProject()||!['list','plan'].includes(value)||context().mode===value)return;if(guard(()=>mode(value)))return;context().mode=value;render();}
 function remember(){if(current&&projectPlanDialog?.workspace&&projectPlanDialog.context){current.context.views.set(current.context.selected,projectPlanDialog.context());}}
 function paintPlanToolbar(){
  if(!current?.toolbar)return;
  const {p,context:ctx,toolbar,gallery}=current;
  const formats=new Map([['application/pdf','PDF'],['application/dxf','CAD'],['application/vnd.dwg','CAD']]);
  const groups=new Map();
  for(const plan of plans(p)){
   const label=formats.get(plan.type)||(plan.type.startsWith('image/')?'Imágenes':'Otros archivos');
   if(!groups.has(label))groups.set(label,[]);
   groups.get(label).push({key:plan.key,name:plan.file.name||'Plano',available:plan.available&&Boolean(plan.type)});
  }
  const selection=gallery?null:[...groups.values()].flat().find(item=>item.key===ctx.selected)||null;
  const details=projectPlanDialog?.workspace?projectPlanDialog.details():null;
  const visibility=ctx.visibility.get(ctx.selected)||{base:true,annotations:true};
  mount(toolbar,{kind:'plan-toolbar',groups:[...groups].map(([label,items])=>({label,items})),selection,
   layers:!gallery&&details?{...details,...visibility}:null,onSelect:select,onUpload:upload,
   onVisibility:(layer,value)=>{const next={...visibility,[layer]:value};ctx.visibility.set(ctx.selected,next);projectPlanDialog?.visibility(next);paintPlanToolbar();}});
 }
 function dirty(){return !!notes&&(notes.busy||notes.value!==notes.base);}
 function validNotes(entry=notes){return !!entry&&entry.owner===identity()&&eligible()&&byBrand(state.projects||[]).some(p=>p.id===entry.pid);}
 function notesProps(){return {kind:'notes',value:notes.value,busy:notes.busy,dirty:dirty(),error:notes.error,status:notes.status,readOnly:notes.readOnly,onChange:value=>{notes.value=value;notes.error='';notes.status='';paintNotes();},onSave:()=>saveNotes().catch(()=>{})};}
 function paintNotes(){const target=document.querySelector('.studio-notes-host');if(target&&notes)mount(target,notesProps());}
 async function saveNotes(){
  const entry=notes;if(!validNotes(entry)||entry.busy||entry.readOnly)return false;
  const p=state.projects.find(p=>p.id===entry.pid),previous=p.notes;
  if(String(previous??'')!==entry.base){entry.error='Las notas han cambiado desde otro lugar. Conserva tu texto y vuelve a abrirlas antes de guardar.';paintNotes();throw Error(entry.error);}
  entry.busy=true;entry.error='';paintNotes();p.notes=entry.value;
  try{
   await persistEditorCopy();if(!validNotes(entry))throw Error('La sesión ha cambiado.');if(state.projects.find(item=>item.id===entry.pid)?.notes!==entry.value)throw Error('Las notas han cambiado mientras se guardaban. Conserva tu texto antes de continuar.');
   entry.base=entry.value;entry.status='Copia guardada en este navegador. Consulta la sincronización en el indicador de guardado.';cloudDirty();
   return true;
  }catch(error){if(p.notes===entry.value){if(previous===undefined)delete p.notes;else p.notes=previous;}entry.error=error.message||'No se pudieron guardar las notas.';throw error;}
  finally{entry.busy=false;paintNotes();}
 }
 function navigate(action){
  if(!dirty())return false;
  if(!validNotes())return false;
  if(notes.busy){toast('Espera a que termine el guardado de las notas.');return true;}
  const entry=notes;
  return ModernoUnsavedChanges.show({primaryLabel:'Guardar notas',valid:()=>notes===entry&&validNotes(entry),save:saveNotes,discard:()=>{entry.value=entry.base;},leave:()=>{notes=null;action?.();}});
 }
 async function findTaskPlan(p,value){
  if(String(p.id)!==value.projectId)return null;
  for(const row of plans(p)){
   if(row.collection!==value.collection)continue;
   if(row.file.id!=null&&row.file.id!==''&&value.fileId!=='id:'+row.file.id)continue;
   const ref=await ModernoProjectTaskDetail.reference(p.id,row.collection,row.file);
   if(ModernoProjectTaskDetail.matches(value,ref))return row;
  }
  return null;
 }
 function finishTaskFocus(ctx){
  const handle=projectPlanDialog,focus=ctx.taskFocus;
  if(!handle||!focus||focus.key!==ctx.selected)return;
  ctx.taskFocus=null;
  Promise.resolve(handle.showTaskPoint(focus.value,focus.id)).then(found=>{
   if(found===false&&projectPlanDialog===handle)toast('La página de la tarea no está disponible en este plano.');
  }).catch(error=>toast(error.message));
 }
 function openTaskDetail(p,id,pin=null){
  const own=identity();
  const getProject=()=>{const project=inProject();return project?.id===p.id&&own===identity()?project:null;};
  const navigate=({id,value,row,place,expected})=>{
   if(!getProject())return;
   const ctx=context(),fromPlan=section()==='planos';
   if(place){
    ctx.taskPlacement={id,expected,busy:false};
    ctx.planPanel=true;
   }else{
    ctx.taskPlacement=null;
    ctx.taskFocus={id,value,key:row.key};
    ctx.projectLayers={...ctx.projectLayers,tareas:true};
    if(innerWidth<768)ctx.planPanel=false;
   }
   if(!fromPlan){
    if(row?.available)ctx.selected=row.key;
    projTab('planos');
   }else if(row?.available&&row.key!==ctx.selected)select(row.key);
   else{
    paintPlanSidebar();
    projectPlanDialog?.visibility(planVisibility(ctx,ctx.selected));
    projectPlanDialog?.refreshTasks();
    finishTaskFocus(ctx);
   }
  };
  void ModernoProjectTaskDetail.open(p,id,{getProject,pin,section,findPlan:value=>{const project=getProject();return project?findTaskPlan(project,value):null;},navigate,
   canLocate:ModernoProjectTaskDetail.canPlace()&&plans(p).some(row=>row.available&&Boolean(row.type))}).catch(error=>toast(error.message));
 }
 function taskPlan(p,ctx,chosen,ref){
  const own=identity(),fileSource=fileSrc(chosen.file),version=String(chosen.file.planVersion||1)+':'+String(chosen.file.planAnnotations?.revision||'original');
  const valid=()=>inProject()===p&&identity()===own&&section()==='planos'&&ctx.selected===chosen.key&&
   p[chosen.collection]?.includes(chosen.file)&&fileSrc(chosen.file)===fileSource&&
   String(chosen.file.planVersion||1)+':'+String(chosen.file.planAnnotations?.revision||'original')===version;
  return {ref,valid,canPlace:ModernoProjectTaskDetail.canPlace,placement:()=>valid()&&ModernoProjectTaskDetail.canPlace()&&ctx.taskPlacement,
   markers:page=>(p.tasks||[]).flatMap(task=>{
    const value=ModernoProjectTaskDetail.location(task.planLocation);
    return value?.page===page&&ModernoProjectTaskDetail.matches(value,ref)?[{id:String(task.id),title:task.title||'Tarea',x:value.x,y:value.y}]:[];
   }),
   onOpen:id=>{if(valid())openTaskDetail(p,id);},
   onCreate:value=>{if(valid()&&ModernoProjectTaskDetail.canPlace())openTaskDetail(p,null,{value,name:chosen.file.name||'Plano',valid:async()=>{
    const project=inProject();
    return project?.id===p.id&&identity()===own&&section()==='planos'&&Boolean((await findTaskPlan(project,value))?.available);
   }});},
   onCancel:()=>{if(valid()&&!ctx.taskPlacement?.busy)ctx.taskPlacement=null;},
   async onPlace(value){
    const pending=ctx.taskPlacement;
    if(!valid()||!pending||pending.busy)return;
    const task=(p.tasks||[]).find(task=>String(task.id)===pending.id);
    pending.busy=true;
    try{
     await ModernoProjectTaskDetail.saveLocation(p,task,value,pending.expected,()=>valid()&&ctx.taskPlacement===pending);
     ctx.taskPlacement=null;
     toast('Ubicación guardada en este navegador');
    }finally{pending.busy=false;}
   },
  };
 }
 function showTasks(panel,p,ctx){
  const native=[...panel.children],own=identity();
  const valid=()=>panel.isConnected&&inProject()===p&&section()==='tareas'&&identity()===own;
  const edit=(id,column)=>{
   if(!valid())return;
   const index=id===undefined?-1:(p.tasks||[]).findIndex(task=>String(task.id)===id);
   if(index>=0||id===undefined)taskModal(p.id,index,column);
  };
  for(const child of native)child.hidden=true;
  if(ctx.taskView==='board'){
   panel.classList.add('studio-panel-tasks');
   const phases=panel.querySelector('.studio-task-phases-native');
   const profiles=new Map((state.users||[]).filter(user=>user&&!user.removed).map(user=>[user.name,user.avatar]));
   if(state.sessionUser?.avatar)profiles.set(meName(),state.sessionUser.avatar);
   const tickets=(p.tasks||[]).map(task=>{
    const assignees=taskAssignees(task),name=assignees[0]||'Sin responsable';
    const initials=assignees.length?name.trim().split(/\s+/).slice(0,2).map(part=>part[0]).join('').toUpperCase():'—';
    const due=ModernoDaily.due(task.due),blocked=taskBlocked(p,task);
    const deadline=due.date?`${due.label} · ${isoToEs(due.date)}`:'Sin fecha';
    return {id:String(task.id),ticketId:p.num,subject:task.title||'Tarea',project:p.name,
     detail:[p.name,task.type,blocked?'En espera de '+taskBlockers(p,task).map(dep=>dep.title).join(', '):''].filter(Boolean).join(' · '),
     column:task.col,priority:task.important?'high':'normal',
     slaState:task.col==='listo'?'cleared':due.kind==='overdue'?'risk':due.kind==='today'?'watch':due.date?'normal':'paused',
     slaTimer:due.date?new Date(due.date+'T12:00:00').toLocaleDateString('es-ES',{day:'numeric',month:'short'}):'Sin fecha',deadline,
     assignee:{name,initials,avatar:profiles.get(name)||undefined}};
   });
   mount(host(panel,'studio-task-board'),{kind:'task-board',native,tickets,initialFilter:ctx.taskBoardFilter,
    onFilter:value=>{if(valid())ctx.taskBoardFilter=value;},
    onOpen:id=>{if(valid())openTaskDetail(p,id);},onNew:column=>edit(undefined,column),
    onMove:(id,column)=>queueMicrotask(()=>{
     if(!valid())return;
     const task=(p.tasks||[]).find(task=>String(task.id)===id);
     moveProjectTask(p,task,column,valid);
    }),
    onList:()=>{if(valid()){ctx.taskView='list';render();}},
    onPhases:()=>{if(valid()&&phases)phases.hidden=!phases.hidden;},
    onImport:()=>{if(valid())taskImportModal(p.id);},
   });
   return;
  }
  const toolbar=host(panel,'studio-tasks-toolbar');
  mount(toolbar,{kind:'tasks-toolbar',mode:ctx.taskView,onMode:value=>{if(valid()&&value!==ctx.taskView){ctx.taskView=value;render();}}});
  mount(host(panel,'studio-task-list'),{kind:'task-list',statuses:KCOLS.map(([id,label])=>({id,label})),
   tasks:(p.tasks||[]).map(task=>({id:String(task.id),title:task.title||'Tarea',assignees:taskAssignees(task),due:task.due||'',state:task.col,important:!!task.important})),
   initialFilters:ctx.taskFilters,onFilters:value=>{ctx.taskFilters=value;},onOpen:edit,onNew:()=>edit()});
 }
 function showDiary(panel,p){
  const native=panel.querySelector('.project-diary');if(!native||!projectDiaryAccess())return;
  const own=identity(),entries=native.querySelectorAll('.project-diary-entry');
  const valid=()=>inProject()===p&&section()==='diario'&&identity()===own&&projectDiaryAccess();
  const visits=projectDiaryEntries(p).map((visit,index)=>({id:visit.id,date:String(visit.date||''),author:visit.createdBy||'Equipo',notes:visit.txt||'',
   photos:[...entries[index].querySelectorAll('img')].map(img=>({name:img.alt,src:img.getAttribute('src')||undefined,privateSrc:img.dataset.privateFile})),
  }));
  mount(host(panel,'studio-diary-host'),{kind:'diary',native,visits,
   onEdit:id=>{if(valid())projectDiaryOpen(p.id,id);},
   onPhoto:(id,index)=>{if(valid())projectDiaryPhoto(p.id,id,index);},
   loadPhoto:image=>{if(valid())fileLoadImage(image).catch(()=>{image.alt='Imagen no disponible';});},
  });
 }
 function showFiles(panel,p,ctx){
  const native=panel.querySelector('#pj-espacio')?.parentElement;if(!native)return;
  const own=identity(),valid=()=>inProject()===p&&section()==='archivos'&&identity()===own;
  const files=(p.files||[]).flatMap((stored,index)=>{
   const file=fobj(stored);if(!file||ModernoProjectDocuments.category(file)!=='archivos')return [];
   const name=String(file.name||'Archivo'),extension=name.includes('.')?name.split('.').pop().toUpperCase():'';
   const available=fileOk(file);
   return [{stored,key:String(index),name,format:extension||'Archivo',date:String(file.when||''),available,clientVisible:fileCli(file),
    signed:!!file.signed,canMove:!file.docRef&&!file.docKind,canAnnotate:available&&!file.subiendo&&!!ModernoProjectDocuments.type(file)}];
  });
  const onAction=(action,key)=>{
   if(!valid())return;const file=files.find(item=>item.key===key),index=Number(key);
   if(!file||p.files?.[index]!==file.stored)return;
   if(action==='open')fileView(p.id,index);
   if(action==='annotate'&&file.canAnnotate)projectPlanOpen(p.id,index,'files');
   if(action==='move'&&file.canMove)projectFileMove(p.id,index);
   if(action==='remove')trashFile(p.id,index);
  };
  mount(host(panel,'studio-files-host'),{kind:'files',native,files,initialFilters:ctx.fileFilters,
   onFilters:value=>{ctx.fileFilters=value;},onAction,onUpload:files=>{if(valid())addFiles(p.id,files,'archivos');},
   onLibrary:canView('documentos')?()=>{if(valid()&&canView('documentos'))ModernoOfficeDocuments.project(String(p.id));}:undefined,
  });
 }
 function showWork(panel,p,ctx){
  const banner=document.createElement('div');banner.className='studio-tasks-toolbar';panel.prepend(banner);
  mount(banner,{kind:'work-toolbar',mode:ctx.workView,onMode:value=>{if(['phases','gantt'].includes(value)&&value!==ctx.workView){ctx.workView=value;render();}}});
  if(ctx.workView!=='gantt')return;
  const native=document.createElement('div');native.hidden=true;
  while(banner.nextSibling)native.append(banner.nextSibling);
  panel.append(native);
  const target=host(panel,'studio-work-gantt');
  const own=identity(),records=(p.obraF||[]).slice();
  const phases=records.map((phase,index)=>({key:String(index),title:phase.name||'Fase de obra',start:String(phase.start||''),end:String(phase.end||''),
   color:/^#[0-9a-f]{6}$/i.test(phase.color||'')?phase.color:undefined,done:(phase.items||[]).filter(point=>point.done).length,total:(phase.items||[]).length,
  }));
  const valid=()=>target.isConnected&&inProject()===p&&section()==='obra'&&identity()===own;
  target.setAttribute('role','status');target.textContent='Cargando cronograma…';
  ganttModule||=import('/project-work-gantt.js?v=2').catch(error=>{ganttModule=undefined;throw error;});
  ganttModule.then(module=>{
   if(!valid())return;target.removeAttribute('role');target.replaceChildren();
   const draw=()=>mount(target,{kind:'work-gantt',native,phases,context:ctx.workTimeline,
    onContext:value=>{if(valid()){ctx.workTimeline=value;draw();}},
    onOpen:key=>{if(!valid())return;const phase=records[Number(key)],index=phase?p.obraF?.indexOf(phase):-1;if(index>=0)obraPlanModal(p.id,index);},
   },module.mount);
   draw();
  }).catch(()=>{if(valid()){native.hidden=false;target.textContent='No se pudo cargar el cronograma.';}});
 }
 function showFinance(panel){
  const native=panel.querySelector('[data-project-finance-summary]');if(!native||myAccessLevel()==='colab')return;
  const metrics=[...native.querySelectorAll('[data-finance-metric]')].map(card=>{
   const progress=parseFloat(card.querySelector('.progressbar > div')?.style.width);
   return {key:card.dataset.financeMetric,label:card.querySelector('.lab').textContent,amount:card.querySelector('.val').textContent,
    note:card.querySelector('[data-finance-note]')?.textContent||'',progress:Number.isFinite(progress)?Math.max(0,Math.min(100,progress)):null};
  });
  const target=document.createElement('div');target.className='studio-project-finance';native.after(target);
  mount(target,{kind:'finance-summary',native,metrics});
 }
 function refresh(){
  cleanup();const next=identity();if(next!==owner){contexts.clear();notes=null;owner=next;}
  ModernoProjectTaskDetail.validate();
  const p=inProject();document.body.classList.toggle('project-studio-active',!!p);current=null;
  if(!p)return;
  const panel=document.getElementById('project-tab-panel'),dock=document.querySelector('#view .project-dock');if(!panel)return;
  if(dock){
   dock.classList.add('studio-project-dock');dock.removeAttribute('role');dock.replaceChildren();mount(dock,{kind:'dock',groups:groups(),section:section(),onSection:key=>{pendingDockFocus=null;projTab(key);},onKeyboardSection:key=>{pendingDockFocus=key;projTab(key);}});
  }
  const ctx=context(),sec=section();
  if(sec!=='planos'&&sec!=='tareas'){ctx.taskPlacement=null;ctx.taskFocus=null;}
  if(sec!=='planos')paintPlanDock(host(panel.parentElement,'studio-plan-dock is-fixed'),p,ctx);
  panel.setAttribute('aria-label',sec==='proyecto'?'Resumen del proyecto':groups().flatMap(g=>g.items).find(i=>i.key===sec)?.label||'Herramientas del proyecto');panel.removeAttribute('aria-labelledby');
  if(sec==='tareas'){showTasks(panel,p,ctx);return;}
  if(sec==='diario'){showDiary(panel,p);return;}
  if(sec==='archivos'){showFiles(panel,p,ctx);return;}
  if(sec==='obra'){showWork(panel,p,ctx);return;}
  if(sec==='fin'){showFinance(panel);return;}
  if(sec==='notas'){
   const value=typeof p.notes==='string'?p.notes:'',readOnly=p.notes!=null&&typeof p.notes!=='string';
   if(!notes||notes.pid!==p.id||!dirty()&&(notes.base!==value||notes.readOnly!==readOnly))notes={pid:p.id,owner,value,base:value,busy:false,error:'',status:'',readOnly};
   panel.replaceChildren();const target=host(panel,'studio-notes-host');mount(target,notesProps());return;
  }
  if(sec!=='planos'&&sec!=='listas')return;
  const shopping=sec==='listas';
  const hasCanvas=!shopping||ctx.mode==='plan';
  panel.classList.toggle('studio-panel-canvas',hasCanvas);
  const original=document.createElement('div');original.className='studio-original';while(panel.firstChild)original.append(panel.firstChild);
  if(shopping)mount(host(panel,'studio-toolbar-host'),{kind:'shopping-toolbar',mode:ctx.mode,onMode:mode});
  if(!hasCanvas){panel.append(original);return;}

  const rows=plans(p);
  const empty=!shopping&&!rows.length,presentation=!shopping&&!empty;
  if(ctx.selected&&!rows.some(item=>item.key===ctx.selected&&item.available))ctx.selected=null;
  if(!ctx.selected){
   if(presentation){
    const latest=planGroups(rows).map(([row])=>row);
    ctx.selected=(latest.find(item=>item.available&&item.type)||latest.find(item=>item.available))?.key??null;
   }else if(!ctx.library){
    const supported=rows.filter(item=>item.available&&item.type&&item.type!=='application/vnd.dwg');
    if(supported.length===1)ctx.selected=supported[0].key;
   }
  }
  if(presentation&&ctx.planPanel===null)ctx.planPanel=true;
  if(!shopping)savePlanContext(ctx);
  const chosen=rows.find(item=>item.key===ctx.selected);
  const gallery=shopping&&(ctx.library||!chosen&&rows.length>0);
  const toolbar=shopping&&rows.length?host(panel,'studio-toolbar-host studio-plan-toolbar'):null;
  const layout=host(panel,'studio-layout'+(shopping?' is-combined':presentation?' is-plans-workspace':''));
  const sidebar=presentation?host(layout,'studio-plan-sidebar'):null;
  if(sidebar)sidebar.id='studio-plan-sidebar';
  const canvas=host(layout,'studio-canvas'+(empty?' studio-plans-empty':gallery?' studio-library':''));
  canvas.setAttribute('aria-label','Plano del proyecto');
  const planDock=shopping?null:host(layout,'studio-plan-dock');
  if(shopping){
   original.classList.add('studio-shopping');
   layout.classList.add('is-adjustable');
   const split=host(layout,'studio-split-host');
   canvas.slot='plan';original.slot='list';split.append(canvas,original);
   mount(split,{kind:'shopping-split',canvas,list:original,sizes:ctx.shoppingSizes,
    onResize:(orientation,size)=>{ctx.shoppingSizes[orientation]=size;}});
  }
  current={p,context:ctx,layout,canvas,gallery,toolbar,sidebar,dock:planDock,presentation,chosen};
  paintPlanToolbar();
  if(sidebar)paintPlanSidebar();
  else if(planDock)paintPlanDock(planDock,p,ctx);
  sizeLayout();
  if(gallery){
   canvas.innerHTML=ModernoPlanGallery.html(p);
   return;
  }
  if(retained&&projectPlanDialog?.workspace){canvas.append(retained);retained=null;projectPlanDialog.refreshTasks();finishTaskFocus(ctx);return;}
  if(chosen){
   const own=owner;
   queueMicrotask(()=>{if(!canvas.isConnected||identity()!==own||project()?.id!==p.id||projectPlanDialog)return;
    if(!chosen.type){canvas.textContent='El formato de este plano no es compatible con el visor.';return;}
    projectPlanOpen(p.id,chosen.index,chosen.collection,{
     host:canvas,presentation,context:ctx.views.get(chosen.key),visibility:presentation?planVisibility(ctx,chosen.key):ctx.visibility.get(chosen.key),
     onReady:presentation?()=>{paintPlanSidebar();finishTaskFocus(ctx);}:paintPlanToolbar,
     taskPlan:presentation?ref=>taskPlan(p,ctx,chosen,ref):null,
     onError:(root,error)=>mount(root,{kind:'error',message:error.message,onRetry:()=>select(chosen.key)}),
     onContext:value=>ctx.views.set(chosen.key,value),onClose:()=>{if(shopping)ctx.library=true;render();},
    });
   });
  }else if(empty){
   mount(canvas,{kind:'plans-empty',onUpload:files=>uploadPlans(p,canvas,files)});
  }else if(presentation){
   const message=document.createElement('p');message.setAttribute('role','status');
   message.textContent='El archivo del plano todavía no está disponible. Comprueba el estado de la subida.';
   canvas.append(message);
  }else mount(canvas,{kind:'empty',onUpload:upload});
 }
 function uploadPlans(p,canvas,files){
  if(!canvas.isConnected||current?.p!==p||inProject()!==p||section()!=='planos'||!files.length)return;
  const plans=files.filter(file=>/\.(pdf|dwg)$/i.test(file.name));
  if(!plans.length){toast('Selecciona un archivo PDF o DWG.');return;}
  return addFiles(p.id,plans,'planos');
 }
 function sizeLayout(){
  const layout=current?.layout;
  if(!layout?.isConnected)return;
  const main=layout.closest('.main');
  const bottom=Math.min(innerHeight,main?.getBoundingClientRect().bottom??innerHeight);
  layout.style.setProperty('--studio-height',Math.max(0,bottom-layout.getBoundingClientRect().top+(main?.scrollTop||0))+'px');
 }
 window.addEventListener('resize',sizeLayout);
 function beforeRender(){
  retained=null;remember();const p=inProject(),ctx=p&&context(),same=current?.p.id===p?.id&&owner===identity();
  const hasCanvas=p&&(section()==='planos'||!ctx.library&&section()==='listas'&&ctx.mode==='plan');
  const unchanged=same&&current?.chosen&&plans(p).some(row=>row.key===ctx.selected&&row.file===current.chosen.file&&row.available);
  if(unchanged&&hasCanvas&&current.presentation===(section()==='planos')&&projectPlanDialog?.workspace){retained=current.canvas?.querySelector('.project-plan-dialog');retained?.remove();}
 }
 const originalRender=render;render=function(){beforeRender();const result=originalRender.apply(this,arguments);refresh();return result;};
 window.addEventListener('beforeunload',event=>{if(dirty()){event.preventDefault();event.returnValue='';}});
 return {refresh,dirty,navigate,remember,saveNotes,groups,plans,context,openFromGallery,closePlanTab};
})();
