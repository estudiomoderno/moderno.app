"""Cashflow Trend with fictitious forecast records and an offline backend."""
import ast
import os
import re
import shutil
import socket
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


repo = Path(__file__).resolve().parents[1]
output = Path(sys.argv[1]) if len(sys.argv) > 1 else None
if output:
    output.mkdir(parents=True, exist_ok=True)


def fixture(filename, name):
    nodes = ast.parse((repo / 'scripts' / filename).read_text()).body
    return next(ast.literal_eval(node.value) for node in nodes if isinstance(node, ast.Assign)
                and any(isinstance(target, ast.Name) and target.id == name for target in node.targets))


with socket.socket() as sock:
    sock.bind(('127.0.0.1', 0))
    port = sock.getsockname()[1]
origin = f'http://127.0.0.1:{port}'
server = subprocess.Popen(['node', 'scripts/dev-server.mjs'], cwd=repo, stdout=subprocess.DEVNULL,
                          stderr=subprocess.DEVNULL, env=dict(os.environ, PORT=str(port),
                          SUPABASE_URL='https://finance-cashflow-fixture.supabase.co',
                          SUPABASE_ANON_KEY='sb_publishable_offline_cashflow_fixture'))

try:
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    for _ in range(100):
        try:
            with opener.open(origin, timeout=1) as response:
                assert 'moderno_pruebas_finance-cashflow-fixture' in response.read().decode()
            break
        except OSError:
            time.sleep(.05)
    else:
        raise AssertionError('Official isolated server unavailable')

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=shutil.which('chromium'), args=['--no-sandbox'])
        for width, height in ((1440, 1000), (1024, 768), (820, 900), (390, 844)):
            page = browser.new_page(viewport={'width': width, 'height': height}, locale='es-ES',
                                    has_touch=width < 901, reduced_motion='reduce')
            errors, writes = [], []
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
            page.evaluate(fixture('shopping-loading-browser.test.py', 'fixture_setup'))
            page.evaluate(fixture('finance-redesign-browser.test.py', 'finance_setup'))
            page.evaluate('''() => {
              const project=state.projects[0];
              project.payPlan.push(
                {id:503,concept:'Otra entrada diciembre',amount:800,due:'2026-12-20'},
                {id:504,concept:'Hito sin fecha',amount:450,due:''},
                {id:505,concept:'Hito ya facturado',amount:11999,due:'2026-12-21',invRef:'F-0101'},
              );
              state.projects.push({...structuredClone(project),id:9002,num:'PR-9002',status:'Archivado',
                payPlan:[{id:506,concept:'Cobro de proyecto archivado',amount:6000,due:'2026-12-22'}]});
              state.projects.push({...structuredClone(project),id:9003,num:'PR-9003',brand:'em',
                payPlan:[{id:507,concept:'Cobro de otro espacio',amount:330,due:'2026-12-23'}]});
              state.brandFilter='cm';
              go('prevision');window.financeBaseline=financeRecords();
              ModernoAppLoading.refresh();
            }''')
            expect(page.locator('html')).not_to_have_class(re.compile(r'\bapp-boot\b'), timeout=20000)
            host = page.locator('[data-finance-forecast-cashflow]')
            expect(host.get_by_role('heading', name='Previsión de cobros')).to_be_visible()
            chart = host.locator('[data-slot=chart]')
            expect(chart.locator('svg.recharts-surface')).to_be_visible()
            expect(host.locator('[data-finance-forecast-total]')).to_have_text('5.800,00 €')
            expect(host.locator('[data-slot=frame-panel]').get_by_text('Hitos sin fecha prevista', exact=False)).to_contain_text('450,00 €')
            table = host.get_by_role('table', name='Cobros previstos por mes')
            expect(table.get_by_role('columnheader')).to_have_text(['Mes', 'Cobros previstos'])
            expect(table.get_by_role('row', name=re.compile('diciembre de 2026.*4.000,00'))).to_be_visible()
            expect(table.get_by_role('row', name=re.compile('enero de 2027.*1.800,00'))).to_be_visible()
            assert chart.evaluate('e=>e.getBoundingClientRect().right<=innerWidth+1')
            json = host.evaluate('node=>JSON.parse(node.dataset.financeForecastCashflow)')
            assert [(month['key'], month['inflow'], month['count']) for month in json['months']] == [
                ('2026-12', 4000, 2), ('2027-01', 1800, 1)
            ]
            for entry in json['months']:
                assert 'outflow' not in entry and 'balance' not in entry
            expect(page.locator('.prev-row')).to_have_count(0)
            for concept in ('Hito ya facturado', 'Cobro de proyecto archivado', 'Cobro de otro espacio'):
                expect(page.get_by_text(concept, exact=True)).to_have_count(0)
            if width == 1440:
                chart.locator('.recharts-bar .recharts-rectangle').first.hover()
                tooltip = chart.locator('.recharts-tooltip-wrapper')
                expect(tooltip).to_contain_text('diciembre de 2026')
                expect(tooltip).to_contain_text('4.000,00 €')

            toolbar = page.locator('#page-route-bar')
            expect(page.get_by_role('searchbox')).to_have_count(1)
            expect(page.locator('#forecast-search')).to_have_count(0)
            for panel in host.locator('[data-slot=frame], [data-slot=frame-panel]').all():
                for prop in ['border-left-width', 'border-right-width', 'border-radius']:
                    expect(panel).to_have_css(prop, '0px')
                expect(panel).to_have_css('box-shadow','none')
            controls = toolbar.locator('.finance-navbar-controls')
            expect(controls.locator('[data-finance-forecast-period]')).to_be_visible()
            boxes = [controls.locator(selector).bounding_box() for selector in [
                '[role=search]', '[data-finance-forecast-period]', '[data-finance-forecast-month]',
                '.finance-navbar-actions button:first-child', '[title=Compartir]']]
            assert all(box['x']>=0 and box['x']+box['width']<=width+1 for box in boxes), boxes
            assert all(abs(box['height']-boxes[0]['height'])<=1 for box in boxes[1:3]), boxes
            if controls.bounding_box()["width"] > 672:
                assert all(abs(box['y']-boxes[0]['y'])<=1 for box in boxes), boxes
                assert all(left['x']+left['width']<right['x'] for left,right in zip(boxes,boxes[1:])), boxes
            else:
                assert boxes[0]['width'] >= controls.bounding_box()['width'] - 1
                assert boxes[1]['y'] > boxes[0]['y'] and boxes[2]['y'] >= boxes[1]['y'], boxes
            if width == 1440:
                for button in controls.locator('.finance-forecast-filters button').all():
                    expect(button).to_have_css('background-color','rgb(245, 245, 245)')
                    expect(button).to_have_css('border-top-width','0px')
                    expect(button).to_have_css('box-shadow','none')
                    button.hover()
                    expect(button).to_have_css('background-color','rgb(236, 236, 236)')
            picker = toolbar.get_by_role('button', name=re.compile('^Periodo de previsión:'))
            picker.focus()
            page.keyboard.press('Enter')
            toolbar.get_by_role('menuitemradio', name='2026', exact=True).click()
            expect(picker).to_have_text('2026')
            expect(picker).to_be_focused()
            expect(host.locator('[data-finance-forecast-total]')).to_have_text('4.000,00 €')
            expect(table.locator('tbody tr')).to_have_count(12)
            expect(table.get_by_role('row', name=re.compile('noviembre de 2026.*0,00'))).to_be_visible()
            expect(table.get_by_text('enero de 2027', exact=True)).to_have_count(0)
            assert table.evaluate('e=>Math.abs(e.getBoundingClientRect().right-e.getRootNode().host.getBoundingClientRect().right)<48')
            expect(toolbar.get_by_role('button', name='Ver detalle de cobros')).to_have_count(0)
            month_picker = toolbar.get_by_role('button', name=re.compile('^Mes de previsión:'))
            month_picker.click()
            toolbar.get_by_text('2026', exact=True).last.locator('..').get_by_role('button', name=re.compile('^nov')).click()
            toolbar.get_by_role('button', name='Aplicar', exact=True).click()
            expect(month_picker).to_have_text('noviembre de 2026')
            expect(table.locator('tbody tr')).to_have_count(1)
            expect(table.get_by_role('row', name=re.compile('noviembre de 2026.*0,00'))).to_be_visible()
            expect(host.locator('[data-finance-forecast-total]')).to_have_text('0,00 €')
            month_picker.click()
            toolbar.get_by_role('button', name='Todos los meses', exact=True).click()
            expect(host.locator('[data-finance-forecast-total]')).to_have_text('4.000,00 €')
            search = page.get_by_role('searchbox', name='Buscar en Finanzas')
            search.press_sequentially('Otra entrada diciembre')
            expect(search).to_be_focused()
            expect(search).to_have_value('Otra entrada diciembre')
            expect(host.locator('[data-finance-forecast-total]')).to_have_text('800,00 €')
            search.fill('')
            expect(host.locator('[data-finance-forecast-total]')).to_have_text('4.000,00 €')
            page.evaluate('document.querySelector(".main").scrollTop=0')
            if output:
                page.screenshot(path=str(output / f'prevision-{width}-claro.png'))
            frame = host.locator('[data-slot=frame-panel]').first
            light = frame.evaluate('node=>getComputedStyle(node).backgroundColor')
            page.evaluate("document.body.classList.add('dark')")
            expect(host).to_have_class(re.compile('dark'))
            assert frame.evaluate('node=>getComputedStyle(node).backgroundColor') != light
            if output:
                page.screenshot(path=str(output / f'prevision-{width}-oscuro.png'))
            assert page.evaluate('financeRecords()===financeBaseline')
            page.evaluate('''() => {state.projects.forEach(project=>project.payPlan=[]);render()}''')
            expect(table.get_by_text('Sin hitos con fecha prevista en el periodo.', exact=True)).to_be_visible()
            expect(chart).to_have_count(0)
            assert not writes and not errors, (writes, errors)
            print(width, 'PASS: Cashflow Trend, tabla mensual, mes sin previsión, búsqueda, tema y aislamiento', flush=True)
            page.close()
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=10)
