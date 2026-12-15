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
captures = os.environ.get('MODERNO_NOTIFICATION_CAPTURES')
if captures:
    captures = Path(captures)
    captures.mkdir(parents=True, exist_ok=True)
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

def feed(page, connected=False):
    fixture_test = setup.replace("if(sb!==null)throw Error('Backend must be disabled');",
                                 "if(sb===null)throw Error('Fixture client missing');") if connected else setup
    page.evaluate(fixture_test)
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
            expect(menu.get_by_text('Aviso anterior ficticio', exact=True)).to_have_count(0)
            if captures and width in (1440, 768):
                page.screenshot(path=captures / f'avisos-nuevos-{width}.png', animations='disabled')
            menu.get_by_role('menuitem',name='Marcar todas como leídas').click()
            expect(bell).to_have_accessible_name('Notificaciones')
            expect(menu.get_by_text('No tienes notificaciones nuevas', exact=True)).to_be_visible()
            page.keyboard.press('Escape')
            page.evaluate("go('oficina');go('proyectos');notifBadge()")
            expect(bell).to_have_accessible_name('Notificaciones')
            if width == 1440:
                page.reload(wait_until='networkidle')
                feed(page)
                expect(bell).to_have_accessible_name('Notificaciones')
            page.evaluate("state.projects[0].tasks[1].col='listo';render()")
            bell.click()
            expect(menu.get_by_text('Incidencia de prueba', exact=True)).to_have_count(0)
            expect(menu.get_by_text('No tienes notificaciones nuevas', exact=True)).to_be_visible()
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
            expect(sync).to_have_count(0)
            page.evaluate("syncTag('retry','Conexión ficticia interrumpida')")
            expect(sync.get_by_role('alert')).to_contain_text('No se han podido guardar los cambios')
            expect(sync.get_by_role('alert')).to_contain_text('Conexión ficticia interrumpida')
            assert sync.evaluate("element=>getComputedStyle(element).position==='static' && element.nextElementSibling.id==='view'")
            page.evaluate("syncTag('pending','Otro intento está pendiente')")
            expect(sync.get_by_role('alert')).to_contain_text('Conexión ficticia interrumpida')
            page.evaluate("()=>{window.retryFixture=0;syncRetrySave=async()=>{retryFixture++;syncTag('ok','Confirmación ficticia')};}")
            sync.get_by_role('button', name='Reintentar', exact=True).click()
            expect(sync).to_have_count(0)
            assert page.evaluate('retryFixture===1')
            if width == 1440:
                page.evaluate("go('facturas');ModernoNotificationCenter.rememberSaveContext({ref:'Factura FC-TEST'});syncTag('retry','Confirmación ficticia pendiente')")
                expect(sync.get_by_role('alert')).to_contain_text('Factura FC-TEST')
                assert sync.evaluate("element=>!!element.closest('#view') && element.nextElementSibling.matches('[data-finance-grid-book]')")
                page.evaluate("go('proyectos')")
                expect(sync.get_by_role('alert')).to_contain_text('Confirmación ficticia pendiente')
                expect(sync.get_by_role('alert')).not_to_contain_text('Factura FC-TEST')
                assert sync.evaluate("element=>element.nextElementSibling.id==='view'")
                page.evaluate("go('facturas')")
                expect(sync.get_by_role('alert')).to_contain_text('Factura FC-TEST')
                sync.get_by_role('button', name='Reintentar', exact=True).click()
                expect(sync).to_have_count(0)
                assert page.evaluate('retryFixture===2')
                page.evaluate("go('proyectos')")
            page.evaluate("document.body.classList.add('dark');toast('Acción ficticia completada')")
            sonner = page.locator('#moderno-action-toasts [data-sonner-toaster]')
            expect(sonner).to_have_attribute('data-sonner-theme','dark')
            expect(sonner).to_have_attribute('data-x-position','right')
            expect(sonner).to_have_attribute('data-y-position','top')
            expect(sonner.get_by_text('Acción ficticia completada', exact=True)).to_be_visible()
            assert sonner.bounding_box()['y'] < 64
            page.evaluate("""()=>{
              const open=taskModal;taskModal=(...args)=>{window.noticeTaskTarget=args;return open(...args);};
              state.projects[0].tasks.unshift({id:9103,title:'Otra tarea ficticia',col:'pend'});notifBadge();
            }""")
            bell.click()
            expect(menu.get_by_text('Otra tarea ficticia', exact=True)).to_be_visible()
            menu.get_by_text('Otra tarea ficticia', exact=True).click()
            page.wait_for_function("JSON.stringify(window.noticeTaskTarget)===JSON.stringify([9001,0])")
            assert not errors, errors
            page.close()
            print(f'{width} PASS: avisos nuevos, permisos, guardado silencioso, error y Sonner')
        # A local fake transport is used for the cross-device contract. The SQL
        # suite exercises the same RPC, permission checks and transaction in PostgreSQL.
        expect.set_options(timeout=15000)
        persisted, held, flags = {}, [], {'hold': False, 'fail': False}

        def finish(route, payload):
            key = (payload['p_estudio'], payload['p_usuario'])
            saved = persisted.setdefault(key, set())
            keys = set(payload['p_huellas'])
            assert all(re.fullmatch(r'[0-9a-f]{64}', value) for value in keys)
            if payload['p_marcar']:
                saved.update(keys)
            route.fulfill(json={'data': sorted(keys & saved), 'error': None})

        def transport(route):
            request = route.request
            if request.url == origin + '/fixture-avisos' and request.method == 'POST':
                payload = request.post_data_json
                if payload['p_marcar'] and flags['fail']:
                    flags['fail'] = False
                    route.fulfill(json={'error': {'message': 'Fallo ficticio'}})
                elif payload['p_marcar'] and flags['hold']:
                    held.append((route, payload))
                else:
                    finish(route, payload)
            elif request.url == 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2':
                route.fulfill(content_type='application/javascript', body="""window.supabase={createClient:()=>({
                  auth:{getSession:async()=>({data:{session:null}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},
                  rpc:async(name,args)=>{
                    if(name!=='app_avisos_leidos')return {data:null,error:null};
                    const response=await fetch('/fixture-avisos',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(args)});
                    return response.json();
                  }
                })};""")
            elif request.url.startswith(origin + '/') and request.method in ('GET', 'HEAD'):
                route.continue_()
            else:
                route.abort()

        def load_connected(page, arrival=False):
            page.goto(origin, wait_until='networkidle')
            page.evaluate("()=>{clearTimeout(_saveT);persistSoon=()=>{}}")
            feed(page, connected=True)
            page.evaluate("""arrival=>{
              const p=state.projects[0];
              for(let i=1;i<=60;i++)p.tasks.push({id:9200+i,title:'Aviso de lote '+i,col:'pend'});
              if(arrival)p.tasks.push({id:9999,title:'Aviso después del clic',col:'pend'});
              notifBadge();
            }""", arrival)

        desktop = browser.new_page(viewport={'width': 1440, 'height': 900}, locale='es-ES')
        desktop.route('**/*', transport)
        load_connected(desktop)
        bell = desktop.locator('#moderno-notifications').get_by_role('button', name=re.compile('^Notificaciones'))
        menu = desktop.locator('#moderno-notifications').get_by_role('menu')
        expect(bell).to_have_accessible_name('Notificaciones (65)')
        bell.click()
        expect(menu.get_by_text('Aviso de lote 60', exact=True)).not_to_be_in_viewport()
        flags['hold'] = True
        menu.get_by_role('menuitem',name='Marcar todas como leídas').click()
        expect(bell).to_have_accessible_name('Notificaciones')
        desktop.evaluate("state.projects[0].tasks.push({id:9999,title:'Aviso después del clic',col:'pend'});notifBadge()")
        expect(bell).to_have_accessible_name('Notificaciones (1)')
        expect(menu.get_by_text('Aviso después del clic', exact=True)).to_be_visible()
        assert len(held) == 1 and len(held[0][1]['p_huellas']) == 65
        flags['hold'] = False
        finish(*held.pop())
        expect(menu.get_by_role('menuitem', name='Marcar todas como leídas')).to_be_enabled()
        flags['fail'] = True
        menu.get_by_role('menuitem',name='Marcar todas como leídas').click()
        expect(menu.get_by_role('alert')).to_contain_text('No se ha podido confirmar la lectura')
        expect(bell).to_have_accessible_name('Notificaciones (1)')
        expect(menu.get_by_text('Aviso después del clic', exact=True)).to_be_visible()
        menu.get_by_role('menuitem',name='Reintentar').click()
        expect(menu.get_by_text('No tienes notificaciones nuevas', exact=True)).to_be_visible()
        load_connected(desktop, arrival=True)
        bell.click()
        expect(menu.get_by_text('No tienes notificaciones nuevas', exact=True)).to_be_visible()

        tablet = browser.new_page(viewport={'width': 768, 'height': 960}, locale='es-ES')
        tablet.route('**/*', transport)
        load_connected(tablet, arrival=True)
        tablet_center = tablet.locator('#moderno-notifications')
        tablet_bell = tablet_center.get_by_role('button',name=re.compile('^Notificaciones'))
        tablet_bell.click()
        expect(tablet_center.get_by_text('No tienes notificaciones nuevas', exact=True)).to_be_visible()
        expect(tablet_bell).to_have_accessible_name('Notificaciones')
        if captures:
            tablet.screenshot(path=captures / 'avisos-sin-pendientes-768.png', animations='disabled')
        tablet.keyboard.press('Escape')
        tablet.evaluate("""()=>{
          BRAND.avisosOtro={...BRAND.cm,name:'Otro espacio ficticio'};
          state.projects.push({ ...state.projects[0], id:9902, brand:'avisosOtro', obraF:[], comments:[],
            tasks:[{id:9903,title:'Aviso de otro espacio',col:'pend'}] });
          state.brandFilter='cm';render();
        }""")
        expect(tablet_bell).to_have_accessible_name('Notificaciones')
        tablet.evaluate("state.brandFilter='avisosOtro';render()")
        expect(tablet_bell).to_have_accessible_name('Notificaciones (1)')
        tablet_bell.click()
        expect(tablet_center.get_by_text('Aviso de otro espacio', exact=True)).to_be_visible()
        expect(tablet_center.get_by_text('Aviso después del clic', exact=True)).to_have_count(0)
        tablet.keyboard.press('Escape')
        tablet.evaluate("state.brandFilter='cm';render()")
        expect(tablet_bell).to_have_accessible_name('Notificaciones')
        tablet.evaluate("state.sessionUser.id='colaborador-ficticio';_accessRole='colaborador';notifBadge()")
        expect(tablet_bell).to_have_accessible_name('Notificaciones (65)')
        tablet_bell.click()
        expect(tablet_center.get_by_text('Factura vencida', exact=True)).to_have_count(0)
        expect(tablet_center.get_by_text('Aviso después del clic', exact=True)).to_have_count(1)
        print('PASS: lote completo, aviso posterior, reversión y reintento, recarga y otro dispositivo, identidad y espacio aislados')
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=10)
