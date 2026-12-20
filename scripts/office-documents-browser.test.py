"""Document library, rich editor and file conversion using only fictitious records and local bytes."""
import ast
import hashlib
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
fixture_source = ast.parse((repo / 'scripts/shopping-loading-browser.test.py').read_text())
fixture_setup = next(ast.literal_eval(node.value) for node in fixture_source.body
                     if isinstance(node, ast.Assign) and any(isinstance(target, ast.Name) and target.id == 'fixture_setup'
                                                               for target in node.targets))
assets = repo / 'app/brand/office-documents/chunks'
pdf_module = '/brand/office-documents/chunks/' + next(assets.glob('pdf-*.js')).name
with socket.socket() as sock:
    sock.bind(('127.0.0.1', 0))
    port = sock.getsockname()[1]
origin = f'http://127.0.0.1:{port}'
server = subprocess.Popen(['node', 'scripts/dev-server.mjs'], cwd=repo, stdout=subprocess.DEVNULL,
                          stderr=subprocess.DEVNULL, env=dict(os.environ, PORT=str(port),
                          SUPABASE_URL='https://chsilowzrtumbcofspwv.supabase.co',
                          SUPABASE_ANON_KEY='sb_publishable_offline_fixture_docs_01'))

try:
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    for _ in range(100):
        try:
            with opener.open(origin, timeout=1) as response:
                assert 'moderno_pruebas_chsilowzrtumbcofspwv' in response.read().decode()
            break
        except OSError:
            time.sleep(.05)
    else:
        raise AssertionError('Official isolated server unavailable')

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=shutil.which('chromium'), args=['--no-sandbox'])
        for width, height in ((1440, 900), (768, 900), (390, 844), (320, 568)):
            page = browser.new_page(viewport={'width': width, 'height': height}, has_touch=width < 700,
                                    is_mobile=width < 700, accept_downloads=True)
            page.set_default_timeout(12000)
            errors, writes = [], []
            page.on('pageerror', lambda error: errors.append(str(error)))

            def request(route):
                if route.request.method not in ('GET', 'HEAD'):
                    writes.append(route.request.method)
                    route.abort()
                elif route.request.url.startswith(origin + '/') or route.request.url.startswith(('blob:', 'data:')):
                    route.continue_()
                else:
                    route.abort()

            page.route('**/*', request)
            page.goto(origin, wait_until='networkidle', timeout=30000)
            page.evaluate(fixture_setup)
            page.evaluate("""() => {
              ESTUDIO_ID='fixture-estudio-documentos';
              state.emitter={...state.emitter,name:'Estudio ficticio reservado',nif:'FIC123'};
              state.projects.find(p => p.num === 'PR-9001').files = [
                { id: 'plan-fixture', name: 'Plano técnico ficticio.dwg', type: 'application/acad' },
                { id: 'render-fixture', name: 'Render técnico ficticio.png', type: 'image/png' },
              ];
              const project = state.projects.find(p => p.num === 'PR-9001');
              state.projects.push(
                {...project, id: 9200, num: 'PR-9200', name: 'Proyecto archivado excluido', status: 'Archivado', files: []},
                {...project, id: 9201, num: 'PR-9201', name: 'Proyecto sin permiso', brand: 'marca-ficticia-sin-acceso', files: []},
                ...Array.from({length: 24}, (_, index) => ({...project, id: 9300 + index, num: 'PR-' + (9300 + index),
                  name: index === 0 ? 'Biblioteca de materiales con un nombre de proyecto deliberadamente largo para pantallas pequeñas' : 'Proyecto activo adicional ' + index, status: 'En progreso', files: []})),
              );
              window.officeTestRecords = table => new Promise((resolve, reject) => {
                const open = indexedDB.open('moderno-office-documents', 1);
                open.onerror = () => reject(open.error);
                open.onsuccess = () => {
                  const db = open.result;
                  const tx = db.transaction(table, 'readonly');
                  const req = tx.objectStore(table).index('owner').getAll(JSON.stringify([ESTUDIO_ID, state.sessionUser.id]));
                  tx.oncomplete = () => { db.close(); resolve(req.result); };
                };
              });
              render();
            }""")
            menu_button = page.get_by_role('button', name='Abrir menú', exact=True)
            if menu_button.is_visible():
                menu_button.click()
            nav = page.get_by_role('navigation', name='Menú principal')
            office = nav.get_by_role('button', name='Oficina', exact=True)
            expect(office).to_be_visible()
            if office.get_attribute('aria-expanded') == 'false':
                office.click()
            office_routes = nav.locator('[data-desktop-view=informes], [data-desktop-view=documentos], [data-desktop-view=biblioteca]')
            expect(office_routes).to_have_text(['Finanzas', 'Productos'])
            expect(nav.get_by_role('button', name='Documentos', exact=True)).to_have_count(0)
            drawer = page.get_by_role('dialog', name='Navegación', exact=True)
            if drawer.is_visible():
                page.keyboard.press('Escape')
                expect(drawer).to_be_hidden()
            page.evaluate("go('documentos')")
            expect(page).to_have_url(origin + '/es/documentos')
            host = page.locator('#office-documents')
            def wait_for_stored_document(name, content=''):
                page.wait_for_function(
                    """([name, content]) => officeTestRecords('documents').then(rows =>
                    rows.some(row => row.name === name && JSON.stringify(row.content).includes(content)))""",
                    arg=[name, content],
                )
                page.wait_for_function('!ModernoOfficeDocuments.dirty()')
                expect(host.get_by_text('Guardado en este navegador', exact=True)).to_have_count(0)
            main = host.get_by_role('button', name='Nuevo documento', exact=True)
            expect(main).to_be_enabled()
            expect(host.get_by_role('tab', name='Mis documentos')).to_have_attribute('aria-selected', 'true')
            expect(host.get_by_role('button', name='Crear mi primer documento', exact=True)).to_be_visible()
            expect(host.get_by_text('Plano técnico ficticio.dwg', exact=True)).to_have_count(0)
            expect(host.get_by_text('Render técnico ficticio.png', exact=True)).to_have_count(0)
            assert page.evaluate("state.projects.find(p => p.num === 'PR-9001').files.length === 2")
            if width == 390:
                page.evaluate("document.body.classList.add('dark')")
                expect(host.locator('.style-nova.dark')).to_have_count(1)
            assert page.evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth')
            main.click()
            form = host.get_by_role('dialog', name='Nuevo documento', exact=True)
            expect(form.get_by_role('combobox', name='Tipo de documento', exact=True)).to_have_text('Documento en blanco')
            expect(form.get_by_role('combobox', name='Carpeta', exact=True)).to_have_text('Sin carpeta')
            expect(form.get_by_role('combobox', name='Proyecto', exact=True)).to_have_text('Sin proyecto')
            form.get_by_role('textbox', name='Nombre', exact=True).fill('   ')
            form.get_by_role('button', name='Abrir editor', exact=True).click()
            expect(form.get_by_role('alert')).to_have_text('Escribe el nombre del documento.')
            expect(form.get_by_role('textbox', name='Nombre', exact=True)).to_be_focused()
            blank_title = f'  Informe ficticio {width} — Revisión  B  '
            form.get_by_role('textbox', name='Nombre', exact=True).fill(blank_title)
            form.get_by_role('button', name='Abrir editor', exact=True).click()
            title = host.get_by_role('textbox', name='Nombre del documento')
            expect(title).to_have_value(blank_title)
            host.get_by_role('button', name='Guardar', exact=True).click()
            wait_for_stored_document(blank_title)
            plain = page.evaluate("officeTestRecords('documents').then(rows => rows[0])")
            assert (plain['name'], plain['sourceTemplateId'], plain['folderId'], plain['projectId']) == (blank_title, 'blanco', '', '')
            host.get_by_role('button', name='Cerrar documento', exact=True).click()
            document_search = host.get_by_role('searchbox', name='Buscar documentos', exact=True)
            document_search.fill(f'Informe ficticio {width}')
            page.evaluate('render()')
            expect(document_search).to_have_value(f'Informe ficticio {width}')
            host.get_by_role('button', name=f'Informe ficticio {width} — Revisión B', exact=True).click()
            expect(title).to_have_value(blank_title)
            host.get_by_role('button', name='Cerrar documento', exact=True).click()
            expect(document_search).to_have_value('')

            host.get_by_role('button', name='Nueva carpeta', exact=True).click()
            folder_form = host.get_by_role('dialog', name='Nueva carpeta', exact=True)
            folder_form.get_by_role('textbox', name='Nombre', exact=True).fill('Contratos y actas ficticios')
            folder_form.get_by_role('button', name='Guardar', exact=True).click()
            document_search.fill('Contrato ficticio')
            host.get_by_role('button', name='Carpeta: Contratos y actas ficticios · Ver todos', exact=True).click()
            expect(document_search).to_have_value('')
            folder_id = page.evaluate("officeTestRecords('folders').then(rows => rows[0].id)")

            host.get_by_role('tab', name='Plantillas').click()
            expect(host.get_by_role('heading', name='Contrato de servicios de interiorismo', exact=True)).to_be_visible()
            expect(host.get_by_role('button', name='Crear mi primer documento', exact=True)).to_have_count(0)
            cards = host.get_by_role('list', name='Resultados de la biblioteca')
            expect(cards.get_by_role('listitem')).to_have_count(10)
            tabs = host.get_by_role('tablist').bounding_box()
            search = host.locator('.office-library-search').bounding_box()
            card_grid = cards.bounding_box()
            content = host.locator('.office-library').bounding_box()
            assert tabs['y'] < search['y'] < card_grid['y'], (tabs, search, card_grid)
            assert abs(tabs['x'] - search['x']) < 2 and abs(search['x'] - card_grid['x']) < 2
            assert card_grid['width'] >= content['width'] - 35
            columns = cards.evaluate("node => getComputedStyle(node).gridTemplateColumns.split(' ').length")
            assert columns == (4 if width == 1440 else 2 if width == 768 else 1), (width, columns, card_grid)
            assert cards.get_by_role('heading').evaluate_all("nodes => nodes.every(node => node.scrollWidth <= node.clientWidth && getComputedStyle(node).overflow !== 'hidden')")
            host.get_by_role('button', name='Vista lista').click()
            expect(cards).to_have_attribute('data-view', 'list')
            host.get_by_role('button', name='Vista cuadrícula').click()
            expect(cards).to_have_attribute('data-view', 'grid')
            host.get_by_role('searchbox', name='Buscar plantillas').fill('acta de reunion')
            expect(cards.get_by_role('listitem')).to_have_count(1)
            host.get_by_role('button', name='Limpiar filtros').click()
            expect(cards.get_by_role('listitem')).to_have_count(10)
            host.get_by_role('button', name='Usar plantilla: Acta de reunión', exact=True).click()
            form = host.get_by_role('dialog', name='Nuevo documento', exact=True)
            expect(form).to_be_visible()
            type_choice = form.get_by_role('combobox', name='Tipo de documento', exact=True)
            name_field = form.get_by_role('textbox', name='Nombre', exact=True)
            expect(type_choice).to_have_text('Acta de reunión')
            expect(name_field).to_have_value('Acta de reunión')
            type_choice.click()
            host.get_by_role('option', name='Hoja de encargo profesional', exact=True).click()
            expect(type_choice).to_have_text('Hoja de encargo profesional')
            expect(name_field).to_have_value('Hoja de encargo profesional')
            name_field.fill(f'Acta ficticia {width}')
            type_choice.click()
            host.get_by_role('option', name='Acta de reunión', exact=True).click()
            expect(type_choice).to_have_text('Acta de reunión')
            expect(name_field).to_have_value(f'Acta ficticia {width}')
            folder_choice = form.get_by_role('combobox', name='Carpeta', exact=True)
            folder_choice.click()
            host.get_by_role('option', name='Contratos y actas ficticios', exact=True).click()
            expect(folder_choice).to_have_text('Contratos y actas ficticios')
            project_choice = form.get_by_role('combobox', name='Proyecto', exact=True)
            project_choice.click()
            project_popup = host.locator('[data-slot=combobox-content]')
            expect(project_popup.get_by_role('option')).to_have_count(26)
            expect(project_popup.get_by_role('option', name='PR-9200 · Proyecto archivado excluido', exact=True)).to_have_count(0)
            expect(project_popup.get_by_role('option', name='PR-9201 · Proyecto sin permiso', exact=True)).to_have_count(0)
            assert project_popup.get_by_role('listbox').evaluate('node => node.scrollHeight > node.clientHeight')
            popup_box, dialog_box = project_popup.bounding_box(), form.bounding_box()
            assert popup_box['y'] >= dialog_box['y'] - 2 and popup_box['y'] + popup_box['height'] <= dialog_box['y'] + dialog_box['height'] + 2, (width, popup_box, dialog_box)
            assert popup_box['x'] >= dialog_box['x'] - 2 and popup_box['x'] + popup_box['width'] <= dialog_box['x'] + dialog_box['width'] + 2, (width, popup_box, dialog_box)
            project_search = project_popup.get_by_role('combobox', name='Buscar proyecto', exact=True)
            expect(project_search).to_be_focused()
            project_search.fill('archivado excluido')
            expect(project_popup.get_by_text('No se encontraron proyectos.')).to_be_visible()
            project_search.fill('pr-9300')
            long_name = project_popup.get_by_role('option', name=re.compile('^PR-9300')).locator('[data-slot=item-title]')
            expect(long_name).to_contain_text('para pantallas pequeñas')
            assert long_name.evaluate("node => node.scrollHeight <= node.clientHeight && node.scrollWidth <= node.clientWidth")
            project_search.fill('Proyecto ficticio')
            expect(project_popup.get_by_role('option', name='PR-9001 · Proyecto ficticio', exact=True)).to_be_visible()
            project_search.fill('pr-9001')
            expect(project_popup.get_by_role('option')).to_have_count(1)
            if width == 1440:
                project_search.press('ArrowDown')
                project_search.press('Enter')
            else:
                project_popup.get_by_role('option', name='PR-9001 · Proyecto ficticio', exact=True).click()
            expect(project_choice).to_have_text('PR-9001 · Proyecto ficticio')
            expect(folder_choice).to_have_text('Contratos y actas ficticios')
            form.get_by_role('button', name='Abrir editor', exact=True).click()
            body = host.get_by_role('textbox', name='Contenido del documento')
            expect(body).to_contain_text('Proyecto ficticio')
            expect(body).to_contain_text('Estudio ficticio')
            expect(host.get_by_role('button', name='Deshacer', exact=True)).to_be_visible()
            assert page.evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth')
            title = host.get_by_role('textbox', name='Nombre del documento')
            title.fill(f'Acta ficticia {width}')
            host.get_by_role('button', name='Guardar', exact=True).click()
            wait_for_stored_document(f'Acta ficticia {width}')
            linked = page.evaluate("title => officeTestRecords('documents').then(rows => rows.find(row => row.name === title))", f'Acta ficticia {width}')
            assert (linked['sourceTemplateId'], linked['folderId'], linked['projectId']) == ('reunion', folder_id, '9001')
            host.get_by_role('button', name='Cerrar documento', exact=True).click()
            host.get_by_role('tab', name='Mis documentos').click()
            host.get_by_role('button', name=f'Acta ficticia {width}', exact=True).click()
            expect(title).to_have_value(f'Acta ficticia {width}')
            expect(body).to_contain_text('Proyecto ficticio')
            if width == 1440:
                host.get_by_role('button', name='Sugerir cambios', exact=True).click()
                body.press('Control+End')
                page.keyboard.insert_text(' Sugerencia ficticia.')
                review = host.get_by_role('region', name='Revisión de cambios')
                expect(review.get_by_text('Sugerencia ficticia.', exact=True)).to_be_visible()
                review.get_by_role('button', name='Aceptar sugerencia', exact=True).click()
                expect(body.locator('ins')).to_have_count(0)
                host.get_by_role('button', name='Sugerir cambios', exact=True).click()
                expect(body).to_contain_text('Sugerencia ficticia.')
                host.get_by_role('button', name='Tabla', exact=True).click()
                expect(body.locator('table')).to_have_count(1)
                page.evaluate("""() => {
                  Object.defineProperty(navigator,'canShare',{configurable:true,value:()=>true});
                  Object.defineProperty(navigator,'share',{configurable:true,value:async({files})=>{
                    const hash=await crypto.subtle.digest('SHA-256',await files[0].arrayBuffer());
                    window.sharedDocumentHash=[...new Uint8Array(hash)].map(x=>x.toString(16).padStart(2,'0')).join('');
                  }});
                }""")
                host.get_by_role('button', name='Vista previa', exact=True).click()
                viewer = page.locator('[data-document-pdf-viewer]')
                expect(viewer.get_by_role('button', name='Cerrar visor PDF', exact=True)).to_be_visible()
                viewer.locator('canvas').first.wait_for(state='visible', timeout=45000)
                actions = viewer.get_by_role('button', name='Acciones PDF', exact=True)
                actions.click()
                with page.expect_download() as downloaded_pdf:
                    viewer.get_by_role('menuitem', name='Descargar PDF', exact=True).click()
                hash_pdf = hashlib.sha256(downloaded_pdf.value.path().read_bytes()).hexdigest()
                actions.click()
                viewer.get_by_role('menuitem', name='Compartir PDF', exact=True).click()
                page.wait_for_function('hash=>window.sharedDocumentHash===hash', arg=hash_pdf)
                actions.click()
                viewer.get_by_role('menuitem', name='Imprimir documento', exact=True).click()
                page.wait_for_function("window.printCount===1 && window.printHTML.includes('document-pdf-print-page')")
                viewer.get_by_role('button', name='Cerrar visor PDF', exact=True).click()
                expect(viewer).to_have_count(0)
                host.get_by_role('button', name='Archivo', exact=True).click()
                with page.expect_download() as downloaded:
                    host.get_by_role('menuitem', name='Descargar DOCX', exact=True).click()
                file = downloaded.value.path()
                assert downloaded.value.suggested_filename == 'Acta ficticia 1440.docx'
                saved_docx = file.read_bytes()
                assert saved_docx[:2] == b'PK'
                result = page.evaluate("""async modulePath => {
                  const {makePdf} = await import(modulePath);
                  const reader = await import('/brand/document-pdf/pdf.js?v=6.5.438');
                  reader.GlobalWorkerOptions.workerSrc='/brand/document-pdf/pdf.worker.js?v=6.5.438';
                  const p=text=>({type:'paragraph',content:[{type:'text',text}]});
                  const layout={orientation:'portrait',margins:[20,20,20,20],header:'Encabezado ficticio',footer:'Pie ficticio',pageNumbers:true};
                  const results=[];
                  for(const length of [1,5,20]){
                    const content=[];
                    for(let n=1;n<=length;n++){
                      if(n>1)content.push({type:'pageBreak'});
                      content.push(p('Página ficticia '+n));
                    }
                    const blob=await makePdf({name:'Prueba de paginación',layout,content:{type:'doc',content}});
                    const task=reader.getDocument({data:new Uint8Array(await blob.arrayBuffer()),isEvalSupported:false});
                    const pdf=await task.promise;
                    const last=await pdf.getPage(pdf.numPages);
                    const text=(await last.getTextContent()).items.map(item=>item.str).join(' ');
                    results.push([pdf.numPages, text.includes('Página ficticia '+length),text.includes(length+' / '+length)]);
                    await task.destroy();
                  }
                  const cell=(text,type='tableCell')=>({type,attrs:{colspan:1,rowspan:1},content:[p(text)]});
                  const rows=[{type:'tableRow',content:[cell('Capítulo','tableHeader'),cell('Detalle','tableHeader')]}];
                  for(let n=0;n<125;n++)rows.push({type:'tableRow',content:[cell('Partida '+n),cell('Descripción extensa ficticia '.repeat(5))]});
                  const img='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jzS0AAAAASUVORK5CYII=';
                  const blob=await makePdf({name:'Tabla larga',layout:{...layout,orientation:'landscape'},
                    content:{type:'doc',content:[p('Inicio de tabla'),{type:'table',content:rows},{type:'image',attrs:{src:img,width:24}},p('Final de tabla')]}});
                  const task=reader.getDocument({data:new Uint8Array(await blob.arrayBuffer()),isEvalSupported:false});
                  const pdf=await task.promise;
                  const pages=await Promise.all(Array.from({length:pdf.numPages},(_,n)=>pdf.getPage(n+1)));
                  const texts=await Promise.all(pages.map(async p=>(await p.getTextContent()).items.map(item=>item.str).join(' ')));
                  const sizes=pages.map(p=>p.getViewport({scale:1}));
                  const graphics=await Promise.all(pages.map(p=>p.getOperatorList()));
                  results.push([pdf.numPages>1, sizes.every(p=>p.width>p.height), texts.some(t=>t.includes('Partida 124')),
                    texts.at(-1).includes('Final de tabla'), graphics.some(list=>list.fnArray.some(code=>[reader.OPS.paintImageXObject,reader.OPS.paintInlineImageXObject].includes(code)))]);
                  await task.destroy();
                  return results;
                }""", pdf_module)
                assert result == [[1, True, True], [5, True, True], [20, True, True], [True, True, True, True, True]], result
                wait_for_stored_document(f'Acta ficticia {width}')
                title.fill('Prueba de descarte al esperar')
                host.get_by_role('button', name='Cerrar documento', exact=True).click()
                dialog = page.get_by_role('alertdialog', name='¿Quieres guardar los cambios?')
                expect(dialog).to_be_visible()
                page.wait_for_timeout(1750)
                dialog.get_by_role('button', name='Salir sin guardar', exact=True).click()
                host.get_by_role('tab', name='Mis documentos').click()
                expect(host.get_by_role('button', name='Acta ficticia 1440', exact=True)).to_be_visible()
                page.evaluate("go('proyecto',9001);projTab('archivos')")
                drive = page.frame_locator('.project-drive-frame')
                drive.get_by_role('button', name='Documentos de Oficina', exact=True).click()
                host.get_by_role('button', name='Acta ficticia 1440', exact=True).click()
                expect(body).to_contain_text('Sugerencia ficticia.')
                host.get_by_role('button', name='Archivo', exact=True).click()
                host.get_by_role('menuitem', name='Historial de versiones', exact=True).click()
                expect(host.get_by_role('dialog', name='Historial de versiones', exact=True)).to_be_visible()
                host.get_by_role('combobox', name='Versión', exact=True).click()
                host.get_by_role('option', name='Versión 1', exact=False).click()
                host.get_by_role('button', name='Recuperar versión', exact=True).click()
                expect(body).not_to_contain_text('Sugerencia ficticia.')
                host.get_by_role('button', name='Cerrar documento', exact=True).click()
                host.locator('input[type=file]').set_input_files({
                    'name': 'Acta importada.docx',
                    'mimeType': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                    'buffer': saved_docx,
                })
                expect(body).to_contain_text('Proyecto ficticio', timeout=30000)
                expect(body.locator('table')).to_have_count(1)
                expect(host.get_by_text('Compatibilidad de la importación DOCX', exact=True)).to_be_visible()
                wait_for_stored_document(title.input_value())
                body.press('Control+End')
                host.get_by_role('button', name='Insertar', exact=True).click()
                host.get_by_role('menuitem', name='Salto de página', exact=True).click()
                page.keyboard.insert_text('Contenido ficticio tras el salto.')
                expect(body).to_contain_text('Contenido ficticio tras el salto.')
                expect(host.locator('[data-page-sheet]')).to_have_count(2)
                first = body.get_by_text('Acta de reunión', exact=True).bounding_box()
                last = body.get_by_text('Contenido ficticio tras el salto.', exact=True).bounding_box()
                assert last['x'] - first['x'] >= 700, (first, last)
                expect(host.get_by_role('region', name='Páginas editables')).to_have_count(1)
                wait_for_stored_document(title.input_value(), 'Contenido ficticio tras el salto.')
                host.get_by_role('button', name='Cerrar documento', exact=True).click()
                host.get_by_role('button', name='Nueva carpeta', exact=True).click()
                folder = host.get_by_role('dialog', name='Nueva carpeta', exact=True)
                folder.get_by_role('textbox', name='Nombre', exact=True).fill('Carpeta ficticia')
                folder.get_by_role('button', name='Guardar', exact=True).click()
                host.get_by_role('button', name='Carpeta: Carpeta ficticia · Ver todos', exact=True).click()
                host.get_by_role('button', name='Opciones de Acta importada', exact=True).click()
                host.get_by_role('menuitem', name='Mover a carpeta', exact=True).click()
                host.get_by_role('combobox', name='Carpeta', exact=True).click()
                host.get_by_role('option', name='Carpeta ficticia', exact=True).click()
                host.get_by_role('dialog', name='Mover a carpeta', exact=True).get_by_role('button', name='Guardar', exact=True).click()
                host.get_by_role('button', name='Quitar filtro', exact=False).click()
                host.get_by_role('button', name='Carpeta ficticia', exact=False).first.click()
                expect(host.get_by_role('button', name='Acta importada', exact=True)).to_be_visible()
                main.click()
                host.get_by_role('textbox', name='Nombre', exact=True).fill('Paginación ficticia')
                host.get_by_role('button', name='Abrir editor', exact=True).click()
                expect(body).to_be_visible()
                body.focus()
                body.evaluate("""element=>{
                  const html=Array.from({length:20},(_,i)=>(i>0?'<div data-page-break="true"></div>':'')+'<p>Hoja editable ficticia '+(i+1)+'</p>').join('');
                  const clipboardData=new DataTransfer();
                  clipboardData.setData('text/html',html);
                  element.dispatchEvent(new ClipboardEvent('paste',{clipboardData,bubbles:true,cancelable:true}));
                }""")
                expect(host.locator('[data-page-sheet]')).to_have_count(20)
                expect(body.get_by_text('Hoja editable ficticia 20', exact=True)).to_have_count(1)
                wait_for_stored_document(title.input_value(), 'Hoja editable ficticia 20')
                host.get_by_role('button', name='Cerrar documento', exact=True).click()
                page.evaluate("state.sessionUser={...state.sessionUser,id:'otra-identidad-ficticia'};render()")
                expect(main).to_be_enabled()
                expect(host.get_by_role('button', name='Acta importada', exact=True)).to_have_count(0)
            else:
                host.get_by_role('button', name='Cerrar documento', exact=True).click()
                host.get_by_role('tab', name='Mis documentos').click()
                expect(host.get_by_role('button', name=f'Acta ficticia {width}', exact=True)).to_be_visible()
            # Existing permission denies the library to a non-admin even knowing the URL.
            page.evaluate("state.myRole='miembro';_accessRole='miembro';go('documentos');render()")
            expect(host).to_have_count(0)
            assert not writes and not errors, (writes, errors)
            print(f'{width}px PASS: biblioteca, plantillas, campos, edición, guardado y ancho sin escrituras de red', flush=True)
            page.close()
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=5)
