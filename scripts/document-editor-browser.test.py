"""Editor and A4 output in Chromium with fictitious records and no network writes."""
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
document_setup = """() => {
  const brand='cm', project=state.projects[0];
  Object.assign(state.emitter,{name:'Estudio de pruebas S.L.',addr:'Calle Demo 5',city:'Jaén',nif:'B00000000',phone:'600000000'});
  state.logos[brand]='/brand/moderno_app_simbolo_negro.svg';
  state.account.taxName='IVA';state.account.vat=21;state.irpf=true;
  state.clients=[{name:'Cliente Ficticio',fiscal:'Cliente Ficticio S.L.',brand,type:'Cliente',addr:'Paseo Prueba 1',nif:'X0000000',city:'Granada'}];
  state.brandFilter=brand;
  state.invoices=[];state.entries=[];state.invCounter=8;state.quoteCounter=20;state.borradores=[];
  const description=Array.from({length:100},(_,i)=>'Detalle'+String(i).padStart(3,'0')+' acabado y comprobación del soporte.').join('\u005cn');
  const lines=[
    {name:'Demolición controlada',qty:2,price:100,cost:70,provider:'Proveedor privado',cap:'Demolición',desc:description},
    {name:'Línea oculta privada',qty:10,price:800,cap:'Oculto',hidden:true},
    ...Array.from({length:31},(_,i)=>({name:'Partida '+i,qty:1,price:20,unit:'ud',cap:'Instalaciones',desc:'Detalle de instalación'})),
  ];
  const quote={ref:'PS-0020',brand,client:'Cliente Ficticio',clientIdx:0,projectId:project.id,
    lines,capSummary:true,iva:{on:true,pct:21},irpf:{on:true,pct:15},disc:{on:true,pct:10},
    legend:'Condiciones A & B',date:'2026-11-09',validUntil:'2026-12-31',status:'acc',paymentIban:'IBAN-FICTICIO'};
  const amounts=documentAmounts(quote);quote.sub=amounts.sub;quote.total=amounts.total;
  state.quotes=[quote];
  state.qView=null;state.fView=null;state.draft=null;
  window.print=()=>{window.fixturePrintMarkup=document.querySelector('#printZone').innerHTML};
  go('presupuestos');
}"""

with socket.socket() as sock:
    sock.bind(('127.0.0.1', 0))
    port = sock.getsockname()[1]
origin = f'http://127.0.0.1:{port}'
server = subprocess.Popen(['node', 'scripts/dev-server.mjs'], cwd=repo, stdout=subprocess.DEVNULL,
                          stderr=subprocess.DEVNULL, env=dict(os.environ, PORT=str(port),
                          SUPABASE_URL='https://document-editor-fixture.supabase.co',
                          SUPABASE_ANON_KEY='sb_publishable_offline_fixture_contacts_01'))

try:
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    for _ in range(100):
        try:
            with opener.open(origin, timeout=1) as response:
                assert 'moderno_pruebas_document-editor-fixture' in response.read().decode()
            break
        except OSError:
            time.sleep(.05)
    else:
        raise AssertionError('Official isolated server unavailable')

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=shutil.which('chromium'), args=['--no-sandbox'])
        for width, height in ((1440, 1000), (820, 900), (390, 844), (320, 568)):
            page = browser.new_page(viewport={'width': width, 'height': height}, reduced_motion='reduce')
            page.set_default_timeout(25000)
            errors = []
            writes = []
            page.on('pageerror', lambda error: errors.append(str(error)))
            page.on('console', lambda message: errors.append(message.text) if
                    'Perfil ReUI no disponible' in message.text or
                    message.type == 'error' and ('Failed to load resource' not in message.text or
                                                   message.location['url'].startswith(origin)) else None)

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
            page.evaluate(fixture_setup)
            page.evaluate(document_setup)
            def quote_action(label):
                page.get_by_role('button', name='Opciones de PS-0020', exact=True).click()
                page.get_by_role('menuitem', name=label, exact=True).click()

            quote_action('Editar el presupuesto')
            editor = page.locator('.finance-document-editor')
            expect(editor.get_by_role('heading', name='Editando PS-0020')).to_be_visible()
            expect(editor.get_by_role('button', name='Válido hasta', exact=True)).to_be_visible()
            expect(editor.get_by_role('combobox', name='Cliente', exact=True)).to_have_value('Cliente Ficticio')
            expect(editor.locator('[data-document-totals]')).to_contain_text('782,28')
            quantity = editor.get_by_role('spinbutton', name='Cantidad de Demolición controlada')
            quantity.fill('3')
            expect(editor.locator('[data-document-totals]')).to_contain_text('877,68')
            quantity.fill('2')
            expect(editor.locator('[data-document-totals]')).to_contain_text('782,28')
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
            assert editor.locator('.document-editor-host').evaluate("""host=>{
                const toolbar=host.shadowRoot.querySelector('.document-form-toolbar');
                return toolbar.scrollWidth<=toolbar.clientWidth+1;
            }""")
            light = editor.locator('[data-slot=card]').evaluate('node=>getComputedStyle(node).backgroundColor')
            page.evaluate("document.body.classList.add('dark')")
            expect(editor.locator('.document-editor-host')).to_have_class(re.compile('dark'))
            assert editor.locator('[data-slot=card]').evaluate('node=>getComputedStyle(node).backgroundColor') != light
            page.evaluate("document.body.classList.remove('dark')")
            before = page.evaluate('JSON.stringify([state.quotes,state.invoices,state.entries,state.quoteCounter,state.invCounter,draftComparable(state.draft)])')
            editor.get_by_role('button', name='Vista previa', exact=True).click()
            preview = page.locator('.document-preview')
            pages = preview.locator('.document-pdf-page')
            expect(pages.first).to_be_visible()
            page.keyboard.press('Tab')
            expect(preview.get_by_role('combobox', name='Diseño PDF')).to_be_focused()
            templates = [('minimalista','Minimalista'),('elegante','Elegante'),('profesional','Profesional'),('creativa','Creativa')]
            if width != 1440:
                templates = [templates[-1]]
            for key, name in templates:
                select = preview.get_by_role('combobox', name='Diseño PDF')
                select.click()
                page.get_by_role('option', name=name, exact=True).click()
                expect(pages.first).to_have_class(re.compile('document-pdf-' + key))
                expect(preview.get_by_role('button', name='Descargar PDF')).to_be_enabled()
                assert pages.count() >= 3
                assert preview.locator(".document-pdf-line.is-continuation").count() >= 1
                text = preview.locator('.document-preview-pages').inner_text()
                assert all(text.count(f'Detalle{i:03d}') == 1 for i in range(100))
                assert 'Línea oculta privada' not in text and 'Proveedor privado' not in text
                assert 'IBAN-FICTICIO' in text and 'Estudio de pruebas S.L.' in text and 'B00000000' in text
                assert 'Cliente Ficticio S.L.' in text and 'Condiciones A & B' in text
                assert '31/12/2026' in text and '782,28' in text
                assert pages.evaluate_all('''sheets=>sheets.every((sheet,index)=>{
                  const body=sheet.querySelector('.document-pdf-body'), footer=sheet.querySelector('.document-pdf-footer');
                  return body.lastElementChild.getBoundingClientRect().bottom<=body.getBoundingClientRect().bottom+1
                    && footer.textContent.endsWith('Página '+(index+1)+' de '+sheets.length);
                })''')
                assert preview.locator('.document-preview-scroll').evaluate('node=>node.scrollWidth<=node.clientWidth+2')
                original = pages.evaluate_all("sheets=>sheets.map(sheet=>sheet.innerHTML)")
                preview.get_by_role('button', name='Descargar PDF').click()
                page.wait_for_function('window.fixturePrintMarkup?.includes("document-pdf-' + key + '")')
                assert page.locator('#printZone .document-pdf-page').evaluate_all("sheets=>sheets.map(sheet=>sheet.innerHTML)") == original
                if width == 1440:
                    pdf = page.pdf(prefer_css_page_size=True, print_background=True)
                    assert len(re.findall(rb'/Type\s*/Page\b', pdf)) == len(original)
            preview.get_by_role('button', name='Cerrar vista previa').click()
            assert page.evaluate('JSON.stringify([state.quotes,state.invoices,state.entries,state.quoteCounter,state.invCounter,draftComparable(state.draft)])') == before
            editor.get_by_role('button', name='Guardar borrador').click()
            editor.get_by_role('button', name='Guardar borrador').click()
            assert page.evaluate('state.borradores.length===1&&state.quoteCounter===20&&state.invCounter===8')
            editor.get_by_role('button', name='Volver a Presupuestos').click()

            if width == 1440:
                quote_action('Vista previa del presupuesto')
                expect(preview.get_by_role('combobox', name='Diseño PDF')).to_have_text('Diseño anterior')
                expect(preview.locator('.pdf-page').first).to_be_visible()
                preview.get_by_role('button', name='Cerrar vista previa').click()
                quote_action('Convertir en factura')
                expect(editor.get_by_role('heading', name='Nueva factura')).to_be_visible()
                expect(editor.get_by_role('button', name='Vencimiento del cobro', exact=True)).to_be_visible()
                editor.get_by_role('button', name='+30 días').click()
                assert page.evaluate('!!state.draft.due&&state.invCounter===8&&state.quoteCounter===20')
                stale_draft = page.evaluate('JSON.stringify(state.draft)')
                editor.get_by_role('button', name='Vista previa', exact=True).click()
                preview.get_by_role('combobox', name='Diseño PDF').click()
                page.get_by_role('option', name='Profesional', exact=True).click()
                expect(pages.first).to_have_class(re.compile('document-pdf-profesional'))
                expect(pages.first.locator('h1')).to_have_text('Factura')
                expect(pages.first).to_contain_text('Vencimiento')
                expect(preview.locator('.document-preview-pages')).to_contain_text('782,28')
                preview.get_by_role('button', name='Guardar factura', exact=True).click()
                expect(editor).to_have_count(0)
                page.evaluate('openSavedDocument("factura",state.invoices[0])')
                expect(preview.get_by_role('combobox', name='Diseño PDF')).to_have_text('Profesional')
                expect(pages.first).to_be_visible()
                preview.get_by_role('button', name='Cerrar vista previa').click()
                assert page.evaluate('state.invoices.length===1&&state.invoices[0].sourceQuoteRef==="PS-0020"&&state.invCounter===9&&state.quoteCounter===20&&state.entries.length===1')
                page.evaluate('(saved)=>{state.draft=JSON.parse(saved);state.draft.num=10;saveDoc()}', stale_draft)
                assert page.evaluate('state.invoices.length===1&&state.invCounter===9&&state.entries.length===1')
                page.evaluate('state.draft=null;go("presupuestos")')
                expect(page.get_by_text('Convertido en Factura', exact=True)).to_be_visible()
            assert not errors, errors
            assert not writes, writes
            print(f'{width}px PASS: form-3, documento A4, totales, capítulos y exportación sin escrituras externas', flush=True)
            page.close()
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=5)
