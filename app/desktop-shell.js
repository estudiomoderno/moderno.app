/* Connect the licensed ReUI workspace to the existing app router and DOM. */
var ModernoDesktopShell=(()=>{
 'use strict';
 let enabled=true, mounted=null, host=null, popups=null, content=null, position=null;
 const $=selector=>document.querySelector(selector);
 const desktop=window.matchMedia('(min-width:1100px)');
 const finance=new Map([['informes','Resumen'],['facturas','Ventas'],['presupuestos','Presupuestos'],['contabilidad','Gastos'],['prevision','Previsión']]);
 const workspaceRoutes=[['workspace','Tareas'],['calendario','Calendario']];
 const officeRoutes=[
  ['agenda','Agenda'],['informes','Finanzas'],['documentos','Documentos'],['mail','Mail'],['biblioteca','Productos'],['catalogo','Servicios'],
 ];
 const resources=[
  ['plantillas','Plantillas'],['tutoriales','Tutoriales'],['documentacion','Documentación'],['soporte','Soporte'],
 ];
 const internal=()=>enabled&&!_accessLoading&&!!state.sessionUser&&['admin','miembro','colaborador'].includes(_accessRole)
  &&!['portalcli','portalobra'].includes(state.view)&&!document.body.classList.contains('portalmode')&&$('#loginScreen')?.style.display!=='grid';
 const original=view=>view==='documentacion'
  ? $('aside.sidebar [data-discover="documentation"]')
  : $('aside.sidebar .nav-item[data-view="'+view+'"]');
 const allowed=view=>!!original(view)&&(view==='documentacion'||canView(view));
 const projectView=()=>['proyecto','estancia'].includes(state.view);

 function financeRoute(){return [...finance.keys()].find(allowed);}
 const settingsActive=()=>['ajustes','admin'].includes(state.view);
 function settingsButtons(){
  return [...document.querySelectorAll('#settings-nav button[data-settings-section],#settings-nav button[data-settings-action="back"]')];
 }
 const settingsKey=button=>'settings:'+(button.dataset.settingsSection||'back');
 function navigate(view){
  if(view==='home'||view==='oficina'){go(view);return;}
  if(view==='informes'&&window.MODERNO_SECRETARY_CONFIG?.financeNavigation===true&&window.ModernoSecretary?.enabled){
   ModernoSecretary.openFinance();return;
  }
  if(settingsActive()&&view.startsWith('settings:')){
   settingsButtons().find(button=>settingsKey(button)===view)?.click();
  }else original(view==='informes'?financeRoute():view)?.click();
 }
 function officeLinks(){return officeRoutes.filter(([view])=>view!=='mail').map(([view,label])=>({view:view==='informes'?financeRoute():allowed(view)?view:null,label})).filter(item=>item.view);}
 function officeTrail(){
  const view=state.view, root={view:'oficina',label:'Oficina'};
  if(view==='oficina')return [root];
  if(finance.has(view)&&allowed(view)){
   const first=financeRoute(),trail=[root,{view:first,label:'Finanzas'}];
   if(view!==first||draftEditing())trail.push({view,label:finance.get(view)});
   if(draftEditing())trail.push({label:state.draft.editRef||(view==='facturas'?'Nueva factura':'Nuevo presupuesto')});
   return trail;
  }
  const item=officeLinks().find(item=>item.view===view);
  return item?[root,item]:[];
 }
 function navigateCrumb(view){
  if(!canView(view)||document.querySelector('.overlay.open,dialog[open]'))return;
  if(view===state.view&&draftEditing()){draftExitModal(view);return;}
  go(view);
 }
 function officeView(){
  const escape=ModernoDaily.escape;
  return '<h1 class="big">Oficina</h1><div class="entry-col">'+officeLinks().map(({view,label})=>
   '<a class="entry" data-office-view="'+escape(view)+'" href="'+escape(ModernoRouter.path({view}))+'">'+escape(label)+'</a>').join('')+'</div>';
 }
 function settingsRoutes(){
  return settingsButtons().map(button=>({
   view:settingsKey(button),label:button.getAttribute('aria-label')||button.textContent.trim(),
   current:button.getAttribute('aria-current')==='page',
  }));
 }
 function title(){
  if(projectView())return state.projects?.find(project=>String(project.id)===String(state.currentProject))?.name||'Proyecto';
  const titles={home:'Secretario',oficina:'Oficina',proyectos:'Proyectos',facturas:'Facturas',presupuestos:'Presupuestos',contabilidad:'Contabilidad',prevision:'Previsión',
   ajustes:'Ajustes',admin:'Administración',integraciones:'Integraciones',automatizaciones:'Automatizaciones',plugins:'Plugins'};
  return titles[state.view]||[...workspaceRoutes,...officeRoutes].find(([view])=>view===state.view)?.[1]||
   resources.find(([view])=>view===state.view)?.[1]||original(state.view)?.textContent.trim()||'Proyectos';
 }
 function sections(items){
  return items.filter(([view])=>view==='informes'?financeRoute():allowed(view)).map(([view,label])=>({
   view,label,current:view==='informes'?finance.has(state.view):view===state.view||(view==='proyectos'&&projectView()),
   count:view==='mail'?Math.max(0,Number(state.mailUnread??state.mailCount??state.mails?.filter?.(message=>message?.read!==true).length)||0):0,
  }));
 }
 const normalize=value=>String(value||'').trim().toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu,'');
 function records(){
  const list=byBrand((state.projects||[]).filter(project=>!project.tpl));
  const recentIds=typeof homeRecent==='function'?homeRecent().map(String):[];
  const projects=list.map(project=>({
   id:String(project.id),title:project.name||project.num||'Proyecto',updatedLabel:project.num||'',
   search:normalize([project.name,project.num,project.client].filter(Boolean).join(' ')),
   href:ModernoRouter.path({view:'proyecto',project:project.id}),
  })).sort((a,b)=>a.title.localeCompare(b.title,'es',{sensitivity:'base'}));
  const unarchived=list.filter(project=>project.status!=='Archivado').map(project=>String(project.id));
  const orderedIds=[...new Set([...recentIds,...unarchived])].filter(id=>unarchived.includes(id));
  const recent=orderedIds.slice(0,4).map(id=>projects.find(project=>project.id===id)).filter(Boolean);
  return {projects,recent};
 }
 function openProject(id){
  const project=state.projects?.find(project=>String(project.id)===id);
  if(project&&canView('proyecto'))projectOpen(project.id);
 }
 function account(){
  const member=state.sessionUser;
  const name=member.name||member.mail||'Cuenta';
  const study=state.account?.name||'Moderno.app';
  const initials=value=>value.trim().split(/\s+/).slice(0,2).map(part=>part.charAt(0)).join('').toUpperCase();
  return {
   name,initials:initials(name),
   avatar:window.ModernoHeaderPresence?.photo?.(member.avatar)||'',
   study,studyInitials:initials(study),email:member.mail||'',
  };
 }
 function mountContent(container){
  container.append(content);
  const syncPane=()=>{
   const {left,width}=container.getBoundingClientRect();
   document.body.style.setProperty('--shell-content-center',left+width/2+'px');
   document.body.style.setProperty('--shell-content-width',width+'px');
  };
  const observer=new ResizeObserver(syncPane);
  observer.observe(container);
  syncPane();
  queueMicrotask(notify);
  return ()=>{
   observer.disconnect();
   document.body.style.removeProperty('--shell-content-center');
   document.body.style.removeProperty('--shell-content-width');
   if(container.contains(content))position.after(content);
  };
 }
 function snapshot(){
  const {projects,recent}=canView('proyecto')?records():{projects:[],recent:[]};
  return {
   title:title(),home:{view:'home',label:'Secretario',current:state.view==='home'},
   settings:settingsActive()?settingsRoutes():null,workspaceRoutes:sections(workspaceRoutes),officeRoutes:sections(officeRoutes),
   resources:sections(resources),projects,recent,projectId:projectView()?String(state.currentProject):'',
   projectTools:projectSidebarEnabled()?window.ModernoProjectStudio?.navigation():undefined,
   officeTrail:officeTrail().map(item=>({...item,href:item.view?ModernoRouter.path({view:item.view}):undefined})),
   navigateCrumb,
   officeHome:{view:'oficina',label:'Ver Oficina',current:state.view==='oficina'},
   account:account(),listProjects:allowed('proyectos')?{
    view:'proyectos',label:'Ver todos los proyectos',current:state.view==='proyectos',href:ModernoRouter.path({view:'proyectos'}),
   }:null,
   commands:[
    {label:'Perfil',run:()=>userModal()},
    {label:'Facturación',run:()=>SettingsUI.open('facturacion')},
    {label:'Notificaciones',run:()=>notifModal()},
    {label:'Cerrar sesión',run:()=>sbLogout()},
   ],
   navigate,openProject,mountContent,
  };
 }
 const projectSidebarEnabled=()=>window.MODERNO_PROJECT_SIDEBAR_ENABLED!==false;
 function notify(){document.dispatchEvent(new Event('moderno:app-shell'));}
 function unmount(){
  mounted?.unmount();mounted=null;
  if(content&&position?.parentNode)position.replaceWith(content);
  host?.remove();popups?.remove();host=popups=content=position=null;
  document.body.classList.remove('reui-shell-live','desktop-shell');
  notify();
 }
 function refresh(){
  if(!internal()){if(host)unmount();return;}
  const app=$('.app');
  if(!app)return;
  if(!host){
   if(!window.ModernoReuiShell)return;
   content=app.querySelector('.main');
   if(!content)return;
   position=document.createComment('workspace');content.before(position);
   host=document.createElement('div');host.id='moderno-reui-shell';host.className='reui-shell-ui';
   if(projectSidebarEnabled())host.dataset.projectSidebarEnabled='';
   popups=document.createElement('div');popups.id='moderno-shell-popups';popups.className='reui-shell-ui';
   app.append(host);document.body.append(popups);
   document.body.classList.remove('sbopen');
   document.body.classList.add('reui-shell-live');
   document.body.classList.toggle('desktop-shell',desktop.matches);
   mounted=ModernoReuiShell.mount(host,snapshot(),recover);
   notify();
  }else{
   const changed=document.body.classList.contains('desktop-shell')!==desktop.matches;
   document.body.classList.toggle('desktop-shell',desktop.matches);
   mounted.update(snapshot());
   if(changed)notify();
  }
 }
 function recover(error){enabled=false;unmount();console.warn('Se conserva la navegación anterior de Moderno.app.',error);}
 document.addEventListener('click',event=>{
  const link=event.target.closest?.('[data-office-view]');
  if(!link||event.button||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
  event.preventDefault();navigate(link.dataset.officeView);
 });
 function safeRefresh(){try{refresh();}catch(error){recover(error);}}
 desktop.addEventListener('change',safeRefresh);
 const originalRender=render;render=function(){const result=originalRender.apply(this,arguments);safeRefresh();return result;};
 safeRefresh();
 return {refresh:safeRefresh,officeView,setEnabled(value){enabled=value===true;safeRefresh();}};
})();
