/* Project workspace composition. Records, uploads, editors and save contracts stay owned by the app. */
window.ModernoProjectStudio=(()=>{
 'use strict';
 const contexts=new Map(),components=new Map();let owner='',current=null,notes=null,retained=null,toolsHost=null,toolsResize=null,toolsMain=null,toolView=null,ganttModule,notesTimer,rayonDialog=null,presentationSheet=null;
 const workspaceClosures=new WeakMap();
 const identity=()=>JSON.stringify([ESTUDIO_ID,state.sessionUser?.id,state.sessionUser?.mail,_accessRole,state.brandFilter]);
 const eligible=()=>!_accessLoading&&!state.portalAnon&&['admin','miembro','colaborador'].includes(_accessRole)&&Boolean(state.sessionUser?.id||state.sessionUser?.mail)&&canView('proyecto');
 const project=()=>eligible()?byBrand(state.projects||[]).find(p=>String(p.id)===String(state.currentProject)):null;
 const section=()=>state.view==='estancia'?'listas':projectTabKey(state.projTab);
 const inProject=()=>['proyecto','estancia'].includes(state.view)&&project();
 const toolLabels={
  planos:'Planos',tareas:'Tareas',listas:'Compras',obra:'Obra',diario:'Diario de obra',
  notas:'Notas',archivos:'Documentos',fin:'Finanzas',conversaciones:'Conversaciones'
 };
 function context(){
  const id=String(state.currentProject);
  if(!contexts.has(id)){
   const saved=globalThis.ModernoProjectWorkspace?.planState?.(id);
   contexts.set(id,{
    selected:saved?.selected??null,views:new Map(),visibility:new Map(),
    planPanel:saved?.panel??null,projectLayers:{obra:true,productos:true,tareas:true},layerSections:{dwg:true,project:true},uploading:false,shoppingLists:new Map(),
    toolScroll:new Map(),taskView:'board',taskBoardFilter:'all',taskFilters:{query:'',state:'',page:0},taskPlacement:null,taskFocus:null,
    fileFilters:{query:'',format:'',view:'grid',page:0},
    workTimeline:{view:'followup',scale:'month',date:'',closed:[],zoom:1,treeWidth:null},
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
 const rayonKey=id=>'rayon:'+id;
 const samePdf=(a,b)=>a?.collection===b?.collection&&a?.id===b?.id;
 function rayonPdfRows(p,collections=['files','obraPlanos']){
  return collections.flatMap(collection=>(p[collection]||[]).flatMap((file,index)=>
   file&&!file.subiendo&&!file.docRef&&!file.docKind&&fileSrc(file)&&ModernoProjectDocuments.type(file)==='application/pdf'?
    [{collection,index,file,key:collection+':'+index,type:'application/pdf',available:true}]:[]));
 }
 async function rayonPdfRef(p,row){
  const {collection,file}=row;
  if(file.id!=null&&file.id!=='')return {collection,id:'id:'+file.id};
  const ref=await ModernoProjectTaskDetail.reference(p.id,collection,file);
  return ref&&{collection,id:ref.fileId};
 }
 async function resolveRayonPdf(p,ref){
  if(!ref)return null;
  let match=null;
  for(const row of rayonPdfRows(p,[ref.collection])){
   const legacy=row.file.id==null||row.file.id==='';
   if(legacy!==ref.id.startsWith('legacy:'))continue;
   if(!samePdf(await rayonPdfRef(p,row),ref))continue;
   if(match)return null;
   match=row;
  }
  return match;
 }
 const allowedPlanFile=file=>/\.(pdf|dwg|dxf)$/i.test(file.name);
 const planFormatMessage='Selecciona un archivo PDF, DWG o DXF.';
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
  sizeLayout();
 }
 function placeTools(){
  const main=document.querySelector('.main');
  if(!main||!toolsHost)return;
  if(main.nextElementSibling!==toolsHost)main.after(toolsHost);
  if(toolsMain!==main){
   if(toolsMain)toolsResize?.unobserve(toolsMain);
   toolsMain=main;
   toolsResize?.observe(main);
  }
 }
 function removeTools(){
  toolsResize?.disconnect();toolsResize=null;toolsMain=null;
  if(toolsHost){
   components.get(toolsHost)?.unmount();
   components.delete(toolsHost);
   toolsHost.remove();toolsHost=null;
  }
 }
 function toolNavigation(p,ctx,sidebar,isMounted=()=>true){
  const activeSection=section(),own=identity();
  const valid=()=>isMounted()&&inProject()===p&&section()===activeSection&&identity()===own;
  const actions={
   planos:()=>{
    if(activeSection!=='planos'){projTab('planos');return;}
    if(sidebar?.isConnected){ctx.planPanel=!ctx.planPanel;savePlanContext(ctx);paintPlanSidebar();}
   },
   tareas:()=>projTab('tareas'),
   listas:()=>projTab('listas'),
   obra:()=>projTab('obra'),
   diario:projectDiaryAccess()?()=>projTab('diario'):null,
   notas:()=>projTab('notas'),
   archivos:()=>projTab('archivos'),
   fin:ModernoProjectFinanceChat.canFinance()?()=>projTab('fin'):null,
   conversaciones:ModernoProjectFinanceChat.canChat()?()=>projTab('conversaciones'):null,
  };
  const tools=Object.entries(toolLabels).filter(([key])=>actions[key]).map(([key,label])=>({
   key,label,
   expanded:key==='planos'&&sidebar?ctx.planPanel:undefined,
   unread:key==='conversaciones'?ModernoProjectFinanceChat.unread(p):undefined,
   open:()=>{
    const reopen=key==='planos'||(key==='listas'&&state.view==='estancia');
    if(!valid()||(key===activeSection&&!reopen))return;
    actions[key]();
   },
  }));
  return {section:activeSection,tools};
 }
 function navigation(){
  const p=inProject();
  if(p)return toolNavigation(p,context(),current?.p===p&&current.sidebar?.isConnected?current.sidebar:null);
 }
 function paintTools(p,ctx,sidebar){
  if(!toolsHost){
   toolsHost=document.createElement('div');toolsHost.className='studio-project-tools';
   toolsResize=new ResizeObserver(sizeLayout);toolsResize.observe(toolsHost);
  }
  placeTools();
  mount(toolsHost,{kind:'project-tools',...toolNavigation(p,ctx,sidebar,()=>toolsHost?.isConnected)});
 }
 document.addEventListener('moderno:app-shell',placeTools);
 function rayonProject(dialog){
  if(dialog!==rayonDialog||dialog.owner!==identity()||section()!=='planos')return null;
  const active=inProject();
  return active?.id===dialog.projectId?active:null;
 }
 function closeRayon(dialog){
  if(dialog!==rayonDialog)return;
  rayonDialog=null;
  if(!dialog.busy)discardRayonUpload(dialog);
  dialog.host.remove();
  const component=components.get(dialog.host);
  components.delete(dialog.host);
  queueMicrotask(()=>{
   component?.unmount();
   if(dialog.focus?.isConnected)dialog.focus.focus();
  });
 }
 function discardRayonUpload(dialog){
  const upload=dialog.upload;
  dialog.upload=null;
  // Once a save has seen the reference, an in-flight cloud sync may also have seen it.
  if(upload&&!upload.exposed)void upload.discard();
 }
 async function commitRayon(dialog,values){
  const p=rayonProject(dialog);
  if(!p)throw Error('El proyecto activo ha cambiado.');
  if(dialog.busy)return;
  const previous=p.files,files=previous||[];
  const index=dialog.initial?files.findIndex(file=>ModernoRayonPlans.isRecord(file)&&file.id===dialog.initial.id):-1;
  if(dialog.initial){
   const current=ModernoRayonPlans.read(files[index]);
   if(current?.url!==dialog.initial.url||current?.name!==dialog.initial.name||!samePdf(current?.pdf,dialog.initial.pdf))throw Error('El enlace cambió en otra sesión. Vuelve a abrir sus opciones.');
  }
  const next=files.slice();
  let replacement;
  if(dialog.remove)next.splice(index,1);
  else{
   const result=ModernoRayonPlans.prepare(p,values,dialog.initial,dialog.recordId);
   if(result.field)return result;
   replacement=result.record;
   if(index===-1)next.push(replacement);
   else next[index]=replacement;
  }
  dialog.busy=true;
  p.files=next;
  try{
   await persistEditorCopy();
  }catch(error){
   if(p.files===next){
    if(dialog.remove&&!next.some(file=>file?.id===dialog.initial.id))next.splice(index,0,files[index]);
    if(replacement){
     const inserted=next.indexOf(replacement);
     if(inserted>=0){if(index===-1)next.splice(inserted,1);else next[inserted]=files[index];}
    }
    if(previous===undefined&&!next.length)delete p.files;
   }
   throw error;
  }finally{dialog.busy=false;}
  if(dialog.owner!==identity())return;
  cloudDirty();
  if(rayonProject(dialog)){
   closeRayon(dialog);
   if(!dialog.initial)selectRayon(replacement.id);
   else render();
  }
 }
 function beginRayon(p,initial){
  if(rayonDialog||inProject()!==p||section()!=='planos')return;
  const focus=document.activeElement?.shadowRoot?.activeElement||document.activeElement;
  const target=host(document.body,'studio-rayon-host');
  const dialog={projectId:p.id,owner:identity(),host:target,focus,initial,busy:false};
  rayonDialog=dialog;
  return dialog;
 }
 function openRayon(p,id,remove=false){
  const initial=id?ModernoRayonPlans.list(p).find(link=>link.id===id):null;
  if(id&&!initial)return;
  const dialog=beginRayon(p,initial);
  if(!dialog)return;
  dialog.remove=remove;
  dialog.recordId=initial?.id||crypto.randomUUID();
  const onClose=()=>{if(!dialog.busy)closeRayon(dialog);};
  const props=remove?{kind:'plan-rayon-unlink',name:initial.name,onRemove:()=>commitRayon(dialog),onClose}:
   {kind:'plan-rayon-editor',initial,onSave:values=>commitRayon(dialog,values),onClose};
  mount(dialog.host,props);
 }
 const canUploadRayonPdf=()=>_accessRole!=='colaborador';
 function openRayonPdf(p,id){
  const link=ModernoRayonPlans.list(p).find(item=>item.id===id);
  if(!link)return;
  const dialog=beginRayon(p,link);
  if(!dialog)return;
  const rows=rayonPdfRows(p);
  dialog.choices=new Map(rows.map(row=>[row.key,row]));
  mount(dialog.host,{kind:'plan-rayon-pdf',link,canUpload:canUploadRayonPdf(),
   choices:rows.map(row=>({key:row.key,name:row.file.name||'PDF del proyecto'})),
   currentKey:link.pdf&&(rows.find(row=>row.collection===link.pdf.collection&&'id:'+row.file.id===link.pdf.id)?.key||'current'),
   onClose:()=>{if(!dialog.busy)closeRayon(dialog);},onSave:input=>commitRayonPdf(dialog,input),
  });
 }
 async function commitRayonPdf(dialog,{key,file}){
  const p=rayonProject(dialog);
  if(!p)throw Error('El proyecto activo ha cambiado.');
  if(dialog.busy)return;
  dialog.busy=true;
  let uploaded,ref,row;
  try{
   if(file){
    if(!canUploadRayonPdf())throw Error('Elige un PDF que ya esté en el proyecto.');
    if(file.size>50*1024*1024)throw Error('El PDF no puede superar los 50 MB.');
    if(!/\.pdf$/i.test(file.name)||!(await file.slice(0,1024).text()).includes('%PDF-'))throw Error('Selecciona un archivo PDF válido.');
    if(rayonProject(dialog)!==p)throw Error('El proyecto activo ha cambiado.');
    if(dialog.upload?.input!==file){
     discardRayonUpload(dialog);
     const pdf=new File([file],file.name,{type:'application/pdf'});
     const {files:[stored],discard}=await ModernoProjectTaskDetail.prepareFiles([pdf],()=>rayonProject(dialog)===p);
     dialog.upload={input:file,record:{...stored,id:crypto.randomUUID(),cat:'documento',cli:false},discard};
    }
    uploaded=dialog.upload.record;
    ref=await rayonPdfRef(p,{collection:'files',file:uploaded});
   }else{
    const choice=dialog.choices.get(key);
    row=choice&&rayonPdfRows(p,[choice.collection]).find(item=>item.file===choice.file);
    if(!row)throw Error('El PDF seleccionado ya no está disponible en este proyecto.');
    ref=await rayonPdfRef(p,row);
    if((await resolveRayonPdf(p,ref))?.file!==row.file)throw Error('El PDF seleccionado coincide con otro archivo del proyecto. Sube el archivo para asociarlo a este plano.');
   }
   if(rayonProject(dialog)!==p)throw Error('El proyecto activo ha cambiado.');
   if(row&&!p[row.collection]?.includes(row.file))throw Error('El PDF seleccionado ya no está disponible en este proyecto.');
   const files=p.files||[],index=files.findIndex(item=>item?.id===dialog.initial.id&&ModernoRayonPlans.isRecord(item));
   const previous=files[index],link=ModernoRayonPlans.read(previous);
   if(link?.url!==dialog.initial.url||!samePdf(link?.pdf,dialog.initial.pdf))throw Error('El plano de Rayon cambió en otra sesión. Vuelve a abrir sus opciones.');
   const replacement=ModernoRayonPlans.withPdf(previous,ref);
   if(!replacement)throw Error('No se pudo asociar el PDF.');
   if(samePdf(link.pdf,ref))throw Error('Elige un PDF distinto de la vista actual.');
   const next=files.slice();next[index]=replacement;
   if(uploaded){dialog.upload.exposed=true;next.push(uploaded);}
   p.files=next;
   try{await persistEditorCopy();}catch(error){
    if(p.files===next){
     const replaced=next.indexOf(replacement);
     if(replaced>=0)next[replaced]=previous;
     const added=next.indexOf(uploaded);
     if(added>=0)next.splice(added,1);
    }
    throw error;
   }
   if(uploaded)dialog.upload=null;
   else discardRayonUpload(dialog);
   if(dialog.owner!==identity())return;
   cloudDirty();
   if(rayonProject(dialog)!==p)return;
   const selectedKey=rayonKey(link.id);
   if(context().selected===selectedKey)await closeWorkspacePlan();
   if(rayonProject(dialog)!==p)return;
   context().views.delete(selectedKey);
   closeRayon(dialog);
   selectRayon(link.id);
  }finally{dialog.busy=false;if(dialog!==rayonDialog)discardRayonUpload(dialog);}
 }
 function selectRayon(id){
  select(rayonKey(id),matchMedia('(max-width:767px)').matches);
 }
 function paintRayonActions(session){
  if(!session.rayon)return;
  mount(host(session.canvas,'studio-rayon-actions'),{kind:'plan-rayon-actions',link:session.rayon,
   onPdf:()=>{if(current===session)openRayonPdf(session.p,session.rayon.id);}});
 }
 function closeWorkspacePlan(){
  const viewer=projectPlanDialog;
  if(!viewer?.workspace)return;
  if(!workspaceClosures.has(viewer))workspaceClosures.set(viewer,viewer.dismiss(true,false));
  return workspaceClosures.get(viewer);
 }
 async function showSelectedPlan(session,normalPlan){
  const {p,context:ctx,canvas,rayon,presentation}=session,key=ctx.selected;
  const active=()=>current===session&&canvas.isConnected&&identity()===owner&&inProject()===p&&section()==='planos'&&ctx.selected===key;
  let chosen=normalPlan;
  if(rayon){
   try{chosen=await resolveRayonPdf(p,rayon.pdf);}catch{chosen=null;}
  }
  if(!active())return;
  if(projectPlanDialog?.workspace)await closeWorkspacePlan();
  if(!active()||projectPlanDialog)return;
  if(chosen){
   const index=p[chosen.collection]?.indexOf(chosen.file)??-1;
   chosen=index>=0?{...chosen,index}:null;
  }
  if(!chosen&&rayon){
   mount(host(canvas,'studio-split-host'),{kind:'plan-rayon-placeholder',link:rayon,
    onPdf:()=>{if(active())openRayonPdf(p,rayon.id);}});
   return;
  }
  if(!chosen?.type){canvas.textContent='El formato de este plano no es compatible con el visor.';return;}
  session.chosen={...chosen,key};
  projectPlanOpen(p.id,chosen.index,chosen.collection,{
   host:canvas,presentation,context:ctx.views.get(key),visibility:planVisibility(ctx,key),
   onReady:()=>{paintPlanSidebar();finishTaskFocus(ctx);},
   taskPlan:ref=>taskPlan(p,ctx,session.chosen,ref),
   onError:(root,error)=>mount(root,{kind:'error',message:error.message,onRetry:()=>select(key)}),
   onContext:value=>ctx.views.set(key,value),onClose:()=>render(),
  });
  paintRayonActions(session);
 }
 function paintPlanSidebar(){
  if(!current?.sidebar?.isConnected)return;
  const session=current,{p,context:ctx,sidebar,canvas}=session;
  const valid=()=>current===session&&sidebar.isConnected&&inProject()===p&&section()==='planos';
  const details=projectPlanDialog?.details(),cadState=ctx.visibility.get(ctx.selected)?.cadLayers||{};
  sidebar.hidden=!ctx.planPanel;
  paintTools(p,ctx,sidebar);
  if(!ctx.planPanel){placePlanZoom(sidebar);return;}
  const groups=planGroups(plans(p));
  const version=row=>({key:row.key,name:row.file.name||'Plano',version:row.file.planVersion||1,available:row.available});
  mount(sidebar,{kind:'plan-sidebar',
   plans:groups.map(([latest,...history])=>({...version(latest),active:[latest,...history].some(row=>row.key===ctx.selected),history:history.map(version)})),
   rayon:{links:ModernoRayonPlans.list(p).map(link=>({...link,hasPdf:Boolean(link.pdf)})),activeId:session.rayon?.id,
    onSelect:id=>{if(valid())selectRayon(id);},onPdf:id=>{if(valid())openRayonPdf(p,id);},
    onLink:()=>{if(valid())openRayon(p);},onEdit:id=>{if(valid())openRayon(p,id);},onRemove:id=>{if(valid())openRayon(p,id,true);}},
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
  if(!allowedPlanFile(file)){toast(planFormatMessage);return;}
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
   cloudDirty();toast('Nueva versión añadida');
   if(inProject()===p&&section()==='planos'&&ctx.selected===selected)select('files:'+id);
  }catch(error){if(allowed())toast(error.message||'No se pudo guardar la nueva versión.');}
  finally{ctx.uploading=false;paintPlanSidebar();}
 }
 function mount(host,props,factory=ModernoProfileComponent.mountProjectStudio){
  let c=components.get(host);
  if(!c){
   c=factory(host,()=>{
    if(props.kind==='project-shopping'){ModernoProjectShopping.fallback(host);return;}
    if(props.kind==='work-gantt'){props.onError();return;}
    if(props.kind==='presentation-create'){props.onFailure();return;}
    if(props.kind.startsWith('presentation-')&&props.native){props.native.hidden=false;host.remove();return;}
    if(['diary','finance-summary','project-shopping-index'].includes(props.kind)){
     props.native.hidden=false;host.remove();
     if(props.kind==='project-shopping-index')host.dispatchEvent(new Event('moderno:shopping-list-index-ready'));
     return;
    }
    if(props.kind==='task-board'){for(const child of props.native)child.hidden=false;host.remove();return;}
    if(props.kind==='plan-sidebar'){delete host.dataset.reuiReady;queueMicrotask(()=>placePlanZoom(host));}
    host.textContent='No se ha podido cargar este panel. Recarga cuando hayas guardado tus cambios.';
   },()=>{
    if(props.kind==='plan-sidebar')placePlanZoom(host);
    if(['diary','finance-summary','project-shopping-index'].includes(props.kind)&&host.isConnected)props.native.hidden=true;
    if((props.kind==='diary'||props.kind==='project-tools')&&host.isConnected)sizeLayout();
    if(props.kind==='project-shopping-index'&&host.isConnected)host.dispatchEvent(new Event('moderno:shopping-list-index-ready'));
    if(props.kind.startsWith('presentation-')&&props.native&&host.isConnected)props.native.hidden=true;
   });
   components.set(host,c);
  }
  c.update(props);return c;
 }
 function cleanup(){for(const [host,c] of components)if(!host.isConnected){c.unmount();components.delete(host);}}
 function presentationControls(root,kind,values){
  if(!window.ModernoProfileComponent?.mountProjectStudio)return;
  const target=root.querySelector(`[data-presentation-target="${kind}"]`),native=target?.nextElementSibling;
  if(!target||!native?.hasAttribute('data-presentation-native')||components.has(target))return;
  mount(target,{kind:'presentation-'+kind,native,...values});
 }
 function showPresentationIndex(panel,p){
  const own=identity();
  const valid=()=>inProject()===p&&section()==='pres'&&identity()===own;
  presentationControls(panel,'index',{
   project:p.num+' '+p.name,
   rows:(p.pres||[]).map(pr=>({id:pr.id,name:pr.name,pages:pr.pages.length,visible:!!pr.visible})),
   onCreate:()=>{if(valid())presNew(p.id);},
   onAction:(action,id)=>{if(valid())presListAction(p.id,id,action);},
  });
 }
 function showPresentationEditor(){
  const view=document.getElementById('view');
  if(!view||!presCur)return;
  const {p,pr}=presGet(),scope=presCur,own=identity();
  const valid=()=>state.view==='presedit'&&presCur===scope&&identity()===own;
  presentationControls(view,'toolbar',{
   name:pr.name,client:presClient,orientation:pr.orient==='h'?'h':'v',foot:!!pr.foot?.on,
   commentsOpen:presComm,comments:pr.comments?.length||0,visible:!!pr.visible,
   onAction:(action,value)=>{if(valid())presToolbarAction(action,value);},
  });
  const element=presEl();
  if(presClient||!element)return;
  presentationControls(view,'selection',{
   element,fonts:Object.entries(PFONT_NAMES).map(([value,label])=>({value,label})),
   rooms:(p.rooms||[]).map(room=>({value:String(room.id),label:room.name})),
   onAction:(action,value)=>{if(valid()&&!presClient&&presEl()===element)presSelectionAction(action,value);},
   onFile:file=>{if(valid()&&!presClient&&presEl()===element)pinImgUp(file);},
  });
 }
 function activePresentationSheet(entry){
  return entry&&inProject()===entry.p&&section()==='pres'&&entry.owner===identity();
 }
 function closePresentationSheet(){
  const entry=presentationSheet;
  if(!entry)return;
  presentationSheet=null;entry.host.remove();
  queueMicrotask(cleanup);
  if(activePresentationSheet(entry)&&entry.focus?.isConnected)entry.focus.focus({preventScroll:true});
 }
 function openPresentationSheet(id){
  const p=inProject();
  if(!window.ModernoProfileComponent?.mountProjectStudio||p?.id!==id||section()!=='pres')return false;
  if(presentationSheet)return true;
  closeModal();
  const entry={p,owner:identity(),host:host(document.body,'studio-presentation-sheet'),
   focus:document.activeElement?.shadowRoot?.activeElement||document.activeElement};
  presentationSheet=entry;
  mount(entry.host,{kind:'presentation-create',onClose:closePresentationSheet,
   onCreate:name=>{if(presentationSheet===entry&&activePresentationSheet(entry)){closePresentationSheet();presCreate(id,name);}},
   onFailure:()=>{if(presentationSheet===entry){closePresentationSheet();if(activePresentationSheet(entry))presNew(id,true);}},
  });
  return true;
 }
 function host(parent,cls){const node=document.createElement('div');node.className=cls;parent.append(node);return node;}
 function guard(action){
  if(globalThis.ModernoUnsavedChanges?.active())return true;
  if(navigate(action))return true;
  if(projectPlanDialog?.navigate){projectPlanDialog.navigate(action);return true;}
  return false;
 }
 function select(key,closePanel=false){
  if(!inProject())return;
  const ctx=context();
  if(ctx.selected===key&&projectPlanDialog?.details?.()){
   if(closePanel){ctx.planPanel=false;savePlanContext(ctx);paintPlanSidebar();}
   return;
  }
  if(guard(()=>select(key,closePanel)))return;
  if(closePanel)ctx.planPanel=false;
  ctx.selected=key;savePlanContext(ctx);render();
 }
 function remember(){if(current&&projectPlanDialog?.workspace&&projectPlanDialog.context){current.context.views.set(current.context.selected,projectPlanDialog.context());}}
 function dirty(){return !!notes&&(notes.busy||notes.value!==notes.base);}
 function validNotes(entry=notes){return !!entry&&entry.owner===identity()&&eligible()&&byBrand(state.projects||[]).some(p=>p.id===entry.pid);}
 function scheduleNotesSave(entry){
  clearTimeout(notesTimer);
  notesTimer=setTimeout(()=>{if(notes===entry&&dirty())saveNotes().catch(()=>{});},1200);
 }
 function editNotes(value){
  if(!validNotes()||notes.readOnly)return;
  const entry=notes;entry.value=value;entry.error='';entry.status='';paintNotes();
  scheduleNotesSave(entry);
 }
 function notesProps(){return {kind:'notes',value:notes.value,busy:notes.busy,dirty:dirty(),error:notes.error,status:notes.status,readOnly:notes.readOnly,onChange:editNotes,onSave:()=>saveNotes().catch(()=>{})};}
 function paintNotes(){const target=document.querySelector('.studio-notes-fallback');if(target&&notes)mount(target,notesProps());ModernoProjectNotes.updateLegacy();}
 async function saveNotes(){
  const entry=notes;if(!validNotes(entry)||entry.readOnly)return false;
  if(entry.saving)return entry.saving;
  clearTimeout(notesTimer);
  const p=state.projects.find(p=>p.id===entry.pid),previous=p.notes;
  if(String(previous??'')!==entry.base){entry.error='Las notas han cambiado desde otro lugar. Conserva tu texto y vuelve a abrirlas antes de guardar.';paintNotes();throw Error(entry.error);}
  const savedValue=entry.value;
  entry.busy=true;entry.error='';paintNotes();p.notes=savedValue;
  entry.saving=(async()=>{
   try{
    await persistEditorCopy();if(!validNotes(entry))throw Error('La sesión ha cambiado.');if(state.projects.find(item=>item.id===entry.pid)?.notes!==savedValue)throw Error('Las notas han cambiado mientras se guardaban. Conserva tu texto antes de continuar.');
    entry.base=savedValue;cloudDirty();
    return true;
   }catch(error){if(p.notes===savedValue){if(previous===undefined)delete p.notes;else p.notes=previous;}entry.error=error.message||'No se pudieron guardar las notas.';throw error;}
   finally{entry.busy=false;entry.saving=null;paintNotes();if(notes===entry&&!entry.error&&entry.value!==entry.base)scheduleNotesSave(entry);}
  })();
  return entry.saving;
 }
 function navigate(action){
  if(ModernoProjectDiary.navigate(action))return true;
  if(ModernoProjectNotes.navigate(action))return true;
  if(!dirty())return false;
  if(!validNotes())return false;
  const entry=notes;
  const valid=()=>notes===entry&&validNotes(entry);
  const confirm=()=>{
   clearTimeout(notesTimer);
   return ModernoUnsavedChanges.show({primaryLabel:'Guardar notas',valid,save:saveNotes,discard:()=>{entry.value=entry.base;},
    onContinue:()=>{if(!entry.error)scheduleNotesSave(entry);},leave:()=>{notes=null;action?.();}});
  };
  clearTimeout(notesTimer);
  if(!entry.saving)return confirm();
  if(!entry.leaving){
   entry.leaving=true;
   void entry.saving.then(()=>{
    if(!valid())return;
    if(dirty())confirm();else action?.();
   }).catch(()=>{if(valid())confirm();}).finally(()=>{entry.leaving=false;});
  }
  return true;
 }
 async function findTaskPlan(p,value){
  if(String(p.id)!==value.projectId)return null;
  for(const row of plans(p)){
   if(row.collection!==value.collection)continue;
   if(row.file.id!=null&&row.file.id!==''&&value.fileId!=='id:'+row.file.id)continue;
   const ref=await ModernoProjectTaskDetail.reference(p.id,row.collection,row.file);
   if(ModernoProjectTaskDetail.matches(value,ref))return row;
  }
  const pdf={collection:value.collection,id:value.fileId};
  const rayon=ModernoRayonPlans.list(p).find(link=>samePdf(link.pdf,pdf));
  if(rayon){
   const row=await resolveRayonPdf(p,pdf);
   const ref=row&&await ModernoProjectTaskDetail.reference(p.id,row.collection,row.file);
   if(ModernoProjectTaskDetail.matches(value,ref))return {...row,key:rayonKey(rayon.id)};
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
 function openTaskDetail(p,id,pin=null,photoRef='',request={}){
  const own=identity(),origin=state.view;
  const editorSection=()=>request.global?state.view:section();
  const getProject=()=>{
   if(own!==identity()||!eligible())return null;
   const project=request.global&&state.view===origin?byBrand(state.projects||[]).find(candidate=>candidate.id===p.id&&!candidate.tpl):inProject();
   return project?.id===p.id?project:null;
  };
  const navigate=({id,value,row,place,expected})=>{
   if(!getProject())return;
   request.beforeNavigate?.();
   if(request.global){go('proyecto',p.id);if(inProject()?.id!==p.id)return;}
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
  return ModernoProjectTaskDetail.open(p,id,{...request,getProject,pin,photoRef,section:editorSection,findPlan:value=>{const project=getProject();return project?findTaskPlan(project,value):null;},navigate,
   canLocate:canLocateTask(p)}).catch(error=>{request.onClose?.({navigated:false});toast(error.message);});
 }
 function canLocateTask(p){return ModernoProjectTaskDetail.canPlace()&&plans(p).some(row=>row.available&&Boolean(row.type));}
 function openDiaryDraftTask(p,draft){
  const own=identity(),view=()=>state.view==='proyecto'?section():state.view;
  const getProject=()=>eligible()&&identity()===own&&byBrand(state.projects||[]).includes(p)?p:null;
  return ModernoProjectTaskDetail.open(p,null,{getProject,draft,section:view,canLocate:canLocateTask(p),findPlan:value=>getProject()?findTaskPlan(p,value):null});
 }
 const openDiarySavedTask=(p,id,hooks)=>openTaskDetail(p,id,null,'',{...hooks,global:inProject()!==p});
 function placeDiaryDraftTask(p,after){
  if(!canLocateTask(p))return false;
  if(inProject()!==p)projectOpen(p.id);
  if(inProject()!==p)return false;
  const ctx=context();
  ctx.planPanel=innerWidth>=768||plans(p).filter(row=>row.available&&Boolean(row.type)).length>1;
  ctx.taskPlacement={busy:false,finish:value=>{
   ctx.taskPlacement=null;ctx.diaryFinish=()=>after(value);projTab('diario');
  }};
  if(section()!=='planos')projTab('planos');else render();
  return true;
 }
 function openTask(pid,index,column='pend',defaults={}){
  if(!eligible())return;
  const p=byBrand(state.projects||[]).find(project=>project.id===pid&&!project.tpl);
  if(!p||index>=0&&!p.tasks?.[index])return;
  if(document.getElementById('overlay')?.classList.contains('open'))closeModal();
  ensureTaskIds(p);
  return openTaskDetail(p,index>=0?p.tasks[index].id:null,null,'',{
   global:inProject()?.id!==p.id,defaults:{col:column,...defaults},
  });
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
   onCancel:()=>{
    const pending=ctx.taskPlacement;
    if(!valid()||pending?.busy)return;
    if(pending?.finish)queueMicrotask(()=>{if(valid()&&ctx.taskPlacement===pending)pending.finish(null);});
    else ctx.taskPlacement=null;
   },
   async onPlace(value){
    const pending=ctx.taskPlacement;
    if(!valid()||!pending||pending.busy)return;
    if(pending.finish){pending.finish(value);return;}
    const task=(p.tasks||[]).find(task=>String(task.id)===pending.id);
    pending.busy=true;
    try{
     await ModernoProjectTaskDetail.saveLocation(p,task,value,pending.expected,()=>valid()&&ctx.taskPlacement===pending);
     ctx.taskPlacement=null;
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
   if(index>=0||id===undefined)openTask(p.id,index,column);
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
 function showDiary(panel,p,ctx){
  const native=panel.querySelector('.project-diary');if(!native||!projectDiaryAccess())return;
  panel.classList.add('studio-panel-diary');
  const own=identity(),entries=native.querySelectorAll('.project-diary-entry');
  const valid=()=>inProject()===p&&section()==='diario'&&identity()===own&&projectDiaryAccess();
  const finish=ctx.diaryFinish;ctx.diaryFinish=null;
  queueMicrotask(()=>{if(valid()){if(finish)finish();else ModernoProjectDiary.resumePlan(p.id);}});
  const people=new Map((state.users||[]).filter(user=>user&&!user.removed).map(user=>[user.name,user.avatar]));
  if(state.sessionUser?.avatar)people.set(meName(),state.sessionUser.avatar);
  const numbers=new Map(projectDiaryRecords(p).sort((a,b)=>String(a.createdAt||'').localeCompare(String(b.createdAt||''))).map((visit,i)=>[visit,i+1]));
  const links=projectDiaryTaskLinks(p);
  const visits=projectDiaryEntries(p).map((visit,index)=>{
   const author=visit.createdBy||'Equipo';
   const images=entries[index]?.querySelectorAll('img');
   return {id:visit.id,number:numbers.get(visit),date:String(visit.date||''),time:projectDiaryTime(visit.start),avatar:people.get(author),author,notes:visit.txt||'',
    attendees:projectDiaryAttendees(visit).map(name=>({name,avatar:people.get(name)})),
    tasks:projectDiaryVisitTasks(p,visit).map(task=>({id:String(task.id),title:task.title||'Tarea',incident:task.type==='Incidencia'})),
    photos:(visit.files||[]).map((file,i)=>{
     const ref=projectDiaryPhotoRef(visit,file,i),img=images?.[i],task=links.get(ref);
     return {name:file.name||'Foto '+(i+1),ref,src:img?.getAttribute('src')||undefined,privateSrc:img?.dataset.privateFile,
      task:task?{id:String(task.id),title:task.title||'Tarea'}:undefined};
    }),
   };
  });
  mount(host(panel,'studio-diary-host'),{kind:'diary',native,visits,
   onEdit:id=>{if(valid())projectDiaryOpen(p.id,id);},
   onPhoto:(id,index)=>{if(valid())projectDiaryPhoto(p.id,id,index);},
   onOpenTask:id=>{if(valid())openTaskDetail(p,id);},
   onTask:ref=>{
    if(!valid()||!projectDiaryAttachment(p,ref))return;
    const task=projectDiaryTaskLinks(p).get(ref);
    openTaskDetail(p,task?.id,null,task?'':ref);
   },
   loadPhoto:image=>{if(valid())fileLoadImage(image).catch(()=>{image.alt='Imagen no disponible';});},
  });
  sizeLayout();
 }
 function showFiles(panel,p,ctx){
  panel.classList.add('studio-panel-drive');
  panel.replaceChildren();
  const target=host(panel,'studio-drive-host'),own=identity();
  const selectedProject=()=>inProject()?.id===p.id&&section()==='archivos'&&identity()===own?inProject():null;
  ModernoProjectDrive.show(target,{
   key:JSON.stringify([own,p.id]),project:selectedProject,valid:()=>Boolean(selectedProject()),settings:ctx.driveSettings??={},
   plan:key=>{if(selectedProject()){ctx.selected=key;savePlanContext(ctx);projTab('planos');}},
   task:task=>{
    if(!selectedProject()?.tasks?.includes(task))return;
    ctx.taskView='board';projTab('tareas');
    if(inProject()===p&&section()==='tareas')openTaskDetail(p,task.id);
   },
   error:()=>{target.textContent='No se pudo cargar el explorador. Vuelve a abrir Documentos.';target.setAttribute('role','alert');},
  });
 }
 function showWork(panel,p,ctx){
  panel.classList.add('studio-panel-work');
  panel.replaceChildren();
  const target=host(panel,'studio-work-gantt'),own=identity();
  const preference='moderno-work-view:'+JSON.stringify([ESTUDIO_ID,state.sessionUser?.id||state.sessionUser?.mail]);
  try{ctx.workTimeline.view=localStorage.getItem(preference)==='timeline'?'timeline':'followup';}catch{}
  const valid=()=>target.isConnected&&inProject()===p&&section()==='obra'&&identity()===own;
  const usable=()=>valid()&&!document.querySelector('#overlay.open,dialog[open]');
  const model=ModernoProjectWork;
  let writing=false;
  const failed=()=>{
   if(!valid())return;
   const status=document.createElement('p');
   status.className='studio-work-message';status.setAttribute('role','alert');
   status.textContent='No se pudo cargar Obra. Vuelve a abrir la herramienta para reintentar.';
   target.replaceWith(status);
  };
  const templates=()=>Array.isArray(state.obraTpl)?state.obraTpl:[];
  async function save(change){
   if(!usable()||writing)throw Error('El proyecto ha cambiado o hay otro guardado en curso.');
   writing=true;
   try{
    if(change.type==='save-template'){
     const name=String(change.value?.title||'').trim();
     if(!name||name.length>200||!p.obraF?.length)throw Error('Indica el nombre de una plantilla con capítulos.');
     const before=state.obraTpl,existing=templates();
     const id=existing.reduce((next,item)=>Math.max(next,(Number(item.id)||0)+1),Date.now());
     const after=[...existing,{id,name,fases:model.template(p.obraF),updated:WorkflowPolish.iso(new Date())}];
     state.obraTpl=after;
     try{await persistEditorCopy();}catch(error){if(state.obraTpl===after)state.obraTpl=before;throw error;}
     if(state.projects.includes(p))cloudDirty();
    }else await model.persist(p,change,usable);
   }finally{writing=false;}
  }
  target.setAttribute('role','status');target.textContent='Cargando Obra…';
  sizeLayout();
  ganttModule||=import('/project-work-gantt.js?v=2110').catch(error=>{ganttModule=undefined;throw error;});
  ganttModule.then(module=>{
   if(!valid())return;
   target.removeAttribute('role');target.replaceChildren();
   let data;
   const snapshot=()=>model.rows(p.obraF,WorkflowPolish.iso(new Date()));
   const draw=()=>{
    const versions=Object.fromEntries(data.flatMap(chapter=>[chapter,...chapter.works]).map(row=>[row.key,model.version(row)]));
    const share=_accessRole==='admin'&&p.obraShare?.active!==false&&/^[a-z0-9]+$/i.test(p.obraShare?.token||'')
     ? 'https://app.moderno.app/#/obra/'+p.obraShare.token : '';
    mount(target,{kind:'work-gantt',chapters:data,context:ctx.workTimeline,onError:failed,versions,share,
     importOptions:{
      catalog:ModernoProjectWorkCatalog.templates,
      templates:templates().filter(item=>item&&Array.isArray(item.fases)&&item.fases.length).map(item=>({id:String(item.id),name:item.name,chapters:item.fases})),
      parseCsv:async file=>model.parseImportCsv(await file.text()),
      preview:source=>model.previewImport(p.obraF,source),
     },
     editable:true,busy:writing,exportable:model.calendarRows(p).length>0,
     treeDefault:Math.min(338,Math.max(164,Math.round(panel.clientWidth*.44))),
     onContext:patch=>{
      if(!valid())return;
      if(patch.view)try{localStorage.setItem(preference,patch.view);}catch{}
      ctx.workTimeline={...ctx.workTimeline,...patch};queueMicrotask(()=>{if(valid())draw();});
     },
     onExport:()=>{if(usable())obraIcs(p.id);},
     onCommit:async change=>{
      await save(change);
      if(valid()){data=snapshot();draw();}
     },
    },module.mount);
   };
   data=snapshot();draw();
  }).catch(failed);
 }
 function showFinanceChat(panel,p,ctx,sec){
  if(sec==='fin'&&!ModernoProjectFinanceChat.canFinance()||sec==='conversaciones'&&!ModernoProjectFinanceChat.canChat()){
   ModernoProjectFinanceChat.stop();
   panel.replaceChildren();
   return;
  }
  panel.replaceChildren();
  panel.classList.add('studio-panel-finance-chat');
  const target=host(panel,'studio-finance-chat-host');
  const failure=()=>{
   target.remove();
   mount(host(panel,'studio-finance-chat-host'),{kind:'finance-chat-error',onBack:()=>render()});
  };
  ModernoProjectFinanceChat.show(target,p,sec,{
   read:()=>{if(inProject()===p&&section()===sec)paintTools(p,ctx);},
   failure,
  });
 }
 function refresh(){
  cleanup();const next=identity();if(next!==owner){ModernoProjectNotes.stop();ModernoProjectDrive.stop();ModernoProjectFinanceChat.reset();removeTools();contexts.clear();notes=null;owner=next;}
  ModernoProjectTaskDetail.validate();ModernoProjectDiary.validate();
  globalThis.ModernoPlanOptions?.validate?.();
  if(presentationSheet&&!activePresentationSheet(presentationSheet))closePresentationSheet();
  if(state.view==='presedit')showPresentationEditor();
  const p=inProject();document.body.classList.toggle('project-studio-active',!!p);current=null;
  if(rayonDialog&&!rayonProject(rayonDialog))closeRayon(rayonDialog);
  if(!p||section()!=='notas')ModernoProjectNotes.stop();
  if(!p||toolView?.pid!==p.id){ModernoProjectDrive.stop();ModernoProjectFinanceChat.stop();}
  if(!p){removeTools();toolView=null;return;}
  const panel=document.getElementById('project-tab-panel');if(!panel)return;
  const ctx=context(),sec=section();
  if(sec!=='archivos')ModernoProjectDrive.suspend();
  if(!['fin','conversaciones'].includes(sec))ModernoProjectFinanceChat.suspend();
  if(toolView?.ctx!==ctx||toolView?.section!==sec){
   if(sec==='tareas')ctx.taskFilters={...ctx.taskFilters,query:'',page:0};
   const view={pid:p.id,ctx,section:sec};toolView=view;
   requestAnimationFrame(()=>{
    const main=document.querySelector('.main');
    if(toolView===view&&main)main.scrollTop=ctx.toolScroll.get(sec)||0;
   });
  }
  if(sec!=='planos'&&sec!=='tareas'){ctx.taskPlacement=null;ctx.taskFocus=null;}
  if(sec!=='planos')paintTools(p,ctx);
  panel.setAttribute('aria-label',sec==='proyecto'?'Resumen del proyecto':toolLabels[sec]||'Espacio del proyecto');panel.removeAttribute('aria-labelledby');
  if(sec==='tareas'){showTasks(panel,p,ctx);return;}
  if(sec==='diario'){showDiary(panel,p,ctx);return;}
  if(sec==='pres'){showPresentationIndex(panel,p);return;}
  if(sec==='archivos'){showFiles(panel,p,ctx);return;}
  if(sec==='obra'){showWork(panel,p,ctx);return;}
  if(sec==='fin'||sec==='conversaciones'){showFinanceChat(panel,p,ctx,sec);return;}
  if(sec==='notas'){
   const value=typeof p.notes==='string'?p.notes:'',readOnly=p.notes!=null&&typeof p.notes!=='string';
   if(!notes||notes.pid!==p.id||!dirty()&&(notes.base!==value||notes.readOnly!==readOnly))notes={pid:p.id,owner,value,base:value,busy:false,error:'',status:'',readOnly};
   const entry=notes,key=JSON.stringify([owner,p.id]);
   panel.classList.add('studio-panel-notes');panel.replaceChildren();
   const target=host(panel,'studio-notes-host');
   const selectedProject=()=>inProject()?.id===p.id&&section()==='notas'&&identity()===entry.owner?inProject():null;
   ModernoProjectNotes.show(target,{key,project:selectedProject,valid:()=>Boolean(selectedProject()),selection:ctx.notePage,
    select:id=>{ctx.notePage=id;},legacy:()=>({value:entry.value,busy:entry.busy,dirty:dirty(),readOnly:entry.readOnly,error:entry.error,status:entry.status}),
    editLegacy:editNotes,saveLegacy:saveNotes,onFailure:()=>{target.classList.add('studio-notes-fallback');mount(target,notesProps());}});return;
  }
  if(sec==='listas'){
   if(state.view==='estancia'&&window.ModernoProjectShopping&&!panel.firstChild){
    ModernoProjectShopping.mount(panel,p,ctx,mount);
   }else if(state.view==='proyecto'&&window.ModernoProfileComponent?.mountProjectStudio&&!panel.querySelector('.shopping-list-index-host'))shoppingListIndexMount(panel,p,mount);
   return;
  }
  if(sec!=='planos')return;
  panel.classList.add('studio-panel-canvas');
  panel.replaceChildren();
  const rows=plans(p),links=ModernoRayonPlans.list(p);
  const empty=!rows.length&&!links.length,presentation=!empty;
  if(ctx.selected&&!rows.some(item=>item.key===ctx.selected&&item.available)&&!links.some(link=>rayonKey(link.id)===ctx.selected))ctx.selected=null;
  if(!ctx.selected&&presentation){
   const latest=planGroups(rows).map(([row])=>row);
   ctx.selected=latest.find(item=>item.available&&item.type)?.key??(links.length?rayonKey(links[0].id):latest.find(item=>item.available)?.key??null);
  }
  if(presentation&&ctx.planPanel===null)ctx.planPanel=true;
  savePlanContext(ctx);
  const chosen=rows.find(item=>item.key===ctx.selected);
  const rayon=links.find(link=>rayonKey(link.id)===ctx.selected);
  const layout=host(panel,'studio-layout'+(presentation?' is-plans-workspace':''));
  const sidebar=presentation?host(layout,'studio-plan-sidebar'):null;
  if(sidebar)sidebar.id='studio-plan-sidebar';
  const canvas=host(layout,'studio-canvas'+(empty?' studio-plans-empty':''));
  canvas.setAttribute('aria-label','Plano del proyecto');
  const session=current={p,context:ctx,layout,canvas,sidebar,presentation,chosen,rayon};
  if(sidebar)paintPlanSidebar();
  else paintTools(p,ctx);
  sizeLayout();
  if(retained&&projectPlanDialog?.workspace){
   canvas.append(retained.node);session.chosen=retained.chosen;retained=null;
   paintRayonActions(session);projectPlanDialog.refreshTasks();finishTaskFocus(ctx);return;
  }
  if(chosen||rayon){
   queueMicrotask(()=>showSelectedPlan(session,chosen));
  }else if(empty){
   mount(canvas,{kind:'plans-empty',onUpload:files=>uploadPlans(p,canvas,files),
    onRayon:()=>{if(current?.canvas===canvas)openRayon(p);},showIntegrations:!presentation});
  }else{
   const message=document.createElement('p');message.setAttribute('role','status');
   message.textContent='El archivo del plano todavía no está disponible. Comprueba el estado de la subida.';
   canvas.append(message);
  }
 }
 function uploadPlans(p,canvas,files){
  if(!canvas.isConnected||current?.p!==p||inProject()!==p||section()!=='planos'||!files.length)return;
  const plans=files.filter(allowedPlanFile);
  if(!plans.length){toast(planFormatMessage);return;}
  return addFiles(p.id,plans,'planos');
 }
 function toolContentBottom(bottom,span){
  if(!toolsHost?.isConnected)return bottom;
  const secretary=document.getElementById('moderno-secretario-corner');
  const controls=[toolsHost,secretary?.shadowRoot?.querySelector('button.fixed.bottom-4')];
  for(const control of controls){
   if(!control?.getClientRects().length||getComputedStyle(control).visibility==='hidden')continue;
   const box=control.getBoundingClientRect();
   if(!span||box.right>span.left&&box.left<span.right)bottom=Math.min(bottom,box.top-8);
  }
  return bottom;
 }
 function sizeLayout(){
  const tool=document.querySelector('#project-tab-panel :is(.studio-work-gantt,.studio-diary-host)');
  if(tool){
   const scroll=tool.closest('.main'),viewport=window.visualViewport;
   const end=Math.min(innerHeight,scroll?.getBoundingClientRect().bottom??innerHeight,viewport?viewport.offsetTop+viewport.height:innerHeight);
   const top=tool.getBoundingClientRect().top+(scroll?.scrollTop||0);
   const height=Math.max(0,end-top),clearance=Math.min(height,Math.max(0,end-toolContentBottom(end)));
   tool.style.setProperty('--studio-tool-height',height+'px');
   tool.style.setProperty('--studio-tool-clearance',clearance+'px');
   if(tool.classList.contains('studio-work-gantt'))tool.style.setProperty('--studio-work-height',Math.max(300,height-clearance)+'px');
  }
  const layout=current?.layout;
  if(!layout?.isConnected)return;
  const main=layout.closest('.main');
  const bottom=Math.min(innerHeight,main?.getBoundingClientRect().bottom??innerHeight);
  layout.style.setProperty('--studio-height',Math.max(0,bottom-layout.getBoundingClientRect().top+(main?.scrollTop||0))+'px');
  if(!current.sidebar)return;
  const sidebar=current.sidebar.getBoundingClientRect(),canvas=current.canvas.getBoundingClientRect();
  const navigation=current.canvas.querySelector('.studio-plan-navigation')?.getBoundingClientRect();
  const span={left:canvas.left,right:Math.min(canvas.right,navigation?.right>canvas.left?Math.max(canvas.left+200,navigation.right):canvas.left+200)};
  const clearance=range=>Math.min(Math.max(0,bottom-layout.getBoundingClientRect().top-48),Math.max(8,bottom-toolContentBottom(bottom,range)));
  layout.style.setProperty('--studio-plan-panel-clearance',clearance(sidebar)+'px');
  layout.style.setProperty('--studio-plan-navigation-clearance',clearance(span)+'px');
 }
 window.addEventListener('resize',sizeLayout);
 window.visualViewport?.addEventListener('resize',sizeLayout);
 document.addEventListener('moderno:sync-feedback',sizeLayout);
 function beforeRender(){
  if(toolView)toolView.ctx.toolScroll.set(toolView.section,document.querySelector('.main')?.scrollTop||0);
  retained=null;remember();const p=inProject(),ctx=p&&context(),same=current?.p.id===p?.id&&owner===identity();
  const hasCanvas=p&&section()==='planos';
  if(!same||!hasCanvas||!current.chosen||!projectPlanDialog?.workspace)return;
  const chosen=current.chosen;
  const rayon=current.rayon&&ModernoRayonPlans.list(p).find(link=>rayonKey(link.id)===ctx.selected);
  const unchanged=rayon?Boolean(rayon.pdf)&&samePdf(rayon.pdf,current.rayon.pdf)&&p[chosen.collection]?.[chosen.index]===chosen.file:
   plans(p).some(row=>row.key===ctx.selected&&row.file===chosen.file&&row.available);
  const node=unchanged&&current.canvas.querySelector('.project-plan-dialog');
  if(node){retained={node,chosen};node.remove();}
 }
 const originalRender=render;render=function(){beforeRender();const result=originalRender.apply(this,arguments);refresh();return result;};
 window.addEventListener('beforeunload',event=>{ModernoProjectNotes.capture();if(dirty()||ModernoProjectNotes.dirty()||ModernoProjectDiary.dirty()){event.preventDefault();event.returnValue='';}});
 return {refresh,navigation,openTask,openPresentationSheet,toolContentBottom,dirty:()=>dirty()||ModernoProjectNotes.dirty()||ModernoProjectDiary.dirty(),navigate,remember,saveNotes,plans,context,closePlanTab,openDiaryDraftTask,openDiarySavedTask,placeDiaryDraftTask,usesWorkTimeline:p=>project()===p};
})();
