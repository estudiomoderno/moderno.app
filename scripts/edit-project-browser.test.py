"""Project editing in Sheet 8 against an isolated fictitious study."""
from pathlib import Path
import ast,os,socket,subprocess,time,urllib.request,sys
from playwright.sync_api import sync_playwright,expect
repo=Path(__file__).resolve().parents[1]
output=Path(sys.argv[1]) if len(sys.argv)>1 else None
if output:output.mkdir(parents=True,exist_ok=True)
parsed=ast.parse((repo/'scripts/shopping-loading-browser.test.py').read_text())
setup=next(ast.literal_eval(n.value) for n in parsed.body if isinstance(n,ast.Assign) and any(isinstance(t,ast.Name) and t.id=='fixture_setup' for t in n.targets))
urbanization='Urbanización Mirador Zambrana'
urbanization_label=f'{urbanization}, Churriana, Alhaurín de la Torre, España'
urbanization_sdk="""({name, label}) => {
 const calls=window.urbanizationFixture={queries:[], details:[]};
 const text=value=>({text:value,toString:()=>value});
 const component=(longText,...types)=>({longText,types});
 const place={
  id:'fixture-urbanization',
  async fetchFields({fields}) {
   calls.details.push(fields);
   this.addressComponents=[
    component('Churriana','sublocality','sublocality_level_1','political'),
    component('Alhaurín de la Torre','administrative_area_level_3','political'),
    component('Málaga','administrative_area_level_2','political'),
    component('España','country','political'),
   ];
   return {place:this};
  },
 };
 window.google={maps:{async importLibrary(library) {
  if(library!=='places')throw Error('Librería inesperada en la prueba de direcciones');
  return {
   AutocompleteSessionToken:class {},
   AutocompleteSuggestion:{async fetchAutocompleteSuggestions({input}) {
    calls.queries.push(input);
    return {suggestions:[{placePrediction:{text:text(label),mainText:text(name),toPlace:()=>place}}]};
   }},
  };
 }}};
 window.ModernoPlaces=window.originalPlacesAdapter;
 customizeModal(9001,'data');
}"""
with socket.socket() as sock:sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
origin=f'http://127.0.0.1:{port}'
server=subprocess.Popen(['node','scripts/dev-server.mjs'],cwd=repo,env=dict(os.environ,PORT=str(port),SUPABASE_URL='https://edit-project-fixture.supabase.co',SUPABASE_ANON_KEY='sb_publishable_offline_fixture_only_no_credentials_49'),stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
opener=urllib.request.build_opener(urllib.request.ProxyHandler({}))
try:
 for _ in range(100):
  try:
   with opener.open(origin,timeout=1) as r:assert 'moderno_pruebas_edit-project-fixture' in r.read().decode()
   break
  except OSError:time.sleep(.05)
 else:raise AssertionError('Official isolated server unavailable')
 with sync_playwright() as p:
  browser=p.chromium.launch(executable_path='/usr/bin/chromium' if Path('/usr/bin/chromium').exists() else None,headless=True,args=['--no-sandbox'])
  for width,height in [(1440,1000),(1024,768),(768,1024),(390,844)]:
   page=browser.new_page(viewport={'width':width,'height':height},locale='es-ES');errors=[];writes=[]
   page.on('pageerror',lambda e:errors.append(str(e)))
   def route(r):
    if not r.request.url.startswith(origin+'/'):r.abort();return
    if r.request.method not in ['GET','HEAD']:writes.append(r.request.method);r.abort();return
    if width==1440 and r.request.url==origin+'/places-config.json':
     r.fulfill(json={'browserKey':'AIza'+'x'*35,'locationPersistenceReady':False});return
    r.continue_()
   page.route('**/*',route);page.goto(origin,wait_until='networkidle');page.evaluate(setup)
   if width==1440:page.evaluate('window.originalPlacesAdapter=window.ModernoPlaces')
   page.evaluate("Object.assign(state.projects[0],{addr:'Calle ficticia 12, Portal B 2º A, Ciudad, Provincia, 00123, España',cp:'00123',city:'Ciudad',country:'España',tags:['Reforma'],color:'#abcabc'});state.clients.push({name:'Cliente alternativo ficticio',type:'Cliente'});window.editBaseline=JSON.stringify(state.projects[0]);newProject()")
   create=page.locator('[data-project-form="create"]');expect(create).to_be_visible();input_style=create.get_by_label('Nombre del proyecto',exact=True).evaluate('e=>({radius:getComputedStyle(e).borderRadius,font:getComputedStyle(e).fontFamily})')
   dialog=page.locator('.project-edit-panel')
   page.evaluate('closeModal();customizeModal(9001,"data")');expect(dialog).to_be_visible();dialog.evaluate('e=>Promise.all(e.getAnimations().map(a=>a.finished))')
   expect(dialog).to_have_accessible_name('Editar proyecto')
   expect(dialog).to_have_attribute('data-side','right')
   box=dialog.bounding_box()
   usable=page.evaluate('visualViewport?.width||document.documentElement.clientWidth')
   right_gap=width-box['x']-box['width']
   assert (-2 <= right_gap <= 17 if width < 640 else 13 <= right_gap <= 34),(width,usable,box)
   assert abs(box['width']-min(usable,512))<3,(width,usable,box)
   assert dialog.get_by_label('Nombre del proyecto',exact=True).evaluate('e=>({radius:getComputedStyle(e).borderRadius,font:getComputedStyle(e).fontFamily})')==input_style
   assert 'Editar datos del proyecto' not in dialog.inner_text() and 'Nombre, estado, cliente y etiquetas.' not in dialog.inner_text()
   expect(dialog.get_by_role('button',name='Crear cliente nuevo',exact=True)).to_have_count(1);expect(dialog.get_by_role('button',name='Sin cliente',exact=True)).to_have_count(0)
   expect(page.locator('.project-client-matches,.project-create-client')).to_have_count(0)
   address=dialog.get_by_label('Calle',exact=True);expect(address).to_have_value('Calle ficticia')
   for label,value in [('Número','12'),('Dirección 2','Portal B 2º A'),('Ciudad','Ciudad'),('Provincia','Provincia'),('Código postal','00123'),('País','España')]:expect(dialog.get_by_label(label,exact=True)).to_have_value(value)
   def fill_address(text):
    for label in ['Número','Dirección 2','Ciudad','Provincia','Código postal','País']:dialog.get_by_label(label,exact=True).fill('')
    dialog.get_by_label('Calle',exact=True).fill(text)
   assert dialog.get_by_label('PR',exact=True).get_attribute('readonly') is not None
   if output:page.screenshot(path=str(output/f'edit-project-{width}.png'))
   name=dialog.get_by_label('Nombre del proyecto',exact=True);name.fill('abcd');name.press('End');name.press('Backspace');expect(name).to_have_value('abc')
   name.press('Escape');expect(dialog).to_be_visible();assert page.evaluate('JSON.stringify(state.projects[0])===editBaseline')
   alert=page.get_by_role('alertdialog',name='¿Descartar cambios?',exact=True)
   alert.get_by_role('button',name='Seguir editando',exact=True).click();expect(alert).to_have_count(0)
   expect(name).to_have_value('abc')
   dialog.get_by_role('button',name='Cerrar panel',exact=True).click()
   alert.get_by_role('button',name='Descartar cambios',exact=True).click();expect(dialog).to_have_count(0);assert page.evaluate('JSON.stringify(state.projects[0])===editBaseline')
   page.evaluate('customizeModal(9001,"data")');expect(dialog).to_be_visible()
   client=dialog.get_by_label('Cliente',exact=True);client.fill('Cliente inexistente ficticio')
   dialog.get_by_role('button',name='Guardar cambios',exact=True).click();expect(dialog).to_be_visible();assert page.evaluate('JSON.stringify(state.projects[0])===editBaseline')
   client.fill('Cliente alternativo ficticio');dialog.get_by_label('Nombre del proyecto',exact=True).fill('Proyecto editado ficticio');dialog.get_by_label('Estado',exact=True).click();page.get_by_role('option',name='En revisión',exact=True).click();dialog.get_by_label('Etiquetas',exact=True).fill('Reforma, Piso');fill_address('Dirección editada, Portal B, 00123, España')
   page.evaluate("()=>{window.testSave=persistEditorCopy;persistEditorCopy=async()=>{throw Error('Fallo de guardado ficticio')};}")
   dialog.get_by_role('button',name='Guardar cambios',exact=True).click();expect(dialog.get_by_role('alert')).to_contain_text('Fallo de guardado ficticio')
   expect(dialog.get_by_label('Nombre del proyecto',exact=True)).to_have_value('Proyecto editado ficticio')
   assert page.evaluate('JSON.stringify(state.projects[0])===editBaseline')
   page.evaluate('()=>{persistEditorCopy=testSave;}')
   dialog.get_by_role('button',name='Guardar cambios',exact=True).click();expect(dialog).to_have_count(0)
   saved=page.evaluate('state.projects[0]');assert saved['name']=='Proyecto editado ficticio' and saved['addr']=='Dirección editada, Portal B, 00123, España' and saved['client']=='Cliente alternativo ficticio' and saved['status']=='En revisión' and saved['tags']==['Reforma','Piso']
   assert saved['id']==9001 and saved['color']=='#abcabc' and saved['cp']=='' and saved['rooms'][0]['id']==8001
   # Same lookup component as creation, saves all location fields, manual unit survives.
   page.evaluate("""window.ModernoPlaces={available:async()=>true,canPersistLocation:()=>false,session:async()=>({close(){},search:async()=>[{label:'Calle sugerida 27, Ciudad de prueba',prediction:{}}],select:async()=>({street:'Calle sugerida',number:'27',city:'Ciudad de prueba',province:'Provincia de prueba',cp:'00123',country:'España',placeId:'fixture-only'})})};customizeModal(9001,'data')""")
   expect(dialog).to_be_visible();dialog.get_by_label('Dirección 2',exact=True).fill('Portal C, 3º B')
   search=dialog.get_by_label('Buscar dirección',exact=True);expect(search).to_be_visible();search.fill('Calle su');expect(dialog.get_by_role('option',name='Calle sugerida 27, Ciudad de prueba')).to_be_visible();search.press('ArrowDown');search.press('Enter')
   expect(search).to_have_value('Calle sugerida 27, Ciudad de prueba');expect(dialog.get_by_label('Dirección 2',exact=True)).to_have_value('Portal C, 3º B')
   dialog.get_by_role('button',name='Guardar cambios',exact=True).click();expect(dialog).to_have_count(0)
   assert page.evaluate("state.projects[0].addr==='Calle sugerida 27, Portal C, 3º B, Ciudad de prueba, Provincia de prueba, 00123, España'&&state.projects[0].cp==='00123'&&!('placeId' in state.projects[0])")
   page.evaluate("customizeModal(9001,'data')");expect(dialog).to_be_visible()
   for label,value in [('Calle','Calle sugerida'),('Número','27'),('Dirección 2','Portal C, 3º B'),('Ciudad','Ciudad de prueba'),('Provincia','Provincia de prueba'),('Código postal','00123'),('País','España')]:expect(dialog.get_by_label(label,exact=True)).to_have_value(value)
   dialog.get_by_label('Dirección 2',exact=True).fill('Portal D, 4º A');dialog.get_by_role('button',name='Guardar cambios',exact=True).click();expect(dialog).to_have_count(0)
   page.evaluate("customizeModal(9001,'data')");expect(dialog).to_be_visible();expect(dialog.get_by_label('Dirección 2',exact=True)).to_have_value('Portal D, 4º A');dialog.get_by_role('button',name='Cancelar',exact=True).click();expect(dialog).to_have_count(0)
   if width==1440:
    # Exercise the shipped adapter with a Google SDK fixture, including Place Details.
    page.evaluate(urbanization_sdk,{'name':urbanization,'label':urbanization_label})
    search=dialog.get_by_label('Buscar dirección',exact=True)
    search.fill('Urbanización Zambrana alh')
    dialog.get_by_role('option',name=urbanization_label,exact=True).click()
    expect(dialog.get_by_role('status')).to_contain_text('Dirección seleccionada')
    expect(search).to_have_value(urbanization_label)
    expected_address={
     'Calle':urbanization,'Número':'','Dirección 2':'Portal D, 4º A',
     'Ciudad':'Alhaurín de la Torre','Provincia':'Málaga','Código postal':'','País':'España',
    }
    for label,value in expected_address.items():
     expect(dialog.get_by_label(label,exact=True)).to_have_value(value)
    assert page.evaluate('urbanizationFixture')=={
     'queries':['Urbanización Zambrana alh'],'details':[['id','addressComponents']],
    }
    dialog.get_by_role('button',name='Guardar cambios',exact=True).click()
    expect(dialog).to_have_count(0)
    page.evaluate("customizeModal(9001,'data')")
    expect(dialog).to_be_visible()
    for label,value in expected_address.items():
     expect(dialog.get_by_label(label,exact=True)).to_have_value(value)
    dialog.get_by_role('button',name='Cancelar',exact=True).click()
    expect(dialog).to_have_count(0)
   # Address-only change schedules persistence, and an unchanged historical client remains valid.
   page.evaluate("state.projects[0].client='Cliente histórico ficticio';window.oldPersist=persistEditorCopy;window.editPersistCount=0;persistEditorCopy=async()=>{editPersistCount++;await oldPersist()};customizeModal(9001,'data')")
   expect(dialog).to_be_visible();fill_address('Solo cambia la dirección')
   dialog.get_by_role('button',name='Guardar cambios',exact=True).click();expect(dialog).to_have_count(0)
   assert page.evaluate("editPersistCount>0&&state.projects[0].addr==='Solo cambia la dirección'&&state.projects[0].client==='Cliente histórico ficticio'")
   page.evaluate('persistEditorCopy=oldPersist')
   if width==768:
    page.set_viewport_size({'width':width,'height':465})
    page.evaluate("customizeModal(9001,'data')")
    dialog.get_by_label('País',exact=True).fill('España')
    assert dialog.get_by_role('button',name='Guardar cambios',exact=True).bounding_box()['y']+32 <= 465
    dialog.get_by_role('button',name='Guardar cambios',exact=True).click();expect(dialog).to_have_count(0)
    page.set_viewport_size({'width':width,'height':height})
   if width in (1440,390):
    page.evaluate("""()=>{
      const base=structuredClone(state.projects[0]);
      state.projects=Array.from({length:20},(_,i)=>({...base,id:i+9001,num:'PR-'+(i+1),name:'Obra ficticia '+(i+1),tasks:[]}));
      go('proyectos');
    }""")
    card=page.locator('#projects-overview [data-project-id="9010"]')
    action=card.locator('[data-project-edit-origin]')
    action.scroll_into_view_if_needed()
    scroll=page.evaluate("document.querySelector('.main').scrollTop")
    assert scroll>0
    action.click()
    page.get_by_role('menuitem',name='Editar datos',exact=True).click()
    dialog.get_by_label('Calle',exact=True).fill('Proyecto desde listado')
    dialog.get_by_role('button',name='Crear cliente nuevo',exact=True).click()
    page.locator('#modalBox').get_by_role('button',name='Cancelar',exact=True).click()
    expect(dialog.get_by_label('Calle',exact=True)).to_have_value('Proyecto desde listado')
    if width==1440:
     backdrop=page.locator('.new-project-sheet-host [data-slot=sheet-overlay]')
     backdrop.click(position={'x':40,'y':70});expect(alert).to_be_visible()
     alert.get_by_role('button',name='Seguir editando',exact=True).click()
    dialog.get_by_role('button',name='Guardar cambios',exact=True).click();expect(dialog).to_have_count(0)
    expect(action).to_be_focused()
    page.wait_for_function("top=>Math.abs(document.querySelector('.main').scrollTop-top)<2",arg=scroll)
    action.click();page.get_by_role('menuitem',name='Editar datos',exact=True).click()
    expect(dialog.get_by_label('Calle',exact=True)).to_have_value('Proyecto desde listado')
    dialog.get_by_role('button',name='Cancelar',exact=True).click();expect(dialog).to_have_count(0)
   # The same fields are available to collaborators; stale identity cannot save.
   page.evaluate("_accessRole='colaborador';customizeModal(9001,'data')");expect(dialog).to_be_visible();fill_address('Dirección colaboradora ficticia');dialog.get_by_role('button',name='Guardar cambios',exact=True).click();expect(dialog).to_have_count(0)
   assert page.evaluate("state.projects[0].addr==='Dirección colaboradora ficticia'")
   page.evaluate("customizeModal(9001,'data')");expect(dialog).to_be_visible();fill_address('No se debe guardar');page.evaluate("state.sessionUser.id='otra-sesion-ficticia'");dialog.get_by_role('button',name='Guardar cambios',exact=True).click();expect(dialog).to_be_visible();assert page.evaluate("state.projects[0].addr==='Dirección colaboradora ficticia'")
   dialog.get_by_role('button',name='Cancelar',exact=True).click();expect(dialog).to_have_count(0);assert not errors,errors;assert not writes,writes
   print(width,'PASS: Sheet 8, dirección guardada, cierre y fallo de guardado, persistencia, permisos y aislamiento',flush=True)
   page.close()
  browser.close()
finally:server.terminate();server.wait(timeout=5)
