"""Shared ReUI confirmation and existing save paths with isolated fictitious records."""
import ast
import os
import shutil
import socket
import subprocess
import time
import urllib.request
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


repo = Path(__file__).resolve().parents[1]


def fixture(file, variable):
    return next(ast.literal_eval(node.value) for node in ast.parse((repo / 'scripts' / file).read_text()).body
                if isinstance(node, ast.Assign) and any(isinstance(target, ast.Name) and target.id == variable
                                                        for target in node.targets))


with socket.socket() as sock:
    sock.bind(('127.0.0.1', 0))
    port = sock.getsockname()[1]
origin = f'http://127.0.0.1:{port}'
server = subprocess.Popen(['node', 'scripts/dev-server.mjs'], cwd=repo, stdout=subprocess.DEVNULL,
                          stderr=subprocess.DEVNULL, env=dict(os.environ, PORT=str(port),
                          SUPABASE_URL='https://moderno-prueba-unsaved-fixture.supabase.co',
                          SUPABASE_ANON_KEY='sb_publishable_offline_fixture_unsaved_01'))
try:
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    for _ in range(100):
        try:
            with opener.open(origin, timeout=1) as response:
                assert 'moderno_pruebas_moderno-prueba-unsaved-fixture' in response.read().decode()
            break
        except OSError:
            time.sleep(.05)
    else:
        raise AssertionError('Official isolated server unavailable')

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=shutil.which('chromium'), args=['--no-sandbox'])
        for width, height in ((1440, 900), (390, 844), (320, 568)):
            page = browser.new_page(viewport={'width': width, 'height': height}, has_touch=width < 700,
                                    is_mobile=width < 700, reduced_motion='reduce')
            page.set_default_timeout(10000)
            errors, writes = [], []
            page.on('pageerror', lambda error: errors.append(str(error)))

            def request(route):
                if route.request.method not in ('GET', 'HEAD'):
                    writes.append(route.request.method)
                    route.abort()
                elif route.request.url.startswith(origin + '/'):
                    route.continue_()
                else:
                    route.abort()

            page.route('**/*', request)
            page.goto(origin, wait_until='domcontentloaded', timeout=45000)
            page.wait_for_function("!!window.ModernoProfileComponent && !document.documentElement.classList.contains('app-boot')", timeout=25000)
            page.evaluate(fixture('shopping-loading-browser.test.py', 'fixture_setup'))
            page.evaluate(fixture('document-editor-browser.test.py', 'document_setup'))
            page.evaluate("go('informes');loadDoc(0,'presupuesto')")
            editor = page.locator('.finance-document-editor')
            legend = editor.get_by_role('textbox', name='Leyenda', exact=True)
            back = editor.get_by_role('button', name='Volver a Presupuestos', exact=True)
            alert = page.get_by_role('alertdialog', name='¿Quieres guardar los cambios?')
            stay = alert.get_by_role('button', name='Seguir editando', exact=True)
            discard = alert.get_by_role('button', name='Salir sin guardar', exact=True)
            save = alert.get_by_role('button', name='Guardar como borrador', exact=True)

            expect(editor).to_be_visible()
            assert not page.evaluate('draftDirty()')
            back.click()
            expect(editor).to_have_count(0)
            expect(alert).to_have_count(0)
            page.evaluate("loadDoc(0,'presupuesto')")
            legend.fill('Condición ficticia todavía sin guardar')
            back.click()
            expect(alert).to_be_visible()
            expect(alert.locator('[data-slot=frame-panel]')).to_have_count(1)
            expect(alert).to_contain_text('Puedes continuar editando, guardarlos como borrador o descartarlos.')
            expect(alert.get_by_role('button')).to_have_count(3)
            box = alert.bounding_box()
            viewport_width = page.evaluate('document.documentElement.clientWidth')
            assert abs(box['x'] + box['width'] / 2 - viewport_width / 2) <= (8 if width >= 700 else 2), box
            assert box['x'] >= 12 and box['x'] + box['width'] <= viewport_width - 12, box
            buttons = [button.bounding_box() for button in (save, stay, discard)]
            if width < 700:
                assert len({round(button['width']) for button in buttons}) == 1
                assert len({round(button['y']) for button in buttons}) == 3
            else:
                assert len({round(button['y']) for button in buttons}) == 1
            page.keyboard.press('Escape')
            expect(alert).to_have_count(0)
            expect(legend).to_have_value('Condición ficticia todavía sin guardar')
            expect(back).to_be_focused()

            page.evaluate("go('informes');go('agenda')")
            expect(alert).to_have_count(1)
            expect(page.locator('[data-unsaved-changes-host]')).to_have_count(1)
            stay.click()
            expect(alert).to_have_count(0)
            expect(legend).to_have_value('Condición ficticia todavía sin guardar')
            page.evaluate('history.back()')
            expect(alert).to_be_visible()
            expect(page).to_have_url(origin + '/es/presupuestos')
            stay.click()
            expect(legend).to_have_value('Condición ficticia todavía sin guardar')

            page.evaluate("""() => {
              window.fixturePersistNow=persistNow;
              persistNow=(options)=>{if(options?.sync===false){_saveErr=true;return;} return fixturePersistNow(options);};
            }""")
            page.evaluate('history.back()')
            expect(alert).to_be_visible()
            save.click()
            expect(alert.get_by_role('alert')).to_contain_text('No se pudo guardar la copia')
            assert page.evaluate('state.borradores.length===0&&draftDirty()&&state.view==="presupuestos"')
            page.evaluate('persistNow=fixturePersistNow')
            save.click()
            expect(alert).to_have_count(0)
            expect(page).to_have_url(origin + '/es/informes')
            assert page.evaluate("""async()=>{
              const saved=JSON.parse(await ModernoPendingArchive.resolve(localStorage,LS_KEY,pendingArchiveStore()));
              return state.draft===null&&saved.state.borradores.length===1&&
                saved.state.borradores[0].draft.legend==='Condición ficticia todavía sin guardar'&&state.quoteCounter===20;
            }""")

            page.evaluate("""() => {
              const quote=state.quotes[0];
              state.invoices=[{...quote,ref:'FC-0020',status:'emitida'}];
              window.issuedRecord=JSON.stringify(state.invoices[0]);
              loadDoc(0,'factura');
            }""")
            expect(editor).to_be_visible()
            assert not page.evaluate('draftDirty()')
            legend.fill('Cambio local de una factura emitida')
            editor.get_by_role('button', name='Volver a Facturas', exact=True).click()
            expect(alert).to_be_visible()
            save.click()
            expect(alert).to_have_count(0)
            assert page.evaluate('JSON.stringify(state.invoices[0])===issuedRecord && state.invCounter===8 && state.borradores.length===2')

            page.evaluate("SettingsUI.open('cuenta')")
            field = page.locator('#settings-first')
            field.fill('Usuario ficticio diferente')
            page.evaluate("go('facturas')")
            expect(alert).to_be_visible()
            alert.get_by_role('button', name='Guardar cambios', exact=True).click()
            expect(alert.get_by_role('alert')).to_contain_text('Vuelve a entrar')
            stay.click()
            expect(alert).to_have_count(0)
            expect(field).to_have_value('Usuario ficticio diferente')
            page.evaluate("go('facturas')")
            discard.click()
            expect(alert).to_have_count(0)
            assert page.evaluate('!["ajustes","admin"].includes(state.view)')

            page.evaluate("go('proyecto',state.projects[0].id);customizeModal(state.projects[0].id)")
            project = page.locator('#ep-name')
            close_project = page.locator('.new-project-sheet-host').get_by_role('button', name='Cerrar panel', exact=True)
            project_alert = page.get_by_role('alertdialog', name='¿Descartar cambios?', exact=True)
            expect(project).to_be_visible()
            original = project.input_value()
            project.fill('Proyecto ficticio editado')
            close_project.click()
            expect(project_alert).to_be_visible()
            page.keyboard.press('Escape')
            expect(project_alert).to_have_count(0)
            expect(project).to_have_value('Proyecto ficticio editado')
            assert page.evaluate('(name)=>state.projects[0].name===name', original)
            page.evaluate("go('proyectos')")
            expect(project_alert).to_be_visible()
            project_alert.get_by_role('button',name='Descartar cambios',exact=True).click()
            expect(project_alert).to_have_count(0)
            expect(project).to_have_count(0)
            assert page.evaluate('(name)=>state.view==="proyectos"&&state.projects[0].name===name', original)
            if width == 1440:
                page.evaluate("go('proyecto',state.projects[0].id);customizeModal(state.projects[0].id)")
                project.fill('Proyecto ficticio confirmado')
                project_sheet = page.locator('.project-edit-panel')
                project_save = project_sheet.get_by_role('button', name='Guardar cambios', exact=True)
                page.evaluate("""() => {
                  persistNow=(options)=>{if(options?.sync===false){_saveErr=true;return;} return fixturePersistNow(options);};
                }""")
                project_save.click()
                expect(project_sheet.get_by_role('alert')).to_contain_text('No se pudo guardar la copia')
                assert page.evaluate('(name)=>state.projects[0].name===name', original)
                expect(page.locator('#ep-name')).to_have_value('Proyecto ficticio confirmado')
                page.evaluate('persistNow=fixturePersistNow')
                project_save.click()
                expect(project_sheet).to_have_count(0)
                expect(project).to_have_count(0)
                assert page.evaluate("state.projects[0].name==='Proyecto ficticio confirmado'")
            assert not writes and not errors, (writes, errors)
            print(f'{width}px PASS: selector, Escape, borradores durables, error, Atrás, Ajustes y Proyectos', flush=True)
            page.close()
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=5)
