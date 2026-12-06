"""Project sections and diary in the full app, with fictitious records and no external writes."""
from pathlib import Path
import ast,os,re,socket,subprocess,time,urllib.request,sys
from playwright.sync_api import sync_playwright,expect
repo=Path(__file__).resolve().parents[1]
output=Path(sys.argv[1]) if len(sys.argv)>1 else None
if output:output.mkdir(parents=True,exist_ok=True)
parsed=ast.parse((repo/'scripts/shopping-loading-browser.test.py').read_text())
setup=next(ast.literal_eval(n.value) for n in parsed.body if isinstance(n,ast.Assign) and any(isinstance(t,ast.Name) and t.id=='fixture_setup' for t in n.targets))
with socket.socket() as sock:sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
origin=f'http://127.0.0.1:{port}'
server=subprocess.Popen(['node','scripts/dev-server.mjs'],cwd=repo,env=dict(os.environ,PORT=str(port),SUPABASE_URL='https://sections-fixture.supabase.co',SUPABASE_ANON_KEY='sb_publishable_offline_fixture_only_no_credentials_49'),stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
opener=urllib.request.build_opener(urllib.request.ProxyHandler({}))
try:
 for _ in range(100):
  try:
   with opener.open(origin,timeout=1) as r:assert 'moderno_pruebas_sections-fixture' in r.read().decode()
   break
  except OSError:time.sleep(.05)
 else:raise AssertionError('Official isolated server unavailable')
 with sync_playwright() as p:
  browser=p.chromium.launch(executable_path='/usr/bin/chromium' if Path('/usr/bin/chromium').exists() else None,headless=True,args=['--no-sandbox'])
  for width,height in [(1440,900),(768,1024),(390,844)]:
   page=browser.new_page(viewport={'width':width,'height':height});errors=[];writes=[]
   page.on('pageerror',lambda e:errors.append(str(e)))
   def route(r):
    if not r.request.url.startswith(origin+'/'):r.abort();return
    if r.request.method not in ['GET','HEAD']:writes.append(r.request.method);r.abort();return
    r.continue_()
   page.route('**/*',route);page.goto(origin,wait_until='networkidle');page.evaluate(setup)
   page.evaluate("""()=>{
    Object.assign(state.projects[0],{events:[{id:'other-event',cat:'other',txt:'Keep'}],notes:'Keep project notes',files:[{id:'doc',name:'Contrato.pdf',data:'data:application/pdf;base64,Zg=='},{id:'plan',cat:'plano',name:'Plano.pdf',data:'data:application/pdf;base64,Zg=='}],obraF:[{name:'Fase ficticia',color:'#333333',start:'2026-10-20',end:'2026-10-24',items:[{t:'Revisar',done:false}]}],obraPlanos:[{name:'Definitivo.pdf',type:'application/pdf',data:'data:application/pdf;base64,Zg=='}],obraAgenda:[]});
    projTab('archivos');window.before=JSON.stringify(state.projects[0]);
   }""")
   files=page.locator('.studio-files-host')
   contract=files.get_by_role('button',name='Contrato.pdf',exact=True)
   expect(contract).to_be_visible()
   list_tab=files.get_by_role('tab',name='Lista',exact=True)
   list_tab.click()
   expect(files.locator('[data-slot=data-grid-table]')).to_be_visible()
   expect(contract).to_be_visible()
   search=files.get_by_role('searchbox',name='Buscar archivos del proyecto')
   search.fill('archivo inexistente');expect(contract).to_have_count(0)
   search.fill('contrato');expect(contract).to_be_visible()
   format_filter=files.get_by_role('combobox',name='Formato de archivo')
   format_filter.click();files.get_by_role('option',name='PDF',exact=True).click()
   expect(format_filter).to_contain_text('PDF')
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
   with page.expect_file_chooser() as picker:
    files.get_by_role('button',name='Subir archivos',exact=True).click()
   assert picker.value.is_multiple()
   picker.value.set_files({'name':'Acta ficticia.txt','mimeType':'text/plain','buffer':b'Acta con datos ficticios'})
   page.wait_for_function("state.projects[0].files.some(file=>file.name==='Acta ficticia.txt'&&file.cat==='documento'&&file.cli===false&&file.data.startsWith('data:text/plain'))")
   search.fill('')
   format_filter.click();files.get_by_role('option',name='TXT',exact=True).click()
   expect(contract).to_have_count(0)
   acta=files.get_by_role('button',name='Acta ficticia.txt',exact=True)
   expect(files.get_by_role('row').filter(has_text='Acta ficticia.txt')).to_contain_text('Oculto al cliente')
   acta.click()
   expect(page.locator('#modalBox').get_by_role('link',name='Descargar',exact=True).first).to_be_visible()
   page.evaluate('closeModal();projTab("obra");projTab("archivos")')
   expect(list_tab).to_have_attribute('aria-selected','true')
   expect(format_filter).to_contain_text('TXT')
   format_filter.click();files.get_by_role('option',name='PDF',exact=True).click()
   files.get_by_role('button',name='Acciones de Contrato.pdf',exact=True).click()
   files.get_by_role('menuitem',name='Mover a Planos',exact=True).click()
   expect(contract).to_have_count(0)
   page.evaluate("projTab('planos')")
   pane=page.locator('.studio-plan-sidebar')
   expect(page.locator('.studio-plan-dock').get_by_role('button',name='Planos')).to_have_attribute('aria-expanded','true')
   expect(pane.get_by_role('button',name='Contrato.pdf',exact=True)).to_be_visible()
   expect(pane.get_by_role('button',name='Plano.pdf',exact=True)).to_be_visible()
   expect(page.locator('.plan-gallery')).to_have_count(0)
   assert page.evaluate("ModernoProjectDocuments.category(state.projects[0].files[0])==='planos'")
   page.evaluate("projectFileMove(9001,0);projTab('obra')")
   expect(page.locator('.plan-gallery')).to_have_count(0)
   expect(page.locator('#project-tab-panel').get_by_role('button',name='Calendario',exact=True)).to_have_count(0)
   dates=page.evaluate('JSON.stringify(state.projects[0].obraF)')
   page.get_by_role('tab',name='Cronograma',exact=True).click()
   gantt=page.locator('.studio-work-gantt')
   expect(gantt.locator('[data-slot=gantt-tree-pane]')).to_be_visible()
   expect(gantt.locator('[data-slot=gantt-timeline-pane]')).to_be_visible()
   phase=gantt.locator('[data-slot=gantt-tree-pane]').get_by_role('button',name='Fase ficticia',exact=True)
   expect(phase).to_be_visible()
   phase.press('Enter')
   expect(page.locator('#planIni')).to_have_value('2026-10-20')
   expect(page.locator('#planFin')).to_have_value('2026-10-24')
   page.locator('#modalBox').get_by_role('button',name='Cancelar',exact=True).click()
   gantt_period=gantt.locator('[data-slot=gantt-title]')
   initial_period=gantt_period.inner_text()
   gantt.get_by_role('button',name='Periodo siguiente',exact=True).click()
   expect(gantt_period).not_to_have_text(initial_period)
   next_gantt_period=gantt_period.inner_text()
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
   page.evaluate("document.body.classList.add('dark')")
   expect(gantt).to_have_class(re.compile(r'\bdark\b'))
   page.evaluate("document.body.classList.remove('dark')")
   page.evaluate("projTab('calobra')")
   expect(page.get_by_role('heading',name='Calendario de obra',exact=True)).to_be_visible()
   assert page.evaluate('JSON.stringify(state.projects[0].obraF)')==dates
   page.evaluate("projTab('obra')")
   expect(page.get_by_role('tab',name='Cronograma',exact=True)).to_have_attribute('aria-selected','true')
   expect(gantt_period).to_have_text(next_gantt_period)
   page.evaluate("""()=>{
    const project=state.projects[0];project.total=1000;project.payPlan=[{id:9105,concept:'Hito ficticio',amount:50,due:'2026-12-10'}];
    state.entries=[{id:9101,pid:project.id,concept:'Cobro ficticio',amount:250,kind:'in',status:'cobr'},
      {id:9102,pid:project.id,concept:'Factura ficticia pendiente',amount:100,base:100,kind:'in',status:'pend'},
      {id:9103,pid:project.id,concept:'Gasto ficticio',amount:175,kind:'out',status:'cobr'},
      {id:9104,pid:9999,concept:'Otro proyecto ficticio',amount:9999,kind:'out',status:'cobr'}];
    window.fixtureMovements=JSON.stringify(state.entries);projTab('fin');
   }""")
   finance=page.locator('.studio-project-finance')
   expect(finance.get_by_role('region',name='Resumen económico del proyecto')).to_be_visible()
   for metric,value in [('total',400),('received',250),('due',100),('forecast',50),('spend',175)]:
    expected=page.evaluate('value=>fmt(value)',value)
    if metric=='spend':expected='−'+expected
    expect(finance.locator('[data-finance-metric="'+metric+'"] [data-finance-amount]')).to_have_text(expected)
   expect(finance.get_by_role('progressbar',name='Cobrado del valor del proyecto')).to_be_visible()
   expect(page.get_by_role('heading',name='Plan de pagos',exact=False)).to_be_visible()
   assert page.evaluate('JSON.stringify(state.entries)===fixtureMovements')
   page.evaluate("projTab('diario')")
   expect(page.get_by_role('heading',name='Diario de obra',exact=True)).to_be_visible()
   diary=page.locator('.studio-diary-host')
   diary.get_by_role('button',name='Nueva visita',exact=True).click()
   today=page.evaluate('WorkflowPolish.iso(new Date())')
   form=page.locator('#project-diary-form');form.locator('[name=date]').fill(today);form.locator('[name=notes]').fill('Visita ficticia. Comprobar acabados.')
   form.locator('[name=photos]').set_input_files({'name':'foto.png','mimeType':'image/png','buffer':__import__('base64').b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jzS0AAAAASUVORK5CYII=')})
   form.get_by_role('button',name='Guardar visita',exact=True).click()
   page.wait_for_timeout(300)
   expect(diary.locator('[data-slot=timeline-item]')).to_have_count(1)
   expect(diary.locator('img')).to_have_count(1)
   diary.get_by_role('button',name='Abrir foto 1',exact=True).click()
   expect(page.get_by_role('heading',name='Foto de la visita',exact=True)).to_be_visible()
   page.locator('#modalBox').get_by_role('button',name='Cerrar',exact=True).click()
   saved=page.evaluate('JSON.stringify(state.projects)')
   assert page.evaluate("state.projects[0].events[0].id==='other-event'&&state.projects[0].notes==='Keep project notes'")
   page.get_by_role('button',name='Editar visita',exact=True).click();page.locator('#project-diary-form [name=notes]').fill('Notas actualizadas')
   page.locator('#project-diary-form').get_by_role('button',name='Guardar visita',exact=True).click()
   expect(diary.locator('[data-slot=visit-notes]')).to_have_text('Notas actualizadas')
   page.evaluate("()=>{_accessRole='colaborador';state.myRole='colaborador';projTab('archivos');}")
   expect(contract).to_be_visible()
   expect(page.get_by_role('tab',name='Finanzas',exact=True)).to_have_count(0)
   page.evaluate("projTab('diario')")
   expect(diary.locator('[data-slot=timeline-item]')).to_have_count(1)
   page.evaluate("""date=>{
    const project=state.projects[0];
    project.tasks=[{id:'task-calendar',title:'Instalación ficticia',col:'todo',due:date,assignees:['Responsable ficticio'],subs:[],people:[],comments:[]}];
    window.calendarRecords=JSON.stringify(state.projects);
    projTab('calobra');
   }""",today)
   calendar=page.locator('#work-calendar-reui .calendar-component-host')
   visit_label=page.evaluate("'Visita de obra · '+state.projects[0].name")
   visit=calendar.get_by_text(visit_label,exact=True)
   task=calendar.get_by_text('Instalación ficticia',exact=True)
   expect(visit).to_be_visible()
   expect(task).to_be_visible()
   calendar.get_by_role('button',name='Visitas de obra',exact=True).click()
   expect(visit).to_have_count(0)
   calendar.get_by_role('button',name='Visitas de obra',exact=True).click()
   visit.click()
   expect(page.locator('#project-diary-form [name=notes]')).to_have_value('Notas actualizadas')
   page.locator('#project-diary-form').get_by_role('button',name='Cancelar',exact=True).click()
   assignees=calendar.get_by_role('combobox',name='Responsable de tarea')
   assignees.click()
   calendar.get_by_role('option',name='Responsable ficticio',exact=True).click()
   expect(assignees).to_contain_text('Responsable ficticio')
   expect(task).to_be_visible()
   assignees.click()
   calendar.get_by_role('option',name='Todos los responsables',exact=True).click()
   expect(assignees).to_contain_text('Todos los responsables')
   period=calendar.locator('[data-slot=event-calendar-title]')
   current_period=period.inner_text()
   calendar.get_by_role('button',name='Periodo siguiente',exact=True).click()
   expect(period).not_to_have_text(current_period)
   next_period=period.inner_text()
   page.evaluate("projTab('diario');projTab('calobra')")
   expect(period).to_have_text(next_period)
   page.evaluate("go('calendario')")
   global_calendar=page.locator('#moderno-workspace-view')
   expect(global_calendar.get_by_text(visit_label,exact=True)).to_be_visible()
   expect(global_calendar.get_by_text('Instalación ficticia',exact=True)).to_be_visible()
   assert page.evaluate('JSON.stringify(state.projects)===calendarRecords')
   page.wait_for_timeout(600)
   if output:page.screenshot(path=str(output/f'project-diary-{width}.png'))
   assert not errors,errors;assert not writes,writes
   print(width,'PASS: project documents, private uploads, Gantt, shared calendar and accurate project finance',flush=True)
   page.close()
  browser.close()
finally:server.terminate();server.wait(timeout=5)
