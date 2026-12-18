"""Sheet 8 with staged Diary photos, linked Sheet 9 and PDF placement using only fictitious records."""
from pathlib import Path
import ast
import base64
import os
import re
import shutil
import socket
import subprocess
import time
import urllib.request

from playwright.sync_api import expect, sync_playwright

repo = Path(__file__).resolve().parents[1]
source = ast.parse((repo / 'scripts/shopping-loading-browser.test.py').read_text())
fixture = next(ast.literal_eval(node.value) for node in source.body if isinstance(node, ast.Assign)
               and any(isinstance(target, ast.Name) and target.id == 'fixture_setup' for target in node.targets))
with socket.socket() as sock:
    sock.bind(('127.0.0.1', 0))
    port = sock.getsockname()[1]
origin = f'http://127.0.0.1:{port}'
server = subprocess.Popen(['node', 'scripts/dev-server.mjs'], cwd=repo,
                          env=dict(os.environ, PORT=str(port), SUPABASE_URL='https://diary-fixture.supabase.co',
                                   SUPABASE_ANON_KEY='sb_publishable_offline_fixture_only_no_credentials_49'),
                          stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
photo = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jzS0AAAAASUVORK5CYII=')

def expect_diary_frame(timeline):
    frame = timeline.locator('[data-project-diary-frame]')
    expect(frame).to_be_visible()
    assert frame.evaluate('''element => {
        const main = element.getRootNode().host.closest('.main').getBoundingClientRect();
        return Math.abs(element.getBoundingClientRect().bottom - Math.min(innerHeight, main.bottom)) < 2;
    }''')

try:
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    for _ in range(120):
        try:
            with opener.open(origin, timeout=1) as response:
                assert 'moderno_pruebas_diary-fixture' in response.read().decode()
            break
        except OSError:
            time.sleep(.05)
    else:
        raise AssertionError('No se pudo iniciar el entorno ficticio')
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or shutil.which('chromium'),
                                     headless=True, args=['--no-sandbox'])
        for width, height in [(1440, 900), (768, 1024), (390, 844)]:
            page = browser.new_page(viewport={'width': width, 'height': height}, has_touch=width < 800)
            page.set_default_timeout(12000)
            errors = []
            page.on('pageerror', lambda error: errors.append(str(error)))
            page.route('**/*', lambda route: route.continue_() if route.request.url.startswith(('blob:', 'data:')) or
                       (route.request.url.startswith(origin + '/') and route.request.method in ('GET', 'HEAD')) else route.abort())
            page.goto(origin, wait_until='networkidle')
            page.wait_for_function("""!!window.ModernoProjectStudio && !!window.ModernoProfileComponent?.mountProjectStudio
                && !document.documentElement.classList.contains('app-boot')""")
            page.evaluate(fixture)
            page.evaluate('''async () => {
              if (sb !== null) throw Error('Base de pruebas aislada requerida');
              ESTUDIO_ID='diary-fixture';
              const canvas=document.createElement('canvas');canvas.width=700;canvas.height=420;
              const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,700,420);
              ctx.strokeStyle='#222';ctx.strokeRect(40,40,620,340);
              const jpeg=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg'));
              const bytes=new Uint8Array(await jpeg.arrayBuffer());
              const source=await _readDataURL(ModernoPlanEditor.pdf(Array.from({length:2},()=>({width:700,height:420,jpeg:bytes}))));
              state.projects[0].files=[{id:'revision-diario',name:'Plano de revisión.pdf',cat:'plano',type:'application/pdf',data:source}];
              state.projects[0].obraPlanos=[];state.projects[0].events=[];state.projects[0].tasks=[];
              state.clients=[{id:80,name:'Contacto ficticio',brand:'cm'}];
              projTab('diario');
            }''')
            if width == 768:
                page.evaluate("document.body.classList.add('dark')")
            timeline = page.locator('.studio-diary-host')
            expect(timeline.get_by_text('Todavía no hay visitas registradas', exact=True)).to_be_visible()
            expect_diary_frame(timeline)
            timeline.get_by_role('button', name='Nueva visita', exact=True).click()
            sheet = page.get_by_role('dialog', name='Nueva visita', exact=True)
            expect(sheet).to_be_visible()
            if width == 768:
                expect(page.locator('[data-project-diary-editor]')).to_have_class(re.compile(r'\bdark\b'))
            if width == 390:
                expect(sheet).to_have_css('width', f'{width}px')
            expect(sheet.get_by_label('Hora de la visita')).not_to_have_value('')
            sheet.get_by_label('Observaciones').fill('Visita ficticia con una incidencia')
            combobox = sheet.get_by_role('combobox', name='Asistentes', exact=True)
            combobox.fill('Contacto')
            page.get_by_role('option', name='Contacto ficticio', exact=True).click()
            combobox.click()
            combobox.fill('Asistente externa ficticia')
            page.get_by_role('option', name='Añadir «Asistente externa ficticia»', exact=True).click()
            form = sheet.locator('#project-diary-form')
            expect(form.locator('[name=camera]')).to_have_attribute('capture', 'environment')
            form.locator('[name=photos]').set_input_files({'name':'archivo.txt','mimeType':'text/plain','buffer':b'no es una foto'})
            expect(sheet.get_by_role('alert')).to_contain_text('selecciona una imagen JPG, PNG o WebP')
            form.locator('[name=photos]').set_input_files({'name':'Foto ficticia.png','mimeType':'image/png','buffer':photo})
            expect(sheet.get_by_text('Fotografías (1/6)', exact=True)).to_be_visible()
            preview_button = sheet.get_by_role('button', name='Abrir foto Foto ficticia.png', exact=True)
            preview_button.focus()
            preview_button.click()
            preview_dialog = page.get_by_role('dialog', name='Foto de la visita', exact=True)
            expect(preview_dialog.get_by_role('img')).to_be_visible()
            preview_dialog.get_by_role('button', name='Cerrar', exact=True).click()
            expect(preview_dialog).to_have_count(0)
            actions = sheet.get_by_role('button', name='Acciones de la foto Foto ficticia.png', exact=True)
            actions.focus()
            actions.click()
            page.get_by_role('menuitem', name='Crear incidencia', exact=True).click()
            incident = page.get_by_role('dialog', name='Crear incidencia desde la foto', exact=True)
            expect(incident.get_by_text('Foto ficticia.png', exact=True)).to_be_visible()
            incident.get_by_role('textbox', name='Nombre de la tarea', exact=True).fill('Incidencia ficticia de humedad')
            incident.get_by_role('button', name='Ubicar en plano', exact=True).click()
            expect(incident).to_have_count(0)
            viewer = page.locator('.studio-plan-display')
            expect(viewer.locator('.plan-editor')).to_have_attribute('data-task-placement', '',timeout=16000)
            assert page.evaluate('state.projects[0].tasks.length===0 && state.projects[0].events.length===0')
            page.locator('.studio-plan-navigation').get_by_role('button', name='Página siguiente', exact=True).click()
            expect(page.locator('.studio-plan-navigation')).to_contain_text('2 de 2')
            canvas = viewer.locator('.plan-sheet canvas+canvas')
            expect(canvas).to_be_visible()
            box = canvas.bounding_box()
            canvas.click(position={'x': int(box['width'] * .57), 'y': int(box['height'] * .52)})
            expect(sheet.get_by_label('Observaciones')).to_have_value('Visita ficticia con una incidencia')
            expect(sheet.get_by_text('Contacto ficticio', exact=True)).to_be_visible()
            expect(sheet.get_by_text('Asistente externa ficticia', exact=True)).to_be_visible()
            expect(sheet.get_by_text('Fotografías (1/6)', exact=True)).to_be_visible()
            assert page.evaluate('state.projects[0].tasks.length===0 && state.projects[0].events.length===0')
            sheet.get_by_role('button', name='Nueva tarea', exact=True).click()
            task = page.get_by_role('dialog', name='Nueva tarea', exact=True)
            task.get_by_role('textbox', name='Nombre de la tarea', exact=True).fill('Tarea ficticia sin fotografía')
            task.get_by_role('button', name='Ubicar en plano', exact=True).click()
            expect(viewer.locator('.plan-editor')).to_have_attribute('data-task-placement', '',timeout=16000)
            viewer.locator('.plan-task-placement').get_by_role('button', name='Cancelar', exact=True).click()
            expect(sheet.get_by_text('Tarea ficticia sin fotografía', exact=True)).to_be_visible()
            sheet.get_by_role('button', name='Guardar visita', exact=True).click()
            expect(sheet).to_have_count(0)
            expect(timeline.get_by_text('Incidencia ficticia de humedad', exact=True)).to_be_visible()
            expect(timeline.get_by_text('Tarea ficticia sin fotografía', exact=True)).to_be_visible()
            expect_diary_frame(timeline)
            assert page.evaluate('''() => {
                const project=state.projects[0], visit=project.events[0], [incident,task]=project.tasks;
                return project.events.length===1 && project.tasks.length===2 && visit.items.length===2 && visit.files.length===1 &&
                  incident.type==='Incidencia' && incident.planLocation.page===2 && incident.planLocation.fileId==='id:revision-diario' &&
                  tkFileObj(incident.files[0],project)===visit.files[0] && !task.planLocation && task.files.length===0;
            }''')
            page.wait_for_function("JSON.parse(localStorage.getItem(LS_KEY)||'{}').state?.projects[0]?.tasks.length===2")
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            assert not errors, errors
            page.close()
            print(f'{width} PASS: Sheet 8, gallery, attendees, two task drafts, page placement and cancel return', flush=True)
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=10)
