"""Check the sidebar finder against the isolated app with synthetic projects only."""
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
fixture_tree = ast.parse((repo / 'scripts/shopping-loading-browser.test.py').read_text())
fixture_setup = next(ast.literal_eval(node.value) for node in fixture_tree.body if isinstance(node, ast.Assign)
                     and any(isinstance(target, ast.Name) and target.id == 'fixture_setup' for target in node.targets))
output_path = os.environ.get('PROJECT_FINDER_CAPTURES')
output = Path(output_path) if output_path else None
if output:
    output.mkdir(parents=True, exist_ok=True)

with socket.socket() as sock:
    sock.bind(('127.0.0.1', 0))
    port = sock.getsockname()[1]
origin = f'http://127.0.0.1:{port}'
ref = 'chsilowzrtumbcofspwv'
server = subprocess.Popen(['node', 'scripts/dev-server.mjs'], cwd=repo, stdout=subprocess.DEVNULL,
                          stderr=subprocess.DEVNULL, env=dict(os.environ, PORT=str(port),
                          SUPABASE_URL=f'https://{ref}.supabase.co',
                          SUPABASE_ANON_KEY='sb_publishable_isolated_project_finder_fixture_only_01'))

try:
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    for _ in range(100):
        try:
            with opener.open(origin, timeout=1) as response:
                assert f'moderno_pruebas_{ref}' in response.read().decode()
            break
        except OSError:
            time.sleep(.05)
    else:
        raise AssertionError('Official isolated server unavailable')

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=shutil.which('chromium'), args=['--no-sandbox'])
        for width, height in ((1440, 900), (820, 900), (390, 844)):
            page = browser.new_page(viewport={'width': width, 'height': height}, locale='es-ES', reduced_motion='reduce')
            errors = []
            writes = []
            page.on('pageerror', lambda error: errors.append(str(error)))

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
            page.wait_for_function('!!window.ModernoProfileComponent?.mountProjectSearchResults && !!window.ModernoProjectStudio')
            page.evaluate(fixture_setup)
            page.evaluate("""() => {
              if (sb !== null) throw Error('Fixture must be disconnected');
              state.brandFilter='cm';ESTUDIO_ID='estudio-ficticio';
              const canvas=document.createElement('canvas');canvas.width=360;canvas.height=270;
              const drawing=canvas.getContext('2d');
              drawing.fillStyle='#eee8dd';drawing.fillRect(0,0,360,270);
              drawing.fillStyle='#e2d4b8';drawing.fillRect(52,38,256,192);
              drawing.strokeStyle='#61584a';drawing.lineWidth=6;
              drawing.strokeRect(52,38,256,192);
              drawing.beginPath();drawing.moveTo(52,136);drawing.lineTo(208,136);drawing.lineTo(208,230);
              drawing.moveTo(208,136);drawing.lineTo(208,94);drawing.moveTo(208,66);drawing.lineTo(208,38);drawing.stroke();
              drawing.strokeStyle='#84766a';drawing.lineWidth=2;
              drawing.strokeRect(65,51,100,34);drawing.strokeRect(65,159,61,57);
              drawing.beginPath();drawing.ellipse(255,176,29,25,0,0,2*Math.PI);drawing.stroke();
              const cover=canvas.toDataURL();
              const project=state.projects[0];
              Object.assign(project,{name:'Reforma Álamo',client:'Aurora Estudio',status:'En progreso',files:[],folderPhotos:[cover]});
              const projects=[
                {id:9002,name:'Vivienda Olivar',client:'Cliente Guijarro',status:'Pendiente',folderPhotos:[]},
                {id:9003,name:'Reforma histórica',client:'Aurora Estudio',status:'Archivado'},
                {id:9004,name:'Plantilla Aurora',client:'Aurora Estudio',tpl:true},
              ];
              state.projects.push(...projects.map(input=>({...structuredClone(project),num:'PR-'+input.id,...input})));
              projectOpen(9001);projTab('tareas');projectOpen(9002);projTab('listas');go('proyectos');
              window.sameProjects=JSON.stringify(state.projects);
            }""")
            tabs = page.locator('#project-window-bar').get_by_role('tab')
            expect(tabs).to_contain_text(['PR-9001 Reforma Álamo', 'PR-9002 Vivienda Olivar'])
            if width < 768:
                page.get_by_role('button', name='Abrir menú').click()
            trigger = page.get_by_role('button', name='Buscar proyecto', exact=True)
            expect(trigger).to_be_visible()
            expect(trigger).to_have_text('Buscar proyecto')
            assert '⌘K' not in trigger.locator('xpath=..').inner_text()
            expect(trigger.locator('xpath=..').locator('[data-slot=kbd]')).to_have_count(0)
            trigger.click()

            finder = page.get_by_role('dialog', name='Buscar proyecto', exact=True)
            field = finder.get_by_role('textbox', name='Buscar proyecto', exact=True)
            region = finder.get_by_role('region', name='Proyectos encontrados', exact=True)
            expect(field).to_be_focused()
            expect(field).to_have_value('')
            group = field.locator('xpath=ancestor::*[@data-slot="input-group"][1]')
            expect(group.locator('[data-align=inline-start] svg')).to_be_visible()
            expect(field).to_have_css('border-top-width', '0px')
            expect(field).to_have_css('outline-style', 'none')
            expect(group).to_have_css('background-color', 'rgb(245, 245, 245)')
            expect(group).to_have_css('border-color', 'rgb(212, 212, 212)')
            expect(group).to_have_css('outline-style', 'none')
            expect(group).to_have_css('box-shadow', 'none')
            expect(finder.get_by_text('2 proyectos activos', exact=True)).to_be_visible()
            expect(region.locator('[data-project-id]')).to_have_count(2)
            assert finder.bounding_box()['width'] > (590 if width >= 768 else 330)
            expect(region.get_by_text('Aurora Estudio', exact=True)).to_be_visible()
            expect(region.get_by_text('En progreso', exact=True)).to_be_visible()
            expect(region.get_by_text('PR-9001', exact=True)).to_be_visible()
            image = region.locator('[data-project-id="9001"] img')
            expect(image).to_have_count(1)
            assert image.evaluate('image => image.complete && image.naturalWidth === 360')
            if output and width >= 768:
                page.screenshot(path=str(output / f'buscador-proyectos-{width}.png'))

            field.fill('Aurora Estudio')
            expect(finder.get_by_text('1 proyecto activo', exact=True)).to_be_visible()
            expect(region.locator('[data-project-id]')).to_have_count(1)
            expect(region.get_by_text('Reforma Álamo', exact=True)).to_be_visible()
            expect(region.get_by_text('Reforma histórica', exact=True)).to_have_count(0)
            expect(region.get_by_text('Plantilla Aurora', exact=True)).to_have_count(0)
            clear = finder.get_by_role('button', name='Limpiar búsqueda', exact=True)
            field.press('Tab')
            expect(clear).to_be_focused()
            clear.press('Enter')
            expect(field).to_be_focused()
            expect(field).to_have_value('')
            expect(region.locator('[data-project-id]')).to_have_count(2)
            field.fill('historica')
            expect(finder.get_by_text('0 proyectos activos', exact=True)).to_be_visible()
            expect(region.locator('[data-project-id]')).to_have_count(0)
            field.fill('pr-9002')
            region.get_by_role('link', name='Abrir proyecto PR-9002 Vivienda Olivar', exact=True).click()
            expect(finder).to_be_hidden()
            expect(tabs).to_contain_text(['PR-9001 Reforma Álamo', 'PR-9002 Vivienda Olivar'])
            expect(page.locator('#project-window-bar').get_by_role('tab', selected=True)).to_have_text('PR-9002 Vivienda Olivar')
            assert page.evaluate('state.projTab === "listas"')

            page.keyboard.press('Control+k')
            expect(field).to_be_focused()
            expect(field).to_have_value('')
            field.fill('ALAMO')
            expect(region.get_by_text('Reforma Álamo', exact=True)).to_be_visible()
            field.press('Enter')
            expect(finder).to_be_hidden()
            expect(tabs).to_contain_text(['PR-9001 Reforma Álamo', 'PR-9002 Vivienda Olivar'])
            expect(page.locator('#project-window-bar').get_by_role('tab', selected=True)).to_have_text('PR-9001 Reforma Álamo')
            assert page.evaluate('state.projTab === "tareas"')
            page.keyboard.press('Control+k')
            expect(field).to_have_value('')
            field.fill('Aurora')
            page.evaluate("go('proyectos')")
            expect(finder).to_be_hidden()
            page.keyboard.press('Control+k')
            expect(field).to_have_value('')
            page.keyboard.press('Escape')
            assert page.evaluate('JSON.stringify(state.projects)===sameProjects')
            assert not writes, writes
            assert not errors, errors
            print(f'{width} PASS: original project cards, clear focus, archived count, existing tab, shortcut and context reset', flush=True)
            page.close()
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=5)
