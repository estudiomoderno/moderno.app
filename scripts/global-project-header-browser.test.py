"""Real project tabs against the official isolated server, with fictitious data and no backend."""
from pathlib import Path
import os,re,socket,subprocess,time,urllib.request,sys
from playwright.sync_api import sync_playwright,expect
repo=Path(__file__).resolve().parents[1]
output=Path(sys.argv[1]) if len(sys.argv)>1 else None
if output:output.mkdir(parents=True,exist_ok=True)
with socket.socket() as sock:sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
origin=f'http://127.0.0.1:{port}'
server=subprocess.Popen(['node','scripts/dev-server.mjs'],cwd=repo,env=dict(os.environ,PORT=str(port),SUPABASE_URL='https://chsilowzrtumbcofspwv.supabase.co',SUPABASE_ANON_KEY='sb_publishable_offline_fixture_only_no_credentials_49'),stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
opener=urllib.request.build_opener(urllib.request.ProxyHandler({}))

def expect_manrope(element, size=None):
 expect(element).to_have_css('font-family',re.compile(r'^"?Moderno Manrope"?(,|$)'))
 if size:expect(element).to_have_css('font-size',size)

def check_local_font(page, tab):
 expect(page.locator('html')).to_have_css('font-size','16px')
 expect_manrope(page.locator('body'),'13px')
 expect_manrope(tab.locator('.truncate'),'12px')
 page.wait_for_function("""()=>{
  const face=[...document.fonts].some(font=>font.family.replaceAll('"','')==='Moderno Manrope'&&font.status==='loaded');
  const file=performance.getEntriesByType('resource').some(resource=>{
   const url=new URL(resource.name);
   return url.origin===location.origin&&url.pathname==='/brand/reui/manrope-variable.woff2';
  });
  return face&&file&&document.fonts.check('13px "Moderno Manrope"','Proyecto de ejemplo');
 }""")

def check_tab_alignment(bar):
 for tab in bar.get_by_role('tab').all():
  expect(tab).to_have_css('box-shadow','none')
  expect(tab).to_have_css('border-width','0px')
 geometry=bar.evaluate("""async bar=>{
  await document.fonts.ready;
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  const header=bar.closest('header'), bounds=header.getBoundingClientRect();
  const separator=header.querySelector('.pw-bar-separator');
  // The index reserves the same 1px as the project's separator.
  const bottom=separator?.getBoundingClientRect().top??bounds.bottom-1;
  const root=bar.querySelector('.pw-window-host').shadowRoot;
  const home=root.querySelector('[data-home]'), add=root.querySelector('.pw-add');
  await Promise.allSettled(home.getAnimations().filter(a=>a instanceof CSSTransition).map(a=>a.finished));
  const tabs=[...root.querySelectorAll('[role=tab][data-project]')];
  const rect=home.getBoundingClientRect(), center=rect.top+rect.height/2;
  const middle=element=>{
   const bounds=element.getBoundingClientRect();
   return bounds.top+bounds.height/2;
  };
  const items=[['home-icon',home.querySelector('.pw-home-icon')],['add',add],['add-icon',add.querySelector('svg')],
    ...tabs.flatMap(tab=>{
     const close=tab.nextElementSibling;
     return [['tab',tab],['title',tab.querySelector('.truncate')],['indicator',tab.querySelector('[aria-hidden]')],
       ['close',close],['close-icon',close?.querySelector('svg')]]
        .map(([name,node])=>[`${tab.dataset.project}-${name}`,node]);
    })];
  const alignment=Object.fromEntries(items.map(([name,node])=>[name,node?middle(node)-center:null]));
  const viewport=root.querySelector('.pw-tabs');
  const scrollport=viewport.getBoundingClientRect();
  const active=tabs.find(tab=>tab.getAttribute('aria-selected')==='true')?.getBoundingClientRect();
  const frame=header.closest('[data-reui-workspace-frame]');
  const frameStyle=getComputedStyle(frame);
  return {header:bounds.height, home:[rect.width,rect.height], add:add.getBoundingClientRect().height,
    frame:[frameStyle.borderWidth,frameStyle.borderRadius,frameStyle.boxShadow],
    position:[bounds.left,bounds.top,bounds.right,rect.left,rect.top,scrollport.left,scrollport.right,add.getBoundingClientRect().left],
    tabHeights:tabs.map(tab=>tab.getBoundingClientRect().height), alignment,
    margins:[rect.top-bounds.top,bottom-rect.bottom],
    scroll:{viewport:[scrollport.left,scrollport.right],selected:active?[active.left,active.right]:null,left:viewport.scrollLeft},
    selectedVisible:!active||(active.left>=scrollport.left-.5&&active.right<=scrollport.right+.5)};
 }""")
 assert geometry['header']==48 and geometry['home']==[32,32] and geometry['add']==32,geometry
 assert all(height==32 for height in geometry['tabHeights']),geometry
 assert all(offset is not None and abs(offset)<=.5 for offset in geometry['alignment'].values()),geometry
 assert min(geometry['margins'])>0 and abs(geometry['margins'][0]-geometry['margins'][1])<=.5,geometry
 assert geometry['selectedVisible'],geometry
 assert geometry['frame']==['0px','0px','none'],geometry
 return geometry['position']

def check_project_tabs(page,bar):
 page.evaluate('projectOpen(9002)')
 first=bar.locator('[role=tab][data-project="9001"]')
 second=bar.locator('[role=tab][data-project="9002"]')
 home=bar.get_by_role('tab',name='Inicio',exact=True)
 expect(second).to_have_attribute('aria-selected','true')
 image=home.locator('.pw-home-icon img')
 expect(image).to_have_attribute('src','/brand/project-window-icons/house.svg')
 assert image.evaluate("""async image=>{
  await image.decode();
  const {width,height}=image.getBoundingClientRect();
  return image.naturalWidth>0&&width===16&&height===16;
 }""")
 page.mouse.move(0,page.viewport_size['height']-1)
 for dark in (False,True):
  page.evaluate("dark=>document.body.classList.toggle('dark',dark)",dark)
  page.wait_for_function("dark=>document.querySelector('.pw-window-host').classList.contains('dark')===dark",arg=dark)
  check_local_font(page,second)
  position=check_tab_alignment(bar)
  if dark:assert position==project_position
  else:project_position=position
  for tab,tone in [(first,'rgb(242, 198, 167)'),(second,'rgb(183, 210, 189)')]:
   expect_manrope(tab.locator('.truncate'),'12px')
   indicator=tab.locator('span[aria-hidden=true]')
   expect(indicator).to_have_css('background-color',tone)
   expect(indicator).to_have_css('width','12px')
   expect(indicator).to_have_css('height','12px')
  if dark:
   assert first.evaluate("e=>getComputedStyle(e).backgroundColor")!=second.evaluate("e=>getComputedStyle(e).backgroundColor")
   expect(second).to_have_css('color','rgb(243, 243, 246)')
   expect(home.locator('.pw-home-icon')).to_have_css('mask-image',re.compile(r'/house\.svg'))
   expect(image).to_have_css('opacity','0')
  else:
   expect(first).to_have_css('background-color','rgb(244, 244, 244)')
   expect(first).to_have_css('color','rgb(204, 204, 204)')
   expect(second).to_have_css('background-color','rgb(236, 236, 236)')
   expect(second).to_have_css('color','rgb(0, 0, 0)')
   expect(home).to_have_css('background-color','rgb(244, 244, 244)')
   expect(home.locator('.pw-home-icon')).to_have_css('mask-image','none')
   expect(image).to_have_css('opacity','1')
 page.evaluate("document.body.classList.remove('dark')")
 home.click()
 expect(home).to_have_attribute('aria-selected','true')
 page.mouse.move(0,page.viewport_size['height']-1)
 expect(home).to_have_css('background-color','rgb(236, 236, 236)')
 expect(second).to_have_css('background-color','rgb(244, 244, 244)')
 expect(second).to_have_css('color','rgb(204, 204, 204)')
 expect(bar.locator('[role=tab][data-project]')).to_have_count(2)
 assert check_tab_alignment(bar)==project_position
 home.press('ArrowRight')
 expect(first).to_have_attribute('aria-selected','true')
 page.mouse.move(0,page.viewport_size['height']-1)
 expect(first).to_have_css('background-color','rgb(236, 236, 236)')
 expect(first).to_have_css('color','rgb(0, 0, 0)')
 expect(second).to_have_css('background-color','rgb(244, 244, 244)')
 expect(home).to_have_css('background-color','rgb(244, 244, 244)')
 assert check_tab_alignment(bar)==project_position
 page.evaluate("projTab('planos');ModernoProjectWorkspace.close(9002)")
 expect(bar.locator('[role=tab][data-project]')).to_have_count(1)

try:
 for attempt in range(100):
  try:
   with opener.open(origin,timeout=1) as response:html=response.read().decode()
   assert 'https://chsilowzrtumbcofspwv.supabase.co' in html and 'const LS_KEY="moderno_pruebas_chsilowzrtumbcofspwv";' in html
   break
  except OSError:time.sleep(.05)
 else:raise AssertionError('Official isolated server did not start')
 with sync_playwright() as p:
  browser=p.chromium.launch(executable_path='/usr/bin/chromium' if Path('/usr/bin/chromium').exists() else None,headless=True,args=['--no-sandbox'])
  for width,height in [(1440,900),(1100,900),(900,900),(768,1024),(390,844)]:
   page=browser.new_page(viewport={'width':width,'height':height},locale='es-ES');errors=[];writes=[];external=[]
   page.on('pageerror',lambda e:errors.append(str(e)))
   def route(r):
    if not r.request.url.startswith(origin+'/'):external.append(r.request.url);r.abort();return
    if r.request.method not in ['GET','HEAD']:writes.append(r.request.method);r.abort();return
    r.continue_()
   page.route('**/*',route);page.goto(origin,wait_until='networkidle');page.wait_for_function('!!window.ModernoProjectWorkspace')
   expect(page).to_have_title('Moderno App')
   page.evaluate("""()=>{
    if(sb!==null)throw Error('Backend must be disabled');
    state.sessionUser={name:'Persona ficticia',mail:'persona@example.invalid',id:'fictional-user'};state.onboarded=true;state.myRole='admin';_accessRole='admin';_accessLoading=false;
    state.account.name='Estudio ficticio';state.account.apiToken='';state.account.billContacts=[];BRAND.cm.name='Estudio ficticio';state.brandFilter='all';
    const template=structuredClone(state.projects[0]);
    state.projects=[9001,9002].map((id,i)=>({...structuredClone(template),id,num:'PR-'+id,name:i?'Proyecto ficticio con un nombre largo para comprobar las pestañas':'Proyecto de ejemplo',client:i?'Cliente Álvaro ficticio':'Cliente ficticio',tpl:false,brand:'cm',color:i?'#B7D2BD':'#F2C6A7',icon:'',tags:['Ejemplo'],tasks:[],files:[{name:'Plano de ejemplo.png',data:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII='}],pres:[{id:id+200,name:'Lámina ficticia',visible:false,orient:'h',foot:{on:false,pos:'auto',logo:true,proj:true,date:true,num:true,txt:'',logoImg:null},pages:[{name:'Página ficticia',els:[]}],comments:[]}],notes:'Nota ficticia conservada',rooms:[{id:id+100,kind:'estancia',name:'Estancia ficticia',sections:[{id:'section-'+id,name:'General',items:[]}]}],links:{drive:'',rayon:''}}));
    state.clients=[{name:'Cliente ficticio',type:'Cliente',brand:'cm',num:'Cliente - 1',email:'cliente@example.invalid'},{name:'Cliente Álvaro ficticio',type:'Cliente',brand:'cm',num:'Cliente - 2',email:'alvaro@example.invalid'}];state.users=[{name:'Persona ficticia',email:'persona@example.invalid',role:'Administrador'}];
    state.entries=[];state.invoices=[];state.quotes=[];state.library=[];state.catalog=[];state.docs=[];state.notifs=[];
    applySessionUI();drawBrandSwitch();showLogin(false);
    go('proyectos');
    if(window.matchMedia('(min-width:1100px)').matches&&!document.querySelector('#project-window-bar'))throw Error('Home must exist before opening a project');
    for(const id of [9001,9002]){go('proyecto',id);for(const section of ['proyecto','planos','tareas','listas','fin','archivos','cliente','utilidades'])projTab(section);}
    go('proyecto',9001);projTab('planos');ModernoProjectWorkspace.close(9002);
    window.records=()=>JSON.stringify({projects:state.projects,clients:state.clients,entries:state.entries,invoices:state.invoices,quotes:state.quotes});window.baseline=records();
   }""")
   assert page.evaluate('sb===null')
   header=page.locator('#desktop-header')
   expect(page).to_have_title('Moderno App')
   route=header.get_by_role('navigation',name='Ruta de Oficina',exact=True)
   trail=route.locator('[data-slot=breadcrumb-item]')
   bar=header.locator('#project-window-bar')
   tabs=bar.locator('[role=tab][data-project]')
   tools=page.get_by_role('tablist',name='Herramientas del proyecto',exact=True)
   expect(tabs).to_have_count(1)
   expect(header.locator('[data-slot=breadcrumb]')).to_have_count(0)
   expect(page.locator('#view .crumbs')).to_have_count(0)
   expect(tools).to_be_visible()
   if width>=768:
    main_menu=page.get_by_role('navigation',name='Menú principal',exact=True)
    expect(main_menu).to_be_visible()
    expect_manrope(main_menu.get_by_role('button',name='Oficina',exact=True),'12px')
    expect(page.locator('[data-slot=sidebar-gap]')).to_have_css('width','260px')
   check_project_tabs(page,bar)

   office={'biblioteca':['Oficina','Productos'],'catalogo':['Oficina','Servicios']}
   routes=['home','proyectos','workspace','agenda','calendario','mail','plantillas','tutoriales','soporte','utilidades',
           'automatizaciones','integraciones','plugins','ajustes','admin','informes','facturas','contabilidad',
           'presupuestos','prevision',*office]
   for view in routes:
    if not page.evaluate('view=>canView(view)',view):continue
    page.evaluate('view=>go(view)',view)
    if view=='integraciones':
     page.wait_for_function("state.view==='ajustes'&&SettingsUI.currentSection()==='integraciones'")
     expect(page).to_have_url(origin+'/es/ajustes/integraciones')
     integrations=page.locator('[data-integrations-center]')
     title=integrations.get_by_role('heading',name='Integraciones',exact=True)
     expect(title).to_be_visible()
     expect_manrope(title)
     assert title.evaluate('e=>parseFloat(getComputedStyle(e).fontSize)')>13
     expect(integrations.locator('[data-integration]')).to_have_count(18)
    else:page.wait_for_function('view=>state.view===view',arg=view)
    expect(page).to_have_title('Moderno App')
    if view in office:
     expect(trail).to_have_text(office[view])
     expect(route.locator('[aria-current=page]')).to_have_text(office[view][-1])
    else:
     expect(header.locator('[data-slot=breadcrumb]')).to_have_count(0)
     if width>=768 and view!='proyectos':expect(header).to_be_hidden()
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),view
    expect(bar).to_have_count(1 if view=='proyectos' else 0)

   page.evaluate("go('oficina')")
   page.wait_for_function("state.view==='agenda'")
   agenda=page.locator('[data-agenda-grid]')
   expect(agenda.get_by_role('table')).to_be_visible()
   title=agenda.get_by_role('heading',name='Agenda',exact=True)
   expect_manrope(title)
   expect(route).to_have_count(0)
   page.evaluate("document.body.classList.add('dark');go('facturas')")
   expect(route).to_have_count(0)
   finance_tabs=page.get_by_role('tablist',name='Secciones de Finanzas',exact=True)
   expect(finance_tabs.get_by_role('tab',selected=True)).to_have_text('Ventas')
   page.evaluate("document.body.classList.remove('dark')")

   page.evaluate("ESTUDIO_ID='oficina-ficticia';go('documentos')")
   expect(trail).to_have_text(['Oficina','Documentos'])
   expect(route.locator('[aria-current=page]')).to_have_text('Documentos')
   expect(route.get_by_role('link',name='Oficina',exact=True)).to_have_count(0)
   page.evaluate('ESTUDIO_ID=null')

   page.evaluate("ModernoPageBreadcrumbs.openGenerator('presupuestos')")
   expect(route).to_have_count(0)
   finance_tabs.get_by_role('tab',name='Presupuestos',exact=True).click()
   expect(finance_tabs.get_by_role('tab',selected=True)).to_have_text('Presupuestos')
   expect(page.locator('.finance-document-editor')).to_have_count(0)

   page.evaluate("presOpen(9001,9201,false)")
   page.wait_for_function("state.view==='presedit'")
   expect(header.locator('[data-slot=breadcrumb]')).to_have_count(0)
   expect(bar).to_have_count(0)
   page.evaluate("go('proyectos');projectOpen(9001)")
   expect(bar.get_by_role('tab',selected=True)).to_have_attribute('data-project','9001')
   page.evaluate("projectOpen(9002);projTab('tareas');openRoom(9001,9101)")
   expect(tabs).to_have_count(2)
   expect(bar.get_by_role('tab',selected=True)).to_have_attribute('data-project','9001')
   expect(header.locator('[data-slot=breadcrumb]')).to_have_count(0)

   page.evaluate('roomMenu(9001,9101)')
   page.locator('#rmName').fill('Borrador ficticio')
   bar.get_by_role('tab',name='PR-9002 Proyecto ficticio con un nombre largo para comprobar las pestañas').dispatch_event('click')
   expect(page.locator('#rmName')).to_have_value('Borrador ficticio')
   assert page.evaluate("state.view==='estancia'&&state.currentProject===9001")
   page.evaluate('closeModal();go("proyectos")')
   expect(tabs).to_have_count(2)
   bar.get_by_role('tab',name='PR-9001 Proyecto de ejemplo').click()
   assert page.evaluate("state.view==='estancia'&&state.currentRoom===9101")
   page.evaluate("ModernoProjectWorkspace.setEnabled(false);window.savedProfileComponent=ModernoProfileComponent;ModernoProfileComponent={...savedProfileComponent,mountProjectWindows:null};ModernoProjectWorkspace.setEnabled(true);go('proyectos')")
   expect(bar).to_be_visible()
   bar.get_by_role('button',name='Nuevo proyecto',exact=True).click()
   expect(page.locator('[data-project-form=create]')).to_be_visible()
   page.locator('[data-project-form=create]').get_by_role('button',name='Cancelar').click()
   page.evaluate('projectOpen(9002)')
   assert page.evaluate("state.view==='proyecto'&&state.currentProject===9002")
   page.evaluate("ModernoProfileComponent=savedProfileComponent;_accessLoading=true;render()")
   expect(bar).to_have_count(0)
   page.evaluate("_accessLoading=false;_accessRole='colaborador';state.myRole='colaborador';go('proyectos')")
   expect(bar).to_be_visible()
   expect(tabs).to_have_count(0)
   expect(bar.get_by_role('tab',name='Inicio',exact=True)).to_have_count(0)
   assert page.evaluate('records()===baseline')
   assert not writes,writes
   assert not errors,errors
   print(width,'PASS Office hierarchy, centered project tabs, local Manrope, project context, guard and fallback',flush=True)
   page.close()
  browser.close()
finally:server.terminate();server.wait(timeout=5)
