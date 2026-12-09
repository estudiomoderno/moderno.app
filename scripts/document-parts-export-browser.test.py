"""Collaborator parts exported by a fictitious quote in Chromium."""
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


def fixture(filename, name):
    nodes = ast.parse((repo / 'scripts' / filename).read_text()).body
    return next(ast.literal_eval(node.value) for node in nodes if isinstance(node, ast.Assign)
                and any(isinstance(target, ast.Name) and target.id == name for target in node.targets))


with socket.socket() as sock:
    sock.bind(('127.0.0.1', 0))
    port = sock.getsockname()[1]
origin = f'http://127.0.0.1:{port}'
server = subprocess.Popen(['node', 'scripts/dev-server.mjs'], cwd=repo, stdout=subprocess.DEVNULL,
                          stderr=subprocess.DEVNULL, env=dict(os.environ, PORT=str(port),
                          SUPABASE_URL='https://parts-export-fixture.supabase.co',
                          SUPABASE_ANON_KEY='sb_publishable_offline_parts_export_fixture'))

try:
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    for _ in range(100):
        try:
            with opener.open(origin, timeout=1) as response:
                assert 'moderno_pruebas_parts-export-fixture' in response.read().decode()
            break
        except OSError:
            time.sleep(.05)
    else:
        raise AssertionError('Official isolated server unavailable')

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=shutil.which('chromium'), args=['--no-sandbox'])
        for width, height in ((1440, 1000), (820, 900)):
            page = browser.new_page(viewport={'width': width, 'height': height}, locale='es-ES',
                                    has_touch=width < 1000, reduced_motion='reduce')
            errors, writes = [], []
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
            page.evaluate(fixture('shopping-loading-browser.test.py', 'fixture_setup'))
            page.evaluate(fixture('document-editor-browser.test.py', 'document_setup'))
            page.evaluate('''() => {
              state.clients.push({name:"Alicia de L'Obra & Hijos",trade:'Carpintería',phone:'611000011',brand:'cm'},
                {name:'Beatriz Ficticia',trade:'Electricidad',phone:'622000022',brand:'cm'},
                {name:'Beatriz Ficticia',trade:'Privado de otra serie',phone:'633000033',brand:'ea'});
              const provider="Alicia de L'Obra & Hijos";
              state.quotes[0].lines=[
                {name:'Puerta & mampara',qty:1.5,cost:652.58,price:2000,provider},
                {name:'Herraje <especial>',qty:2,price:100,provider},
                {name:'Muestra sin coste facturado',qty:1,cost:0,price:60,provider},
                {name:'Instalación B',qty:2,cost:60,price:900,provider:'Beatriz Ficticia'},
                {name:'Partida oculta',qty:4,cost:250,provider,hidden:true},
                {name:'Trabajo sin asignar',qty:10,cost:230},
              ];
              window.printed=[];
              window.failPart=true;
              window.print=()=>{
                if(window.failPart){window.failPart=false;throw Error('Fallo de impresión de prueba');}
                window.printed.push({title:document.title,content:document.getElementById('printZone').innerText});
              };
              loadDoc(0,'presupuesto');
            }''')
            trigger = page.get_by_role('button', name='Exportar partes a colaboradores', exact=True)
            trigger.click()
            sheet = page.get_by_role('dialog', name='Exportar partes a colaboradores', exact=True)
            expect(sheet).to_be_visible()
            expect(sheet).to_contain_text('El parte usa el coste de cada línea. Si falta el coste, se usa el precio de venta y la línea se marca con un asterisco (*)')
            rows = sheet.get_by_role('listitem')
            expect(rows).to_have_count(2)
            first = rows.filter(has_text="Alicia de L'Obra & Hijos")
            second = rows.filter(has_text='Beatriz Ficticia')
            expect(first).to_contain_text('Carpintería · 611000011')
            expect(first).to_contain_text('3 líneas')
            expect(first).to_contain_text('1.178,87 €')
            expect(second).to_contain_text('1 línea')
            expect(second).to_contain_text('120,00 €')
            expect(second).not_to_contain_text('Privado de otra serie')
            assert sheet.evaluate('node=>node.scrollWidth<=node.clientWidth+1')
            light = sheet.evaluate('node=>getComputedStyle(node).backgroundColor')
            page.evaluate("document.body.classList.add('dark')")
            expect(page.locator('[data-parts-export-sheet]')).to_have_class(re.compile('dark'))
            assert sheet.evaluate('node=>getComputedStyle(node).backgroundColor') != light
            page.evaluate("document.body.classList.remove('dark')")

            first.get_by_role('button', name='Exportar su parte').click()
            expect(first.get_by_role('alert')).to_contain_text('No se pudo preparar el PDF')
            expect(second.get_by_role('alert')).to_have_count(0)
            first.get_by_role('button', name='Reintentar exportación').click()
            page.wait_for_function('window.printed.length===1')
            expect(first.get_by_role('alert')).to_have_count(0)
            expect(sheet).to_be_visible()
            pdf_a = subprocess.check_output(['pdftotext', '-layout', '-', '-'], input=page.pdf(format='A4')).decode()
            assert 'Puerta & mampara' in pdf_a and 'Herraje <especial> *' in pdf_a and '1.178,87 €' in pdf_a
            assert 'Muestra sin coste facturado *' not in pdf_a and 'Muestra sin coste facturado' in pdf_a
            assert 'Instalación B' not in pdf_a and 'Partida oculta' not in pdf_a and 'Trabajo sin asignar' not in pdf_a
            assert '* Sin coste interno: se muestra el precio de venta.' in pdf_a and '2.000,00 €' not in pdf_a

            second.get_by_role('button', name='Exportar su parte').click()
            page.wait_for_function('window.printed.length===2')
            expect(sheet).to_be_visible()
            pdf_b = subprocess.check_output(['pdftotext', '-layout', '-', '-'], input=page.pdf(format='A4')).decode()
            assert 'Instalación B' in pdf_b and '120,00 €' in pdf_b and 'Beatriz Ficticia' in pdf_b
            assert 'Puerta & mampara' not in pdf_b and 'Herraje' not in pdf_b and 'Sin coste interno' not in pdf_b
            sheet.get_by_role('button', name='Cerrar panel').click()
            expect(sheet).to_have_count(0)
            expect(trigger).to_be_focused()

            page.evaluate('''() => {
              state.draft.lines=Array.from({length:24},(_,i)=>({name:'Comprobación de desplazamiento',
                qty:1,price:1,provider:`Colaborador ${i+1}`}));
              render();
            }''')
            trigger.click()
            header = sheet.get_by_role('heading', name='Exportar partes a colaboradores')
            before = header.bounding_box()
            viewport = sheet.locator('[data-slot=scroll-area-viewport]')
            assert viewport.evaluate('node=>node.scrollHeight>node.clientHeight')
            viewport.evaluate('node=>node.scrollTop=node.scrollHeight')
            assert header.bounding_box() == before
            page.keyboard.press('Escape')
            expect(sheet).to_have_count(0)

            page.evaluate('''() => {state.draft.lines=[{name:'Sin asignar',qty:1,price:1}];render()}''')
            trigger.click()
            expect(sheet).to_contain_text('Para exportar un parte, asigna un colaborador a alguna línea del presupuesto')
            expect(sheet.get_by_role('button', name='Exportar su parte')).to_have_count(0)
            assert not writes, writes
            assert not errors, errors
            page.close()
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=10)

print('Partes de colaboradores: escritorio y tablet, dos PDF reales y aislados, asterisco, reintento, tema, desplazamiento y estado vacío.')
