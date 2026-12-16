"""Rayon references in isolated Moderno Prueba. Provider responses are simulated."""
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
fixture_module = ast.parse((repo / 'scripts/shopping-loading-browser.test.py').read_text())
fixture = next(ast.literal_eval(node.value) for node in fixture_module.body if isinstance(node, ast.Assign)
               and any(isinstance(var, ast.Name) and var.id == 'fixture_setup' for var in node.targets))
output = os.environ.get('MODERNO_RAYON_SCREENSHOTS')
if output:
    output = Path(output)
    output.mkdir(parents=True, exist_ok=True)

public_url = 'https://app.rayon.design/model/ficticio-publico'
private_url = 'https://www.rayon.design/app/model/ficticio-privado?source=compartir'
revised_url = 'https://app.rayon.design/model/ficticio-revision/view/vista-ficticia'

with socket.socket() as sock:
    sock.bind(('127.0.0.1', 0))
    port = sock.getsockname()[1]
origin = f'http://127.0.0.1:{port}'
server = subprocess.Popen(['node', 'scripts/dev-server.mjs'], cwd=repo, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                          env=dict(os.environ, PORT=str(port), SUPABASE_URL='https://chsilowzrtumbcofspwv.supabase.co',
                                   SUPABASE_ANON_KEY='sb_publishable_offline_rayon_fixture_only_no_credentials'))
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
        for width, height in [(1440, 900), (820, 1024)]:
            context = browser.new_context(viewport={'width': width, 'height': height}, locale='es-ES')
            external = []
            writes = []
            responses = {public_url: (200, 'Modelo público ficticio'),
                         private_url: (200, 'Vista privada ficticia autorizada')}

            def route(request):
                url = request.request.url
                if request.request.method not in ['GET', 'HEAD']:
                    writes.append((request.request.method, url))
                    request.abort()
                elif url in responses:
                    status, body = responses[url]
                    external.append((url, status))
                    request.fulfill(status=status, body=body, content_type='text/plain; charset=utf-8')
                elif not url.startswith(origin + '/'):
                    request.abort()
                else:
                    request.continue_()

            context.route('**/*', route)
            page = context.new_page()
            errors = []
            page.on('pageerror', lambda error: errors.append(str(error)))
            page.goto(origin, wait_until='networkidle')
            page.wait_for_function('window.ModernoProjectStudio && window.ModernoRayonPlans')
            page.evaluate(fixture)
            page.evaluate("""()=>{
              if(sb!==null)throw Error('Sesión de prueba requerida');
              ESTUDIO_ID='fixture-rayon-study';
              state.projects[0].obraPlanos=[];
              state.projects.push({...structuredClone(state.projects[0]),id:9002,num:'PR-9002',name:'Otro proyecto ficticio'});
              const save=persistEditorCopy;let pending=true;
              persistEditorCopy=async()=>{if(pending){pending=false;throw Error('Fallo ficticio de la copia local.');}return save();};
              render();
            }""")
            page.locator('.studio-project-tools').get_by_role('tab', name='Planos', exact=True).click()
            start = page.locator('.studio-plans-empty')
            expect(start.get_by_role('button', name='Subir archivos', exact=True)).to_be_visible()
            start.get_by_role('button', name='Vincular plano de Rayon', exact=True).click()
            sheet = page.get_by_role('dialog', name='Vincular plano de Rayon', exact=True)
            field = sheet.get_by_role('textbox', name='Enlace de Rayon', exact=True)
            name = sheet.get_by_role('textbox', name='Nombre (opcional)', exact=True)
            submit = sheet.get_by_role('button', name='Vincular plano', exact=True)
            expect(sheet.get_by_text('Pega el enlace de Compartir de tu modelo de Rayon', exact=True)).to_be_visible()
            field.fill('https://rayon-falso.example.invalid/model/falso')
            submit.click()
            expect(field).to_have_attribute('aria-invalid', 'true')
            expect(field).to_have_value('https://rayon-falso.example.invalid/model/falso')
            assert page.evaluate('state.projects[0].files.length') == 0
            field.fill(public_url)
            name.fill('Planta de prueba')
            if output:
                page.screenshot(path=str(output / f'rayon-vincular-{width}.png'))
            submit.click()
            expect(sheet.get_by_text('No se han podido guardar los cambios', exact=True)).to_be_visible()
            expect(field).to_have_value(public_url)
            assert page.evaluate('state.projects[0].files.length') == 0
            sheet.get_by_role('button', name='Reintentar', exact=True).click()
            expect(sheet).to_have_count(0)
            resources = page.locator('.studio-plan-sidebar').get_by_role('list', name='Planos de Rayon')
            public = resources.locator('[data-rayon-resource]').filter(has_text='Planta de prueba')
            expect(public).to_be_visible()
            public_link = public.get_by_role('link', name='Abrir en Rayon', exact=True)
            expect(public_link).to_have_attribute('target', '_blank')
            expect(public_link).to_have_attribute('rel', 'noopener noreferrer')
            assert page.evaluate("""()=>{const f=state.projects[0].files[0];return f.cat==='rayon-link'&&
              !('name' in f)&&!fileSrc(f)&&!fileOk(f)&&!fileCli(f)&&ModernoProjectDocuments.type(f)===''&&
              ModernoProjectDocuments.category(f)==='recursos'&&ModernoProjectDocuments.card(state.projects[0],0)==='';}""")
            assert not external

            def open_rayon(anchor, url, status, body):
                with page.expect_popup() as popup:
                    anchor.click()
                child = popup.value
                expect(child.locator('body')).to_have_text(body)
                assert child.url == url and external[-1] == (url, status)
                child.close()

            open_rayon(public_link, public_url, 200, 'Modelo público ficticio')
            add = page.locator('.studio-plan-sidebar').get_by_role('button', name='Vincular plano de Rayon', exact=True)
            add.click()
            field.fill('https://www.rayon.design/app/model/ficticio-publico/')
            submit.click()
            expect(sheet.get_by_role('alert')).to_contain_text('Planta de prueba')
            field.fill(private_url)
            submit.click()
            expect(sheet).to_have_count(0)
            generic = resources.locator('[data-rayon-resource]').filter(has_text='Plano de Rayon')
            private_link = generic.get_by_role('link', name='Abrir en Rayon', exact=True)
            expect(private_link).to_have_attribute('href', private_url)
            open_rayon(private_link, private_url, 200, 'Vista privada ficticia autorizada')
            responses[private_url] = (403, 'Vista privada ficticia sin acceso')
            open_rayon(private_link, private_url, 403, 'Vista privada ficticia sin acceso')
            responses[private_url] = (404, 'Enlace ficticio revocado')
            open_rayon(private_link, private_url, 404, 'Enlace ficticio revocado')
            if output:
                page.screenshot(path=str(output / f'rayon-recursos-{width}.png'))

            page.evaluate("projectOpen(9002);projTab('planos')")
            expect(resources).to_have_count(0)
            page.evaluate("projectOpen(9001);projTab('planos');persistNow({sync:false})")
            expect(public).to_be_visible()

            def reload_project():
                page.reload(wait_until='networkidle')
                page.wait_for_function('window.ModernoProjectStudio && window.ModernoRayonPlans')
                page.evaluate("""()=>{
                  if(sb!==null||state.sessionUser?.id!=='fixture')throw Error('Sesión de prueba requerida');
                  ESTUDIO_ID='fixture-rayon-study';_accessRole='admin';_accessLoading=false;
                  applySessionUI();showLogin(false);render();ModernoProjectStudio.refresh();
                }""")

            reload_project()
            expect(public).to_be_visible()
            expect(private_link).to_have_attribute('href', private_url)
            original_id = public.get_attribute('data-rayon-resource')
            public.get_by_role('button', name='Opciones de Planta de prueba', exact=True).click()
            page.get_by_role('menuitem', name='Editar enlace', exact=True).click()
            edit = page.get_by_role('dialog', name='Editar enlace de Rayon', exact=True)
            edit.get_by_role('textbox', name='Enlace de Rayon', exact=True).fill(revised_url)
            edit.get_by_role('textbox', name='Nombre (opcional)', exact=True).fill('Plano actualizado')
            edit.get_by_role('button', name='Guardar enlace', exact=True).click()
            expect(edit).to_have_count(0)
            changed = resources.locator('[data-rayon-resource]').filter(has_text='Plano actualizado')
            expect(changed).to_have_attribute('data-rayon-resource', original_id)
            expect(changed.get_by_role('link', name='Abrir en Rayon', exact=True)).to_have_attribute('href', revised_url)
            changed.get_by_role('button', name='Opciones de Plano actualizado', exact=True).click()
            page.get_by_role('menuitem', name='Desvincular', exact=True).click()
            unlink = page.get_by_role('alertdialog', name='Desvincular plano de Rayon', exact=True)
            expect(unlink.get_by_text('El modelo seguirá en Rayon.', exact=False)).to_be_visible()
            unlink.get_by_role('button', name='Cancelar', exact=True).click()
            expect(unlink).to_have_count(0)
            expect(changed).to_be_visible()
            changed.get_by_role('button', name='Opciones de Plano actualizado', exact=True).click()
            page.get_by_role('menuitem', name='Desvincular', exact=True).click()
            unlink.get_by_role('button', name='Desvincular plano', exact=True).click()
            expect(unlink).to_have_count(0)
            expect(changed).to_have_count(0)
            reload_project()
            expect(generic).to_be_visible()
            expect(changed).to_have_count(0)
            assert external == [(public_url, 200), (private_url, 200), (private_url, 403), (private_url, 404)]
            assert not writes and not errors, (writes, errors)
            context.close()
            print(f'PASS Rayon {width} px: alta, error, reintento, duplicado, recarga, edición, desvinculación y permisos simulados.')
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=10)
