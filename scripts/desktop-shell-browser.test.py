"""Exercise the licensed layout in the actual app with synthetic records."""
from pathlib import Path
import os,socket,subprocess,time,urllib.request
from playwright.sync_api import sync_playwright,expect

repo=Path(__file__).resolve().parents[1]
with socket.socket() as sock:
 sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
origin=f'http://127.0.0.1:{port}'
environment=dict(os.environ,PORT=str(port),SUPABASE_URL='https://ui-fixture.supabase.co',SUPABASE_ANON_KEY='sb_publishable_offline_fixture_only_no_credentials_49')
server=subprocess.Popen(['node','scripts/dev-server.mjs'],cwd=repo,env=environment,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
opener=urllib.request.build_opener(urllib.request.ProxyHandler({}))
try:
 for attempt in range(100):
  try:
   with opener.open(origin,timeout=1) as response:html=response.read().decode()
   assert 'https://ui-fixture.supabase.co' in html and 'const LS_KEY="moderno_pruebas_ui-fixture";' in html
   assert 'const SUPABASE_URL = "https://auth.moderno.app";' not in html
   break
  except OSError:time.sleep(.05)
 else:raise AssertionError('Official isolated server did not start')
 with sync_playwright() as p:
  browser=p.chromium.launch(executable_path='/usr/bin/chromium' if Path('/usr/bin/chromium').exists() else None,headless=True,args=['--no-sandbox'])
  for width in [1440,900,768,767,390]:
   page=browser.new_page(viewport={'width':width,'height':844 if width==390 else 1000});errors=[];writes=[];external=[]
   page.on('pageerror',lambda e:errors.append(str(e)))
   def route(r):
    if not r.request.url.startswith(origin+'/'):
     external.append(r.request.url);r.abort();return
    if r.request.method not in ['GET','HEAD']:
     writes.append(r.request.method);r.abort();return
    r.continue_()
   page.route('**/*',route)
   page.goto(origin,wait_until='networkidle');page.wait_for_function('!!window.ModernoDesktopShell')
   page.evaluate("""()=>{
    if(sb!==null)throw Error('Backend must be disabled');
    state.sessionUser={name:'Persona ficticia',mail:'persona@example.invalid',prov:'email'};
    state.onboarded=true;state.myRole='admin';_accessRole='admin';_accessLoading=false;
    state.account.name='Estudio ficticio';state.account.apiToken='';state.account.billContacts=[];
    BRAND.cm.name='Espacio ficticio';
    const project=structuredClone(state.projects[0]);
    Object.assign(project,{id:9001,num:'PR-9001',name:'Proyecto ficticio',tpl:false,client:'Cliente ficticio',brand:'cm',files:[{id:'text-original',name:'Contrato ficticio.txt',body:'Texto ficticio'},{id:'plan-original',cat:'plano',name:'Plano ficticio.pdf',data:'data:application/pdf;base64,ZmljdGl0aW91cw=='},{id:'image-original',cat:'plano',name:'Imagen ficticia.png',data:'data:image/png;base64,ZmljdGl0aW91cw=='},'Archivo histórico.txt'],notes:'Nota histórica ficticia',rooms:[{id:8001,kind:'estancia',name:'Estancia ficticia',sections:[{id:'section-fixture',name:'General',items:[]}]}],tasks:[{id:'task-fixture',title:'Tarea ficticia',type:'Diseño',col:'pend',who:['Persona ficticia'],amount:null,acc:false,subs:[],comments:[],files:[]}],links:{drive:'',rayon:''}});
    state.projects=[project,...[9002,9003,9004,9005].map(id=>({...structuredClone(project),id,num:'PR-'+id,name:'Proyecto '+id}))];
    for(const id of [9005,9003,9004,9002,9001])homeRemember(id);
    state.clients=[{name:'Cliente ficticio',type:'Cliente',brand:'cm',email:'cliente@example.invalid'},{name:'Persona ficticia',type:'Team',brand:'cm',email:'persona@example.invalid'}];
    state.users=[{name:'Persona ficticia',email:'persona@example.invalid',role:'Administrador'}];
    state.entries=[];state.invoices=[];state.quotes=[];state.library=[];state.catalog=[];state.docs=[];state.notifs=[{txt:'Aviso ficticio',when:'Hoy',read:false}];
    window.originalMain=document.querySelector('.main');
    applySessionUI();drawBrandSwitch();showLogin(false);routeParse();go(state.view);
   }""")
   header=page.locator('#desktop-header')
   expect(header.get_by_role('heading',name='Secretario')).to_be_visible()
   expect(page.locator('#view')).to_be_empty()
   assert page.url==origin+'/es/'
   drawer=page.get_by_role('dialog',name='Navegación')
   if width<768:page.get_by_role('button',name='Abrir menú').click()
   menu=(drawer if width<768 else page.locator('#moderno-reui-shell')).locator('[data-slot=sidebar]:not([aria-hidden=true] *)')
   expect(menu.get_by_role('button',name='Secretario')).to_have_attribute('aria-current','page')
   lines=menu.locator('[data-slot=sidebar-group-label],button').evaluate_all("(nodes)=>nodes.map(e=>e.getAttribute('aria-label')||e.textContent.trim())")
   assert lines==[
    'Notificaciones (1)','Cerrar menú' if width<768 else 'Comprimir menú lateral','Secretario',
    'Workspace','Tareas','Calendario','Proyectos','Buscar proyecto','Recientes',
    'Proyecto ficticio','Proyecto 9002','Proyecto 9004','Proyecto 9003',
    'Oficina','Agenda','Finanzas','Mail','Productos','Servicios',
    'Plantillas','Tutoriales','Documentación','Soporte','Perfil',
   ],lines
   first_row=menu.locator('[data-slot=sidebar-header]')
   assert first_row.locator('img[src*="moderno_app_simbolo_negro.svg"]:visible').count()==1
   assert 'Moderno.app' not in first_row.inner_text()
   expect(menu.locator('[data-slot=sidebar-separator]')).to_have_count(0)
   menu.get_by_role('button',name='Notificaciones (1)').click()
   expect(page.locator('#modalBox')).to_contain_text('Aviso ficticio')
   page.get_by_role('button',name='Marcar leídas y cerrar').click()
   if width<768:
    expect(drawer).to_be_hidden()
    page.get_by_role('button',name='Abrir menú').click()
   expect(menu.get_by_role('button',name='Notificaciones',exact=True)).to_be_visible()
   menu.get_by_role('button',name='Perfil').click()
   expect(page.get_by_role('menuitem',name='Cerrar sesión')).to_be_visible()
   page.keyboard.press('Escape')
   expect(page.get_by_role('menuitem',name='Cerrar sesión')).to_be_hidden()
   if width<768:
    page.keyboard.press('Escape')
    expect(drawer).to_be_hidden()

   assert 'Geist Variable' in header.evaluate('e=>getComputedStyle(e).fontFamily')
   assert page.evaluate("document.querySelector('.main')===originalMain")
   assert header.locator('.ha-team-group,.ha-component-host,[data-profile-trigger],button[aria-label^=Notificaciones]').count()==0
   assert page.locator('.topbar button:has(#nBadge)').is_hidden()
   if width>=768:
    sidebar=page.locator('#moderno-reui-shell [data-slot=resizable-panel]').last
    handle=page.get_by_role('separator',name='Ancho del menú lateral')
    assert abs(sidebar.bounding_box()['width']-248)<1
    assert sidebar.bounding_box()['x']>page.locator('.main').bounding_box()['width']
    assert header.bounding_box()['height']==56
    panel=handle.bounding_box()
    page.mouse.move(panel['x']+panel['width']/2,panel['y']+panel['height']/2)
    page.mouse.down()
    page.mouse.move(panel['x']+panel['width']/2-64,panel['y']+panel['height']/2,steps=8)
    page.mouse.up()
    assert sidebar.bounding_box()['width']>280
    page.get_by_role('button',name='Comprimir menú lateral').click()
    expect(page.get_by_role('button',name='Desplegar menú lateral')).to_be_visible()
    page.wait_for_function("""Math.abs(document.querySelector('[data-slot=resizable-panel]:last-child').getBoundingClientRect().width-48)<1""")
    calendar=page.get_by_role('button',name='Calendario',exact=True)
    calendar.click()
    expect(header.get_by_role('heading',name='Calendario')).to_be_visible()
    expect(calendar).to_have_attribute('aria-current','page')
    expect(page.locator('#calendar-reui .calendar-component-host[data-reui-ready=true]')).to_be_visible()
    page.get_by_role('button',name='Desplegar menú lateral').click()
    expect(page.get_by_role('button',name='Comprimir menú lateral')).to_be_visible()
    page.wait_for_function("""document.querySelector('[data-slot=resizable-panel]:last-child').getBoundingClientRect().width>280""")
   else:
    trigger=page.get_by_role('button',name='Abrir menú')
    assert header.bounding_box()['height']==48
    expect(page.locator('[data-slot=resizable-handle]')).to_have_count(0)
    trigger.click()
    sheet=page.get_by_role('dialog',name='Navegación')
    expect(sheet).to_be_visible()
    assert sheet.get_attribute('data-slot')=='sheet-content'
    assert sheet.get_attribute('data-side')=='right'
    assert 'w-72' in sheet.get_attribute('class').split()
    assert 0<sheet.bounding_box()['width']<=min(width,384)+1
    calendar=sheet.get_by_role('button',name='Calendario',exact=True)
    calendar.click()
    expect(header.get_by_role('heading',name='Calendario')).to_be_visible()
    expect(sheet).to_be_hidden()
    expect(page.locator('#calendar-reui .calendar-component-host[data-reui-ready=true]')).to_be_visible()
    trigger.click()
    expect(sheet).to_be_visible()
    expect(calendar).to_have_attribute('aria-current','page')
    page.keyboard.press('Escape')
    expect(trigger).to_be_focused()
    expect(sheet).to_be_hidden()
   if width<768:page.get_by_role('button',name='Abrir menú').click()
   page.get_by_role('button',name='Buscar proyecto',exact=True).click()
   finder=page.get_by_role('dialog',name='Buscar proyecto')
   search=finder.get_by_role('textbox',name='Buscar proyecto')
   search.fill('PR-9001')
   search.press('Enter')
   expect(header.locator(':scope > div > h1')).to_have_text('Proyecto ficticio')
   expect(finder).to_be_hidden()
   if width<768:page.get_by_role('button',name='Abrir menú').click()
   page.get_by_role('button',name='Buscar proyecto',exact=True).click()
   finder.get_by_role('button',name='Ver todos los proyectos').click()
   expect(header.get_by_role('heading',name='Proyectos',exact=True)).to_be_visible()
   if width<768:page.get_by_role('button',name='Abrir menú').click()
   page.get_by_role('button',name='Secretario').click()
   expect(page.locator('#view')).to_be_empty()
   page.evaluate("document.body.classList.add('dark')")
   assert header.evaluate('e=>getComputedStyle(e).backgroundColor')=='oklch(0.145 0 0)'
   if width<768:
    page.get_by_role('button',name='Abrir menú').click()
    logo_scope=page.get_by_role('dialog',name='Navegación')
   else:
    logo_scope=page.locator('#moderno-reui-shell')
   expect(logo_scope.locator('img[src*="moderno_app_simbolo_blanco.svg"]:visible').first).to_be_visible()
   expect(logo_scope.locator('img[src*="moderno_app_simbolo_negro.svg"]:visible')).to_have_count(0)
   page.evaluate('ModernoDesktopShell.setEnabled(false)')
   expect(header).to_have_count(0)
   assert page.evaluate("document.querySelector('.main')===originalMain && originalMain.parentElement.classList.contains('app')")
   assert not errors,errors
   assert not writes,writes
   print(width,'PASS: ReUI original, navegación, búsqueda, tema, panel y restauración')
   page.close()
  browser.close()
finally:
 server.terminate();server.wait(timeout=5)
