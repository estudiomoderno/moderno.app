"""PDF and DWG presentation, native/project layers and revisions with fictional files."""
from pathlib import Path
import ast,base64,os,shutil,socket,subprocess,time,urllib.request
from playwright.sync_api import sync_playwright,expect

repo=Path(__file__).resolve().parents[1]
parsed=ast.parse((repo/'scripts/shopping-loading-browser.test.py').read_text())
setup=next(ast.literal_eval(n.value) for n in parsed.body if isinstance(n,ast.Assign) and any(isinstance(t,ast.Name) and t.id=='fixture_setup' for t in n.targets))
dwg=(repo/'scripts/fixtures/plano-ficticio-2018.dwg').read_bytes() # Generated two-layer model, without project or user data.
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
   page=browser.new_page(viewport={'width':width,'height':height});errors=[];writes=[]
   page.on('pageerror',lambda error:errors.append(str(error)))
   def route(request):
    if request.request.url.startswith(('data:','blob:')):request.continue_();return
    if not request.request.url.startswith(origin+'/'):request.abort();return
    if request.request.method not in ['GET','HEAD']:writes.append(request.request.method);request.abort();return
    request.continue_()
   page.route('**/*',route);page.goto(origin,wait_until='networkidle');page.evaluate(setup)
   page.evaluate("""async()=>{
    ESTUDIO_ID='fixture-study';state.projects[0].files=[];state.projects[0].obraPlanos=[];
    // Actual same-origin PDF.js assets, without a network call to the production CDN.
    window.pdfjsLib=await import('/brand/document-pdf/pdf.js');
    window.pdfjsLib.GlobalWorkerOptions.workerSrc='/brand/document-pdf/pdf.worker.js';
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
   expect(page.get_by_text('No hay planos activos.',exact=True)).to_be_visible()
   expect(page.locator('.studio-plan-dock')).to_have_count(0)
   with page.expect_file_chooser() as picker:
    page.get_by_role('button',name='Subir archivos',exact=True).click()
   picker.value.set_files({'name':'Plano de prueba.pdf','mimeType':'application/pdf','buffer':pdf_bytes})
   nav=page.locator('.studio-plan-navigation')
   expect(nav).to_contain_text('1 de 2')
   nav.get_by_role('button',name='Página siguiente',exact=True).click()
   expect(nav).to_contain_text('2 de 2')
   expect(page.locator('.studio-plan-display>header')).to_be_hidden()
   expect(page.locator('.studio-plan-display .plan-viewer-bar')).to_be_hidden()
   expect(page.locator('.plan-gallery,.studio-plan-toolbar')).to_have_count(0)
   toggle=page.locator('.studio-plan-dock').get_by_role('button',name='Planos',exact=True)
   sidebar=page.locator('.studio-plan-sidebar')
   expect(toggle).to_have_attribute('aria-expanded','false')
   expect(sidebar).to_be_hidden()
   toggle.click()
   expect(sidebar.get_by_role('button',name='Plano de prueba.pdf',exact=True)).to_be_visible()
   expect(sidebar.get_by_role('region',name='Capas DWG')).to_have_count(0)
   expect(sidebar.get_by_role('checkbox',name='Tareas',exact=True)).to_be_checked()
   expect(nav).to_contain_text('2 de 2')
   with page.expect_file_chooser() as adder:
    sidebar.get_by_role('button',name='Añadir plano',exact=True).click()
   adder.value.set_files({'name':'Plano de capas.dwg','mimeType':'application/vnd.dwg','buffer':dwg})
   sidebar.get_by_role('button',name='Plano de capas.dwg',exact=True).click()
   expect(sidebar.get_by_role('region',name='Capas DWG')).to_be_visible()
   expect(sidebar.get_by_role('checkbox',name='Muros ficticios')).to_be_checked()
   expect(sidebar.get_by_role('checkbox',name='Referencias ficticias')).to_be_checked()
   canvas=page.locator('.studio-plan-display .plan-sheet canvas').first
   expect(canvas).to_be_visible()
   before=canvas.evaluate('e=>e.toDataURL()')
   box=canvas.bounding_box()
   sidebar.get_by_role('checkbox',name='Muros ficticios').click()
   expect(sidebar.get_by_role('checkbox',name='Muros ficticios')).not_to_be_checked()
   page.wait_for_function("(old)=>document.querySelector('.studio-plan-display .plan-sheet canvas')?.toDataURL()!==old",arg=before)
   assert canvas.bounding_box()==box
   sidebar.get_by_role('checkbox',name='Muros ficticios').click()
   page.wait_for_function("(old)=>document.querySelector('.studio-plan-display .plan-sheet canvas')?.toDataURL()===old",arg=before)
   toggle.click()
   expect(sidebar).to_be_hidden()
   expect(canvas).to_be_visible()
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
    annotations:[{id:'site-note',page:2,type:'note',layer:'obra',color:'#101010',width:1,points:[{x:.4,y:.4}],text:'Observación ficticia'}]}};
   }""")
   sidebar.get_by_role('button',name='Plano de prueba.pdf',exact=True).click()
   expect(nav).to_contain_text('2 de 2')
   note=page.locator('.plan-comment-marker[data-comment-id="site-note"]')
   expect(note).to_be_visible()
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
   assert page.evaluate('JSON.stringify(state.projects[0].files[0].planAnnotations)')==before
   assert not page.evaluate('state.projects[0].files.at(-1).planAnnotations')
   page.wait_for_function("""()=>JSON.parse(localStorage.getItem(LS_KEY)||'{}').state?.projects[0]?.files.some(f=>f.name==='Revisión de plano.dwg'&&f.cli===false)""")
   sidebar.get_by_role('button',name='Opciones de Revisión de plano.dwg').click()
   sidebar.get_by_role('menuitem',name='Versiones anteriores').press('ArrowRight')
   sidebar.get_by_role('menuitem',name='1 · Plano de prueba.pdf').click()
   expect(note).to_be_visible()
   if width==1440:
    previous_files=page.evaluate('JSON.stringify(state.projects[0].files)')
    page.evaluate("""()=>{window.fixtureSave=persistEditorCopy;persistEditorCopy=async()=>{throw Error('Error ficticio de persistencia del plano');};}""")
    sidebar.get_by_role('button',name='Opciones de Revisión de plano.dwg').click()
    with page.expect_file_chooser() as retry:
     sidebar.get_by_role('menuitem',name='Actualizar plano',exact=True).click()
    retry.value.set_files({'name':'Revisión no guardada.dwg','mimeType':'application/vnd.dwg','buffer':dwg})
    expect(page.get_by_text('Error ficticio de persistencia del plano',exact=True)).to_be_visible()
    assert page.evaluate('JSON.stringify(state.projects[0].files)')==previous_files
    page.evaluate('persistEditorCopy=fixtureSave')
   page.evaluate("document.body.classList.add('dark')")
   expect(sidebar).to_have_class('studio-plan-sidebar dark')
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
   assert not errors,errors;assert not writes,writes
   print(width,'PASS: PDF opens directly, CAD layers, panel, native drawing and versions.',flush=True)
   page.close()
  browser.close()
finally:server.terminate();server.wait(timeout=5)
