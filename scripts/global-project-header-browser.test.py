"""Real project tabs against the official isolated server, with fictitious data and no backend."""
from pathlib import Path
import os,socket,subprocess,time,urllib.request,sys
from playwright.sync_api import sync_playwright,expect
repo=Path(__file__).resolve().parents[1]
output=Path(sys.argv[1]) if len(sys.argv)>1 else None
if output:output.mkdir(parents=True,exist_ok=True)
with socket.socket() as sock:sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
origin=f'http://127.0.0.1:{port}'
server=subprocess.Popen(['node','scripts/dev-server.mjs'],cwd=repo,env=dict(os.environ,PORT=str(port),SUPABASE_URL='https://chsilowzrtumbcofspwv.supabase.co',SUPABASE_ANON_KEY='sb_publishable_offline_fixture_only_no_credentials_49'),stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
opener=urllib.request.build_opener(urllib.request.ProxyHandler({}))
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
  for width in [1440,1100,900,390]:
   page=browser.new_page(viewport={'width':width,'height':1000},locale='es-ES');errors=[];writes=[];external=[]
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
    state.projects=[9001,9002].map((id,i)=>({...structuredClone(template),id,num:'PR-'+id,name:i?'Proyecto ficticio con un nombre largo para comprobar las pestañas':'Proyecto de ejemplo',client:i?'Cliente Álvaro ficticio':'Cliente ficticio',tpl:false,brand:'cm',tags:['Ejemplo'],tasks:[],files:[{name:'Plano de ejemplo.png',data:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII='}],pres:[{id:id+200,name:'Lámina ficticia',visible:false,orient:'h',foot:{on:false,pos:'auto',logo:true,proj:true,date:true,num:true,txt:'',logoImg:null},pages:[{name:'Página ficticia',els:[]}],comments:[]}],notes:'Nota ficticia conservada',rooms:[{id:id+100,kind:'estancia',name:'Estancia ficticia',sections:[{id:'section-'+id,name:'General',items:[]}]}],links:{drive:'',rayon:''}}));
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
    expect(page.get_by_role('navigation',name='Menú principal',exact=True)).to_be_visible()
    expect(page.locator('[data-slot=sidebar-gap]')).to_have_css('width','260px')

   office={'informes':['Oficina','Finanzas'],
           'facturas':['Oficina','Finanzas','Ventas'],'contabilidad':['Oficina','Finanzas','Gastos'],
           'presupuestos':['Oficina','Finanzas','Presupuestos'],'prevision':['Oficina','Finanzas','Previsión'],
           'biblioteca':['Oficina','Productos'],'catalogo':['Oficina','Servicios']}
   routes=['home','proyectos','workspace','agenda','calendario','mail','plantillas','tutoriales','soporte','utilidades',
           'automatizaciones','integraciones','plugins','ajustes','admin',*office]
   for view in routes:
    if not page.evaluate('view=>canView(view)',view):continue
    page.evaluate('view=>go(view)',view)
    if view=='integraciones':
     page.wait_for_function("state.view==='ajustes'&&SettingsUI.currentSection()==='integraciones'")
     expect(page).to_have_url(origin+'/es/ajustes/integraciones')
     integrations=page.locator('[data-integrations-center]')
     expect(integrations.get_by_role('heading',name='Integraciones',exact=True)).to_be_visible()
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

   page.evaluate("go('facturas')")
   expect(route.get_by_role('link',name='Finanzas',exact=True)).to_have_attribute('href','/es/informes')
   route.get_by_role('link',name='Finanzas',exact=True).click()
   page.wait_for_function("state.view==='informes'")
   expect(trail).to_have_text(['Oficina','Finanzas'])
   expect(route.get_by_role('link',name='Oficina',exact=True)).to_have_count(0)
   page.evaluate("go('oficina')")
   page.wait_for_function("state.view==='agenda'")
   expect(page.locator('[data-agenda-grid]').get_by_role('table')).to_be_visible()
   expect(route).to_have_count(0)
   page.evaluate("document.body.classList.add('dark');go('facturas')")
   expect(trail).to_have_text(['Oficina','Finanzas','Ventas'])
   expect(route.get_by_role('link',name='Finanzas',exact=True)).to_be_visible()
   page.mouse.move(0,0)
   assert route.evaluate("""nav=>{
    const current=nav.querySelector('[aria-current=page]'), link=nav.querySelector('a');
    return getComputedStyle(current).color!==getComputedStyle(link).color;
   }""")
   page.evaluate("document.body.classList.remove('dark')")

   page.evaluate("ESTUDIO_ID='oficina-ficticia';go('documentos')")
   expect(trail).to_have_text(['Oficina','Documentos'])
   expect(route.locator('[aria-current=page]')).to_have_text('Documentos')
   expect(route.get_by_role('link',name='Oficina',exact=True)).to_have_count(0)
   page.evaluate('ESTUDIO_ID=null')

   page.evaluate("ModernoPageBreadcrumbs.openGenerator('presupuestos')")
   expect(trail).to_have_text(['Oficina','Finanzas','Presupuestos','Nuevo presupuesto'])
   route.get_by_role('link',name='Presupuestos',exact=True).click()
   expect(trail).to_have_text(['Oficina','Finanzas','Presupuestos'])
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
   assert page.evaluate('records()===baseline')
   assert not writes,writes
   assert not errors,errors
   print(width,'PASS Office hierarchy, compact header, project context, guard and fallback',flush=True)
   page.close()
  browser.close()
finally:server.terminate();server.wait(timeout=5)
