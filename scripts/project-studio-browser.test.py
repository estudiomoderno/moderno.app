"""Real project composition against isolated fictional data; no remote reads or writes."""
from pathlib import Path
import ast,base64,os,socket,subprocess,time,urllib.request,sys,struct,zlib,shutil
from playwright.sync_api import sync_playwright,expect

repo=Path(__file__).resolve().parents[1]
output=Path(sys.argv[1]) if len(sys.argv)>1 else None
if output:output.mkdir(parents=True,exist_ok=True)
parsed=ast.parse((repo/'scripts/shopping-loading-browser.test.py').read_text())
setup=next(ast.literal_eval(n.value) for n in parsed.body if isinstance(n,ast.Assign) and any(isinstance(t,ast.Name) and t.id=='fixture_setup' for t in n.targets))

def expect_project_tab_colors(page, count):
 windows=page.locator('#project-window-bar')
 expect(windows.get_by_role('tab',selected=True)).to_have_count(1)
 expect(windows.locator('[data-folder-raised]')).to_have_count(1)
 stacked=windows.locator('.pw-folder-track > svg > path')
 expect(stacked).to_have_count(count-1)
 assert stacked.evaluate_all("paths=>paths.every(path=>path.classList.contains('fill-black/5')&&path.classList.contains('dark:fill-white/[0.04]'))")
 for dark in [False,True]:
  page.evaluate("(dark)=>document.body.classList.toggle('dark',dark)",dark)
  page.wait_for_function("""({count,dark})=>{
   const root=document.querySelector('#project-window-bar .pw-window-host')?.shadowRoot;
   const track=root?.querySelector('.pw-folder-track');
   const raised=track?.querySelector('[data-folder-raised]');
   const stacked=track?.querySelectorAll(':scope > svg > path');
   const tab=track?.querySelector('[aria-selected=true]');
   if(!raised||!tab||stacked.length!==count-1||root.host.classList.contains('dark')!==dark)return false;
   const reference=document.createElementNS(raised.namespaceURI,'path');
   raised.parentElement.append(reference);
   reference.style.fill='var(--shell-sheet)';
   const activeFill=getComputedStyle(reference).fill;
   reference.style.fill=dark?'color-mix(in oklab, white 4%, transparent)':'color-mix(in oklab, black 5%, transparent)';
   const inactiveFill=getComputedStyle(reference).fill;
   reference.remove();
   if(getComputedStyle(raised).fill!==activeFill||(!dark&&activeFill!=='rgb(255, 255, 255)'))return false;
   if(![...stacked].every(path=>getComputedStyle(path).fill===inactiveFill))return false;
   const {x,y,width,height}=tab.getBoundingClientRect();
   return raised.isPointInFill(new DOMPoint(x+width/2,y+height/2).matrixTransform(raised.getScreenCTM().inverse()));
  }""",arg={'count':count,'dark':dark},timeout=5000)
 page.evaluate("document.body.classList.remove('dark')")

# Simple fictitious floor plan, generated without image libraries or external files.
def chunk(kind,payload):return struct.pack('>I',len(payload))+kind+payload+struct.pack('>I',zlib.crc32(kind+payload)&0xffffffff)
rows=[]
for y in range(800):
 row=bytearray()
 for x in range(1200):
  wall=(50<=x<=1150 and (50<=y<58 or 742<=y<=750)) or (50<=y<=750 and (50<=x<58 or 1142<=x<=1150 or 546<=x<554)) or (50<=x<=550 and 396<=y<404)
  row.extend((0,0,0) if wall else (255,255,255))
 rows.append(b'\x00'+row)
png=b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',1200,800,8,2,0,0,0))+chunk(b'IDAT',zlib.compress(b''.join(rows)))+chunk(b'IEND',b'')
data='data:image/png;base64,'+base64.b64encode(png).decode()
with socket.socket() as sock:sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
origin=f'http://127.0.0.1:{port}'
server=subprocess.Popen(['node','scripts/dev-server.mjs'],cwd=repo,env=dict(os.environ,PORT=str(port),SUPABASE_URL='https://project-studio-fixture.supabase.co',SUPABASE_ANON_KEY='sb_publishable_offline_fixture_only_no_credentials_49'),stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
opener=urllib.request.build_opener(urllib.request.ProxyHandler({}))
try:
 for _ in range(100):
  try:
   with opener.open(origin,timeout=1) as r:assert 'moderno_pruebas_project-studio-fixture' in r.read().decode()
   break
  except OSError:time.sleep(.05)
 else:raise AssertionError('Official isolated server unavailable')
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or shutil.which('chromium'),headless=True,args=['--no-sandbox'])
  for width,height in [(1440,1000),(1024,900),(768,1024),(390,844),(320,740)]:
   page=browser.new_page(viewport={'width':width,'height':height});errors=[];writes=[]
   page.on('pageerror',lambda e:errors.append(str(e)))
   def route(r):
    if r.request.url.startswith('data:'):r.continue_();return
    if not r.request.url.startswith(origin+'/'):r.abort();return
    if r.request.url==origin+'/fixture-plan.png':r.fulfill(content_type='image/png',body=png);return
    if r.request.method not in ['GET','HEAD']:writes.append(r.request.method);r.abort();return
    r.continue_()
   page.route('**/*',route);page.goto(origin,wait_until='networkidle');page.evaluate(setup)
   page.evaluate("()=>{const resolve=fileResolveForView;fileResolveForView=file=>['plan-one','plan-two'].includes(file.id)?Promise.resolve(location.origin+'/fixture-plan.png'):resolve(file);}")
   page.evaluate("""()=>{ESTUDIO_ID='fixture-study';state.projects[0].notes='Notas anteriores que deben conservarse';state.projects[0].obraPlanos=[];projTab('planos');}""")
   with page.expect_file_chooser() as picker:
    page.get_by_role('button',name='Subir plano',exact=True).click()
   assert picker.value.is_multiple()
   windows=page.locator('#project-window-bar')
   add=windows.get_by_role('button',name='Abrir otro proyecto',exact=True)
   expect(add).to_be_visible()
   expect(windows.locator('.pw-all')).to_have_count(0)
   expect(page.locator('#project-tab-panel > .studio-toolbar-host')).to_have_count(0)
   settings=windows.get_by_role('button',name='Ajustes del proyecto',exact=True)
   expect(windows.locator('.pw-tools').get_by_role('button')).to_have_count(1)
   plus_box=add.bounding_box()
   settings_box=settings.bounding_box()
   bar_box=windows.bounding_box()
   tab_box=windows.get_by_role('tab',selected=True).bounding_box()
   assert tab_box['x']<plus_box['x']<settings_box['x']
   assert 0<=settings_box['x']-plus_box['x']-plus_box['width']<=8
   assert abs(bar_box['x']+bar_box['width']-settings_box['x']-settings_box['width'])<=1
   if width>=768:assert tab_box['x']-bar_box['x']>80
   settings.hover()
   expect(windows.locator('[data-slot=tooltip-content]').filter(has_text='Ajustes del proyecto')).to_be_visible()
   settings.click()
   expect(windows.get_by_role('menuitem',name='Editar datos')).to_be_visible()
   page.keyboard.press('Escape')
   expect(windows.get_by_role('menu')).to_have_count(0)
   if width in [1440,390]:expect_project_tab_colors(page,1)
   expect(page.locator('.studio-project-dock')).to_be_visible()
   assert page.locator('.studio-project-dock').get_by_role('tab').count()==12
   page.get_by_role('tab',name='Notas',exact=True).hover()
   expect(page.locator('.studio-project-dock [data-slot=tooltip-content]')).to_contain_text('Notas')
   page.mouse.move(0,0)
   assert not errors,errors
   if output:page.screenshot(path=str(output/f'empty-{width}.png'))
   page.evaluate("""data=>{state.projects[0].files=[{id:'plan-one',name:'Plano de prueba.png',cat:'plano',type:'image/png',data}];render();}""",data)
   expect(page.locator('.studio-canvas .plan-editor canvas').first).to_be_visible()
   page.wait_for_function("document.querySelector('.plan-paper')?.clientWidth>0")
   assert page.locator('.plan-paper').evaluate("e=>getComputedStyle(e).boxShadow==='none'")
   assert page.locator('.studio-layout').evaluate("""layout=>{
    const area=layout.getBoundingClientRect(), canvas=layout.querySelector('.studio-canvas').getBoundingClientRect();
    return layout.children.length===1&&canvas.x===area.x&&canvas.width===area.width;
   }""")
   expect(page.locator('.studio-resources')).to_have_count(0)
   for label in ['Abrir recursos','Cerrar recursos','Visibilidad del plano','Gestionar archivos','Documentos del proyecto']:
    expect(page.locator('#project-tab-panel').get_by_role('button',name=label,exact=True)).to_have_count(0)
   fitted=page.locator('.plan-paper').bounding_box();viewport=page.locator('.plan-viewport').bounding_box()
   assert fitted['width']<=viewport['width'] and fitted['height']<=viewport['height'],(width,fitted,viewport)
   expect(page.get_by_role('combobox',name='Seleccionar plano',exact=True)).to_have_value('Plano de prueba.png')
   expect(page.locator('.studio-plan-navigation')).to_contain_text('100%')
   page.get_by_role('button',name='Acercar',exact=True).click()
   expect(page.locator('.studio-plan-navigation')).to_contain_text('125%')
   before=page.evaluate('projectPlanDialog.context()')
   page.get_by_role('button',name='Capas del plano',exact=True).click()
   layers=page.get_by_role('dialog',name='Capas del plano',exact=True)
   base_layer=layers.get_by_role('checkbox',name='Plano original',exact=True)
   base_layer.click()
   assert page.locator('.plan-sheet canvas').first.evaluate("e=>getComputedStyle(e).visibility==='hidden'")
   base_layer.click()
   base_layer.press('Escape')
   expect(layers).to_have_count(0)
   expect(page.locator('.studio-plan-dialog')).to_be_visible()
   page.locator('.studio-plan-dialog').get_by_role('button',name='Cerrar',exact=True).click()
   expect(page.locator('.studio-library .project-plans-section')).to_be_visible()
   expect(page.locator('.studio-canvas .plan-editor')).to_have_count(0)
   page.locator('.studio-library').get_by_role('button',name='Abrir Plano de prueba.png',exact=True).click()
   expect(page.locator('.studio-canvas .plan-editor')).to_be_visible()
   assert page.evaluate('projectPlanDialog.context().zoom')==before['zoom']
   if output:page.screenshot(path=str(output/f'canvas-{width}.png'))
   page.get_by_role('tab',name='Compras',exact=True).click()
   page.get_by_role('tab',name='Con plano',exact=True).click()
   expect(page.locator('.studio-shopping')).to_be_visible()
   expect(page.locator('.studio-canvas .plan-editor')).to_be_visible()
   split=page.get_by_role('separator',name='Cambiar tamaño de plano y lista de compras',exact=True)
   expect(split).to_be_visible()
   size_axis='width' if width>760 else 'height'
   split_before=page.locator('.studio-canvas').bounding_box()[size_axis]
   split.press('ArrowRight' if width>760 else 'ArrowDown')
   assert page.locator('.studio-canvas').bounding_box()[size_axis]>split_before
   purchases=page.evaluate('JSON.stringify(state.projects[0].rooms)')
   page.evaluate('openRoom(9001,8001)')
   expect(page.locator('.studio-shopping .shopping-product-card').first).to_be_visible()
   assert page.evaluate('JSON.stringify(state.projects[0].rooms)')==purchases
   page.get_by_role('tab',name='Lista completa',exact=True).click()
   expect(page.locator('.studio-canvas')).to_have_count(0)
   assert page.evaluate('JSON.stringify(state.projects[0].rooms)')==purchases
   page.get_by_role('tab',name='Con plano',exact=True).click()
   expect(page.locator('.studio-canvas .plan-editor')).to_be_visible()
   page.get_by_role('button',name='Ajustar',exact=True).click()
   if output:page.screenshot(path=str(output/f'combined-{width}.png'))
   assert page.locator('#desktop-header [data-slot=breadcrumb]').is_hidden()
   dock=page.locator('.studio-project-dock').bounding_box()
   secretary=page.locator('#moderno-secretario-corner button.fixed').bounding_box()
   if width<761:
    main=page.locator('.main').bounding_box();sync=page.locator('#syncTag').bounding_box()
    assert main['y']+main['height']<=min(sync['y'],secretary['y']), (width,main,sync,secretary)
   assert secretary and (secretary['y']+secretary['height']<=dock['y'] or secretary['x']>=dock['x']+dock['width']), (width,secretary,dock)
   assert page.locator('.studio-layout').bounding_box()['width']>width*.85 if width<761 else True

   corner=page.locator('#moderno-secretario-corner')
   corner.get_by_role('button',name='Secretario',exact=True).click()
   popup=corner.get_by_role('dialog',name='Secretario',exact=True)
   expect(popup).to_be_visible()
   popup_box=popup.bounding_box();sync=page.locator('#syncTag').bounding_box()
   assert popup_box['y']>=0 and popup_box['y']+popup_box['height']<=min(sync['y'],dock['y']), (width,popup_box,sync,dock)
   popup.get_by_role('button',name='Plegar chat',exact=True).click()
   expect(popup).to_be_hidden()
   minimized=corner.get_by_role('button',name='Restaurar chat',exact=True).bounding_box()
   assert minimized['y']+minimized['height']<=min(sync['y'],dock['y']), (width,minimized,sync,dock)
   page.get_by_role('tab',name='Notas',exact=True).click()
   field=page.get_by_role('textbox',name='Notas internas del proyecto',exact=True)
   expect(field).to_have_value('Notas anteriores que deben conservarse')
   page.evaluate("state.projects[0].notes='Nota remota ficticia';render()")
   expect(field).to_have_value('Nota remota ficticia')
   page.evaluate("state.projects[0].notes='Notas anteriores que deben conservarse';render()")
   field.fill('Nota de prueba sin guardar')
   page.get_by_role('tab',name='Tareas',exact=True).click()
   expect(page.get_by_role('alertdialog')).to_be_visible()
   page.get_by_role('button',name='Seguir editando',exact=True).click()
   expect(field).to_have_value('Nota de prueba sin guardar')
   page.get_by_role('tab',name='Tareas',exact=True).click()
   page.get_by_role('button',name='Salir sin guardar',exact=True).click()
   expect(page.locator('.kanban')).to_be_visible()
   assert page.evaluate('state.projects[0].notes')=='Notas anteriores que deben conservarse'
   page.get_by_role('tab',name='Notas',exact=True).click();field.fill('Nota de prueba guardada')
   page.get_by_role('button',name='Guardar notas',exact=True).click()
   expect(page.get_by_role('status').filter(has_text='Copia guardada')).to_be_visible()
   assert page.evaluate('state.projects[0].notes')=='Nota de prueba guardada'
   assert not page.evaluate('ModernoProjectStudio.dirty()')
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
   # Every exit uses the existing confirmation; cancelling retains both text and context.
   field.fill('Borrador protegido')
   page.get_by_role('tab',name='Notas',exact=True).click()
   page.locator('#project-window-bar [role=tab][aria-selected=true]').click()
   expect(page.get_by_role('alertdialog')).to_have_count(0)
   expect(field).to_have_value('Borrador protegido')
   page.evaluate("state.projects.push({...structuredClone(state.projects[0]),id:9002,num:'PR-9002',name:'KOI',notes:'Otra nota'})")
   for action in ["projTab('tareas')","go('proyectos')","projectOpen(9002)","ModernoProjectWorkspace.close(9001)","projectChangeSpace('cm')","document.querySelector('#settings-switch [data-workspace=\"0\"]').click()","prepareAppReload(()=>{})","sbLogout()"]:
    page.evaluate(action);expect(page.get_by_role('alertdialog')).to_be_visible()
    page.get_by_role('button',name='Seguir editando',exact=True).click()
    expect(field).to_have_value('Borrador protegido')
    assert page.evaluate('state.currentProject')==9001
   assert page.evaluate("(()=>{const event=new Event('beforeunload',{cancelable:true});window.dispatchEvent(event);return event.defaultPrevented})()")
   page.evaluate("()=>{window.realPersistEditorCopy=persistEditorCopy;persistEditorCopy=async()=>{throw Error('Fallo ficticio de almacenamiento')};}")
   page.get_by_role('button',name='Guardar notas',exact=True).click()
   expect(page.get_by_role('alert').filter(has_text='Fallo ficticio')).to_be_visible()
   assert page.evaluate('state.projects[0].notes')=='Nota de prueba guardada'
   expect(field).to_have_value('Borrador protegido')
   page.get_by_role('tab',name='Tareas',exact=True).click()
   page.get_by_role('alertdialog').get_by_role('button',name='Guardar notas',exact=True).click()
   expect(page.get_by_role('alertdialog').get_by_role('alert')).to_contain_text('Fallo ficticio')
   page.evaluate('()=>{persistEditorCopy=window.realPersistEditorCopy;}')
   page.get_by_role('alertdialog').get_by_role('button',name='Guardar notas',exact=True).click()
   expect(page.locator('.kanban')).to_be_visible()
   assert page.evaluate('state.projects[0].notes')=='Borrador protegido'
   # Keyboard and all real project sections, including existing diary and delivery.
   for key,label in [('planos','Planos'),('archivos','Documentos'),('listas','Compras'),('fin','Finanzas'),('tareas','Tareas'),('calobra','Calendario'),('obra','Obra'),('diario','Diario de obra'),('notas','Notas'),('conversaciones','Conversaciones'),('pres','Presentaciones'),('cliente','Portal cliente')]:
    page.get_by_role('tab',name=label,exact=True).click()
    page.wait_for_function('key=>state.projTab===key',arg=key)
   page.get_by_role('tab',name='Portal cliente',exact=True).press('Home')
   expect(page.get_by_role('tab',name='Planos',exact=True)).to_be_focused()
   page.get_by_role('tab',name='Planos',exact=True).press('ArrowRight')
   expect(page.get_by_role('tab',name='Documentos',exact=True)).to_be_focused()
   settings.click()
   windows.get_by_role('menuitem',name='Inicio del proyecto',exact=True).click()
   page.wait_for_function("state.projTab==='proyecto'")
   # More than one compatible file asks for a real selection.
   page.evaluate("()=>{const p=state.projects[0];p.files.push({...p.files[0],id:'plan-two',name:'Segundo plano.png'});ModernoProjectStudio.context().selected=null;ModernoProjectStudio.context().library=false;projTab('planos')}")
   plan_input=page.get_by_role('combobox',name='Seleccionar plano',exact=True)
   plan_input.fill('Segundo')
   page.get_by_role('option',name='Segundo plano.png',exact=True).click()
   expect(page.locator('.studio-canvas .plan-editor')).to_be_visible()
   page.get_by_role('button',name='Acercar',exact=True).click()
   for _ in range(10):page.get_by_role('button',name='Acercar',exact=True).click()
   page.locator('.plan-viewport').evaluate('e=>{e.scrollLeft=80;e.scrollTop=50}')
   position=page.evaluate('projectPlanDialog.context()')
   page.get_by_role('button',name='Abrir otro proyecto',exact=True).click()
   page.get_by_role('combobox',name='Buscar proyecto para abrir',exact=True).fill('9002')
   page.locator('.pw-project-choice').first.click()
   page.wait_for_function('state.currentProject===9002')
   expect(page.get_by_role('button',name='Abrir otro proyecto',exact=True)).to_have_attribute('aria-expanded','false')
   expect(page.locator('#project-window-9002')).to_be_visible()
   if width in [1440,390]:expect_project_tab_colors(page,2)
   page.evaluate('projectOpen(9001)');page.wait_for_function('state.currentProject===9001&&!!projectPlanDialog?.details()')
   if width in [1440,390]:expect_project_tab_colors(page,2)
   assert page.evaluate('ModernoProjectStudio.context().selected')=='files:plan-two'
   assert page.evaluate('projectPlanDialog.context()')==position
   if width in [1440,320]:
    page.get_by_role('tab',name='Notas',exact=True).click()
    notes=page.get_by_role('textbox',name='Notas internas del proyecto',exact=True)
    notes.fill('Edición sin guardar al cambiar de pestaña')
    page.locator('#project-window-9002').click()
    expect(page.get_by_role('alertdialog')).to_be_visible()
    page.get_by_role('button',name='Seguir editando',exact=True).click()
    expect(page.get_by_role('alertdialog')).to_have_count(0)
    expect(notes).to_have_value('Edición sin guardar al cambiar de pestaña')
    assert page.evaluate('state.currentProject')==9001
    notes.fill('Borrador protegido')
   # Many long names scroll inside the original tab controller, never the page.
   page.evaluate("()=>{for(let i=3;i<=14;i++)state.projects.push({...structuredClone(state.projects[0]),id:9000+i,num:'PR-'+(9000+i),name:'Proyecto ficticio con un nombre muy largo para revisar su pestaña '+i,files:[]})}")
   for id in range(9003,9015):
    page.evaluate('id=>projectOpen(id)',id);page.wait_for_function('id=>state.currentProject===id',arg=id)
    if width in [1440,390] and id==9003:expect_project_tab_colors(page,3)
   expect(windows.get_by_role('tab')).to_have_count(14)
   expect(windows.locator('[data-folder-raised]')).to_have_count(1)
   expect(windows.get_by_role('tab').last).to_have_attribute('data-project','9002')
   page.wait_for_function("""()=>{
    const tabs=document.querySelector('#project-window-bar .pw-window-host')?.shadowRoot?.querySelector('.pw-tabs');
    const active=tabs?.querySelector('[aria-selected=true]');
    if(!active||tabs.scrollWidth<=tabs.clientWidth||!tabs.scrollLeft)return false;
    return active.getBoundingClientRect().right<=tabs.getBoundingClientRect().right+1;
   }""")
   active=windows.get_by_role('tab',selected=True)
   assert active.evaluate('e=>getComputedStyle(e).fontFamily.includes("Moderno ReUI Inter")')
   expect(active).to_have_css('font-weight','500')
   assert round(active.bounding_box()['height'])==(44 if width>=1024 else 36)
   raised_path=windows.locator('[data-folder-raised]').get_attribute('d')
   active.press('ArrowLeft')
   page.wait_for_function('state.currentProject===9013')
   assert windows.locator('[data-folder-raised]').get_attribute('d')!=raised_path
   if width in [1440,390]:expect_project_tab_colors(page,14)
   active.press('End')
   page.wait_for_function('state.currentProject===9002')
   if width in [1440,390]:expect_project_tab_colors(page,14)
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
   total=page.evaluate('state.projects.length')
   active.press('Delete')
   page.wait_for_function('state.currentProject===9014')
   expect(windows.get_by_role('tab')).to_have_count(13)
   assert page.evaluate('state.projects.length')==total
   windows.locator('button.pw-close[data-project="9012"]').click()
   expect(windows.get_by_role('tab')).to_have_count(12)
   assert page.evaluate('[state.currentProject,state.projects.length]')==[9014,total]
   expect(settings).to_be_visible()
   page.evaluate("state.projects.find(p=>p.id===state.currentProject).tasks=[{id:201,title:'Revisión ficticia',col:'rev',assignees:['Persona ficticia'],important:true,due:'2026-12-10'}]")
   page.get_by_role('tab',name='Tareas',exact=True).click()
   task_views=page.locator('.studio-tasks-toolbar')
   task_views.get_by_role('tab',name='Lista',exact=True).click()
   task_list=page.get_by_role('region',name='Lista de tareas del proyecto')
   expect(task_list.get_by_role('table')).to_be_visible()
   expect(page.locator('.kanban')).to_be_hidden()
   search_tasks=task_list.get_by_role('searchbox',name='Buscar tareas del proyecto')
   search_tasks.fill('revision')
   row=task_list.get_by_role('button',name='Revisión ficticia')
   expect(row).to_be_visible()
   row.click()
   expect(page.get_by_role('heading',name='Editar tarea',exact=True)).to_be_visible()
   expect(page.locator('#tkTitle')).to_have_value('Revisión ficticia')
   page.evaluate('closeModal()')
   task_views.get_by_role('tab',name='Tablero',exact=True).click()
   expect(page.locator('.kanban')).to_contain_text('Revisión ficticia')
   task_views.get_by_role('tab',name='Lista',exact=True).click()
   expect(search_tasks).to_have_value('revision')
   page.evaluate("_accessRole='colaborador';state.myRole='colaborador';render()")
   assert page.get_by_role('tab',name='Finanzas',exact=True).count()==0
   assert page.get_by_role('button',name='Utilidades',exact=True).count()==0
   if width in [1440,390]:
    page.evaluate("document.body.classList.add('dark');projTab('notas')")
    expect(page.get_by_role('textbox',name='Notas internas del proyecto',exact=True)).to_be_visible()
    page.wait_for_function("""()=>{
     const root=document.querySelector('#project-window-bar .pw-window-host')?.shadowRoot;
     const element=root?.querySelector('.style-nova.dark .pw-tabs [aria-selected=true]');
     if(!element)return false;
     const reference=document.createElement('span');
     reference.style.color='var(--shell-ink)';
     element.append(reference);
     const matches=getComputedStyle(element).color===getComputedStyle(reference).color;
     reference.remove();
     return matches;
    }""")
    if output:page.screenshot(path=str(output/f'notes-dark-{width}.png'))
    assert page.get_by_role('textbox',name='Notas internas del proyecto',exact=True).evaluate('e=>getComputedStyle(e).color!==getComputedStyle(e).backgroundColor')
   if width==1440:
    open_tabs=windows.get_by_role('tab').count()
    sidebar=page.get_by_role('navigation',name='Menú principal')
    group=sidebar.get_by_role('button',name='Proyectos',exact=True)
    if group.get_attribute('aria-expanded')=='false':group.click()
    sidebar.get_by_role('button',name='Ver todos los proyectos',exact=True).click()
    expect(page.locator('#projects-overview').get_by_role('heading',name='Proyectos',exact=True)).to_be_visible()
    expect(windows.get_by_role('tab')).to_have_count(open_tabs)
   assert not errors,errors;assert not writes,writes
   print(width,'PASS: tabs, full-width canvas, plan picker, layers, zoom, gallery, shopping and notes',flush=True)
   page.close()
  browser.close()
finally:server.terminate();server.wait(timeout=5)
