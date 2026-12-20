"""Exercise the licensed layout in the actual app with synthetic records."""
from pathlib import Path
import os,re,socket,subprocess,time,urllib.request
from playwright.sync_api import sync_playwright,expect

repo=Path(__file__).resolve().parents[1]

def check_manrope(locator,size,weight,line_height):
 style=locator.evaluate("""async e=>{
  await document.fonts.ready;
  const s=getComputedStyle(e);
  const loaded=[...document.fonts].some(face=>face.family.replaceAll('"','')==='Moderno Manrope'&&face.status==='loaded');
  return [s.fontFamily,s.fontSize,s.fontWeight,s.lineHeight,loaded];
 }""")
 assert style==['"Moderno Manrope", system-ui, sans-serif',size,weight,line_height,True],style

def check_light_navigation(entry, selected=False, submenu=False):
 expect(entry).to_have_css('box-shadow','none')
 expect(entry).to_have_css('border-width','0px')
 expect(entry).to_have_css('background-color','rgb(240, 245, 252)' if selected else 'rgb(255, 255, 255)')
 expect(entry).to_have_css('color','rgb(0, 102, 255)' if selected and not submenu else 'rgb(74, 74, 74)')

def check_route_icon(entry, slug, selected=False, dark=False):
 variant='activo' if selected else 'inactivo'
 path=f'/brand/main-menu-icons/{slug}-{variant}.svg'
 icon=entry.locator('.main-menu-icon')
 image=entry.locator('.main-menu-icon > img')
 expect(icon).to_be_visible()
 expect(icon).to_have_attribute('aria-hidden','true')
 expect(image).to_have_attribute('alt','')
 expect(image).to_have_attribute('src',path)
 expect(image).to_have_css('opacity','0' if dark else '1')
 expect(image).to_have_css('filter','none')
 result=icon.evaluate("""async icon=>{
  const image=icon.querySelector('img');
  await image.decode();
  const iconStyle=getComputedStyle(icon), imageStyle=getComputedStyle(image);
  return {sizes:[iconStyle.width,iconStyle.height,imageStyle.width,imageStyle.height],decoded:image.naturalWidth>0,
   mask:iconStyle.maskImage,source:image.src,background:iconStyle.backgroundColor,buttonColor:getComputedStyle(icon.closest('button')).color};
 }""")
 assert result['decoded'] and result['sizes']==['16px']*4,(path,result)
 if dark:
  assert result['source'] in result['mask'] and result['background']==result['buttonColor'],(path,result)
 else:
  assert result['mask']=='none',(path,result)

main_routes=(('Secretario','secretario'),('Proyectos','proyectos'),('Oficina','oficina'),
 ('Mail','mail'),('Calendario','calendario'),('Tareas','tareas'))

def check_workspace_scroll(page):
 geometry=page.locator('#moderno-reui-shell [data-reui-workspace] > .main').evaluate("""main=>{
  const view=main.querySelector('#view');
  const probe=document.createElement('span');
  probe.style.cssText='display:block;height:150vh';
  view.append(probe);
  main.scrollTop=100;
  const frame=main.closest('[data-reui-workspace-frame]').getBoundingClientRect();
  const result={inside:main.getBoundingClientRect().right<=frame.right,
    commonScroll:main.scrollTop>0 && window.scrollY===0 && getComputedStyle(main).overflowY==='auto'};
  probe.remove();
  main.scrollTop=0;
  return result;
 }""")
 assert geometry=={'inside':True,'commonScroll':True},geometry

def check_workspace_frame(page,width):
 frame=page.locator('#moderno-reui-shell [data-reui-workspace-frame][data-slot="frame"]')
 expect(frame).to_be_visible()
 geometry=frame.evaluate("""element=>{
  const box=element.getBoundingClientRect();
  const sidebar=document.querySelector('#moderno-reui-shell [data-slot=sidebar-inner]');
  const nav=sidebar?.getBoundingClientRect();
  const style=getComputedStyle(element);
  return {top:box.top,bottom:box.bottom,right:innerWidth-box.right,nav:nav?.height?{top:nav.top,bottom:nav.bottom,left:nav.left}:null,
    borders:[style.borderTopWidth,style.borderRightWidth,style.borderBottomWidth,style.borderLeftWidth],
    corners:[style.borderTopLeftRadius,style.borderTopRightRadius,style.borderBottomRightRadius,style.borderBottomLeftRadius]};
 }""")
 assert all(float(value.removesuffix('px'))>0 for value in geometry['borders']+geometry['corners']),geometry
 assert geometry['right']>0,geometry
 if width>=768 and geometry['nav']:
  nav=geometry['nav']
  assert abs(geometry['top']-nav['top'])<=1 and abs(geometry['bottom']-nav['bottom'])<=1,geometry
  assert abs(geometry['right']-nav['left'])<=1,geometry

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
    window.profilePhoto='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=';
    state.sessionUser={name:'Persona ficticia',mail:'persona@example.invalid',prov:'email',avatar:profilePhoto};
    state.onboarded=true;state.myRole='admin';_accessRole='admin';_accessLoading=false;
    state.account.name='Estudio ficticio';state.account.apiToken='';state.account.billContacts=[];
    BRAND.cm.name='Espacio ficticio';
    const project=structuredClone(state.projects[0]);
    Object.assign(project,{id:9001,num:'PR-9001',name:'Proyecto ficticio',tpl:false,client:'Cliente ficticio',brand:'cm',files:[{id:'text-original',name:'Contrato ficticio.txt',body:'Texto ficticio'},{id:'plan-original',cat:'plano',name:'Plano ficticio.pdf',data:'data:application/pdf;base64,ZmljdGl0aW91cw=='},{id:'image-original',cat:'plano',name:'Imagen ficticia.png',data:'data:image/png;base64,ZmljdGl0aW91cw=='},'Archivo histórico.txt'],notes:'Nota histórica ficticia',rooms:[{id:8001,kind:'estancia',name:'Estancia ficticia',sections:[{id:'section-fixture',name:'General',items:[]}]}],tasks:[{id:'task-fixture',title:'Tarea ficticia',type:'Diseño',col:'pend',who:['Persona ficticia'],amount:null,acc:false,subs:[],comments:[],files:[]}],links:{drive:'',rayon:''}});
    state.projects=[project,...[9002,9003,9004,9005].map(id=>({...structuredClone(project),id,num:'PR-'+id,name:'Proyecto '+id}))];
    state.projects[0].tasks[0].assignees=['Persona ficticia'];
    for(const id of [9005,9003,9004,9002,9001])homeRemember(id);
    state.clients=[{name:'Cliente ficticio',type:'Cliente',brand:'cm',email:'cliente@example.invalid'},{name:'Persona ficticia',type:'Team',brand:'cm',email:'persona@example.invalid'}];
    state.users=[{name:'Persona ficticia',email:'persona@example.invalid',role:'Administrador'}];
    state.entries=[];state.invoices=[];state.quotes=[];state.library=[];state.catalog=[];state.docs=[];state.notifs=[{txt:'Aviso ficticio',when:'Hoy',read:false}];
    window.originalMain=document.querySelector('.main');
    applySessionUI();drawBrandSwitch();showLogin(false);routeParse();go(state.view);
   }""")
   header=page.locator('#desktop-header')
   breadcrumb=header.locator('[data-slot=breadcrumb]')
   expect(breadcrumb).to_have_count(0)
   if width>=768:expect(header).to_be_hidden()
   else:assert header.bounding_box()['height']==48
   welcome=page.locator('[data-workspace-screen=home]').get_by_role('heading',name='¿En qué puedo ayudarte?')
   expect(welcome).to_be_visible()
   check_manrope(welcome,'24px','600','32px')
   expect(page.get_by_text('Escribe un mensaje para el Secretario',exact=False)).to_have_count(0)
   assert page.url==origin+'/es/'
   check_workspace_frame(page,width)
   check_workspace_scroll(page)
   expect(page.locator('[data-slot=sidebar-inset]')).to_have_css('background-color','rgb(255, 255, 255)')
   expect(page.locator('[data-reui-workspace-frame]')).to_have_css('background-color','rgb(255, 255, 255)')
   drawer=page.get_by_role('dialog',name='Navegación')
   if width<768:page.get_by_role('button',name='Abrir menú').click()
   menu=drawer if width<768 else page.locator('#moderno-reui-shell [data-slot=sidebar][data-variant=floating]')
   active=menu.get_by_role('button',name='Secretario')
   expect(active).to_have_attribute('aria-current','page')
   check_light_navigation(active,selected=True)
   expect(active).to_have_css('font-weight','600')
   expect(active).to_have_css('font-size','12px')
   main=menu.locator('[data-slot=sidebar-content] > [data-slot=sidebar-group]')
   label=main.locator('[data-slot=sidebar-group-label]')
   expect(label).to_have_text('Workspace')
   expect(main.locator('[data-slot=sidebar-menu-button]')).to_have_text([name for name,_ in main_routes])
   for name,slug in main_routes:
    check_route_icon(main.get_by_role('button',name=name,exact=True),slug,selected=slug=='secretario')
   assert label.bounding_box()['y']>main.get_by_role('button',name='Secretario').bounding_box()['y']
   office=main.get_by_role('button',name='Oficina',exact=True)
   projects=main.get_by_role('button',name='Proyectos',exact=True)
   expect(office).to_have_attribute('aria-expanded','false')
   expect(projects).to_have_attribute('aria-expanded','true')
   office.click()
   expect(main.locator('#subnav-oficina')).to_be_visible()
   expect(main.locator('#subnav-oficina').get_by_role('button',name='Calendario',exact=True)).to_have_count(0)
   expect(main.locator('#subnav-oficina').get_by_role('button',name='Ver Oficina',exact=True)).to_have_count(0)
   office.click()
   assert label.bounding_box()['y']<projects.bounding_box()['y']
   project_group=projects.locator('xpath=ancestor::*[@data-slot="sidebar-menu-item"][1]').bounding_box()
   assert office.bounding_box()['y']>=project_group['y']+project_group['height']+8
   expect(menu.get_by_role('button',name='Ver todos los proyectos',exact=True)).to_be_visible()
   expect(menu.locator('[data-slot=sidebar-content] > div:last-child [data-slot=sidebar-menu-button]')).to_have_text(['Plantillas','Tutoriales','Documentación','Soporte'])
   first_row=menu.locator('[data-slot=sidebar-header]')
   assert first_row.locator('img[src*="moderno_app_simbolo_negro.svg"]:visible').count()==1
   assert 'Moderno.app' in first_row.inner_text()
   expect(menu.locator('[data-slot=sidebar-footer] [data-slot=separator]')).to_have_count(1)
   tasks=main.get_by_role('button',name='Tareas',exact=True)
   check_light_navigation(tasks)
   if width==1440:
    tasks.hover()
    expect(tasks).to_have_css('background-color','rgb(245, 245, 245)')
    expect(tasks).to_have_css('color','rgb(74, 74, 74)')
    check_route_icon(tasks,'tareas')
    check_light_navigation(active,selected=True)
   assert tasks.bounding_box()['height']==32
   expect(tasks).to_have_css('font-size','12px')
   profile=menu.locator('[data-slot=sidebar-footer]').get_by_role('button',name='Perfil')
   assert profile.bounding_box()['height']==48
   assert profile.bounding_box()['y']>tasks.bounding_box()['y']
   search_button=menu.get_by_role('button',name='Buscar proyecto',exact=True)
   assert search_button.bounding_box()['height']==32
   expect(search_button).to_have_css('font-size','12px')
   project_rows=menu.locator('#subnav-proyectos > [data-slot=sidebar-menu-sub-item]')
   expect(project_rows.nth(0).get_by_role('button',name='Buscar proyecto',exact=True)).to_be_visible()
   all_projects=project_rows.nth(1).get_by_role('button',name='Ver todos los proyectos',exact=True)
   expect(all_projects).to_be_visible()
   expect(all_projects).to_have_css('font-size','12px')
   projects.click()
   expect(search_button).to_have_count(0)
   projects.click()
   expect(search_button).to_be_visible()
   center=page.locator('#moderno-notifications')
   bell=center.locator('button[data-notification-trigger]')
   expect(bell).to_be_visible()
   expect(bell).to_have_attribute('aria-label',re.compile(r'^Notificaciones \([1-9]\d*\)$'))
   profile.click()
   logout=page.get_by_role('menuitem',name='Cerrar sesión')
   expect(logout).to_be_visible()
   expect(page.locator('#moderno-shell-popups [role=menu]')).to_have_css('background-color','rgb(255, 255, 255)')
   check_light_navigation(logout)
   expect(logout.locator('svg')).to_have_css('color','rgb(74, 74, 74)')
   page.get_by_role('menuitem',name='Notificaciones',exact=True).click()
   expect(center.get_by_role('menu')).to_contain_text('Aviso ficticio')
   center.get_by_role('menuitem',name='Marcar todas como leídas').click()
   expect(center.get_by_role('button',name='Notificaciones',exact=True)).to_be_visible()
   expect(center.get_by_role('menu').get_by_text('No tienes notificaciones nuevas', exact=True)).to_be_visible()
   page.keyboard.press('Escape')
   expect(center.get_by_role('menu')).to_be_hidden()
   expect(header.locator('[data-slot=breadcrumb-link]')).to_have_count(0)
   assert 'Moderno Manrope' in header.evaluate('e=>getComputedStyle(e).fontFamily')
   assert page.evaluate("document.querySelector('.main')===originalMain")
   assert header.locator('.ha-team-group,.ha-component-host,[data-profile-trigger]').count()==0
   expect(header.locator('#moderno-notifications')).to_have_count(0 if width>=768 else 1)
   assert page.locator('.topbar button:has(#nBadge)').is_hidden()
   if width>=768:
    gap=menu.locator('[data-slot=sidebar-gap]')
    assert gap.bounding_box()['width']==260
    assert page.locator('[data-reui-workspace]').bounding_box()['x']>=gap.bounding_box()['width']-1
    expect(menu.locator('[data-slot=sidebar-inner]')).to_be_visible()
    expect(page.locator('[data-slot=sidebar-inset]')).to_be_visible()
    menu.get_by_role('button',name='Comprimir menú lateral').click()
    expand=menu.get_by_role('button',name='Desplegar menú lateral')
    expect(expand).to_be_focused()
    page.wait_for_function("document.querySelector('[data-slot=sidebar-gap]').getBoundingClientRect().width===64")
    check_workspace_frame(page,width)
    check_workspace_scroll(page)
    expect(main.get_by_role('button',name='Tareas',exact=True)).to_be_visible()
    expect(profile).to_be_visible()
    calendar_button=main.get_by_role('button',name='Calendario',exact=True)
    calendar_button.click()
    check_route_icon(calendar_button,'calendario',selected=True)
    check_route_icon(active,'secretario')
    expect(breadcrumb).to_have_count(0)
    if width==1440:
     projects.press('Enter')
     project_menu=page.get_by_role('menu')
     expect(project_menu.get_by_role('menuitem').first).to_have_text('Buscar proyecto')
     expect(project_menu.get_by_role('menuitem').nth(1)).to_have_text('Ver todos los proyectos')
     project_menu.get_by_role('menuitem',name='Buscar proyecto',exact=True).click()
     collapsed_finder=page.get_by_role('dialog',name='Buscar proyecto')
     expect(collapsed_finder.get_by_role('textbox',name='Buscar proyecto')).to_be_focused()
     page.keyboard.press('Escape')
     expect(collapsed_finder).to_be_hidden()
    expand.press('Enter')
    expect(menu.get_by_role('button',name='Comprimir menú lateral')).to_be_visible()
    expect(main.get_by_role('button',name='Calendario',exact=True)).to_have_attribute('aria-current','page')
    expect(page.locator('[data-workspace-screen=calendario] [data-slot=event-calendar]')).to_be_visible()
    check_workspace_frame(page,width)
   else:
    trigger=page.get_by_role('button',name='Abrir menú')
    trigger.click()
    sheet=page.get_by_role('dialog',name='Navegación')
    expect(sheet).to_be_visible()
    assert sheet.get_attribute('data-slot')=='sidebar'
    assert sheet.get_attribute('data-side')=='left'
    assert sheet.get_attribute('data-mobile')=='true'
    assert 0<sheet.bounding_box()['width']<=min(width,384)+1
    if width==390:
     profile=sheet.get_by_role('button',name='Perfil')
     profile.click()
     account_menu=page.locator('#moderno-shell-popups').get_by_role('menu')
     expect(account_menu.get_by_role('menuitem',name='Integraciones')).to_be_visible()
     bounds=account_menu.bounding_box()
     assert bounds['x']>=0 and bounds['x']+bounds['width']<=width
     assert bounds['y']+bounds['height']<=profile.bounding_box()['y']
     page.keyboard.press('Escape')
     expect(account_menu).to_be_hidden()
     expect(sheet).to_be_visible()
    calendar=sheet.get_by_role('button',name='Calendario',exact=True)
    calendar.click()
    expect(breadcrumb).to_have_count(0)
    expect(sheet).to_be_hidden()
    expect(page.locator('[data-workspace-screen=calendario] [data-slot=event-calendar]')).to_be_visible()
    trigger.click()
    expect(sheet).to_be_visible()
    expect(calendar).to_have_attribute('aria-current','page')
    page.keyboard.press('Escape')
    expect(trigger).to_be_focused()
    expect(sheet).to_be_hidden()
   if width==1440:
    calendar=page.locator('[data-workspace-screen=calendario]')
    calendar.locator('[data-slot=event-calendar-toolbar]').get_by_role('button',name='Añadir evento',exact=True).click()
    sheet=page.get_by_role('dialog',name='Nuevo evento')
    sheet.get_by_placeholder('Título del evento').fill('Cita ficticia ReUI')
    sheet.get_by_role('button',name='Crear evento',exact=True).click()
    expect(sheet).to_be_hidden()
    page.wait_for_function("state.cal.events.some(event=>event.title==='Cita ficticia ReUI')")
    event=calendar.get_by_text('Cita ficticia ReUI',exact=True).first
    expect(event).to_be_visible()
    event.click()
    page.get_by_role('button',name='Editar',exact=True).click()
    page.get_by_placeholder('Título del evento').fill('Cita ficticia actualizada')
    page.get_by_role('button',name='Guardar',exact=True).click()
    page.wait_for_function("state.cal.events.some(event=>event.title==='Cita ficticia actualizada')")
   if width<768:
    page.get_by_role('button',name='Abrir menú').click()
    menu.get_by_role('button',name='Buscar proyecto',exact=True).click()
   elif width==900:
    search_button.click()
   else:
    page.keyboard.press('Control+k')
   finder=page.get_by_role('dialog',name='Buscar proyecto')
   search=finder.get_by_role('textbox',name='Buscar proyecto')
   expect(search).to_be_focused()
   search.fill('PR-9001')
   expect(finder.get_by_role('link',name='Abrir proyecto PR-9001 Proyecto ficticio')).to_be_visible()
   search.press('Enter')
   expect(page.locator('#project-window-bar').get_by_role('tab',selected=True)).to_have_text('PR-9001 Proyecto ficticio')
   expect(breadcrumb).to_have_count(0)
   expect(finder).to_be_hidden()
   if width<768:page.get_by_role('button',name='Abrir menú').click()
   projects=menu.get_by_role('button',name='Proyectos',exact=True)
   if projects.get_attribute('aria-expanded')=='false':projects.click()
   menu.get_by_role('button',name='Ver todos los proyectos',exact=True).click()
   expect(page).to_have_url(origin+'/es/proyectos')
   expect(breadcrumb).to_have_count(0)
   expect(page.locator('#project-window-bar')).to_be_visible()
   if width<768:page.get_by_role('button',name='Abrir menú').click()
   current_projects=menu.get_by_role('button',name='Ver todos los proyectos',exact=True)
   expect(current_projects).to_have_attribute('aria-current','page')
   check_light_navigation(current_projects,selected=True,submenu=True)
   check_route_icon(projects,'proyectos',selected=True)
   if width==1440:
    menu.get_by_role('button',name='Comprimir menú lateral').click()
    projects.press('Enter')
    current_project_item=page.get_by_role('menuitem',name='Ver todos los proyectos',exact=True)
    expect(current_project_item).to_have_attribute('aria-current','page')
    check_light_navigation(current_project_item,selected=True,submenu=True)
    page.keyboard.press('Escape')
    menu.get_by_role('button',name='Desplegar menú lateral').click()
   page.get_by_role('button',name='Secretario').click()
   expect(page.locator('[data-workspace-screen=home]').get_by_role('heading',name='¿En qué puedo ayudarte?')).to_be_visible()
   # The three official blocks replace the panels on their normal routes.
   chat=page.locator('[data-workspace-screen=home]')
   editor=chat.locator('textarea')
   expect(chat.get_by_text('Moderno AI se puede equivocar. Los datos del área de trabajo no se utilizan para entrenar modelos.',exact=True)).to_be_visible()
   expect(chat.get_by_text('ReUI Chat can make mistakes.',exact=False)).to_have_count(0)
   editor.focus()
   expect(editor).to_be_focused()
   assert editor.evaluate("""e=>{
    const input=getComputedStyle(e),group=getComputedStyle(e.closest('[data-slot=input-group]'));
    return input.outlineStyle==='none'&&input.borderTopWidth==='0px'&&input.boxShadow==='none'&&group.boxShadow==='none';
   }""")
   expect(chat.locator('[data-slot=input-group]').filter(has=page.locator('#ai-chat-1-composer'))).to_have_css('outline-style','none')
   editor.fill('Mensaje ficticio de la sesión')
   editor.press('Enter')
   expect(chat.get_by_text('Mensaje ficticio de la sesión',exact=True).last).to_be_visible()
   expect(chat.get_by_text('El Secretario aún no está conectado.',exact=False)).to_be_visible()
   if width<768:page.get_by_role('button',name='Abrir menú').click()
   menu.get_by_role('button',name='Tareas',exact=True).click()
   if width==1440:check_route_icon(tasks,'tareas',selected=True)
   board=page.locator('[data-workspace-screen=workspace]')
   expect(board.locator('[data-slot=kanban-board]')).to_be_visible()
   expect(board.get_by_text('Tarea ficticia',exact=True).first).to_be_visible()
   check_manrope(board.get_by_role('heading',name='Tareas',exact=True),'16px','600','24px')
   check_manrope(board.locator('[data-slot=item-title]').first,'13px','600','20px')
   card=board.locator('[data-slot=kanban-item-handle]').filter(has_text='PR-9001')
   photo=card.locator('[data-slot=avatar] img')
   expect(photo).to_have_attribute('src',page.evaluate('profilePhoto'))
   assert photo.evaluate('img=>img.complete&&img.naturalWidth>0')
   if width==1440:
    peer=board.locator('[data-slot=kanban-item-handle]').filter(has_text='PR-9002')
    page.evaluate("""()=>{
     state.users.push({name:'Compañera ficticia',email:'compañera@example.invalid'});
     state.projects[1].tasks[0].assignees=['Compañera ficticia'];
     window.peerPresent=true;
     teamPresence={snapshot:()=>({
      study:ESTUDIO_ID,key:state.sessionUser.mail,members:peerPresent?[{user:'peer-fixture',name:'Compañera ficticia',avatar:profilePhoto}]:[],
     })};
     render();
    }""")
    peer_photo=peer.locator('[data-slot=avatar] img')
    expect(peer_photo).to_have_attribute('src',page.evaluate('profilePhoto'))
    page.evaluate("peerPresent=false;document.dispatchEvent(new Event('moderno:team-presence'))")
    expect(peer_photo).to_be_visible()
    expect(board.locator('[data-slot=kanban-item-handle]').filter(has_text='PR-9003').get_by_text('Sin responsable')).to_be_visible()
   expect(page.get_by_role('button',name='Todas las tareas',exact=True)).to_have_count(0)
   board.get_by_role('button',name='Filtros',exact=True).click()
   filter_field=board.get_by_role('searchbox',name='Buscar tareas')
   filter_field.fill('no coincide')
   assert filter_field.evaluate("e=>getComputedStyle(e).boxShadow==='none'&&getComputedStyle(e).outlineStyle==='none'")
   filter_group=board.locator('[data-slot=input-group]').filter(has=page.get_by_role('searchbox',name='Buscar tareas'))
   expect(filter_group).to_have_css('border-color','rgb(212, 212, 212)')
   expect(filter_group).to_have_css('outline-style','none')
   expect(filter_group).to_have_css('box-shadow','none')
   expect(board.get_by_text('Tarea ficticia',exact=True)).to_have_count(0)
   board.get_by_role('button',name='Filtros',exact=True).click()
   if width==1440:
    card=board.locator('[data-slot=kanban-item-handle]').filter(has_text='Tarea ficticia').first
    target=board.locator('[data-slot=kanban-column]').nth(1)
    box=card.bounding_box()
    drop=target.bounding_box()
    page.mouse.move(box['x']+box['width']/2,box['y']+box['height']/2)
    page.mouse.down()
    page.mouse.move(drop['x']+drop['width']/2,drop['y']+drop['height']/2,steps=25)
    page.mouse.up()
    page.wait_for_function("state.projects[0].tasks[0].col==='prog'",timeout=5000)
    expect(target.get_by_text('Tarea ficticia',exact=True)).to_be_visible()
   if width==1440:
    mail_button=main.get_by_role('button',name='Mail',exact=True)
    mail_button.click()
    expect(page).to_have_url(origin+'/es/mail')
    check_route_icon(mail_button,'mail',selected=True)
   if width<768:page.get_by_role('button',name='Abrir menú').click()
   menu.get_by_role('button',name='Secretario',exact=True).click()
   expect(chat.get_by_text('Mensaje ficticio de la sesión',exact=True).last).to_be_visible()
   page.evaluate("document.body.classList.add('dark')")
   check_workspace_frame(page,width)
   expect(page.locator('[data-slot=sidebar-inset]')).to_have_css('background-color','rgb(24, 25, 29)')
   expect(page.locator('[data-reui-workspace-frame]')).to_have_css('background-color','rgb(34, 35, 40)')
   if width<768:
    page.get_by_role('button',name='Abrir menú').click()
    logo_scope=page.get_by_role('dialog',name='Navegación')
   else:
    logo_scope=page.locator('#moderno-reui-shell')
   expect(logo_scope.locator('img[src*="moderno_app_simbolo_blanco.svg"]:visible').first).to_be_visible()
   expect(logo_scope.locator('img[src*="moderno_app_simbolo_negro.svg"]:visible')).to_have_count(0)
   dark_active=menu.get_by_role('button',name='Secretario',exact=True)
   expect(dark_active).to_have_css('background-color','rgb(52, 54, 63)')
   expect(dark_active).to_have_css('color','rgb(243, 243, 246)')
   expect(dark_active).to_have_css('font-size','12px')
   for name,slug in main_routes:
    check_route_icon(main.get_by_role('button',name=name,exact=True),slug,selected=slug=='secretario',dark=True)
   if width==1440:
    page.evaluate("history.pushState({},'','/es/oficina?origen=prueba');window.dispatchEvent(new PopStateEvent('popstate'))")
    expect(page).to_have_url(origin+'/es/agenda?origen=prueba')
    trail=header.get_by_role('navigation',name='Ruta de Oficina')
    expect(trail).to_have_count(0)
    expect(page.locator('[data-agenda-grid]').get_by_role('heading',name='Agenda',exact=True)).to_be_visible()
    expect(page.locator('[data-office-view]')).to_have_count(0)
    check_route_icon(office,'oficina',selected=True,dark=True)
    expect(page.locator('[data-reui-workspace-frame]')).to_have_css('border-width','0px')
    page.evaluate("document.body.classList.remove('dark')")
    check_light_navigation(office,selected=True)
    check_light_navigation(menu.get_by_role('button',name='Agenda',exact=True),selected=True,submenu=True)
    profile.click()
    profile_item=page.get_by_role('menuitem',name='Perfil',exact=True)
    profile_item.click()
    page.wait_for_function("SettingsUI.currentSection()==='cuenta'")
    profile.click()
    expect(profile_item).to_have_attribute('aria-current','page')
    check_light_navigation(profile_item,selected=True,submenu=True)
    expect(profile_item.locator('svg')).to_have_css('color','rgb(74, 74, 74)')
    page.keyboard.press('Escape')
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
