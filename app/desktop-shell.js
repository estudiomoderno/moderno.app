/* Connect the licensed ReUI workspace to the existing app router and DOM. */
var ModernoDesktopShell=(()=>{
 'use strict';
 let enabled=true, mounted=null, host=null, popups=null, content=null, position=null;
 const $=selector=>document.querySelector(selector);
 const desktop=window.matchMedia('(min-width:1100px)');
 const finance=new Set(['informes','facturas','presupuestos','contabilidad','prevision']);
 const plainOffice=new Set(['agenda','catalogo']);
 const workspaceRoutes=[['workspace','Tareas'],['calendario','Calendario']];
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

 // Documentos retains its direct route and project links, outside the main menu.
 const officeLinks=()=>ModernoRouter.officeLinks(view=>view==='documentos'?canView(view):allowed(view));
 function financeRoute(){return officeLinks().find(item=>finance.has(item.view))?.view;}
 const settingsActive=()=>['ajustes','admin'].includes(state.view);
 function settingsButtons(){
  return [...document.querySelectorAll('#settings-nav button[data-settings-section],#settings-nav button[data-settings-action="back"]')];
 }
 const settingsKey=button=>'settings:'+(button.dataset.settingsSection||'back');
 function navigate(view){
  if(view==='home'){go(view);return;}
  if(view==='informes'&&window.MODERNO_SECRETARY_CONFIG?.financeNavigation===true&&window.ModernoSecretary?.enabled){
   ModernoSecretary.openFinance();return;
  }
  if(settingsActive()&&view.startsWith('settings:')){
   settingsButtons().find(button=>settingsKey(button)===view)?.click();
  }else original(view==='informes'?financeRoute():view)?.click();
 }
 function officeTrail(){
  const view=state.view, root={label:'Oficina'};
  if(plainOffice.has(view)||finance.has(view))return [];
  const item=officeLinks().find(item=>item.view===view);
  return item?[root,item]:[];
 }
 function navigateCrumb(view){
  if(!canView(view)||document.querySelector('.overlay.open,dialog[open]'))return;
  if(view===state.view&&draftEditing()){draftExitModal(view);return;}
  go(view);
 }
 function settingsRoutes(){
  return settingsButtons().map(button=>({
   view:settingsKey(button),label:button.getAttribute('aria-label')||button.textContent.trim(),
   current:button.getAttribute('aria-current')==='page',
  }));
 }
 function title(){
  if(projectView())return state.projects?.find(project=>String(project.id)===String(state.currentProject))?.name||'Proyecto';
  const titles={home:'Secretario',mail:'Mail',proyectos:'Proyectos',facturas:'Facturas',presupuestos:'Presupuestos',contabilidad:'Contabilidad',prevision:'Previsión',
   ajustes:'Ajustes',admin:'Administración',integraciones:'Integraciones',automatizaciones:'Automatizaciones',plugins:'Plugins'};
  return titles[state.view]||officeLinks().find(({view})=>view===state.view)?.label||workspaceRoutes.find(([view])=>view===state.view)?.[1]||
   resources.find(([view])=>view===state.view)?.[1]||original(state.view)?.textContent.trim()||'Proyectos';
 }
 function accountCommands(){
  const settings=window.SettingsUI;
  const current=settingsActive()&&settings?.currentSection?.();
  const profileSections=new Set(['cuenta','preferencias','integraciones']);
  return [
   ...(settings?.navigation?.()??[]).filter(({id})=>profileSections.has(id))
    .map(({id,label})=>({id,label,current:current===id,run:()=>settings.open(id)})),
   {id:'notifications',label:'Notificaciones',run:()=>notifModal()},
   {id:'logout',label:'Cerrar sesión',run:()=>sbLogout()},
  ];
 }
 function sections(items){
  return items.filter(([view])=>view==='informes'?financeRoute():allowed(view)).map(([view,label])=>({
   view,label,current:view==='informes'?finance.has(state.view):view===state.view||(view==='proyectos'&&projectView()),
   count:view==='mail'?Math.max(0,Number(state.mailUnread??state.mailCount??state.mails?.filter?.(message=>message?.read!==true).length)||0):0,
  }));
 }
 function records(){
  const list=byBrand((state.projects||[]).filter(project=>!project.tpl&&project.status!=='Archivado'));
  const recentIds=typeof homeRecent==='function'?homeRecent().map(String):[];
  const projects=new Map(list.map(project=>[String(project.id),{id:String(project.id),title:project.name||project.num||'Proyecto'}]));
  return [...new Set([...recentIds,...projects.keys()])].filter(id=>projects.has(id)).slice(0,4).map(id=>projects.get(id));
 }
 function openProject(id){
  const project=state.projects?.find(project=>String(project.id)===id);
  if(project&&canView('proyecto'))projectOpen(project.id);
 }
 function searchScope(){
  if(!internal()||!canView('proyecto')||!canView('proyectos'))return '';
  return JSON.stringify([fileViewIdentity(),state.sessionUser?.mail,state.brandFilter,state.view,
   projectView()?state.currentProject:null,projectView()?state.projTab:null]);
 }
 function mountSearchCards(host,onError){
  const mount=window.ModernoProfileComponent?.mountProjectSearchResults, overview=window.ModernoProjectsOverview;
  if(!mount||!overview)return null;
  const component=mount(host,onError);
  return {update:props=>component.update({...props,resolveCover:overview.resolveCover}),unmount:component.unmount};
 }
 function projectSearch(){
  const scope=searchScope();
  if(!scope)return null;
  return {scope,mount:mountSearchCards,
   rows:query=>scope===searchScope()?window.ModernoProjectsOverview?.searchRows(query)||[]:[],
   open:id=>{if(scope===searchScope())window.ModernoProjectsOverview?.openSearchProject(id);},
  };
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
  const recent=canView('proyecto')?records():[];
  const officeRoutes = [...officeLinks().filter(item=>item.view!=='documentos').map(item=>({...item,current:finance.has(item.view)?finance.has(state.view):item.view===state.view})),
   ...sections([['mail','Mail']])];
  return {
   title:title(),home:{view:'home',label:'Secretario',current:state.view==='home'},
   settings:settingsActive()?settingsRoutes():null,workspaceRoutes:sections(workspaceRoutes),officeRoutes,
   resources:sections(resources),recent,projectId:projectView()?String(state.currentProject):'',projectSearch:projectSearch(),
   officeTrail:officeTrail().map(item=>({...item,href:item.view?ModernoRouter.path({view:item.view}):undefined})),
   navigateCrumb,
   account:account(),listProjects:allowed('proyectos')?{
    view:'proyectos',label:'Ver todos los proyectos',current:state.view==='proyectos',href:ModernoRouter.path({view:'proyectos'}),
   }:null,
   commands:accountCommands(),
   navigate,openProject,mountContent,
  };
 }
 function notify(){document.dispatchEvent(new Event('moderno:app-shell'));}
 function unmount(){
  mounted?.unmount();mounted=null;
  if(content&&position?.parentNode)position.replaceWith(content);
  host?.remove();popups?.remove();host=popups=content=position=null;
  document.body.classList.remove('reui-shell-live','desktop-shell','office-finance-workspace','office-plain-workspace','projects-workspace');
  notify();
 }
 function refresh(){
  if(!internal()){if(host)unmount();return;}
  const app=$('.app');
  if(!app)return;
  document.body.classList.toggle('office-plain-workspace',plainOffice.has(state.view));
  document.body.classList.toggle('office-finance-workspace',finance.has(state.view));
  document.body.classList.toggle('projects-workspace',state.view==='proyectos'||projectView());
  if(!host){
   if(!window.ModernoReuiShell)return;
   content=app.querySelector('.main');
   if(!content)return;
   position=document.createComment('workspace');content.before(position);
   host=document.createElement('div');host.id='moderno-reui-shell';host.className='reui-shell-ui';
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
 function safeRefresh(){try{refresh();}catch(error){recover(error);}}
 desktop.addEventListener('change',safeRefresh);
 const originalRender=render;render=function(){const result=originalRender.apply(this,arguments);safeRefresh();return result;};
 safeRefresh();
 return {refresh:safeRefresh,setEnabled(value){enabled=value===true;safeRefresh();}};
})();
