/* Project windows and browser-session navigation preferences. */
var ModernoProjectWorkspace=(()=>{
 'use strict';
 let enabled=true,owner='',storageOwner='',lastSaved=null,bar=null,moved=[],windowHost=null,windowComponent=null,useOriginal=true,pendingFocus=false;
 const windows=new Map(),media=window.matchMedia('(min-width:1100px)');
 const $=selector=>document.querySelector(selector),key=id=>String(id);
 const projectViews=['proyecto','estancia'];
 const projectSections=new Set(['proyecto','planos','tareas','listas','fin','archivos','obra','diario','notas','conversaciones','calobra','pres','cliente','utilidades']);
 const calculatorIds=['wpAn','wpAl','wpRw','wpRl','wpRp','ptM2','ptCap','ptRen','bdM2','bdCaja','bdMer'];
 const title=p=>[p.num,p.name].filter(Boolean).join(' ')||'Proyecto';
 const identity=()=>JSON.stringify([typeof ESTUDIO_ID==='undefined'?'':ESTUDIO_ID,state.sessionUser?.id,state.sessionUser?.mail,_accessRole,state.myRole,state.brandFilter]);
 const sessionReady=()=>!_accessLoading&&!state.portalAnon&&['admin','miembro','colaborador'].includes(_accessRole)&&Boolean(state.sessionUser?.mail||state.sessionUser?.id)&&canView('proyecto');
 function active(){return enabled&&sessionReady();}
 function projects(){return byBrand((state.projects||[]).filter(p=>!p.tpl));}
 function storageKey(){
  const user=state.sessionUser?.id||String(state.sessionUser?.mail||'').trim().toLowerCase();
  if(!sessionReady()||!ESTUDIO_ID||!user)return '';
  if(sb&&(_cloudLoadedStudy!==ESTUDIO_ID||_cloudUserId!==state.sessionUser.id))return '';
  return LS_KEY+'_project_windows_v1:'+JSON.stringify([ESTUDIO_ID,user]);
 }
 function windowState(){return {section:'planos',view:'proyecto',room:null,scroll:0,plan:null};}
 function readWindows(ids){
  if(!storageOwner)return;
  try{
   const raw=sessionStorage.getItem(storageOwner),saved=JSON.parse(raw);
   if(!Array.isArray(saved))return;
   for(const row of saved){
    if(!row||!ids.has(row.id)||windows.has(row.id))continue;
    const selected=typeof row.selected==='string'&&/^(files|obraPlanos|rayon):/.test(row.selected)?row.selected:null;
    const panel=typeof row.panel==='boolean'?row.panel:null;
    windows.set(row.id,{...windowState(),section:projectSections.has(row.section)?row.section:'planos',plan:{selected,panel}});
   }
   lastSaved=raw;
  }catch{}
 }
 function saveWindows(){
  if(!storageOwner||storageKey()!==storageOwner)return;
  const snapshot=JSON.stringify([...windows].map(([id,{plan,section}])=>({id,section,selected:plan?.selected??null,panel:plan?.panel??null})));
  if(snapshot===lastSaved)return;
  try{sessionStorage.setItem(storageOwner,snapshot);lastSaved=snapshot;}catch{}
 }
 function sync(){
  if(!sessionReady()){
   owner=storageOwner='';lastSaved=null;windows.clear();
   return [];
  }
  const next=identity(),scope=storageKey();
  const pool=projects(),ids=new Set(pool.map(p=>key(p.id)));
  if(next!==owner||scope!==storageOwner){
   owner=next;storageOwner=scope;lastSaved=null;windows.clear();
   readWindows(ids);
  }
  for(const id of windows.keys())if(!ids.has(id))windows.delete(id);
  return pool;
 }
 function planState(id){
  if(!active()||owner!==identity())return null;
  return windows.get(key(id))?.plan??null;
 }
 function savePlanState(id,selected,panel){
  if(!active()||owner!==identity())return;
  const item=windows.get(key(id));
  if(!item||item.plan?.selected===selected&&item.plan?.panel===panel)return;
  item.plan={selected,panel};
  saveWindows();
 }
 function orderedOpenProjects(pool){
  const projectsById=new Map(pool.map(p=>[key(p.id),p]));
  const isKoi=p=>String(p.name||'').trim().toUpperCase()==='KOI';
  return [...windows.keys()].map(id=>projectsById.get(id)).sort((a,b)=>Number(isKoi(a))-Number(isKoi(b)));
 }
 function current(){return projectViews.includes(state.view)?windows.get(key(state.currentProject)):null;}
 function capture(){
  if(!active())return;
  const item=current();if(!item)return;
  item.section=projectTabKey(state.projTab||'proyecto');item.view=state.view;item.room=state.currentRoom;item.scroll=$('.main')?.scrollTop||0;
  if(state.view==='proyecto'&&item.section==='utilidades')item.calculator=Object.fromEntries(calculatorIds.map(id=>[id,document.getElementById(id)?.value]).filter(([,value])=>value!==undefined));
 }
 function blocked(){
  if($('.overlay.open,dialog[open]')||state._welEdit&&$('#cliWelTa')){toast('Guarda o cancela la edición antes de cambiar de proyecto.');return true;}
  return false;
 }
 function node(tag,className,text){const el=document.createElement(tag);if(className)el.className=className;if(text!==undefined)el.textContent=text;return el;}
 function button(label,fn,className=''){const el=node('button',className);el.type='button';el.setAttribute('aria-label',label);el.title=label;el.addEventListener('click',fn);return el;}
 function move(el,target){if(!el)return;const marker=document.createComment('project-workspace: original position');el.before(marker);moved.push({el,marker});target.append(el);}
 function restore(){for(const {el,marker} of moved.splice(0).reverse())if(marker.isConnected)marker.replaceWith(el);bar?.remove();bar=null;document.body.classList.remove('project-windows','global-project-header');}
 function tabButtons(){return [...(windowHost?.shadowRoot||bar)?.querySelectorAll('[role=tab]')||[]];}
 function discardComponent(){windowComponent?.unmount();windowComponent=null;windowHost?.remove();windowHost=null;pendingFocus=false;}
 function componentFailed(){useOriginal=false;queueMicrotask(()=>{discardComponent();safeRefresh();});}
 function ready(){if(pendingFocus)focusCurrent();}
 function focusCurrent(){if(windowHost&&windowHost.dataset.reuiReady!=='true'){pendingFocus=true;return;}pendingFocus=false;(tabButtons().find(b=>b.getAttribute('aria-selected')==='true')||tabButtons()[0]||$('#projQBox')||windowHost?.shadowRoot?.querySelector('.pw-add'))?.focus({preventScroll:true});}
 function guardEdit(action){
  if(globalThis.ModernoUnsavedChanges?.active())return true;
  if(globalThis.ModernoProjectStudio?.navigate(action))return true;
  if(globalThis.ModernoProjectEdit?.navigate(action))return true;
  if(typeof projectPlanDialog!=='undefined'&&projectPlanDialog?.navigate){projectPlanDialog.navigate(action);return true;}
  return false;
 }
 function open(id){
  if(!active())return false;
  if(projectViews.includes(state.view)&&key(state.currentProject)===key(id)){focusCurrent();return true;}
  if(guardEdit(()=>open(id)))return false;
  const pool=sync(),project=pool.find(p=>key(p.id)===key(id));if(!project||blocked())return false;
  if(projectViews.includes(state.view)&&key(state.currentProject)===key(id)){focusCurrent();return true;}
  capture();const saved=windows.has(key(id))?{...windows.get(key(id))}:null;
  go('proyecto',project.id);
  if(state.view!=='proyecto'||key(state.currentProject)!==key(id))return false;
  const section=saved?.section||'planos';
  if(saved?.view==='estancia'&&(project.rooms||[]).some(r=>r.id===saved.room)){state.currentRoom=saved.room;go('estancia',project.id);}
  else if(projectTabKey(state.projTab)!==section)projTab(section);
  if(saved?.calculator&&state.view==='proyecto'&&state.projTab==='utilidades'){
   for(const id of calculatorIds){const input=document.getElementById(id);if(input&&saved.calculator[id]!==undefined)input.value=saved.calculator[id];}
   utilCalc();
  }
  const main=$('.main');if(main)main.scrollTop=saved?.scroll||0;
  focusCurrent();return true;
 }
 function close(id){
  if(!active()||guardEdit(()=>close(id)))return false;
  const pool=sync();if(!windows.has(key(id))||blocked())return false;
  const ids=orderedOpenProjects(pool).map(p=>key(p.id)),index=ids.indexOf(key(id)),selected=projectViews.includes(state.view)&&key(state.currentProject)===key(id);
  if(selected){
   const next=ids[index+1]||ids[index-1];
   if(next){if(!open(next))return false;}
   else{go('proyectos');if(state.view!=='proyectos')return false;}
  }
  windows.delete(key(id));
  globalThis.ModernoProjectStudio?.closePlanTab?.(id);
  safeRefresh();focusCurrent();return true;
 }
 function home(){
  if(!active())return false;
  if(state.view==='proyectos')return true;
  if(guardEdit(home)||blocked())return false;
  go('proyectos');
  if(state.view!=='proyectos')return false;
  focusCurrent();
  return true;
 }
 function create(){
  if(!active()||guardEdit(create)||blocked())return;
  newProject();
 }
 function refresh(){
  const pool=sync();restore();
  if(!active()||!['proyectos','proyecto','estancia'].includes(state.view)||['portalcli','portalobra'].includes(state.view)){discardComponent();return;}
  const project=projectViews.includes(state.view)?pool.find(p=>key(p.id)===key(state.currentProject)):null;
  if(project&&!windows.has(key(project.id)))windows.set(key(project.id),windowState());
  const item=current();if(item){item.section=projectTabKey(state.projTab||'proyecto');item.view=state.view;item.room=state.currentRoom;}
  if(projectViews.includes(state.view)&&!project){discardComponent();return;}
  saveWindows();
  bar=node('nav','project-window-bar');bar.id='project-window-bar';bar.setAttribute('aria-label','Proyectos abiertos');
  const openProjects=orderedOpenProjects(pool);
  const headerActions=$('#desktop-header [data-reui-project-actions]');
  const enhanced=useOriginal&&window.ModernoProfileComponent?.mountProjectWindows;
  if(enhanced){
   if(!windowComponent){windowHost=node('span','pw-window-host');windowComponent=ModernoProfileComponent.mountProjectWindows(windowHost,componentFailed,ready);}
   bar.append(windowHost);
   windowComponent.update({
    tabs:openProjects.map(p=>({id:key(p.id),title:title(p),selected:p===project,color:p.color?folderColors(p).front:null,icon:p.icon||''})),
    homeSelected:state.view==='proyectos',onHome:home,onCreate:create,onOpen:open,onClose:close,
    separatorTarget:project?headerActions?.closest('header'):null
   });
  }else{
  const tabs=node('div','pw-tabs');tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','Proyectos abiertos');bar.append(tabs);
  if(openProjects.length){
   const start=button('Inicio',home,'pw-tab-select');start.dataset.home='';start.id='project-window-home';
   start.setAttribute('role','tab');start.setAttribute('aria-controls','view');start.setAttribute('aria-selected',String(!project));start.tabIndex=project?-1:0;start.textContent='⌂';tabs.append(start);
  }
  for(const p of openProjects){
   const id=key(p.id),selected=p===project,wrap=node('div','pw-tab'+(selected?' is-active':''));wrap.setAttribute('role','presentation');
   const b=button(title(p),()=>open(p.id),'pw-tab-select');b.id='project-window-'+id;b.dataset.project=id;b.setAttribute('role','tab');b.setAttribute('aria-controls','view');b.setAttribute('aria-selected',String(selected));b.tabIndex=selected?0:-1;b.append(node('span','pw-tab-title',title(p)));
   const closeButton=button('Cerrar pestaña de '+title(p),()=>close(p.id),'pw-close');closeButton.dataset.project=id;closeButton.textContent='×';wrap.append(b,closeButton);tabs.append(wrap);
  }
  }
  if(!enhanced){
   const plus=button('Nuevo proyecto',create,'pw-add');plus.textContent='+';bar.append(plus);
  }
  const head=$('#view .project-detail-head');
  if(head&&project){
   const retained=node('div','pw-retained-head');retained.hidden=true;bar.append(retained);move(head,retained);
  }
  (headerActions||document.querySelector('#view .project-detail, #view .shopping-room-view')||document.getElementById('view')).prepend(bar);
  document.body.classList.add('project-windows','global-project-header');
  if(!enhanced)tabButtons().find(b=>b.getAttribute('aria-selected')==='true')?.scrollIntoView({block:'nearest',inline:'nearest'});
 }
 function safeRefresh(){try{refresh();}catch(error){enabled=false;discardComponent();restore();console.warn('Pestañas de proyectos desactivadas; se conserva la navegación anterior.',error);}}
 document.addEventListener('click',e=>{if(bar&&!bar.contains(e.target)){bar.querySelectorAll('details[open]').forEach(d=>d.open=false);}});
 document.addEventListener('keydown',e=>{
  if(!bar||!bar.contains(e.target)||e.defaultPrevented)return;
  const tab=e.composedPath().find(node=>node?.getAttribute?.('role')==='tab');if(!tab||!['ArrowLeft','ArrowRight','Home','End','Delete'].includes(e.key))return;
  e.preventDefault();
  e.stopPropagation();
  if(e.key==='Delete'){if(tab.dataset.project)close(tab.dataset.project);return;}
  const buttons=tabButtons(),index=buttons.indexOf(tab),next=e.key==='Home'?0:e.key==='End'?buttons.length-1:(index+(e.key==='ArrowRight'?1:-1)+buttons.length)%buttons.length;buttons[next].click();
 },true);
 document.addEventListener('scroll',e=>{if(e.target===$('.main'))capture();},true);
 const originalGo=go;go=function(){capture();return originalGo.apply(this,arguments);};
 const originalRender=render;render=function(){const result=originalRender.apply(this,arguments);safeRefresh();return result;};
 const originalEnable=ModernoDesktopShell.setEnabled;ModernoDesktopShell.setEnabled=function(){const result=originalEnable.apply(this,arguments);safeRefresh();return result;};
 media.addEventListener('change',safeRefresh);safeRefresh();
 return {active,open,close,planState,savePlanState,refresh:safeRefresh,setEnabled(value){enabled=value===true;safeRefresh();}};
})();
