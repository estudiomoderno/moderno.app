"""Rayon references and local PDF views in isolated Moderno Prueba."""
import ast
import base64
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
stored_url = 'https://app.rayon.design/model/ficticio-guardado'
dwg = (repo / 'scripts/fixtures/plano-ficticio-2018.dwg').read_bytes()


def build_pdf(page, colors):
    return page.evaluate("""async colors => {
      const sheets = [];
      for (const color of colors) {
        const canvas = document.createElement('canvas');
        canvas.width = 700;
        canvas.height = 420;
        const drawing = canvas.getContext('2d');
        drawing.fillStyle = '#fff';
        drawing.fillRect(0, 0, canvas.width, canvas.height);
        drawing.strokeStyle = '#28333a';
        drawing.lineWidth = 5;
        drawing.strokeRect(90, 75, 520, 265);
        drawing.beginPath();
        drawing.moveTo(250, 75); drawing.lineTo(250, 208);
        drawing.moveTo(90, 208); drawing.lineTo(250, 208);
        drawing.moveTo(480, 340); drawing.lineTo(480, 208); drawing.lineTo(610, 208);
        drawing.stroke();
        drawing.fillStyle = '#28333a';
        drawing.font = '18px sans-serif';
        drawing.fillText('Plano ficticio de prueba', 90, 50);
        drawing.font = '13px sans-serif';
        drawing.fillText('Salón', 315, 160);
        drawing.fillText('Dormitorio', 124, 141);
        drawing.fillText('Cocina', 518, 272);
        drawing.fillStyle = color;
        drawing.fillRect(330, 190, 40, 40);
        const image = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg'));
        sheets.push({width: canvas.width, height: canvas.height, jpeg: new Uint8Array(await image.arrayBuffer())});
      }
      return _readDataURL(ModernoPlanEditor.pdf(sheets));
    }""", colors)


def expect_pdf(page, color, current_page, total_pages):
    viewer = page.locator('.studio-plan-display')
    expect(viewer.locator('.plan-paper canvas').first).to_be_visible(timeout=12000)
    if total_pages > 1:
        expect(viewer.locator('.studio-plan-navigation')).to_contain_text(f'{current_page} de {total_pages}')
    page.wait_for_function("""expected => {
      const canvas = document.querySelector('.studio-plan-display .plan-paper canvas');
      if (!canvas || canvas.width < 10 || canvas.height < 10) return false;
      const pixel = canvas.getContext('2d').getImageData(
        Math.floor(canvas.width / 2), Math.floor(canvas.height / 2), 1, 1
      ).data;
      return pixel[3] === 255 && expected.every((value, index) => Math.abs(pixel[index] - value) < 15);
    }""", arg=color)


def check_rayon_pdf(page, reload_project, width):
    linked_name = 'Plano Rayon guardado'
    page.evaluate("""url => {
      const project = state.projects.find(item => item.id === 9002);
      project.files = [{id:'rayon-stored', cat:'rayon-link', description:{name:'Plano Rayon guardado', url}}];
      projectOpen(project.id);
      projTab('planos');
      persistNow({sync:false});
    }""", stored_url)
    reload_project()

    sidebar = page.locator('.studio-plan-sidebar')
    resource = sidebar.locator('[data-rayon-resource="rayon-stored"]')
    select_resource = resource.get_by_role('button', name=linked_name, exact=True)
    placeholder = page.locator('[data-rayon-placeholder]')
    select_resource.click()
    expect(select_resource).to_have_attribute('aria-current', 'true')
    expect(placeholder.get_by_role('heading', name=linked_name, exact=True)).to_be_visible()
    expect(placeholder.get_by_role('link', name='Abrir en Rayon', exact=True)).to_have_attribute('href', stored_url)
    expect(page.locator('.studio-plan-display .plan-paper')).to_have_count(0)
    if output:
        page.screenshot(path=str(output / f'rayon-visor-sin-pdf-{width}.png'))

    uploaded_pdf = build_pdf(page, ['#0f526b', '#a31759'])
    uploaded_bytes = base64.b64decode(uploaded_pdf.split(',', 1)[1])
    page.evaluate("""() => {
      const save = persistEditorCopy;
      persistEditorCopy = async () => {
        persistEditorCopy = save;
        throw Error('Fallo ficticio al guardar la vista en PDF.');
      };
      const prepare = ModernoProjectTaskDetail.prepareFiles;
      window.rayonPdfPrepares = 0;
      ModernoProjectTaskDetail.prepareFiles = (...args) => {
        rayonPdfPrepares++;
        return prepare(...args);
      };
    }""")
    placeholder.get_by_role('button', name='Añadir vista en PDF', exact=True).click()
    sheet = page.get_by_role('dialog', name='Añadir vista en PDF', exact=True)
    uploaded_name = 'Vista de Rayon de prueba.pdf'
    upload = sheet.locator('input[type=file]')
    expect(upload).to_have_attribute('accept', '.pdf,application/pdf')
    upload.set_input_files({'name': uploaded_name, 'mimeType': 'application/pdf', 'buffer': uploaded_bytes})
    sheet.get_by_role('button', name='Añadir vista en PDF', exact=True).click()
    expect(sheet.get_by_role('alert')).to_contain_text('Fallo ficticio al guardar la vista en PDF.')
    assert upload.evaluate('input => input.files[0].name') == uploaded_name
    assert page.evaluate("""() => {
      const files = state.projects.find(item => item.id === 9002).files;
      return files.length === 1 && files[0].description.src === undefined && rayonPdfPrepares === 1;
    }""")
    sheet.get_by_role('button', name='Reintentar', exact=True).click()
    expect(sheet).to_have_count(0)
    assert page.evaluate('rayonPdfPrepares') == 1
    expect(placeholder).to_have_count(0)
    actions = page.locator('[data-rayon-actions]')
    expect(actions.get_by_role('link', name='Abrir en Rayon', exact=True)).to_have_attribute('href', stored_url)
    expect_pdf(page, [15, 82, 107], 1, 2)

    def association():
        return page.evaluate("""() => {
          const project = state.projects.find(item => item.id === 9002);
          const link = project.files.find(item => item.id === 'rayon-stored');
          const {url, src, id} = link.description;
          const file = project[src]?.find(item => 'id:' + String(item.id) === id);
          return {url, reference:{collection:src,id}, fileName:file?.name, category:file?.cat,
                  fileCount:project.files.length, portal:file?.cli};
        }""")

    uploaded = association()
    assert uploaded['url'] == stored_url and uploaded['fileName'] == uploaded_name
    assert uploaded['reference']['collection'] == 'files' and uploaded['fileCount'] == 2
    assert uploaded['category'] == 'documento' and uploaded['portal'] is False
    if output:
        page.mouse.move(0, 0)
        expect(page.get_by_role('tooltip')).to_have_count(0)
        page.screenshot(path=str(output / f'rayon-visor-pdf-{width}.png'))
    page.locator('.studio-plan-navigation').get_by_role('button', name='Página siguiente', exact=True).click()
    expect_pdf(page, [163, 23, 89], 2, 2)

    reload_project()
    expect(select_resource).to_be_visible()
    select_resource.click()
    expect(actions.get_by_role('button', name='Sustituir PDF', exact=True)).to_be_visible()
    assert association() == uploaded

    regular_pdf = build_pdf(page, ['#3d921d'])
    regular_dwg = 'data:application/vnd.dwg;base64,' + base64.b64encode(dwg).decode()
    existing_document = build_pdf(page, ['#b86800'])
    page.evaluate("""([pdf,dwg,document]) => {
      const project = state.projects.find(item => item.id === 9002);
      project.files.push(
        {id:'regular-pdf',cat:'plano',name:'Plano PDF del proyecto.pdf',type:'application/pdf',data:pdf,cli:false},
        {id:'regular-dwg',cat:'plano',name:'Plano DWG del proyecto.dwg',type:'application/vnd.dwg',data:dwg,cli:false},
        {id:'document-pdf',cat:'documento',name:'PDF disponible en Documentos.pdf',type:'application/pdf',data:document,cli:false}
      );
      render();
    }""", [regular_pdf, regular_dwg, existing_document])

    sidebar.get_by_role('button', name='Plano PDF del proyecto.pdf', exact=True).click()
    expect_pdf(page, [61, 146, 29], 1, 1)
    expect(actions).to_have_count(0)
    sidebar.get_by_role('button', name='Plano DWG del proyecto.dwg', exact=True).click()
    expect(sidebar.get_by_role('button', name='Capas DWG', exact=True)).to_be_visible(timeout=15000)
    expect(actions).to_have_count(0)
    select_resource.click()
    expect(actions.get_by_role('link', name='Abrir en Rayon', exact=True)).to_be_visible()
    expect(sidebar.get_by_role('button', name='Capas DWG', exact=True)).to_have_count(0)

    actions.get_by_role('button', name='Sustituir PDF', exact=True).click()
    replacement = page.get_by_role('dialog', name='Sustituir PDF', exact=True)
    replacement.get_by_role('combobox', name='Elegir PDF del proyecto', exact=True).click()
    page.get_by_role('option', name='PDF disponible en Documentos.pdf', exact=True).click()
    replacement.get_by_role('button', name='Sustituir PDF', exact=True).click()
    expect(replacement).to_have_count(0)
    expect_pdf(page, [184, 104, 0], 1, 1)
    assert association() == {
        'url': stored_url,
        'reference': {'collection': 'files', 'id': 'id:document-pdf'},
        'fileName': 'PDF disponible en Documentos.pdf',
        'category': 'documento',
        'fileCount': 5,
        'portal': False,
    }
    assert page.evaluate("""name => state.projects.find(item => item.id === 9002).files.some(
      file => file.name === name && file.cat === 'documento' && file.cli === false
    )""", uploaded_name)

    reload_project()
    expect(select_resource).to_have_attribute('aria-current', 'true')
    expect_pdf(page, [184, 104, 0], 1, 1)
    expect(actions.get_by_role('link', name='Abrir en Rayon', exact=True)).to_have_attribute('href', stored_url)
    assert association()['reference']['id'] == 'id:document-pdf'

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
            rayon_requests = []
            writes = []
            responses = {public_url: (200, 'Modelo público ficticio'),
                         private_url: (200, 'Vista privada ficticia autorizada')}

            def route(request):
                url = request.request.url
                if url in {public_url, private_url, revised_url, stored_url}:
                    rayon_requests.append(url)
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
            check_rayon_pdf(page, reload_project, width)
            assert external == [(public_url, 200), (private_url, 200), (private_url, 403), (private_url, 404)]
            assert rayon_requests == [public_url, private_url, private_url, private_url]
            assert not writes and not errors, (writes, errors)
            context.close()
            print(f'PASS Rayon {width} px: enlaces, permisos simulados, visor PDF, cambio PDF/DWG, reemplazo y recarga.', flush=True)
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=10)
