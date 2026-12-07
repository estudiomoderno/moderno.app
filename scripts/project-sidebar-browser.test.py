"""Sidebar 2 in Moderno Prueba, with fictional records and external requests blocked."""
import ast
import os
from pathlib import Path
import shutil
import socket
import subprocess
import sys
import time
import urllib.request

from playwright.sync_api import expect, sync_playwright

repo = Path(__file__).resolve().parents[1]
output = Path(sys.argv[1]) if len(sys.argv) > 1 else None
if output:
    output.mkdir(parents=True, exist_ok=True)
module = ast.parse((repo / 'scripts/shopping-loading-browser.test.py').read_text())
fixture = next(ast.literal_eval(node.value) for node in module.body if isinstance(node, ast.Assign)
               and any(isinstance(target, ast.Name) and target.id == 'fixture_setup' for target in node.targets))

with socket.socket() as sock:
    sock.bind(('127.0.0.1', 0))
    port = sock.getsockname()[1]
origin = f'http://127.0.0.1:{port}'
server = subprocess.Popen(
    ['node', 'scripts/dev-server.mjs'], cwd=repo,
    env=dict(os.environ, PORT=str(port), SUPABASE_URL='https://chsilowzrtumbcofspwv.supabase.co',
             SUPABASE_ANON_KEY='sb_publishable_offline_fixture_only_no_credentials_49'),
    stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
)

tools = ['Planos', 'Tareas', 'Compras', 'Obra', 'Diario de obra', 'Notas', 'Documentos', 'Finanzas', 'Conversaciones']
records = """()=>{
    ESTUDIO_ID='fixture-sidebar-project';
    const p=state.projects[0];
    p.name='Casa Olivo';
    p.notes='Briefing del proyecto de prueba';
    const plan=document.createElement('canvas');
    plan.width=920;plan.height=620;
    const pen=plan.getContext('2d');
    pen.fillStyle='#fff';pen.fillRect(0,0,920,620);
    pen.strokeStyle='#3d4149';pen.lineWidth=7;pen.strokeRect(130,100,660,390);
    pen.lineWidth=5;pen.beginPath();
    for(const [x,y,a,b] of [[420,100,420,290],[130,310,385,310],[460,310,790,310],[632,310,632,490]]){
      pen.moveTo(x,y);pen.lineTo(a,b);
    }
    pen.stroke();
    pen.fillStyle='#545761';pen.font='18px sans-serif';
    for(const [name,x,y] of [['Salón',236,207],['Comedor',570,207],['Dormitorio',225,398],['Cocina',500,398],['Baño',678,398]]){
      pen.fillText(name,x,y);
    }
    p.files=[{id:'planta-baja',name:'Planta baja.png',type:'image/png',cat:'plano',data:plan.toDataURL(),date:'2026-12-01'}];
    p.rooms[0].name='Salón';
    Object.assign(p.rooms[0].sections[0],{name:'Mobiliario',items:[
      {name:'Mesa de roble',price:390,qty:1,unit:'ud',status:'Pendiente',supplier:'Taller ficticio',sku:'MES-01'},
      {name:'Lámpara de pared',price:120,qty:2,unit:'ud',status:'Pendiente',supplier:'Taller ficticio',sku:'LAM-01'}
    ]});
    p.obraF=[
      {id:'preparacion',name:'Preparación de obra',start:'2026-12-01',end:'2026-12-08',items:[
        {id:'replanteo',t:'Replanteo',start:'2026-12-01',end:'2026-12-04',done:true},
        {id:'proteccion',t:'Protección de suelos',start:'2026-12-05',end:'2026-12-08',done:false}]},
      {id:'montaje',name:'Montaje',start:'2026-12-09',end:'2026-12-18',items:[
        {id:'muebles',t:'Instalación de mobiliario',start:'2026-12-09',end:'2026-12-15',done:false}]}
    ];
    p.tasks=[{id:1,title:'Tarea de prueba',col:'pend'}];
    state.projects.push({...structuredClone(p),id:9002,num:'PR-9002',name:'Estudio Norte'});
    projTab('planos');
}"""

def capture(page, name):
    if output:
        page.evaluate("document.activeElement?.blur()")
        page.mouse.move(page.viewport_size['width']-1, page.viewport_size['height']-1)
        page.evaluate("document.fonts.ready")
        page.screenshot(path=str(output / (name + '.png')), animations='disabled')

def drawer(page):
    return page.get_by_role('navigation', name='Herramientas del proyecto', exact=True)

def tool(page, name):
    return drawer(page).get_by_role('button', name=name, exact=True)

def expect_sections(page):
    expect(drawer(page).locator('[data-slot=sidebar-menu-button]')).to_have_text(tools)
    expect(page.get_by_role('navigation', name='Menú principal', exact=True)).to_have_count(0)
    expect(page.locator('.studio-project-tools,.studio-plan-dock')).to_have_count(0)
    expect(page.locator('#desktop-header [data-slot=breadcrumb]')).to_have_count(0)
    expect(page.get_by_role('tablist', name='Proyectos abiertos', exact=True, include_hidden=True)).to_be_visible()

def set_expanded(page, expanded):
    label = 'Desplegar menú lateral' if expanded else 'Comprimir menú lateral'
    page.get_by_role('button', name=label, exact=True).click()
    panel = page.locator('#moderno-reui-shell [data-slot=sidebar-gap]')
    expect(panel).to_have_css('width', '256px' if expanded else '48px')
    page.wait_for_function(
        "width=>Math.abs(document.querySelector('[data-reui-workspace]').getBoundingClientRect().left-width)<1",
        arg=256 if expanded else 48,
    )

def return_to_projects(page, open_projects):
    page.get_by_role('button', name='Volver a proyectos', exact=True).click()
    expect(page).to_have_url(origin + '/es/proyectos')
    expect(page.locator('#projects-overview')).to_be_visible()
    expect(drawer(page)).to_have_count(0)
    expect(page.get_by_role('navigation', name='Menú principal', exact=True)).to_be_visible()
    tabs = page.locator('#project-window-bar').get_by_role('tab', include_hidden=True)
    expect(tabs).to_have_text(open_projects)
    for tab in tabs.all():
        expect(tab).to_have_attribute('aria-selected', 'false')

try:
    http = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    for _ in range(120):
        try:
            with http.open(origin, timeout=1) as response:
                html = response.read().decode()
                assert 'moderno_pruebas_chsilowzrtumbcofspwv' in html
            break
        except OSError:
            time.sleep(.05)
    else:
        raise AssertionError('No se pudo iniciar Moderno Prueba')

    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or shutil.which('chromium'),
                                    headless=True, args=['--no-sandbox'])
        for width, height in [(1440, 900), (768, 1024), (390, 844)]:
            page = browser.new_page(viewport={'width': width, 'height': height})
            page.emulate_media(reduced_motion='reduce')
            errors, writes = [], []
            page.on('pageerror', lambda error: errors.append(error.stack))

            def route(request):
                url = request.request.url
                if url.startswith('data:'):
                    request.continue_()
                elif not url.startswith(origin + '/'):
                    request.abort()
                elif request.request.method not in ('GET', 'HEAD'):
                    writes.append(request.request.method)
                    request.abort()
                else:
                    request.continue_()

            page.route('**/*', route)
            page.goto(origin, wait_until='networkidle')
            page.evaluate(fixture)
            page.evaluate(records)
            expect(page.locator('.studio-plan-display h2')).to_have_text('Planta baja.png')

            if width < 768:
                opener = page.get_by_role('button', name='Abrir menú', exact=True)
                opener.click()
                expect_sections(page)
                expect(page.locator('[data-slot=sidebar][data-mobile=true]')).to_be_visible()
                assert tool(page, 'Compras').evaluate("""button=>{
                    const box=button.getBoundingClientRect();
                    return button.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2));
                }""")
                capture(page, 'movil-planos')
                tool(page, 'Compras').click()
                expect(drawer(page)).to_have_count(0)
                expect(page.locator('.studio-project-shopping').get_by_text('Mesa de roble', exact=True)).to_be_visible()
                opener.click()
                expect(tool(page, 'Compras')).to_have_attribute('aria-current', 'page')
                return_to_projects(page, ['PR-9001 Casa Olivo'])
                page.get_by_role('button', name='Cerrar menú', exact=True).click()
                page.get_by_role('tab', name='PR-9001 Casa Olivo').click()
                expect(page.locator('.studio-project-shopping').get_by_text('Mesa de roble', exact=True)).to_be_visible()
                opener.click()
                expect_sections(page)
                expect(tool(page, 'Compras')).to_have_attribute('aria-current', 'page')
                page.get_by_role('button', name='Cerrar menú', exact=True).click()
            else:
                expect_sections(page)
                expect(tool(page, 'Planos')).to_have_attribute('aria-current', 'page')
                expect(page.locator('.studio-plan-sidebar')).to_be_visible()
                gap = page.locator('#moderno-reui-shell [data-slot=sidebar-gap]')
                expect(gap).to_have_css('width', '256px')
                for name, slug, content in [
                    ('Planos', 'planos', page.locator('.studio-plan-sidebar')),
                    ('Compras', 'compras', page.locator('.studio-project-shopping').get_by_text('Mesa de roble', exact=True)),
                    ('Obra', 'obra', page.locator('.studio-work-gantt').get_by_role('button', name='Preparación de obra', exact=True)),
                ]:
                    if name != 'Planos':
                        tool(page, name).press('Enter')
                    expect(content).to_be_visible()
                    expect(tool(page, name)).to_have_attribute('aria-current', 'page')
                    if width == 1440:
                        capture(page, slug+'-expandido')
                    set_expanded(page, False)
                    expect(tool(page, name)).to_have_css('width', '32px')
                    expect(tool(page, name).locator('svg')).to_have_css('width', '16px')
                    tool(page, name).hover()
                    tip = page.locator('[data-slot=tooltip-content]').filter(has_text=name)
                    expect(tip).to_be_visible()
                    page.mouse.move(width-2, height-2)
                    expect(tip).to_be_hidden()
                    if width == 1440:
                        capture(page, slug+'-contraido')
                        if name == 'Planos' or name == 'Obra':
                            page.evaluate("document.body.classList.add('dark')")
                            capture(page, slug+'-oscuro-contraido')
                            page.evaluate("document.body.classList.remove('dark')")
                    set_expanded(page, True)
                    expect(content).to_be_visible()

                tool(page, 'Compras').click()
                search = page.locator('.studio-project-shopping').get_by_role('searchbox', name='Buscar producto por nombre, SKU o proveedor')
                search.fill('lámpara')
                tool(page, 'Obra').click()
                tool(page, 'Compras').click()
                expect(search).to_have_value('lámpara')
                page.get_by_role('button', name='Abrir otro proyecto', exact=True).click()
                page.get_by_role('combobox', name='Buscar proyecto para abrir', exact=True).fill('9002')
                page.get_by_role('option', name='PR-9002 Estudio Norte', exact=True).click()
                expect(page.get_by_role('tab', name='PR-9002 Estudio Norte')).to_have_attribute('aria-selected', 'true')
                tool(page, 'Obra').click()
                expect(tool(page, 'Obra')).to_have_attribute('aria-current', 'page')
                set_expanded(page, False)
                expect_sections(page)
                titles = ['PR-9001 Casa Olivo', 'PR-9002 Estudio Norte']
                return_to_projects(page, titles)
                page.get_by_role('tab', name='PR-9001 Casa Olivo').click()
                expect_sections(page)
                expect(tool(page, 'Compras')).to_have_attribute('aria-current', 'page')
                expect(search).to_have_value('lámpara')
                set_expanded(page, True)
                return_to_projects(page, titles)
                page.get_by_role('tab', name='PR-9002 Estudio Norte').click()
                expect(tool(page, 'Obra')).to_have_attribute('aria-current', 'page')
                expect(page.locator('.studio-work-gantt')).to_be_visible()

                for name, target in [
                    ('Tareas', '.studio-task-board'), ('Diario de obra', '.studio-diary-host'),
                    ('Notas', '.project-notes-frame'), ('Documentos', '.project-drive-frame'),
                    ('Finanzas', '.project-finance-chat-frame:visible'), ('Conversaciones', '.project-finance-chat-frame:visible'),
                ]:
                    tool(page, name).click()
                    expect(tool(page, name)).to_have_attribute('aria-current', 'page')
                    expect(page.locator(target)).to_be_visible()
                tool(page, 'Planos').click()
                expect(tool(page, 'Planos')).to_have_attribute('aria-expanded', 'true')
                tool(page, 'Planos').click()
                expect(page.locator('.studio-plan-sidebar')).to_be_hidden()
                tool(page, 'Planos').click()
                expect(page.locator('.studio-plan-sidebar')).to_be_visible()
                page.evaluate("_accessRole='colaborador';state.myRole='colaborador';render()")
                expect(tool(page, 'Finanzas')).to_have_count(0)
                expect(tool(page, 'Conversaciones')).to_have_count(0)
                page.evaluate("go('proyectos')")
                expect(drawer(page)).to_have_count(0)
                expect(page.get_by_role('navigation', name='Menú principal', exact=True)).to_be_visible()

            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), width
            assert not writes, writes
            assert not errors, errors
            print(f'{width} PASS: navegación lateral, vistas, controles y permisos', flush=True)
            page.close()
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=5)
