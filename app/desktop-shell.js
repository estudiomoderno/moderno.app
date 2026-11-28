/* Connect the licensed ReUI workspace to the existing app router and DOM. */
var ModernoDesktopShell=(()=>{
 'use strict';
 let enabled=true, mounted=null, host=null, popups=null, content=null, position=null;
 const $=selector=>document.querySelector(selector);
 const desktop=window.matchMedia('(min-width:1100px)');
 const finance=['informes','facturas','presupuestos','contabilidad','prevision'];
 const routes=[
  ['informes','Finanzas'],['agenda','Agenda'],['mail','Mail'],['calendario','Calendario'],
  ['workspace','Tareas'],['biblioteca','Productos'],['catalogo','Servicios'],['proyectos','Proyectos'],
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

 function financeRoute(){return finance.find(allowed);}
 const settingsActive=()=>['ajustes','admin'].includes(state.view);
 function settingsButtons(){
  return [...document.querySelectorAll('#settings-nav button[data-settings-section],#settings-nav button[data-settings-action="back"]')];
 }
 const settingsKey=button=>'settings:'+(button.dataset.settingsSection||'back');
 function navigate(view){
  if(settingsActive()&&view.startsWith('settings:')){
   settingsButtons().find(button=>settingsKey(button)===view)?.click();
  }else original(view==='informes'?financeRoute():view)?.click();
 }
 function settingsRoutes(){
  return settingsButtons().map(button=>({
   view:settingsKey(button),label:button.getAttribute('aria-label')||button.textContent.trim(),
   current:button.getAttribute('aria-current')==='page',
  }));
 }
 function title(){
  if(projectView())return state.projects?.find(project=>String(project.id)===String(state.currentProject))?.name||'Proyecto';
  const titles={facturas:'Facturas',presupuestos:'Presupuestos',contabilidad:'Contabilidad',prevision:'Previsión',
   ajustes:'Ajustes',admin:'Administración',integraciones:'Integraciones',automatizaciones:'Automatizaciones',plugins:'Plugins'};
  return titles[state.view]||routes.find(([view])=>view===state.view)?.[1]||
   resources.find(([view])=>view===state.view)?.[1]||original(state.view)?.textContent.trim()||'Proyectos';
 }
 function sections(items){
  return items.filter(([view])=>view==='informes'?financeRoute():allowed(view)).map(([view,label])=>({
   view,label,current:view==='informes'?finance.includes(state.view):view===state.view||(view==='proyectos'&&projectView()),
   count:view==='mail'?Math.max(0,Number(state.mailUnread??state.mailCount??state.mails?.filter?.(message=>message?.read!==true).length)||0):0,
  }));
 }
 const normalize=value=>String(value||'').trim().toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu,'');
 function records(){
  const list=byBrand((state.projects||[]).filter(project=>!project.tpl));
  const recentIds=typeof homeRecent==='function'?homeRecent().map(String):[];
  const projects=list.map(project=>({
   id:String(project.id),title:project.name||project.num||'Proyecto',updatedLabel:project.num||'',
   search:normalize([project.name,project.num,project.client].filter(Boolean).join(' ')),pinned:false,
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
  const plan=String(state.account?.plan||state.account?.subscription?.plan||state.account?.tier||'Free');
  return {
   name,initials:name.split(/\s+/).slice(0,2).map(part=>part[0]).join('').toUpperCase(),
   avatar:window.ModernoHeaderPresence?.photo?.(member.avatar)||'',
   study:state.account?.name||'Moderno.app',plan:/plan$/i.test(plan)?plan:plan+' plan',
  };
 }
 function mountContent(container){
  container.append(content);
  const syncOffset=()=>document.body.style.setProperty('--desktop-sidebar-width',container.getBoundingClientRect().left+'px');
  const observer=new ResizeObserver(syncOffset);
  observer.observe(container);
  syncOffset();
  queueMicrotask(notify);
  return ()=>{
   observer.disconnect();
   document.body.style.removeProperty('--desktop-sidebar-width');
   if(container.contains(content))position.after(content);
  };
 }
 function snapshot(){
  const {projects,recent}=canView('proyecto')?records():{projects:[],recent:[]};
  return {
   title:title(),routes:settingsActive()?settingsRoutes():sections(routes),resources:sections(resources),projects,recent:settingsActive()?[]:recent,
   projectId:projectView()?String(state.currentProject):'',account:account(),canCreate:allowed('proyectos'),
   commands:[
    {label:'Perfil',run:()=>userModal()},
    {label:'Facturación',run:()=>SettingsUI.open('facturacion')},
    {label:'Notificaciones',run:()=>SettingsUI.open('notificaciones')},
    {label:'Cerrar sesión',run:()=>sbLogout()},
   ],
   navigate,openProject,newProject:()=>newProject(),mountContent,
  };
 }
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
