"""Verify the shared ReUI surfaces and original actions with fictional records."""

import ast
import os
from pathlib import Path
import shutil
import socket
import subprocess
import time
import urllib.request

from playwright.sync_api import expect, sync_playwright


REPO = Path(__file__).resolve().parents[1]
BASELINE = os.getenv('MODERNO_REUI_BASELINE')
CAPTURES = os.getenv('MODERNO_REUI_CAPTURES')
TEST_SUPABASE = 'https://chsilowzrtumbcofspwv.supabase.co'
fixture_module = ast.parse((REPO / 'scripts/shopping-loading-browser.test.py').read_text())
fixture = next(ast.literal_eval(node.value) for node in fixture_module.body if isinstance(node, ast.Assign)
               and any(isinstance(target, ast.Name) and target.id == 'fixture_setup' for target in node.targets))


def capture(page, label, device):
    if CAPTURES:
        path = Path(CAPTURES)
        path.mkdir(exist_ok=True, parents=True)
        page.screenshot(path=path / f'{label}-{device}-{"antes" if BASELINE else "despues"}.png', animations='disabled')


def utilities(page, device):
    page.evaluate("go('utilidades')")
    surface = page.locator('#view' if BASELINE else '[data-reui-utilities]')
    expect(surface.get_by_role('heading', name='Utilidades', exact=True)).to_be_visible()
    for field, value in {'wpAn': '4', 'wpAl': '2.4', 'ptM2': '24', 'bdM2': '10'}.items():
        surface.locator('#' + field).fill(value)
    for field, text in {'wpRes': '2 rollos', 'ptRes': '4.0 L', 'bdRes': '8 cajas'}.items():
        expect(surface.locator('#' + field)).to_contain_text(text)
    capture(page, 'utilidades', device)
    page.evaluate("go('proyecto',9001);projTab('utilidades')")
    expect(surface.get_by_role('heading', name='Utilidades', exact=True)).to_be_visible()
    surface.locator('#ptM2').fill('24')
    expect(surface.locator('#ptRes')).to_contain_text('4.0 L')


def placeholders(page, device):
    for route, title in [('soporte', 'Soporte'), ('tutoriales', 'Tutoriales'), ('conversaciones', 'Conversaciones')]:
        page.evaluate('route=>go(route)', route)
        surface = page.locator('#view' if BASELINE else '[data-reui-unavailable]')
        expect(surface.get_by_role('heading', name=title, exact=True)).to_be_visible()
        expect(surface.get_by_text('Próximamente', exact=True)).to_be_visible()
        if route == 'soporte':
            capture(page, 'soporte', device)


def contact_confirmation(page, device):
    page.evaluate("go('agenda')")
    row_action = page.get_by_role('button', name='Acciones de Cliente ficticio', exact=True)
    expect(row_action).to_be_visible()
    row_action.click()
    page.get_by_role('menuitem', name='Eliminar contacto', exact=True).click()
    confirmation = page.get_by_role('dialog' if BASELINE else 'alertdialog', name='Confirmar', exact=True)
    expect(confirmation).to_contain_text('Cliente ficticio')
    if not BASELINE:
        expect(confirmation.get_by_role('button', name='Cancelar', exact=True)).to_be_focused()
        page.keyboard.press('Escape')
        expect(confirmation).to_be_visible()
    capture(page, 'confirmar-contacto', device)
    confirmation.get_by_role('button', name='Cancelar', exact=True).click()
    expect(confirmation).to_have_count(0)
    expect(row_action).to_be_visible()
    row_action.click()
    page.get_by_role('menuitem', name='Eliminar contacto', exact=True).click()
    confirmation.get_by_role('button', name='Eliminar contacto', exact=True).click()
    expect(row_action).to_have_count(0)
    assert page.evaluate('state.clients.length === 0 && state.projects.length === 1')


def run():
    with socket.socket() as sock:
        sock.bind(('127.0.0.1', 0))
        port = sock.getsockname()[1]
    origin = f'http://127.0.0.1:{port}'
    server = subprocess.Popen(['node', 'scripts/dev-server.mjs'], cwd=BASELINE or REPO,
                              env=dict(os.environ, PORT=str(port), SUPABASE_URL=TEST_SUPABASE,
                                       SUPABASE_ANON_KEY='sb_publishable_isolated_fixture_only'),
                              stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        for _ in range(100):
            try:
                with opener.open(origin, timeout=1) as response:
                    assert 'moderno_pruebas_chsilowzrtumbcofspwv' in response.read().decode()
                break
            except OSError:
                time.sleep(0.05)
        else:
            raise RuntimeError('No se pudo abrir el servidor aislado.')
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(executable_path=shutil.which('chromium'), args=['--no-sandbox'])
            ipad = dict(playwright.devices['iPad Pro 11'])
            del ipad['default_browser_type']
            devices = [('escritorio', {'viewport': {'width': 1440, 'height': 900}}),
                       ('ipad', ipad), ('movil', {'viewport': {'width': 390, 'height': 844}, 'has_touch': True})]
            for name, options in devices:
                page = browser.new_page(locale='es-ES', **options)
                errors, writes = [], []
                page.on('pageerror', lambda error: errors.append(str(error)))

                def route(request):
                    if request.request.method not in ('GET', 'HEAD'):
                        writes.append(request.request.url)
                    if request.request.method in ('GET', 'HEAD') and request.request.url.startswith(origin + '/'):
                        request.continue_()
                    else:
                        request.abort()

                page.route('**/*', route)
                page.goto(origin, wait_until='load')
                page.evaluate(fixture)
                if name != 'escritorio':
                    page.evaluate("document.body.classList.add('dark')")
                utilities(page, name)
                placeholders(page, name)
                contact_confirmation(page, name)
                assert not writes, writes
                assert not errors, errors
                print(name, 'PASS: cálculos, estados vacíos, cancelar y confirmar eliminación de un contacto aislado', flush=True)
                page.close()
            browser.close()
    finally:
        server.terminate()
        server.wait(timeout=5)


if __name__ == '__main__':
    run()
