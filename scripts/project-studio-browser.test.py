"""Real project composition against isolated fictional data; no remote reads or writes."""
from pathlib import Path
import ast,base64,os,re,socket,subprocess,time,urllib.request,sys,struct,zlib,shutil
from playwright.sync_api import sync_playwright,expect

repo=Path(__file__).resolve().parents[1]
output=Path(sys.argv[1]) if len(sys.argv)>1 else None
if output:output.mkdir(parents=True,exist_ok=True)
parsed=ast.parse((repo/'scripts/shopping-loading-browser.test.py').read_text())
setup=next(ast.literal_eval(n.value) for n in parsed.body if isinstance(n,ast.Assign) and any(isinstance(t,ast.Name) and t.id=='fixture_setup' for t in n.targets))

def expect_project_bar_separator(page):
 line=page.locator('#desktop-header > [data-slot=separator].pw-bar-separator')
 expect(line).to_be_visible()
 assert line.evaluate("""separator=>{
   const header=separator.parentElement, bounds=header.getBoundingClientRect();
   const line=separator.getBoundingClientRect(), main=document.querySelector('.main');
   const reference=separator.appendChild(document.createElement('span'));
   reference.style.backgroundColor='var(--shell-border)';
   const tone=getComputedStyle(reference).backgroundColor;
   reference.remove();
   return !main.contains(header) && line.height===1 && line.left===bounds.left
    && line.right===bounds.right && line.bottom===bounds.bottom
    && getComputedStyle(separator).backgroundColor===tone && tone!=='rgba(0, 0, 0, 0)';
  }""")

def expect_independent_project_tabs(page, count):
 windows=page.locator('#project-window-bar')
 expect(windows.get_by_role('tab',selected=True)).to_have_count(1)
 expect(windows.locator('[role=tab][data-project]')).to_have_count(count)
 expect(windows.get_by_role('tab',name='Inicio',exact=True)).to_be_visible()
 expect(windows.locator('.pw-folder-track, [data-folder-raised]')).to_have_count(0)
 page.mouse.move(0,page.viewport_size['height']-1)
 for dark in [False,True]:
  page.evaluate("(dark)=>document.body.classList.toggle('dark',dark)",dark)
  expect_project_bar_separator(page)
  page.wait_for_function("""({count,dark})=>{
   const host=document.querySelector('#project-window-bar .pw-window-host');
   const root=host?.shadowRoot;
   const tabs=[...root?.querySelectorAll('[data-slot=tabs-trigger][data-project]')||[]];
   const active=tabs.find(tab=>tab.getAttribute('aria-selected')==='true');
   if(tabs.length!==count||!active||host.classList.contains('dark')!==dark)return false;
   let inactiveColor='rgb(244, 244, 244)', activeColor='rgb(236, 236, 236)';
   if(dark){
    const reference=active.appendChild(document.createElement('span'));
    reference.style.backgroundColor='var(--muted)';
    inactiveColor=getComputedStyle(reference).backgroundColor;
    reference.style.backgroundColor='color-mix(in oklab, var(--input) 30%, transparent)';
    activeColor=getComputedStyle(reference).backgroundColor;
    reference.remove();
   }
   if(activeColor===inactiveColor||getComputedStyle(active).backgroundColor!==activeColor)return false;
   const header=document.querySelector('#desktop-header');
   const separator=header.querySelector('.pw-bar-separator').getBoundingClientRect();
   const home=root.querySelector('[data-home]'), plus=root.querySelector('.pw-add');
   const viewport=root.querySelector('.pw-tabs').getBoundingClientRect();
   const homeBounds=home.getBoundingClientRect(), plusBounds=plus.getBoundingClientRect();
   const activeBounds=active.getBoundingClientRect();
   const center=homeBounds.top+homeBounds.height/2;
   const aligned=node=>{
    const bounds=node.getBoundingClientRect();
    return Math.abs(bounds.top+bounds.height/2-center)<.5;
   };
   if(Math.abs(viewport.left-homeBounds.right-4)>.5||Math.abs(plusBounds.left-viewport.right-4)>.5
    ||activeBounds.left<viewport.left-.5||activeBounds.right>viewport.right+.5
    ||!aligned(home.querySelector('img'))||!aligned(plus)||!aligned(plus.querySelector('svg')))return false;
   return tabs.every((tab,index)=>{
    const style=getComputedStyle(tab),rect=tab.getBoundingClientRect();
    const previous=tabs[index-1]?.getBoundingClientRect();
    const title=tab.querySelector('.truncate'), close=tab.nextElementSibling;
    return style.backgroundColor===(tab===active?activeColor:inactiveColor)
     && (dark||style.color===(tab===active?'rgb(0, 0, 0)':'rgb(204, 204, 204)'))
     && getComputedStyle(title).fontSize==='12px'
     && parseFloat(style.borderTopLeftRadius)>0 && rect.height===32
     && rect.top>=header.getBoundingClientRect().top+3 && rect.bottom<=separator.top-3
     && (!previous||rect.left-previous.right>=3)
     && aligned(tab)&&aligned(title)&&aligned(close)&&aligned(close.querySelector('svg'))
     && title.getBoundingClientRect().right<=close.getBoundingClientRect().left
     && close.getBoundingClientRect().right<=rect.right;
   });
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
server=subprocess.Popen(['node','scripts/dev-server.mjs'],cwd=repo,env=dict(os.environ,PORT=str(port),SUPABASE_URL='https://chsilowzrtumbcofspwv.supabase.co',SUPABASE_ANON_KEY='sb_publishable_offline_fixture_only_no_credentials_49'),stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
opener=urllib.request.build_opener(urllib.request.ProxyHandler({}))
try:
 for _ in range(100):
  try:
   with opener.open(origin,timeout=1) as r:assert 'moderno_pruebas_chsilowzrtumbcofspwv' in r.read().decode()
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
   page.route('**/*',route);page.goto(origin,wait_until='networkidle')
   page.wait_for_load_state('load');page.evaluate(setup)
   page.evaluate("()=>{const resolve=fileResolveForView;fileResolveForView=file=>['plan-one','plan-two'].includes(file.id)?Promise.resolve(location.origin+'/fixture-plan.png'):resolve(file);}")
   page.evaluate("""()=>{ESTUDIO_ID='fixture-study';state.projects[0].notes='Notas anteriores que deben conservarse';state.projects[0].obraPlanos=[];projTab('planos');}""")
   empty=page.locator('.studio-plans-empty [data-slot=empty]')
   expect(empty).to_be_visible()
   start=page.locator('.studio-plans-empty [data-plan-start]')
   expect(start.get_by_text('O vincula tus planos',exact=True)).to_be_visible()
   options=start.get_by_role('list',name='Integraciones de planos')
   expect(options.get_by_role('listitem')).to_have_count(2)
   expect(options.locator('[data-slot=item-title]')).to_have_text(['Rayon Design','AutoCAD'])
   expect(options.locator('[data-slot=item-description]')).to_have_text(['Vincula tus planos de Rayon.','Vincula tus planos de AutoCAD.'])
   expect(start.get_by_text('Vinculación aún no disponible.',exact=True)).to_have_count(0)
   rayon=options.get_by_role('button',name='Vincular plano de Rayon',exact=True)
   expect(rayon).to_be_enabled()
   expect(rayon).to_have_text('Vincular')
   expect(options.get_by_role('button',name='Vincular AutoCAD',exact=True)).to_be_disabled()
   logo=options.get_by_role('listitem').first.locator('img')
   expect(logo).to_have_attribute('src','/brand/planos/integraciones/rayon.avif')
   assert logo.evaluate("""async image=>{
    await image.decode();
    const row=image.closest('[role=listitem]'), card=row.getBoundingClientRect();
    const style=getComputedStyle(row), box=image.getBoundingClientRect();
    const innerHeight=card.height-2*(parseFloat(style.paddingTop)+parseFloat(style.borderTopWidth));
    const centered=element=>{
     const bounds=element.getBoundingClientRect();
     return Math.abs(bounds.y+bounds.height/2-card.y-card.height/2)<.5;
    };
    return image.naturalWidth===1024 && image.naturalHeight===1024
     && getComputedStyle(image).objectFit==='contain' && Math.abs(box.height-innerHeight)<.5
     && box.width>=36 && centered(image)
     && centered(row.querySelector('[data-slot=item-content]')) && centered(row.querySelector('button'));
   }"""), f'El logotipo de Rayon se comprime o se desalinea a {width} px'
   expect(empty.locator('[data-slot=empty-title]')).to_have_text('No hay planos activos.')
   expect(empty.locator('[data-slot=empty-description]')).to_have_text(['Sube aquí los planos del proyecto.','PDF, DWG, DXF'])
   expect(empty.locator('.lucide-cloud-upload')).to_have_count(1)
   upload=empty.get_by_role('button',name='Subir archivos',exact=True)
   assert upload.evaluate("e=>e.classList.contains('cn-button-variant-outline')&&e.classList.contains('cn-button-size-sm')")
   with page.expect_file_chooser() as picker:
    upload.press('Enter')
   assert picker.value.is_multiple()
   expect(empty.locator('input[type=file]')).to_have_attribute('accept','.pdf,.dwg,.dxf')
   picker.value.set_files({'name':'archivo.txt','mimeType':'text/plain','buffer':b'Formato ajeno'})
   expect(page.locator('#moderno-action-toasts').get_by_text('Selecciona un archivo PDF, DWG o DXF.',exact=True)).to_be_visible()
   assert page.evaluate('state.projects[0].files.length')==0
   for dark in [False,True]:
    page.evaluate("(dark)=>document.body.classList.toggle('dark',dark)",dark)
    assert empty.evaluate("""(element,dark)=>{
      const host=element.getRootNode().host;
      const card=element.getBoundingClientRect(), canvas=host.getBoundingClientRect();
      const start=element.closest('[data-plan-start]').getBoundingClientRect();
      const style=getComputedStyle(element);
      const workspace=host.closest('.main').getBoundingClientRect();
      return host.classList.contains('dark')===dark && style.borderTopStyle==='dashed'
        && style.fontFamily.includes('Moderno Manrope') && style.paddingBlock==='48px'
        && card.width<=448 && Math.abs(card.x+card.width/2-canvas.x-canvas.width/2)<2
        && Math.abs(start.y+start.height/2-canvas.y-canvas.height/2)<2
        && Math.abs(canvas.bottom-workspace.bottom)<2;
    }""",dark), (width,dark,empty.bounding_box(),page.locator('.studio-plans-empty').bounding_box())
   page.evaluate("document.body.classList.remove('dark')")
   windows=page.locator('#project-window-bar')
   add=windows.get_by_role('button',name='Nuevo proyecto',exact=True)
   expect(add).to_be_visible()
   expect(windows.locator('.pw-all, .pw-tools, .project-options-control')).to_have_count(0)
   expect(page.locator('#project-tab-panel > .studio-toolbar-host')).to_have_count(0)
   tab_box=windows.get_by_role('tab',selected=True).bounding_box()
   bar_box=windows.bounding_box()
   home_box=windows.get_by_role('tab',name='Inicio',exact=True).bounding_box()
   assert abs(home_box['x']-bar_box['x'])<=4 and home_box['x']<tab_box['x']<add.bounding_box()['x']
   expect_project_bar_separator(page)
   header_top=page.locator('#desktop-header').bounding_box()['y']
   tools=page.get_by_role('tablist',name='Herramientas del proyecto',exact=True)
   expect(tools.get_by_role('tab')).to_have_count(9)
   assert tools.evaluate("el=>getComputedStyle(el.getRootNode().host).position")=='fixed'
   assert page.evaluate("getComputedStyle(document.querySelector('.main')).paddingBottom")== '0px'
   for selector in ['.project-dock','#view .project-options-control','.studio-resources']:
    expect(page.locator(selector)).to_have_count(0)
   expect_independent_project_tabs(page,1)
   assert not errors,errors
   if output:page.screenshot(path=str(output/f'empty-{width}.png'))
   page.evaluate("""data=>{state.projects[0].files=[{id:'plan-one',name:'Plano de prueba.png',cat:'plano',type:'image/png',data}];render();}""",data)
   expect(page.locator('.studio-canvas .plan-editor canvas').first).to_be_visible()
   page.wait_for_function("document.querySelector('.plan-paper')?.clientWidth>0")
   plan_toggle=page.locator('.studio-project-tools').get_by_role('tab',name='Planos',exact=True)
   sidebar=page.locator('.studio-plan-sidebar')
   expect(plan_toggle).to_have_attribute('aria-expanded','true')
   plan_toggle.click()
   expect(sidebar).to_be_hidden()
   assert page.locator('.plan-paper').evaluate("e=>getComputedStyle(e).boxShadow==='none'")
   assert page.locator('.studio-layout').evaluate("""layout=>{
    const area=layout.getBoundingClientRect(), canvas=layout.querySelector('.studio-canvas').getBoundingClientRect();
    return canvas.x===area.x&&canvas.width===area.width;
   }""")
   expect(page.locator('.studio-resources,.plan-gallery,.studio-plan-toolbar')).to_have_count(0)
   expect(page.locator('.studio-plan-display>header')).to_be_hidden()
   expect(page.locator('.studio-plan-display .plan-viewer-bar')).to_be_hidden()
   fitted=page.locator('.plan-paper').bounding_box();viewport=page.locator('.plan-viewport').bounding_box()
   assert fitted['width']<=viewport['width'] and fitted['height']<=viewport['height'],(width,fitted,viewport)
   expect(page.locator('.studio-plan-navigation')).to_contain_text('100%')
   page.get_by_role('button',name='Acercar',exact=True).click()
   expect(page.locator('.studio-plan-navigation')).to_contain_text('125%')
   before=page.evaluate('projectPlanDialog.context()')
   plan_toggle.click()
   expect(sidebar.get_by_role('button',name='Plano de prueba.png',exact=True)).to_be_visible()
   expect(sidebar.get_by_role('region',name='Capas DWG')).to_have_count(0)
   plan_toggle.click()
   expect(sidebar).to_be_hidden()
   assert page.evaluate('projectPlanDialog.context().zoom')==before['zoom']
   if output:page.screenshot(path=str(output/f'canvas-{width}.png'))
   purchases=page.evaluate('JSON.stringify(state.projects[0].rooms)')
   dock=page.locator('.studio-project-tools')
   expect(dock.get_by_role('tab')).to_have_count(9)
   dock.get_by_role('tab',name='Compras',exact=True).click()
   overview=page.locator('.shopping-list-index-host')
   expect(overview.get_by_role('heading',name='Listas de compra',exact=True)).to_be_visible()
   overview.get_by_role('button',name='Abrir Salón ficticio',exact=True).click()
   shopping=page.locator('.studio-project-shopping')
   expect(shopping.locator('.shopping-product-card').first).to_be_visible()
   expect_project_bar_separator(page)
   assert page.locator('#desktop-header').bounding_box()['y']==header_top
   if width==1440:
    assert page.evaluate("""()=>{
      const main=document.querySelector('.main'), header=document.getElementById('desktop-header');
      const original=header.getBoundingClientRect().top;
      const spacer=document.getElementById('view').appendChild(document.createElement('div'));
      spacer.style.height='120vh';
      main.scrollTop=500;
      const fixed=main.scrollTop>0 && header.getBoundingClientRect().top===original;
      spacer.remove();
      main.scrollTop=0;
      return fixed;
     }""")
   expect(dock.get_by_role('tab',name='Compras',exact=True)).to_have_attribute('aria-selected','true')
   expect(page.locator('.studio-layout, .studio-plan-sidebar, .studio-split-host')).to_have_count(0)
   assert page.evaluate('JSON.stringify(state.projects[0].rooms)')==purchases
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
   assert shopping.bounding_box()['width']>width*.85 if width<761 else True
   dock.get_by_role('tab',name='Planos',exact=True).click()
   expect(page.locator('.studio-canvas .plan-editor')).to_be_visible()
   assert page.evaluate('projectPlanDialog.context().zoom')==before['zoom']
   expect(page.locator('#desktop-header [data-slot=breadcrumb]')).to_have_count(0)
   expect(page.locator('.project-dock')).to_have_count(0)
   corner=page.locator('#moderno-secretario-corner')
   corner.get_by_role('button',name='Secretario',exact=True).click()
   popup=corner.get_by_role('dialog',name='Secretario',exact=True)
   expect(popup).to_be_visible()
   popup_box=popup.bounding_box()
   assert popup_box['y']>=0 and popup_box['y']+popup_box['height']<=height
   popup.get_by_role('button',name='Plegar chat',exact=True).click()
   expect(popup).to_be_hidden()
   expect(corner.get_by_role('button',name='Restaurar chat',exact=True)).to_be_visible()
   page.evaluate("projTab('notas')")
   notes_frame=page.frame_locator('.project-notes-frame')
   field=notes_frame.get_by_role('textbox',name='Notas internas del proyecto',exact=True)
   expect(field).to_have_value('Notas anteriores que deben conservarse')
   page.evaluate("state.projects[0].notes='Nota remota ficticia';render()")
   expect(field).to_have_value('Nota remota ficticia')
   page.evaluate("state.projects[0].notes='Notas anteriores que deben conservarse';render()")
   field.fill('Nota de prueba sin guardar')
   page.evaluate("projTab('tareas')")
   expect(page.get_by_role('alertdialog')).to_be_visible()
   page.get_by_role('button',name='Seguir editando',exact=True).click()
   expect(field).to_have_value('Nota de prueba sin guardar')
   page.evaluate("projTab('tareas')")
   page.get_by_role('button',name='Salir sin guardar',exact=True).click()
   expect(page.locator('.studio-task-board [data-slot=kanban-board]')).to_be_visible()
   assert page.evaluate('state.projects[0].notes')=='Notas anteriores que deben conservarse'
   page.evaluate("projTab('notas')");field.fill('Nota de prueba guardada')
   expect(notes_frame.get_by_role('button',name='Guardar notas',exact=True)).to_have_count(0)
   page.wait_for_function("state.projects[0].notes==='Nota de prueba guardada'&&!ModernoProjectStudio.dirty()")
   assert page.evaluate('state.projects[0].notes')=='Nota de prueba guardada'
   assert not page.evaluate('ModernoProjectStudio.dirty()')
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
   # Every exit uses the existing confirmation; cancelling retains both text and context.
   page.evaluate("()=>{window.realPersistEditorCopy=persistEditorCopy;persistEditorCopy=async()=>{throw Error('Fallo ficticio de almacenamiento')};}")
   field.fill('Borrador protegido')
   page.evaluate("projTab('notas')")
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
   expect(notes_frame.get_by_role('alert').filter(has_text='Fallo ficticio')).to_be_visible()
   assert page.evaluate('state.projects[0].notes')=='Nota de prueba guardada'
   expect(field).to_have_value('Borrador protegido')
   page.evaluate("projTab('tareas')")
   page.get_by_role('alertdialog').get_by_role('button',name='Guardar notas',exact=True).click()
   expect(page.get_by_role('alertdialog').get_by_role('alert')).to_contain_text('Fallo ficticio')
   page.evaluate('()=>{persistEditorCopy=window.realPersistEditorCopy;}')
   page.get_by_role('alertdialog').get_by_role('button',name='Guardar notas',exact=True).click()
   expect(page.locator('.studio-task-board [data-slot=kanban-board]')).to_be_visible()
   assert page.evaluate('state.projects[0].notes')=='Borrador protegido'
   # Project tools remain available through their existing section handlers.
   for key in ['planos','archivos','listas','fin','tareas','calobra','obra','diario','notas','conversaciones','pres','cliente','proyecto']:
    page.evaluate('key=>projTab(key)',key)
    page.wait_for_function('key=>state.projTab===key',arg=key)
   # Several plans open directly and can be selected in the secondary sidebar.
   page.evaluate("()=>{const p=state.projects[0];p.files.push({...p.files[0],id:'plan-two',name:'Segundo plano.png'});ModernoProjectStudio.context().selected=null;ModernoProjectStudio.context().library=false;projTab('planos')}")
   expect(page.locator('.studio-plan-display .plan-sheet canvas').first).to_be_visible()
   if plan_toggle.get_attribute('aria-expanded')=='false':plan_toggle.click()
   sidebar.get_by_role('button',name='Segundo plano.png',exact=True).click()
   expect(page.locator('.studio-plan-display h2')).to_have_text('Segundo plano.png')
   if width<768:expect(page.locator('.studio-plan-navigation')).to_be_hidden()
   plan_toggle.click()
   expect(sidebar).to_be_hidden()
   expect(page.locator('.studio-canvas .plan-editor')).to_be_visible()
   page.get_by_role('button',name='Acercar',exact=True).click()
   for _ in range(10):page.get_by_role('button',name='Acercar',exact=True).click()
   page.locator('.plan-viewport').evaluate('e=>{e.scrollLeft=80;e.scrollTop=50}')
   position=page.evaluate('projectPlanDialog.context()')
   page.evaluate('projectOpen(9002)')
   page.wait_for_function('state.currentProject===9002')
   expect(page.locator('#project-window-9002')).to_be_visible()
   if width in [1440,390]:expect_independent_project_tabs(page,2)
   page.evaluate('projectOpen(9001)');page.wait_for_function('state.currentProject===9001&&!!projectPlanDialog?.details()')
   if width in [1440,390]:expect_independent_project_tabs(page,2)
   assert page.evaluate('ModernoProjectStudio.context().selected')=='files:plan-two'
   assert page.evaluate('projectPlanDialog.context()')==position
   if width in [1440,320]:
    page.evaluate("projTab('notas')")
    notes=notes_frame.get_by_role('textbox',name='Notas internas del proyecto',exact=True)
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
    if width in [1440,390] and id==9003:expect_independent_project_tabs(page,3)
   expect(windows.locator('[role=tab][data-project]')).to_have_count(14)
   expect(windows.get_by_role('tab',selected=True)).to_have_count(1)
   expect(windows.get_by_role('tab').last).to_have_attribute('data-project','9002')
   page.wait_for_function("""()=>{
    const tabs=document.querySelector('#project-window-bar .pw-window-host')?.shadowRoot?.querySelector('.pw-tabs');
    const active=tabs?.querySelector('[aria-selected=true]');
    if(!active||tabs.scrollWidth<=tabs.clientWidth||!tabs.scrollLeft)return false;
    return active.getBoundingClientRect().right<=tabs.getBoundingClientRect().right+1;
   }""")
   active=windows.get_by_role('tab',selected=True)
   assert active.evaluate('e=>getComputedStyle(e).fontFamily.includes("Moderno Manrope")')
   expect(active).to_have_css('font-weight','500')
   assert round(active.bounding_box()['height'])==32
   active.press('ArrowLeft')
   page.wait_for_function('state.currentProject===9013')
   expect(active).to_have_attribute('data-project','9013')
   expect_independent_project_tabs(page,14)
   active.press('End')
   page.wait_for_function('state.currentProject===9002')
   if width in [1440,390]:expect_independent_project_tabs(page,14)
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
   total=page.evaluate('state.projects.length')
   active.press('Delete')
   page.wait_for_function('state.currentProject===9014')
   expect(windows.locator('[role=tab][data-project]')).to_have_count(13)
   assert page.evaluate('state.projects.length')==total
   windows.locator('button.pw-close[data-project="9012"]').click()
   expect(windows.locator('[role=tab][data-project]')).to_have_count(12)
   assert page.evaluate('[state.currentProject,state.projects.length]')==[9014,total]
   page.evaluate("""()=>{
    const p=state.projects.find(p=>p.id===state.currentProject);
    p.tasks=[{id:201,title:'Revisión ficticia',col:'rev',assignees:['Persona ficticia'],important:true,due:'2026-12-10'},
     {id:202,title:'Encargo ficticio',col:'pend',type:'Diseño',deps:[201]}];
    render();
   }""")
   dock=page.locator('.studio-project-tools')
   expect(dock.get_by_role('tab')).to_have_count(9)
   dock.get_by_role('tab',name='Tareas',exact=True).press('Enter')
   expect(dock.get_by_role('tab',name='Tareas',exact=True)).to_have_attribute('aria-selected','true')
   expect(page.locator('.studio-plan-sidebar')).to_have_count(0)
   board=page.locator('.studio-task-board')
   columns=board.locator('[data-slot=kanban-column]')
   expect(columns).to_have_count(4)
   expect(board.locator('[data-slot=kanban-item]')).to_have_count(2)
   widths=columns.evaluate_all('nodes=>nodes.map(node=>node.getBoundingClientRect().width)')
   minimum_width=223 if width>=1024 else 256
   assert min(widths)>=minimum_width and max(widths)-min(widths)<1, (width,widths)
   assert board.locator('[data-slot=kanban-board]').evaluate('node=>getComputedStyle(node).gap')=='20px'
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
   task=board.get_by_role('button',name='Revisión ficticia',exact=True)
   task.press('Enter')
   detail=page.get_by_role('dialog',name='Detalle de tarea',exact=True)
   expect(detail.get_by_text('Revisión ficticia',exact=True)).to_be_visible()
   assert detail.evaluate("element=>getComputedStyle(element).borderRadius")!='0px'
   detail.get_by_role('button',name='Cerrar detalle',exact=True).click()
   expect(detail).to_have_count(0)
   board.get_by_role('button',name='Nueva tarea',exact=True).click()
   new_task=page.get_by_role('dialog',name='Nueva tarea',exact=True)
   expect(new_task).to_be_visible()
   new_task.get_by_role('button',name='Cerrar detalle',exact=True).click()
   expect(new_task).to_have_count(0)
   for dark in [True,False]:
    page.evaluate('(dark)=>document.body.classList.toggle("dark",dark)',dark)
    if dark: expect(board).to_have_class(re.compile(r'\bdark\b'))
    else: expect(board).not_to_have_class(re.compile(r'\bdark\b'))
   if width==1440:
    def move_task():
     start=board.locator('[data-slot=kanban-item][data-value="202"]').bounding_box()
     dest=board.locator('[data-slot=kanban-column][data-value="prog"]').bounding_box()
     page.mouse.move(start['x']+start['width']/2,start['y']+start['height']/2)
     page.mouse.down()
     page.mouse.move(dest['x']+dest['width']/2,dest['y']+60,steps=24)
     page.mouse.up()
    move_task()
    confirm=page.get_by_role('button',name='Empezarla igualmente',exact=True)
    expect(confirm).to_be_visible()
    assert page.evaluate('state.projects.find(p=>p.id===state.currentProject).tasks[1].col')=='pend'
    confirm.click()
    expect(board.locator('[data-slot=kanban-column][data-value="prog"] [data-slot=kanban-item]')).to_have_count(1)
    assert page.evaluate('state.projects.find(p=>p.id===state.currentProject).tasks[1].col')=='prog'
   filters=board.get_by_role('button',name='Filtros',exact=True)
   filters.click()
   important=board.get_by_role('menuitemradio',name='Importantes',exact=True)
   important.click()
   expect(important).to_be_checked()
   expect(board.locator('[data-slot=kanban-item]')).to_have_count(1)
   board.get_by_role('menuitem',name='Vista de lista',exact=True).click()
   task_views=page.locator('.studio-tasks-toolbar')
   task_list=page.get_by_role('region',name='Lista de tareas del proyecto')
   expect(task_list.get_by_role('table')).to_be_visible()
   expect(page.locator('.kanban')).to_be_hidden()
   search_tasks=task_list.get_by_role('searchbox',name='Buscar tareas del proyecto')
   search_tasks.fill('revision')
   row=task_list.get_by_role('button',name='Revisión ficticia')
   expect(row).to_be_visible()
   row.click()
   expect(detail.get_by_text('Revisión ficticia',exact=True)).to_be_visible()
   detail.get_by_role('button',name='Cerrar detalle',exact=True).click()
   expect(detail).to_have_count(0)
   task_views.get_by_role('tab',name='Tablero',exact=True).click()
   expect(board.get_by_text('Revisión ficticia',exact=True)).to_be_visible()
   filters.click()
   board.get_by_role('menuitem',name='Vista de lista',exact=True).click()
   expect(search_tasks).to_have_value('revision')
   page.evaluate("_accessRole='colaborador';state.myRole='colaborador';render()")
   assert page.get_by_role('tab',name='Finanzas',exact=True).count()==0
   assert page.get_by_role('button',name='Utilidades',exact=True).count()==0
   if width in [1440,390]:
    page.evaluate("document.body.classList.add('dark');projTab('notas')")
    expect(notes_frame.get_by_role('textbox',name='Notas internas del proyecto',exact=True)).to_be_visible()
    page.wait_for_function("""()=>{
     const root=document.querySelector('#project-window-bar .pw-window-host')?.shadowRoot;
     const element=root?.querySelector('.style-nova.dark .pw-tabs [aria-selected=true]');
     if(!element)return false;
     const reference=document.createElement('span');
     reference.style.color='var(--foreground)';
     element.append(reference);
     const matches=getComputedStyle(element).color===getComputedStyle(reference).color;
     reference.remove();
     return matches;
    }""")
    if output:page.screenshot(path=str(output/f'notes-dark-{width}.png'))
    assert notes_frame.get_by_role('textbox',name='Notas internas del proyecto',exact=True).evaluate('e=>getComputedStyle(e).color!==getComputedStyle(e).backgroundColor')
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
