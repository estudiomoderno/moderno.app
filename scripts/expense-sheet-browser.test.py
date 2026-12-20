"""Exercise the licensed expense sheet against fictional Moderno Prueba data."""
import ast
import os
from pathlib import Path
import shutil
import socket
import subprocess
import time
import urllib.request

from playwright.sync_api import expect, sync_playwright

repo = Path(__file__).resolve().parents[1]
output = os.environ.get('MODERNO_EXPENSE_SCREENSHOTS')
expense_image = (repo / 'app/brand/illustrations/nuevo-producto.webp').read_bytes()
expense_image_url = 'https://chsilowzrtumbcofspwv.supabase.co/fixture-foto-gasto.webp'
parsed = ast.parse((repo / 'scripts/shopping-loading-browser.test.py').read_text())
fixture = next(ast.literal_eval(node.value) for node in parsed.body if isinstance(node, ast.Assign)
               and any(isinstance(target, ast.Name) and target.id == 'fixture_setup' for target in node.targets))


def invoice_pdf():
    text = b'BT /F1 14 Tf 40 400 Td (Factura FC-554) Tj 0 -25 Td (Fecha 05/12/2026) Tj 0 -25 Td (IVA 21 %) Tj 0 -25 Td (Importe total 121.00 EUR) Tj ET'
    objects = [b'<< /Type /Catalog /Pages 2 0 R >>', b'<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
               b'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 400 500] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
               b'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
               b'<< /Length %d >>\nstream\n%s\nendstream' % (len(text), text)]
    pdf = b'%PDF-1.4\n'
    offsets = []
    for i, obj in enumerate(objects, 1):
        offsets.append(len(pdf))
        pdf += b'%d 0 obj\n%s\nendobj\n' % (i, obj)
    xref = len(pdf)
    pdf += b'xref\n0 6\n0000000000 65535 f \n' + b''.join(b'%010d 00000 n \n' % offset for offset in offsets)
    return pdf + b'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF' % xref


setup = """async () => {
    clearTimeout(_saveT);
    ESTUDIO_ID='fixture-expense-sheet';
    _cloudLoadedStudy=ESTUDIO_ID;
    state.entries=[];
    state.projects=state.projects.filter(p=>!p.tpl);
    BRAND.privateFixture={name:'Marca oculta ficticia',team:['nobody@example.invalid']};
    state.account.vat=21;state.irpf=true;state.account.irpf=15;
    state.clients.push({name:'Proveedor ficticio',type:'Proveedor',brand:'cm'});
    go('contabilidad');
    const pdfjsLib=await import('/brand/document-pdf/pdf.js');
    pdfjsLib.GlobalWorkerOptions.workerSrc='/brand/document-pdf/pdf.worker.js';
    window.pdfjsLib=pdfjsLib;
    window.qaExpenses={uploadPaths:[],saveCalls:0,failUpload:true,failSave:true,rows:{},storage:new Map()};
    const qa=qaExpenses;
    for(const [block,adapter] of Object.entries(CLOUD_BLOCKS)){
        const contenido=JSON.parse(canon(adapter.get()));
        qa.rows[block]={bloque:block,contenido,updated_at:'v0',rol:'admin'};
        _cloudHash[block]=canon(contenido);_cloudSeen[block]='v0';_cloudCount[block]=blockCount(contenido);
    }
    sb.storage={from:bucket=>{
        if(bucket!=='archivos')throw Error('Unexpected bucket '+bucket);
        return {
            async upload(path,file){
                if(!path.startsWith(ESTUDIO_ID+'/gastos/'))throw Error('Unexpected attachment scope');
                qa.uploadPaths.push(path);
                if(qa.storage.has(path))return {error:{statusCode:'409'}};
                qa.storage.set(path,file);
                return {error:qa.failUpload?{statusCode:'503'}:null};
            },
            getPublicUrl:path=>({data:{publicUrl:'https://chsilowzrtumbcofspwv.supabase.co/storage/v1/object/public/archivos/'+path}})
        };
    }};
    sb.rpc=async(name,args)=>{
        if(args.p_estudio!==ESTUDIO_ID)throw Error('Unexpected study');
        if(name==='app_leer_versiones')return {error:{code:'PGRST202'}};
        if(name==='app_leer_bloques')return {data:(args.p_bloques||Object.keys(qa.rows)).map(key=>structuredClone(qa.rows[key]))};
        if(name!=='app_guardar_lote')throw Error('Unexpected RPC '+name);
        if(qa.failBefore) return {error:{message:'Servicio de prueba temporalmente indisponible'}};
        qa.saveCalls++;
        const ack=[];
        for(const row of args.p_cambios){
            if(qa.rows[row.bloque].updated_at!==row.base)return {error:{code:'PT409',message:'Version conflict'}};
            const updated_at='v'+qa.saveCalls;
            qa.rows[row.bloque]={bloque:row.bloque,contenido:structuredClone(row.contenido),updated_at,rol:'admin'};
            ack.push({bloque:row.bloque,updated_at});
        }
        return qa.failSave?{error:{message:'Respuesta de guardado perdida'}}:{data:ack};
    };
}"""

with socket.socket() as sock:
    sock.bind(('127.0.0.1', 0))
    port = sock.getsockname()[1]
origin = f'http://127.0.0.1:{port}'
server = subprocess.Popen(['node', 'scripts/dev-server.mjs'], cwd=repo, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                          env=dict(os.environ, PORT=str(port), SUPABASE_URL='https://chsilowzrtumbcofspwv.supabase.co',
                                   SUPABASE_ANON_KEY='sb_publishable_offline_expense_fixture_only_no_credentials'))
try:
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    for _ in range(120):
        try:
            with opener.open(origin, timeout=1) as response:
                assert 'moderno_pruebas_chsilowzrtumbcofspwv' in response.read().decode()
            break
        except OSError:
            time.sleep(.05)
    else:
        raise AssertionError('No se pudo iniciar Moderno Prueba aislado')

    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which('chromium'), args=['--no-sandbox'])
        for width, height, dark in [(1440, 960, False), (768, 1024, True), (1024, 540, False), (390, 844, True)]:
            page = browser.new_page(viewport={'width': width, 'height': height}, locale='es-ES', timezone_id='Europe/Madrid')
            page.set_default_timeout(25000)
            errors = []
            page.on('pageerror', lambda error: errors.append(str(error)))

            def route(request):
                url = request.request.url
                if url.startswith(origin + '/') and request.request.method == 'GET':
                    request.continue_()
                elif url == expense_image_url:
                    request.fulfill(content_type='image/webp', body=expense_image, headers={'access-control-allow-origin': origin})
                elif url == 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2':
                    request.fulfill(content_type='application/javascript', body='window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:null}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})}})};')
                else:
                    request.abort()

            page.route('**/*', route)
            page.goto(origin, wait_until='networkidle')
            page.evaluate(fixture.replace("if(sb!==null)throw Error('Backend must be disabled');", ''))
            page.evaluate(setup)
            if dark:
                page.evaluate("document.body.classList.add('dark')")
            launch = page.get_by_role('button', name='Nuevo gasto', exact=True)
            sheet = page.get_by_role('dialog', name='Nuevo gasto', exact=True)
            launch.click()
            expect(sheet).to_be_visible()
            expect(sheet.get_by_text('Marca', exact=True)).to_have_count(0)
            expect(sheet.get_by_role('button', name='Cerrar panel', exact=True)).to_be_visible()
            expect(page.locator('[data-expense-sheet]')).to_have_class('document-action-sheet-host dark' if dark else 'document-action-sheet-host')
            expect(page.locator('#overlay.open')).to_have_count(0)
            page.keyboard.press('Escape')
            expect(sheet).to_have_count(0)
            assert page.evaluate('state.entries.length===0&&qaExpenses.uploadPaths.length===0')
            launch.click()
            attachment_input = sheet.get_by_label('Factura o justificante', exact=True)
            attachment_input.set_input_files({'name': 'invalido.txt', 'mimeType': 'text/plain', 'buffer': b'archivo ficticio'})
            expect(sheet.get_by_role('alert')).to_contain_text('Selecciona un PDF o una imagen.')
            attachment_input.set_input_files({'name': 'Justificante-ficticio.pdf', 'mimeType': 'application/pdf', 'buffer': invoice_pdf()})
            expect(sheet.get_by_text('Justificante-ficticio.pdf', exact=True)).to_be_visible()
            expect(sheet.get_by_label('Concepto', exact=True)).to_have_value('Factura FC-554 · Proveedor ficticio', timeout=15000)
            expect(sheet.get_by_text('Datos leídos del PDF.', exact=False)).to_be_visible()
            expect(sheet.get_by_role('button', name='Fecha', exact=True)).to_have_text('05/12/2026')
            sheet.get_by_role('button', name='Fecha', exact=True).click()
            expect(page.get_by_text('diciembre', exact=False).first).to_be_visible()
            page.get_by_role('button', name='Aplicar', exact=True).click()
            expect(sheet.get_by_label('Importe total (€)', exact=True)).to_have_value('121.00')
            sheet.get_by_label('Concepto', exact=True).fill('Gasto ficticio de verificación')
            sheet.get_by_label('Proveedor', exact=True).fill('Proveedor ficticio')
            sheet.get_by_label('Proyecto (opcional)', exact=True).click()
            page.get_by_role('option', name='PR-9001', exact=False).click()
            sheet.get_by_label('Recurrencia', exact=True).click()
            page.get_by_role('option', name='Mensual', exact=True).click()
            sheet.get_by_label('Estado', exact=True).click()
            page.get_by_role('option', name='Pagado', exact=True).click()
            sheet.get_by_text('Aplicar Retención IRPF', exact=True).click()
            expect(sheet.get_by_text('106,00 €', exact=True)).to_be_visible()
            if output:
                directory = Path(output)
                directory.mkdir(parents=True, exist_ok=True)
                sheet.locator('[data-slot=scroll-area-viewport]').evaluate('e=>e.scrollTop=0')
                page.screenshot(path=str(directory / f'despues-nuevo-gasto-{width}{"-oscuro" if dark else "-claro"}.png'), animations='disabled')
            if width == 1440:
                sheet.get_by_role('button', name='Nuevo proveedor', exact=True).click()
                expect(page.get_by_text('Nuevo contacto', exact=True)).to_be_visible()
                page.locator('#clName').fill('Proveedor ficticio creado')
                page.locator('#overlay').get_by_role('button', name='Añadir', exact=True).click()
                expect(sheet.get_by_label('Proveedor', exact=True)).to_have_value('Proveedor ficticio creado')
                expect(sheet.get_by_text('Justificante-ficticio.pdf', exact=True)).to_be_visible()
                page.evaluate("clearTimeout(_saveT); clearTimeout(_cloudT); _cloudHash.contactos=canon(CLOUD_BLOCKS.contactos.get()); qaExpenses.rows.contactos.contenido=JSON.parse(_cloudHash.contactos)")
            scroller = sheet.locator('[data-slot=scroll-area-viewport]')
            scroller.evaluate('e=>e.scrollTop=e.scrollHeight')
            footer = sheet.get_by_role('button', name='Guardar gasto', exact=True)
            box = sheet.bounding_box()
            assert box['x'] >= 0 and box['x'] + box['width'] <= width + 1 and box['y'] + box['height'] <= height + 1, box
            for button in (footer, sheet.get_by_role('button', name='Cancelar', exact=True)):
                bottom = button.bounding_box()
                assert bottom['y'] + bottom['height'] <= height
            footer.click()
            expect(sheet.get_by_role('alert')).to_contain_text('El archivo sigue seleccionado')
            expect(sheet.get_by_label('Concepto', exact=True)).to_have_value('Gasto ficticio de verificación')
            expect(sheet.get_by_text('Justificante-ficticio.pdf', exact=True)).to_be_visible()
            assert page.evaluate('state.entries.length===0&&qaExpenses.uploadPaths.length===1')
            footer.click()
            expect(sheet.get_by_role('alert')).to_contain_text('Todavía no se ha confirmado el gasto')
            expect(sheet.get_by_text('Justificante-ficticio.pdf', exact=True)).to_be_visible()
            assert page.evaluate('state.entries.length===1&&qaExpenses.uploadPaths.length===2&&new Set(qaExpenses.uploadPaths).size===1')
            identifier = page.evaluate('state.entries[0].id')
            page.evaluate('qaExpenses.failSave=false')
            footer.click()
            expect(sheet).to_have_count(0)
            assert page.evaluate('state.view') == 'contabilidad'
            assert page.evaluate('qaExpenses.rows.facturas.contenido.entries.length') == 1
            row = page.evaluate('qaExpenses.rows.facturas.contenido.entries[0]')
            assert row['id'] == identifier and row['amount'] == 121 and row['base'] == 100 and row['iva'] == 21 and row['irpf'] == 15, row
            assert row['pid'] == 9001 and row['date'] == '05/12/2026' and row['rec'] == 'mensual' and row['status'] == 'cobr', row
            assert row['brand'] == 'cm'
            assert row['sup'] == ('Proveedor ficticio creado' if width == 1440 else 'Proveedor ficticio'), row
            assert row['file']['name'] == 'Justificante-ficticio.pdf' and row['file']['size'] == len(invoice_pdf())
            expect(page.get_by_text('Gasto ficticio de verificación', exact=True)).to_be_visible()

            page.get_by_role('button', name='Opciones de Gasto ficticio de verificación', exact=True).click()
            page.get_by_role('menuitem', name='Editar', exact=True).click()
            editing = page.get_by_role('dialog', name='Editar gasto', exact=True)
            expect(editing).to_be_visible()
            expect(page.locator('#overlay.open')).to_have_count(0)
            expect(editing.get_by_label('Concepto', exact=True)).to_have_value('Gasto ficticio de verificación')
            expect(editing.get_by_label('Importe total (€)', exact=True)).to_have_value('121')
            expect(editing.get_by_text('Justificante-ficticio.pdf', exact=True)).to_be_visible()
            if output:
                editing.locator('[data-slot=scroll-area-viewport]').evaluate('e=>e.scrollTop=0')
                page.screenshot(path=str(directory / f'despues-editar-gasto-{width}{"-oscuro" if dark else "-claro"}.png'), animations='disabled')
            editing.get_by_label('Concepto', exact=True).fill('Gasto ficticio revisado')
            save_edit = editing.get_by_role('button', name='Guardar gasto', exact=True)
            page.evaluate('qaExpenses.failBefore=true')
            edit_calls = page.evaluate('qaExpenses.saveCalls')
            save_edit.click()
            expect(editing.get_by_role('alert')).to_contain_text('Todavía no se ha confirmado el gasto')
            expect(editing.get_by_label('Concepto', exact=True)).to_have_value('Gasto ficticio revisado')
            expect(editing.get_by_text('Justificante-ficticio.pdf', exact=True)).to_be_visible()
            assert page.evaluate('qaExpenses.rows.facturas.contenido.entries[0].concept') == row['concept']
            page.evaluate('qaExpenses.failBefore=false')
            save_edit.click()
            expect(editing).to_have_count(0)
            expect(page.get_by_text('Gasto ficticio revisado', exact=True)).to_be_visible()
            assert page.evaluate('qaExpenses.saveCalls') == edit_calls + 1
            assert page.evaluate('qaExpenses.uploadPaths.length') == 2
            assert page.evaluate('qaExpenses.rows.facturas.contenido.entries') == [{**row, 'concept': 'Gasto ficticio revisado'}]
            def status_button(label):
                return page.get_by_role('button', name='Estado de Gasto ficticio revisado: ' + label, exact=True)

            for before, after, key, pending in [('Pagada', 'Pendiente', 'pend', 106), ('Pendiente', 'Pagada', 'cobr', 0)]:
                status_button(before).click()
                page.get_by_role('menuitem', name=after, exact=True).click()
                expect(status_button(after)).to_have_attribute('data-finance-status-tone', 'danger' if pending else 'success')
                page.wait_for_function('key => qaExpenses.rows.facturas.contenido.entries[0].status === key', arg=key)
                for title, count in [('Por pagar', int(bool(pending))), ('Pagadas', int(not pending))]:
                    expect(page.locator(f'[data-finance-overview] section[aria-label="{title}"]').get_by_text(str(count), exact=True)).to_have_count(1)
                assert page.evaluate('ModernoProjectFinance.balance(state.entries[0]).pending') == pending
                assert page.evaluate('ModernoProjectFinance.balance(state.entries[0]).settled') == 106 - pending
                assert page.evaluate('JSON.parse(localStorage.getItem(LS_KEY)).state.entries') == page.evaluate('qaExpenses.rows.facturas.contenido.entries')
            saved = page.evaluate('qaExpenses.rows.facturas.contenido.entries[0]')
            assert len(saved['pagos']) == 1 and saved['pagos'][0]['amount'] == 106
            assert {k:v for k,v in saved.items() if k != 'pagos'} == {**row, 'concept': 'Gasto ficticio revisado'}
            page.reload(wait_until='load')
            assert page.evaluate('JSON.parse(localStorage.getItem(LS_KEY)).state.entries') == [saved]
            page.evaluate("state.myRole='admin';_accessRole='admin';_accessLoading=false;applySessionUI();showLogin(false);go('contabilidad')")
            page.evaluate("dark => document.body.classList.toggle('dark', dark)", dark)
            expect(page.get_by_text('Gasto ficticio revisado', exact=True)).to_be_visible()

            expect(status_button('Pagada')).to_be_visible()
            assert page.evaluate('ModernoProjectFinance.balance(state.entries[0]).pending') == 0
            page.evaluate("""url => {
              state.entries[0].file={name:'Foto ficticia.webp',type:'image/webp',data:url};
              window.open=(url, target)=>{window.expenseFullScreen={url,target};};
              render();
            }""", expense_image_url)
            if width <= 900:
                page.get_by_role('button', name='Ver documento · Gasto ficticio revisado', exact=True).click()
            else:
                page.get_by_role('button', name='Opciones de Gasto ficticio revisado', exact=True).click()
                page.get_by_role('menuitem', name='Ver documento', exact=True).click()
            preview = page.get_by_role('dialog', name='Justificante del gasto', exact=True)
            expect(preview.get_by_role('img', name='Foto ficticia.webp', exact=True)).to_be_visible()
            expect(preview.get_by_role('img')).to_have_js_property('naturalWidth', 640)
            expect(page.locator('[data-expense-sheet="image"]')).to_have_class('document-action-sheet-host dark' if dark else 'document-action-sheet-host')
            if output:
                page.screenshot(path=str(directory / f'despues-foto-gasto-{width}{"-oscuro" if dark else "-claro"}.png'), animations='disabled')
            preview.get_by_role('button', name='Pantalla completa', exact=True).click()
            page.wait_for_function("window.expenseFullScreen?.target === '_blank' && window.expenseFullScreen?.url.startsWith('blob:')")
            with page.expect_download() as downloaded:
                preview.get_by_role('button', name='Descargar', exact=True).click()
            assert downloaded.value.suggested_filename == 'Foto ficticia.webp'
            preview.get_by_role('button', name='Quitar archivo', exact=True).click()
            expect(preview).to_have_count(0)
            assert page.evaluate('state.entries.length===1 && state.entries[0].file===null && state.entries[0].amount===121')
            page.evaluate("state.myRole='gestoria';_accessRole='gestoria';render()")
            expect(launch).to_have_count(0)
            assert page.evaluate('ModernoExpenseSheet.open()===false')
            page.evaluate("ModernoExpenseSheet.changeStatus(state.entries[0], 'pend')")
            assert page.evaluate("state.entries[0].status === 'cobr'")
            assert not errors, errors
            print(f'{width} × {height}, {"oscuro" if dark else "claro"}: alta, edición del mismo asiento, justificante, imagen, reintento, recarga y permisos', flush=True)
            page.close()
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=5)
