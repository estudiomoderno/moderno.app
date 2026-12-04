"""Browser regression test for the fictional Moderno Prueba preview. No screenshots."""
import base64
import math
import os
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


ROOT = Path(__file__).resolve().parents[1]
URL = os.environ.get('MODERNO_PROJECT_TEST_URL', 'http://127.0.0.1:3000/es/vista-proyecto')
PDF = (ROOT / 'app/brand/vista-proyecto/example.pdf').read_bytes()
PNG = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAGUlEQVR4nGNsmLaFgRTARJLqUQ2jGoaUBgCrMwHqs4NfHwAAAABJRU5ErkJggg==')
DXF = '\n'.join(['0', 'SECTION', '2', 'ENTITIES', '0', 'LINE', '8', 'Muros', '10', '0', '20', '0',
                 '11', '10', '21', '5', '0', 'LINE', '8', 'Muros', '10', '0', '20', '5',
                 '11', '10', '21', '0', '0', 'ENDSEC', '0', 'EOF', '']).encode()


def paper(page):
    canvas = page.locator('.pv-paper:not([hidden]) canvas')
    expect(canvas).to_be_visible(timeout=12000)
    return page.locator('.pv-paper:not([hidden])')


def button(page, name):
    return page.get_by_role('button', name=name, exact=True)


def normalized_position(page, marker):
    area = paper(page).bounding_box()
    box = marker.bounding_box()
    return ((box['x'] + box['width'] / 2 - area['x']) / area['width'],
            (box['y'] + box['height'] / 2 - area['y']) / area['height'])


def same_point(before, after):
    return all(math.isclose(a, b, abs_tol=.005) for a, b in zip(before, after))


def choose(container, page, label, value):
    container.get_by_role('combobox', name=label, exact=True).click()
    option = page.get_by_role('option', name=value, exact=True)
    expect(option).to_be_visible()
    option.click()


def assert_fits(page):
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    assert page.locator('.pv-viewport').bounding_box()['height'] > 170
    viewport = page.viewport_size
    for ctrl in page.locator('.pv-tools button').all():
        bounds = ctrl.bounding_box()
        assert bounds and bounds['x'] >= 0 and bounds['x'] + bounds['width'] <= viewport['width'] + 1
        assert bounds['y'] + bounds['height'] <= viewport['height'] + 1


def exercise(browser, mobile):
    viewport = {'width': 390 if mobile else 1440, 'height': 844 if mobile else 900}
    ctx = browser.new_context(viewport=viewport, is_mobile=mobile, has_touch=mobile, accept_downloads=True)
    page = ctx.new_page()
    page.set_default_timeout(7000)
    errors = []
    external = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('response', lambda response: errors.append(f'{response.status} {response.url}') if response.status >= 400 else None)
    page.on('request', lambda request: external.append(request.url) if not request.url.startswith(URL.split('/es/')[0]) and request.url.startswith('http') else None)
    page.goto(URL)
    paper(page)
    assert_fits(page)
    panel = page.get_by_role('dialog') if mobile else page.locator('.pv-panel')
    expect(panel).to_have_count(0)
    sofa = button(page, 'Sofá modular')
    initial = normalized_position(page, sofa)
    initial_box = paper(page).bounding_box()
    button(page, 'Ampliar').click()
    assert paper(page).bounding_box()['width'] > initial_box['width']
    assert same_point(initial, normalized_position(page, sofa))
    button(page, 'Desplazar').click()
    canvas_box = page.locator('.pv-viewport').bounding_box()
    x = canvas_box['x'] + canvas_box['width'] * .5
    y = canvas_box['y'] + canvas_box['height'] * .57
    before_pan = paper(page).bounding_box()
    if mobile:
        cdp = ctx.new_cdp_session(page)
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x, 'y': y}]})
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': x + 36, 'y': y + 32}]})
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
    else:
        page.mouse.move(x, y)
        page.mouse.down()
        page.mouse.move(x + 70, y + 45, steps=6)
        page.mouse.up()
    assert abs(paper(page).bounding_box()['x'] - before_pan['x']) > 10
    assert same_point(initial, normalized_position(page, sofa))
    button(page, 'Seleccionar').click()
    before = paper(page).bounding_box()
    button(page, 'Capas').click()
    expect(panel.get_by_role('heading', name='Capas')).to_be_visible()
    expect(panel.get_by_role('switch', name='Compras')).to_be_checked()
    panel.get_by_role('switch', name='Compras').click()
    expect(page.locator('.pv-marker[aria-label="Sofá modular"]')).to_have_count(0)
    panel.get_by_role('switch', name='Compras').click()
    expect(page.locator('.pv-marker[aria-label="Sofá modular"]')).to_be_visible()
    button(panel, 'Cerrar panel').click()
    expect(panel).to_have_count(0)
    assert same_point(initial, normalized_position(page, sofa))
    assert paper(page).bounding_box() == before
    button(page, 'Ajustar a pantalla').click()

    sofa.click()
    expect(panel.get_by_text('Propiedades de la compra')).to_be_visible()
    button(panel, 'Editar Cantidad').click()
    panel.get_by_role('spinbutton', name='Cantidad', exact=True).fill('3')
    button(panel, 'Guardar Cantidad').click()
    expect(panel.get_by_text('3', exact=True)).to_be_visible()
    button(panel, 'Mover referencia').click()
    expect(panel).to_have_count(0)
    paper(page).click(position={'x': paper(page).bounding_box()['width'] * .25, 'y': paper(page).bounding_box()['height'] * .6})
    expect(page.get_by_text('Referencia guardada.', exact=True)).to_be_visible()
    expect(page.locator('.pv-stage')).to_have_attribute('data-tool', 'select')
    pos = normalized_position(page, sofa)
    assert same_point((.25, .6), pos), (pos, sofa.get_attribute('style'), paper(page).bounding_box())
    sofa.click()
    button(panel, 'Quitar referencia').click()
    expect(sofa).to_have_count(0)
    expect(panel.get_by_text('3', exact=True)).to_be_visible()
    button(panel, 'Volver al listado').click()
    panel.get_by_role('textbox', name='Buscar compras').fill('Sofá')
    expect(button(panel, 'Abrir Sofá modular')).to_be_visible()
    expect(button(panel, 'Abrir Lámpara colgante')).to_have_count(0)
    choose(panel, page, 'Filtrar por estado', 'Recibido')
    expect(panel.get_by_text('No hay compras que coincidan.').filter(visible=True)).to_be_visible()
    choose(panel, page, 'Filtrar por estado', 'Pedido')
    if not mobile:
        button(panel, 'Editar Cantidad de Sofá modular').click()
    quantity = panel.get_by_role('spinbutton' if mobile else 'textbox', name='Cantidad de Sofá modular', exact=True)
    quantity.fill('0')
    if mobile:
        button(panel, 'Guardar cambios').click()
    expect(panel.get_by_role('alert')).to_contain_text('mayor que cero')
    quantity.fill('4')
    if not mobile:
        quantity.press('Enter')
    button(panel, 'Guardar cambios').click()
    expect(panel.get_by_text('Sin cambios pendientes')).to_be_visible()
    button(panel, 'Abrir Sofá modular').click()
    expect(panel.get_by_text('4', exact=True)).to_be_visible()
    button(panel, 'Colocar referencia').click()
    area = paper(page).bounding_box()
    paper(page).click(position={'x': area['width'] * .28, 'y': area['height'] * .5})
    expect(sofa).to_be_visible()
    sofa.click()

    button(panel, 'Registrar observación').click()
    expect(panel.get_by_role('combobox', name='Producto relacionado', exact=True)).to_contain_text('Sofá modular')
    panel.get_by_role('textbox', name='Nombre', exact=True).fill('Revisar tapizado')
    panel.get_by_role('textbox', name='Observación', exact=True).fill('Prueba ficticia de seguimiento en el salón.')
    choose(panel, page, 'Estado', 'En revisión')
    choose(panel, page, 'Tarea relacionada', 'Revisar acabados')
    panel.locator('input[type=file]').set_input_files({'name': 'foto-prueba.png', 'mimeType': 'image/png', 'buffer': PNG})
    expect(button(panel, 'Quitar foto')).to_be_visible()
    button(panel, 'Guardar y colocar').click()
    expect(panel).to_have_count(0)
    area = paper(page).bounding_box()
    paper(page).click(position={'x': area['width'] * .58, 'y': area['height'] * .62})
    marker = button(page, 'Revisar tapizado')
    expect(marker).to_be_visible()
    marker.click()
    expect(panel.get_by_role('img', name='foto-prueba.png', exact=True)).to_be_visible()
    expect(panel.get_by_role('combobox', name='Estado', exact=True)).to_contain_text('En revisión')
    button(panel, 'Volver al listado').click()
    expect(panel.get_by_role('heading', name='Historial de la visita')).to_be_visible()
    expect(panel.get_by_text('Revisar tapizado', exact=True)).to_be_visible()
    button(panel, 'Volver al listado').click()
    button(panel, 'Iniciar visita').click()
    panel.get_by_role('textbox', name='Nombre de la visita').fill('Visita de comprobación')
    button(panel, 'Crear visita').click()
    expect(panel.get_by_text('Visita de comprobación')).to_be_visible()
    button(panel, 'Cerrar panel').click()

    button(page, 'Cargar plano de prueba').click()
    panel.locator('input[type=file]').set_input_files({'name': 'fixture-plano.pdf', 'mimeType': 'application/pdf', 'buffer': PDF})
    button(panel, 'Abrir plano').click()
    expect(panel).to_have_count(0)
    expect(page.get_by_role('combobox', name='Documento', exact=True)).to_contain_text('fixture-plano.pdf')
    paper(page)
    button(page, 'Página siguiente').click()
    expect(page.locator('[aria-label="Página 2 de 2"]')).to_be_visible()
    paper(page)
    page.reload()
    paper(page)
    expect(page.get_by_role('combobox', name='Documento', exact=True)).to_contain_text('fixture-plano.pdf')
    expect(page.locator('[aria-label="Página 2 de 2"]')).to_be_visible()
    expect(panel).to_have_count(0)
    button(page, 'Planos').click()
    with page.expect_download() as download:
        button(panel, 'Descargar original · fixture-plano.pdf').click()
    assert download.value.path().read_bytes() == PDF
    button(panel, 'Cerrar panel').click()

    if not mobile:
        button(page, 'Cargar plano de prueba').click()
        panel.locator('input[type=file]').set_input_files({'name': 'fixture-plano.dxf', 'mimeType': 'application/dxf', 'buffer': DXF})
        button(panel, 'Abrir plano').click()
        expect(panel).to_have_count(0)
        expect(page.get_by_role('combobox', name='Documento', exact=True)).to_contain_text('fixture-plano.dxf')
        paper(page)
        assert page.get_by_role('button', name='Página siguiente', exact=True).count() == 0

    choose(page, page, 'Documento', 'Plano de distribución.pdf')
    paper(page)
    expect(marker).to_be_visible()
    marker.click()
    expect(panel.get_by_role('img', name='foto-prueba.png', exact=True)).to_be_visible()
    button(panel, 'Cerrar panel').click()
    for width in ([320, 390, 430] if mobile else [768, 1440]):
        page.set_viewport_size({'width': width, 'height': viewport['height']})
        assert_fits(page)
        assert same_point((.58, .62), normalized_position(page, marker))
    button(page, 'Modo oscuro').click()
    expect(page.locator('html')).to_have_class('style-nova dark')
    button(page, 'Restablecer prueba').click()
    button(page.get_by_role('alertdialog'), 'Restablecer prueba').click()
    expect(page.get_by_role('alertdialog')).to_have_count(0)
    expect(page.get_by_text('Prueba restablecida.', exact=True)).to_be_visible()
    expect(marker).to_have_count(0)
    page.reload()
    paper(page)
    expect(sofa).to_be_visible()
    actual = normalized_position(page, sofa)
    assert same_point(initial, actual), (initial, actual, sofa.get_attribute('style'), page.locator('.pv-paper:not([hidden])').bounding_box())
    assert not errors, errors
    assert not external, external
    ctx.close()


if __name__ == '__main__':
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.environ.get('CHROMIUM_BIN', '/usr/bin/chromium'), args=['--no-sandbox'])
        for mobile in (False, True):
            exercise(browser, mobile)
            print('Vista proyecto · ' + ('móvil' if mobile else 'escritorio y tablet') + ' OK')
        browser.close()
