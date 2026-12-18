"""Licensed project Drive Explorer with fictitious records and blocked external writes."""
import ast
from io import BytesIO
import os
from pathlib import Path
import shutil
import socket
import subprocess
import time
import urllib.request
from zipfile import ZipFile

from playwright.sync_api import expect, sync_playwright

repo = Path(__file__).resolve().parents[1]
fixture_module = ast.parse((repo / 'scripts/shopping-loading-browser.test.py').read_text())
fixture = next(ast.literal_eval(node.value) for node in fixture_module.body if isinstance(node, ast.Assign)
               and any(isinstance(target, ast.Name) and target.id == 'fixture_setup' for target in node.targets))
with socket.socket() as sock:
    sock.bind(('127.0.0.1', 0))
    port = sock.getsockname()[1]
origin = f'http://127.0.0.1:{port}'
server = subprocess.Popen(['node', 'scripts/dev-server.mjs'], cwd=repo, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                          env=dict(os.environ, PORT=str(port), SUPABASE_URL='https://chsilowzrtumbcofspwv.supabase.co',
                                   SUPABASE_ANON_KEY='sb_publishable_offline_fixture_only_no_credentials_49'))
profile = """()=>{
    ESTUDIO_ID='fixture-drive';
    const project=state.projects[0],image='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jzS0AAAAASUVORK5CYII=';
    const photo={id:'photo',name:'Visita ficticia.png',type:'image/png',data:image};
    const visit={id:'visit',cat:'diario-obra',date:'2026-12-01',files:[photo]};
    project.files=[{id:'p',cat:'plano',name:'Plano de prueba.pdf',data:'data:application/pdf;base64,JVBERg=='},
     {id:'legacy',name:'Contrato previo.txt',type:'text/plain',body:'Contrato anterior'},
     {id:'link',name:'Referencia financiera.pdf',docRef:'F-9001',docKind:'factura'}];
    project.events=[visit];
    project.tasks=[{id:1,title:'Tarea ficticia',files:[{src:projectDiaryPhotoRef(visit,photo,0)}]}];
    project.rooms[0].sections[0].items[0].files=[
     {id:'cover',name:'Portada excluida.png',type:'image/png',date:'2026-12-05',size:1024,data:image},
     {id:'technical',name:'Croquis técnico de producto.png',cat:'ficha-tecnica',type:'image/png',date:'2026-12-04',size:64,data:image}];
    state.invoices=[{ref:'F-9001',projectId:9001,brand:'cm',client:'Cliente ficticio',date:'2026-12-04'}];
    state.quotes=[{ref:'PS-9001',projectId:9001,brand:'cm',client:'Cliente ficticio',date:'2026-12-04'}];
    state.entries=[{id:1,pid:9001,brand:'cm',kind:'out',concept:'Gasto del proyecto',date:'2026-12-04',
     file:{name:'Recibo ficticio.txt',type:'text/plain',data:'data:text/plain;base64,cmVjaWJv'}}];
    state.docs=[{id:'d',brand:'cm',name:'Hoja de encargo ficticia',body:'Encargo',generator:{projectId:9001}}];
    projTab('planos');
}"""

try:
    http = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    for _ in range(120):
        try:
            with http.open(origin, timeout=1) as response:
                assert 'moderno_pruebas_chsilowzrtumbcofspwv' in response.read().decode()
            break
        except OSError:
            time.sleep(.05)
    else:
        raise AssertionError('The isolated server did not start')

    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which('chromium'), headless=True, args=['--no-sandbox'])
        for width in map(int, os.environ.get('MODERNO_DRIVE_TEST_WIDTHS', '1440,768,390').split(',')):
            page = browser.new_page(viewport={'width': width, 'height': 850})
            errors, writes = [], []
            page.on('pageerror', lambda error: errors.append(str(error)))

            def route(request):
                if not request.request.url.startswith(origin + '/'):
                    request.abort()
                elif request.request.method not in ['GET', 'HEAD']:
                    writes.append(request.request.method)
                    request.abort()
                else:
                    request.continue_()

            page.route('**/*', route)
            page.goto(origin, wait_until='networkidle')
            page.evaluate(fixture)
            page.evaluate(profile)
            page.wait_for_function('!!window.ModernoProjectStudio')
            page.evaluate('ModernoProjectStudio.refresh()')
            dock = page.locator('.studio-project-tools')
            dock.get_by_role('tab', name='Documentos', exact=True).click()
            frame = page.frame_locator('.project-drive-frame')
            expect(frame.get_by_role('heading', name='Documentos', exact=True)).to_be_visible()

            def item(name):
                return frame.get_by_role('button', name=name, exact=True)

            def create_folder(name):
                item('Nueva carpeta').click()
                dialog = frame.get_by_role('dialog', name='Nueva carpeta')
                dialog.get_by_role('textbox', name='Nombre').fill(name)
                dialog.get_by_role('button', name='Crear', exact=True).click()
                expect(dialog).to_have_count(0)

            def search(name):
                frame.get_by_role('textbox', name='Buscar archivos').fill(name)

            iframe = page.locator('.project-drive-frame')
            assert iframe.evaluate("""frame=>{
                const bottom=frame.getBoundingClientRect().bottom;
                return Math.abs(bottom-document.querySelector('.main').getBoundingClientRect().bottom)<2 &&
                    bottom>document.querySelector('.studio-project-tools').getBoundingClientRect().top;
            }""")
            files=frame.locator('[data-project-drive-files] > [data-slot=scroll-area-viewport]')
            assert files.evaluate("""viewport=>{
                const style=getComputedStyle(viewport);
                return parseFloat(style.paddingBlockEnd)>0 && style.paddingBlockEnd===style.scrollPaddingBlockEnd;
            }""")
            expect(item('Vista')).to_be_visible()
            if width==1440:
                rail=frame.locator('[data-project-drive-rail]')
                browse=frame.locator('[data-project-drive-browse]')
                storage=frame.locator('[data-project-drive-storage]')
                assert abs(rail.bounding_box()['y']+rail.bounding_box()['height']-browse.bounding_box()['y']-browse.bounding_box()['height']) < 2
                assert abs(rail.bounding_box()['y']+rail.bounding_box()['height']-storage.bounding_box()['y']-storage.bounding_box()['height']) < 2
                assert rail.evaluate("""element=>{
                    const style=getComputedStyle(element);
                    return style.borderInlineEndWidth==='1px' && style.backgroundColor!=='rgba(0, 0, 0, 0)';
                }""")
                expect(storage.get_by_text('8 archivos del proyecto')).to_be_visible()
                expect(storage.get_by_text('64 B en archivos con tamaño registrado')).to_be_visible()

            for title in ['Plano de prueba.pdf', 'F-9001 — Cliente ficticio.pdf', 'PS-9001 — Cliente ficticio.pdf',
                          'Hoja de encargo ficticia', 'Recibo ficticio.txt', 'Visita ficticia.png', 'Contrato previo.txt', 'Croquis técnico de producto.png']:
                search(title)
                expect(item(title)).to_have_count(1)
            search('Referencia financiera')
            expect(item('Referencia financiera.pdf')).to_have_count(0)
            search('Portada excluida')
            expect(item('Portada excluida.png')).to_have_count(0)
            item('Vista de cuadrícula').click()
            expect(item('Portada excluida.png')).to_have_count(0)
            item('Vista de lista').click()
            search('Visita ficticia')
            page.evaluate('render()')
            expect(frame.get_by_role('textbox', name='Buscar archivos')).to_have_value('Visita ficticia')
            dock.get_by_role('tab', name='Planos', exact=True).click()
            expect(page.locator('.project-drive-frame')).to_be_hidden()
            dock.get_by_role('tab', name='Documentos', exact=True).click()
            expect(frame.get_by_role('textbox', name='Buscar archivos')).to_have_value('')
            expect(item('Visita ficticia.png')).to_be_visible()
            item('Acciones de Visita ficticia.png').click()
            expect(frame.get_by_role('menuitem', name='Abrir origen')).to_be_visible()
            expect(frame.get_by_role('menuitem', name='Mover a la papelera')).to_have_count(0)
            item('Visita ficticia.png').press('Escape')
            item('Visita ficticia.png').click()
            picture = frame.get_by_role('dialog', name='Visita ficticia.png')
            expect(picture.get_by_role('img')).to_be_visible()
            picture.get_by_role('button', name='Cerrar', exact=True).last.click()
            search('')
            create_folder('Carpeta de control')
            item('Carpeta de control').first.click()
            if width==1440:
                selected_folder=frame.locator('[data-project-drive-folders] [data-slot=tree-item][data-selected=true] > [data-slot=tree-item-label]')
                expect(selected_folder).to_have_css('background-color','rgb(240, 245, 252)')
            create_folder('Subcarpeta de obra')
            search('Subcarpeta de obra')
            item('Subcarpeta de obra').first.click()
            expect(frame.get_by_role('textbox', name='Buscar archivos')).to_have_value('')
            dock.get_by_role('tab', name='Planos', exact=True).click()
            dock.get_by_role('tab', name='Documentos', exact=True).click()
            expect(frame.locator('[data-current-folder]')).to_have_text('Subcarpeta de obra')
            expect(frame.get_by_role('navigation', name='breadcrumb')).to_have_count(0)
            item('Subir un nivel').click()
            expect(frame.locator('[data-current-folder]')).to_have_text('Carpeta de control')
            item('Subcarpeta de obra').first.click()
            frame.locator('input[aria-label="Elegir archivos"]').evaluate("""input=>{
              const data=new DataTransfer();
              data.items.add(new File(['Uno'],'Acta uno.txt',{type:'text/plain'}));
              data.items.add(new File(['Dos'],'Acta dos.txt',{type:'text/plain'}));
              input.parentElement.dispatchEvent(new DragEvent('drop',{bubbles:true,dataTransfer:data}));
            }""")
            expect(item('Acta uno.txt')).to_be_visible()
            expect(item('Acta dos.txt')).to_be_visible()
            for title in ['Acta uno.txt', 'Acta dos.txt']:
                frame.get_by_role('row').filter(has_text=title).get_by_role('checkbox').check()
            with page.expect_download() as downloaded:
                item('Descargar').click()
            with ZipFile(BytesIO(downloaded.value.path().read_bytes())) as files:
                assert set(files.namelist()) == {'Acta uno.txt', 'Acta dos.txt'}
                assert files.read('Acta uno.txt') == b'Uno'
            page.evaluate("document.body.classList.add('dark')")
            root = frame.locator('html')
            expect(root).to_have_class('style-nova dark')
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            if width == 1440:
                page.wait_for_function("(localStorage.getItem(LS_KEY)||'').includes('moderno-drive/1')")
                page.reload(wait_until='networkidle')
                page.evaluate("""()=>{
                  ESTUDIO_ID='fixture-drive';_accessRole='admin';_accessLoading=false;
                  state.sessionUser={id:'fixture',mail:'persona@example.invalid',name:'Persona ficticia'};
                  applySessionUI();showLogin(false);projectOpen(9001);projTab('archivos');render();
                }""")
                item('Carpeta de control').first.click()
                item('Subcarpeta de obra').first.click()
                expect(item('Acta uno.txt')).to_be_visible()
                expect(item('Acta dos.txt')).to_be_visible()
            # Simulate the role boundary with stale finance rows in memory.
            page.evaluate("_accessRole='colaborador';render()")
            expect(item('Acta uno.txt')).to_have_count(1)
            search('9001')
            expect(item('F-9001 — Cliente ficticio.pdf')).to_have_count(0)
            expect(item('PS-9001 — Cliente ficticio.pdf')).to_have_count(0)
            search('Recibo ficticio')
            expect(item('Recibo ficticio.txt')).to_have_count(0)
            search('Plano de prueba')
            expect(item('Plano de prueba.pdf')).to_be_visible()
            assert not writes, writes
            assert not errors, errors
            print(f'{width} PASS: list, project links, private categories, folders, drop and ZIP', flush=True)
            page.close()
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=10)
