"""Floating project dock in Moderno Prueba, with fictional records and external requests blocked."""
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

tool_groups = [
    ['Planos', 'Obra', 'Diario de obra'],
    ['Tareas', 'Compras'],
    ['Finanzas', 'Notas', 'Conversaciones', 'Documentos'],
]
tool_assets = {
    'Planos': 'planos', 'Obra': 'obra', 'Diario de obra': 'diario', 'Tareas': 'tareas',
    'Compras': 'listas', 'Finanzas': 'fin', 'Notas': 'notas', 'Conversaciones': 'conversaciones', 'Documentos': 'archivos',
}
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

def dock(page):
    return page.get_by_role('tablist', name='Herramientas del proyecto', exact=True)


def tool(page, name):
    return dock(page).get_by_role('tab', name=name, exact=True)


def dock_frame(page):
    return page.locator('.studio-project-tools').locator('.workbench-dock')


def share_button(page):
    return dock_frame(page).get_by_role('button', name='Compartir', exact=True)


def check_svg(button, asset, selected):
    variant = 'activo' if selected else 'inactivo'
    path = f'/brand/project-tool-icons/{asset}-{variant}.svg'
    icon = button.locator('.workbench-icon')
    image = icon.locator('img')
    expect(image).to_have_attribute('src', path)
    expect(image).to_have_attribute('alt', '')
    expect(icon).to_be_visible()
    styles = icon.evaluate("""async (wrapper, selected)=>{
        const image=wrapper.querySelector('img');
        await image.decode();
        const imageStyle=getComputedStyle(image), wrapperStyle=getComputedStyle(wrapper);
        const darkInactive=document.body.classList.contains('dark') && !selected;
        const source=new URL(image.src).pathname;
        return {
            loaded:image.naturalWidth>0 && image.naturalHeight>0,
            imageSize:image.getBoundingClientRect().width===19 && image.getBoundingClientRect().height===19,
            containment:imageStyle.objectFit==='contain',
            filters:imageStyle.filter==='none' && wrapperStyle.filter==='none',
            presentation:darkInactive
              ? imageStyle.opacity==='0' && wrapperStyle.maskImage.includes(source)
                && wrapperStyle.backgroundColor===getComputedStyle(wrapper.closest('button')).color
              : imageStyle.opacity==='1' && imageStyle.visibility==='visible' && wrapperStyle.maskImage==='none',
            imageMask:imageStyle.maskImage==='none',
        };
    }""", selected)
    assert all(styles.values()), (path, styles)
    bounds = icon.bounding_box()
    button_bounds = button.bounding_box()
    assert bounds['width'] == bounds['height'] == 19, (path, bounds)
    for axis, size in [('x', 'width'), ('y', 'height')]:
        assert abs(bounds[axis] + bounds[size] / 2 - button_bounds[axis] - button_bounds[size] / 2) < .5, path


def check_icon(page, name, selected=None):
    tab = tool(page, name)
    if selected is None:
        state = tab.get_attribute('aria-selected')
        assert state in ('true', 'false'), (name, state)
        selected = state == 'true'
    expect(tab).to_have_attribute('aria-selected', 'true' if selected else 'false')
    check_svg(tab, tool_assets[name], selected)


def check_share(page):
    share = share_button(page)
    expect(share).to_be_visible()
    expect(share).to_be_disabled()
    assert share.evaluate("""button => button.tagName==='BUTTON' && button.disabled
        && !button.closest('[role=tablist]') && !button.hasAttribute('aria-selected')
    """)
    expect(dock(page).get_by_role('button', name='Compartir', exact=True)).to_have_count(0)
    check_svg(share, 'compartir', False)


def disjoint(a, b):
    return (a['x'] + a['width'] <= b['x'] + 1 or b['x'] + b['width'] <= a['x'] + 1
            or a['y'] + a['height'] <= b['y'] + 1 or b['y'] + b['height'] <= a['y'] + 1)


def check_app_frame(page):
    frame = page.locator('#moderno-reui-shell [data-reui-workspace-frame][data-slot=frame]')
    expect(frame).to_be_visible()
    geometry = frame.evaluate("""element=>{
      const bounds=element.getBoundingClientRect();
      const {top,right,bottom,left}=bounds;
      const style=getComputedStyle(element);
      const scroll=element.querySelector('[data-reui-workspace][data-slot=frame-panel] > .main');
      const sidebar=document.querySelector('#moderno-reui-shell [data-slot=sidebar-container] [data-sidebar=sidebar]');
      const borders=['Top','Right','Bottom','Left'].every(side=>
        parseFloat(style['border'+side+'Width'])>0 && style['border'+side+'Color']!=='rgba(0, 0, 0, 0)');
      const navigation=sidebar?.getBoundingClientRect();
      const aligned=!navigation?.width || [top-navigation.top,bottom-navigation.bottom,innerWidth-right-navigation.left]
        .every(delta=>Math.abs(delta)<1);
      const valid=Boolean(scroll) && borders && aligned && parseFloat(style.borderTopLeftRadius)>0
        && left>=0 && right<=innerWidth && top>=0 && bottom<=innerHeight;
      return {valid, bounds:bounds.toJSON(), navigation:navigation?.toJSON(), borders, aligned};
    }""")
    assert geometry['valid'], geometry


def check_geometry(page):
    check_app_frame(page)
    bounds = dock_frame(page).bounding_box()
    area = page.locator('[data-reui-workspace]').bounding_box()
    assert abs((area['x'] + area['width'] / 2) - (bounds['x'] + bounds['width'] / 2)) <= 1, (bounds, area)
    assert bounds['y'] + bounds['height'] <= page.viewport_size['height'] - 10
    assert bounds['x'] >= area['x'] and bounds['x'] + bounds['width'] <= area['x'] + area['width'], (bounds, area)
    for control in page.locator('#moderno-sync-feedback:visible, #moderno-secretario-corner button.fixed, .studio-layout [data-slot=button-group]:visible, .studio-plan-navigation [role=group]:visible').all():
        if control.is_visible():
            target = control.bounding_box()
            assert target and disjoint(bounds, target), (control, bounds, target)
    return bounds


def check_row(page):
    names = [name for group in tool_groups for name in group]
    expect(dock(page).get_by_role('tab')).to_have_text(names)
    groups = dock(page).locator('.workbench-group')
    expect(groups).to_have_count(3)
    for index, names_in_group in enumerate(tool_groups):
        expect(groups.nth(index).get_by_role('tab')).to_have_text(names_in_group)
        expect(groups.nth(index)).to_have_css('border-inline-start-width', '0px' if index == 0 else '1px')
    check_share(page)
    boxes = [tool(page, name).bounding_box() for name in names] + [share_button(page).bounding_box()]
    assert len({round(box['y']) for box in boxes}) == 1
    assert all(left['x'] + left['width'] <= right['x'] for left, right in zip(boxes, boxes[1:]))
    assert all(box['width'] >= 28 for box in boxes)
    for name in names:
        check_icon(page, name)
    active = dock(page).get_by_role('tab', selected=True)
    inactive = dock(page).get_by_role('tab', selected=False).first
    assert active.evaluate('e=>getComputedStyle(e).backgroundColor') != inactive.evaluate('e=>getComputedStyle(e).backgroundColor')
    assert active.evaluate('e=>getComputedStyle(e).color') != inactive.evaluate('e=>getComputedStyle(e).color')


def toggle_width(page, expanded):
    name = 'Desplegar menú lateral' if expanded else 'Comprimir menú lateral'
    page.get_by_role('button', name=name, exact=True).click()
    expect(page.locator('[data-slot=sidebar-gap]')).to_have_css('width', '260px' if expanded else '64px')
    page.wait_for_function(
        "width=>Math.abs(document.querySelector('[data-reui-workspace-frame]').getBoundingClientRect().left-width)<1",
        arg=260 if expanded else 64,
    )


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
        raise AssertionError('No se pudo iniciar Moderno Prueba')

    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or shutil.which('chromium'),
                                    headless=True, args=['--no-sandbox'])
        for width, height in [(1440, 900), (1024, 800), (768, 1024), (767, 1024), (390, 844), (320, 700)]:
            mobile = width < 768
            page = browser.new_page(viewport={'width': width, 'height': height}, has_touch=mobile)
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
            page.wait_for_load_state('load')
            page.evaluate(fixture)
            page.evaluate(records)
            page.evaluate("syncTag('ok', 'Estado de prueba')")
            expect(page.locator('.studio-plan-display h2')).to_have_text('Planta baja.png')
            expect(dock(page)).to_be_visible()
            expect(tool(page, 'Planos')).to_have_attribute('aria-selected', 'true')
            expect(page.locator('#moderno-secretario-corner').get_by_role('button', name='Secretario', exact=True)).to_be_visible()
            expect(page.locator('#moderno-sync-feedback')).to_have_count(0)
            expect(page.locator('#desktop-header [data-slot=breadcrumb]')).to_have_count(0)
            expect(page.get_by_role('navigation', name='Herramientas del proyecto', exact=True)).to_have_count(0)
            expect(page.get_by_role('button', name='Volver a proyectos', exact=True)).to_have_count(0)
            expect(page.locator('#project-window-bar').get_by_role('tab', name='PR-9001 Casa Olivo')).to_be_visible()
            main_menu = page.get_by_role('navigation', name='Menú principal', exact=True)
            if mobile:
                page.get_by_role('button', name='Abrir menú', exact=True).click()
                expect(main_menu).to_be_visible()
                expect(main_menu.get_by_role('button', name='Oficina', exact=True)).to_be_visible()
                page.get_by_role('button', name='Cerrar menú', exact=True).click()
            else:
                expect(main_menu).to_be_visible()
                full = check_geometry(page)
                toggle_width(page, False)
                compact = check_geometry(page)
                assert compact['x'] < full['x'] and abs(compact['y'] - full['y']) <= 1
                toggle_width(page, True)

            for dark, theme in [(False, 'claro'), (True, 'oscuro')]:
                page.evaluate("dark=>document.body.classList.toggle('dark',dark)", dark)
                check_row(page)
                check_geometry(page)
                page.wait_for_function("""()=>{
                    const canvas=document.querySelector('.studio-plan-display .plan-sheet canvas');
                    return canvas?.width===920 && canvas.height===620
                      && canvas.getContext('2d').getImageData(130,200,1,1).data[0]===61;
                }""")
                if width in (1440, 768, 390):
                    if mobile:
                        tool(page, 'Planos').click()
                        expect(page.locator('.studio-plan-sidebar')).to_be_hidden()
                        if dark:
                            zoom_host = page.locator('.studio-plan-display .studio-plan-navigation')
                            expect(zoom_host).not_to_have_css('background-color', 'rgba(0, 0, 0, 0)')
                    capture(page, f'proyectos-{theme}-{width}')
                    if mobile:
                        tool(page, 'Planos').click()
                        expect(page.locator('.studio-plan-sidebar')).to_be_visible()
            page.evaluate("document.body.classList.remove('dark')")
            share = share_button(page)
            assert share.evaluate("""button => {
                button.focus();
                button.click();
                return button.getRootNode().activeElement !== button;
            }""")
            expect(tool(page, 'Planos')).to_have_attribute('aria-selected', 'true')
            expect(page.locator('.overlay.open')).to_have_count(0)
            if not mobile:
                compras = tool(page, 'Compras')
                tip = compras.locator('.workbench-tooltip')
                expect(tip).to_be_hidden()
                compras.hover()
                expect(tip).to_be_visible()
                expect(compras).to_have_css('background-color', 'rgb(245, 245, 245)')
                check_icon(page, 'Compras', selected=False)
                check_icon(page, 'Planos', selected=True)
                page.mouse.move(width - 1, 1)
                tool(page, 'Documentos').press('ArrowRight')
                expect(dock(page).locator('[role=tab]:focus')).to_have_count(1)
                expect(share).not_to_be_focused()
                tool(page, 'Diario de obra').focus()
                tool(page, 'Diario de obra').press('ArrowRight')
                expect(tool(page, 'Tareas')).to_be_focused()
                expect(tool(page, 'Tareas').locator('.workbench-tooltip')).to_be_visible()
                check_icon(page, 'Tareas', selected=False)
                check_icon(page, 'Planos', selected=True)
                page.keyboard.press('Enter')
            else:
                tool(page, 'Tareas').click()
            check_icon(page, 'Planos', selected=False)
            check_icon(page, 'Tareas', selected=True)
            tool(page, 'Compras').click()
            check_icon(page, 'Tareas', selected=False)
            check_icon(page, 'Compras', selected=True)
            lists = page.locator('.shopping-list-index-host')
            salon = lists.get_by_role('button', name='Abrir Salón', exact=True)
            expect(lists.get_by_role('heading', name='Listas de compra', exact=True)).to_be_visible()
            salon.click()
            expect(page.locator('.studio-project-shopping').get_by_text('Mesa de roble', exact=True)).to_be_visible()
            tool(page, 'Compras').click()
            expect(salon).to_be_visible()
            expect(page.locator('.studio-project-shopping')).to_have_count(0)
            salon.click()
            start = check_geometry(page)
            assert dock(page).evaluate("el=>getComputedStyle(el.getRootNode().host).position") == 'fixed'
            search = page.locator('.studio-project-shopping').get_by_role('searchbox', name='Buscar producto por nombre, SKU o proveedor')
            search.fill('lámpara')
            tool(page, 'Obra').click()
            check_icon(page, 'Compras', selected=False)
            check_icon(page, 'Obra', selected=True)
            work = page.locator('.studio-work-gantt').get_by_label('Seguimiento de obra', exact=True)
            expect(work.get_by_text('Preparación de obra', exact=True)).to_be_visible()
            tool(page, 'Compras').click()
            expect(salon).to_be_visible()
            salon.click()
            expect(search).to_have_value('')
            assert check_geometry(page) == start
            search.fill('lámpara')
            page.evaluate('roomMenu(9001,8001)')
            expect(page.locator('.overlay.open')).to_be_visible()
            expect(page.locator('.studio-project-tools')).to_be_hidden()
            check_app_frame(page)
            page.evaluate('closeModal()')
            expect(dock(page)).to_be_visible()
            expect(search).to_have_value('lámpara')

            if width in (1440, 768, 390):
                page.evaluate('projectOpen(9002)')
                expect(page.get_by_role('tab', name='PR-9002 Estudio Norte')).to_have_attribute('aria-selected', 'true')
                expect(tool(page, 'Planos')).to_have_attribute('aria-selected', 'true')
                page.get_by_role('tab', name='PR-9001 Casa Olivo').click()
                expect(tool(page, 'Compras')).to_have_attribute('aria-selected', 'true')
                expect(search).to_have_value('')
                for name, target in [
                    ('Tareas', '.studio-task-board'), ('Diario de obra', '.studio-diary-host'),
                    ('Notas', '.project-notes-frame'), ('Documentos', '.project-drive-frame'),
                    ('Finanzas', '.project-finance-chat-frame:visible'), ('Conversaciones', '.project-finance-chat-frame:visible'),
                ]:
                    tool(page, name).click()
                    check_icon(page, name, selected=True)
                    expect(page.locator(target)).to_be_visible()
                    expect(page.locator('#moderno-secretario-corner').get_by_role('button', name='Secretario', exact=True)).to_be_visible()
                    bounds = check_geometry(page)
                    if name in ('Notas', 'Documentos'):
                        frame = page.locator(target)
                        layout = frame.evaluate("""frame => ({
                            bottom: frame.getBoundingClientRect().bottom,
                            workspaceBottom: document.querySelector('.main').getBoundingClientRect().bottom,
                            clearance: parseFloat(frame.contentDocument.documentElement.style.getPropertyValue('--project-tool-scroll-clearance'))
                        })""")
                        assert abs(layout['bottom'] - layout['workspaceBottom']) <= 1, (name, layout)
                        assert layout['bottom'] - layout['clearance'] <= bounds['y'], (name, layout, bounds)
                    elif 'frame' in target:
                        assert disjoint(bounds, page.locator(target).bounding_box()), target
                    if name == 'Tareas':
                        page.locator(target).get_by_role('button', name='Tarea de prueba', exact=True).click()
                        detail = page.get_by_role('dialog', name='Detalle de tarea', exact=True)
                        expect(detail).to_be_visible()
                        check_app_frame(page)
                        detail.get_by_role('button', name='Cerrar detalle').click()
                        expect(detail).to_have_count(0)
                tool(page, 'Planos').click()
                expect(tool(page, 'Planos')).to_have_attribute('aria-expanded', 'true')
                expect(page.locator('.studio-plan-sidebar')).to_be_visible()
                tool(page, 'Planos').click()
                expect(page.locator('.studio-plan-sidebar')).to_be_hidden()
                zoom = page.locator('.studio-plan-navigation').get_by_role('button', name='Acercar', exact=True)
                expect(zoom).to_be_visible()
                assert disjoint(check_geometry(page), zoom.bounding_box())
                assistant = page.locator('#moderno-secretario-corner')
                assistant.get_by_role('button', name='Secretario', exact=True).click()
                assistant.get_by_role('button', name='Plegar chat', exact=True).click()
                expect(assistant.get_by_role('button', name='Restaurar chat', exact=True)).to_be_visible()
                zoom.click()
                expect(page.locator('.studio-plan-navigation')).to_contain_text('125%')

            page.evaluate("_accessRole='colaborador';state.myRole='colaborador';render()")
            expect(tool(page, 'Finanzas')).to_have_count(0)
            expect(tool(page, 'Conversaciones')).to_have_count(0)
            expect(dock(page).get_by_role('tab')).to_have_count(7)
            check_share(page)
            page.evaluate("go('proyectos')")
            expect(dock(page)).to_have_count(0)
            expect(share_button(page)).to_have_count(0)
            if not mobile:
                expect(main_menu).to_be_visible()
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), width
            assert not writes, writes
            assert not errors, errors
            print(f'{width} PASS: barra flotante, tema, navegación, permisos y espacio para controles', flush=True)
            page.close()
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=5)
