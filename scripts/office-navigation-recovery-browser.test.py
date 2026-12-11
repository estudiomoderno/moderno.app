"""Search and editor recovery in an isolated Moderno Prueba browser profile."""
import ast
import os
from pathlib import Path
import shutil
import socket
import subprocess
from tempfile import TemporaryDirectory
import time
import urllib.request

from playwright.sync_api import expect, sync_playwright


repo = Path(__file__).resolve().parents[1]
fixture_source = ast.parse((repo / 'scripts/shopping-loading-browser.test.py').read_text())
fixture = next(ast.literal_eval(node.value) for node in fixture_source.body if isinstance(node, ast.Assign)
               and any(isinstance(target, ast.Name) and target.id == 'fixture_setup' for target in node.targets))


def open_page(chromium, directory, origin, route=''):
    context = chromium.launch_persistent_context(
        directory, executable_path=shutil.which('chromium'), viewport={'width': 1440, 'height': 950},
        locale='es-ES', timezone_id='Europe/Madrid', headless=True,
    )
    def isolate(request):
        if request.request.url.startswith(origin + '/') and request.request.method in ('GET', 'HEAD'):
            request.continue_()
        else:
            request.abort()
    context.route('**/*', isolate)
    page = context.pages[0]
    page.goto(origin + '/' + route, wait_until='networkidle')
    page.wait_for_function("window.ModernoProfileComponent && !document.documentElement.classList.contains('app-boot')")
    return context, page


def allow_fixture_menu(page):
    page.evaluate("""() => {
      if (sb !== null || !state.sessionUser) throw Error('Se esperaba una sesión ficticia restaurada');
      _accessRole='admin';_accessLoading=false;
      applySessionUI(); render();
    }""")


with socket.socket() as sock:
    sock.bind(('127.0.0.1', 0))
    port = sock.getsockname()[1]
origin = f'http://127.0.0.1:{port}'
server = subprocess.Popen(['node', 'scripts/dev-server.mjs', '--preview'], cwd=repo,
    env=dict(os.environ, PORT=str(port), SUPABASE_URL='https://chsilowzrtumbcofspwv.supabase.co',
             SUPABASE_ANON_KEY='sb_publishable_isolated_office_recovery_fixture'),
    stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
try:
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    for attempt in range(100):
        try:
            with opener.open(origin, timeout=1) as response:
                assert 'moderno_pruebas_chsilowzrtumbcofspwv' in response.read().decode()
            break
        except OSError:
            time.sleep(.05)
    else:
        raise AssertionError('No se pudo abrir Moderno Prueba')

    with TemporaryDirectory(prefix='moderno-oficina-navegacion-') as profile, sync_playwright() as playwright:
        context, page = open_page(playwright.chromium, profile, origin)
        page.evaluate(fixture)
        page.evaluate("""() => {
          const doc={brand:'cm',client:'Cliente ficticio',clientIdx:0,date:'2026-09-10',lines:[{name:'Línea de prueba',qty:1,price:100}],sub:100,total:121,iva:{on:true,pct:21}};
          state.invoices=[{...doc,ref:'FC-0020',status:'emitida'}];
          state.quotes=[{...doc,ref:'PS-0020',status:'pend'}];
          go('informes');
        }""")
        search = page.get_by_role('searchbox', name='Buscar en Finanzas', exact=True)
        search.press_sequentially('FC-0020')
        expect(search).to_have_value('FC-0020')
        expect(page.get_by_text('FC-0020', exact=True)).to_be_visible()
        page.evaluate('render()')
        expect(search).to_have_value('FC-0020')
        page.locator('[data-finance-view="facturas"]').click()
        expect(search).to_have_value('')
        page.evaluate("state.financeSearch='búsqueda de prueba'; persistNow({sync:false})")
        assert page.evaluate("!Object.hasOwn(JSON.parse(localStorage.getItem(LS_KEY)).state,'financeSearch')")
        page.evaluate("""() => {
          const legacy=JSON.parse(localStorage.getItem(LS_KEY));
          legacy.state.financeSearch='Consulta de una sesión anterior';
          legacy.state.agQ='Contacto de otra visita';
          localStorage.setItem(LS_KEY,JSON.stringify(legacy));
          persistNow=()=>{};
        }""")
        # A true browser restart is exercised below. This navigation checks older saved searches.
        page.reload(wait_until='networkidle')
        allow_fixture_menu(page)
        expect(page.get_by_role('searchbox', name='Buscar en Finanzas', exact=True)).to_have_value('')
        page.evaluate("state.agQ='Buscar cliente'; go('agenda'); go('informes'); go('agenda');")
        assert page.evaluate("!state.agQ")

        for kind, view, text in [('factura', 'facturas', 'Condición de factura recuperable'),
                                 ('presupuesto', 'presupuestos', 'Condición de presupuesto recuperable')]:
            page.evaluate('kind => loadDoc(0, kind)', kind)
            editor = page.locator('[data-document-editor]')
            expect(editor).to_be_visible()
            notes = editor.get_by_role('textbox', name='Leyenda', exact=True)
            notes.fill(text)
            page.wait_for_function("text => JSON.parse(localStorage.getItem(LS_KEY)).state.draft?.legend===text", arg=text)
            context.close()

            context, page = open_page(playwright.chromium, profile, origin, f'es/{view}')
            allow_fixture_menu(page)
            expect(page.locator('[data-document-editor]')).to_have_count(0)
            close_link = page.locator(f'[data-finance-view="{view}"]')
            close_link.click()
            expect(page.locator('[data-document-editor]')).to_have_count(0)
            page.get_by_role('button', name='Recuperar borrador local', exact=True).click()
            editor = page.locator('[data-document-editor]')
            expect(editor.get_by_role('textbox', name='Leyenda', exact=True)).to_have_value(text)
            original = 'state.invoices[0]' if kind == 'factura' else 'state.quotes[0]'
            assert page.evaluate(f'!{original}.legend')
            page.evaluate(f"openFinanceListing('{view}')")
            expect(editor).to_have_count(0)

        context.close()
        print('PASS: búsquedas activas, cambios de sección y recuperación explícita de factura y presupuesto al reabrir el navegador')
finally:
    server.terminate()
    server.wait(timeout=5)
