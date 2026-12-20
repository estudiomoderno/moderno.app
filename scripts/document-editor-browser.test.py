"""Editor and A4 output in Chromium with fictitious records and no network writes."""
import ast
import os
import re
import shutil
import socket
import subprocess
import tempfile
import time
import urllib.request
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


expect.set_options(timeout=25000)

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
    {name:'Nota de alcance',desc:'Texto de la nota',qty:0,price:0,unit:'m2',cost:739,cap:'Instalaciones'},
    {name:'Sin cargo',qty:2,price:0,unit:'ud',cap:'Instalaciones'},
    {name:'Medición pendiente',qty:0,price:12,unit:'ud',cap:'Instalaciones'},
    ...Array.from({length:31},(_,i)=>({name:'Partida '+i,qty:1,price:20,unit:'ud',cap:'Instalaciones',desc:'Detalle de instalación'})),
  ];
  const quote={ref:'PS-0020',brand,client:'Cliente Ficticio',clientIdx:0,projectId:project.id,
    lines,capSummary:true,iva:{on:true,pct:21},irpf:{on:true,pct:15},disc:{on:true,pct:10},
    legend:'Condiciones A & B',date:'2026-11-09',validUntil:'2026-12-31',status:'acc',paymentIban:'IBAN-FICTICIO'};
  const amounts=documentAmounts(quote);quote.sub=amounts.sub;quote.total=amounts.total;
  state.quotes=[quote];
  state.qView=null;state.fView=null;state.draft=null;
  window.print=()=>{window.fixturePrintCount=document.querySelectorAll('#printZone .document-pdf-print-page').length};
  const objectUrl=URL.createObjectURL.bind(URL);
  URL.createObjectURL=blob=>{
    const url=objectUrl(blob);
    if(blob.type==='application/pdf')window.fixturePdf={blob,url};
    return url;
  };
  Object.defineProperties(navigator,{
    canShare:{configurable:true,value:({files})=>files?.[0]?.type==='application/pdf'},
    share:{configurable:true,value:async({files})=>{window.fixtureSharedFile=files[0]}}
  });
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
        browser_name = os.getenv('MODERNO_PDF_TEST_BROWSER', 'chromium')
        executable = os.getenv('MODERNO_PDF_TEST_EXECUTABLE') or shutil.which('chromium')
        browser = playwright.chromium.launch(executable_path=executable, args=['--no-sandbox'])
        for width, height in ((1440, 1000), (820, 900), (390, 844), (320, 568)):
            page = browser.new_page(viewport={'width': width, 'height': height}, reduced_motion='reduce',
                                    has_touch=width <= 820, is_mobile=width <= 430, accept_downloads=True)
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
            legend = editor.get_by_role('textbox', name='Leyenda', exact=True)
            legend.fill('Condiciones A & B · cambio sin guardar')
            before = page.evaluate('JSON.stringify([state.quotes,state.invoices,state.entries,state.quoteCounter,state.invCounter,draftComparable(state.draft)])')
            preview = page.locator('.document-pdf-viewer')
            pages = preview.locator('.pdf-sheet')
            first = pages.first.locator('.pdf-text-layer')
            actions = preview.get_by_role('button', name='Acciones PDF')
            close = preview.get_by_role('button', name='Cerrar visor PDF')
            select = editor.get_by_role('combobox', name='Plantilla PDF')
            trigger = editor.get_by_role('button', name='Vista previa', exact=True)
            viewport = preview.locator('.pdf-scroll [data-slot="scroll-area-viewport"]')

            page.evaluate("""() => {
              window.fixtureOldPreview = false;
              window.fixtureOverlappingViewers = false;
              new MutationObserver(records => {
                if (document.querySelectorAll('[data-document-pdf-viewer]').length > 1) window.fixtureOverlappingViewers = true;
                for (const record of records) for (const node of record.addedNodes) {
                  if (node instanceof Element && (node.matches('.document-preview') || node.querySelector('.document-preview')))
                    window.fixtureOldPreview = true;
                }
              }).observe(document.body,{subtree:true,childList:true});
            }""")

            def assert_single_viewer():
                expect(preview).to_have_count(1)
                expect(page.locator('[data-document-pdf-viewer]')).to_have_count(1)
                expect(page.locator('.overlay.open')).to_have_count(0)
                expect(preview.locator('[role="combobox"]')).to_have_count(0)
                expect(preview.get_by_role('button', name=re.compile('Guardar|Cerrar vista previa'))).to_have_count(0)
                expect(preview.get_by_role('heading')).to_have_count(1)
                assert page.evaluate('!fixtureOldPreview&&!fixtureOverlappingViewers')

            def download():
                actions.click()
                expect(page.get_by_role('menuitem', name='Descargar PDF', exact=True)).to_have_count(1)
                with page.expect_download() as downloaded:
                    page.get_by_role('menuitem', name='Descargar PDF').click()
                value = downloaded.value
                with tempfile.TemporaryDirectory() as folder:
                    output = Path(folder) / value.suggested_filename
                    value.save_as(output)
                    raw = output.read_bytes()
                    assert raw.startswith(b'%PDF')
                    extracted = subprocess.check_output(['pdftotext', '-layout', str(output), '-']).decode()
                    return raw, extracted

            def pdf_asset():
                return bytes(page.evaluate('async () => [...new Uint8Array(await window.fixturePdf.blob.arrayBuffer())]'))

            def choose(name):
                if select.inner_text().strip() != name:
                    select.click()
                    page.get_by_role('option', name=name, exact=True).click()
                    expect(select).to_have_text(name)

            expect(select).to_have_text('Minimalista')
            if width == 1440:
                page.evaluate("""() => {
                  const ready = new Promise(resolve => {
                    window.fixtureResumePdf = () => { delete document.fonts.ready; resolve(); };
                  });
                  Object.defineProperty(document.fonts, 'ready', { configurable: true, value: ready });
                  const render=ModernoDocumentPdf.render;
                  ModernoDocumentPdf.render=(...args)=>{
                    ModernoDocumentPdf.render=render;
                    throw Error('Fixture: no se pudo generar el PDF');
                  };
                }""")
            trigger.click()
            assert_single_viewer()
            if width == 1440:
                expect(preview.get_by_role('status')).to_have_text('Generando PDF…')
                expect(actions).to_be_disabled()
                page.evaluate("ModernoDocumentEditor.openPreview('presupuesto')")
                assert_single_viewer()
                page.evaluate('fixtureResumePdf()')
                expect(preview.get_by_role('status')).to_have_text('No se pudo preparar el PDF.')
                preview.get_by_role('button', name='Reintentar').click()
                expect(preview.get_by_role('button', name='Reintentar')).to_have_count(0)
                assert_single_viewer()
            expect(first).to_contain_text('Presupuesto')
            expect(preview.get_by_role('heading', name='Presupuesto PS-0020')).to_be_visible()
            assert preview.evaluate('node=>node.scrollWidth<=node.clientWidth+1&&node.scrollHeight<=node.clientHeight+1')
            assert viewport.evaluate('node=>node.scrollWidth<=node.clientWidth+2')
            expected_pages = pages.count()
            assert expected_pages > 2
            nav = preview.get_by_role('group', name='Navegación')
            expect(nav).to_contain_text('1 / '+str(expected_pages))
            preview.get_by_role('button', name='Página siguiente').click()
            expect(nav).to_contain_text('2 / '+str(expected_pages))
            preview.get_by_role('button', name='Página anterior').click()
            expect(nav).to_contain_text('1 / '+str(expected_pages))
            fit_width = pages.first.evaluate('node=>node.clientWidth')
            preview.get_by_role('button', name='Acercar').click()
            assert pages.first.evaluate('node=>node.clientWidth') > fit_width
            preview.get_by_role('button', name='Ajustar a página').click()
            assert pages.first.evaluate('node=>node.clientHeight') <= viewport.evaluate('node=>node.clientHeight')
            preview.get_by_role('button', name='Ajustar al ancho').click()
            expect(preview.get_by_role('button', name='Ajustar al ancho')).to_have_attribute('aria-pressed','true')
            thumbs = preview.get_by_role('button', name='Miniaturas')
            if width < 860:
                thumbs.click()
            preview.get_by_role('button', name='Ir a la página 3').click()
            expect(nav).to_contain_text('3 / '+str(expected_pages))
            thumbs.click()
            expect(preview.get_by_role('complementary', name='Miniaturas de páginas')).to_have_count(0)
            preview.get_by_role('button', name='Buscar texto').click()
            search = preview.get_by_role('textbox', name='Buscar en el PDF')
            search.fill('detalle099')
            expect(preview.get_by_role('search')).to_contain_text('1 / 1')
            expect(preview.locator('.pdf-search-match').first).to_contain_text('Detalle099')
            preview.get_by_role('button', name='Cerrar búsqueda').click()
            page.evaluate("document.body.classList.add('dark')")
            expect(page.locator('[data-document-pdf-viewer]')).to_have_class(re.compile('dark'))
            page.evaluate("document.body.classList.remove('dark')")

            for name in ('Minimalista', 'Elegante', 'Profesional', 'Creativa') if width == 1440 else ('Creativa',):
                close.click()
                expect(preview).to_have_count(0)
                expect(legend).to_have_value('Condiciones A & B · cambio sin guardar')
                choose(name)
                trigger.click()
                assert_single_viewer()
                expect(first).to_contain_text('Presupuesto')
                raw, text = download()
                assert 'Texto de la nota' in text
                note = next(line for line in text.splitlines() if 'Nota de alcance' in line)
                assert note.strip() == 'Nota de alcance', note
                assert '0,00' in next(line for line in text.splitlines() if 'Sin cargo' in line)
                assert '12,00' in next(line for line in text.splitlines() if 'Medición pendiente' in line)
                assert raw == pdf_asset()
                assert all(text.count(f'Detalle{i:03d}') == 1 for i in range(100))
                assert 'Línea oculta privada' not in text and 'Proveedor privado' not in text and '70,00 €' not in text
                assert all(word in text for word in ('IBAN-FICTICIO', 'Estudio de pruebas S.L.', 'B00000000',
                                                     'Cliente Ficticio S.L.', 'Condiciones A & B', 'Proyecto ficticio',
                                                     '31/12/2026', '782,28'))
                assert text.count('Generado con Moderno.app') == pages.count()
            actions.click()
            page.get_by_role('menuitem', name='Compartir PDF').click()
            assert page.evaluate('window.fixtureSharedFile===window.fixturePdf.blob')
            if width == 1440:
                actions.click()
                page.get_by_role('menuitem', name='Imprimir documento').click()
                page.wait_for_function('(total) => window.fixturePrintCount===total', arg=pages.count())
                expect(page.locator('#printZone .document-pdf-print-page')).to_have_count(0)
                assert pdf_asset() == raw
                fullscreen = preview.get_by_role('button', name='Pantalla completa', exact=True)
                if fullscreen.count():
                    fullscreen.click()
                    expect(preview.get_by_role('button', name='Salir de pantalla completa')).to_be_visible()
                    preview.get_by_role('button', name='Salir de pantalla completa').click()
            close.click()
            expect(preview).to_have_count(0)
            expect(trigger).to_be_focused()
            expect(legend).to_have_value('Condiciones A & B · cambio sin guardar')
            expect(select).to_have_text('Creativa')
            assert page.evaluate('JSON.stringify([state.quotes,state.invoices,state.entries,state.quoteCounter,state.invCounter,draftComparable(state.draft)])') == before
            editor.get_by_role('button', name='Guardar borrador').click()
            editor.get_by_role('button', name='Guardar borrador').click()
            assert page.evaluate('state.borradores.length===1&&state.quoteCounter===20&&state.invCounter===8')
            editor.get_by_role('button', name='Volver a Presupuestos').click()

            if width == 1440:
                quote_action('Vista previa del presupuesto')
                assert_single_viewer()
                expect(preview.get_by_role('status')).to_contain_text('área imprimible')
                expect(first).to_contain_text('PS-0020')
                _, previous = download()
                assert all(previous.count(f'Detalle{i:03d}') == 1 for i in range(100))
                assert '782,28' in previous and 'Proveedor privado' not in previous and 'Línea oculta privada' not in previous
                close.click()
                page.evaluate('''() => {
                  const original=state.quotes[0];
                  const short={...original,ref:'PS-ANTERIOR',capSummary:false,lines:[{...original.lines[0],desc:'Descripción breve'}]};
                  state.quotes.push(short);
                  openSavedDocument('presupuesto',short);
                }''')
                assert_single_viewer()
                expect(first).to_contain_text('PS-ANTERIOR')
                _, previous = download()
                assert 'Descripción breve' in previous
                close.click()
                page.evaluate("state.quotes=state.quotes.filter(quote=>quote.ref!=='PS-ANTERIOR')")
                quote_action('Convertir en factura')
                expect(editor.get_by_role('heading', name='Nueva factura')).to_be_visible()
                expect(editor.get_by_role('button', name='Vencimiento del cobro', exact=True)).to_be_visible()
                editor.get_by_role('button', name='+30 días').click()
                assert page.evaluate('!!state.draft.due&&state.invCounter===8&&state.quoteCounter===20')
                stale_draft = page.evaluate('JSON.stringify(state.draft)')
                choose('Profesional')
                trigger.click()
                assert_single_viewer()
                expect(first).to_contain_text('Factura')
                _, invoice = download()
                assert '0,00' in next(line for line in invoice.splitlines() if 'Nota de alcance' in line)
                assert 'Vencimiento' in invoice and '782,28' in invoice
                assert invoice and pdf_asset().startswith(b'%PDF')
                close.click()
                expect(preview).to_have_count(0)
                expect(select).to_have_text('Profesional')
                assert page.evaluate('state.invoices.length === 0 && state.invCounter === 8')
                editor.get_by_role('button', name='Guardar', exact=True).click()
                expect(editor).to_have_count(0)
                page.evaluate('openSavedDocument("factura",state.invoices[0])')
                assert_single_viewer()
                expect(first).to_contain_text('Factura')
                close.click()
                assert page.evaluate('state.invoices.length===1&&state.invoices[0].sourceQuoteRef==="PS-0020"&&state.invCounter===9&&state.quoteCounter===20&&state.entries.length===1')
                page.evaluate('(saved)=>{state.draft=JSON.parse(saved);state.draft.num=10;saveDoc()}', stale_draft)
                assert page.evaluate('state.invoices.length===1&&state.invCounter===9&&state.entries.length===1')
                page.evaluate('state.draft=null;go("presupuestos")')
                expect(page.get_by_text('Convertido en Factura', exact=True)).to_be_visible()

                role = page.evaluate('_accessRole')
                page.evaluate("_accessRole='cliente';openSavedDocument('factura',state.invoices[0])")
                expect(preview).to_have_count(0)
                page.evaluate('(role)=>_accessRole=role', role)

                for total in (1, 5, 20):
                    page.evaluate('''async total => {
                      const makeModel = count => ({
                        kind: 'Presupuesto', reference: 'PRUEBA-' + total, brand: 'Estudio ficticio',
                        issuer: {name:'Estudio ficticio',details:[]}, recipient:{name:'Cliente de pruebas',details:[]},
                        dates:[], chapters:[{heading:true,label:'Trabajos',subtotal:'100,00 €',
                          items:Array.from({length:count}, (_, index)=>({name:'Partida '+(index+1),
                            detail:'Descripción de la partida. Medición y comprobación de remates.',
                            price:'100,00 €',quantity:'1 ud',total:'100,00 €'}))
                        }],
                        summary:[{label:'Total estimado',amount:'100,00 €'}], legend:'Condiciones de prueba'
                      });
                      const render = count => ModernoDocumentPdf.render(makeModel(count), 'minimalista');
                      let low=1,high=40*total,pages;
                      while(low<=high){
                        const middle=Math.floor((low+high)/2);
                        pages=render(middle);
                        if(pages.children.length===total)break;
                        if(pages.children.length<total)low=middle+1;
                        else high=middle-1;
                      }
                      if(pages?.children.length!==total)throw Error('No se pudo preparar la muestra');
                      const writer=await import('/brand/document-pdf/writer.js?v=20261201');
                      const blob=await writer.makeDocumentPdf([...pages.children], 'Presupuesto de prueba', ()=>{}, ()=>true);
                      const url=await new Promise(resolve=>{
                        const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.readAsDataURL(blob);
                      });
                      window.fixtureAttachment = {name:'PRUEBA-'+total+'.pdf',type:'application/pdf',data:url};
                      state.entries.push({id:9900+total,kind:'out',amount:100,file:fixtureAttachment,brand:'cm'});
                      await gastoFile(9900+total);
                    }''', total)
                    expect(nav).to_contain_text('1 / '+str(total))
                    expect(pages).to_have_count(total)
                    expect(first).to_contain_text('PRUEBA-'+str(total))
                    assert_single_viewer()
                    assert preview.get_by_role('button', name='Ajustar a página').count()
                    if total > 1:
                        preview.get_by_role('button', name='Ajustar a página').click()
                        preview.get_by_role('button', name='Ir a la página '+str(total)).click()
                        expect(nav).to_contain_text(f'{total} / {total}')
                        expect(pages.last.locator('.pdf-text-layer')).to_contain_text('Condiciones de prueba')
                    raw, extracted = download()
                    assert raw == pdf_asset() and extracted.count('Generado con Moderno.app') == total
                    actions.click()
                    expect(page.get_by_role('menuitem', name='Quitar archivo')).to_be_visible()
                    page.keyboard.press('Escape')
                    close.click()
                    expect(preview).to_have_count(0)
                    page.evaluate('(id)=>{state.entries=state.entries.filter(entry=>entry.id!==id)}',9900+total)
                    print(f'{browser_name} PASS: presupuesto A4 de {total} páginas', flush=True)
            if width != 1440:
                quote_action('Convertir en factura')
                expect(editor.get_by_role('heading', name='Nueva factura')).to_be_visible()
                expect(select).to_have_text('Minimalista')
                choose('Elegante')
                trigger.click()
                assert_single_viewer()
                expect(first).to_contain_text('Factura')
                raw, text = download()
                assert raw == pdf_asset() and 'Factura' in text
                close.click()
                expect(trigger).to_be_focused()
                expect(select).to_have_text('Elegante')
                assert page.evaluate('state.invoices.length === 0 && state.invCounter === 8')
            assert not errors, errors
            assert not writes, writes
            print(f'{browser_name} {width}px PASS: PDF A4, navegación, búsqueda, zoom, descargas y privacidad', flush=True)
            page.close()
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=5)
