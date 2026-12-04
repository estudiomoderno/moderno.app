/* Project workspace composition. Records, uploads, editors and save contracts stay owned by the app. */
window.ModernoProjectStudio=(()=>{
 'use strict';
 const contexts=new Map(),components=new Map();let owner='',current=null,notes=null,retained=null,pendingDockFocus=null;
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
 function context(){const id=String(state.currentProject);if(!contexts.has(id))contexts.set(id,{selected:null,resources:true,visibility:false,mode:'list',library:false,views:new Map(),base:true,annotations:true});return contexts.get(id);}
 function plans(p){return ['files','obraPlanos'].flatMap(collection=>(p[collection]||[]).map((file,index)=>({key:collection+':'+String(file.id??index),collection,index,file,name:String(file.name||'Plano'),type:ModernoProjectDocuments.type(file),available:!file.subiendo&&Boolean(fileSrc(file))})).filter(item=>collection==='obraPlanos'||ModernoProjectDocuments.category(item.file)==='planos'));}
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
 function mount(host,props){
  let c=components.get(host);
  if(!c){
   c=ModernoProfileComponent.mountProjectStudio(host,()=>{
    if(props.kind==='dock'){const replacement=document.createElement('div');replacement.innerHTML=projectTabsHtml(section());host.replaceWith(replacement.firstElementChild);return;}
    host.textContent='No se ha podido cargar este panel. Recarga cuando hayas guardado tus cambios.';
   },()=>{if(props.kind==='dock')focusDock(host);});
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
  if(guard(()=>select(key)))return;ctx.selected=key;ctx.library=false;if(innerWidth<700)ctx.resources=false;render();
 }
 function mode(value){if(!inProject()||!['list','plan'].includes(value)||context().mode===value)return;if(guard(()=>mode(value)))return;context().mode=value;render();}
 function remember(){if(current&&projectPlanDialog?.workspace&&projectPlanDialog.context){current.context.views.set(current.context.selected,projectPlanDialog.context());}}
 function toggleResources(){const ctx=context();ctx.resources=!ctx.resources;applyPanels();paint();}
 function toggleVisibility(){context().visibility=!context().visibility;applyPanels();paint();}
 function library(){if(guard(library))return;context().library=!context().library;render();}
 function applyPanels(){
  if(!current)return;const ctx=current.context;current.resources.hidden=!ctx.resources;current.visibility.hidden=!ctx.visibility;
  current.layout.classList.toggle('has-resources',ctx.resources);current.layout.classList.toggle('has-visibility',ctx.visibility);
 }
 function paint(){
  if(!current||!inProject())return;const {p,context:ctx,toolbar,resources,visibility,canvas}=current;
  const rows=plans(p);
  mount(toolbar,{kind:'toolbar',shopping:section()==='listas',canvas:!!canvas,mode:ctx.mode,resources:ctx.resources,visibility:ctx.visibility,onResources:toggleResources,onVisibility:toggleVisibility,onMode:mode,onUpload:upload,onLibrary:library});
  if(!canvas)return;
  mount(resources,{kind:'resources',plans:rows,selected:ctx.selected,onSelect:select,onClose:toggleResources,onUpload:upload,onSection:projTab});
  const info=projectPlanDialog?.details?.();
  mount(visibility,{kind:'visibility',available:!!info,base:ctx.base,annotations:ctx.annotations,annotationsAvailable:info&&!info.readOnly,layers:info?.layers,onClose:toggleVisibility,onVisible:(name,value)=>{ctx[name]=value;projectPlanDialog?.visibility?.({base:ctx.base,annotations:ctx.annotations});paint();},onDownload:()=>{const item=rows.find(item=>item.key===ctx.selected);if(item)descargaArchivo(fileSrc(item.file),item.file.name);}});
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
 function refreshHeader(){if(!inProject())return;
  const tools=document.querySelector('#project-window-bar .pw-tools')||document.querySelector('.project-detail-head');
  if(tools){let heading=tools.querySelector('.studio-header-actions');if(!heading)heading=host(tools,'studio-header-actions');mount(heading,{kind:'header',utilities:canView('utilidades'),onSection:projTab});}
 }
 function refresh(){
  cleanup();const next=identity();if(next!==owner){contexts.clear();notes=null;owner=next;}
  const p=inProject();document.body.classList.toggle('project-studio-active',!!p);current=null;
  if(!p)return;
  const panel=document.getElementById('project-tab-panel'),dock=document.querySelector('#view .project-dock');if(!panel||!dock)return;
  dock.classList.add('studio-project-dock');dock.removeAttribute('role');dock.replaceChildren();mount(dock,{kind:'dock',groups:groups(),section:section(),onSection:key=>{pendingDockFocus=null;projTab(key);},onKeyboardSection:key=>{pendingDockFocus=key;projTab(key);}});
  refreshHeader();
  const ctx=context(),sec=section();
  panel.setAttribute('aria-label',sec==='proyecto'?'Resumen del proyecto':groups().flatMap(g=>g.items).find(i=>i.key===sec)?.label||'Herramientas del proyecto');panel.removeAttribute('aria-labelledby');
  if(sec==='notas'){
   const value=typeof p.notes==='string'?p.notes:'',readOnly=p.notes!=null&&typeof p.notes!=='string';
   if(!notes||notes.pid!==p.id||!dirty()&&(notes.base!==value||notes.readOnly!==readOnly))notes={pid:p.id,owner,value,base:value,busy:false,error:'',status:'',readOnly};
   panel.replaceChildren();const target=host(panel,'studio-notes-host');mount(target,notesProps());return;
  }
  if(sec!=='planos'&&sec!=='listas')return;
  const shopping=sec==='listas',hasCanvas=sec==='planos'&&!ctx.library||shopping&&ctx.mode==='plan';
  panel.classList.toggle('studio-panel-canvas',hasCanvas);
  const original=document.createElement('div');original.className='studio-original';while(panel.firstChild)original.append(panel.firstChild);
  const toolbar=host(panel,'studio-toolbar-host');
  if(!hasCanvas){panel.append(original);current={p,context:ctx,toolbar};paint();return;}
  const layout=host(panel,'studio-layout'+(shopping?' is-combined':'')),resources=host(layout,'studio-resources'),canvas=host(layout,'studio-canvas'),visibility=host(layout,'studio-visibility');
  canvas.setAttribute('aria-label','Plano del proyecto');
  if(shopping){original.classList.add('studio-shopping');layout.append(original);}
  current={p,context:ctx,layout,resources,canvas,visibility,toolbar};applyPanels();paint();
  sizeLayout();
  const rows=plans(p),supported=rows.filter(item=>item.available&&item.type&&item.type!=='application/vnd.dwg');
  if(ctx.selected&&!rows.some(item=>item.key===ctx.selected))ctx.selected=null;
  if(!ctx.selected&&supported.length===1)ctx.selected=supported[0].key;
  const chosen=rows.find(item=>item.key===ctx.selected);
  if(retained&&projectPlanDialog?.workspace){canvas.append(retained);retained=null;paint();return;}
  if(chosen&&chosen.available){
   const own=owner;
   queueMicrotask(()=>{if(!canvas.isConnected||identity()!==own||project()?.id!==p.id||projectPlanDialog)return;
    projectPlanOpen(p.id,chosen.index,chosen.collection,{host:canvas,context:ctx.views.get(chosen.key),visibility:{base:ctx.base,annotations:ctx.annotations},onReady:paint,onError:(root,error)=>mount(root,{kind:'error',message:error.message,onRetry:()=>select(chosen.key)}),onContext:value=>ctx.views.set(chosen.key,value),onClose:()=>{ctx.library=true;render();}});
   });
  }else mount(canvas,{kind:'empty',hasPlans:rows.length>0,onUpload:upload,onResources:()=>{ctx.resources=true;applyPanels();paint();}});
 }
 function sizeLayout(){const layout=current?.layout;if(layout?.isConnected){const bottom=innerWidth<=760?Math.min(innerHeight-98,document.querySelector('.main').getBoundingClientRect().bottom-16):innerHeight-98;layout.style.setProperty('--studio-height',Math.max(320,bottom-layout.getBoundingClientRect().top)+'px');}}
 window.addEventListener('resize',sizeLayout);
 function beforeRender(){
  retained=null;remember();const p=inProject(),ctx=p&&context(),same=current?.p.id===p?.id&&owner===identity();
  const hasCanvas=p&&(section()==='planos'&&!ctx.library||section()==='listas'&&ctx.mode==='plan');
  if(same&&hasCanvas&&projectPlanDialog?.workspace){retained=current.canvas?.querySelector('.project-plan-dialog');retained?.remove();}
 }
 const originalRender=render;render=function(){beforeRender();const result=originalRender.apply(this,arguments);refresh();return result;};
 window.addEventListener('beforeunload',event=>{if(dirty()){event.preventDefault();event.returnValue='';}});
 return {refresh,refreshHeader,dirty,navigate,remember,saveNotes,groups,plans,context};
})();
