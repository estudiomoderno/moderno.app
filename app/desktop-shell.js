/* Presentation only. Original navigation handlers, editors and storage remain authoritative. */
var ModernoDesktopShell=(()=>{
 'use strict';
 // #49 recovery gate verified: production physical backup + separate Storage inventory.
 const ENABLED=true;
 // The approved ReUI shell starts expanded. Collapse remains a session-only view choice.
 let enabled=ENABLED,header=null,collapsed=false,foldTimer=null;
 const moved=[],media=window.matchMedia('(min-width:1100px)');
 const $=s=>document.querySelector(s);
 // The licensed block's Base Nova elements are rendered at build time.
 function usePart(element,name){
  const part=window.ModernoReuiShell?.[name];
  if(!part)return element;
  for(const [attribute,value] of Object.entries(part.attributes)){
   if(attribute==='class')element.classList.add(...value.split(' '));
   else element.setAttribute(attribute,value);
  }
  if(part.content)element.insertAdjacentHTML('afterbegin',part.content);
  return element;
 }
 function logo(){
  const symbol=usePart(document.createElement('span'),'brandSymbol');
  symbol.classList.add('desktop-brand-symbol');
  symbol.setAttribute('aria-hidden','true');
  for(const [mode,file] of [['light','negro'],['dark','blanco']]){
   const img=document.createElement('img');img.dataset.theme=mode;img.alt='';
   img.src='/brand/moderno_app_simbolo_'+file+'.svg?v=36747';
   symbol.append(img);
  }
  return symbol;
 }
 const finance=['informes','facturas','presupuestos','contabilidad','prevision'];
 const navigation=[['Finanzas',finance,'contabilidad'],'agenda','mail','calendario','workspace','biblioteca','catalogo'];
 const menuIcons={contabilidad:'finanzas',agenda:'agenda',mail:'mail',calendario:'calendario',workspace:'tareas',biblioteca:'productos',catalogo:'servicios',proyectos:'ver-todos',soporte:'soporte'};
 const originals=()=>[...document.querySelectorAll('aside.sidebar .nav-item[data-view]')];
 const original=view=>originals().find(b=>b.dataset.view===view);
 const available=view=>!_accessLoading&&canView(view)&&!!original(view);
 function icon(view){
  const source=original(view);if(!source)return null;
  const icon=source.querySelector('.ico');if(icon){
   const copy=icon.cloneNode(true);copy.setAttribute('aria-hidden','true');
   if(menuIcons[view]){copy.classList.add('desktop-mask');copy.style.setProperty('--desktop-icon',`url('/brand/sidebar-icons/${menuIcons[view]}.svg?v=36602')`);}
   else if(source.dataset.newIcon==='true'){copy.classList.add('desktop-mask');copy.style.setProperty('--desktop-icon',`url('/brand/menu-icons/${view}.svg?v=201')`);}
   return copy;
  }
  return null;
 }
 function assetIcon(name){const icon=document.createElement('span');icon.className='ico desktop-mask';icon.setAttribute('aria-hidden','true');icon.style.setProperty('--desktop-icon',`url('/brand/sidebar-icons/${name}.svg?v=36602')`);return icon;}
 function label(node,text){const span=document.createElement('span');span.className='desktop-label';span.textContent=text;node.append(span);node.setAttribute('aria-label',text);node.title=text;}
 function button(view,compact=false){
  const source=original(view);if(!source)return null;
  const b=document.createElement('button');b.type='button';b.className='desktop-link'+(compact?' desktop-icon-only':'');b.dataset.desktopView=view;usePart(b,'row');
  const copy=icon(view);if(copy)b.append(copy);
  const label=document.createElement('span');label.className='desktop-label';label.textContent=view==='agenda'?'Agenda':source.textContent.trim();b.append(label);
  b.setAttribute('aria-label',label.textContent);b.title=label.textContent;return b;
 }
 function discoveryButton(){
  const source=document.querySelector('aside.sidebar [data-discover="documentation"]');if(!source)return null;
  const b=source.cloneNode(true);b.className='desktop-link desktop-icon-only';usePart(b,'row');
  for(const child of [...b.childNodes])if(child.nodeType===Node.TEXT_NODE)child.remove();
  const icon=b.querySelector('.ico');if(icon){icon.classList.add('desktop-mask');icon.style.setProperty('--desktop-icon',"url('/brand/menu-icons/documentation.svg?v=200')");}
  label(b,'Documentación');return b;
 }
 function mailCount(){
  const value=state.mailUnread??state.mailCount??state.mails?.filter?.(message=>message?.read!==true).length??0;
  return Math.max(0,Number(value)||0);
 }
 function planName(){
  const value=state.account?.plan||state.account?.subscription?.plan||state.account?.tier||'Free';
  return /plan$/i.test(String(value))?String(value):String(value)+' plan';
 }
 function routeName(){
  if(['proyecto','estancia'].includes(state.view))return state.projects?.find(project=>String(project.id)===String(state.currentProject))?.name||'Proyecto';
  const labels={proyectos:'Proyectos',informes:'Finanzas',facturas:'Facturas',presupuestos:'Presupuestos',contabilidad:'Contabilidad',prevision:'Previsión',workspace:'Tareas',agenda:'Agenda',mail:'Mail',calendario:'Calendario',biblioteca:'Productos',catalogo:'Servicios',plantillas:'Plantillas',tutoriales:'Tutoriales',soporte:'Soporte',ajustes:'Ajustes',admin:'Administración'};
  return labels[state.view]||original(state.view)?.textContent.trim()||'Proyectos';
 }
 function projectPool(){
  const projects=byBrand((state.projects||[]).filter(project=>!project.tpl&&project.status!=='Archivado'));
  const recent=typeof homeRecent==='function'?homeRecent():[];
  return [...projects].sort((a,b)=>{const ai=recent.indexOf(a.id),bi=recent.indexOf(b.id);return (ai<0?999:ai)-(bi<0?999:bi);}).slice(0,4);
 }
 function projectButton(project){
  const b=document.createElement('button');b.type='button';b.className='desktop-link desktop-icon-only desktop-recent-project';b.dataset.projectId=String(project.id);usePart(b,'row');
  b.append(assetIcon('proyectos-recientes'));
  const text=document.createElement('span');text.className='desktop-label desktop-project-copy';
  const name=document.createElement('strong');name.textContent=project.name||project.num||'Proyecto';text.append(name);
  b.append(text);b.setAttribute('aria-label',project.name||'Proyecto');b.title=b.getAttribute('aria-label');
  b.addEventListener('click',()=>{closeMenus();projectOpen(project.id);});return b;
 }
 function projectSearchPool(){
  return byBrand((state.projects||[]).filter(project=>!project.tpl)).sort((a,b)=>(a.name||a.num||'').localeCompare(b.name||b.num||'','es',{sensitivity:'base'}));
 }
 function projectSearchText(value){return String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();}
 function projectSearchMatches(value){
  const query=projectSearchText(value);
  if(!query)return [];
  return projectSearchPool().filter(project=>projectSearchText([project.name,project.num,project.client].filter(Boolean).join(' ')).includes(query)).slice(0,8);
 }
 function closeProjectSearch({clear=false}={}){
  const root=header?.querySelector('.desktop-project-search'),input=root?.querySelector('input');if(!root)return;
  root.classList.remove('is-open');input?.setAttribute('aria-expanded','false');
  if(clear&&input){input.value='';syncProjectSearch();}
 }
 function openSearchedProject(project){
  if(!project)return;closeMenus();closeProjectSearch({clear:true});projectOpen(project.id);
 }
 function syncProjectSearch(forceOpen=false){
  const root=header?.querySelector('.desktop-project-search'),input=root?.querySelector('input'),list=root?.querySelector('.desktop-project-search-list'),empty=root?.querySelector('.desktop-project-search-empty'),clear=root?.querySelector('.desktop-project-search-clear');
  if(!root||!input||!list||!empty||!clear)return;
  const hasQuery=projectSearchText(input.value).length>0,matches=projectSearchMatches(input.value);clear.hidden=!input.value;
  list.replaceChildren(...matches.map(project=>{
   const option=document.createElement('button');option.type='button';option.className='desktop-project-search-option';option.setAttribute('role','option');option.dataset.projectId=String(project.id);option.setAttribute('aria-selected','false');
   option.append(assetIcon('proyectos-recientes'));
   const copy=document.createElement('span'),name=document.createElement('strong'),meta=document.createElement('small');copy.className='desktop-project-search-copy';name.textContent=project.name||project.num||'Proyecto';meta.textContent=[project.num,project.client].filter(Boolean).join(' · ');copy.append(name,meta);option.append(copy);
   option.addEventListener('mousedown',event=>event.preventDefault());option.addEventListener('click',()=>openSearchedProject(project));return option;
  }));
  empty.hidden=!hasQuery||matches.length>0;const open=hasQuery&&(forceOpen||root.classList.contains('is-open'));root.classList.toggle('is-open',open);input.setAttribute('aria-expanded',String(open));
 }
 function projectSearchWidget(){
  const root=document.createElement('div');root.className='desktop-project-search';
  const control=document.createElement('div');control.className='desktop-project-search-control';
  const input=document.createElement('input');usePart(input,'input');input.type='search';input.autocomplete='off';input.placeholder='Buscar proyecto';input.setAttribute('aria-label','Buscar proyecto');input.setAttribute('role','combobox');input.setAttribute('aria-autocomplete','list');input.setAttribute('aria-controls','desktop-project-search-results');input.setAttribute('aria-expanded','false');
  const clear=document.createElement('button');clear.type='button';clear.className='desktop-project-search-clear';clear.setAttribute('aria-label','Borrar búsqueda de proyectos');usePart(clear,'clear');clear.hidden=true;control.append(input,clear);root.append(control);
  const content=document.createElement('div');content.id='desktop-project-search-results';content.className='desktop-project-search-content';content.setAttribute('role','listbox');content.setAttribute('aria-label','Proyectos encontrados');
  const empty=document.createElement('p');empty.className='desktop-project-search-empty';empty.textContent='No se encontraron proyectos.';empty.hidden=true;
  const list=document.createElement('div');list.className='desktop-project-search-list';content.append(empty,list);root.append(content);
  input.addEventListener('focus',()=>syncProjectSearch(true));input.addEventListener('input',()=>syncProjectSearch(true));
  input.addEventListener('keydown',event=>{
   if(['ArrowDown','ArrowUp'].includes(event.key)){event.preventDefault();if(!root.classList.contains('is-open'))syncProjectSearch(true);const options=[...list.querySelectorAll('[role=option]')],current=options.findIndex(option=>option.dataset.active==='true'),next=event.key==='ArrowDown'?Math.min(options.length-1,current+1):Math.max(0,current<0?options.length-1:current-1);options.forEach((option,index)=>{const active=index===next;option.dataset.active=String(active);option.setAttribute('aria-selected',String(active));});options[next]?.scrollIntoView({block:'nearest'});return;}
   const options=[...list.querySelectorAll('[role=option]')],current=options.findIndex(option=>option.dataset.active==='true');
   if(event.key==='Enter'&&current>=0){event.preventDefault();options[current].click();return;}
   if(event.key==='Escape'){event.preventDefault();event.stopPropagation();closeProjectSearch();input.focus();}
  });
  clear.addEventListener('click',()=>{input.value='';syncProjectSearch(true);input.focus();});return root;
 }
 function syncProjects(){
  const list=$('#desktop-recent-projects');if(!list)return;
  list.replaceChildren(...projectPool().map(projectButton));
  list.closest('.desktop-projects')?.classList.toggle('is-current',['proyecto','estancia'].includes(state.view));
  syncProjectSearch();
 }
 function syncAccount(){
  if(!header)return;
  const user=state.sessionUser||{},name=user.name||'Usuario',mail=user.mail||user.email||'';
  const nameNode=header.querySelector('.desktop-account-name'),mailNode=header.querySelector('.desktop-account-mail');
  if(nameNode)nameNode.textContent=name;if(mailNode)mailNode.textContent=mail;
  const menuLabel=header.querySelector('.desktop-account-menu-label');if(menuLabel)menuLabel.textContent=name;
  const summary=header.querySelector('.desktop-profile>summary');if(summary)summary.setAttribute('aria-label',`Cuenta de ${name}`);
  const dot=header.querySelector('#topUserDot'),photo=window.ModernoHeaderPresence?.photo?.(user.avatar)||'';
  if(dot&&photo){
   let img=dot.querySelector('img');if(!img){dot.replaceChildren();img=document.createElement('img');img.alt='';img.referrerPolicy='no-referrer';img.addEventListener('error',()=>{img.remove();dot.textContent=(name[0]||'?').toUpperCase();});dot.append(img);}
   if(img.src!==photo)img.src=photo;
  }else if(dot&&!dot.querySelector('img'))dot.textContent=(name[0]||'?').toUpperCase();
  const badge=header.querySelector('.desktop-mail-badge');if(badge){const count=mailCount();badge.textContent=String(count);badge.setAttribute('aria-label',`${count} correos`);}
  const plan=header.querySelector('.desktop-brand-plan');if(plan)plan.textContent=planName();
  const workspace=header.querySelector('.desktop-inset-workspace');if(workspace)workspace.textContent=state.account?.name||'Moderno.app';
  const route=header.querySelector('.desktop-inset-route');if(route)route.textContent=routeName();
 }
 function move(node,target){
  if(!node)return;
  const marker=document.createComment('desktop-shell: original position');node.before(marker);moved.push({node,marker});target.append(node);
 }
 function closeMenus(except){header?.querySelectorAll('details[open]').forEach(d=>{if(d!==except&&!(except&&d.contains(except)))d.open=false;});}
 function action(label,fn,iconName=''){const b=document.createElement('button');b.type='button';if(iconName)b.append(assetIcon(iconName));const text=document.createElement('span');text.textContent=label;if(label)b.append(text);b.addEventListener('click',()=>{closeMenus();fn();});return b;}
 function syncNavigation(){
  const trigger=$('#desktop-header .desktop-finance');
  trigger.hidden=!finance.some(available);
  trigger.classList.toggle('is-current',finance.includes(state.view));
  trigger.toggleAttribute('data-active',finance.includes(state.view));
  $('.desktop-nav').setAttribute('aria-label','Navegación general');
  const nav=$('#desktop-navigation'),toggle=$('#desktop-header .desktop-toggle');
  nav.inert=false;nav.setAttribute('aria-hidden','false');$('.desktop-row').classList.toggle('is-collapsed',collapsed);
  document.body.classList.toggle('desktop-menu-collapsed',collapsed);
  header.querySelectorAll('.desktop-projects-header,.desktop-recent-projects,.desktop-project-search').forEach(section=>{section.inert=collapsed;});
  positionMenus();
  toggle.setAttribute('aria-expanded',String(!collapsed));
  const caption=collapsed?'Desplegar menú lateral':'Comprimir menú lateral';toggle.setAttribute('aria-label',caption);toggle.title=caption;toggle.querySelector('.desktop-label').textContent=caption;
 }
 function positionMenus(){
  header?.querySelectorAll('.desktop-group[open]>.desktop-menu').forEach(menu=>{
   const anchor=menu.parentElement.querySelector('summary').getBoundingClientRect();
   menu.style.top=Math.max(12,Math.min(anchor.top,window.innerHeight-12-menu.getBoundingClientRect().height))+'px';
  });
 }
 function finishFold(){
  if(foldTimer!==null){clearTimeout(foldTimer);foldTimer=null;}
  $('#desktop-header .desktop-row')?.classList.remove('is-toggling');
 }
 function toggleFold(){
  finishFold();
  const animate=!window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  closeMenus();$('.desktop-row').classList.toggle('is-toggling',animate);collapsed=!collapsed;syncNavigation();
  if(animate)foldTimer=setTimeout(finishFold,280);
 }
 function build(){
  if(!window.ModernoReuiShell)throw Error('Faltan los componentes ReUI de la navegación');
  header=document.createElement('header');header.id='desktop-header';header.className='reui-app-shell';header.setAttribute('aria-label','Moderno.app');
  const row=document.createElement('div');row.className='desktop-row';usePart(row,'sidebar');row.classList.toggle('is-collapsed',collapsed);header.append(row);
  const brandHeader=usePart(document.createElement('div'),'sidebarHeader');row.append(brandHeader);
  const brand=document.createElement('div');brand.className='desktop-brand';brandHeader.append(brand);brand.append(logo());
  const brandCopy=document.createElement('span');brandCopy.className='desktop-brand-copy';usePart(brandCopy,'brand');brandCopy.innerHTML='<strong>Moderno.app</strong><small class="desktop-brand-plan"></small>';brand.append(brandCopy);
  const clip=document.createElement('div');clip.className='desktop-nav-clip';usePart(clip,'content');row.append(clip);
  const nav=document.createElement('nav');nav.id='desktop-navigation';nav.className='desktop-nav';nav.setAttribute('aria-label','Navegación general');clip.append(nav);
  clip.addEventListener('scroll',positionMenus);
  row.addEventListener('transitionend',event=>{if(event.target===row&&event.propertyName==='width')finishFold();});
  const primaryTitle=document.createElement('h2');primaryTitle.className='desktop-section-label';primaryTitle.textContent='Espacio de trabajo';usePart(primaryTitle,'label');nav.append(primaryTitle);
  const primary=document.createElement('div');primary.id='desktop-primary';primary.className='desktop-primary';usePart(primary,'menu');nav.append(primary);
  for(const item of navigation){
   if(typeof item==='string'){const b=button(item,true);if(b){if(item==='mail'){const badge=document.createElement('span');badge.className='desktop-mail-badge';usePart(badge,'badge');b.append(badge);}primary.append(b);}continue;}
   const [name,views,symbol]=item;
   if(name==='Finanzas'){
    const b=document.createElement('button');b.type='button';b.className='desktop-link desktop-icon-only desktop-finance';usePart(b,'row');b.append(assetIcon('finanzas'));label(b,name);b.addEventListener('click',()=>{closeMenus();const view=finance.find(available);if(view)original(view).click();});primary.append(b);continue;
   }
   const d=document.createElement('details');d.className='desktop-group';const s=document.createElement('summary');s.className='desktop-icon-only';usePart(s,'row');
   const copy=icon(symbol);if(copy)s.append(copy);
   label(s,name);d.append(s);
   const menu=document.createElement('div');menu.className='desktop-menu';for(const view of views){const b=button(view);if(b)menu.append(b);}d.append(menu);primary.append(d);
  }
  const projects=document.createElement('section');projects.className='desktop-projects';projects.setAttribute('aria-labelledby','desktop-projects-title');
  const projectsHeader=document.createElement('div');projectsHeader.className='desktop-projects-header';
  const projectsTitle=document.createElement('h2');projectsTitle.id='desktop-projects-title';projectsTitle.textContent='Proyectos';usePart(projectsTitle,'label');projectsHeader.append(projectsTitle);
  const add=action('',()=>newProject());add.className='desktop-project-add';usePart(add,'add');add.setAttribute('aria-label','Crear proyecto');add.title='Crear proyecto';projectsHeader.append(add);projects.append(projectsHeader);
  const all=button('proyectos',true);if(all){all.classList.add('desktop-projects-all');all.querySelector('.desktop-label').textContent='Ver todos';all.setAttribute('aria-label','Ver todos los proyectos');all.title='Ver todos los proyectos';projects.append(all);}
  const recentTitle=document.createElement('h3');recentTitle.className='desktop-recent-title';recentTitle.textContent='Recientes';usePart(recentTitle,'label');projects.append(recentTitle);
  const recent=document.createElement('div');recent.id='desktop-recent-projects';recent.className='desktop-recent-projects';projects.append(recent,projectSearchWidget());nav.append(projects);
  const discover=document.createElement('section');discover.className='desktop-discover';discover.setAttribute('aria-labelledby','desktop-discover-title');
  const title=document.createElement('h2');title.id='desktop-discover-title';title.textContent='Recursos';usePart(title,'label');discover.append(title);
  for(const view of ['plantillas','tutoriales']){const b=button(view,true);if(b)discover.append(b);}
  const documentation=discoveryButton();if(documentation)discover.append(documentation);
  const supportButton=button('soporte',true);if(supportButton)discover.append(supportButton);nav.append(discover);
  const accountRailSeparator=usePart(document.createElement('div'),'separator');row.append(accountRailSeparator);
  const toggle=action('',toggleFold);toggle.className='desktop-toggle desktop-icon-only';toggle.setAttribute('aria-controls','desktop-navigation');label(toggle,'Comprimir menú lateral');
  usePart(toggle,'toggle');
  const profile=document.createElement('details');profile.className='desktop-profile desktop-account';const summary=usePart(document.createElement('summary'),'account');summary.setAttribute('aria-label','Cuenta');move($('#topUser'),summary);
  const accountCopy=document.createElement('span');accountCopy.className='desktop-account-copy';const accountName=document.createElement('strong');accountName.className='desktop-account-name';const accountMail=document.createElement('small');accountMail.className='desktop-account-mail';accountCopy.append(accountName,accountMail);summary.append(accountCopy);
  const more=document.createElement('span');more.className='desktop-account-more';more.textContent='…';more.setAttribute('aria-hidden','true');summary.append(more);profile.append(summary);
  const popup=document.createElement('div');popup.className='desktop-menu desktop-account-menu';
  const accountLabel=document.createElement('strong');accountLabel.className='desktop-account-menu-label';popup.append(accountLabel);
  const accountSeparator=()=>{const line=document.createElement('span');line.className='desktop-menu-separator';line.setAttribute('role','separator');return line;};
  popup.append(accountSeparator(),action('Perfil',()=>userModal(),'perfil'),action('Facturación',()=>SettingsUI.open('facturacion'),'facturacion'),action('Notificaciones',()=>SettingsUI.open('notificaciones'),'notificacion'),accountSeparator(),action('Cerrar sesión',()=>sbLogout(),'sign-out'));
  profile.append(popup);const footer=usePart(document.createElement('div'),'footer');footer.append(profile);row.append(footer);
  const inset=document.createElement('div');inset.className='desktop-inset-header';usePart(inset,'siteHeader');header.append(inset);inset.append(toggle);
  const breadcrumb=document.createElement('div');breadcrumb.className='desktop-inset-breadcrumb';breadcrumb.hidden=true;breadcrumb.setAttribute('aria-hidden','true');inset.append(breadcrumb);
  const actions=document.createElement('div');actions.className='desktop-actions';inset.append(actions);
  document.querySelector('.app').before(header);
  header.addEventListener('click',event=>{
   if(event.target.closest('[data-workspace]'))closeMenus();
   const b=event.target.closest('[data-desktop-view]');if(!b||!available(b.dataset.desktopView))return;
   closeMenus();original(b.dataset.desktopView)?.click();
  });
  header.addEventListener('toggle',event=>{if(event.target.open){closeMenus(event.target);positionMenus();}},true);
 }
 function styleMobile(){
  if(!window.ModernoReuiShell)return;
  const mobile=$('#mHeader'),trigger=mobile?.querySelector('#hamburger');
  if(!trigger)return;
  mobile.classList.add('reui-app-shell');
  usePart(mobile,'mobileHeader');
  trigger.replaceChildren();trigger.removeAttribute('style');usePart(trigger,'mobileToggle');
  const brand=usePart(document.createElement('span'),'brand');
  brand.textContent='Moderno.app';
  mobile.querySelector('.mlogo')?.remove();
  mobile.append(logo(),brand);
  const sidebar=$('aside.sidebar');
  if(!sidebar)return;
  sidebar.classList.add('reui-app-shell');usePart(sidebar,'sidebar');
  sidebar.classList.remove('w-full','h-full');
  for(const item of originals())usePart(item,'row');
  const [oldBrand,oldCompactBrand]=sidebar.querySelectorAll('.sb-head :is(.logo,.logo-mini)');
  oldBrand?.replaceWith(logo());oldCompactBrand?.remove();
  const syncDrawer=()=>trigger.setAttribute('aria-expanded',String(document.body.classList.contains('sbopen')));
  trigger.setAttribute('aria-controls','mobile-sidebar');sidebar.id='mobile-sidebar';
  new MutationObserver(syncDrawer).observe(document.body,{attributes:true,attributeFilter:['class']});syncDrawer();
  document.addEventListener('keydown',event=>{
   if(event.key==='Escape'&&document.body.classList.contains('sbopen')){
    document.body.classList.remove('sbopen');trigger.focus();
   }
  });
 }
 function restore(){
  if(foldTimer!==null){clearTimeout(foldTimer);foldTimer=null;}
  for(const {node,marker} of moved.splice(0).reverse()){marker.replaceWith(node);}
  header?.remove();header=null;document.body.classList.remove('desktop-shell','desktop-menu-collapsed');
 }
 function refresh(){
  const excluded=['portalcli','portalobra'];
  const active=enabled&&media.matches&&!_accessLoading&&!excluded.includes(state.view)&&!['cliente','contratista','gestoria'].includes(_accessRole);
  if(!active){if(header)restore();return;}
  if(!header)build();document.body.classList.add('desktop-shell');syncProjects();syncAccount();
  const settingsNav=$('#settings-nav');if(settingsNav&&!header.contains(settingsNav))move(settingsNav,$('#desktop-header .desktop-nav-clip'));
  header.classList.toggle('desktop-settings-active',['ajustes','admin'].includes(state.view));
  for(const b of header.querySelectorAll('[data-desktop-view]')){
   b.hidden=!available(b.dataset.desktopView);
   const selected=b.dataset.desktopView===state.view||(b.dataset.desktopView==='proyectos'&&['proyecto','estancia'].includes(state.view));
   b.toggleAttribute('data-active',selected);
   if(selected)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');
  }
  for(const d of header.querySelectorAll('.desktop-group')){d.hidden=![...d.querySelectorAll('[data-desktop-view]')].some(b=>!b.hidden);d.classList.toggle('is-current',!!d.querySelector('[aria-current="page"]'));}
  syncNavigation();
 }
 function safeRefresh(){try{refresh();}catch(error){enabled=false;restore();console.warn('Navegación de escritorio desactivada; se conserva la interfaz anterior.',error);}}
 document.addEventListener('click',e=>{
  if(!header)return;
  // A menu belongs to its own <details>, not to the whole desktop header.
  // Close it when the user clicks anywhere outside that disclosure, including
  // empty areas of the sidebar/header that are still descendants of `header`.
  const open=header.querySelector('details[open]');
  if(open&&!open.contains(e.target))closeMenus();
  const search=header.querySelector('.desktop-project-search');if(search&&!search.contains(e.target))closeProjectSearch();
 });
 document.addEventListener('keydown',e=>{if(e.key!=='Escape'||!header)return;const open=header.querySelector('details[open]');if(open){closeMenus();open.querySelector('summary')?.focus();}});
 window.addEventListener('resize',()=>{if(header)syncNavigation();});
 media.addEventListener('change',safeRefresh);
 styleMobile();
 const originalRender=render;render=function(){const result=originalRender.apply(this,arguments);safeRefresh();return result;};
 safeRefresh();
 return {refresh:safeRefresh,setEnabled(value){enabled=value===true;safeRefresh();}};
})();
