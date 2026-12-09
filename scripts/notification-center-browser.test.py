"""Global ReUI notices and save feedback with fictitious data and no outgoing requests."""
from pathlib import Path
import ast
import os
import re
import socket
import subprocess
import time
import urllib.request
from playwright.sync_api import expect, sync_playwright

repo = Path(__file__).resolve().parents[1]
fixture = ast.parse((repo / 'scripts/shopping-loading-browser.test.py').read_text())
setup = next(ast.literal_eval(node.value) for node in fixture.body if isinstance(node, ast.Assign)
             and any(isinstance(target, ast.Name) and target.id == 'fixture_setup' for target in node.targets))
with socket.socket() as sock:
    sock.bind(('127.0.0.1', 0))
    port = sock.getsockname()[1]
origin = f'http://127.0.0.1:{port}'
server = subprocess.Popen(['node', 'scripts/dev-server.mjs'], cwd=repo,
                          env=dict(os.environ, PORT=str(port), SUPABASE_URL='https://notices-fixture.supabase.co',
                                   SUPABASE_ANON_KEY='sb_publishable_offline_fixture_only_no_credentials_49'),
                          stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

def feed(page):
    page.evaluate(setup)
    page.evaluate('''()=>{
      ESTUDIO_ID='notices-fictional';
      const p=state.projects[0], today=ModernoDaily.today();
      Object.assign(p,{name:'Proyecto de prueba', tasks:[{id:9101,title:'Tarea pendiente ficticia',col:'pend'},
        {id:9102,title:'Incidencia de prueba',type:'Incidencia',col:'pend',due:'2019-02-01'}],
        obraF:[{id:'pintura',name:'Pintura ficticia',end:'2019-04-04',items:[{t:'Trabajo ficticio',done:false}]}]});
      state.entries=[{id:18434,brand:'cm',kind:'in',pid:p.id,status:'env',amount:42,date:'01/03/2020',due:'02/03/2020',link:'FF-18',concept:'Factura ficticia'}];
      state.cal={events:[{id:910,date:today,title:'Recordatorio ficticio'}]};
      state.notifs=[{id:'prepared',txt:'Aviso anterior ficticio',when:'Hoy',read:true,view:'proyecto',arg:p.id}];
      go('proyectos'); syncTag('ok','Estado ficticio confirmado'); afterLogin();
    }''')

try:
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    for _ in range(120):
        try:
            with opener.open(origin, timeout=1) as response:
                assert 'moderno_pruebas_notices-fixture' in response.read().decode()
            break
        except OSError:
            time.sleep(.05)
    else:
        raise AssertionError('No se pudo iniciar el entorno ficticio')
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path='/usr/bin/chromium' if Path('/usr/bin/chromium').exists() else None,
                                     headless=True, args=['--no-sandbox'])
        for width, height in [(1440, 900), (768, 960), (390, 844)]:
            page = browser.new_page(viewport={'width': width, 'height': height}, locale='es-ES', timezone_id='Europe/Madrid')
            errors = []
            page.on('pageerror', lambda error: errors.append(str(error)))
            page.route('**/*', lambda request: request.continue_() if request.request.url.startswith(origin + '/') and request.request.method in ('GET','HEAD') else request.abort())
            page.goto(origin, wait_until='networkidle')
            feed(page)
            center = page.locator('#moderno-notifications')
            bell = center.get_by_role('button',name=re.compile('^Notificaciones'))
            expect(bell).to_have_accessible_name('Notificaciones (5)')
            expect(page.locator('#syncTag')).to_have_count(0)
            expect(page.locator('#moderno-sync-feedback')).to_have_count(0)
            expect(page.locator('[data-sonner-toast]')).to_have_count(0)
            bell.press('Enter')
            menu = center.get_by_role('menu')
            expect(menu.get_by_text('Factura vencida', exact=True)).to_be_visible()
            expect(menu.get_by_text('Incidencia vencida', exact=True)).to_be_visible()
            expect(menu.get_by_text('Retraso de obra', exact=True)).to_be_visible()
            expect(menu.get_by_text('Recordatorio ficticio', exact=True)).to_be_visible()
            expect(menu.get_by_text('Aviso anterior ficticio', exact=True)).to_be_visible()
            menu.get_by_role('menuitem',name='Marcar todas como leídas').click()
            expect(bell).to_have_accessible_name('Notificaciones')
            page.evaluate("go('oficina');go('proyectos');notifBadge()")
            expect(bell).to_have_accessible_name('Notificaciones')
            if width == 1440:
                page.reload(wait_until='networkidle')
                feed(page)
                expect(bell).to_have_accessible_name('Notificaciones')
            page.evaluate("state.projects[0].tasks[1].col='listo';render()")
            bell.click()
            expect(menu.get_by_text('Incidencia vencida · Resuelto', exact=True)).to_be_visible()
            page.keyboard.press('Escape')
            expect(menu).to_be_hidden()
            expect(bell).to_be_focused()
            if width == 1440:
                page.evaluate("state.sessionUser.id='otro-colaborador';_accessRole='colaborador';state.myRole='miembro';render()")
                bell.click()
                expect(menu.get_by_text('Factura vencida', exact=True)).to_have_count(0)
                expect(menu.get_by_text('Tarea pendiente ficticia', exact=True)).to_be_visible()
                page.keyboard.press('Escape')
                page.evaluate("state.sessionUser.id='fixture';_accessRole='admin';state.myRole='admin';render()")
                expect(bell).to_have_accessible_name('Notificaciones')
            page.evaluate("syncTag('saving','Guardando cambios ficticios')")
            sync = page.locator('#moderno-sync-feedback')
            expect(sync.get_by_role('status')).to_contain_text('Guardando')
            expect(sync.locator('svg.animate-spin')).to_be_visible()
            assert sync.evaluate("element=>getComputedStyle(element).position==='static' && element.nextElementSibling.id==='view'")
            page.evaluate("syncTag('retry','Conexión ficticia interrumpida')")
            expect(sync.get_by_role('alert')).to_contain_text('Conexión ficticia interrumpida')
            page.evaluate("syncTag('pending','Otro intento está pendiente')")
            expect(sync.get_by_role('alert')).to_contain_text('Conexión ficticia interrumpida')
            page.evaluate("()=>{window.retryFixture=0;syncRetrySave=async()=>{retryFixture++;syncTag('ok','Confirmación ficticia')};}")
            sync.get_by_role('button', name='Reintentar', exact=True).click()
            expect(sync).to_have_count(0)
            assert page.evaluate('retryFixture===1')
            page.evaluate("document.body.classList.add('dark');toast('Acción ficticia completada')")
            sonner = page.locator('#moderno-action-toasts [data-sonner-toaster]')
            expect(sonner).to_have_attribute('data-sonner-theme','dark')
            expect(sonner).to_have_attribute('data-x-position','right')
            expect(sonner).to_have_attribute('data-y-position','top')
            expect(sonner.get_by_text('Acción ficticia completada', exact=True)).to_be_visible()
            assert sonner.bounding_box()['y'] < 64
            page.evaluate("()=>{const open=taskModal;taskModal=(...args)=>{window.noticeTaskTarget=args;return open(...args);};}")
            bell.click()
            expect(menu.get_by_text('Tarea pendiente ficticia', exact=True)).to_be_visible()
            menu.get_by_text('Tarea pendiente ficticia', exact=True).click()
            page.wait_for_function("JSON.stringify(window.noticeTaskTarget)===JSON.stringify([9001,0])")
            assert not errors, errors
            page.close()
            print(f'{width} PASS: avisos autorizados, historial, resolución, guardado silencioso, error y Sonner')
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=10)
