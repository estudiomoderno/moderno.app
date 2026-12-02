"""Exercise the staging document adapter and recovery with a fictitious RPC server and isolated browser profiles."""
import ast
import json
import os
import shutil
import socket
import subprocess
import time
import urllib.request
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

repo = Path(__file__).resolve().parents[1]
fixture_source = ast.parse((repo / 'scripts/shopping-loading-browser.test.py').read_text())
fixture = next(ast.literal_eval(node.value) for node in fixture_source.body
               if isinstance(node, ast.Assign) and any(isinstance(target, ast.Name) and target.id == 'fixture_setup'
                                                         for target in node.targets))
fixture = fixture.replace("if(sb!==null)throw Error('Backend must be disabled');", "if(!sb)throw Error('Fixture client missing');")
study = '00641701-0000-4000-8000-000000000001'
with socket.socket() as sock:
    sock.bind(('127.0.0.1', 0))
    port = sock.getsockname()[1]
origin = f'http://127.0.0.1:{port}'
server = subprocess.Popen(['node', 'scripts/dev-server.mjs'], cwd=repo, stdout=subprocess.DEVNULL,
                          stderr=subprocess.DEVNULL, env=dict(os.environ, PORT=str(port),
                          SUPABASE_URL='https://chsilowzrtumbcofspwv.supabase.co',
                          SUPABASE_ANON_KEY='sb_publishable_ficticio_documentos_nube_pruebas'))

client = """
window.supabase = { createClient: () => ({
  auth: { getSession: async () => ({data:{session:null}}), onAuthStateChange: () => ({}) },
  rpc: async (method, args) => {
    if (!method.startsWith('office_document')) return { data: [], error: null };
    try {
      const res = await fetch('/__test_document_rpc', { method:'POST', headers:{ 'Content-Type':'application/json' },
        body: JSON.stringify({method,args}) });
      return await res.json();
    } catch { return {data:null,error:{code:'NETWORK'}}; }
  },
}) };
"""

documents, versions, calls, errors = {}, {}, [], []
fails = False
stamp = 1796191200000


def intercept(route):
    global stamp
    request = route.request
    if request.url.startswith('https://cdn.jsdelivr.net/npm/@supabase/supabase-js'):
        route.fulfill(content_type='application/javascript', body=client)
    elif request.url == origin + '/__test_document_rpc' and request.method == 'POST':
        data = request.post_data_json
        method, args = data['method'], data['args']
        calls.append(method)
        assert args['p_estudio'] == study
        doc_id = args.get('p_id')
        current = documents.get(doc_id)
        answer, error = None, None
        if method == 'office_documents_list':
            answer = {'documents': [{**{key: value for key, value in doc.items() if key not in ('content', 'layout', 'original')},
                                     'hasOriginal': bool(doc.get('original'))} for doc in documents.values()], 'folders': []}
        elif method == 'office_document_read':
            answer = current
        elif method == 'office_document_versions':
            answer = versions.get(doc_id, [])
        elif method == 'office_document_save':
            if fails:
                error = {'code': 'NETWORK'}
            elif args['p_revision'] != (current['revision'] if current else 0):
                error = {'code': '40001'}
            else:
                stamp += 1000
                answer = {'revision': args['p_revision'] + 1, 'updated': stamp, 'checkpoint': stamp}
                record = {'id': doc_id, **args['p_body'], **answer,
                          'original': current['original'] if current else args['p_original']}
                documents[doc_id] = record
                versions.setdefault(doc_id, []).insert(0, {'revision': answer['revision'], 'saved': stamp, 'snapshot': args['p_body']})
        else:
            raise AssertionError(method)
        route.fulfill(content_type='application/json', body=json.dumps({'data': answer, 'error': error}))
    elif request.method in ('GET', 'HEAD') and request.url.startswith(origin + '/'):
        route.continue_()
    else:
        route.abort()


def browse(page):
    page.evaluate(fixture)
    page.evaluate("""study => {
        ESTUDIO_ID=study;
        go('documentos');
      }""", study)
    host = page.locator('#office-documents')
    expect(host.get_by_role('button', name='Nuevo documento', exact=True)).to_be_enabled()
    return host


def launch_page(browser, width):
    context = browser.new_context(viewport={'width': width, 'height': 850}, has_touch=width < 700,
                                  is_mobile=width < 700, accept_downloads=True)
    page = context.new_page()
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.route('**/*', intercept)
    page.goto(origin, wait_until='networkidle')
    return context, page, browse(page)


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
        first, page, host = launch_page(browser, 1440)
        host.get_by_role('tab', name='Plantillas').click()
        host.get_by_role('button', name='Usar plantilla: Hoja de encargo profesional', exact=True).click()
        form = host.get_by_role('dialog', name='Nuevo documento', exact=True)
        form.get_by_role('textbox', name='Nombre', exact=True).fill('Encargo de prueba en la nube')
        form.get_by_role('combobox', name='Proyecto', exact=True).click()
        host.get_by_role('option', name='PR-9001 · Proyecto ficticio').click()
        form.get_by_role('combobox', name='Cliente o contacto', exact=True).click()
        host.get_by_role('option', name='Cliente ficticio', exact=True).click()
        form.get_by_role('button', name='Abrir editor', exact=True).click()
        body = host.get_by_role('textbox', name='Contenido del documento')
        expect(body).to_contain_text('Proyecto ficticio')
        host.get_by_role('button', name='Guardar', exact=True).click()
        expect(host.get_by_role('status').filter(has_text='Guardado en la nube')).to_be_visible()
        assert len(documents) == 1
        doc_id = next(iter(documents))
        assert documents[doc_id]['category'] == 'Hoja de encargo'
        assert documents[doc_id]['clientName'] == 'Cliente ficticio'
        assert documents[doc_id]['projectId'] == '9001'

        second, mobile, mobile_host = launch_page(browser, 390)
        expect(mobile_host.get_by_role('button', name='Encargo de prueba en la nube', exact=True)).to_be_visible()
        expect(mobile_host.get_by_text('Borrador', exact=True)).to_be_visible()
        mobile.evaluate("go('proyecto', 9001); projTab('archivos');")
        mobile.get_by_role('link', name='Ver biblioteca del proyecto').click()
        expect(mobile_host.get_by_role('button', name='Proyecto: PR-9001 · Proyecto ficticio · Quitar filtro')).to_be_visible()
        mobile_host.get_by_role('button', name='Encargo de prueba en la nube', exact=True).click()
        expect(mobile_host.get_by_role('textbox', name='Contenido del documento')).to_contain_text('Cliente ficticio')
        assert calls.count('office_document_read') == 1
        second.close()

        fails = True
        host.get_by_role('textbox', name='Nombre del documento').fill('Encargo con cambios recuperados')
        host.get_by_role('button', name='Guardar', exact=True).click()
        expect(host.get_by_role('status').filter(has_text='Error de guardado')).to_be_visible()
        expect(host.get_by_role('textbox', name='Nombre del documento')).to_have_value('Encargo con cambios recuperados')
        assert documents[doc_id]['name'] == 'Encargo de prueba en la nube'
        page.on('dialog', lambda dialog: dialog.accept())
        page.reload(wait_until='networkidle')
        host = browse(page)
        recovery = host.get_by_role('region', name='Borradores recuperables')
        expect(recovery.get_by_text('Encargo con cambios recuperados', exact=True)).to_be_visible()
        expect(host.get_by_role('button', name='Encargo de prueba en la nube', exact=True)).to_be_visible()
        recovery.get_by_role('button', name='Recuperar borrador').click()
        expect(host.get_by_role('textbox', name='Nombre del documento')).to_have_value('Encargo con cambios recuperados')
        expect(host.get_by_role('status').filter(has_text='Borrador recuperado')).to_be_visible()
        fails = False
        host.get_by_role('button', name='Guardar', exact=True).click()
        expect(host.get_by_role('status').filter(has_text='Guardado en la nube')).to_be_visible()
        assert list(documents) == [doc_id]
        assert documents[doc_id]['name'] == 'Encargo con cambios recuperados'
        page.reload(wait_until='networkidle')
        host = browse(page)
        expect(host.get_by_role('button', name='Encargo con cambios recuperados', exact=True)).to_be_visible()
        assert host.get_by_role('region', name='Borradores recuperables').count() == 0
        menu = host.get_by_role('button', name='Opciones de Encargo con cambios recuperados', exact=True)
        menu.click()
        with page.expect_download() as downloaded:
            host.get_by_role('menuitem', name='Descargar PDF', exact=True).click()
        assert downloaded.value.path().read_bytes().startswith(b'%PDF-')
        viewer = page.locator('[data-document-pdf-viewer]')
        viewer.get_by_role('button', name='Cerrar visor PDF', exact=True).click()
        menu.click()
        host.get_by_role('menuitem', name='Duplicar', exact=True).click()
        copy = 'Encargo con cambios recuperados · copia'
        expect(host.get_by_role('button', name=copy, exact=True)).to_be_visible()
        assert len(documents) == 2
        host.get_by_role('button', name='Opciones de ' + copy, exact=True).click()
        host.get_by_role('menuitem', name='Renombrar', exact=True).click()
        rename = host.get_by_role('dialog', name='Renombrar', exact=True)
        rename.get_by_role('textbox', name='Nombre', exact=True).fill('Copia ficticia archivada')
        rename.get_by_role('button', name='Guardar', exact=True).click()
        host.get_by_role('button', name='Opciones de Copia ficticia archivada', exact=True).click()
        host.get_by_role('menuitem', name='Archivar', exact=True).click()
        expect(host.get_by_role('button', name='Copia ficticia archivada', exact=True)).to_have_count(0)
        host.get_by_role('button', name='Archivados', exact=True).click()
        expect(host.get_by_role('button', name='Copia ficticia archivada', exact=True)).to_be_visible()
        assert not errors, errors
        first.close()
        browser.close()
        print('PASS: guardado, persistencia entre perfiles, proyecto y cliente, error de red, recuperación, PDF, duplicado, nombre y archivo.')
finally:
    server.terminate()
    server.wait(timeout=10)
