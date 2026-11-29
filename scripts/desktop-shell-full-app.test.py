"""Full application UI, served by the official isolated server. No SDK or external network.

This exercises actual renderers, router and settings, using synthetic in-memory records.
It does not validate Supabase authentication, RPC or cloud persistence.
"""
from pathlib import Path
import json,os,socket,subprocess,time,urllib.request,sys,re
from playwright.sync_api import sync_playwright,expect

repo=Path(__file__).resolve().parents[1]
finance=['facturas','presupuestos','contabilidad','informes','prevision']
finance_tabs=['informes','facturas','presupuestos','contabilidad','prevision']
def expand_group(page,label):
 group=page.get_by_role('navigation',name='Menú principal').get_by_role('button',name=label,exact=True)
 if group.get_attribute('aria-expanded')=='false':group.click()
def open_projects(page):
 expand_group(page,'Proyectos')
 page.get_by_role('navigation',name='Menú principal').get_by_role('button',name='Ver todos los proyectos',exact=True).click()
def reveal_route(page,view):
 if view in finance:
  if page.locator('#page-route-bar.is-finance').count()==0:
   expand_group(page,'Oficina')
   page.get_by_role('button',name='Finanzas',exact=True).click()
  return page.locator('#page-route-bar [data-finance-view="'+view+'"]')
 button=page.locator('#moderno-reui-shell [data-desktop-view="'+view+'"]:not([aria-hidden=true] *)')
 if view in ['agenda','calendario','biblioteca','catalogo']:expand_group(page,'Oficina')
 return button
def contrast_total(page):
 colors=page.locator('.project-tab-panel>.entry-col>.entry:last-child').evaluate('(e)=>[getComputedStyle(e).backgroundColor,getComputedStyle(e.querySelector(".amt")).color]')
 def luminance(color):
  channels=page.evaluate('color=>{const ctx=document.createElement("canvas").getContext("2d");ctx.fillStyle=color;ctx.fillRect(0,0,1,1);return [...ctx.getImageData(0,0,1,1).data].slice(0,3)}',color)
  values=[channel/255 for channel in channels]
  values=[v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4 for v in values]
  return sum(v*w for v,w in zip(values,[.2126,.7152,.0722]))
 a,b=sorted(map(luminance,colors));assert (b+.05)/(a+.05)>=4.5,colors
def contrast_navigation(page):
 expand_group(page,'Oficina')
 for selector in ['#moderno-reui-shell [data-desktop-view=agenda]:not([aria-hidden=true] *)','#moderno-reui-shell [data-desktop-view=workspace]:not([aria-hidden=true] *)']:
  rgb=page.locator(selector).evaluate("""e=>{
   const ctx=document.createElement('canvas').getContext('2d');
   const paint=color=>{ctx.fillStyle=color;ctx.fillRect(0,0,1,1)};
   const sample=()=>[...ctx.getImageData(0,0,1,1).data].slice(0,3);
   paint(getComputedStyle(e.closest('[data-slot=sidebar-inner]')).backgroundColor);
   paint(getComputedStyle(e).backgroundColor);
   const surface=sample();
   paint(getComputedStyle(e).color);
   return [surface,sample()];
  }""")
  def luminance(channels):
   values=[channel/255 for channel in channels]
   linear=[v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4 for v in values]
   return sum(v*w for v,w in zip(linear,[.2126,.7152,.0722]))
  dark,light=sorted(map(luminance,rgb))
  assert (light+.05)/(dark+.05)>=4.5,rgb
def neutral_canvas(page):
 # Exercise computed styles on the real renderers, including legacy grid overrides.
 styles=page.evaluate("""()=>{
  const main=getComputedStyle(document.querySelector('.main'));
  const body=getComputedStyle(document.body);
  return {canvas:main.backgroundColor,grid:main.backgroundImage,
   surface:body.getPropertyValue('--app-surface').trim(),control:body.getPropertyValue('--app-control').trim(),
   projects:[...document.querySelectorAll('.projects-identity,#view:has(.projects-identity)')].map(e=>getComputedStyle(e).backgroundImage)};
 }""")
 assert styles['canvas']=='rgb(255, 255, 255)',styles
 assert styles['grid']=='none' and all(v=='none' for v in styles['projects']),styles
 assert styles['surface']=='#fff' and styles['control']=='#eee',styles
def check_header_actions(page,width):
 assert page.locator('.ha-team-group,.ha-component-host,.ha-notification-host,[data-profile-trigger]').count()==0
 assert page.locator('.topbar button:has(#nBadge)').is_hidden()
 page.evaluate("state.notifs=[{txt:'Aviso ficticio',when:'Hoy',read:false}];notifBadge()")
 assert page.locator('#nBadge').text_content()=='1'
 page.evaluate('notifModal()')
 assert 'Aviso ficticio' in page.locator('#modalBox').inner_text()
 page.get_by_role('button',name='Marcar leídas y cerrar',exact=True).click()
 assert page.evaluate('state.notifs.length===1 && state.notifs[0].read')
 if width<768:
  toggle=page.get_by_role('button',name='Abrir menú',exact=True)
  toggle.click()
  expect(page.get_by_role('dialog',name='Navegación')).to_be_visible()
  page.keyboard.press('Escape')
  expect(toggle).to_have_attribute('aria-expanded','false')
  expect(toggle).to_be_focused()
 page.evaluate("document.body.classList.add('dark')")
 if width<768:toggle.click()
 sidebar=page.locator('[data-slot=sidebar][data-mobile=true]' if width<768 else '#moderno-reui-shell [data-slot=sidebar-inner]')
 expect(sidebar.locator('img[src*="moderno_app_simbolo_blanco.svg"]:visible').first).to_be_visible()
 expect(sidebar.locator('img[src*="moderno_app_simbolo_negro.svg"]:visible')).to_have_count(0)
 if width<768:
  page.keyboard.press('Escape')
  expect(toggle).to_be_focused()
 page.evaluate("document.body.classList.remove('dark')")
def check_finances(page,width):
 # Exercise both original ReUI and native recovery without touching stored records.
 if width>=1100:
  page.evaluate("go('agenda')")
  page.locator('.contact-toolbar').wait_for(state='visible')
  page.evaluate('(y)=>window.agendaToolbarY=y',page.locator('.contact-toolbar').bounding_box()['y'])
 page.evaluate("go('home')")
 if width<768:page.get_by_role('button',name='Abrir menú').click()
 expand_group(page,'Oficina')
 page.get_by_role('button',name='Finanzas',exact=True).click()
 page.wait_for_function("state.view==='informes'")
 assert page.locator('#ngFin>.nav-head>.nav-group-label').text_content().strip()=='Finanzas'
 assert page.locator('#ngFin>.nav-head').get_attribute('aria-expanded') is None
 assert page.locator('#ngFin>.nav-sub').is_hidden()
 expected=['Resumen','Ventas','Gastos','Presupuestos','Previsión']
 sections=page.get_by_role('navigation',name='Secciones de Finanzas',exact=True)
 sections.wait_for(state='visible')
 expect(sections.get_by_role('button')).to_have_text(expected)
 expect(sections.locator('svg')).to_have_count(5)
 if width>=1100:
  # An already-open tab can still call the former mountBreadcrumbs finance API.
  page.evaluate("""()=>{const host=document.createElement('div');host.id='legacy-finance-host';document.body.append(host);window.legacyFinanceComponent=ModernoProfileComponent.mountBreadcrumbs(host);legacyFinanceComponent.update({items:[{label:'Proyectos',view:'proyectos'},{label:'Finanzas'}],finance:[{view:'informes',label:'Resumen'},{view:'presupuestos',label:'Presupuestos'},{view:'facturas',label:'Facturas'}],current:'informes',search:'',onNavigate:()=>true,onSearch:()=>{},onNewQuote:()=>true,onShare:()=>{}});}""")
  legacy_sections=page.locator('#legacy-finance-host').get_by_role('navigation',name='Secciones de Finanzas',exact=True)
  legacy_sections.wait_for(state='attached')
  expect(legacy_sections.get_by_role('button')).to_have_text(['Resumen','Presupuestos','Facturas'])
  page.evaluate("""()=>{legacyFinanceComponent.unmount();document.querySelector('#legacy-finance-host')?.remove();delete window.legacyFinanceComponent;}""")
 search=page.get_by_role('search',name='Buscar en Finanzas',exact=True);expect(search).to_be_visible()
 search_box=search.get_by_role('searchbox',name='Buscar en Finanzas',exact=True);search_box.fill('PS');assert page.evaluate('state.financeSearch')=='PS';search_box.fill('')
 new_quote=page.get_by_role('button',name='Nuevo presupuesto',exact=True);expect(new_quote).to_be_visible();expect(page.get_by_role('button',name='Compartir Finanzas',exact=True)).to_be_visible()
 new_quote.evaluate('(e)=>Promise.all(e.getAnimations().map(a=>a.finished))');new_quote_color=new_quote.evaluate("e=>getComputedStyle(e).backgroundColor");assert new_quote_color=='rgb(6, 102, 255)',new_quote_color
 if width>=1100:
  r=sections.bounding_box()
  assert 32<=r['height']<=40,r
  assert abs(r['y']-page.evaluate('window.agendaToolbarY'))<=1,(r['y'],page.evaluate('window.agendaToolbarY'))
 page.locator('#page-route-bar .route-component-host[data-reui-ready=true]').wait_for(state='attached')
 sections.get_by_role('button').first.evaluate('(e)=>Promise.all(e.getAnimations().map(a=>a.finished))')
 if width<1100:
  # The navigation row must not change the widths of the existing finance content.
  original_widths=page.locator('#view .fin-card').evaluate_all('(els)=>els.map(e=>e.getBoundingClientRect().width)')
  page.evaluate('ModernoPageBreadcrumbs.setEnabled(false)')
  assert page.locator('#view .fin-card').evaluate_all('(els)=>els.map(e=>e.getBoundingClientRect().width)')==original_widths
  page.evaluate('ModernoPageBreadcrumbs.setEnabled(true)')
  page.locator('#page-route-bar .route-component-host[data-reui-ready=true]').wait_for(state='attached')
  sections.get_by_role('button').first.evaluate('(e)=>Promise.all(e.getAnimations().map(a=>a.finished))')
 if len(sys.argv)>1:page.screenshot(path=str(Path(sys.argv[1])/f'finance-original-{width}.png'),full_page=True)
 for view in ['facturas','presupuestos','informes','contabilidad','prevision']:
  button=page.locator('#page-route-bar [data-finance-view="'+view+'"]')
  button.press('Enter')
  assert page.evaluate('state.view')==view
  active=page.locator('#page-route-bar [data-finance-view="'+view+'"][aria-current=page]')
  active.wait_for(state='visible')
  if view in ['informes','presupuestos','facturas','contabilidad','prevision']:
   action='Nueva factura' if view=='facturas' else ('Nueva factura recibida' if view=='contabilidad' else 'Nuevo presupuesto')
   expect(page.locator('#page-route-bar').get_by_role('button',name=action,exact=True)).to_be_visible()
 # Both invoice/quote drafts retain the native warning; cancel keeps the same data and selected tab.
 for view,kind in [('facturas','factura'),('presupuestos','presupuesto')]:
  page.evaluate('(view)=>go(view)',view)
  page.locator('#page-route-bar').get_by_role('button',name='Nueva factura' if kind=='factura' else 'Nuevo presupuesto',exact=True).click()
  page.evaluate("state.draft.legend='Borrador financiero ficticio conservado';window.financeDraft=state.draft")
  page.locator('#page-route-bar [data-finance-view=informes]').click()
  assert page.evaluate('state.view')==view
  assert page.locator('#modalBox').inner_text().find('a medias')>=0
  page.get_by_role('button',name='Seguir editando',exact=True).click()
  assert page.evaluate("state.draft===financeDraft && state.draft.legend==='Borrador financiero ficticio conservado'")
  assert page.locator('#page-route-bar [data-finance-view="'+view+'"]').get_attribute('aria-current')=='page'
  page.evaluate("state.draft=null;state.qView=null;state.fView=null;go('home')")
 # Access changes must not expose restricted sections; use the actual native canView().
 page.evaluate("window.financeOriginalAccess=myAccessLevel;myAccessLevel=()=>_accessRole==='miembro'?'miembro':financeOriginalAccess();_accessRole='miembro';state.myRole='miembro';render()")
 if width<768:page.get_by_role('button',name='Abrir menú').click()
 expand_group(page,'Oficina')
 page.get_by_role('button',name='Finanzas',exact=True).click()
 page.wait_for_function("state.view==='presupuestos'")
 expect(sections.get_by_role('button')).to_have_text(['Presupuestos','Previsión'])
 page.evaluate("_accessRole='colaborador';render()")
 assert page.locator('#page-route-bar.is-finance').count()==0
 assert page.locator('#ngFin').is_hidden()
 page.evaluate("myAccessLevel=financeOriginalAccess;_accessRole='admin';state.myRole='admin';go('home')")
 # Explicit rollback restores the original native Finance group and leaves its handlers usable.
 page.evaluate('ModernoPageBreadcrumbs.setEnabled(false)')
 assert page.locator('#ngFin>.nav-head').text_content().strip().startswith('Empresa')
 assert page.locator('#ngFin>.nav-head').get_attribute('aria-expanded') is not None
 expanded=page.locator('#ngFin>.nav-head').get_attribute('aria-expanded')
 page.locator('#ngFin>.nav-head').evaluate('(e)=>e.click()')
 assert page.locator('#ngFin>.nav-head').get_attribute('aria-expanded')!=expanded
 page.evaluate('ModernoPageBreadcrumbs.setEnabled(true)')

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
  for width in [1440,1100,768,390]:
   page=browser.new_page(viewport={'width':width,'height':1000});errors=[];writes=[];external=[]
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
    state.projects=[project];state.clients=[{name:'Cliente ficticio',type:'Cliente',brand:'cm',email:'cliente@example.invalid'},{name:'Persona ficticia',type:'Team',brand:'cm',email:'persona@example.invalid'}];
    state.users=[{name:'Persona ficticia',email:'persona@example.invalid',role:'Administrador'}];
    state.entries=[];state.invoices=[];state.quotes=[];state.library=[];state.catalog=[];state.docs=[];state.notifs=[];
    applySessionUI();drawBrandSwitch();showLogin(false);go('proyectos');
   }""")
   assert page.evaluate('sb===null')
   assert page.evaluate("folderColors({}).front")=='#eeeeee'
   assert page.evaluate("folderColors({color:'#123456'}).front")=='#123456'
   assert page.evaluate("folderColors({color:'salvia'}).front")=='#D3DDC8'
   # The neutral app skin must not recolour printing or the independent client portal.
   for media,portal in [('print',False),('screen',True)]:
    page.emulate_media(media=media)
    page.evaluate('(portal)=>document.body.classList.toggle("portalmode",portal)',portal)
    palette="()=>[getComputedStyle(document.body).getPropertyValue('--bg'),getComputedStyle(document.body).getPropertyValue('--card'),getComputedStyle(document.querySelector('.main')).backgroundColor]"
    before=page.evaluate(palette)
    page.evaluate("document.querySelector('link[href*=\"neutral-theme.css\"]').disabled=true")
    assert page.evaluate(palette)==before,(media,portal)
    page.evaluate("document.querySelector('link[href*=\"neutral-theme.css\"]').disabled=false")
   page.evaluate('document.body.classList.remove("portalmode")')
   page.emulate_media(media='screen')
   assert page.evaluate('LS_KEY')=='moderno_pruebas_ui-fixture'
   check_header_actions(page,width)
   assert page.locator('#desktop-header').count()==1
   page.evaluate('ModernoDesktopShell.setEnabled(false)')
   assert page.locator('#desktop-header').count()==0
   page.evaluate('ModernoDesktopShell.setEnabled(true)')
   expect(page.locator('#desktop-header')).to_be_visible()
   if width>=1100:
    page.evaluate("go('proyecto',9001)")
    reference=page.locator('#project-window-bar .pw-tab-select').first
    reference.wait_for(state='visible')
   # Warm real renderers once, so their existing normalizations are not attributed to the new shell.
   routes=page.locator('aside.sidebar .nav-item[data-view]:not([data-view=utilidades]):not([data-view=conversaciones])').evaluate_all('(bs)=>bs.map(b=>b.dataset.view)')
   assert page.locator('aside.sidebar [data-view=utilidades]').is_hidden()
   assert page.locator('aside.sidebar [data-view=conversaciones]').is_hidden()
   for view in routes:
    page.evaluate('(view)=>go(view)',view)
    assert page.evaluate('state.view')==view
    if view in ['workspace','calendario']:
     expect(page.locator('#moderno-workspace-view[data-live]')).to_be_visible()
    assert page.locator('#view').inner_text().strip(),view
    if view=='biblioteca':
     expect(page.locator('aside.sidebar [data-view=biblioteca]')).to_have_text('Productos')
     expect(page.get_by_role('button',name='Añadir producto',exact=False)).to_be_visible()
     assert page.locator('.catalog-board').count()==0
    if view=='catalogo':
     expect(page.locator('aside.sidebar [data-view=catalogo]')).to_have_text('Servicios')
     expect(page.locator('.catalog-board')).to_be_visible()
     expect(page.locator('.catalog-board select[aria-label=Tipo]')).to_contain_text('Servicios')
    if view=='mail':
     expect(page.locator('.mail-connect-page')).to_be_visible()
     expect(page.locator('#mail-connect-title')).to_have_text('Conecta tu correo')
     assert page.locator('#view>h1,.mail-connect-page h1').count()==0
     assert 'Próximamente' not in page.locator('#view').inner_text()
     expect(page.locator('.mail-connect-actions>button')).to_have_text(['Conectar Gmail','Conectar iCloud Mail','Configurar servidor externo'])
     assert page.locator('.mail-connect-media svg').get_attribute('viewBox')=='0 0 200 120'
     page.locator('.mail-connect-page').evaluate('(e)=>Promise.all(e.closest("#view").getAnimations({subtree:true}).map(animation=>animation.finished.catch(()=>{})))')
     assert page.locator('.mail-connect-button--primary').evaluate('(e)=>getComputedStyle(e).backgroundColor')=='rgb(23, 23, 23)'
     if width>=1100:
      page_box=page.locator('.mail-connect-page').bounding_box();empty_box=page.locator('.mail-connect-empty').bounding_box()
      assert abs((page_box['x']+page_box['width']/2)-(empty_box['x']+empty_box['width']/2))<=1,(page_box,empty_box)
      assert abs((page_box['y']+page_box['height']/2)-(empty_box['y']+empty_box['height']/2))<=1,(page_box,empty_box)
      mail_scroll=page.locator('.main').evaluate('(e)=>({client:e.clientHeight,scroll:e.scrollHeight})')
      assert mail_scroll['scroll']==mail_scroll['client'],mail_scroll
     if len(sys.argv)>1:page.screenshot(path=str(Path(sys.argv[1])/f'mail-empty-{width}.png'),full_page=True)
     page.get_by_role('button',name='Conectar Gmail',exact=True).click()
     expect(page.locator('#mail-setup-title')).to_have_text('Conectar Gmail')
     assert page.locator('.mail-setup-grid').count()==0
     assert page.locator('.mail-provider-mark img').get_attribute('src').startswith('/brand/mail-icons/gmail.svg')
     assert page.locator('.mail-setup-back img').get_attribute('src').startswith('/brand/mail-icons/back.svg')
     assert page.locator('.mail-provider-mark img').evaluate('(img)=>{const i=img.getBoundingClientRect(),p=img.parentElement.getBoundingClientRect();return i.width<=24&&i.height<=24&&i.left>=p.left&&i.right<=p.right&&i.top>=p.top&&i.bottom<=p.bottom}')
     title_gap=page.locator('.mail-setup-header h2').evaluate('(title)=>title.nextElementSibling.getBoundingClientRect().top-title.getBoundingClientRect().bottom')
     assert title_gap<=2,title_gap
     if len(sys.argv)>1:page.screenshot(path=str(Path(sys.argv[1])/f'mail-gmail-{width}.png'),full_page=True)
     expect(page.locator('.mail-setup-notice')).to_contain_text('Los tokens y contraseñas se cifran en el servidor')
     page.get_by_role('button',name='Volver',exact=True).click()
     page.get_by_role('button',name='Conectar iCloud Mail',exact=True).click()
     expect(page.locator('.mail-setup-grid input')).to_have_count(2)
     assert page.locator('.mail-provider-mark img').get_attribute('src').startswith('/brand/mail-icons/icloud.svg')
     assert page.locator('.mail-provider-mark img').evaluate('(img)=>{const i=img.getBoundingClientRect(),p=img.parentElement.getBoundingClientRect();return i.width<=24&&i.height<=24&&i.left>=p.left&&i.right<=p.right&&i.top>=p.top&&i.bottom<=p.bottom}')
     assert page.locator('.mail-setup-card').get_attribute('autocomplete')=='off'
     if len(sys.argv)>1:page.screenshot(path=str(Path(sys.argv[1])/f'mail-icloud-{width}.png'),full_page=True)
     page.get_by_role('button',name='Cancelar',exact=True).click()
     page.get_by_role('button',name='Configurar servidor externo',exact=True).click()
     expect(page.locator('.mail-setup-grid input')).to_have_count(8)
     assert page.locator('.mail-provider-mark img').get_attribute('src').startswith('/brand/mail-icons/external-mail.svg')
     expect(page.locator('.mail-setup-grid select')).to_have_count(2)
     assert page.locator('.mail-setup-card input[type=password]').evaluate_all('(inputs)=>inputs.every(input=>input.value==="")')
     if width>=1100:
      setup_page=page.locator('.mail-connect-page').bounding_box();setup_card=page.locator('.mail-setup-card').bounding_box()
      assert setup_card['y']>=setup_page['y'] and setup_card['y']+setup_card['height']<=setup_page['y']+setup_page['height'],(setup_page,setup_card)
      assert page.locator('.main').evaluate('(e)=>e.scrollHeight===e.clientHeight')
     if len(sys.argv)>1:page.screenshot(path=str(Path(sys.argv[1])/f'mail-server-{width}.png'),full_page=True)
     page.get_by_role('button',name='Cancelar',exact=True).click()
    neutral_canvas(page)
    if width>=1100:
     if view=='proyectos':
      page.locator('#project-window-bar').wait_for(state='visible')
     else:
      assert page.locator('#project-window-bar').count()==0,'Las pestañas de proyecto solo deben existir dentro de Proyectos'
     expect(page.locator('#desktop-header [data-slot=breadcrumb-page]')).to_be_visible()
     if view in finance:
      sections=page.get_by_role('navigation',name='Secciones de Finanzas',exact=True);sections.wait_for(state='visible')
      assert sections.bounding_box()['height']==34
     else:assert page.locator('#page-route-bar:visible').count()==0
    else:
     assert page.locator('#page-route-bar').count()==(1 if view in finance else 0)
     if view in finance:
      sections=page.get_by_role('navigation',name='Secciones de Finanzas',exact=True)
      sections.wait_for(state='visible')
      expect(sections.get_by_role('button')).to_have_text(['Resumen','Ventas','Gastos','Presupuestos','Previsión'])
      assert sections.locator('[aria-current=page]').inner_text()=={'informes':'Resumen','facturas':'Ventas','presupuestos':'Presupuestos','contabilidad':'Gastos','prevision':'Previsión'}[view]
    if view=='workspace':
     board=page.locator('[data-workspace-screen=workspace]')
     expect(board.locator('[data-slot=kanban-board]')).to_be_visible()
     expect(board.get_by_text('Tarea ficticia',exact=True)).to_be_visible()
    if len(sys.argv)>1 and view in ['home','proyectos','workspace','contabilidad']:
     page.wait_for_timeout(250)
     page.screenshot(path=str(Path(sys.argv[1])/f'neutral-{view}-{width}.png'),full_page=True)
   if width>=1100:
    page.evaluate("go('integraciones')")
    cards=page.locator('.connection-card--mail')
    expect(cards).to_have_count(2)
    expect(cards.locator('h3')).to_have_text(['Gmail','iCloud Mail'])
    cards.nth(0).get_by_role('button',name='Conectar',exact=True).click()
    expect(page.locator('#mail-setup-title')).to_have_text('Conectar Gmail')
    page.get_by_role('button',name='Volver',exact=True).click()
    cards=page.locator('.connection-card--mail')
    cards.nth(1).get_by_role('button',name='Conectar',exact=True).click()
    expect(page.locator('#mail-setup-title')).to_have_text('Conectar iCloud Mail')
    page.get_by_role('button',name='Volver',exact=True).click()
   check_finances(page,width)
   if width>=1100:
    page.evaluate("go('contabilidad')")
    page.locator('#page-route-bar').get_by_role('button',name='Resumen',exact=True).click()
    assert page.evaluate('state.view')=='informes'
    page.evaluate('ModernoPageBreadcrumbs.setEnabled(false)')
    assert page.locator('#page-route-bar').count()==0
    page.evaluate('ModernoPageBreadcrumbs.setEnabled(true)')
    assert page.locator('#page-route-bar').count()==1
    page.locator('aside.sidebar .nav-item[data-view="agenda"]').evaluate('(button)=>button.click()')
    expect(page.locator('#desktop-header [data-slot=breadcrumb-page]')).to_have_text('Agenda')
    assert page.locator('#page-route-bar').is_hidden()
    assert page.locator('#view>h1.big').count()==0
    expect(page.locator('.contact-category-tabs>button')).to_have_text(['Todos','Clientes','Proveedores','Contratistas','Técnicos','Team'])
    assert page.evaluate('state.agendaTab')=='Clientes'
    assert page.locator('.contact-category-tabs>button').nth(1).get_attribute('aria-pressed')=='true'
    assert page.locator('.contact-category-tabs>button').first.get_attribute('aria-pressed')=='false'
    filter_boxes=page.locator('.contact-category-tabs>button').evaluate_all('(bs)=>bs.map(b=>{const r=b.getBoundingClientRect();return {x:r.x,right:r.right,y:r.y,height:r.height}})')
    assert all(abs(filter_boxes[i]['right']-filter_boxes[i+1]['x']-1)<=1 for i in range(len(filter_boxes)-1)),filter_boxes
    assert len({round(box['y'],1) for box in filter_boxes})==1 and len({round(box['height'],1) for box in filter_boxes})==1
    header_bottom=page.locator('#desktop-header').evaluate('(e)=>e.getBoundingClientRect().bottom')
    assert 8<=filter_boxes[0]['y']-header_bottom<=32,(header_bottom,filter_boxes[0]['y'])
    toolbar_controls=page.locator('.agenda-search-group,.contact-settings-trigger,.contact-new').evaluate_all('(bs)=>bs.map(b=>{const r=b.getBoundingClientRect();return {y:r.y,height:r.height}})')
    assert len({round(box['y'],1) for box in toolbar_controls+filter_boxes})==1
    page.evaluate('(y)=>window.agendaToolbarY=y',filter_boxes[0]['y'])
    assert page.locator('.contact-toolbar').evaluate('(e)=>[...e.children].map(c=>c.className)')==['pill-tabs contact-category-tabs','agenda-search-group','contact-toolbar-actions']
    assert page.locator('.contact-new').count()==1
    assert page.locator('.contact-toolbar-actions').evaluate('(e)=>[...e.children].map(c=>c.tagName)')==['BUTTON','DETAILS']
    assert page.locator('.contact-new').evaluate('(e)=>getComputedStyle(e).backgroundColor')=='rgb(6, 102, 255)'
    assert page.locator('.agenda-settings-icon').evaluate('(e)=>getComputedStyle(e).maskImage').find('menu-importar-exportar.svg')>=0
    assert page.locator('.contact-settings-trigger').evaluate('(e)=>[getComputedStyle(e,"::before").content,getComputedStyle(e,"::after").content]')==['none','none']
    assert page.locator('.contact-toolbar').get_by_role('searchbox',name='Buscar contactos').count()==1
    assert page.locator('.contact-toolbar').get_by_role('button',name='Buscar',exact=True).count()==1
    assert page.locator('.agenda-sort').count()==0
    search_group=page.locator('.agenda-search-group').bounding_box()
    filter_group=page.locator('.contact-category-tabs').bounding_box()
    new_contact_box=page.locator('.contact-new').bounding_box()
    assert search_group['x']>=filter_group['x']+filter_group['width']-1 and search_group['x']+search_group['width']<=new_contact_box['x']+1,search_group
    assert page.locator('.contact-toolbar #agQBox').evaluate('(e)=>getComputedStyle(e).borderRadius')=='0px 8px 8px 0px'
    assert page.locator('#agQBox').get_attribute('autocomplete')=='off'
    page.locator('.contact-toolbar').get_by_role('button',name='Buscar',exact=True).click()
    assert page.locator('#agQBox').evaluate('(e)=>e===document.activeElement')
    assert page.locator('#agQBox').evaluate('(e)=>getComputedStyle(e).outlineStyle')=='none'
    assert page.locator('.agenda-contact-table').count()==1
    assert page.locator('.agenda-contact-table tbody tr').first.locator('td').nth(3).inner_text().strip()=='—'
    assert page.locator('.agenda-contact-badge').first.evaluate('(e)=>getComputedStyle(e).borderRadius')=='6px'
    provider_filter=page.get_by_role('button',name='Proveedores',exact=True)
    provider_filter.click();provider_state=provider_filter.evaluate('(e)=>({background:getComputedStyle(e).backgroundColor,className:e.className,pressed:e.getAttribute("aria-pressed"),tab:state.agendaTab})')
    assert provider_state['background']=='rgb(229, 229, 229)',provider_state
    page.get_by_role('button',name='Clientes',exact=True).click()
    assert page.locator('.agenda-contact-table .agenda-row-settings').count()==page.locator('.agenda-contact-table tbody tr').count()
    assert page.locator('.agenda-contact-table button[title="Editar"]').count()==page.locator('.agenda-contact-table tbody tr').count()
    assert page.locator('.agenda-contact-table button[title="Ajustes"],.agenda-contact-table button[title="Eliminar"]').count()==0
    assert page.locator('.agenda-row-settings').first.get_attribute('aria-label').startswith('Editar ')
    assert page.locator('.agenda-contact-actions-head').inner_text().strip()==''
    assert page.locator('.agenda-row-settings .agenda-action-icon').count()==0
    assert page.locator('.agenda-row-settings').first.inner_text().strip()=='…'
    action_head=page.locator('.agenda-contact-actions-head').bounding_box();action_button=page.locator('.agenda-row-settings').first.bounding_box()
    assert abs((action_head['x']+action_head['width']/2)-(action_button['x']+action_button['width']/2))<=4,(action_head,action_button)
    if len(sys.argv)>1:page.screenshot(path=str(Path(sys.argv[1])/f'agenda-toolbar-{width}.png'),full_page=True)
    page.locator('.agenda-contact-table tbody tr').first.locator('td').first.click()
    expect(page.locator('.agenda-contact-editor')).to_be_visible()
    assert page.locator('#modalBox').evaluate('(e)=>getComputedStyle(e).height')==str(page.viewport_size['height'])+'px'
    expect(page.locator('.agenda-contact-editor .product-editor-footer').get_by_role('button')).to_have_text(['Eliminar contacto','Cancelar','Guardar cambios'])
    assert page.get_by_text('El nombre de la serie',exact=False).count()==0
    assert page.locator('#clFolder,#clNotes').count()==0
    assert page.locator('.shopping-editor-delete svg,.shopping-editor-delete .svgi').count()==0
    dom_ids=page.locator('.agenda-contact-editor').evaluate('(root)=>[...root.querySelectorAll("#clNum,#clType,#clName,#clFiscal,#clNif,#clAddr,#clPhone,#clEmail,#clTradeWrap")].map(e=>e.id)')
    assert dom_ids==['clNum','clType','clTradeWrap','clName','clFiscal','clNif','clAddr','clPhone','clEmail'],dom_ids
    expect(page.locator('#clType [role="option"]')).to_have_text(['Cliente','Proveedor','Contratista','Técnico','Team'])
    assert page.locator('#clType [data-v="Proveedor"] .agenda-cascader-icon').evaluate('(e)=>getComputedStyle(e).maskImage').find('contact-proovedores.svg')>=0
    expect(page.get_by_label('Buscar dirección',exact=True)).to_have_count(0)
    expect(page.get_by_label('Dirección',exact=True)).to_be_visible();expect(page.get_by_label('País',exact=True)).to_be_visible()
    section_gaps=page.locator('.agenda-contact-section-title').evaluate_all('(titles)=>titles.map(e=>e.nextElementSibling.getBoundingClientRect().top-e.getBoundingClientRect().bottom)')
    assert max(section_gaps)-min(section_gaps)<=1 and max(section_gaps)<=10,section_gaps
    address_gap=page.get_by_label('Código postal',exact=True).evaluate('(e)=>e.previousElementSibling.getBoundingClientRect().top-e.closest(".row2").previousElementSibling.querySelector("input").getBoundingClientRect().bottom')
    assert address_gap<=12,address_gap
    phone=page.locator('.agenda-contact-editor .phone-control')
    assert phone.get_attribute('data-variant')=='lg'
    phone_style=phone.evaluate('(e)=>({radius:getComputedStyle(e).borderRadius,height:getComputedStyle(e).height,overflow:getComputedStyle(e).overflow,border:getComputedStyle(e).borderWidth,outline:getComputedStyle(e).outlineWidth,shadow:getComputedStyle(e).boxShadow,inputBorder:getComputedStyle(e.querySelector("input")).borderWidth})')
    assert phone_style=={'radius':'8px','height':'44px','overflow':'hidden','border':'1px','outline':'0px','shadow':'none','inputBorder':'0px'},phone_style
    page.locator('#modalBox').evaluate('(e)=>Promise.all(e.getAnimations({subtree:true}).map(animation=>animation.finished.catch(()=>{})))')
    phone_box=phone.bounding_box();email_box=page.locator('#clEmail').bounding_box()
    assert abs(phone_box['x']-email_box['x'])<=1 and abs(phone_box['width']-email_box['width'])<=1 and email_box['y']>phone_box['y']+phone_box['height'],(phone_box,email_box)
    page.evaluate('''() => { window.__agendaPlacesOriginal=window.ModernoPlaces; window.ModernoPlaces={available:async()=>true,session:async()=>({search:async()=>[{label:"Calle Mayor 1, Jaén"}],select:async()=>({street:"Calle Mayor",number:"1",city:"Jaén",province:"Jaén",cp:"23001",country:"España",placeId:"place-fixture"}),close(){}})}; contactAddressStart(); }''')
    page.locator('#clAddr').fill('Calle Mayor');page.locator('#clAddr').dispatch_event('input')
    expect(page.locator('#clAddressResults [role="option"]')).to_have_text('Calle Mayor 1, Jaén',timeout=2500)
    page.locator('.agenda-contact-editor .product-editor-header h3').click()
    expect(page.locator('#clAddressResults')).to_be_hidden()
    page.locator('#clAddr').fill('Calle Mayor 2');page.locator('#clAddr').dispatch_event('input')
    expect(page.locator('#clAddressResults [role="option"]')).to_have_text('Calle Mayor 1, Jaén',timeout=2500)
    page.locator('#clAddressResults [role="option"]').click()
    expect(page.locator('#clAddr')).to_have_value('Calle Mayor 1');expect(page.locator('#clCp')).to_have_value('23001');expect(page.locator('#clCity')).to_have_value('Jaén')
    assert page.locator('#clPlaceId').input_value()=='place-fixture'
    page.evaluate('window.ModernoPlaces=window.__agendaPlacesOriginal;delete window.__agendaPlacesOriginal')
    page.locator('#clType summary').click();expect(page.locator('#clType .agenda-cascader-content')).to_be_visible()
    page.locator('.agenda-contact-editor .product-editor-header h3').click();assert page.locator('#clType').get_attribute('open') is None
    page.locator('#clType summary').click();page.locator('#clType [data-v="Contratista"]').click()
    expect(page.locator('#clTradeWrap')).to_be_visible()
    assert page.locator('#clNumWarn').inner_text()==''
    expected_contractor=page.evaluate("(/(\\d+)$/.exec(nextClientNum('Contratista',0))||[])[1]")
    assert page.locator('#clNum').input_value()==expected_contractor
    assert page.locator('#clTradeWrap').evaluate('(e)=>e.previousElementSibling.id')=='clType'
    page.locator('#clTrade summary').click()
    assert page.locator('#clTrade .agenda-cascader-icon').count()==0
    assert page.locator('#clTrade .agenda-cascader-new').inner_text().strip()=='＋ Nuevo oficio'
    page.locator('#clTrade .agenda-cascader-new').click();expect(page.locator('#clTradeNew')).to_be_visible()
    page.locator('.agenda-contact-editor .product-editor-header h3').click();assert page.locator('#clTrade').get_attribute('open') is None
    fiscal_gap=page.locator('.agenda-contact-section-title').first.evaluate('(e)=>e.nextElementSibling.querySelector("label").getBoundingClientRect().top-e.getBoundingClientRect().bottom')
    assert fiscal_gap<=10,fiscal_gap
    if len(sys.argv)>1:
     page.wait_for_timeout(250)
     page.screenshot(path=str(Path(sys.argv[1])/f'agenda-contact-editor-{width}.png'),full_page=True)
    page.get_by_role('button',name='Cerrar edición de contacto',exact=True).click()
    page.locator('.contact-settings-trigger').click()
    expect(page.locator('.contact-settings-menu').get_by_role('menuitem')).to_have_text(['Exportar PDF','Exportar CSV','Importar contactos'])
    with page.expect_download() as agenda_download:
     page.get_by_role('menuitem',name='Exportar CSV',exact=True).click()
    csv_path=agenda_download.value.path();csv_text=Path(csv_path).read_text(encoding='utf-8-sig')
    assert agenda_download.value.suggested_filename=='agenda-moderno-clientes.csv'
    assert '"ID";"Nombre";"Razón social";"Tipo"' in csv_text and 'Cliente ficticio' in csv_text
    page.locator('.contact-settings-trigger').click()
    page.get_by_role('menuitem',name='Importar contactos',exact=True).click()
    expect(page.locator('.agenda-import-sheet')).to_be_visible()
    expect(page.locator('#impT>button')).to_have_text(['Clientes','Proveedores','Contratistas','Técnicos','Team'])
    assert page.locator('#modalBox').evaluate('(e)=>getComputedStyle(e).height')==str(page.viewport_size['height'])+'px'
    page.locator('.agenda-import-file input').set_input_files({'name':'contactos-ficticios.csv','mimeType':'text/csv','buffer':b'nombre;email\nContacto Nuevo;nuevo@example.test'})
    expect(page.locator('#impPreview')).to_contain_text('Contacto Nuevo')
    expect(page.locator('#impGo')).to_be_visible()
    if len(sys.argv)>1:page.screenshot(path=str(Path(sys.argv[1])/f'agenda-import-{width}.png',),full_page=True)
    page.get_by_role('button',name='Cerrar',exact=True).click()
    page.evaluate("go('contabilidad')")
    page.locator('#page-route-bar').get_by_role('button',name='Resumen',exact=True).click()
    assert page.evaluate('state.view')=='informes'
   page.evaluate("go('proyecto',9001)")
   keys=['tareas','listas','ai','conversaciones','planos','obra','diario','calobra','pres','utilidades','fin','archivos']
   for key in keys+['cliente']:page.evaluate('(key)=>projTab(key)',key)
   page.evaluate("window.fixtureRecords=()=>JSON.stringify({projects:state.projects,clients:state.clients,entries:state.entries,invoices:state.invoices,quotes:state.quotes,library:state.library,docs:state.docs});window.fixtureBaseline=fixtureRecords()")
   for view in routes:
    if width>=1100:
     if view=='proyectos':
      open_projects(page)
     elif view in finance+['automatizaciones','plugins','integraciones']:page.evaluate('(view)=>go(view)',view)
     else:reveal_route(page,view).click()
    else:page.evaluate('(view)=>document.querySelector(`aside.sidebar .nav-item[data-view="${view}"]`).click()',view)
    assert page.evaluate('state.view')==view
   page.evaluate("go('proyecto',9001)")
   assert page.locator('.project-tabs [role=tab]').evaluate_all('(bs)=>bs.map(b=>b.getAttribute("aria-label"))')==['Tareas','Compras','AI Asistente','Conversaciones','Planos','Obra','Diario','Calendario','Estudio de Diseño','Presentaciones','Mediciones','Utilidades','Finanzas','Portal Cliente','Documentos']
   for key in keys:
    page.locator('#project-tab-'+key).click(force=width<1100)
    assert page.locator('#project-tab-'+key).get_attribute('aria-selected')=='true'
    neutral_canvas(page)
    if key=='planos':
     assert page.locator('.project-file-open').evaluate_all('(bs)=>bs.map(b=>b.dataset.index)')==['1','2'],'Plan filtering must retain original file indices'
     assert page.locator('.project-plan-open').count()==2
    if key=='archivos':
     assert page.locator('.project-file-open').evaluate_all('(bs)=>bs.map(b=>b.dataset.index)')==['0','3']
    if key=='ai':assert page.locator('#project-tab-panel').inner_text().strip()=='AI'
    if key=='conversaciones':
     assert page.evaluate('state.view')=='proyecto' and page.evaluate('state.currentProject')==9001
     assert 'Conversaciones' in page.locator('#project-tab-panel').inner_text()
     assert 'Próximamente' in page.locator('#project-tab-panel').inner_text()
    if key=='utilidades':
     assert page.evaluate('state.view')=='proyecto' and page.evaluate('state.currentProject')==9001
     page.locator('#ptM2').fill('24');assert '4.0 L' in page.locator('#ptRes').inner_text()
   if width>=1100:
    expect(page.locator('#desktop-header [data-slot=breadcrumb-page]')).to_have_text('Proyecto ficticio');assert page.evaluate('state.view')=='proyecto'
    assert page.locator('#desktop-header [data-desktop-view=home]').count()==0
    open_projects(page)
    assert page.evaluate('state.view')=='proyectos'
    page.evaluate("go('proyecto',9001);projTab('utilidades')")
    page.locator('#ptM2').fill('24')
    page.evaluate('window.originalCalculator=document.querySelector("#ptM2")')
    assert page.locator('[data-slot=sidebar-gap]').bounding_box()['width']==260,'El menú ReUI debe empezar abierto'
    page.get_by_role('button',name='Comprimir menú lateral',exact=True).click()
    expect(page.get_by_role('button',name='Desplegar menú lateral')).to_be_visible()
    page.wait_for_function("document.querySelector('[data-slot=sidebar-gap]').getBoundingClientRect().width===64")
    expect(page.get_by_role('button',name='Perfil')).to_be_visible()
    if len(sys.argv)>1:
     page.mouse.move(0,0)
     page.screenshot(path=str(Path(sys.argv[1])/f'header-collapsed-{width}.png'),full_page=True)
    page.get_by_role('button',name='Desplegar menú lateral',exact=True).press('Enter')
    expect(page.get_by_role('button',name='Comprimir menú lateral')).to_be_visible()
    assert page.evaluate('document.querySelector("#ptM2")===originalCalculator')
    assert page.locator('#ptM2').input_value()=='24'
    assert '4.0 L' in page.locator('#ptRes').inner_text()
    assert page.evaluate('state.view')=='proyecto' and page.evaluate('state.currentProject')==9001
   page.locator('[data-project-settings-trigger]').click()
   page.get_by_role('menuitem',name='Portal del cliente',exact=True).click()
   assert page.locator('#project-tab-panel> .client-project-editor').is_visible()
   assert page.locator('.project-tabs [role=tab][tabindex="0"]').count()==1,'Portal must keep dock reachable by keyboard'
   assert page.evaluate('fixtureRecords()===fixtureBaseline'),'Navigation changed stored records'
   if width>=1100:
    expect(page.locator('#moderno-reui-shell img[src*="moderno_app_simbolo_negro.svg"]:visible').first).to_be_visible()
    assert page.locator('#themeBtn').is_hidden() and page.locator('#brandSwitch').is_hidden()
    expand_group(page,'Oficina')
    page.get_by_role('button',name='Finanzas',exact=True).click()
    assert page.evaluate('state.view')=='informes'
    expect(page.get_by_role('button',name='Finanzas',exact=True)).to_have_attribute('aria-current','page')
    sections=page.get_by_role('navigation',name='Secciones de Finanzas',exact=True)
    expect(sections.get_by_role('button')).to_have_text(['Resumen','Ventas','Gastos','Presupuestos','Previsión'])
    rect=sections.bounding_box();heading=page.locator('#desktop-header').bounding_box()
    assert heading['y']+heading['height']<rect['y']
    if len(sys.argv)>1:page.screenshot(path=str(Path(sys.argv[1])/f'finance-navigation-{width}.png'),full_page=True)
    page.evaluate("go('proyecto',9001)")
   page.evaluate("projTab('proyecto')")
   metrics=page.locator('.project-overview strong').all_inner_texts()
   assert metrics[:3]==['Sin fecha prevista','1','0%'],metrics
   assert len(metrics)==4
   page.get_by_role('button',name='Ver tareas',exact=True).click();assert page.evaluate('state.projTab')=='tareas'
   page.evaluate("projTab('proyecto')")
   page.get_by_role('button',name='Ver finanzas',exact=True).click();assert page.evaluate('state.projTab')=='fin'
   page.evaluate("projTab('proyecto')")
   page.get_by_role('button',name='Historial de cambios',exact=True).click();assert 'Historial de PR-9001' in page.locator('#modalBox').inner_text()
   page.get_by_role('button',name='Cerrar',exact=True).click()
   assert page.evaluate('fixtureRecords()===fixtureBaseline')
   if width>=1100:
    contrast_navigation(page)
    contrast_total(page)
    cards=page.locator('.project-overview>div').all()
    bounds=[card.bounding_box() for card in cards]
    assert len(set(round(b['y']) for b in bounds))<=(1 if width>=1280 else 2),bounds
    assert all(b['width']>=180 for b in bounds),bounds
    for button in ['Ver tareas','Ver finanzas']:
     size=page.get_by_role('button',name=button,exact=True).bounding_box()
     assert size['height']<=40 and size['width']<180,size
   if len(sys.argv)>1:
    page.screenshot(path=str(Path(sys.argv[1])/f'project-overview-light-{width}.png'),full_page=True)
    page.evaluate("document.body.classList.add('dark')")
    assert page.locator('.main').evaluate('(e)=>getComputedStyle(e).backgroundColor')=='rgb(32, 32, 32)'
    assert page.locator('.main').evaluate('(e)=>getComputedStyle(e).backgroundImage')=='none'
    project_tab_icon=page.locator('#project-tab-tareas svg')
    if project_tab_icon.count():
     assert project_tab_icon.evaluate('(icon)=>getComputedStyle(icon).stroke===getComputedStyle(document.body).color')
    if width>=1100:contrast_total(page)
    if width>=1100:contrast_navigation(page)
    page.screenshot(path=str(Path(sys.argv[1])/f'project-overview-dark-{width}.png'),full_page=True)
    page.evaluate("document.body.classList.remove('dark')")
   if width>=1100:
    page.get_by_role('button',name='Perfil').click()
    page.get_by_role('menuitem',name='Facturación',exact=True).click()
    page.evaluate("SettingsUI.open('cuenta')")
    assert page.evaluate('state.view')=='ajustes'
    assert page.locator('#desktop-header').count()==1
    expect(page.get_by_role('button',name='Volver a la aplicación')).to_be_visible()
    original_name=page.evaluate('state.sessionUser.name')
    page.locator('#settings-first').fill('Borrador sin guardar')
    page.get_by_role('button',name='Volver a la aplicación').click()
    assert page.evaluate('state.view')=='ajustes'
    assert page.locator('#modalBox').inner_text().find('Tienes cambios sin guardar')>=0
    assert page.evaluate('state.sessionUser.name')==original_name
    page.get_by_role('button',name='Cancelar',exact=True).click()
    assert page.locator('#settings-first').input_value()=='Borrador sin guardar'
    page.get_by_role('button',name='Volver a la aplicación').click()
    page.get_by_role('button',name='Descartar cambios',exact=True).click()
    assert page.evaluate('state.sessionUser.name')==original_name
    page.evaluate("go('proyectos')")
    assert page.locator('#desktop-header').count()==1
   page.evaluate('ModernoDesktopShell.setEnabled(false)')
   assert page.locator('#desktop-header').count()==0
   assert page.locator('aside.sidebar .sb-head').count()==1
   page.evaluate('ModernoHeaderActions.refresh()')
   assert page.locator('.ha-component-host,.ha-notification-host,.ha-team-group').count()==0
   assert page.locator('.topbar button:has(#nBadge)').is_hidden()
   assert page.evaluate('fixtureRecords()===fixtureBaseline'),'CSS recovery changed records'
   assert not writes,writes
   assert not errors,errors
   assert all(not u.startswith(('https://auth.moderno.app','https://app.moderno.app','https://cgqtylvaapwbuwqvpjtb.supabase.co')) for u in external)
   print(width,'PASS: entire app, all original route renderers and project panels, real SettingsUI, isolated local persistence and rollback; no remote writes')
   page.close()
  browser.close()
finally:
 server.terminate()
 try:server.wait(timeout=5)
 except subprocess.TimeoutExpired:server.kill();server.wait()
