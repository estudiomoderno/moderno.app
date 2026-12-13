"""PDF, DWG and DXF presentation, native/project layers and revisions with fictional files."""
from pathlib import Path
import ast,base64,os,shutil,socket,subprocess,time,urllib.request
from playwright.sync_api import sync_playwright,expect

repo=Path(__file__).resolve().parents[1]
parsed=ast.parse((repo/'scripts/shopping-loading-browser.test.py').read_text())
setup=next(ast.literal_eval(n.value) for n in parsed.body if isinstance(n,ast.Assign) and any(isinstance(t,ast.Name) and t.id=='fixture_setup' for t in n.targets))
dwg=(repo/'scripts/fixtures/plano-ficticio-2018.dwg').read_bytes() # Generated two-layer model, without project or user data.
older=(repo/'scripts/fixtures/plano-ficticio-2000.dwg').read_bytes()
architecture=(repo/'scripts/fixtures/plano-arquitectura-ficticio.dwg').read_bytes()
def open_plan_uploader(page,sidebar):
 sidebar.get_by_role('button',name='Añadir plano',exact=True).click()
 dialog=page.get_by_role('dialog',name='Añadir plano',exact=True)
 expect(dialog).to_be_visible()
 expect(dialog.get_by_text('O vincula tus planos',exact=True)).to_be_visible()
 expect(dialog.get_by_text('Vinculación aún no disponible.',exact=True)).to_have_count(0)
 expect(dialog.get_by_role('button',name='Vincular plano de Rayon',exact=True)).to_be_enabled()
 expect(dialog.get_by_role('button',name='Vincular AutoCAD',exact=True)).to_be_disabled()
 expect(dialog.locator('input[type=file]')).to_have_attribute('accept','.pdf,.dwg,.dxf')
 with page.expect_file_chooser() as picker:
  dialog.get_by_role('button',name='Subir archivos',exact=True).click()
 assert picker.value.is_multiple()
 return picker.value

def check_dxf_upload_and_revision(page,sidebar):
 dxf=b'0\nSECTION\n2\nENTITIES\n0\nLINE\n8\nMuros\n10\n0\n20\n0\n11\n200\n21\n100\n0\nENDSEC\n0\nEOF\n'
 name='Plano local DXF.dxf'
 open_plan_uploader(page,sidebar).set_files({'name':name,'mimeType':'application/x-autocad','buffer':dxf})
 sidebar.get_by_role('button',name=name,exact=True).click()
 display=page.locator('.studio-plan-display')
 expect(display.locator('h2')).to_have_text(name)
 expect(display.locator('.plan-editor.is-readonly')).to_be_visible()
 page.wait_for_function("""()=>{
  const canvas=document.querySelector('.studio-plan-display .plan-paper canvas');
  if(!canvas||canvas.width<640)return false;
  const pixels=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
  return pixels.some((channel,index)=>index%4===0&&channel<100&&pixels[index+3]===255);
 }""")
 original=page.evaluate("state.projects[0].files.find(file=>file.name==='Plano local DXF.dxf').data")
 sidebar.get_by_role('button',name='Opciones de '+name).click()
 with page.expect_file_chooser() as revision:
  sidebar.get_by_role('menuitem',name='Actualizar plano',exact=True).click()
 revision.value.set_files({'name':'Revisión local DXF.dxf','mimeType':'application/dxf','buffer':dxf.replace(b'200',b'300')})
 expect(display.locator('h2')).to_have_text('Revisión local DXF.dxf')
 records=page.evaluate("state.projects[0].files.filter(file=>file.name.endsWith('DXF.dxf'))")
 assert len(records)==2 and records[0]['data']==original and records[0]['planGroupId']==records[1]['planGroupId']
 assert records[1]['planVersion']==2 and records[1]['data']!=original and records[1]['cli'] is False
 sidebar.get_by_role('button',name='Opciones de Revisión local DXF.dxf').click()
 sidebar.get_by_role('menuitem',name='Versiones anteriores').press('ArrowRight')
 sidebar.get_by_role('menuitem',name='1 · '+name).click()
 expect(display.locator('h2')).to_have_text(name)
 open_plan_uploader(page,sidebar).set_files({'name':'DXF binario.dxf','mimeType':'application/x-autocad','buffer':b'AutoCAD Binary DXF\r\n\x1a\x00'})
 sidebar.get_by_role('button',name='DXF binario.dxf',exact=True).click()
 expect(display.get_by_role('alert')).to_contain_text('Este DXF es binario. Expórtalo como DXF ASCII para verlo aquí.')

def check_wheel_zoom(page,nav):
 for _ in range(4):
  nav.get_by_role('button',name='Acercar',exact=True).click()
 expect(nav).to_contain_text('200%')
 viewport=page.locator('.studio-plan-display .plan-viewport').bounding_box()
 x=round(viewport['x']+viewport['width']*.60)
 y=round(viewport['y']+viewport['height']*.51)
 def anchor():
  bounds=page.locator('.studio-plan-display .plan-paper').bounding_box()
  return [(x-bounds['x'])/bounds['width'],(y-bounds['y'])/bounds['height']]
 before=anchor()
 page.mouse.move(x,y)
 page.mouse.wheel(0,-120)
 expect(nav).to_contain_text('215%')
 assert all(abs(a-b)<.002 for a,b in zip(before,anchor()))
 page.mouse.wheel(0,120)
 expect(nav).to_contain_text('200%')
 assert all(abs(a-b)<.002 for a,b in zip(before,anchor()))
 nav.get_by_role('button',name='Ajustar',exact=True).click()
 expect(nav).to_contain_text('100%')

def check_tab_alignment(page,sidebar):
 tab=page.locator('#project-window-bar .pw-window-host').get_by_role('tab').first
 expect(tab).to_be_visible()
 aligned="""()=>{
  const tab=document.querySelector('#project-window-bar .pw-window-host')?.shadowRoot?.querySelector('[role=tab]');
  const sidebar=document.querySelector('.studio-plan-sidebar');
  return tab&&sidebar&&Math.abs(tab.getBoundingClientRect().left-sidebar.getBoundingClientRect().left)<.5;
 }"""
 page.wait_for_function(aligned)
 expanded=sidebar.bounding_box()['x']
 page.get_by_role('button',name='Comprimir menú lateral',exact=True).click()
 expect(page.get_by_role('button',name='Desplegar menú lateral',exact=True)).to_be_visible()
 page.wait_for_function("edge=>document.querySelector('.studio-plan-sidebar').getBoundingClientRect().left<edge-20",arg=expanded)
 page.wait_for_function(aligned)
 page.get_by_role('button',name='Desplegar menú lateral',exact=True).click()
 page.wait_for_function("edge=>Math.abs(document.querySelector('.studio-plan-sidebar').getBoundingClientRect().left-edge)<.5",arg=expanded)
 page.wait_for_function(aligned)

def check_project_reload(page,pdf):
 page.evaluate("go('proyectos')")
 page.wait_for_function("state.view==='proyectos'")
 page.evaluate("""data=>{
  const base=state.projects[0];
  state.projects=[9100,9101,9102,9103].map(id=>({...base,id,num:'PR-'+id,name:'Proyecto ficticio '+id,files:id===9102?[]:
   [1,2].map(n=>({id:'navigation-'+id+'-'+n,name:'Plano '+id+'-'+n+'.pdf',cat:'plano',type:'application/pdf',data}))}));
  render();
 }""",pdf)
 header=page.locator('#project-window-bar')
 tabs=header.locator('[role=tab][data-project]')
 current_plan=page.locator('.studio-plan-display h2')
 sidebar=page.locator('.studio-plan-sidebar')
 toggle=page.locator('.studio-project-tools').get_by_role('tab',name='Planos',exact=True)
 def open_project(id):
  page.evaluate('id=>projectOpen(id)',id)
  expect(header.get_by_role('tab',name=f'PR-{id} Proyecto ficticio {id}')).to_have_attribute('aria-selected','true')
 def choose_plan(id):
  expect(toggle).to_have_attribute('aria-expanded','true')
  sidebar.get_by_role('button',name=f'Plano {id}-2.pdf',exact=True).click()
  expect(current_plan).to_have_text(f'Plano {id}-2.pdf')
 def expect_tabs(ids):
  expect(tabs).to_have_count(len(ids))
  assert tabs.evaluate_all('nodes=>nodes.map(node=>Number(node.dataset.project))')==ids
 def reload_project(id):
  page.evaluate('persistNow({sync:false})')
  address=page.url
  assert address.endswith(f'/es/proyecto/{id}'),address
  page.reload(wait_until='networkidle')
  assert page.url==address
  expect(header).to_have_count(0)
  page.wait_for_function('!!window.ModernoProjectStudio')
  page.evaluate("""()=>{
   if(sb!==null||state.sessionUser?.id!=='fixture')throw Error('Sesión de prueba requerida');
   ESTUDIO_ID='fixture-study';_accessRole='admin';_accessLoading=false;
   applySessionUI();showLogin(false);render();ModernoProjectStudio.refresh();
  }""")
 open_project(9100)
 choose_plan(9100)
 toggle.click()
 expect(sidebar).to_be_hidden()
 open_project(9101)
 choose_plan(9101)
 open_project(9102)
 expect(page.get_by_text('No hay planos activos.',exact=True)).to_be_visible()
 expect(toggle).to_have_attribute('aria-selected','true')
 open_project(9103)
 open_project(9101)
 expect_tabs([9100,9101,9102,9103])
 header.get_by_role('button',name='Cerrar pestaña de PR-9103 Proyecto ficticio 9103',exact=True).click()
 expect_tabs([9100,9101,9102])
 reload_project(9101)
 expect_tabs([9100,9101,9102])
 expect(header.get_by_role('tab',name='PR-9101 Proyecto ficticio 9101')).to_have_attribute('aria-selected','true')
 expect(current_plan).to_have_text('Plano 9101-2.pdf')
 expect(toggle).to_have_attribute('aria-expanded','true')
 open_project(9100)
 expect(current_plan).to_have_text('Plano 9100-2.pdf')
 expect(toggle).to_have_attribute('aria-expanded','false')
 open_project(9102)
 expect(page.get_by_text('No hay planos activos.',exact=True)).to_be_visible()
 for study,user in [('fixture-study','otra-persona'),('otro-estudio','fixture')]:
  page.evaluate("""([study,user])=>{ESTUDIO_ID=study;state.sessionUser.id=user;go('proyectos');}""",[study,user])
  expect_tabs([])
  open_project(9100)
  expect(current_plan).to_have_text('Plano 9100-1.pdf')
  expect(toggle).to_have_attribute('aria-expanded','true')
 page.evaluate("""()=>{ESTUDIO_ID='fixture-study';state.sessionUser.id='fixture';go('proyectos');}""")
 expect_tabs([9100,9101,9102])
 open_project(9100)
 expect(current_plan).to_have_text('Plano 9100-2.pdf')
 expect(toggle).to_have_attribute('aria-expanded','false')
 open_project(9102)
 header.get_by_role('button',name='Cerrar pestaña de PR-9102 Proyecto ficticio 9102',exact=True).click()
 expect_tabs([9100,9101])
 expect(header.get_by_role('tab',name='PR-9101 Proyecto ficticio 9101')).to_have_attribute('aria-selected','true')
 reload_project(9101)
 expect_tabs([9100,9101])
 expect(current_plan).to_have_text('Plano 9101-2.pdf')
 print('PASS: recarga real, orden, proyecto activo, selección, panel y separación por usuario y estudio.',flush=True)

def check_task_location(page,pdf):
 page.evaluate("""file=>{
  document.body.classList.remove('dark');
  const project=state.projects[0];
  project.files=[{id:'tasks-plan-1',name:'Plano de tareas.pdf',cat:'plano',data:file,type:'application/pdf',planGroupId:'task-plans',planVersion:1}];
  project.obraPlanos=[];
  project.tasks=[{id:9501,title:'Tarea para ubicar',col:'pend',description:'Descripción original',assignees:[],
   comments:[{cid:'sample',who:'Equipo ficticio',txt:'Comentario previo',when:'Hoy'}],files:['Acta de prueba.pdf']}];
  render();
 }""",pdf)
 dock=page.locator('.studio-project-tools')
 dock.get_by_role('tab',name='Tareas',exact=True).click()
 board=page.locator('.studio-task-board')
 card=board.get_by_role('button',name='Tarea para ubicar',exact=True)
 card.click()
 detail=page.get_by_role('dialog',name='Detalle de tarea',exact=True)
 description=detail.get_by_role('button',name='Editar Descripción',exact=True)
 expect(description).to_have_text('Descripción original')
 expect(detail.get_by_text('Comentario previo',exact=True)).to_be_visible()
 attachments=detail.get_by_role('region',name='Archivos adjuntos',exact=True)
 expect(attachments.get_by_text('Acta de prueba.pdf',exact=True)).to_be_visible()
 expect(attachments.get_by_role('button',name='Abrir Acta de prueba.pdf',exact=True)).to_have_count(0)
 detail.get_by_role('button',name='Editar Descripción',exact=True).click()
 detail.get_by_role('textbox',name='Descripción',exact=True).fill('Descripción actualizada')
 page.evaluate("state.projects[0]=structuredClone(state.projects[0]);render()")
 expect(detail.get_by_role('textbox',name='Descripción',exact=True)).to_have_value('Descripción actualizada')
 detail.get_by_role('button',name='Guardar Descripción',exact=True).click()
 expect(description).to_have_text('Descripción actualizada')
 detail.get_by_role('textbox',name='Nuevo comentario',exact=True).fill('Comentario desde Sheet 9')
 detail.get_by_role('button',name='Comentar',exact=True).click()
 expect(detail.get_by_text('Comentario desde Sheet 9',exact=True)).to_be_visible()
 detail.get_by_role('button',name='Ubicar en plano',exact=True).click()
 expect(detail).to_have_count(0)
 sidebar=page.locator('.studio-plan-sidebar')
 if page.locator('.studio-plan-display h2').inner_text()!='Plano de tareas.pdf':
  sidebar.get_by_role('button',name='Plano de tareas.pdf',exact=True).click()
 expect(page.locator('.studio-plan-display h2')).to_have_text('Plano de tareas.pdf')
 nav=page.locator('.studio-plan-navigation')
 nav.get_by_role('button',name='Página siguiente',exact=True).click()
 expect(nav).to_contain_text('2 de 2')
 viewer=page.locator('.studio-plan-display')
 expect(viewer.locator('.plan-editor')).to_have_attribute('data-task-placement','')
 canvas=viewer.locator('.plan-sheet canvas+canvas')
 def point(x,y,right=False):
  box=canvas.bounding_box()
  page.mouse.click(box['x']+box['width']*x,box['y']+box['height']*y,button='right' if right else 'left')
 point(.45,.45)
 marker=viewer.get_by_role('button',name='Abrir tarea: Tarea para ubicar',exact=True)
 expect(marker).to_be_visible()
 icon=marker.locator('img')
 expect(icon).to_have_attribute('src','/brand/planos/check-square-offset-light.svg')
 expect(icon).to_have_js_property('complete',True)
 first=page.evaluate("state.projects[0].tasks[0].planLocation")
 assert first['page']==2 and first['fileId']=='id:tasks-plan-1' and first['revision'].startswith('sha256:'),first
 assert abs(first['x']-.45)<.01 and abs(first['y']-.45)<.01,first
 expect(icon).to_have_css('width','20px')
 expect(icon).to_have_css('height','20px')
 dims=icon.bounding_box()
 zoom=sidebar.get_by_role('group',name='Zoom del plano')
 zoom.get_by_role('button',name='Acercar',exact=True).click()
 zoom.get_by_role('button',name='Acercar',exact=True).click()
 zoomed=icon.bounding_box()
 # Translated edges can snap differently by up to one device pixel.
 pixel=page.evaluate('1/devicePixelRatio')
 assert all(abs(zoomed[side]-dims[side])<=pixel for side in ('width','height')),(dims,zoomed)
 assert abs(float(marker.evaluate("e=>parseFloat(e.style.left)"))/100-first['x'])<.0001
 zoom.get_by_role('button',name='Ajustar',exact=True).click()
 sidebar.get_by_role('checkbox',name='Tareas',exact=True).click()
 expect(marker).to_have_count(0)
 assert page.evaluate('state.projects[0].tasks[0].planLocation')==first
 sidebar.get_by_role('checkbox',name='Tareas',exact=True).click()
 marker.click()
 expect(description).to_have_text('Descripción actualizada')
 detail.get_by_role('button',name='Cambiar ubicación',exact=True).click()
 expect(detail).to_have_count(0)
 expect(viewer.locator('.plan-editor')).to_have_attribute('data-task-placement','')
 point(.6,.58)
 page.wait_for_function("Math.abs(state.projects[0].tasks[0].planLocation.x-.6)<.01")
 point(.3,.35,True)
 page.get_by_role('menuitem',name='Crear tarea aquí',exact=True).click()
 creation=page.get_by_role('dialog',name='Crear tarea aquí',exact=True)
 creation.get_by_role('textbox',name='Nombre de la tarea',exact=True).fill('Creada en el plano')
 creation.get_by_role('button',name='Crear tarea',exact=True).click()
 expect(creation).to_have_count(0)
 created=viewer.get_by_role('button',name='Abrir tarea: Creada en el plano',exact=True)
 expect(created).to_be_visible()
 assert page.evaluate("state.projects[0].tasks.length===2&&state.projects[0].tasks[1].planLocation.page===2")
 nav.get_by_role('button',name='Página anterior',exact=True).click()
 expect(nav).to_contain_text('1 de 2')
 expect(created).to_have_count(0)
 dock.get_by_role('tab',name='Tareas',exact=True).click()
 board.get_by_role('button',name='Creada en el plano',exact=True).click()
 detail.get_by_role('button',name='Ver en plano',exact=True).click()
 expect(created).to_be_visible()
 expect(nav).to_contain_text('2 de 2')
 created.click()
 detail.get_by_role('button',name='Quitar ubicación',exact=True).click()
 expect(detail.get_by_role('button',name='Ubicar en plano',exact=True)).to_be_visible()
 expect(created).to_have_count(0)
 assert page.evaluate("state.projects[0].tasks.length===2&&!state.projects[0].tasks[1].planLocation")
 detail.get_by_role('button',name='Cerrar detalle',exact=True).click()
 expect(detail).to_have_count(0)
 page.evaluate("state.projects[0].files.push({...state.projects[0].files[0],id:'tasks-plan-2',name:'Revisión de tareas.pdf',planVersion:2});render()")
 sidebar.get_by_role('button',name='Revisión de tareas.pdf',exact=True).click()
 expect(viewer.locator('h2')).to_have_text('Revisión de tareas.pdf')
 nav.get_by_role('button',name='Página siguiente',exact=True).click()
 expect(nav).to_contain_text('2 de 2')
 expect(marker).to_have_count(0)
 sidebar.get_by_role('button',name='Opciones de Revisión de tareas.pdf',exact=True).click()
 sidebar.get_by_role('menuitem',name='Versiones anteriores',exact=True).press('ArrowRight')
 sidebar.get_by_role('menuitem',name='1 · Plano de tareas.pdf',exact=True).click()
 expect(marker).to_be_visible()
 page.evaluate("""()=>{
  const p=state.projects[0];p.events=[{id:'visita-plano',cat:'diario-obra',date:'2026-10-24',createdBy:'Ficticia',txt:'Revisar el encuentro',files:[
   {id:'foto-plano',name:'Encuentro.png',type:'image/png',data:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jzS0AAAAASUVORK5CYII='}]}];
  render();
 }""")
 dock.get_by_role('tab',name='Diario de obra',exact=True).click()
 diary=page.locator('.studio-diary-host')
 diary.get_by_role('button',name='Acciones de la foto Encuentro.png',exact=True).click()
 diary.get_by_role('menuitem',name='Crear tarea',exact=True).click()
 photo_sheet=page.get_by_role('dialog',name='Crear tarea desde la foto',exact=True)
 photo_sheet.get_by_role('textbox',name='Nombre de la tarea',exact=True).fill('Revisar encuentro desde Diario')
 photo_sheet.get_by_role('button',name='Ubicar en plano',exact=True).click()
 expect(photo_sheet).to_have_count(0)
 expect(viewer.locator('.plan-editor')).to_have_attribute('data-task-placement','')
 point(.5,.4)
 linked=viewer.get_by_role('button',name='Abrir tarea: Revisar encuentro desde Diario',exact=True)
 expect(linked).to_be_visible()
 linked.click()
 expect(detail.get_by_role('button',name='Abrir Encuentro.png',exact=True)).to_be_enabled()
 detail.get_by_role('button',name='Cerrar detalle',exact=True).click()
 expect(detail).to_have_count(0)
 dock.get_by_role('tab',name='Diario de obra',exact=True).click()
 expect(diary.get_by_role('button',name='Revisar encuentro desde Diario',exact=True)).to_be_visible()
 assert page.evaluate("state.projects[0].tasks.filter(t=>t.title==='Revisar encuentro desde Diario'&&t.planLocation).length===1")
 print('PASS: Sheet 9, anclaje por revisión y página, movimientos, capa y creación sin duplicados.',flush=True)

with socket.socket() as sock:sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
origin=f'http://127.0.0.1:{port}'
server=subprocess.Popen(['node','scripts/dev-server.mjs'],cwd=repo,env=dict(os.environ,PORT=str(port),SUPABASE_URL='https://plans-fixture.supabase.co',SUPABASE_ANON_KEY='sb_publishable_offline_fixture_only_no_credentials_49'),stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
opener=urllib.request.build_opener(urllib.request.ProxyHandler({}))
try:
 for _ in range(100):
  try:
   with opener.open(origin,timeout=1) as r:assert 'moderno_pruebas_plans-fixture' in r.read().decode()
   break
  except OSError:time.sleep(.05)
 else:raise AssertionError('Official isolated server unavailable')
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or shutil.which('chromium'),headless=True,args=['--no-sandbox'])
  for width,height in [(1440,900),(768,1024),(390,844)]:
   page=browser.new_page(viewport={'width':width,'height':height});errors=[];writes=[];requests=[]
   page.on('request',lambda request:requests.append(request.url))
   page.on('pageerror',lambda error:errors.append(str(error)))
   def route(request):
    if request.request.url.startswith(('data:','blob:')):request.continue_();return
    if not request.request.url.startswith(origin+'/'):request.abort();return
    if request.request.method not in ['GET','HEAD']:writes.append(request.request.method);request.abort();return
    request.continue_()
   page.route('**/*',route);page.goto(origin,wait_until='networkidle');page.evaluate(setup)
   page.evaluate("""()=>{
    ESTUDIO_ID='fixture-study';state.projects[0].files=[];state.projects[0].obraPlanos=[];
    go('proyectos');projectOpen(9001);
    if(state.projTab!=='planos'||sb!==null)throw Error('Required isolated plans view');
   }""")
   pdf=page.evaluate("""async ()=>{
    const pages=[];
    for(let i=0;i<2;i++){
     const canvas=document.createElement('canvas');canvas.width=700;canvas.height=420;
     const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,700,420);
     ctx.strokeStyle='#222';ctx.strokeRect(40,40,620,340);
     const image=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg'));
     pages.push({width:700,height:420,jpeg:new Uint8Array(await image.arrayBuffer())});
    }
    return await _readDataURL(ModernoPlanEditor.pdf(pages));
   }""")
   pdf_bytes=base64.b64decode(pdf.split(',',1)[1])
   page.wait_for_function('!!window.ModernoProjectStudio')
   page.evaluate('ModernoProjectStudio.refresh()')
   expect(page.get_by_text('No hay planos activos.',exact=True)).to_be_visible(timeout=12000)
   expect(page.locator('.studio-project-tools').get_by_role('tab')).to_have_count(9)
   with page.expect_file_chooser() as picker:
    page.get_by_role('button',name='Subir archivos',exact=True).click()
   picker.value.set_files({'name':'Plano de prueba.pdf','mimeType':'application/pdf','buffer':pdf_bytes})
   nav=page.locator('.studio-plan-navigation')
   toggle=page.locator('.studio-project-tools').get_by_role('tab',name='Planos',exact=True)
   sidebar=page.locator('.studio-plan-sidebar')
   expect(toggle).to_have_attribute('aria-expanded','true')
   expect(sidebar.get_by_role('button',name='Plano de prueba.pdf',exact=True)).to_be_visible()
   toggle.click()
   expect(nav).to_contain_text('1 de 2')
   assert any('/brand/document-pdf/pdf.worker.js' in url for url in requests),requests
   assert not any('cdnjs.cloudflare.com' in url and 'pdf' in url for url in requests),requests
   nav.get_by_role('button',name='Página siguiente',exact=True).click()
   expect(nav).to_contain_text('2 de 2')
   if width==1440:check_wheel_zoom(page,nav)
   expect(page.locator('.studio-plan-display>header')).to_be_hidden()
   expect(page.locator('.studio-plan-display .plan-viewer-bar')).to_be_hidden()
   expect(page.locator('.plan-gallery,.studio-plan-toolbar')).to_have_count(0)
   sidebar_zoom=sidebar.get_by_role('group',name='Zoom del plano')
   canvas_zoom=nav.get_by_role('group',name='Zoom del plano')
   expect(canvas_zoom).to_be_visible()
   initial_zoom=canvas_zoom.bounding_box()
   expect(toggle).to_have_attribute('aria-expanded','false')
   expect(sidebar).to_be_hidden()
   toggle.click()
   expect(sidebar.get_by_role('button',name='Plano de prueba.pdf',exact=True)).to_be_visible()
   expect(sidebar.get_by_role('region',name='Capas DWG')).to_have_count(0)
   expect(sidebar.get_by_role('checkbox',name='Tareas',exact=True)).to_be_checked()
   expect(nav).to_contain_text('2 de 2')
   expect(sidebar_zoom).to_be_visible()
   expect(canvas_zoom).to_have_count(0)
   bar=sidebar_zoom.bounding_box()
   panel=sidebar.bounding_box()
   assert abs(bar['x']+bar['width']/2-panel['x']-panel['width']/2)<.5
   assert abs(bar['height']-initial_zoom['height'])<.5,(bar,initial_zoom)
   sizes=sidebar_zoom.evaluate('''element=>{
    const footer=element.parentElement,style=getComputedStyle(footer);
    const inner=footer.getBoundingClientRect().width-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight);
    return {inner,items:[...element.children].map(child=>child.getBoundingClientRect().width)};
   }''')
   assert abs(bar['width']-sizes['inner'])<.5 and max(sizes['items'])-min(sizes['items'])<1,sizes
   separator=sidebar.locator('[data-slot=separator]')
   expect(separator).to_be_visible()
   sep=separator.bounding_box()
   assert sep['height']==1 and abs(sep['width']-panel['width'])<.5 and sep['y']<bar['y'],sep
   if width>=768:
    check_tab_alignment(page,sidebar)
   else:
    expect(page.get_by_role('button',name='Abrir menú',exact=True)).to_be_visible()
    tools=page.locator('.studio-project-tools').bounding_box()
    assert panel['y']<=bar['y'] and bar['y']+bar['height']<=tools['y'],(tools,panel,bar)
   sidebar_zoom.get_by_role('button',name='Acercar',exact=True).click()
   expect(sidebar_zoom).to_contain_text('125%')
   toggle.click()
   expect(canvas_zoom).to_contain_text('125%')
   expect(canvas_zoom).to_be_visible()
   assert abs(canvas_zoom.bounding_box()['x']-initial_zoom['x'])<.5
   toggle.click()
   sidebar_zoom.get_by_role('button',name='Ajustar',exact=True).click()
   expect(sidebar_zoom).to_contain_text('100%')
   open_plan_uploader(page,sidebar).set_files({'name':'Plano de capas.dwg','mimeType':'application/vnd.dwg','buffer':dwg})
   sidebar.get_by_role('button',name='Plano de capas.dwg',exact=True).click()
   expect(sidebar.get_by_role('region',name='Capas DWG')).to_be_visible()
   expect(sidebar.get_by_role('checkbox',name='Muros ficticios')).to_be_checked()
   expect(sidebar.get_by_role('checkbox',name='Referencias ficticias')).to_be_checked()
   if width in (1440,390):
    layers_button=sidebar.get_by_role('button',name='Capas DWG',exact=True)
    layers_button.click()
    expect(sidebar.get_by_role('checkbox',name='Muros ficticios')).to_have_count(0)
    page.evaluate('''()=>{
      window.realPlanDetails=projectPlanDialog.details;
      projectPlanDialog.details=()=>{
       const current=realPlanDetails();
       return {...current,layers:[...current.layers,...Array.from({length:250},(_,i)=>({name:'Capa de prueba '+i,visible:true}))]};
      };
    }''')
    layers_button.click()
    expect(sidebar.get_by_role('checkbox',name='Capa de prueba 249',exact=True)).to_have_count(1)
    layer_scroll=sidebar.locator('[data-plan-scroll]:visible').locator('[data-slot=scroll-area-viewport]')
    zoom_before=sidebar_zoom.bounding_box()
    layer_scroll.evaluate('element=>{element.scrollTop=element.scrollHeight;}')
    assert layer_scroll.evaluate('element=>element.scrollHeight>element.clientHeight*5&&element.scrollTop>0')
    assert sidebar_zoom.bounding_box()==zoom_before
    page.set_viewport_size({'width':width,'height':560})
    page.wait_for_function('document.querySelector(".studio-plan-sidebar").getBoundingClientRect().bottom<=innerHeight')
    for selector in ('.studio-project-tools','#moderno-secretario-corner button.fixed.bottom-4','#syncTag'):
     obstacle=page.locator(selector).first
     if not obstacle.is_visible():continue
     a,b=sidebar_zoom.bounding_box(),obstacle.bounding_box()
     assert a['x']+a['width']<=b['x'] or b['x']+b['width']<=a['x'] or a['y']+a['height']<=b['y'] or b['y']+b['height']<=a['y'],(selector,a,b)
    toggle.click()
    expect(canvas_zoom).to_be_visible()
    navigation_box=nav.bounding_box()
    canvas_box=page.locator('.studio-plan-display').bounding_box()
    assert 0<=navigation_box['x']-canvas_box['x']<=16,(navigation_box,canvas_box)
    pages_group=nav.get_by_role('group',name='Páginas del plano')
    pages_box=pages_group.bounding_box() if pages_group.count() else None
    expected_x=pages_box['x']+pages_box['width']+8 if pages_box else navigation_box['x']
    assert abs(canvas_zoom.bounding_box()['x']-expected_x)<1,(canvas_zoom.bounding_box(),navigation_box,pages_box)
    page.evaluate('projectPlanDialog.details=realPlanDetails')
    page.set_viewport_size({'width':width,'height':height})
    toggle.click()
    layer_scroll.evaluate('element=>{element.scrollTop=0;}')
    layers_button.click()
    expect(sidebar.get_by_role('checkbox',name='Muros ficticios')).to_have_count(0)
    layers_button.click()
   vector=page.locator('.studio-plan-display .plan-vector')
   expect(vector).to_be_visible()
   expect(vector).to_have_attribute('alt','Modelo')
   before=vector.get_attribute('src')
   box=vector.bounding_box()
   sidebar.get_by_role('checkbox',name='Muros ficticios').click()
   expect(sidebar.get_by_role('checkbox',name='Muros ficticios')).not_to_be_checked()
   expect(vector).not_to_have_attribute('src',before)
   assert vector.bounding_box()==box
   reduced=vector.get_attribute('src')
   dwg_section=sidebar.get_by_role('button',name='Capas DWG',exact=True)
   project_section=sidebar.get_by_role('button',name='Capas del proyecto',exact=True)
   expect(dwg_section).to_have_attribute('aria-expanded','true')
   expect(project_section).to_have_attribute('aria-expanded','true')
   dwg_section.press('Enter')
   expect(dwg_section).to_have_attribute('aria-expanded','false')
   expect(sidebar.get_by_role('checkbox',name='Muros ficticios')).to_be_hidden()
   expect(sidebar.get_by_role('checkbox',name='Obra',exact=True)).to_be_checked()
   sidebar.get_by_role('checkbox',name='Obra',exact=True).click()
   project_section.click()
   expect(project_section).to_have_attribute('aria-expanded','false')
   expect(sidebar.get_by_role('checkbox',name='Obra',exact=True)).to_be_hidden()
   expect(vector).to_have_attribute('src',reduced)
   dwg_section.click()
   expect(sidebar.get_by_role('checkbox',name='Muros ficticios')).not_to_be_checked()
   expect(project_section).to_have_attribute('aria-expanded','false')
   project_section.click()
   expect(sidebar.get_by_role('checkbox',name='Obra',exact=True)).not_to_be_checked()
   sidebar.get_by_role('checkbox',name='Obra',exact=True).click()
   page.locator('.studio-project-tools').get_by_role('tab',name='Tareas',exact=True).click()
   expect(page.locator('.studio-task-board').get_by_role('heading',name='Tareas',exact=True)).to_be_visible()
   expect(sidebar).to_have_count(0)
   page.locator('.studio-project-tools').get_by_role('tab',name='Planos',exact=True).click()
   expect(sidebar.get_by_role('checkbox',name='Muros ficticios')).not_to_be_checked()
   expect(vector).to_be_visible()
   box=vector.bounding_box()
   reduced=vector.get_attribute('src')
   sidebar.get_by_role('checkbox',name='Muros ficticios').click()
   expect(vector).not_to_have_attribute('src',reduced)
   assert vector.bounding_box()==box
   toggle.click()
   expect(sidebar).to_be_hidden()
   expect(vector).to_be_visible()
   if width==1440:check_wheel_zoom(page,nav)
   toggle.click()
   sidebar.get_by_role('button',name='Opciones de Plano de capas.dwg').click()
   with page.expect_file_chooser() as updater:
    sidebar.get_by_role('menuitem',name='Actualizar plano',exact=True).click()
   updater.value.set_files({'name':'Segunda versión.dwg','mimeType':'application/vnd.dwg','buffer':dwg})
   expect(page.locator('.studio-plan-display h2')).to_have_text('Segunda versión.dwg')
   expect(sidebar.get_by_role('button',name='Segunda versión.dwg',exact=True)).to_be_visible()
   records=page.evaluate("state.projects[0].files")
   assert len(records)==3 and records[1]['planGroupId']==records[2]['planGroupId']
   assert records[2]['planVersion']==2 and records[2]['cli'] is False
   assert records[1]['data']==records[2]['data']
   sidebar.get_by_role('button',name='Opciones de Segunda versión.dwg').click()
   sidebar.get_by_role('menuitem',name='Versiones anteriores').press('ArrowRight')
   sidebar.get_by_role('menuitem',name='1 · Plano de capas.dwg').click()
   expect(page.locator('.studio-plan-display h2')).to_have_text('Plano de capas.dwg')
   expect(sidebar.get_by_role('checkbox',name='Muros ficticios')).to_be_checked()
   page.evaluate("""()=>{const p=state.projects[0],file=p.files[0];file.planAnnotations={revision:'annotation-fixture',record:{
    schema:1,pages:2,reference:{studyId:ESTUDIO_ID,projectId:String(p.id),fileId:file.id,revisionId:'original'},
    annotations:[
      {id:'site-note',page:2,type:'note',layer:'obra',color:'#101010',width:1,points:[{x:.4,y:.4}],text:'Observación ficticia'},
      {id:'product-fixture',page:2,type:'tag',layer:'productos',color:'#f000a0',width:7,points:[{x:.6,y:.65}],text:'Lámpara de prueba',
       product:{id:'fixture-lamp',name:'Lámpara de prueba',room:'Salón',reference:'L-1'}}]}};
   }""")
   sidebar.get_by_role('button',name='Plano de prueba.pdf',exact=True).click()
   expect(nav).to_contain_text('2 de 2')
   note=page.locator('.plan-comment-marker[data-comment-id="site-note"]')
   expect(note).to_be_visible()
   if width==1440:
    tag_painted="""()=>{
     const canvas=document.querySelector('.studio-plan-display .plan-paper canvas+canvas');
     if(!canvas||canvas.width<10)return false;
     const x=Math.round(canvas.width*.6),y=Math.round(canvas.height*.65);
     const rgba=canvas.getContext('2d').getImageData(x-4,y-4,9,9).data;
     return rgba.some((n,i)=>i%4===0&&n>170&&rgba[i+1]<65&&rgba[i+2]>100&&rgba[i+3]>100);
    }"""
    page.wait_for_function(tag_painted)
    sidebar_zoom.get_by_role('button',name='Acercar',exact=True).click()
    page.wait_for_function(tag_painted)
    sidebar.get_by_role('checkbox',name='Productos',exact=True).click()
    page.wait_for_function('()=>!('+tag_painted+')()')
    sidebar.get_by_role('checkbox',name='Productos',exact=True).click()
    page.wait_for_function(tag_painted)
   sidebar.get_by_role('checkbox',name='Obra',exact=True).click()
   expect(note).to_have_count(0)
   sidebar.get_by_role('checkbox',name='Obra',exact=True).click()
   expect(note).to_be_visible()
   before=page.evaluate('JSON.stringify(state.projects[0].files[0].planAnnotations)')
   sidebar.get_by_role('button',name='Opciones de Plano de prueba.pdf',exact=True).click()
   with page.expect_file_chooser() as revision_picker:
    sidebar.get_by_role('menuitem',name='Actualizar plano',exact=True).click()
   revision_picker.value.set_files({'name':'Revisión de plano.dwg','mimeType':'application/vnd.dwg','buffer':dwg})
   expect(page.locator('.studio-plan-display h2')).to_have_text('Revisión de plano.dwg')
   expect(note).to_have_count(0)
   if width==1440:page.wait_for_function('()=>!('+tag_painted+')()')
   assert page.evaluate('JSON.stringify(state.projects[0].files[0].planAnnotations)')==before
   assert not page.evaluate('state.projects[0].files.at(-1).planAnnotations')
   page.wait_for_function("""()=>JSON.parse(localStorage.getItem(LS_KEY)||'{}').state?.projects[0]?.files.some(f=>f.name==='Revisión de plano.dwg'&&f.cli===false)""")
   sidebar.get_by_role('button',name='Opciones de Revisión de plano.dwg').click()
   sidebar.get_by_role('menuitem',name='Versiones anteriores').press('ArrowRight')
   sidebar.get_by_role('menuitem',name='1 · Plano de prueba.pdf').click()
   expect(note).to_be_visible()
   if width==1440:
    page.wait_for_function(tag_painted)
    previous_files=page.evaluate('JSON.stringify(state.projects[0].files)')
    page.evaluate("""()=>{window.fixtureSave=persistEditorCopy;persistEditorCopy=async()=>{throw Error('Error ficticio de persistencia del plano');};}""")
    sidebar.get_by_role('button',name='Opciones de Revisión de plano.dwg').click()
    with page.expect_file_chooser() as retry:
     sidebar.get_by_role('menuitem',name='Actualizar plano',exact=True).click()
    retry.value.set_files({'name':'Revisión no guardada.dwg','mimeType':'application/vnd.dwg','buffer':dwg})
    expect(page.locator('#moderno-action-toasts').get_by_text('Error ficticio de persistencia del plano',exact=True)).to_be_visible()
    assert page.evaluate('JSON.stringify(state.projects[0].files)')==previous_files
    page.evaluate('persistEditorCopy=fixtureSave')
    open_plan_uploader(page,sidebar).set_files({'name':'AutoCAD 2000.dwg','mimeType':'application/acad','buffer':older})
    sidebar.get_by_role('button',name='AutoCAD 2000.dwg',exact=True).click()
    expect(vector).to_be_visible()
    expect(sidebar.get_by_role('checkbox',name='Muros ficticios')).to_be_checked()
    open_plan_uploader(page,sidebar).set_files({'name':'Arquitectura de prueba.dwg','mimeType':'application/octet-stream','buffer':architecture})
    sidebar.get_by_role('button',name='Arquitectura de prueba.dwg',exact=True).click()
    expect(nav).to_contain_text('1 de 2')
    expect(vector).to_have_attribute('alt','Modelo')
    pixels=vector.evaluate('''image=>{
     const canvas=document.createElement('canvas');canvas.width=400;canvas.height=294;
     const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0,400,294);
     return [103,191].map(y=>Array.from(ctx.getImageData(296,y,1,1).data));
    }''')
    assert pixels[0]==[205,41,62,255] and pixels[1][3]==0,pixels
    vis=vector.get_attribute('src')
    start_width=vector.bounding_box()['width']
    for _ in range(12):sidebar_zoom.get_by_role('button',name='Acercar',exact=True).click()
    expect(sidebar_zoom).to_contain_text('400%')
    assert vector.bounding_box()['width']>=start_width*3.99
    expect(vector).to_have_attribute('src',vis)
    viewport=page.locator('.studio-plan-display .plan-viewport')
    viewport_box=viewport.bounding_box()
    x,y=viewport_box['x']+viewport_box['width']/2,viewport_box['y']+viewport_box['height']/2
    page.mouse.move(x,y);page.mouse.down();page.mouse.move(x-100,y-80,steps=6);page.mouse.up()
    offset=viewport.evaluate('e=>[e.scrollLeft,e.scrollTop]')
    assert offset[0]>0 and offset[1]>0,offset
    sidebar.get_by_role('checkbox',name='Referencias ficticias').click()
    expect(vector).not_to_have_attribute('src',vis)
    expect(sidebar_zoom).to_contain_text('400%')
    assert viewport.evaluate('e=>[e.scrollLeft,e.scrollTop]')==offset
    vis=vector.get_attribute('src')
    toggle.click();expect(sidebar).to_be_hidden();toggle.click();expect(sidebar).to_be_visible()
    expect(vector).to_have_attribute('src',vis)
    assert viewport.evaluate('e=>[e.scrollLeft,e.scrollTop]')==offset
    nav.get_by_role('button',name='Página siguiente',exact=True).click()
    expect(nav).to_contain_text('2 de 2')
    expect(vector).to_have_attribute('alt','Planta de presentación')
    nav.get_by_role('button',name='Página anterior',exact=True).click()
    expect(nav).to_contain_text('1 de 2')
    expect(vector).to_have_attribute('alt','Modelo')
    for name in ['Muros ficticios','Rótulos ficticios']:
     sidebar.get_by_role('checkbox',name=name).click()
    expect(page.get_by_text('La geometría de esta vista está oculta por sus capas.')).to_be_visible()
    open_plan_uploader(page,sidebar).set_files({'name':'Archivo inválido.dwg','mimeType':'application/vnd.dwg','buffer':b'AC9999'+bytes(120)})
    sidebar.get_by_role('button',name='Archivo inválido.dwg',exact=True).click()
    expect(page.locator('.studio-plan-display [role=alert]')).to_contain_text('AC9999 no es compatible')
    expect(vector).to_have_count(0)
    sidebar.get_by_role('button',name='Revisión de plano.dwg',exact=True).click()
    expect(vector).to_be_visible()
    page.route(origin+'/fixture-plan-expired',lambda route:route.fulfill(status=403,body='Vencido'))
    page.route(origin+'/fixture-plan-renewed',lambda route:route.fulfill(content_type='application/vnd.dwg',body=older))
    page.evaluate('''()=>{
      const p=state.projects[0],file=p.files.find(item=>item.name==='AutoCAD 2000.dwg');
      window.fixturePlanResolver=fileResolveForView;window.fixturePlanRenewals=[];
      fileResolveForView=async (target,options)=>{
        if(target!==file)return fixturePlanResolver(target,options);
        fixturePlanRenewals.push(options?.refresh===true);
        return options?.refresh?'/fixture-plan-renewed':'/fixture-plan-expired';
      };
    }''')
    sidebar.get_by_role('button',name='AutoCAD 2000.dwg',exact=True).click()
    expect(page.locator('.studio-plan-display h2')).to_have_text('AutoCAD 2000.dwg')
    expect(vector).to_be_visible()
    assert page.evaluate('fixturePlanRenewals')==[False,True]
    page.evaluate('fileResolveForView=fixturePlanResolver')
    check_dxf_upload_and_revision(page,sidebar)
    sidebar.get_by_role('button',name='Revisión de plano.dwg',exact=True).click()
    expect(vector).to_be_visible()
   page.evaluate("document.body.classList.add('dark')")
   expect(sidebar).to_have_class('studio-plan-sidebar dark')
   sidebar.get_by_role('button',name='Revisión de plano.dwg',exact=True).click()
   expect(page.locator('.studio-plan-display h2')).to_have_text('Revisión de plano.dwg')
   expect(vector).to_be_visible()
   expect(sidebar_zoom).to_be_visible()
   if width==1440:
    page.evaluate('''()=>{
     const project=state.projects[0],file=project.files.find(item=>item.name==='Plano de capas.dwg');
     for(let i=0;i<36;i++)project.files.push({...file,id:'scroll-fixture-'+i,name:'Plano ficticio '+i+'.dwg',planGroupId:null});
     render();
    }''')
    scroll=sidebar.locator('[data-slot=scroll-area-viewport]:visible')
    expect(scroll.get_by_role('button',name='Plano ficticio 35.dwg',exact=True)).to_have_count(1)
    expect(sidebar_zoom).to_be_visible()
    fixed=sidebar_zoom.bounding_box()
    assert scroll.evaluate('element=>{element.scrollTop=element.scrollHeight;return element.scrollTop;}')>0
    assert sidebar_zoom.bounding_box()==fixed
    check_task_location(page,pdf)
    check_project_reload(page,pdf)
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
   assert not errors,errors;assert not writes,writes
   print(width,'PASS: aligned tabs, docked zoom, PDF, CAD layers and plan revisions.',flush=True)
   page.close()
  browser.close()
finally:server.terminate();server.wait(timeout=5)
