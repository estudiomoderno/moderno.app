"""Obra interaction and responsive evidence with fictitious records and blocked external writes."""
from pathlib import Path
from datetime import datetime, timezone
import ast
import os
import re
import socket
import subprocess
import sys
import time
import urllib.request
from playwright.sync_api import expect, sync_playwright

repo = Path(__file__).resolve().parents[1]
output = Path(sys.argv[1]) if len(sys.argv) > 1 else None
if output:
    output.mkdir(parents=True, exist_ok=True)
fixture = ast.parse((repo / 'scripts/shopping-loading-browser.test.py').read_text())
setup = next(ast.literal_eval(node.value) for node in fixture.body if isinstance(node, ast.Assign)
             and any(isinstance(target, ast.Name) and target.id == 'fixture_setup' for target in node.targets))
with socket.socket() as sock:
    sock.bind(('127.0.0.1', 0))
    port = sock.getsockname()[1]
origin = f'http://127.0.0.1:{port}'
server = subprocess.Popen(['node', 'scripts/dev-server.mjs'], cwd=repo,
                          env=dict(os.environ, PORT=str(port), SUPABASE_URL='https://obra-fixture.supabase.co',
                                   SUPABASE_ANON_KEY='sb_publishable_offline_fixture_only_no_credentials_49'),
                          stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

def feed(page):
    page.evaluate(setup)
    page.evaluate('''()=>{
      ESTUDIO_ID='obra-fixture-study';
      const p=state.projects[0],other=structuredClone(p);
      p.name='Reforma ficticia · Casa Olivo';p.num='PR-81';
      p.obraF=[
       {id:'demoliciones',name:'Demoliciones',color:'#B7896D',start:'2026-12-01',end:'2026-12-08',items:[
        {id:'pavimento',t:'Retirada de pavimentos',description:'Protección de zonas de paso',assignee:'Equipo ficticio A',done:true,start:'2026-12-02',end:'2026-12-04'},
        {id:'tabiques',t:'Demolición de tabiques',assignee:'Equipo ficticio A',status:45,done:false,start:'2026-12-04',end:'2026-12-18'}]},
       {id:'instalaciones',name:'Instalaciones',color:'#6997B4',start:'2026-12-09',end:'2026-12-29',items:[
        {id:'electricidad',t:'Electricidad',assignee:'Industrial ficticio B',status:58,done:false,start:'2026-12-09',end:'2026-12-14'},
        {id:'fontaneria',t:'Fontanería',assignee:'Industrial ficticio C',status:0,done:false,start:'2026-12-15',end:'2026-12-23'},
        {id:'griferia',t:'Replanteo de grifería',done:false}]},
       {id:'acabados',name:'Revestimientos y acabados',color:'#739C81',items:[
        {id:'pintura',t:'Primera mano de pintura',assignee:'Industrial ficticio D',done:false,status:40,start:'2026-12-03',end:'2026-12-05'}]}
      ];
      p.tasks=[{id:'management',title:'Gestión ficticia',col:'pend',tags:[]}];
      state.obraTpl=[];state.cal={view:'mes',off:0,showTasks:true,showObra:true,events:[]};
      Object.assign(other,{id:9002,name:'Otro proyecto ficticio',num:'PR-82',obraF:[]});
      state.projects.push(other);
      projTab('obra');
      window.originalTasks=state.projects[0].tasks.map(({id,title,col})=>({id,title,col}));
    }''')

try:
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    for _ in range(120):
        try:
            with opener.open(origin, timeout=1) as response:
                assert 'moderno_pruebas_obra-fixture' in response.read().decode()
            break
        except OSError:
            time.sleep(.05)
    else:
        raise AssertionError('No se pudo iniciar el entorno ficticio')
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path='/usr/bin/chromium' if Path('/usr/bin/chromium').exists() else None,
                                     headless=True, args=['--no-sandbox'])
        for width, height in [(1440, 960), (768, 1024), (390, 844)]:
            page = browser.new_page(viewport={'width': width, 'height': height}, locale='es-ES', timezone_id='Europe/Madrid')
            page.clock.set_fixed_time(datetime(2026, 12, 9, 12, tzinfo=timezone.utc))
            page.set_default_timeout(10000)
            errors = []
            page.on('pageerror', lambda error: errors.append(str(error)))
            def route(request):
                if request.request.url.startswith(origin + '/') and request.request.method in ('GET', 'HEAD'):
                    request.continue_()
                else:
                    request.abort()
            page.route('**/*', route)
            page.goto(origin, wait_until='networkidle')
            feed(page)
            studio = page.locator('.studio-work-gantt')
            timeline = studio.get_by_label('Cronograma de obra', exact=True)
            followup = studio.get_by_label('Seguimiento de obra', exact=True)
            expect(timeline).to_be_visible(timeout=12000)
            expect(studio.get_by_role('button', name='Cronograma', exact=True)).to_have_attribute('aria-pressed', 'true')
            expect(timeline.get_by_text('Replanteo de grifería', exact=True)).to_be_visible()
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            def screenshot(view, theme):
                if output:
                    page.mouse.move(0, 0)
                    page.screenshot(path=str(output / f'{view}-{theme}-{width}.png'), animations='disabled')
            screenshot('cronograma','claro')
            page.evaluate("document.body.classList.add('dark')")
            expect(studio).to_have_class(re.compile(r'\bdark\b'))
            screenshot('cronograma','oscuro')
            studio.get_by_role('button', name='Seguimiento', exact=True).click()
            expect(followup).to_be_visible()
            expect(followup.get_by_role('button', name='Demolición de tabiques', exact=True)).to_be_visible()
            screenshot('seguimiento','oscuro')
            page.evaluate("document.body.classList.remove('dark')")
            expect(studio).not_to_have_class(re.compile(r'\bdark\b'))
            screenshot('seguimiento','claro')
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')

            search = followup.get_by_role('textbox', name='Buscar trabajos')
            search.fill('griferia')
            expect(followup.get_by_role('button', name='Replanteo de grifería', exact=True)).to_be_visible()
            expect(followup.get_by_role('button', name='Electricidad', exact=True)).to_have_count(0)
            followup.get_by_role('button', name='Limpiar búsqueda', exact=True).click()
            followup.get_by_role('button', name='Contraer Instalaciones', exact=True).click()
            expect(followup.get_by_role('button', name='Electricidad', exact=True)).to_have_count(0)
            followup.get_by_role('button', name='Desplegar Instalaciones', exact=True).click()
            expect(followup.get_by_role('button', name='Electricidad', exact=True)).to_be_visible()

            if width == 1440:
                for label, option, present in [
                    ('capítulo', 'Instalaciones', 'Electricidad'),
                    ('responsable', 'Industrial ficticio C', 'Fontanería'),
                    ('estado', 'Pendiente', 'Replanteo de grifería'),
                ]:
                    followup.get_by_role('combobox', name=f'Filtrar por {label}').click()
                    studio.get_by_role('option', name=option, exact=True).click()
                    expect(followup.get_by_role('button', name=present, exact=True)).to_be_visible()
                    expect(followup.get_by_role('button', name='Retirada de pavimentos', exact=True)).to_have_count(0)
                    followup.get_by_role('button', name='Limpiar filtros', exact=True).click()
                followup.get_by_role('button', name='Retrasados', exact=True).click()
                expect(followup.get_by_role('button', name='Primera mano de pintura', exact=True)).to_be_visible()
                expect(followup.get_by_role('button', name='Electricidad', exact=True)).to_have_count(0)
                followup.get_by_role('button', name='Limpiar filtros', exact=True).click()

            studio.get_by_role('button', name='Nuevo capítulo', exact=True).click()
            chapter = studio.get_by_role('dialog', name='Nuevo capítulo', exact=True)
            chapter.get_by_label('Nombre', exact=True).fill('Carpintería ficticia')
            chapter.get_by_label('Color', exact=True).fill('#63588a')
            chapter.get_by_role('button', name='Guardar', exact=True).click()
            expect(chapter).to_have_count(0)
            followup.get_by_role('button', name='Añadir trabajo en Carpintería ficticia', exact=True).click()
            editor = studio.get_by_role('dialog', name='Nuevo trabajo', exact=True)
            editor.get_by_label('Nombre', exact=True).fill('Montaje ficticio de puertas')
            editor.get_by_label('Descripción', exact=True).fill('Replanteo de huecos y montaje')
            editor.get_by_label('Responsable o industrial', exact=True).fill('Industrial ficticio E')
            editor.get_by_label('Inicio', exact=True).fill('2026-12-11')
            editor.get_by_label('Fin', exact=True).fill('2026-12-14')
            editor.get_by_label('Ejecución (%)', exact=True).fill('35')
            editor.get_by_role('button', name='Guardar', exact=True).click()
            expect(editor).to_have_count(0)
            work = followup.get_by_role('button', name='Montaje ficticio de puertas', exact=True)
            expect(work).to_be_visible()
            assert page.evaluate("state.projects[0].obraF.find(c=>c.name==='Carpintería ficticia').items[0].status===35")
            followup.get_by_role('checkbox', name='Marcar como terminado Montaje ficticio de puertas').click()
            expect(followup.get_by_role('checkbox', name='Marcar como terminado Montaje ficticio de puertas')).to_be_checked()
            assert page.evaluate("state.projects[0].obraF.find(c=>c.name==='Carpintería ficticia').items[0].status===100")
            studio.get_by_role('button', name='Cronograma', exact=True).click()
            expect(timeline.get_by_text('Montaje ficticio de puertas', exact=True).first).to_be_visible()

            if width == 1440:
                bar = timeline.get_by_role('button', name=re.compile('^Demolición de tabiques,')).first
                expect(bar).to_be_visible()
                bounds = bar.bounding_box()
                pane = timeline.locator('[data-slot=gantt-timeline-pane]').bounding_box()
                x = max(pane['x'] + 10, bounds['x'] + min(32, bounds['width'] / 2))
                y = bounds['y'] + bounds['height'] / 2
                page.mouse.move(x, y); page.mouse.down(); page.mouse.move(x + 78, y, steps=14); page.mouse.up()
                page.wait_for_function("state.projects[0].obraF[0].items[1].start!=='2026-12-04'")
                moved = page.evaluate("({...state.projects[0].obraF[0].items[1]})")
                assert moved['id'] == 'tabiques' and moved['end'] != '2026-12-18'
                assert page.evaluate("state.projects[0].obraF[0].items[0].start==='2026-12-02'")
                handle = bar.locator('[data-slot=gantt-resize-handle][data-edge=end]')
                handle.scroll_into_view_if_needed()
                edge = handle.bounding_box()
                x, y = edge['x'] + edge['width'] / 2, edge['y'] + edge['height'] / 2
                page.mouse.move(x, y); page.mouse.down(); page.mouse.move(x - 58, y, steps=12); page.mouse.up()
                page.wait_for_function("date=>state.projects[0].obraF[0].items[1].end!==date", arg=moved['end'])
                assert page.evaluate("state.projects[0].obraF[0].items[1].start") == moved['start']
                end = page.evaluate('state.projects[0].obraF[0].items[1].end')
                handle = bar.locator('[data-slot=gantt-resize-handle][data-edge=start]')
                handle.scroll_into_view_if_needed()
                edge = handle.bounding_box()
                x, y = edge['x'] + edge['width'] / 2, edge['y'] + edge['height'] / 2
                page.mouse.move(x, y); page.mouse.down(); page.mouse.move(x + 54, y, steps=12); page.mouse.up()
                page.wait_for_function("date=>state.projects[0].obraF[0].items[1].start!==date", arg=moved['start'])
                assert page.evaluate('state.projects[0].obraF[0].items[1].end') == end

                track = timeline.locator('[data-gantt-resource="work:griferia"]')
                pane = timeline.locator('[data-slot=gantt-timeline-pane]').bounding_box()
                y = track.bounding_box()['y'] + 13
                x = pane['x'] + 96
                page.mouse.move(x, y); page.mouse.down(); page.mouse.move(x + 88, y, steps=12); page.mouse.up()
                editor = studio.get_by_role('dialog', name='Editar trabajo', exact=True)
                expect(editor).to_be_visible()
                assert editor.get_by_label('Inicio', exact=True).input_value() < editor.get_by_label('Fin', exact=True).input_value()
                editor.get_by_role('button', name='Guardar', exact=True).click()
                expect(editor).to_have_count(0)
                assert page.evaluate('state.projects[0].obraF[1].items[2].start < state.projects[0].obraF[1].items[2].end')
                studio.get_by_role('button', name='Acciones de Obra', exact=True).click()
                studio.get_by_role('menuitem', name='Guardar como plantilla', exact=True).click()
                template = studio.get_by_role('dialog', name='Guardar como plantilla', exact=True)
                template.get_by_label('Nombre', exact=True).fill('Estructura ficticia')
                template.get_by_role('button', name='Guardar', exact=True).click()
                expect(template).to_have_count(0)
                assert page.evaluate("state.obraTpl[0].fases.every(chapter=>chapter.items.every(item=>item.done===false&&!item.start))")
                studio.get_by_role('button', name='Seguimiento', exact=True).click()
                followup.get_by_role('button', name='Acciones de Carpintería ficticia', exact=True).click()
                studio.get_by_role('menuitem', name='Subir capítulo', exact=True).click()
                page.wait_for_function("state.projects[0].obraF[2].name==='Carpintería ficticia'")
                followup.get_by_role('button', name='Acciones de Carpintería ficticia', exact=True).click()
                studio.get_by_role('menuitem', name='Duplicar capítulo', exact=True).click()
                expect(followup.get_by_role('button', name='Acciones de Carpintería ficticia (copia)', exact=True)).to_be_visible()
                assert page.evaluate('state.projects[0].obraF[2].items[0].id!==state.projects[0].obraF[3].items[0].id')
                followup.get_by_role('button', name='Acciones de Carpintería ficticia (copia)', exact=True).click()
                studio.get_by_role('menuitem', name='Eliminar capítulo', exact=True).click()
                confirm = studio.get_by_role('alertdialog', name='Eliminar capítulo', exact=True)
                expect(confirm.get_by_text('y todos sus trabajos', exact=False)).to_be_visible()
                confirm.get_by_role('button', name='Eliminar', exact=True).click()
                expect(confirm).to_have_count(0)
                assert page.evaluate("state.projects[0].obraF.every(chapter=>chapter.name!=='Carpintería ficticia (copia)')")
                saved = page.evaluate("ModernoProjectWork.calendarRows(state.projects[0]).filter(row=>row.title==='Montaje ficticio de puertas')")
                assert len(saved) == 1 and saved[0]['start'] == '2026-12-11'
                assert page.evaluate('state.cal.events.length') == 0
                assert page.evaluate('state.projects[0].tasks.map(({id,title,col})=>({id,title,col}))') == page.evaluate('originalTasks')
                page.evaluate("go('calendario')")
                expect(page.locator('#moderno-workspace-view').get_by_text('Montaje ficticio de puertas',exact=True).first).to_be_visible()
                page.evaluate('projectOpen(9001);projTab("obra")')

            studio.get_by_role('button', name='Seguimiento', exact=True).click()
            page.evaluate('projectOpen(9002);projTab("obra")')
            expect(followup.get_by_text('Todavía no hay capítulos de obra', exact=True)).to_be_visible()
            if width == 1440:
                studio.get_by_role('button', name='Acciones de Obra', exact=True).click()
                studio.get_by_role('menuitem', name='Cargar plantilla de obra', exact=True).click()
                template = studio.get_by_role('dialog', name='Cargar plantilla de obra', exact=True)
                template.get_by_role('button', name='Cargar plantilla', exact=True).click()
                expect(template).to_have_count(0)
                expect(followup.get_by_role('button', name='Retirada de pavimentos', exact=True)).to_be_visible()
                assert page.evaluate('state.projects[1].obraF[0].id!==state.projects[0].obraF[0].id')
            page.evaluate('projectOpen(9001);projTab("obra")')
            expect(followup.get_by_role('button', name='Montaje ficticio de puertas', exact=True)).to_be_visible()
            assert page.evaluate("JSON.parse(localStorage.getItem(LS_KEY)).state.projects[0].obraF.find(c=>c.name==='Carpintería ficticia').items[0].status===100")
            assert page.evaluate("localStorage.getItem('moderno-work-view:'+JSON.stringify([ESTUDIO_ID,state.sessionUser.id]))==='followup'")
            if width == 1440:
                page.evaluate('persistNow({sync:false})')
                page.reload(wait_until='networkidle')
                page.evaluate('''()=>{
                  if(sb!==null||state.sessionUser?.id!=='fixture')throw Error('Sesión de prueba requerida');
                  ESTUDIO_ID='obra-fixture-study';_accessRole='admin';_accessLoading=false;
                  applySessionUI();showLogin(false);render();projTab('obra');
                }''')
                expect(followup.get_by_role('button', name='Montaje ficticio de puertas',exact=True)).to_be_visible()
                expect(followup.get_by_role('checkbox', name='Marcar como terminado Montaje ficticio de puertas')).to_be_checked()
            assert not errors, errors
            page.close()
            print(f'{width} PASS: two work views, both themes, editing, calendar projection and project isolation', flush=True)
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=10)
