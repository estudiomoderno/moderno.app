"""Project management with an isolated fictitious study and optional evidence screenshots."""
from pathlib import Path
import ast,base64,os,re,socket,subprocess,sys,time,urllib.request
from playwright.sync_api import sync_playwright,expect

repo=Path(__file__).resolve().parents[1]
output=Path(sys.argv[1]) if len(sys.argv)>1 else None
if output:output.mkdir(parents=True,exist_ok=True)
setup=next(ast.literal_eval(node.value) for node in ast.parse((repo/'scripts/shopping-loading-browser.test.py').read_text()).body
 if isinstance(node,ast.Assign) and any(isinstance(target,ast.Name) and target.id=='fixture_setup' for target in node.targets))
with socket.socket() as sock:sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
origin=f'http://127.0.0.1:{port}'
server=subprocess.Popen(['node','scripts/dev-server.mjs'],cwd=repo,env=dict(os.environ,PORT=str(port),SUPABASE_URL='https://management-fixture.supabase.co',SUPABASE_ANON_KEY='sb_publishable_offline_fixture_only_no_credentials_49'),stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
opener=urllib.request.build_opener(urllib.request.ProxyHandler({}))
try:
 for _ in range(100):
  try:
   with opener.open(origin,timeout=1) as response:assert 'moderno_pruebas_management-fixture' in response.read().decode()
   break
  except OSError:time.sleep(.05)
 else:raise AssertionError('No se pudo iniciar el entorno aislado')
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path='/usr/bin/chromium' if Path('/usr/bin/chromium').exists() else None,headless=True,args=['--no-sandbox'])
  for width,height in [(1440,1000),(768,1024),(390,844)]:
   page=browser.new_page(viewport={'width':width,'height':height})
   errors=[];page.on('pageerror',lambda error:errors.append(str(error)))
   def route_fixture(route):
    request=route.request
    if not request.url.startswith((origin+'/', 'data:', 'blob:')) or request.method not in ('GET','HEAD'):
     route.abort();return
    if width==1440 and request.url==origin+'/':
     response=route.fetch()
     html=response.text()
     assert html.count('const sb =')==1
     route.fulfill(response=response,body=html.replace('const sb =','let sb =',1));return
    route.continue_()
   page.route('**/*',route_fixture)
   page.goto(origin,wait_until='networkidle');page.evaluate(setup)
   page.evaluate("""()=>{
    ESTUDIO_ID='management-study';state.trash=[];
    const base=structuredClone(state.projects[0]);
    const photo=(i)=>{
     const canvas=document.createElement('canvas');canvas.width=640;canvas.height=480;const ctx=canvas.getContext('2d');
     ctx.fillStyle=['#bc9d76','#7b8c81','#9e8e82','#c9b9a1'][i%4];ctx.fillRect(0,0,640,480);
     ctx.fillStyle='#efe6d6';ctx.fillRect(40,40,360,260);ctx.fillStyle='#554a3b';ctx.fillRect(250,195,330,210);
     ctx.strokeStyle='#eee3ce';ctx.lineWidth=7;ctx.strokeRect(70,80,480,320);ctx.strokeRect(150,145,320,195);
     return canvas.toDataURL('image/jpeg',.65);
    };
    state.projects=Array.from({length:6},(_,i)=>({...structuredClone(base),id:9001+i,num:'PR-'+(i+1),
     name:i===0?'Reforma integral con un nombre de proyecto deliberadamente muy largo':'Reforma ficticia '+(i+1),
     client:i===0?'Cliente ficticio con un nombre compuesto deliberadamente muy largo':i%2?'Cliente ficticio':'',
     status:['En progreso','En revisión','Entregado'][i%3],files:[],folderPhotos:i===5?[]:[photo(i)],
     tasks:Array.from({length:i},(_,j)=>({id:9000+i*10+j,title:'Tarea ficticia '+j,col:j%2?'pend':'listo',due:j%2?'2001-01-01':''}))}));
    state.invoices=[{projectId:9001,ref:'FC-99',total:100}];state.entries=[];go('proyectos');
   }""")
   overview=page.locator('#projects-overview')
   first=overview.locator('[data-project-id="9001"]')
   expect(first).to_be_visible(timeout=12000)
   def menu(row=first):
    row.get_by_role('button',name=re.compile('^Acciones de')).click()
   def screenshot(name):
    if output:
     page.mouse.move(0,0)
     page.screenshot(path=str(output/(name+'-'+str(width)+'.png')),animations='disabled')
   if width>=768:
    assert overview.locator('[data-project-id]').evaluate_all("""cards=>{
      const y=(el)=>el.getBoundingClientRect().y;
      const row=cards.filter(card=>Math.abs(y(card)-y(cards[0]))<1);
      const offsets=card=>['h2','[data-slot=card-content] a'].map(selector=>y(card.querySelector(selector))-y(card));
      return row.length>0&&row.every(card=>card.getBoundingClientRect().height===row[0].getBoundingClientRect().height&&String(offsets(card))===String(offsets(row[0])));
    }""")
   screenshot('tarjetas-claro')
   page.evaluate("document.body.classList.add('dark')")
   expect(overview.locator('.style-nova.dark')).to_have_count(1)
   screenshot('tarjetas-oscuro')
   page.evaluate("document.body.classList.remove('dark')")

   menu();overview.get_by_role('menuitem',name='Personalizar proyecto',exact=True).click()
   dialog=page.get_by_role('dialog',name='Personalizar proyecto',exact=True)
   dialog.get_by_role('button',name='Color #C9DFF2',exact=True).click()
   expect(dialog.get_by_label('Código de color')).to_have_value('#C9DFF2')
   data=page.evaluate("state.projects[2].folderPhotos[0]")
   dialog.locator('#project-photos').set_input_files({'name':'archivo-ficticio.jpg','mimeType':'image/jpeg','buffer':base64.b64decode(data.split(',')[1])})
   expect(dialog.get_by_role('img',name='Foto 2')).to_be_visible()
   dialog.get_by_role('button',name='Quitar foto 1',exact=True).click()
   screenshot('personalizacion')
   dialog.get_by_role('button',name='Guardar cambios',exact=True).click()
   expect(dialog).to_have_count(0)
   assert page.evaluate("state.projects[0].color==='#C9DFF2'&&state.projects[0].folderPhotos.length===1")
   assert page.evaluate("JSON.parse(localStorage.getItem(LS_KEY)).state.projects[0].color")== '#C9DFF2'
   expect(first.locator('img')).to_be_visible()
   first.get_by_text('Abrir proyecto',exact=True).click()
   tabs=page.locator('#project-window-bar')
   expect(tabs.get_by_role('tab',name='Inicio',exact=True)).to_be_visible()
   assert tabs.locator('#project-window-9001').evaluate("tab=>tab.querySelector('[aria-hidden=true]').style.backgroundColor")== 'rgb(201, 223, 242)'
   page.evaluate("projTab('tareas')")
   tabs.get_by_role('tab',name='Inicio',exact=True).click()
   expect(tabs.get_by_role('tab',name='Inicio',selected=True)).to_be_visible()
   tabs.locator('#project-window-9001').click()
   assert page.evaluate("state.projTab==='tareas'")
   tabs.get_by_role('tab',name='Inicio',exact=True).click()

   if width==1440:
    menu();overview.get_by_role('menuitem',name='Duplicar proyecto',exact=True).click()
    copy=page.get_by_role('dialog',name='Duplicar proyecto')
    copy.get_by_label('Nombre del nuevo proyecto').fill('Copia ficticia independiente')
    screenshot('duplicar')
    copy.get_by_role('button',name='Duplicar proyecto',exact=True).click()
    expect(copy).to_have_count(0)
    assert page.evaluate("""()=>{
     const original=state.projects.find(p=>p.id===9001),copy=state.projects.at(-1);
     if(copy.id===original.id||copy.num===original.num||state.invoices.length!==1||copy.client!==null)return false;
     copy.folderPhotos.push('ficticio');
     return original.folderPhotos.length===1&&copy.rooms[0].id!==original.rooms[0].id;
    }""")
    tabs.get_by_role('tab',name='Inicio',exact=True).click()
    menu();overview.get_by_role('menuitem',name='Archivar proyecto',exact=True).click()
    alert=page.get_by_role('alertdialog',name='Archivar proyecto')
    screenshot('archivar')
    alert.get_by_role('button',name='Archivar proyecto',exact=True).click();expect(alert).to_have_count(0)
    overview.get_by_role('button',name='Archivados',exact=True).click()
    expect(first).to_be_visible()
    menu()
    expect(overview.get_by_role('menuitem',name='Eliminar definitivamente',exact=True)).to_have_count(0)
    overview.get_by_role('menuitem',name='Desarchivar proyecto',exact=True).click()
    expect(first).to_have_count(0)
    overview.get_by_role('button',name='Proyectos activos',exact=True).click()
    menu();overview.get_by_role('menuitem',name='Eliminar proyecto',exact=True).click()
    removal=page.get_by_role('alertdialog',name='Eliminar proyecto')
    screenshot('papelera')
    removal.get_by_role('button',name='Eliminar',exact=True).click()
    expect(first).to_have_count(0)
    assert page.evaluate("CLOUD_BLOCKS.proyectos.get().some(p=>p.id===9001&&p.status==='Archivado'&&p.deletedFromProjects)&&state.invoices.length===1")
    assert page.evaluate("JSON.parse(localStorage.getItem(LS_KEY)).state.projects.some(p=>p.id===9001&&p.deletedFromProjects)")
    page.evaluate('trashModal()')
    page.locator('#modalBox').get_by_role('button',name=re.compile('Restaurar')).click()
    page.wait_for_function("state.projects.some(p=>p.id===9001&&p.status==='En progreso'&&!p.deletedFromProjects)")
    page.evaluate('closeModal()')
    expect(first).to_be_visible()
    page.evaluate('''()=>{
      const project=state.projects.find(p=>p.id===9001);
      const originalVersion='2026-12-07T10:00:00Z';
      const exclusiveFile='management-study/archivo-exclusivo-ficticio.pdf';
      project.status='Archivado';
      _cloudSeen.proyectos=originalVersion;
      _cloudHash.proyectos=canon(state.projects);
      cloudFlush=async()=>{};
      cloudPoll=async()=>{};
      window.purgeCalls=[];
      sb={
       rpc:async(name,args)=>{
        purgeCalls.push([name,args]);
        if(args?.p_estudio!=='management-study')throw Error('Estudio ficticio incorrecto');
        if(name==='app_proyectos_borrado_estado')return {data:[]};
        if(args?.p_proyecto!=='9001')throw Error('Identificador ficticio incorrecto');
        if(name==='app_borrar_proyecto_archivado'){
         if(args.p_referencia!=='PR-1'||args.p_version!==originalVersion)throw Error('Confirmación ficticia incorrecta');
         return {data:{proyectos:structuredClone(state.projects.filter(p=>p.id!==9001)),updated_at:'2026-12-07T10:01:00Z'}};
        }
        if(name==='app_archivos_borrado_proyecto')return {data:[exclusiveFile]};
        if(name==='app_fin_borrado_proyecto')return {data:null};
        throw Error('RPC inesperada');
       },
       storage:{from:bucket=>({remove:async paths=>{
        if(bucket!=='archivos'||paths.length!==1||paths[0]!==exclusiveFile)throw Error('Inventario ficticio incorrecto');
        purgeCalls.push(['storage.remove',paths]);return {data:[]};
       }})}
      };
      _accessAttempt++;
      render();
    }''')
    page.wait_for_function('ModernoProjectManagement.stateForOverview().available')
    overview.get_by_role('button',name='Archivados',exact=True).click()
    menu();overview.get_by_role('menuitem',name='Eliminar definitivamente',exact=True).click()
    purge=page.get_by_role('alertdialog',name='Eliminar proyecto definitivamente')
    confirm=purge.get_by_role('button',name='Eliminar definitivamente',exact=True)
    expect(confirm).to_be_disabled()
    reference=purge.get_by_label('Escribe PR-1 para confirmar')
    reference.fill('pr-1');expect(confirm).to_be_disabled()
    reference.fill('PR-1');expect(confirm).to_be_enabled()
    screenshot('eliminacion-definitiva')
    confirm.click();expect(purge).to_have_count(0)
    expect(first).to_have_count(0)
    page.wait_for_function("purgeCalls.some(([name])=>name==='app_fin_borrado_proyecto')")
    assert page.evaluate("purgeCalls.slice(-4).map(([name])=>name).join(',')==='app_borrar_proyecto_archivado,app_archivos_borrado_proyecto,storage.remove,app_fin_borrado_proyecto'")
    assert page.evaluate("!state.projects.some(p=>p.id===9001)&&state.projects.some(p=>p.id===9002)&&state.invoices.some(f=>f.ref==='FC-99')")

   assert not errors,errors
   print(width,'PASS gestión de proyectos, alturas, temas y guardado local aislado',flush=True)
   page.close()
  browser.close()
finally:server.terminate();server.wait(timeout=10)
