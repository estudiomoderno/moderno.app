"""Both quote product sources in the isolated editor, using fictitious records."""
import ast
import os
import re
import shutil
import socket
import subprocess
import time
import urllib.request
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

repo = Path(__file__).resolve().parents[1]
fixture_nodes = ast.parse((repo / 'scripts/shopping-loading-browser.test.py').read_text()).body
fixture_setup = next(ast.literal_eval(node.value) for node in fixture_nodes if isinstance(node, ast.Assign)
                     and any(isinstance(target, ast.Name) and target.id == 'fixture_setup' for target in node.targets))
setup = """() => {
  if (sb !== null) throw Error('Fixture must be disconnected');
  ESTUDIO_ID='estudio-ficticio';
  const active=state.projects[0], brand='cm';
  Object.assign(active,{name:'Proyecto de puertas',num:'PR-9001',brand,status:'Activo'});
  active.rooms=[{id:'uno',name:'Dormitorio',sections:[{items:[
    {id:'puerta',name:'Puertas dobles',qty:2,unit:'ud',price:121,cost:60,sku:'PR-FIC-9',finish:'Mate',img:'/brand/illustrations/nuevo-producto.webp'},
    {id:'privada',name:'Ficha oculta',hidden:true,qty:1,price:200}
  ]}]}];
  state.projects=[active,{...active,id:9921,num:'PR-9921',name:'Descartado ficticio',status:'Archivado'}];
  state.library=[{id:'sofa',name:'Sofá ficticio',qty:3,unit:'ud',price:242,cost:110,sku:'LIB-071',cat:'Mobiliario'}];
  state.catalog=[{id:-1,name:'Instalación ficticia',tipo:'Servicio',price:75,unit:'m',code:'SER-002',brand,cat:'Instalaciones'}];
  state.account.vat=21;state.account.taxName='IVA';state.brandFilter='all';
  state.draft={kind:'presupuesto',brand,clientIdx:-1,projectId:null,date:'2026-12-09',validUntil:'',lines:[],legend:'Datos conservados',num:20,
    iva:{on:true,pct:21},disc:{on:false,pct:0},irpf:{on:false,pct:0}};
  state.qView='nuevo';state.view='presupuestos';draftTrack();render();
  window.fixtureDraft=state.draft;
  window.quoteSources=JSON.stringify([state.projects,state.library,state.catalog]);
}"""

with socket.socket() as sock:
    sock.bind(('127.0.0.1', 0))
    port = sock.getsockname()[1]
origin = f'http://127.0.0.1:{port}'
server = subprocess.Popen(['node', 'scripts/dev-server.mjs'], cwd=repo, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                          env=dict(os.environ, PORT=str(port), SUPABASE_URL='https://quote-picker-fixture.supabase.co',
                                   SUPABASE_ANON_KEY='sb_publishable_isolated_quote_picker_fixture_only_01'))
try:
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    for _ in range(100):
        try:
            with opener.open(origin, timeout=1) as response:
                assert 'moderno_pruebas_quote-picker-fixture' in response.read().decode()
            break
        except OSError:
            time.sleep(.05)
    else:
        raise AssertionError('Official isolated server unavailable')

    with sync_playwright() as playwright:
        chromium = playwright.chromium.launch(executable_path=shutil.which('chromium'), args=['--no-sandbox'])
        for width, height in ((1440, 900), (320, 568)):
            page = chromium.new_page(viewport={'width': width, 'height': height}, locale='es-ES', reduced_motion='reduce')
            errors = []
            writes = []
            page.on('pageerror', lambda error: errors.append(str(error)))

            def route(request_route):
                request = request_route.request
                if request.method not in ('GET', 'HEAD'):
                    writes.append(request.method)
                    request_route.abort()
                elif not request.url.startswith(origin + '/'):
                    request_route.abort()
                else:
                    request_route.continue_()

            page.route('**/*', route)
            page.goto(origin, wait_until='networkidle')
            page.wait_for_function('!!window.ModernoProfileComponent?.mountQuoteProductPicker && !!window.ModernoProjectStudio')
            page.evaluate(fixture_setup)
            page.evaluate(setup)
            editor = page.locator('.finance-document-editor')
            editor.get_by_role('button', name='Biblioteca', exact=True).click()
            library = page.get_by_role('dialog', name='Añadir desde biblioteca', exact=True)
            expect(library).to_be_visible()
            expect(editor.locator('.document-form-toolbar h1')).to_have_text('Nuevo presupuesto')
            search = library.get_by_role('searchbox', name='Buscar por nombre o referencia')
            search.fill('SER-002')
            expect(library.get_by_text('Sofá ficticio', exact=True)).to_have_count(0)
            library.get_by_role('checkbox', name='Seleccionar Instalación ficticia').click()
            search.fill('')
            library.get_by_role('combobox', name='Capítulo o categoría').click()
            page.get_by_role('option', name='Mobiliario', exact=True).click()
            expect(library.get_by_text('Instalación ficticia', exact=True)).to_have_count(0)
            expect(library.get_by_role('button', name='Añadir 1 partida', exact=True)).to_be_enabled()
            library.get_by_role('checkbox', name='Seleccionar Sofá ficticio').click()
            add = library.get_by_role('button', name='Añadir 2 partidas', exact=True)
            expect(add).to_be_disabled()
            library.get_by_role('combobox', name=re.compile('IVA de los precios')).click()
            page.get_by_role('option', name='IVA incluido', exact=True).click()
            expect(add).to_be_in_viewport(ratio=1)
            add.click()
            expect(library).to_have_count(0)
            expect(editor.get_by_role('textbox', name='Leyenda', exact=True)).to_have_value('Datos conservados')
            assert page.evaluate('state.draft === fixtureDraft && state.draft.lines.length === 2 && state.draft.lines.some(line => line.price === 200 && line.qty === 3)')
            editor.get_by_role('button', name='Fichas del proyecto', exact=True).click()
            project = page.get_by_role('dialog', name='Añadir fichas del proyecto', exact=True)
            combo = project.get_by_role('combobox', name='Seleccionar proyecto', exact=True)
            combo.fill('PR-9921')
            expect(page.get_by_text('No hay proyectos con ese nombre o referencia.', exact=True)).to_be_visible()
            combo.fill('PR-9001')
            page.get_by_role('option', name='PR-9001 Proyecto de puertas').click()
            expect(project.get_by_text('Dormitorio', exact=True)).to_be_visible()
            expect(project.get_by_text('Mate', exact=True)).to_be_visible()
            expect(project.get_by_text('Ficha oculta', exact=True)).to_have_count(0)
            expect(project.locator('img')).to_have_count(1)
            expect(project.locator('img')).to_have_attribute('src', '/brand/illustrations/nuevo-producto.webp')
            page.evaluate("document.body.classList.add('dark')")
            expect(project).to_have_css('background-color', 'oklch(0.269 0 0)')
            project.get_by_role('checkbox', name='Seleccionar Puertas dobles').click()
            project.get_by_role('combobox', name=re.compile('IVA de los precios')).click()
            page.get_by_role('option', name='IVA incluido', exact=True).click()
            project.get_by_role('button', name='Añadir 1 partida', exact=True).click()
            expect(project).to_have_count(0)
            assert page.evaluate("""state.draft === fixtureDraft && state.draft.projectId === 9001 && state.draft.lines.length === 3 &&
              state.draft.lines.some(line => line.price === 100 && line.qty === 2 && line.source?.snapshot?.finish === 'Mate') &&
              JSON.stringify([state.projects,state.library,state.catalog]) === quoteSources""")
            assert not writes, writes
            assert not errors, errors
            print(f'{width} PASS: selectors, project chooser, VAT, filters, preserved selections, snapshots and original sources', flush=True)
            page.close()
        chromium.close()
finally:
    server.terminate()
    server.wait(timeout=5)
