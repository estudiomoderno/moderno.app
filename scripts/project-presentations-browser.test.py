"""Presentations and Edit plan on the isolated app with the same fictitious records."""
import argparse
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
args = argparse.ArgumentParser()
args.add_argument('--baseline', type=Path)
args.add_argument('--captures', type=Path)
args.add_argument('--width', type=int, choices=[1440, 834, 390])
options = args.parse_args()
checkout = options.baseline or repo
expect.set_options(timeout=12000)
setup_ast = ast.parse((repo / 'scripts/shopping-loading-browser.test.py').read_text())
fixture = next(ast.literal_eval(node.value) for node in setup_ast.body if isinstance(node, ast.Assign)
               and any(isinstance(target, ast.Name) and target.id == 'fixture_setup' for target in node.targets))
fixtures = """()=>{
 const p=state.projects[0],pr={id:9201,name:'Dossier ficticio',visible:false,orient:'h',comments:[],pages:[
   {name:'Portada',els:[{t:'text',x:10,y:15,w:65,text:'Propuesta ficticia',size:28,font:'sora',weight:700,color:'#141414'}]},
   {name:'Detalles',els:[]},
 ]};
 p.pres=[pr];
 const surface=document.createElement('canvas'); surface.width=200;surface.height=140;
 const drawing=surface.getContext('2d');drawing.fillStyle='white';drawing.fillRect(0,0,200,140);drawing.strokeRect(20,20,160,100);
 p.files=[{id:'plano-fixture',name:'Plano ficticio.png',type:'image/png',cat:'plano',data:surface.toDataURL(),uploaded:'2026-10-19'}];
 window.originalFile=p.files[0];window.planSource=p.files[0].data;
 projTab('pres');
}"""


def capture(page, label, width):
    if options.captures:
        options.captures.mkdir(parents=True, exist_ok=True)
        suffix = 'antes' if options.baseline else 'despues'
        page.screenshot(path=str(options.captures / f'{label}-{width}-{suffix}.png'), animations='disabled')


def exercise_presentations(page, width):
    if options.baseline:
        expect(page.get_by_text('Dossier ficticio', exact=True)).to_be_visible()
        capture(page, 'presentaciones', width)
        page.get_by_text('Dossier ficticio', exact=True).click()
    else:
        index = page.locator('[data-presentation-index]')
        expect(index.get_by_role('heading', name='Presentaciones')).to_be_visible()
        capture(page, 'presentaciones', width)
        index.get_by_role('button', name='Opciones de Dossier ficticio').click()
        page.get_by_role('menuitem', name='Duplicar', exact=True).click()
        expect(index.get_by_text('Dossier ficticio (copia)', exact=True)).to_be_visible()
        assert page.evaluate('state.projects[0].pres[0].pages!==state.projects[0].pres[1].pages')
        index.get_by_role('button', name='Opciones de Dossier ficticio (copia)').click()
        page.get_by_role('menuitem', name='Eliminar', exact=True).click()
        confirmation = page.get_by_role('alertdialog', name='Confirmar', exact=True)
        confirmation.get_by_role('button', name='Eliminar', exact=True).click()
        assert page.evaluate('state.projects[0].pres.length===1')
        index.get_by_role('button', name='Nueva presentación').click()
        creator = page.get_by_role('dialog', name='Nueva presentación')
        expect(creator).to_be_visible()
        creator.get_by_label('Nombre', exact=True).fill('Presentación auxiliar')
        creator.get_by_role('button', name='Cancelar', exact=True).click()
        assert page.evaluate('state.projects[0].pres.length===1')
        index.get_by_text('Dossier ficticio', exact=True).click()
    expect(page.locator('#presPage')).to_be_visible()
    toolbar = page if options.baseline else page.get_by_role('toolbar', name='Herramientas de presentación')
    if not options.baseline:
        expect(toolbar).to_be_visible()
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    capture(page, 'barra-presentacion', width)
    toolbar.get_by_title('Vertical', exact=True).click()
    assert page.evaluate("presGet().pr.orient==='v'")
    toolbar.get_by_title('Horizontal', exact=True).click()
    assert page.evaluate("presGet().pr.orient==='h'")
    toolbar.get_by_role('button', name='Compartir', exact=True).click()
    assert page.evaluate('presGet().pr.visible===true')
    toolbar.get_by_role('button', name='En portal').click()
    assert page.evaluate('presGet().pr.visible===false')
    toolbar.get_by_role('button', name='Comentarios').click()
    expect(page.locator('#pcTxt')).to_be_visible()
    page.locator('#pcTxt').fill('Comentario ficticio')
    page.get_by_role('button', name='Comentar', exact=True).click()
    assert page.evaluate("presGet().pr.comments.length===1&&presGet().pr.comments[0].txt==='Comentario ficticio'")
    toolbar.get_by_role('button', name='Comentarios').click()
    page.get_by_text('Propuesta ficticia', exact=True).click()
    if not options.baseline:
        selection = page.get_by_role('toolbar', name='Propiedades del elemento')
        expect(selection).to_be_visible()
        selection.get_by_role('button', name='Negrita', exact=True).click()
        assert page.evaluate('presEl().weight===400')
        selection.get_by_role('spinbutton', name='Tamaño del texto en píxeles').fill('24')
        selection.get_by_role('spinbutton', name='Tamaño del texto en píxeles').press('Enter')
        assert page.evaluate('presEl().size===24')
    capture(page, 'propiedades-presentacion', width)
    toolbar.get_by_role('button', name='Insertar').click()
    if options.baseline:
        page.get_by_role('button', name='Texto', exact=True).click()
    else:
        page.get_by_role('menuitem', name='Texto', exact=True).click()
    assert page.evaluate("presGet().pr.pages[0].els.length===2&&presEl().t==='text'")
    toolbar.get_by_role('button', name='Guardar', exact=True).click()
    page.evaluate('persistNow()')
    assert 'Escribe aquí' in page.evaluate("JSON.stringify(JSON.parse(localStorage.getItem(LS_KEY)).state.projects)")
    page.evaluate("presOpen(9001,9201,true)")
    expect(toolbar.get_by_text('Vista del cliente', exact=True)).to_be_visible()
    expect(page.get_by_role('button', name='Insertar', exact=True)).to_have_count(0)
    expect(page.get_by_role('button', name='Guardar', exact=True)).to_have_count(0)
    if not options.baseline:
        page.locator('#presPage').get_by_text('Propuesta ficticia', exact=True).dblclick()
        expect(page.locator('#ptx')).to_be_hidden()
    capture(page, 'presentacion-lectura', width)


def edit_plan(page, width):
    page.evaluate("go('proyecto',9001);projTab('planos')")
    page.get_by_role('button', name='Opciones de Plano ficticio.png').click()
    page.get_by_role('menuitem', name='Editar datos').click()
    dialog = page.locator('.plan-options-editor') if options.baseline else page.get_by_role('dialog', name='Editar plano')
    expect(dialog).to_be_visible()
    capture(page, 'editar-plano', width)
    name = dialog.get_by_label('Nombre del plano', exact=True)
    expect(name).to_have_value('Plano ficticio')
    name.fill('Cambio cancelado')
    dialog.get_by_role('button', name='Cancelar', exact=True).click()
    assert page.evaluate("originalFile.name==='Plano ficticio.png'")
    page.get_by_role('button', name='Opciones de Plano ficticio.png').click()
    page.get_by_role('menuitem', name='Editar datos').click()
    name.fill('Plano revisado')
    dialog.get_by_role('button', name='Guardar', exact=True).click()
    assert page.evaluate("originalFile.name==='Plano revisado.png'&&originalFile===state.projects[0].files[0]&&originalFile.data===planSource")
    page.get_by_role('button', name='Opciones de Plano revisado.png').click()
    page.get_by_role('menuitem', name='Editar datos').click()
    dialog.get_by_role('button', name='Eliminar', exact=True).click()
    confirm = page if options.baseline else page.get_by_role('alertdialog')
    expect(confirm.get_by_role('button', name='Confirmar eliminación', exact=True)).to_be_visible()
    assert page.evaluate('state.projects[0].files.length===1')
    capture(page, 'eliminar-plano', width)
    confirm.get_by_role('button', name='Confirmar eliminación', exact=True).click()
    assert page.evaluate('!state.projects[0].files.length&&state.trash.some(row=>row.data?.f===originalFile)')


with socket.socket() as sock:
    sock.bind(('127.0.0.1', 0))
    port = sock.getsockname()[1]
origin = f'http://127.0.0.1:{port}'
server = subprocess.Popen(['node', 'scripts/dev-server.mjs'], cwd=checkout,
                          env=dict(os.environ, PORT=str(port), SUPABASE_URL='https://chsilowzrtumbcofspwv.supabase.co',
                                   SUPABASE_ANON_KEY='sb_publishable_offline_fixture_only_no_credentials_49'),
                          stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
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
        raise AssertionError('The isolated server did not start')
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=shutil.which('chromium'), args=['--no-sandbox'])
        for width, height in [(1440, 900), (834, 1194), (390, 844)]:
            if options.width and width != options.width:
                continue
            page = browser.new_page(viewport={'width': width, 'height': height}, locale='es-ES', has_touch=width < 1000, reduced_motion='reduce')
            errors = []
            writes = []
            page.on('pageerror', lambda error: errors.append(str(error)))

            def route(request):
                if request.request.method not in ('GET', 'HEAD'):
                    writes.append(request.request.method)
                    request.abort()
                elif request.request.url.startswith(origin + '/'):
                    request.continue_()
                else:
                    request.abort()

            page.route('**/*', route)
            page.goto(origin, wait_until='load')
            page.wait_for_function('!!window.ModernoProjectStudio && !!window.ModernoProfileComponent')
            page.evaluate(fixture)
            page.evaluate(fixtures)
            if width == 834:
                page.evaluate("document.body.classList.add('dark')")
            exercise_presentations(page, width)
            edit_plan(page, width)
            assert not writes, writes
            assert not errors, errors
            print(f'{width}x{height} PASS: presentaciones, vista cliente, edición de plano y conservación de referencias', flush=True)
            page.close()
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=5)
