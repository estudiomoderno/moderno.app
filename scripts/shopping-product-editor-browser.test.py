"""Product editor layout, draft actions and preservation on the isolated official server."""
from pathlib import Path
import os,shutil,socket,subprocess,time,urllib.request,sys
from playwright.sync_api import sync_playwright,expect

repo=Path(__file__).resolve().parents[1]
output=Path(sys.argv[1]) if len(sys.argv)>1 else None
if output:output.mkdir(parents=True,exist_ok=True)
with socket.socket() as sock:sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
origin=f'http://127.0.0.1:{port}'
server=subprocess.Popen(['node','scripts/dev-server.mjs'],cwd=repo,env=dict(os.environ,PORT=str(port),SUPABASE_URL='https://ui-fixture.supabase.co',SUPABASE_ANON_KEY='sb_publishable_offline_fixture_only_no_credentials_49'),stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
opener=urllib.request.build_opener(urllib.request.ProxyHandler({}))
try:
 for attempt in range(100):
  try:
   with opener.open(origin,timeout=1) as response:html=response.read().decode()
   assert 'const LS_KEY="moderno_pruebas_ui-fixture";' in html
   assert 'const SUPABASE_URL = "https://auth.moderno.app";' not in html
   break
  except OSError:time.sleep(.05)
 else:raise AssertionError('Official isolated server did not start')
 with sync_playwright() as p:
  browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or shutil.which('chromium'),headless=True,args=['--no-sandbox'])
  for width,height in [(1440,900),(1100,768),(390,844),(320,568)]:
   page=browser.new_page(viewport={'width':width,'height':height},locale='es-ES');errors=[];writes=[]
   page.set_default_timeout(12000)
   page.on('pageerror',lambda e:errors.append(str(e)))
   def route(r):
    if not r.request.url.startswith(origin+'/'):r.abort();return
    if r.request.method not in ['GET','HEAD']:writes.append(r.request.method);r.abort();return
    r.continue_()
   page.route('**/*',route);page.goto(origin,wait_until='networkidle')
   page.wait_for_function('!!window.ModernoProjectWorkspace && !!window.ModernoProjectShopping && !!window.ModernoProfileComponent?.mountShoppingForm')
   page.evaluate("""()=>{
    if(sb!==null)throw Error('Backend must be disabled');
    state.sessionUser={name:'Persona ficticia',mail:'persona@example.invalid',id:'fixture'};
    state.onboarded=true;state.myRole='admin';_accessRole='admin';_accessLoading=false;
    state.account.name='Estudio ficticio';state.account.apiToken='';state.account.billContacts=[];
    BRAND.cm.name='Estudio ficticio';state.brandFilter='all';
    const project=structuredClone(state.projects[0]);
    Object.assign(project,{id:9001,num:'PR-9001',name:'Proyecto ficticio',brand:'cm',tpl:false,client:'Cliente ficticio',tasks:[],files:[],rooms:[
     {id:8001,kind:'estancia',name:'Salón ficticio',icon:'sofa'},
     {id:8002,kind:'estancia',name:'Dormitorio ficticio',icon:'bed'},
     {id:8003,kind:'pav',name:'Pavimentos ficticios',icon:'wall'},
     {id:8004,kind:'otra',name:'Otras compras ficticias',icon:'bulb'}
    ].map((room,i)=>({...room,created:'2026-10-19',sections:[{id:'section-'+i,name:'General',items:[{name:'Producto ficticio '+i,price:25+i,qty:2,unit:'ud',status:'Pendiente',supplier:'Proveedor ficticio',sku:'FIC-'+i}]}]}))});
    state.projects=[project];state.clients=[{name:'Cliente ficticio',type:'Cliente',brand:'cm',email:'cliente@example.invalid'}];
    state.entries=[];state.invoices=[];state.quotes=[];state.docs=[];state.library=[];state.catalog=[];state.notifs=[];
    state.collapsed={'g-9001-estancia':false,'g-9001-pav':false,'g-9001-otra':false,'unrelated':true};
    applySessionUI();drawBrandSwitch();showLogin(false);go('proyecto',9001);projTab('listas');
    window.records=()=>JSON.stringify({projects:state.projects,clients:state.clients,invoices:state.invoices,quotes:state.quotes,entries:state.entries,collapsed:state.collapsed});
    window.baseline=records();window.printCount=0;window.print=()=>{printCount++;window.printHTML=document.getElementById('printZone').innerHTML;};
   }""")
   page.evaluate("openRoom(9001,8001);window.records=()=>JSON.stringify({projects:state.projects,library:state.library,quotes:state.quotes,invoices:state.invoices});window.sourceBaseline=records()")
   page.evaluate("""()=>{
    Object.assign(state.projects[0].rooms[0].sections[0].items[0],{
     id:'product-fictional',price:100,cost:80,qty:2,margin:null,unit:'ud',status:'Revisión Cliente',
     name:'Sillón ficticio',url:'https://tienda.example.invalid/producto',sku:'FIC-001',supplier:'Proveedor ficticio',
     dims:'76 × 79 × 80 cm',material:'Poliéster',color:'Azul índigo',plazo:'2-3 semanas',note:'Nota ficticia',
     img:'/brand/illustrations/nuevo-producto.webp',files:[{name:'Ficha ficticia.pdf',data:'archivo-ficticio',type:'application/pdf'}],
     custom:{preserve:true},libId:7101
    });
    state.library=[{id:7101,name:'Maestro ficticio',price:110,cost:85,unit:'ud'}];
    window.editorBaseline=records();itemModal(0,0);
   }""")
   host=page.locator('[data-shopping-panel=editor]')
   box=host.get_by_role('dialog',name='Editar producto',exact=True)
   name=box.get_by_label('Nombre',exact=True)
   footer=box.locator('[data-slot=sheet-footer]');save=footer.get_by_role('button',name='Guardar',exact=True)
   expect(box).to_be_visible();expect(footer).to_be_visible()
   delete=footer.get_by_role('button',name='Eliminar producto',exact=True)
   delete.click();confirm=page.get_by_role('alertdialog',name='¿Eliminar producto?',exact=True);expect(confirm).to_be_visible()
   confirm.get_by_role('button',name='Cancelar',exact=True).click()
   expect(delete).to_be_focused();assert page.evaluate('records()===editorBaseline')
   if output:page.screenshot(path=str(output/f'producto-claro-{width}.png'))
   page.evaluate("document.body.classList.add('dark')")
   expect(host).to_have_class('dark')
   expect(box).to_have_css('background-color','oklch(0.269 0 0)')
   if output:page.screenshot(path=str(output/f'producto-oscuro-{width}.png'))
   page.evaluate("document.body.classList.remove('dark')")
   box.evaluate('(e)=>Promise.all(e.getAnimations().map(a=>a.finished))')
   bounds=box.bounding_box();f=footer.bounding_box()
   assert bounds['x']>=0 and bounds['y']>=0 and bounds['x']+bounds['width']<=width+1 and bounds['y']+bounds['height']<=height+1,(width,bounds)
   assert f['y']>=0 and f['y']+f['height']<=height+1,(width,f)
   assert box.evaluate('e=>e.scrollWidth<=e.clientWidth'),width
   assert footer.evaluate('e=>e.scrollWidth<=e.clientWidth'),width
   assert width-(bounds['x']+bounds['width'])<18
   assert bounds['width']<=512 and bounds['height']>=height-33
   expect(box.locator('#itDims')).to_be_attached()
   with page.expect_file_chooser() as chooser:box.get_by_role('button',name='Subir imagen',exact=True).click()
   assert chooser.value.element.get_attribute('id')=='itImgFile'
   footer_before=footer.bounding_box()
   box.get_by_role('button',name='Revisar datos de biblioteca',exact=True).click()
   box.get_by_role('checkbox',name='Nombre',exact=False).check()
   box.get_by_role('button',name='Aplicar selección al formulario',exact=True).click()
   expect(name).to_have_value('Maestro ficticio')
   assert page.evaluate('records()===editorBaseline')
   assert abs(footer.bounding_box()['y']-footer_before['y'])<1
   expect(save).to_be_in_viewport()
   box.locator('[data-slot=scroll-area-viewport]').evaluate('node=>node.scrollTo({top:0,behavior:"instant"})')
   name.fill('Cambio descartado')
   footer.get_by_role('button',name='Cancelar',exact=True).click()
   expect(host).to_have_count(0)
   assert page.evaluate('records()===editorBaseline')
   page.evaluate('itemModal(0,0)')
   expect(name).to_have_value('Sillón ficticio')
   box.locator('#itPrice').fill('120')
   box.get_by_role('button',name='20%',exact=True).click()
   expect(box.locator('#itCost')).to_have_value('100.00')
   box.locator('#itCost').fill('80')
   expect(box.locator('#itPrice')).to_have_value('96.00')
   box.locator('#itMgInp').fill('25')
   expect(box.locator('#itMgV')).to_have_value('25')
   box.locator('#itMgInp').fill('')
   expect(box.locator('#itMgV')).to_have_value('')
   box.locator('#itPrice').fill('111')
   expect(box.locator('#itCost')).to_have_value('80')
   box.locator('#itCost').fill('80')
   box.locator('#itMgInp').fill('25')
   expect(box.locator('#itPrice')).to_have_value('100.00')
   box.locator('#itQty').fill('3')
   expect(box.locator('#itSum')).to_contain_text('300,00')
   name.fill('Sillón actualizado ficticio')
   box.locator('#itAttachFiles').set_input_files({'name':'archivo ficticio.txt','mimeType':'text/plain','buffer':b'obra ficticia'})
   expect(box.get_by_text('archivo ficticio.txt',exact=True)).to_be_attached()
   save.click();expect(host).to_have_count(0)
   assert page.evaluate("""()=>{
    const it=state.projects[0].rooms[0].sections[0].items[0];
    return it.id==='product-fictional'&&it.libId===7101&&it.custom.preserve&&it.files[0].data==='archivo-ficticio'&&
     it.files[1].name==='archivo ficticio.txt'&&it.files[1].data.startsWith('data:text/plain')&&
     it.img==='/brand/illustrations/nuevo-producto.webp'&&it.name==='Sillón actualizado ficticio'&&it.price===100&&it.cost===80&&it.qty===3&&it.margin===25&&
     it.url==='https://tienda.example.invalid/producto'&&it.sku==='FIC-001'&&it.material==='Poliéster'&&it.color==='Azul índigo'&&it.note==='Nota ficticia'&&it.plazo==='2-3 semanas'&&it.status==='Revisión Cliente';
   }"""),'Editing must preserve the original product and save its added attachment'
   page.evaluate("""()=>{
    const item=getRoom().r.sections[0].items[0];item.dims='height: 76 cm; width: 79 cm';
    item.files.push({name:'Imagen producto',type:'image/webp',data:'/brand/illustrations/nueva-estancia.webp'});imgZoom(0,0);
   }""")
   viewer=page.get_by_role('dialog',name='Sillón actualizado ficticio',exact=True)
   expect(viewer).to_be_visible();expect(viewer.get_by_text('Altura: 76 cm; Ancho: 79 cm',exact=True)).to_be_visible()
   expect(viewer.get_by_role('link',name='Abrir enlace')).to_have_attribute('href','https://tienda.example.invalid/producto')
   expect(viewer.get_by_role('link',name='Abrir enlace')).to_be_in_viewport(ratio=1)
   expect(viewer.get_by_role('button',name='Editar',exact=True)).to_be_in_viewport(ratio=1)
   carousel=viewer.get_by_role('region',name='Fotografías del producto')
   expect(carousel.locator('img')).to_have_count(2)
   expect(carousel.get_by_role('button',name='Imagen anterior')).to_be_disabled()
   carousel.get_by_role('button',name='Imagen siguiente').click()
   expect(carousel.get_by_role('button',name='Imagen anterior')).to_be_enabled()
   expect(carousel.locator('img').nth(1)).to_be_in_viewport(ratio=0.8)
   if output:page.screenshot(path=str(output/f'galeria-claro-{width}.png'))
   page.evaluate("document.body.classList.add('dark')")
   expect(viewer).to_have_css('background-color','oklch(0.269 0 0)')
   if output:page.screenshot(path=str(output/f'galeria-oscuro-{width}.png'))
   page.evaluate("document.body.classList.remove('dark')")
   viewer.get_by_role('button',name='Editar',exact=True).click();expect(box).to_be_visible()
   box.get_by_role('button',name='Cerrar panel',exact=True).click();expect(host).to_have_count(0)
   page.evaluate("_accessRole='colaborador';itemModal(0,0)")
   expect(box).to_be_visible();expect(box.locator('#itCost')).to_have_count(0)
   expect(box.get_by_role('button',name='Añadir a mi biblioteca',exact=True)).to_have_count(0)
   box.get_by_role('button',name='Cancelar',exact=True).click();expect(host).to_have_count(0)
   page.evaluate("_accessRole='admin';itemModal(0,-1)")
   new=host.get_by_role('dialog',name='Añadir producto',exact=True)
   expect(new.get_by_label('Nombre',exact=True)).to_have_value('');expect(new.get_by_role('button',name='Eliminar producto',exact=True)).to_have_count(0)
   new.get_by_role('button',name='Cerrar panel',exact=True).click()
   assert page.evaluate('sb===null')
   assert not writes,writes;assert not errors,errors
   print(width,height,'PASS: responsive Sheet 8, gallery, original delete confirmation, preserved stock and references, rates, attachments, restricted role',flush=True)
   page.close()
  browser.close()
finally:server.terminate();server.wait(timeout=5)
