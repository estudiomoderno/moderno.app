"""Project index in Base Nova, using fictional records and a disabled backend."""
from pathlib import Path
import ast,os,re,socket,subprocess,time,urllib.request
from playwright.sync_api import sync_playwright,expect
from browser_failure_capture import capture_browser_failure
repo=Path(__file__).resolve().parents[1]
parsed=ast.parse((repo/'scripts/shopping-loading-browser.test.py').read_text())
setup=next(ast.literal_eval(n.value) for n in parsed.body if isinstance(n,ast.Assign) and any(isinstance(t,ast.Name) and t.id=='fixture_setup' for t in n.targets))
with socket.socket() as sock:sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
origin=f'http://127.0.0.1:{port}'
server=subprocess.Popen(['node','scripts/dev-server.mjs'],cwd=repo,env=dict(os.environ,PORT=str(port),SUPABASE_URL='https://minimal-fixture.supabase.co',SUPABASE_ANON_KEY='sb_publishable_offline_fixture_only_no_credentials_187'),stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
opener=urllib.request.build_opener(urllib.request.ProxyHandler({}))
try:
 for _ in range(100):
  try:
   with opener.open(origin,timeout=1) as r:assert 'moderno_pruebas_minimal-fixture' in r.read().decode()
   break
  except OSError:time.sleep(.05)
 else:raise AssertionError('Official isolated server unavailable')
 with sync_playwright() as p, capture_browser_failure(lambda: globals().get('page'), 'proyectos-fallo.png'):
  browser=p.chromium.launch(executable_path='/usr/bin/chromium' if Path('/usr/bin/chromium').exists() else None,headless=True,args=['--no-sandbox'])
  for width,height in [(1920,1080),(1440,1000),(1200,900),(1000,900),(768,1024),(390,844),(320,700)]:
   page=browser.new_page(viewport={'width':width,'height':height},locale='es-ES',timezone_id='Europe/Madrid');errors=[];writes=[];external=[]
   page.on('pageerror',lambda e:errors.append(str(e)))
   def route(r):
    if not r.request.url.startswith(origin+'/'):external.append(r.request.url);r.abort();return
    if r.request.method not in ['GET','HEAD']:writes.append(r.request.method);r.abort();return
    r.continue_()
   page.route('**/*',route);page.goto(origin,wait_until='networkidle')
   page.wait_for_function("typeof sb!=='undefined' && !!window.ModernoProfileComponent?.mountProjectsOverview")
   page.evaluate(setup)
   page.evaluate("""()=>{
    window.makeProjects=n=>{
     const base=window.baseProject||structuredClone(state.projects[0]);window.baseProject=base;
     window.fixtureCover='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGNgAAAAAgABSK+kcQAAAABJRU5ErkJggg==';
     ESTUDIO_ID='00000000-0000-4000-8000-000000000001';window.coverReads=[];
     fileResolveForView=async file=>{coverReads.push(file.data);return fixtureCover;};
     state.projects=Array.from({length:n},(_,i)=>({...structuredClone(base),id:9100+i,num:'PR-'+(9100+i),
      name:i===0?'Casa con nombre muy largo '+ 'arquitectura '.repeat(60):'Casa ficticia '+(i+1),
      client:i%2?'':'Cliente Fictício',status:i%3===0?'En progreso':'Entregado',files:i===0
       ?[{docKind:'portal-cover',type:'image/png',data:'storage://archivos/'+ESTUDIO_ID+'/plano/portada.png',
        body:'{"coverPosition":{"x":35,"y":70}}'}]
       :i===1?[{docKind:'portal-cover',type:'image/png',data:'https://otro-estudio.invalid/portada.png'}]
       :i===2?[{docKind:'portal-cover',type:'image/png',data:'storage://archivos/00000000-0000-4000-8000-000000000002/portada.png'}]
       :[],
      tasks:i%3===0?[{title:'Tarea ya terminada',id:'a',col:'listo'},
       {title:'Tarea pendiente ficticia',id:'b',col:'pend',due:'2000-01-01'}]:[]}));
     state.projQ='';state.showArchived=false;go('proyectos');
    };
    makeProjects(27);window.before=JSON.stringify(state.projects);
   }""")
   overview=page.locator('#projects-overview')
   cards=overview.locator('[data-project-id]')
   toolbar=overview.locator('[data-projects-toolbar]')
   search_group=toolbar.locator('[data-slot=input-group]')
   search=search_group.get_by_role('searchbox',name='Buscar por proyecto o cliente')
   order=toolbar.get_by_role('button',name=re.compile('^Ordenar proyectos:'))
   modes=toolbar.locator('[data-slot=toggle-group]')
   links=overview.get_by_role('link',name=re.compile('^Abrir proyecto PR-'))
   expect(cards).to_have_count(27)
   expect(toolbar).to_be_visible()
   expect(overview.get_by_role('heading',name='Proyectos',exact=True)).to_have_count(0)
   expect(search).to_have_attribute('placeholder','Buscar proyecto')
   expect(search_group.locator('[data-slot=input-group-addon] svg')).to_be_visible()
   expect(toolbar.get_by_role('button',name=re.compile('^Filtros'),include_hidden=True)).to_have_count(0)
   expect(toolbar.get_by_role('button',name='Nuevo proyecto',exact=True)).to_be_visible()
   archived=toolbar.get_by_role('button',name='Archivados',exact=True)
   expect(archived).to_be_visible()
   page.mouse.move(0,0)
   for control in [order,archived]:
    expect(control).to_have_css('background-color','rgb(245, 245, 245)')
    expect(control).to_have_css('border-width','0px')
    expect(control).to_have_css('box-shadow','none')
    control.hover()
    expect(control).to_have_css('background-color','rgb(236, 236, 236)')
    page.mouse.move(0,0)
   expect(modes.get_by_role('button',name='Compacta')).to_have_count(0)
   expect(modes.get_by_role('button',name='Visual')).to_have_attribute('aria-pressed','true')
   expect(modes.get_by_role('button',name='Visual')).to_have_css('background-color','rgb(236, 236, 236)')
   frame=page.locator('#moderno-reui-shell [data-reui-workspace-frame]')
   expect(frame).to_have_css('border-width','0px')
   expect(frame).to_have_css('border-radius','0px')
   expect(frame).to_have_css('box-shadow','none')
   expect(cards.first.locator('[data-slot=badge]').first).to_have_text('En progreso')
   expect(cards.first).to_contain_text('1/2 tareas')
   expect(cards.nth(1)).not_to_contain_text('Sin tareas')
   assert cards.first.evaluate("e=>getComputedStyle(e).fontFamily.includes('Moderno Manrope')")
   assert search_group.evaluate('e=>Math.round(e.getBoundingClientRect().height)')==32
   assert modes.get_by_role('button',name='Visual').evaluate('e=>Math.round(e.getBoundingClientRect().height)')==32
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),width

   ids=links.evaluate_all("items=>items.map(a=>a.getAttribute('href'))")
   modes.get_by_role('button',name='Visual').click()
   expect(cards).to_have_count(27)
   assert links.evaluate_all("items=>items.map(a=>a.getAttribute('href'))")==ids
   photo=cards.first.locator('img')
   expect(photo).to_have_css('object-position','35% 70%')
   assert photo.evaluate('e=>{const b=e.getBoundingClientRect();return Math.abs(b.width/b.height-4/3)<0.02}')
   assert cards.first.locator('[data-slot=card-content]').evaluate('e=>getComputedStyle(e).gap')=='16px'
   assert page.evaluate("coverReads.length>0&&coverReads.every(path=>path.includes(ESTUDIO_ID))")
   expect(cards.nth(1).locator('img')).to_have_count(0)
   expect(cards.nth(2).locator('img')).to_have_count(0)
   modes.get_by_role('button',name='Lista').click()
   page.mouse.move(0,height-1)
   expect(modes.get_by_role('button',name='Lista')).to_have_attribute('aria-pressed','true')
   expect(modes.get_by_role('button',name='Lista')).to_have_css('background-color','rgb(236, 236, 236)')
   expect(overview.locator('[data-slot=data-grid-table]')).to_be_visible()
   expect(links).to_have_count(27)
   assert links.evaluate_all("items=>items.map(a=>a.getAttribute('href'))")==ids
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),width

   order.click()
   order_menu=overview.get_by_role('menu')
   page.mouse.move(0,0)
   expect(order).to_have_css('background-color','rgb(236, 236, 236)')
   order_menu.get_by_role('menuitemradio',name='Referencia descendente').click()
   expect(links.first).to_have_attribute('href',ids[-1])
   search.fill('CLIENTE FICTICIO')
   expect(search_group).to_have_css('border-color','rgb(212, 212, 212)')
   expect(search_group).to_have_css('background-color','rgb(245, 245, 245)')
   expect(links).to_have_count(14)
   for label in ['Visual','Lista']:
    modes.get_by_role('button',name=label).click()
    expect(links).to_have_count(14)
    expect(search).to_have_value('CLIENTE FICTICIO')
   expect(toolbar.get_by_role('button',name='Limpiar búsqueda',exact=True,include_hidden=True)).to_have_count(0)
   search.fill('')
   expect(links).to_have_count(27)

   order.click()
   expect(order_menu.get_by_text('Estado del proyecto',exact=True)).to_be_visible()
   expect(order_menu.get_by_role('menuitemradio',name='Referencia descendente')).to_have_attribute('aria-checked','true')
   order_menu.get_by_role('menuitemcheckbox',name='Con tareas vencidas').click()
   expect(links).to_have_count(9)
   order_menu.get_by_role('menuitem',name='Quitar filtros').click()
   expect(links).to_have_count(27)
   order.click()
   order_menu.get_by_role('menuitemcheckbox',name='Entregado').click()
   expect(links).to_have_count(18)
   order_menu.get_by_role('menuitem',name='Quitar filtros').click()
   expect(links).to_have_count(27)
   expect(links.first).to_have_attribute('href',ids[-1])
   modes.get_by_role('button',name='Visual').click()
   assert page.evaluate('JSON.stringify(state.projects)===before')
   assert links.first.evaluate("e=>{const click=new MouseEvent('click',{bubbles:true,cancelable:true,ctrlKey:true});e.dispatchEvent(click);return !click.defaultPrevented}")
   links.first.focus()
   links.first.press('Space')
   page.wait_for_function('state.currentProject===9126')
   page.evaluate("go('proyectos')")
   expect(modes.get_by_role('button',name='Visual')).to_have_attribute('aria-pressed','true')
   page.locator('#project-window-bar .pw-close[data-project="9126"]').click()
   expect(page.locator('#project-window-9126')).to_have_count(0)
   assert page.evaluate('JSON.stringify(state.projects)===before')

   if width in [1440,390]:
    for scale in [1.25,2]:
     page.evaluate('(scale)=>{document.body.style.zoom=scale}',scale)
     page.wait_for_function('document.documentElement.scrollWidth<=innerWidth+1',timeout=3000)
     assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),(width,scale)
    page.evaluate("document.body.style.zoom='';document.body.classList.add('dark')")
    expect(overview.locator('.style-nova')).to_have_class(re.compile(r'\bdark\b'))
    assert cards.first.evaluate('e=>getComputedStyle(e).backgroundColor!==getComputedStyle(e).color')
    modes.get_by_role('button',name='Visual').click()
    assert cards.first.evaluate('e=>getComputedStyle(e).backgroundColor!==getComputedStyle(e).color')
    modes.get_by_role('button',name='Lista').click()
    expect(overview.locator('[data-slot=data-grid-table]')).to_be_visible()
    modes.get_by_role('button',name='Visual').click()
    page.evaluate("document.body.classList.remove('dark')")

   page.evaluate("makeProjects(360)")
   expect(links).to_have_count(30)
   overview.get_by_role('button',name='Página siguiente').click()
   expect(links.first).to_have_attribute('href','/es/proyecto/9130')
   modes.get_by_role('button',name='Lista').click()
   expect(links.first).to_have_attribute('href','/es/proyecto/9130')
   search.fill('PR-9459')
   expect(links).to_have_count(1)
   expect(links.first).to_have_attribute('href','/es/proyecto/9459')
   search.fill('sin coincidencia')
   expect(overview.get_by_role('status')).to_contain_text('No hay proyectos que coincidan')
   for count in [0,1]:
    page.evaluate('(n)=>makeProjects(n)',count);expect(links).to_have_count(count)
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
   modes.get_by_role('button',name='Visual').click()

   if width in [1440,390]:
    page.evaluate("makeProjects(3);window.before=JSON.stringify(state.projects)")
    overview.get_by_role('button',name=re.compile('^Avisos de PR-9100')).click()
    expect(overview.get_by_role('menuitem',name=re.compile('Tarea pendiente ficticia'))).to_be_visible()
    page.keyboard.press('Escape')
    row=cards.first
    action=row.get_by_role('button',name=re.compile('^Acciones de'))
    action.click()
    overview.get_by_role('menuitem',name='Archivar proyecto',exact=True).click()
    confirmation=page.get_by_role('alertdialog',name='Archivar proyecto')
    confirmation.get_by_role('button',name='Archivar proyecto',exact=True).click()
    expect(cards).to_have_count(2)
    search.fill('PR-9100')
    expect(links).to_have_count(1)
    expect(overview.get_by_role('status')).to_contain_text('Hay coincidencias en proyectos archivados')
    toolbar.get_by_role('button',name='Archivados',exact=True).click()
    expect(overview.get_by_role('heading',name='Proyectos archivados',exact=True)).to_have_count(0)
    expect(toolbar.get_by_role('button',name='Proyectos activos',exact=True)).to_have_attribute('aria-pressed','true')
    expect(search).to_have_value('')
    expect(cards).to_have_count(1)
    expect(cards.first).to_have_attribute('data-project-id','9100')
    action.click()
    overview.get_by_role('menuitem',name='Desarchivar proyecto',exact=True).click()
    expect(cards).to_have_count(0)
    search.fill('PR-9101')
    expect(search).to_have_value('PR-9101')
    toolbar.get_by_role('button',name='Proyectos activos',exact=True).click()
    expect(search).to_have_value('')
    expect(cards).to_have_count(3)
    expect(overview.locator('[data-project-id="9100"]')).to_have_count(1)

    page.evaluate("""()=>{
     state.projects.push({...structuredClone(state.projects[0]),id:9900,num:'PR-9900',brand:'em',name:'Otro espacio'});
     state.projects.push({...structuredClone(state.projects[0]),id:9901,num:'PR-9901',tpl:true,name:'Plantilla ficticia'});
     projectChangeSpace('cm');
    }""")
    expect(cards).to_have_count(3)
    expect(overview.get_by_text('Plantilla ficticia')).to_have_count(0)
    expect(overview.get_by_text('Otro espacio')).to_have_count(0)

    page.evaluate("_accessRole='colaborador';state.myRole='colaborador';render()")
    cards.first.get_by_role('button',name=re.compile('^Acciones de')).click()
    expect(overview.get_by_role('menuitem',name='Eliminar proyecto',exact=True)).to_have_count(0)
    expect(overview.get_by_role('menuitem',name='Archivar proyecto',exact=True)).to_have_count(0)
    overview.get_by_role('menuitem',name='Editar datos',exact=True).click()
    drawer=page.locator('.new-project-sheet-host [data-slot=sheet-content],.new-project-sheet-host [data-project-form]')
    expect(drawer).to_have_accessible_name('Editar proyecto')
    drawer.get_by_role('button',name='Cancelar',exact=True).click()
    expect(drawer).to_have_count(0)
    page.evaluate("_accessRole='admin';state.myRole='admin';render()")
    if width==1440:
     cards.nth(1).get_by_role('button',name=re.compile('^Acciones de')).click()
     overview.get_by_role('menuitem',name='Duplicar proyecto',exact=True).click()
     expect(page.locator('#project-copy-name')).to_have_value('Casa ficticia 2 (copia)')
     page.locator('.new-project-sheet-host').get_by_role('button',name='Cancelar',exact=True).click()
     cards.nth(1).get_by_role('button',name=re.compile('^Acciones de')).click()
     overview.get_by_role('menuitem',name='Eliminar proyecto',exact=True).click()
     expect(page.get_by_role('alertdialog',name='Eliminar proyecto')).to_contain_text('Papelera')
     page.locator('.new-project-sheet-host').get_by_role('button',name='Cancelar',exact=True).click()
     assert page.evaluate('state.projects.some(project=>project.id===9101)')
    overview.get_by_role('button',name='Nuevo proyecto',exact=True).click()
    expect(drawer).to_have_accessible_name('Nuevo proyecto')
    drawer.get_by_role('button',name='Cancelar',exact=True).click()
    expect(drawer).to_have_count(0)

   assert not writes,writes;assert not errors,errors
   assert not any('otro-estudio.invalid' in url for url in external),external
   print(width,'PASS: Nova, visual/lista, portada, búsqueda, filtros, orden, paginación y permisos',flush=True)
   page.close()
  browser.close()
finally:server.terminate();server.wait(timeout=5)
