"""Offline #49 navigation regression: actual shell, tabs and go/projTab handlers, synthetic state."""
from pathlib import Path
import re,sys,json
from playwright.sync_api import sync_playwright

repo=Path(__file__).resolve().parents[1]
source=(repo/'app/index.html').read_text()
shell=source[source.index('<div class="app">'):source.index('<div id="loginScreen"')]
inline=source[source.index('<style>')+7:source.index('</style>')]
go=source[source.index('function go(view, arg)'):source.index('drawBrandSwitch();',source.index('function go(view, arg)'))]
proj=source[source.index('function projTab(t)'):source.index('var _accessRole=',source.index('function projTab(t)'))]
fixture="""
window.calls=[];window._wantProject=null;window._accessLoading=false;window._accessRole='admin';
window.state={view:'proyecto',myRole:'admin',currentProject:1,projTab:'archivos',account:{name:'Estudio ficticio'},sessionUser:{name:'Persona ficticia',mail:'persona@example.invalid',avatar:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='},projects:[{id:1,num:'PR-1',name:'Proyecto ficticio',tasks:[{id:'task-original',title:'Tarea conservada',col:'pend',who:['Equipo ficticio']}],files:[{id:'file-original',name:'Plano ficticio.pdf',ref:'private-path-original'}],rooms:[{id:8,name:'Estancia ficticia'}]}],invoices:[{ref:'FA-1',total:123}],quotes:[{id:9}],entries:[{id:5}],history:[{id:4}]};
window.baseline=JSON.stringify({projects:state.projects,invoices:state.invoices,quotes:state.quotes,entries:state.entries,history:state.history});
window.dirty=false;window.draftEditing=()=>dirty;window.draftDirty=()=>dirty;window.draftExitModal=(...args)=>calls.push(['draft',...args]);
window.SettingsUI={open:s=>{calls.push(['settings',s]);go('ajustes');}};window.userModal=()=>calls.push(['profile']);window.notifModal=()=>calls.push(['notifications']);
window.sbLogout=()=>calls.push(['logout']);window.closeModal=()=>{};
window.ModernoMail={onNavigate:()=>{}};
window.sb={};window.ESTUDIO_ID='fictional-study';
window.meMail=()=> 'persona@example.invalid';
window.byBrand=items=>items;window.homeRecent=()=>[1];window.newProject=()=>calls.push(['new-project']);
window.toast=s=>calls.push(['toast',s]);window.presenceTrack=()=>{};window.homeRemember=()=>{};window.wsSessionViews=new Set();window.wsViewKey=()=>'';window.portalBootDone=()=>{};
window.ModernoBrands={reset:()=>{}};window.ico=()=>'<svg class="svgi" viewBox="0 0 24 24"><path d="M4 4h16v16H4z"/></svg>';
window.V=document.getElementById('view');window.render=()=>{
 V.innerHTML=state.view==='proyecto'?'<div class="project-detail"><div class="crumbs">Proyectos / <b>PR-1 Proyecto ficticio</b></div><h1>Proyecto ficticio</h1>'+projectTabsHtml(state.projTab)+'<section class="project-tab-panel" id="project-tab-panel" role="tabpanel" aria-labelledby="project-tab-'+state.projTab+'"><h2>'+state.projTab+'</h2><input aria-label="Borrador ficticio" value="Borrador conservado"><p>Contenido ficticio conservado</p></section></div>':'<h1>'+state.view+'</h1>';
};
"""
finance=['facturas','presupuestos','contabilidad','informes','prevision']
def settle_header(page):
 page.wait_for_function('!document.querySelector(".desktop-row").classList.contains("is-toggling")')
def sample_fold(page):
 result=page.evaluate("""()=>{
  const clip=document.querySelector('.desktop-row'),start=clip.getBoundingClientRect().width;
  document.querySelector('.desktop-toggle').click();
  return new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>{
   const animation=clip.getAnimations().find(a=>a.transitionProperty==='width');
   if(!animation){resolve({start,missing:true});return;}
   animation.pause();animation.currentTime=120;
   const middle=clip.getBoundingClientRect().width;
   animation.finish();resolve({start,middle});
  })));
 }""")
 assert not result.get('missing'),result
 return result
def reveal_route(page,view):
 button=page.locator('#desktop-header [data-desktop-view="'+view+'"]')
 button.evaluate('(b)=>{const d=b.closest("details");if(d)d.open=true;}')
 return button
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path='/usr/bin/chromium' if Path('/usr/bin/chromium').exists() else None,headless=True,args=['--no-sandbox'])
 for width in [1440,1280,1100,1024,390]:
  page=browser.new_page(viewport={'width':width,'height':1000});errors=[]
  page.on('pageerror',lambda e:errors.append(str(e)))
  def route(r):
   # Font assets only: no SDK, no backend, no private content and no network.
   pathname=r.request.url.split('://',1)[-1].split('/',1)[-1].split('?',1)[0]
   if pathname.startswith('brand/acorn/') and '..' not in pathname:
    f=repo/'app'/pathname
    if f.is_file():r.fulfill(body=f.read_bytes(),content_type='font/ttf');return
   if (pathname.startswith('brand/sidebar-icons/') or pathname in ('brand/moderno_app_simbolo_negro.svg','brand/moderno_app_simbolo_blanco.svg')) and '..' not in pathname:
    f=repo/'app'/pathname
    if f.is_file():r.fulfill(body=f.read_bytes(),content_type='image/svg+xml');return
   r.abort()
  page.route('**/*',route)
  page.set_content('<meta name="viewport" content="width=device-width"><base href="http://offline.invalid/"><style>'+inline+'</style>'+shell+'<button id="syncTag">Guardado ficticio</button>')
  for css in re.findall(r'<link[^>]+href="(/[^"?]+\.css)',source):
   path=repo/'app'/css.lstrip('/')
   if path.is_file():page.add_style_tag(path=str(path))
  page.evaluate("document.querySelector('#sidebarStudy').innerHTML='<details id=\"settings-switch\" class=\"settings-switch\"><summary>Estudio ficticio</summary><div class=\"settings-popup\"><button>Historial de versiones</button></div></details>';document.querySelector('#topUserName').textContent='Persona';document.querySelector('#brandSwitch').innerHTML='<button>Espacio ficticio</button>'")
  page.add_script_tag(content=fixture)
  page.add_script_tag(content=source[source.index('const VIEW_DENY ='):source.index('function applyRoleNav()')])
  page.add_script_tag(content=source[source.index('const ICONS ='):source.index('/* =================== ROUTER')])
  page.add_script_tag(content=(repo/'app/project-ui.js').read_text())
  page.add_script_tag(content=proj+go)
  page.evaluate('render()')
  page.evaluate("window.originalBell=document.querySelector('#nBadge').closest('button');window.originalBellHTML=originalBell.innerHTML;window.originalBellLabel=originalBell.getAttribute('aria-label')")
  nodes=page.evaluate("()=>{window.originalNodes=['.sb-head','#topUser','#sidebarStudy','.topbar'].map(s=>document.querySelector(s));return true}")
  page.add_script_tag(path=str(repo/'app/settings-icons.js'))
  page.add_script_tag(path=str(repo/'app/header-presence.js'))
  page.add_script_tag(path=str(repo/'app/reui-app-shell.js'))
  page.add_script_tag(path=str(repo/'app/desktop-shell.js'))
  assert page.locator('#desktop-header').count()==(1 if width>=1100 else 0)
  page.evaluate('ModernoDesktopShell.setEnabled(false)')
  assert page.locator('#desktop-header').count()==0,'explicit rollback must restore the old UI'
  page.evaluate('ModernoDesktopShell.setEnabled(true)')
  if width>=1100:
   assert page.locator('.desktop-row').bounding_box()['width']==248,'Desktop ReUI sidebar must start expanded'
   assert page.get_by_role('button',name='Comprimir menú lateral',exact=True).get_attribute('aria-expanded')=='true'
  if width<1100:
   assert page.locator('#desktop-header').count()==0
   assert page.locator('aside.sidebar .desktop-brand-symbol [data-theme=light]').count()==1
   assert page.locator('aside.sidebar .sb-head :is(.logo,.logo-mini)').count()==0
   if width<=810:
    trigger=page.get_by_role('button',name='Abrir menú',exact=True)
    assert trigger.get_attribute('data-slot')=='button'
    trigger.click()
    page.wait_for_function("document.querySelector('#hamburger').getAttribute('aria-expanded')==='true'")
    assert page.locator('aside.sidebar').bounding_box()['width']==288
    page.keyboard.press('Escape')
    page.wait_for_function("document.querySelector('#hamburger').getAttribute('aria-expanded')==='false'")
   print(width,'PASS: responsive ReUI menu and original navigation')
   assert not errors,errors;page.close();continue
  assert page.locator('#desktop-header .desktop-brand-symbol').is_visible()
  assert page.locator('.main>.topbar').is_hidden()
  assert page.locator('#themeBtn').is_hidden()
  assert page.locator('#brandSwitch').is_hidden()
  assert page.locator('#desktop-header').evaluate('(e)=>getComputedStyle(e).position')=='fixed'
  assert page.locator('#desktop-header .desktop-context').count()==0
  assert page.locator('#desktop-primary>.desktop-link').evaluate_all('(bs)=>bs.map(b=>b.getAttribute("aria-label"))')==['Finanzas','Agenda','Mail','Calendario','Tareas','Productos','Servicios']
  primary_icon_x=page.locator('#desktop-primary>.desktop-link>.ico').evaluate_all('(es)=>es.map(e=>Math.round(e.getBoundingClientRect().x*100)/100)')
  primary_label_x=page.locator('#desktop-primary>.desktop-link>.desktop-label').evaluate_all('(es)=>es.map(e=>Math.round(e.getBoundingClientRect().x*100)/100)')
  assert len(set(primary_icon_x))==1,primary_icon_x
  assert len(set(primary_label_x))==1,primary_label_x
  assert page.locator('.desktop-section-label').inner_text()=='Espacio de trabajo'
  assert page.locator('.desktop-brand-copy strong').inner_text()=='Moderno.app'
  assert page.locator('.desktop-brand-plan').inner_text()=='Free plan'
  assert page.locator('.desktop-brand-chevron').count()==0
  # This isolated shell fixture does not mount page-breadcrumbs.js; the full-app
  # regression verifies the current-page crumb in the assembled application.
  assert page.locator('.desktop-inset-breadcrumb').is_hidden()
  assert page.locator('.desktop-projects h2').inner_text()=='Proyectos'
  assert page.locator('.desktop-recent-title').inner_text()=='Recientes'
  assert page.get_by_role('button',name='Crear proyecto',exact=True).count()==1
  assert page.get_by_role('button',name='Ver todos los proyectos',exact=True).count()==1
  assert page.locator('.desktop-recent-project').count()==1
  assert page.locator('.desktop-recent-project small').count()==0
  assert page.locator('.desktop-recent-project .desktop-project-copy').inner_text()=='Proyecto ficticio'
  project_search=page.get_by_role('combobox',name='Buscar proyecto')
  assert project_search.count()==1
  search_box=project_search.bounding_box();projects_box=page.locator('.desktop-projects').bounding_box()
  assert abs(search_box['x']-projects_box['x'])<=1 and abs(search_box['width']-projects_box['width'])<=1,(search_box,projects_box)
  project_search.click()
  assert project_search.get_attribute('aria-expanded')=='false'
  assert page.get_by_role('option').count()==0
  assert page.locator('.desktop-project-search-content').is_hidden()
  page.evaluate("for(let i=2;i<=12;i++)state.projects.push({id:i,num:'PR-'+i,name:'Proyecto adicional '+i,client:'Cliente '+i})")
  project_search.fill('proyecto')
  assert page.get_by_role('option').count()==8
  result_scroller=page.locator('.desktop-project-search-content')
  assert result_scroller.evaluate('(e)=>e.scrollHeight>e.clientHeight&&e.scrollWidth<=e.clientWidth')
  project_search.fill('ficticio')
  assert page.get_by_role('option').count()==1 and 'Proyecto ficticio' in page.get_by_role('option').inner_text()
  scroll_style=result_scroller.evaluate('(e)=>({x:getComputedStyle(e).overflowX,y:getComputedStyle(e).overflowY,width:getComputedStyle(e).scrollbarWidth,webkit:getComputedStyle(e,"::-webkit-scrollbar").display})')
  assert scroll_style=={'x':'hidden','y':'auto','width':'none','webkit':'none'},scroll_style
  project_search.press('Escape');assert project_search.get_attribute('aria-expanded')=='false'
  project_search.press('ArrowDown');assert project_search.get_attribute('aria-expanded')=='true'
  assert page.get_by_role('option').get_attribute('aria-selected')=='true'
  project_search.fill('sin coincidencias')
  assert page.get_by_text('No se encontraron proyectos.',exact=True).is_visible()
  page.get_by_role('button',name='Borrar búsqueda de proyectos').click()
  assert project_search.input_value()==''
  assert project_search.get_attribute('aria-expanded')=='false' and page.get_by_role('option').count()==0
  project_search.fill('ficticio')
  project_search.press('ArrowDown');project_search.press('Enter')
  assert page.evaluate('[state.view,state.currentProject]')==['proyecto',1]
  assert project_search.get_attribute('aria-expanded')=='false'
  page.evaluate('state.projects.splice(1)')
  assert page.locator('#desktop-primary .desktop-icon-only>.desktop-label').evaluate_all('(es)=>es.every(e=>getComputedStyle(e).clip==="auto")')
  brand=page.locator('.desktop-brand');background=brand.evaluate('(e)=>getComputedStyle(e).backgroundColor')
  brand.hover();assert brand.evaluate('(e)=>getComputedStyle(e).backgroundColor')==background
  assert brand.evaluate('(e)=>e.tagName')=='DIV'
  assert brand.get_attribute('tabindex') is None and brand.get_attribute('data-desktop-view') is None
  brand.click();assert page.evaluate('state.view')=='proyecto'
  page.get_by_role('button',name='Ver todos los proyectos',exact=True).click();assert page.evaluate('state.view')=='proyectos'
  assert brand.evaluate('(e)=>getComputedStyle(e).backgroundColor')==background,'Home selection must not tint the logo'
  page.evaluate("go('proyecto',1)")
  page.locator('.desktop-projects-all').hover()
  assert page.locator('.desktop-projects-all .desktop-label').evaluate('(e)=>getComputedStyle(e).clip')=='auto'
  page.mouse.move(0,0)
  assert page.locator('#desktop-header .desktop-actions').locator('button').count()==0
  assert page.locator('.topbar button:has(#nBadge)').is_hidden()
  profile=page.locator('.desktop-profile>summary').bounding_box()
  assert page.locator('.desktop-account #topUserDot img').count()==1
  assert page.locator('[data-slot=sidebar-footer] .desktop-account').count()==1
  assert page.locator('.desktop-discover [data-desktop-view="soporte"]').count()==1
  assert page.locator('.desktop-discover [data-desktop-view="soporte"] .desktop-mask').evaluate("e=>e.style.getPropertyValue('--desktop-icon').includes('/brand/sidebar-icons/soporte.svg')")
  projects_box=page.locator('.desktop-projects').bounding_box();discover_box=page.locator('.desktop-discover').bounding_box()
  assert discover_box['y']-(projects_box['y']+projects_box['height'])>=40,(projects_box,discover_box)
  assert page.locator('.desktop-row').evaluate('(row)=>{const clip=row.querySelector(".desktop-nav-clip"),line=row.querySelector("[data-slot=sidebar-separator]"),profile=row.querySelector(".desktop-profile");return clip.nextElementSibling===line&&line.nextElementSibling.contains(profile)}')
  support_box=page.locator('.desktop-discover [data-desktop-view="soporte"]').bounding_box();account_line=page.locator('[data-slot=sidebar-separator]').bounding_box()
  assert support_box['y']+support_box['height']<account_line['y']<profile['y'],(support_box,account_line,profile)
  assert page.locator('.desktop-toggle').evaluate('(e)=>e.closest(".desktop-inset-header")!==null')
  row=page.locator('.desktop-row').bounding_box()
  assert 'Geist Variable' in page.locator('.desktop-row').evaluate('(e)=>getComputedStyle(e).fontFamily')
  assert page.locator('.desktop-inset-header').bounding_box()['height']==56
  assert profile['x']>=row['x'] and profile['x']+profile['width']<=row['x']+row['width']
  assert (row['x'],row['y'],row['width'],row['height'])==(0,0,248,1000),row
  for rect in page.locator('.desktop-nav .desktop-icon-only:visible').evaluate_all('(els)=>els.map(e=>{const r=e.getBoundingClientRect();return {x:r.x,right:r.right,width:r.width,height:r.height}})'):
   assert rect['x']>=row['x'] and rect['right']<=row['x']+row['width'],rect
   assert rect['width']>=180 and rect['height'] in [32,44],rect
  assert page.evaluate("originalNodes.every(n=>n.isConnected)")
  assert page.locator('#desktop-primary>.desktop-link').count()==7,'Keep the exact Workspace order with separate Products and Services actions'
  assert page.locator('#desktop-header [data-desktop-view=utilidades]').count()==0
  assert page.locator('#desktop-header [data-desktop-view=conversaciones]').count()==0
  assert page.locator('#desktop-header .desktop-discover [data-desktop-view=plantillas]').count()==1,'Templates stay in the dedicated discovery section'
  assert page.locator('.desktop-nav [data-desktop-view]:is([data-desktop-view=automatizaciones],[data-desktop-view=plugins],[data-desktop-view=integraciones])').count()==0
  assert page.locator('.desktop-profile [data-desktop-view]').count()==0
  assert page.locator('.desktop-account-menu>button').evaluate_all('(bs)=>bs.map(b=>b.textContent.trim())')==['Perfil','Facturación','Notificaciones','Cerrar sesión']
  assert page.locator('.desktop-account-menu>button .ico').count()==4
  assert page.locator('.desktop-account-more').inner_text()=='…'
  assert page.locator('.desktop-toggle svg').count()==1 and page.locator('.desktop-toggle svg rect').count()==1 and page.locator('.desktop-toggle svg path').count()==1
  assert page.locator('#desktop-header [data-desktop-view=proyectos]').get_attribute('aria-current')=='page'
  assert page.locator('.project-tabs').bounding_box()['y']>900,'Project tools should float at the bottom'
  keys=['tareas','listas','ai','conversaciones','planos','obra','diario','calobra','pres','utilidades','fin','cliente','archivos']
  assert page.locator('.project-tabs [role=tab]:not([aria-disabled=true])').evaluate_all('(bs)=>bs.map(b=>b.id.replace("project-tab-",""))')==keys
  assert page.locator('.project-tabs [role=separator]').count()==3
  dock=page.locator('.project-tabs').bounding_box()
  assert dock['x']>0 and dock['x']+dock['width']<width
  assert page.locator('.project-tabs').evaluate('(e)=>e.scrollWidth<=e.clientWidth')
  for key in keys:
   page.locator('#project-tab-'+key).click();assert page.evaluate('state.projTab')==key
   assert page.locator('#project-tab-'+key).get_attribute('aria-selected')=='true'
  page.locator('#project-tab-utilidades').press('Home');assert page.evaluate('state.projTab')=='tareas'
  page.locator('#project-tab-tareas').press('ArrowRight');assert page.evaluate('state.projTab')=='listas'
  page.locator('#project-tab-planos').press('End');assert page.evaluate('state.projTab')=='archivos'
  page.locator('#project-tab-utilidades').hover()
  label=page.locator('#project-tab-utilidades .project-tab-label')
  assert label.inner_text()=='Utilidades' and label.bounding_box()['y']<dock['y'],'Tooltips must appear above the dock'
  page.mouse.move(0,0);page.locator('#project-tab-utilidades').blur()
  assert label.evaluate('(e)=>getComputedStyle(e).clip')!='auto'
  # Changing only the navigation group must keep the same editor and unsaved input.
  page.get_by_role('textbox',name='Borrador ficticio').fill('Cambios sin guardar')
  page.evaluate('window.originalDraft=document.querySelector("#view input");dirty=true')
  brand.click();assert page.evaluate('state.view')=='proyecto'
  page.get_by_role('button',name='Ver todos los proyectos',exact=True).click()
  assert page.evaluate('calls.pop()')==['draft','proyectos',None]
  assert page.evaluate('state.view')=='proyecto'
  if width==1440:
   result=sample_fold(page);assert 48<result['middle']<result['start'],result
   settle_header(page)
   result=sample_fold(page);assert result['start']==48 and 48<result['middle']<248,result
   settle_header(page)
  page.get_by_role('button',name='Comprimir menú lateral',exact=True).click()
  settle_header(page)
  assert page.locator('#desktop-navigation').is_visible()
  assert not page.locator('#desktop-navigation').evaluate('(e)=>e.inert')
  assert page.locator('.desktop-row [data-desktop-view]:visible').count()>0
  assert page.locator('.desktop-projects-all').get_attribute('title')=='Ver todos los proyectos'
  assert page.locator('.desktop-brand .desktop-brand-symbol').is_visible()
  assert page.locator('.desktop-row').bounding_box()['width']<100
  assert page.locator('.desktop-row').bounding_box()['height']==row['height']
  assert page.get_by_role('button',name='Desplegar menú lateral',exact=True).get_attribute('aria-expanded')=='false'
  assert page.get_by_role('button',name='Desplegar menú lateral',exact=True).evaluate('(e)=>document.activeElement===e')
  products=page.locator('#desktop-primary>[data-desktop-view=biblioteca]')
  services=page.locator('#desktop-primary>[data-desktop-view=catalogo]')
  assert products.get_attribute('aria-label')=='Productos'
  assert services.get_attribute('aria-label')=='Servicios'
  assert products.evaluate("el=>el.nextElementSibling.dataset.desktopView==='catalogo'")
  assert page.locator('.desktop-group').count()==0
  assert page.evaluate('document.querySelector("#view input")===originalDraft')
  assert page.get_by_role('textbox',name='Borrador ficticio').input_value()=='Cambios sin guardar'
  page.locator('.desktop-profile>summary').click()
  assert page.get_by_role('button',name='Perfil',exact=True).is_visible()
  # Clicking elsewhere in the same desktop header also dismisses the account menu.
  page.locator('.desktop-brand').click(position={'x':2,'y':2})
  assert not page.locator('.desktop-profile').evaluate('(e)=>e.open')
  assert page.get_by_role('button',name='Perfil',exact=True).is_hidden()
  page.locator('.desktop-profile>summary').click()
  page.locator('.desktop-profile>summary').press('Escape')
  page.get_by_role('button',name='Desplegar menú lateral',exact=True).press('Enter')
  settle_header(page)
  assert page.locator('#desktop-navigation').is_visible()
  assert not page.locator('#desktop-navigation').evaluate('(e)=>e.inert')
  page.get_by_role('button',name='Finanzas',exact=True).click()
  assert page.locator('#desktop-primary').is_visible() and page.locator('#desktop-finance-nav').count()==0
  assert page.evaluate('calls.pop()')==['draft','informes',None]
  assert page.evaluate('state.view')=='proyecto'
  assert page.get_by_role('textbox',name='Borrador ficticio').input_value()=='Cambios sin guardar'
  assert page.evaluate('document.querySelector("#view input")===originalDraft')
  page.get_by_role('button',name='Comprimir menú lateral',exact=True).click()
  page.get_by_role('button',name='Desplegar menú lateral',exact=True).click()
  settle_header(page)
  assert page.locator('#desktop-primary').is_visible(),'Finance must keep the general navigation'
  page.evaluate('dirty=false')
  page.get_by_role('button',name='Finanzas',exact=True).click()
  assert page.evaluate('state.view')=='informes'
  assert page.locator('.desktop-finance').evaluate('(e)=>e.classList.contains("is-current")')
  page.evaluate("go('proyecto',1)")
  page.get_by_role('textbox',name='Borrador ficticio').fill('Cambios sin guardar')
  # Compact state and the original unsaved editor survive removal/rebuild at tablet width.
  page.get_by_role('button',name='Comprimir menú lateral',exact=True).click()
  page.set_viewport_size({'width':1024,'height':1000});page.wait_for_function("!document.querySelector('#desktop-header')")
  assert page.get_by_role('textbox',name='Borrador ficticio').input_value()=='Cambios sin guardar'
  page.set_viewport_size({'width':width,'height':1000});page.wait_for_function("!!document.querySelector('#desktop-header')")
  assert page.locator('#desktop-navigation').is_visible()
  page.get_by_role('button',name='Desplegar menú lateral',exact=True).press('Space')
  settle_header(page)
  assert page.locator('#desktop-navigation').is_visible()
  # Reversing during the actual transition must not leave the navigation clipped or hidden.
  page.evaluate("() => {document.querySelector('.desktop-toggle').click();return new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>{document.querySelector('.desktop-toggle').click();resolve();})));}")
  settle_header(page)
  assert page.locator('#desktop-navigation').is_visible() and not page.locator('#desktop-navigation').evaluate('(e)=>e.inert')
  page.emulate_media(reduced_motion='reduce')
  page.get_by_role('button',name='Comprimir menú lateral',exact=True).click()
  assert page.locator('#desktop-navigation').is_visible()
  assert page.locator('.desktop-nav-clip').evaluate('(e)=>e.getAnimations().length')==0
  page.get_by_role('button',name='Desplegar menú lateral',exact=True).click()
  assert page.locator('#desktop-navigation').is_visible()
  page.emulate_media(reduced_motion='no-preference')
  page.evaluate('dirty=true')
  page.locator('#desktop-header [data-desktop-view=workspace]').click()
  assert page.evaluate('state.view')=='proyecto'
  assert page.get_by_role('textbox',name='Borrador ficticio').input_value()=='Cambios sin guardar'
  assert page.evaluate('calls.pop()')==['draft','workspace',None]
  page.evaluate('dirty=false')
  for view in page.locator('#desktop-header [data-desktop-view]').evaluate_all('(bs)=>bs.map(b=>b.dataset.desktopView)'):
   reveal_route(page,view).click()
   assert page.evaluate('state.view')==view,view
  # The account menu follows the ReUI account anatomy and keeps the existing handlers.
  page.locator('.desktop-profile>summary').click();page.get_by_role('button',name='Perfil',exact=True).click();assert page.evaluate('calls.pop()')==['profile']
  page.locator('.desktop-profile>summary').click();page.get_by_role('button',name='Facturación',exact=True).click();assert page.evaluate('calls.pop()')==['settings','facturacion']
  page.evaluate("go('proyecto',1)")
  page.locator('.desktop-profile>summary').click();page.locator('.desktop-account-menu').get_by_role('button',name='Notificaciones',exact=True).click();assert page.evaluate('calls.pop()')==['settings','notificaciones']
  page.evaluate("go('proyecto',1)")
  page.locator('.desktop-profile>summary').click();page.get_by_role('button',name='Cerrar sesión',exact=True).click();assert page.evaluate('calls.pop()')==['logout']
  page.evaluate("go('proyecto',1)")
  products.click();assert page.evaluate('state.view')=='biblioteca'
  services.click();assert page.evaluate('state.view')=='catalogo'
  page.evaluate("go('proyecto',1)")
  page.evaluate("_accessRole='colaborador';render()")
  assert page.locator('#desktop-header [data-desktop-view=contabilidad]').is_hidden()
  assert page.locator('.desktop-finance').is_hidden()
  assert page.locator('#project-tab-fin').count()==0
  assert page.locator('#project-tab-utilidades').count()==0
  assert page.locator('#project-tab-conversaciones').count()==0
  assert page.locator('.desktop-profile [data-desktop-view]').count()==0
  page.evaluate("_accessRole='miembro';state.myRole='miembro';render()")
  page.get_by_role('button',name='Finanzas',exact=True).click()
  assert page.evaluate('state.view')=='presupuestos','Finance must open the first authorized section'
  assert page.locator('#desktop-finance-nav').count()==0
  page.evaluate("_accessRole='colaborador';render()")
  assert page.locator('#desktop-primary').is_visible(),'Revoked section must return to the primary menu'
  for role in ['gestoria','cliente','contratista']:
   page.evaluate('(role)=>{_accessRole=role;render()}',role)
   assert page.locator('#desktop-header').count()==0
  page.evaluate("_accessRole='admin';_accessLoading=true;render()")
  assert page.locator('#desktop-header').count()==0
  page.evaluate("_accessLoading=false;render()")
  page.evaluate("_accessRole='admin';state.myRole='admin';state.projTab='archivos';render()")
  if len(sys.argv)>1:page.screenshot(path=str(Path(sys.argv[1])/f'desktop-shell-light-{width}.png'),full_page=True)
  page.evaluate("document.body.classList.add('dark')")
  assert page.locator('#desktop-header .desktop-brand-symbol [data-theme=dark]').is_visible()
  assert page.locator('#desktop-header .desktop-brand-symbol [data-theme=light]').is_hidden()
  symbol=page.locator('#desktop-header .desktop-brand-symbol')
  assert symbol.is_visible()
  assert symbol.locator('[data-theme=dark]').get_attribute('src')=='/brand/moderno_app_simbolo_blanco.svg?v=36747'
  assert symbol.evaluate('(el)=>getComputedStyle(el).filter')=='none'
  # Check accessible header bounds and the project content remains above the dock.
  assert page.locator('.desktop-profile').bounding_box()['x']+page.locator('.desktop-profile').bounding_box()['width']<=width
  assert page.locator('.desktop-nav').bounding_box()['y']>=page.locator('.desktop-brand').bounding_box()['y']+page.locator('.desktop-brand').bounding_box()['height']
  if len(sys.argv)>1:page.screenshot(path=str(Path(sys.argv[1])/f'desktop-shell-{width}.png'),full_page=True)
  # Short windows keep every icon reachable and open the product menu inside the viewport.
  for height in [500,400]:
   page.set_viewport_size({'width':width,'height':height})
   page.wait_for_function('Math.abs(document.querySelector(".desktop-row").getBoundingClientRect().height-innerHeight)<0.5&&!document.querySelector(".desktop-row").getAnimations().some(a=>a.playState==="running")')
   last=page.locator('#desktop-primary>[data-desktop-view=catalogo]')
   last.scroll_into_view_if_needed()
   box=last.bounding_box();rail=page.locator('.desktop-row').bounding_box();toggle=page.locator('.desktop-toggle').bounding_box()
   assert abs(rail['height']-height)<0.5,(rail,height)
   assert box['y']>=0 and box['y']+box['height']<=height,(box,height)
   assert toggle['y']+toggle['height']<=height,(toggle,height)
   for control in page.locator('.desktop-nav .desktop-icon-only:visible').all():
    # Scrollable side rail: controls outside the clipping area must remain reachable.
    control.scroll_into_view_if_needed()
    rect=control.bounding_box()
    assert rect['y']>=0 and rect['y']+rect['height']<=height+1 and rect['height']>=24,(rect,height)
   if len(sys.argv)>1:page.screenshot(path=str(Path(sys.argv[1])/f'desktop-shell-short-{width}-{height}.png'),full_page=True)
   page.locator('.desktop-profile>summary').click()
   box=page.locator('.desktop-profile>.desktop-menu').bounding_box()
   assert box['y']>=0 and box['y']+box['height']<=height-12,(box,height)
   page.locator('.desktop-profile>summary').press('Escape')
  page.set_viewport_size({'width':width,'height':1000})
  page.evaluate('ModernoDesktopShell.setEnabled(false)')
  assert page.locator('#desktop-header').count()==0
  assert page.locator('aside.sidebar .sb-head').count()==1
  assert page.evaluate("originalBell.parentElement.classList.contains('topbar')&&originalBell.innerHTML===originalBellHTML&&originalBell.getAttribute('aria-label')===originalBellLabel")
  assert page.evaluate("originalNodes.every(n=>n.isConnected)")
  assert page.evaluate("JSON.stringify({projects:state.projects,invoices:state.invoices,quotes:state.quotes,entries:state.entries,history:state.history})===baseline")
  assert not errors,errors
  print(width,'PASS: all original routes/tabs, keyboard, role filtering, drafts, original logo nodes and rollback; records unchanged')
  page.close()
 browser.close()
