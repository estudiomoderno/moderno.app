"""Project finance and internal chat with fictional data and no external writes."""
import ast
import os
from pathlib import Path
import shutil
import socket
import subprocess
import time
import urllib.request

from playwright.sync_api import expect, sync_playwright

expect.set_options(timeout=12000)

repo = Path(__file__).resolve().parents[1]
screenshots = os.environ.get('MODERNO_FINANCE_SCREENSHOTS')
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
    ESTUDIO_ID='fixture-finance-chat';
    const p=state.projects[0];
    const other={...p,id:9002,num:'PR-9002',name:'Otro proyecto ficticio',chat:[],internalChat:[]};
    state.projects.push(other);
    p.total=2500;p.payPlan=[{id:31,concept:'Hito facturado ficticio',amount:1000,due:'2026-01-08',invRef:'FV-1'}];
    p.chat=[{who:'Equipo de pruebas',txt:'Conversación anterior',when:'10:00'}];
    p.internalChat=[{id:'00000000-0000-4000-8000-000000000001',authorId:'other',who:'Otro miembro',ts:Date.now()-4000,txt:'Hola desde el proyecto',files:[]}];
    state.invoices=[{ref:'FV-1',brand:'cm',projectId:9001,date:'07/01/2026',total:1060,sub:1000,iva:{on:true,pct:21},irpf:{on:true,pct:15}}];
    state.entries=[
        {id:1,pid:9001,kind:'in',brand:'cm',concept:'Factura ficticia',link:'FV-1',date:'07/01/2026',amount:1210,base:1000,irpf:15,iva:210,status:'env',cobros:[{amount:200,date:'2026-01-08'}]},
        {id:2,pid:9001,kind:'out',brand:'cm',concept:'Gasto ficticio',date:'08/02/2026',amount:242,base:200,status:'pend'},
        {id:3,pid:9002,kind:'out',brand:'cm',concept:'Gasto de otro proyecto',date:'08/02/2026',amount:100,base:100,status:'pend'},
    ];
    _cloudLoadedStudy=ESTUDIO_ID;
    const uploads=new Map();
    sb.storage={from:()=>({
        upload:async(path,file)=>{ uploads.set(path,file);return {error:null}; },
        remove:async paths=>{paths.forEach(path=>uploads.delete(path));return {error:null};},
        getPublicUrl:path=>({data:{publicUrl:'https://chsilowzrtumbcofspwv.supabase.co/storage/v1/object/public/archivos/'+path}})
    })};
    fileResolveForView=async file=>location.origin+'/fixture-upload/'+file.url.split('/archivos/').at(-1);
    const network=window.fetch;
    window.fetch=(url,options)=>typeof url==='string'&&url.startsWith(location.origin+'/fixture-upload/')
      ? Promise.resolve(new Response(uploads.get(url.split('/fixture-upload/')[1])))
      : network(url,options);
    _cloudHash.proyectos=canon(state.projects);
    window.acknowledgeFixture=()=>{_cloudHash.proyectos=canon(state.projects);syncTag('ok');};
    cloudFlush=async()=>{};
    projTab('planos');
    render();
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
        raise AssertionError('No se pudo iniciar el entorno aislado')

    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or shutil.which('chromium'), args=['--no-sandbox'])
        for width in [1440, 768, 390]:
            page = browser.new_page(viewport={'width': width, 'height': 850}, accept_downloads=True, locale='es-ES', timezone_id='Europe/Madrid')
            page.set_default_timeout(12000)
            errors = []
            page.on('pageerror', lambda error: errors.append(str(error)))
            def route(request):
                url = request.request.url
                if url.startswith(origin + '/') and request.request.method == 'GET':
                    request.continue_()
                elif url == 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2':
                    request.fulfill(content_type='application/javascript', body='window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:null}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})}})};')
                else:
                    request.abort()
            page.route('**/*', route)
            page.goto(origin, wait_until='networkidle')
            page.wait_for_function('!!window.ModernoProjectStudio && !!window.ModernoProfileComponent?.mountProjectStudio')
            page.evaluate(fixture.replace("if(sb!==null)throw Error('Backend must be disabled');", ""))
            page.evaluate(profile)
            page.wait_for_function("""()=>{
                if (!document.querySelector('.studio-project-tools')) {
                    render();
                    ModernoProjectStudio.refresh();
                }
                return Boolean(document.querySelector('.studio-project-tools')?.shadowRoot?.querySelector('[role=tab]'));
            }""", polling=300)
            dock = page.locator('.studio-project-tools')
            assert not errors, errors
            expect(dock.get_by_role('tab')).to_have_count(9)
            get_tool = lambda name: dock.get_by_role('tab', name=name, exact=True)
            get_tool('Finanzas').click()
            frame = page.frame_locator('.project-finance-chat-frame:visible')
            expect(frame.get_by_role('heading', name='Finanzas del proyecto', exact=True)).to_have_count(1)
            expect(frame.get_by_text('Presupuesto del proyecto', exact=True)).to_be_visible()
            expect(frame.get_by_text('Factura ficticia', exact=True)).to_be_visible()
            expect(frame.get_by_text('Gasto de otro proyecto', exact=True)).to_have_count(0)
            expect(frame.get_by_text('Rentabilidad 80 %', exact=True)).to_be_visible()
            expect(frame.get_by_role('img', name='Movimientos mensuales · Todos los movimientos')).to_be_visible()
            movement_type = frame.get_by_role('combobox', name='Filtrar movimientos por tipo')
            movement_type.click()
            frame.get_by_role('option', name='Gastos', exact=True).click()
            frame.get_by_role('searchbox', name='Buscar movimientos').fill('Gasto ficticio')
            page.evaluate('render()')
            expect(frame.get_by_role('searchbox', name='Buscar movimientos')).to_have_value('Gasto ficticio')
            expect(frame.get_by_text('Factura ficticia', exact=True)).to_have_count(0)
            get_tool('Conversaciones').click()
            expect(frame.get_by_role('heading', name='Conversación general')).to_be_visible()
            draft = frame.get_by_role('textbox', name='Mensaje', exact=True)
            draft.fill('Borrador de navegación')
            get_tool('Finanzas').click()
            expect(frame.get_by_role('searchbox', name='Buscar movimientos')).to_have_value('')
            expect(movement_type).to_have_text('Gastos')
            get_tool('Conversaciones').click()
            expect(draft).to_have_value('Borrador de navegación')
            draft.fill('')
            get_tool('Finanzas').click()
            movement_type.click()
            frame.get_by_role('option', name='Todos los tipos', exact=True).click()
            with page.expect_download() as downloaded:
                frame.get_by_role('button', name='Exportar movimientos').click()
            assert 'Gasto ficticio' in downloaded.value.path().read_text()
            expect(frame.get_by_text('Facturado con impuestos', exact=True)).to_be_visible()
            if screenshots:
                Path(screenshots).mkdir(parents=True, exist_ok=True)
                page.screenshot(path=str(Path(screenshots) / f'finanzas-resumen-claro-{width}.png'))
            frame.get_by_role('button', name='Plan de pagos', exact=True).click()
            expect(frame.get_by_role('button', name='Añadir hito')).to_be_visible()
            expect(frame.get_by_text('Cobrado parcialmente', exact=True)).to_be_visible()
            if width == 1440:
                frame.get_by_role('button', name='Añadir hito', exact=True).click()
                change = frame.get_by_role('dialog', name='Añadir hito', exact=True)
                change.get_by_label('Concepto', exact=True).fill('Hito de instalación ficticio')
                change.get_by_label('Importe previsto sin IVA', exact=True).fill('450')
                change.get_by_role('button', name='Guardar hito').click()
                expect(frame.get_by_text('Hito de instalación ficticio', exact=True)).to_be_visible()
                frame.get_by_role('button', name='Acciones de Hito de instalación ficticio', exact=True).click()
                frame.get_by_role('menuitem', name='Editar hito', exact=True).click()
                change = frame.get_by_role('dialog', name='Editar hito', exact=True)
                change.get_by_label('Importe previsto sin IVA', exact=True).fill('460')
                change.get_by_role('button', name='Guardar hito').click()
                expect(frame.get_by_text(page.evaluate('fmt(460)'), exact=True)).to_be_visible()
                frame.get_by_role('button', name='Acciones de Hito facturado ficticio', exact=True).click()
                expect(frame.get_by_role('menuitem', name='Editar hito', exact=True)).to_have_count(0)
                frame.get_by_role('menuitem', name='Eliminar hito', exact=True).click()
                confirm = frame.get_by_role('alertdialog', name='Eliminar hito', exact=True)
                expect(confirm.get_by_text('La factura vinculada', exact=False)).to_be_visible()
                confirm.get_by_role('button', name='Eliminar hito', exact=True).click()
                expect(frame.get_by_text('Hito facturado ficticio', exact=True)).to_have_count(0)
                assert page.evaluate('state.invoices[0].ref === "FV-1" && state.entries[0].cobros.length===1')
            if screenshots:
                page.screenshot(path=str(Path(screenshots) / f'finanzas-plan-claro-{width}.png'))
            frame.get_by_role('button', name='Volver al resumen').click()
            expect(frame.get_by_text('Facturado con impuestos', exact=True)).to_be_visible()
            page.evaluate("document.body.classList.add('dark')")
            expect(frame.locator('html')).to_have_class('style-nova dark')
            if screenshots:
                page.screenshot(path=str(Path(screenshots) / f'finanzas-resumen-oscuro-{width}.png'))
                frame.get_by_role('button', name='Plan de pagos', exact=True).click()
                expect(frame.get_by_role('heading', name='Plan de pagos', exact=True)).to_be_visible()
                page.screenshot(path=str(Path(screenshots) / f'finanzas-plan-oscuro-{width}.png'))
                frame.get_by_role('button', name='Volver al resumen').click()
            if width == 1440:
                def open_movement(label, action):
                    frame.get_by_role('button', name=f'Opciones de {label}', exact=True).click()
                    frame.get_by_role('menuitem', name=action, exact=True).click()
                    return page.frame_locator('.project-settlement-frame')

                sheet = open_movement('FV-1', 'Registrar cobro parcial')
                expect(sheet.get_by_role('heading', name='Cobros de FV-1')).to_be_visible()
                expect(sheet.get_by_text('El importe exigible descuenta la retención del 15 %.')).to_be_visible()
                sheet.get_by_label('Importe', exact=True).fill('1000')
                sheet.get_by_role('combobox', name='Forma de pago').click()
                sheet.get_by_role('option', name='Transferencia', exact=True).click()
                expect(sheet.get_by_role('button', name='Registrar cobro', exact=True)).to_be_disabled()
                sheet.get_by_label('Importe', exact=True).fill('400')
                sheet.get_by_label('Justificante', exact=True).set_input_files({'name':'Justificante-ficticio.pdf','mimeType':'application/pdf','buffer':b'%PDF fixture finance'})
                if screenshots:
                    page.screenshot(path=str(Path(screenshots) / 'finanzas-cobro-oscuro-1440.png'))
                    page.evaluate("document.body.classList.remove('dark')")
                    expect(sheet.locator('html')).not_to_have_class('style-nova finance-settlement dark')
                    page.screenshot(path=str(Path(screenshots) / 'finanzas-cobro-claro-1440.png'))
                sheet.get_by_role('button', name='Registrar cobro', exact=True).evaluate('element=>{element.click();element.click()}')
                expect(sheet.get_by_role('button', name='Justificante', exact=True)).to_be_visible()
                assert page.evaluate('state.entries[0].cobros.length===2 && pendienteCobro(state.entries[0])===460')
                with page.expect_download() as downloaded:
                    sheet.get_by_role('button', name='Justificante', exact=True).click()
                assert downloaded.value.path().read_bytes() == b'%PDF fixture finance'
                assert page.evaluate("""()=>{const p=state.projects[0], records=ModernoProjectDrive.catalogue(p,ModernoProjectDrive.projectSources(p));return [...records.values()].some(record=>record.file.name==='Justificante-ficticio.pdf'&&record.groups.has('facturas'))}""")
                sheet.get_by_role('button', name='Cerrar', exact=True).click()
                sheet = open_movement('FV-1', 'Cobrar importe pendiente')
                expect(sheet.get_by_label('Importe', exact=True)).to_have_value('460.00')
                sheet.get_by_role('combobox', name='Forma de pago').click()
                sheet.get_by_role('option', name='Tarjeta', exact=True).click()
                sheet.get_by_role('button', name='Registrar cobro', exact=True).click()
                expect(sheet.get_by_role('button', name='Cerrar', exact=True)).to_be_visible()
                assert page.evaluate('state.entries[0].status==="cobr" && state.invoices[0].status==="pag"')
                sheet.get_by_role('button', name='Anular cobro', exact=True).first.click()
                confirm = sheet.get_by_role('alertdialog', name='Anular cobro', exact=True)
                confirm.get_by_label('Motivo', exact=True).fill('Corrección ficticia')
                confirm.get_by_role('button', name='Anular cobro', exact=True).click()
                expect(sheet.get_by_text('Anulado', exact=True)).to_be_visible()
                assert page.evaluate('state.entries[0].status==="env" && state.entries[0].cobros[2].annulmentReason==="Corrección ficticia" && pendienteCobro(state.entries[0])===460')
                sheet.get_by_role('button', name='Cerrar', exact=True).click()
                sheet = open_movement('Gasto ficticio', 'Registrar pago parcial')
                sheet.get_by_label('Importe', exact=True).fill('90')
                sheet.get_by_role('combobox', name='Forma de pago').click()
                sheet.get_by_role('option', name='Transferencia', exact=True).click()
                sheet.get_by_role('button', name='Registrar pago', exact=True).click()
                expect(sheet.get_by_role('button', name='Cerrar', exact=True)).to_be_visible()
                assert page.evaluate('ModernoProjectFinance.balance(state.entries[1]).pending===152')
                sheet.get_by_role('button', name='Cerrar', exact=True).click()
                page.evaluate("go('contabilidad');ModernoProjectFinanceChat.openSettlement(2,'full')")
                expect(sheet.get_by_label('Importe', exact=True)).to_have_value('152.00')
                sheet.get_by_role('combobox', name='Forma de pago').click()
                sheet.get_by_role('option', name='Transferencia', exact=True).click()
                sheet.get_by_role('button', name='Registrar pago', exact=True).click()
                expect(sheet.get_by_role('button', name='Cerrar', exact=True)).to_be_visible()
                assert page.evaluate('state.entries[1].status==="cobr" && state.entries[1].pagos.length===2 && state.entries[2].status==="pend"')
                sheet.get_by_role('button', name='Cerrar', exact=True).click()
                page.evaluate("go('proyecto',9001);projTab('fin')")
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')

            page.evaluate("""()=>{
                state.projects[0].internalChat.push({id:'00000000-0000-4000-8000-000000000003',authorId:'other',who:'Otro miembro',ts:Date.now(),txt:'Otro mensaje pendiente',files:[]});
                acknowledgeFixture();render();
            }""")
            expect(get_tool('Conversaciones')).to_have_attribute('aria-description', '1 sin leer')
            get_tool('Conversaciones').click()
            expect(frame.get_by_role('heading', name='Conversación general')).to_be_visible()
            expect(frame.get_by_text('Hola desde el proyecto')).to_be_visible()
            expect(frame.get_by_text('Conversación anterior')).to_be_visible()
            expect(get_tool('Conversaciones')).not_to_have_attribute('aria-description', '1 sin leer')
            composer = frame.get_by_role('textbox', name='Mensaje', exact=True)
            composer.fill('Mensaje nuevo ficticio')
            frame.locator('input[type=file]').set_input_files({'name': 'Acta.txt', 'mimeType': 'text/plain', 'buffer': b'Acta de prueba'})
            frame.get_by_role('button', name='Enviar mensaje').click()
            expect(frame.get_by_text('Mensaje nuevo ficticio')).to_be_visible()
            expect(frame.get_by_text('Pendiente de sincronizar')).to_be_visible()
            assert frame.locator('[data-align=end]').get_by_text('Mensaje nuevo ficticio').first.is_visible()
            page.evaluate('acknowledgeFixture()')
            expect(frame.get_by_text('Pendiente de sincronizar')).to_have_count(0)
            with page.expect_download() as downloaded:
                frame.get_by_role('button', name='Descargar Acta.txt').click()
            assert downloaded.value.path().read_bytes() == b'Acta de prueba'
            page.evaluate("""()=>{
                const copy=structuredClone(state.projects);
                copy[0].internalChat.push({id:'00000000-0000-4000-8000-000000000002',authorId:'other',who:'Otro miembro',ts:Date.now()+1000,txt:'Mensaje remoto ficticio',files:[]});
                absorbComments(state.projects,copy);
                acknowledgeFixture();render();
            }""")
            expect(frame.get_by_text('Mensaje remoto ficticio')).to_be_visible()
            page.evaluate("go('proyecto',9002);projTab('conversaciones')")
            expect(frame.get_by_text('Sin mensajes', exact=True)).to_be_visible()
            expect(frame.get_by_text('Mensaje nuevo ficticio')).to_have_count(0)
            page.evaluate("go('proyecto',9001);projTab('conversaciones')")
            expect(frame.get_by_text('Mensaje nuevo ficticio')).to_be_visible()
            page.evaluate("_accessRole='colaborador';state.myRole='colaborador';projTab('planos');render()")
            expect(get_tool('Conversaciones')).to_have_count(0)
            expect(get_tool('Finanzas')).to_have_count(0)
            assert not errors, errors
            page.close()
            print(f'{width}px PASS: Finanzas y Conversaciones con registros ficticios', flush=True)
        browser.close()
    print('Finanzas y Conversaciones verificadas a 1440, 768 y 390 píxeles con datos ficticios.')
finally:
    server.terminate()
    server.wait(timeout=5)
