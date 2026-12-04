"""Isolated test of the canvas and the real project renderers in Chromium."""
import base64
import math
import os
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


ROOT = Path(__file__).resolve().parents[1]
URL = os.environ.get('MODERNO_PROJECT_TEST_URL', 'http://127.0.0.1:3000/es/pruebas')
PDF = (ROOT / 'app/brand/vista-proyecto/example.pdf').read_bytes()
PNG = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAGUlEQVR4nGNsmLaFgRTARJLqUQ2jGoaUBgCrMwHqs4NfHwAAAABJRU5ErkJggg==')
DXF = '\n'.join(['0', 'SECTION', '2', 'ENTITIES', '0', 'LINE', '8', 'Muros', '10', '0', '20', '0',
                 '11', '10', '21', '5', '0', 'LINE', '8', 'Muros', '10', '0', '20', '5',
                 '11', '10', '21', '0', '0', 'ENDSEC', '0', 'EOF', '']).encode()


def button(scope, name):
    return scope.get_by_role('button', name=name, exact=True)


def choose(scope, label, value):
    scope.get_by_role('combobox', name=label, exact=True).click()
    scope.get_by_role('option', name=value, exact=True).click()


def paper(frame):
    expect(frame.locator('.pv-paper:not([hidden]) canvas')).to_be_visible(timeout=15000)
    return frame.locator('.pv-paper:not([hidden])')


def point(page, frame, x, y):
    b = paper(frame).bounding_box()
    page.mouse.click(b['x'] + b['width'] * x, b['y'] + b['height'] * y)


def position(frame, mark):
    paper(frame)
    return mark.evaluate("""e=>{
      const b=e.closest('.pv-paper').getBoundingClientRect(),m=e.getBoundingClientRect();
      return [(m.x+m.width/2-b.x)/b.width,(m.y+m.height/2-b.y)/b.height];
    }""")


def same_point(a, b):
    return all(math.isclose(x, y, abs_tol=.005) for x, y in zip(a, b))


def exercise(browser, width, height):
    mobile = width < 700
    ctx = browser.new_context(viewport={'width': width, 'height': height}, has_touch=mobile, accept_downloads=True)
    page = ctx.new_page()
    page.set_default_timeout(10000)
    errors, writes, external = [], [], []
    page.on('pageerror', lambda error: errors.append(str(error)))
    origin = URL.split('/es/')[0]

    def isolate(intercept):
        request = intercept.request
        if request.method not in ('GET', 'HEAD'):
            writes.append(request.url)
            intercept.abort()
        elif not request.url.startswith(origin + '/'):
            external.append(request.url)
            intercept.abort()
        else:
            intercept.continue_()
    page.route('**/*', isolate)
    page.goto(URL)
    frame = page.frame_locator('#project-trial-preview')
    page.evaluate("localStorage.setItem('test-real-state','original'); sessionStorage.setItem('test-real-state','original')")
    expect(frame.get_by_role('heading', name='Casa Lirio')).to_be_visible()
    paper(frame)
    expect(page.locator('#desktop-header')).to_be_hidden()
    assert page.evaluate('sb===null && state.projects.length===0')
    assert page.locator('#project-trial-preview').evaluate('e=>getComputedStyle(e).borderRadius') == '0px'
    assert frame.locator('.pv-paper').evaluate('e=>getComputedStyle(e).boxShadow') == 'none'
    assert frame.locator('.pv-stage').get_attribute('data-grid') in ('false', None)
    expect(frame.locator('.pv-project-dock button')).to_have_count(16)
    dock = frame.locator('.pv-project-dock').bounding_box()
    assert 0 <= dock['x'] and dock['x'] + dock['width'] <= width + 1, dock
    assert dock['y'] + dock['height'] <= height + 1, dock
    assert frame.locator('.pv-shell').evaluate('e=>e.scrollWidth<=e.clientWidth')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    if not mobile:
        sidebar = page.locator('#moderno-reui-shell [data-slot=sidebar][data-state]').first
        expect(sidebar).to_have_attribute('data-state', 'collapsed')
        button(frame, 'Menú principal').click()
        expect(sidebar).to_have_attribute('data-state', 'expanded')
        button(frame, 'Menú principal').click()
        expect(sidebar).to_have_attribute('data-state', 'collapsed')
        page.evaluate("Promise.all(document.getAnimations().map(a=>a.finished.catch(()=>{})))")
    panel = frame.get_by_role('dialog') if mobile else frame.locator('.pv-panel')
    expect(panel).to_have_count(0)
    sofa = frame.locator('.pv-marker[aria-label="Sofá modular"]')
    initial_anchor = position(frame, sofa)
    initial = paper(frame).bounding_box()
    button(frame, 'Ampliar').click()
    assert paper(frame).bounding_box()['width'] > initial['width']
    button(frame, 'Desplazar').click()
    stage = frame.locator('.pv-stage').bounding_box()
    before = paper(frame).bounding_box()
    x, y = stage['x'] + stage['width'] * .49, stage['y'] + stage['height'] * .49
    if mobile:
        touch = ctx.new_cdp_session(page)
        touch.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x, 'y': y}]})
        touch.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': x + 23, 'y': y + 22}]})
        touch.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
    else:
        page.mouse.move(x, y)
        page.mouse.down()
        page.mouse.move(x + 54, y + 38, steps=4)
        page.mouse.up()
    assert abs(paper(frame).bounding_box()['x'] - before['x']) > 10
    assert same_point(initial_anchor, position(frame, sofa))
    button(frame, 'Seleccionar').click()

    stage_box = paper(frame).bounding_box()
    button(frame, 'Compras').click()
    expect(panel.get_by_text('Salón · 1 ud', exact=True)).to_be_visible()
    button(panel, 'Sofá modular').click()
    expect(sofa).to_have_attribute('aria-pressed', 'true')
    assert paper(frame).bounding_box() == stage_box
    if not mobile:
        handle = frame.locator('.pv-panel-handle')
        handle_box = handle.bounding_box()
        old_width = panel.bounding_box()['width']
        page.mouse.move(handle_box['x'], handle_box['y'] + handle_box['height'] / 2)
        page.mouse.down()
        page.mouse.move(handle_box['x'] - 65, handle_box['y'] + handle_box['height'] / 2, steps=5)
        page.mouse.up()
        assert panel.bounding_box()['width'] > old_width + 10
        assert paper(frame).bounding_box() == stage_box
    button(panel, 'Abrir lista completa').click()
    full = frame.frame_locator('.pv-native-frame')
    expect(full.get_by_text('Presupuesto de la estancia', exact=True)).to_be_visible(timeout=18000)
    assert full.locator('html').evaluate("""() => {
      if (sb !== null || window.indexedDB !== undefined || localStorage.getItem('test-real-state')
        || sessionStorage.getItem('test-real-state')) return false;
      localStorage.setItem('test-real-state', 'demo');
      sessionStorage.setItem('test-real-state', 'demo');
      return true;
    }""")
    assert page.evaluate("localStorage.getItem('test-real-state')==='original' && sessionStorage.getItem('test-real-state')==='original'")
    expect(full.get_by_text('980,00 €', exact=True).first).to_be_visible()
    button(full, 'Editar Sofá modular').click()
    expect(full.locator('#itQty')).to_have_value('1')
    full.locator('#itQty').fill('4')
    button(frame, 'Volver al plano').click()
    expect(frame.get_by_text('Guarda o cierra la ventana de edición antes de volver al plano.')).to_be_visible()
    button(full, 'Guardar').click()
    expect(full.locator('#itQty')).to_be_hidden()
    expect(full.get_by_text('3.920,00 €', exact=True).first).to_be_visible()
    button(frame, 'Volver al plano').click()
    expect(frame.locator('.pv-native')).to_have_count(0)
    expect(panel.get_by_text('Salón · 4 ud', exact=True)).to_be_visible()
    expect(button(panel, 'Sofá modular')).to_have_attribute('aria-pressed', 'true')
    assert paper(frame).bounding_box() == stage_box
    button(panel, 'Abrir ficha de Sofá modular').click()
    expect(panel.get_by_text('4', exact=True)).to_be_visible()
    button(panel, 'Añadir otra referencia').click()
    point(page, frame, .46, .42)
    expect(sofa).to_have_count(2)
    expect(frame.locator('.pv-stage')).to_have_attribute('data-tool', 'select')
    sofa.last.click()
    button(panel, 'Mover referencia').click()
    point(page, frame, .49, .43)
    expect(frame.locator('.pv-stage')).to_have_attribute('data-tool', 'select')
    assert same_point((.49, .43), position(frame, sofa.last))
    sofa.last.click()
    button(panel, 'Quitar referencia').click()
    expect(sofa).to_have_count(1)
    expect(panel.get_by_text('4', exact=True)).to_be_visible()
    button(panel, 'Cerrar panel').click()

    button(frame, 'Capas').click()
    expect(button(panel, 'Desbloquear Plano base')).to_have_attribute('aria-pressed', 'true')
    button(panel, 'Ocultar Compras').click()
    expect(sofa).to_have_count(0)
    button(panel, 'Mostrar Compras').click()
    expect(sofa).to_have_count(1)
    switch = panel.get_by_role('switch', name='Cuadrícula')
    expect(switch).not_to_be_checked()
    switch.click()
    expect(frame.locator('.pv-stage')).to_have_attribute('data-grid', 'true')
    switch.click()
    button(panel, 'Cerrar panel').click()
    button(frame, 'Ajustar plano').click()

    button(frame, 'Planos').click()
    button(panel, 'Ver documento completo').click()
    expect(frame.locator('.pv-stage')).to_have_attribute('data-tool', 'select')
    assert same_point(initial_anchor, position(frame, sofa))
    button(panel, 'Definir área de trabajo').click()
    point(page, frame, .18, .21)
    point(page, frame, .83, .8)
    expect(frame.locator('.pv-stage')).to_have_attribute('data-tool', 'select')
    assert same_point(initial_anchor, position(frame, sofa))
    button(frame, 'Comprobar paso junto al sofá').click()
    expect(panel.get_by_role('textbox', name='Observación', exact=True)).to_contain_text('Medir el paso entre el sofá')
    panel.locator('input[type=file]').set_input_files({'name': 'foto-prueba.png', 'mimeType': 'image/png', 'buffer': PNG})
    expect(button(panel, 'Quitar foto')).to_be_visible()
    button(panel, 'Guardar observación').click()
    expect(frame.locator('.pv-save')).to_have_text('Guardado en este navegador')
    button(panel, 'Cerrar panel').click()

    button(frame, 'Tareas').click()
    expect(full.locator('.project-phases')).to_be_visible()
    expect(full.locator('.kanban')).to_be_visible()
    button(frame, 'Volver al plano').click()
    choose(frame, 'Documento', 'Sin plano')
    expect(button(frame, 'Cargar un plano')).to_be_visible()
    button(frame, 'Compras').click()
    expect(panel.get_by_text('Salón · 4 ud', exact=True)).to_be_visible()
    button(panel, 'Cerrar panel').click()

    button(frame, 'Cargar plano de prueba').click()
    panel.locator('input[type=file]').set_input_files({'name': 'fixture-plano.pdf', 'mimeType': 'application/pdf', 'buffer': PDF})
    button(panel, 'Abrir plano').click()
    expect(panel).to_have_count(0)
    paper(frame)
    button(frame, 'Página siguiente').click()
    expect(frame.locator('[aria-label="Página 2 de 2"]')).to_be_visible()
    page.reload()
    paper(frame)
    expect(frame.get_by_role('combobox', name='Documento', exact=True)).to_contain_text('fixture-plano.pdf')
    expect(frame.locator('[aria-label="Página 2 de 2"]')).to_be_visible()
    expect(panel).to_have_count(0)
    button(frame, 'Planos').click()
    with page.expect_download() as download:
        button(panel, 'Descargar original · fixture-plano.pdf').click()
    assert download.value.path().read_bytes() == PDF
    button(panel, 'Cerrar panel').click()
    choose(frame, 'Documento', 'Plano de distribución.pdf')
    paper(frame)
    button(frame, 'Comprobar paso junto al sofá').click()
    expect(panel.get_by_role('img', name='foto-prueba.png', exact=True)).to_be_visible()
    button(panel, 'Cerrar panel').click()
    button(frame, 'Compras').click()
    expect(panel.get_by_text('Salón · 4 ud', exact=True)).to_be_visible()
    button(panel, 'Cerrar panel').click()

    if not mobile:
        button(frame, 'Cargar plano de prueba').click()
        panel.locator('input[type=file]').set_input_files({'name': 'fixture-plano.dxf', 'mimeType': 'application/dxf', 'buffer': DXF})
        button(panel, 'Abrir plano').click()
        expect(panel).to_have_count(0)
        paper(frame)
        button(frame, 'Capas').click()
        expect(panel.get_by_text('Capas nativas DXF')).to_be_visible()
        button(panel, 'Ocultar Muros').click()
        expect(button(panel, 'Mostrar Muros')).to_have_attribute('aria-pressed', 'false')
        button(panel, 'Cerrar panel').click()
    button(frame, 'Restablecer prueba').click()
    button(frame.get_by_role('alertdialog'), 'Restablecer prueba').click()
    expect(frame.get_by_role('alertdialog')).to_have_count(0)
    paper(frame)
    expect(frame.get_by_role('combobox', name='Documento')).to_contain_text('Plano de distribución.pdf')
    button(frame, 'Compras').click()
    expect(panel.get_by_text('Salón · 1 ud', exact=True)).to_be_visible()
    assert not errors, errors
    assert not writes, writes
    assert not external, external
    ctx.close()


if __name__ == '__main__':
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.environ.get('CHROMIUM_BIN', '/usr/bin/chromium'), args=['--no-sandbox'])
        for width, height in ((1440, 900), (390, 844), (320, 750)):
            exercise(browser, width, height)
            print(f'Vista proyecto integrada · {width}px OK', flush=True)
        browser.close()
