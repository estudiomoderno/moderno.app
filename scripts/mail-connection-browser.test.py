"""Check Mail connection screens and controls with the isolated app server."""

import json
import os
import shutil
import socket
import subprocess
import time
import urllib.request
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

ROOT = Path(os.environ.get('MODERNO_MAIL_BASE', Path(__file__).resolve().parents[1]))
CAPTURES = Path(os.environ['MODERNO_MAIL_CAPTURES']) if 'MODERNO_MAIL_CAPTURES' in os.environ else None
BASELINE = 'MODERNO_MAIL_BASE' in os.environ
BACKEND = 'https://chsilowzrtumbcofspwv.supabase.co'


def screenshot(page, name):
    if CAPTURES:
        CAPTURES.mkdir(parents=True, exist_ok=True)
        page.screenshot(path=CAPTURES / f'{name}.png', animations='disabled')


with socket.socket() as sock:
    sock.bind(('127.0.0.1', 0))
    port = sock.getsockname()[1]
origin = f'http://127.0.0.1:{port}'
server = subprocess.Popen(['node', 'scripts/dev-server.mjs'], cwd=ROOT, env=dict(os.environ, PORT=str(port),
    SUPABASE_URL=BACKEND, SUPABASE_ANON_KEY='sb_publishable_isolated_mail_fixture_only'), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
try:
    for _ in range(100):
        try:
            with opener.open(origin, timeout=1) as response:
                assert ('const SUPABASE_URL = ' + json.dumps(BACKEND)) in response.read().decode()
            break
        except OSError:
            time.sleep(.05)
    else:
        raise AssertionError('Official isolated server unavailable')

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=shutil.which('chromium'), args=['--no-sandbox'])
        for width, height, dark in [(1440, 900, False), (820, 1180, True), (390, 844, True)]:
            page = browser.new_page(viewport={'width': width, 'height': height}, locale='es-ES', has_touch=width<1000)
            calls, errors, remote = [], [], []
            fixture = {'statusFails': False, 'connected': []}
            page.on('pageerror', lambda error: errors.append(str(error)))

            def route(request):
                url = request.request.url
                if url == origin + '/fake-mail':
                    payload = request.request.post_data_json
                    action = payload['action']
                    calls.append(payload)
                    if action == 'status':
                        response = {'ok': False, 'error': 'Error ficticio al consultar'} if fixture['statusFails'] else {'ok': True, 'connections': fixture['connected']}
                    elif action == 'connect_password':
                        response = {'ok': False, 'error': 'Credenciales ficticias rechazadas'}
                    elif action == 'gmail_begin':
                        response = {'ok': False, 'error': 'Autorización ficticia cancelada'}
                    elif action == 'inbox':
                        response = {'ok': True, 'messages': [{'id': 'test-mail', 'from': 'Ejemplo <mail@example.invalid>',
                            'subject': 'Asunto que debe verse', 'unread': True}], 'unreadCount': 1, 'folderCounts': {'inbox': 1}, 'total': 1}
                    else:
                        raise AssertionError('Unexpected Mail action ' + action)
                    request.fulfill(status=200, json=response)
                elif url.startswith(origin + '/') and request.request.method in {'GET', 'HEAD'}:
                    request.continue_()
                else:
                    remote.append((request.request.method, url))
                    request.abort()

            page.route('**/*', route)
            page.goto(origin, wait_until='load')
            page.wait_for_function('window.ModernoMail && window.ModernoProfileComponent')
            page.evaluate("""({ origin, dark })=>{
              if(sb)throw Error('The live Auth client must be disabled');
              _accessLoading=false;_accessRole='admin';state.myRole='admin';
              state.sessionUser={id:'fixture',mail:'estudio@example.invalid',name:'Estudio ficticio'};
              state.onboarded=true;applySessionUI();showLogin(false);
              document.body.classList.toggle('dark',dark);document.documentElement.classList.toggle('dark',dark);
              window.mailFixtureRole='admin';
              ModernoMail.configure({context:()=>({sb:{auth:{getSession:async()=>({data:{session:{access_token:'mail-fixture'}}})}},
                studyId:'28c43e0a-c6e1-4e50-8f4a-08a51b120789',userId:'fixture',role:window.mailFixtureRole,
                mailFunctionUrl:origin+'/fake-mail',mailFunctionAnonKey:'fixture'}),render,toast:()=>{}});
              go('mail');
            }""", {'origin': origin, 'dark': dark})
            suffix = f'{width}-{"oscuro" if dark else "claro"}'
            surface = page if BASELINE else page.locator('.mail-connect-reui')
            welcome = surface.get_by_role('heading', name='Conecta tu correo')
            expect(welcome).to_be_visible()
            if not BASELINE:
                expect(page.locator('.mail-connect-reui [data-slot="empty"]')).to_be_visible()
            screenshot(page, ('antes' if BASELINE else 'despues') + '-mail-inicio-' + suffix)

            surface.get_by_role('button', name='Configurar servidor externo', exact=True).click()
            if BASELINE:
                expect(page.locator('#mail-setup-title')).to_have_text('Configurar servidor externo')
                screenshot(page, 'antes-mail-configurar-' + suffix)
                page.close()
                continue

            setup = page.get_by_role('dialog', name='Configurar servidor externo')
            expect(setup).to_be_visible()
            for label, value in {'Nombre del remitente':'Estudio ficticio','Dirección de correo':'correo@example.invalid',
                'Servidor IMAP':'imap.example.invalid','Servidor SMTP':'smtp.example.invalid','Usuario':'usuario-fixture',
                'Contraseña':'contraseña-ficticia'}.items():
                setup.get_by_label(label, exact=True).fill(value)
            setup.get_by_label('Seguridad SMTP', exact=True).click()
            page.get_by_role('option', name='STARTTLS', exact=True).click()
            screenshot(page, 'despues-mail-configurar-' + suffix)
            setup.get_by_role('button', name='Comprobar y conectar', exact=True).click()
            expect(setup.get_by_role('alert')).to_contain_text('Credenciales ficticias rechazadas')
            expect(setup.get_by_label('Dirección de correo', exact=True)).to_have_value('correo@example.invalid')
            submitted = [call for call in calls if call['action'] == 'connect_password']
            assert len(submitted) == 1 and submitted[0]['smtpSecurity'] == 'starttls' and submitted[0]['imapSecurity'] == 'tls'
            assert submitted[0]['imapPort'] == 993 and submitted[0]['smtpPort'] == 465
            setup.get_by_role('button', name='Cancelar', exact=True).click()
            expect(setup).to_have_count(0)
            expect(welcome).to_be_visible()

            surface.get_by_role('button', name='Conectar iCloud Mail', exact=True).click()
            icloud = page.get_by_role('dialog', name='Conectar iCloud Mail')
            expect(icloud.get_by_label('Contraseña específica para aplicaciones')).to_be_visible()
            icloud.get_by_role('button', name='Cerrar panel', exact=True).press('Escape')
            expect(icloud).to_have_count(0)
            surface.get_by_role('button', name='Conectar Gmail', exact=True).click()
            gmail = page.get_by_role('dialog', name='Conectar Gmail')
            gmail.get_by_role('button', name='Continuar con Google', exact=True).click()
            expect(gmail.get_by_role('alert')).to_contain_text('Autorización ficticia cancelada')
            assert len([call for call in calls if call['action']=='gmail_begin']) == 1
            gmail.get_by_role('button', name='Cancelar', exact=True).click()

            fixture['statusFails'] = True
            page.evaluate('ModernoMail.load(true)')
            expect(page.locator('.mail-connect-reui').get_by_role('alert')).to_contain_text('Error ficticio al consultar')
            fixture['statusFails'] = False
            fixture['connected'] = [{'id':'fixture-gmail','provider':'gmail','email':'correo@example.invalid','status':'connected'}]
            surface.get_by_role('button', name='Volver a cargar', exact=True).click()
            subject = page.get_by_text('Asunto que debe verse', exact=True)
            expect(subject).to_be_visible()
            assert subject.bounding_box()['width'] > 50
            if not dark:
                search = page.get_by_role('searchbox', name='Buscar correo')
                expect(search).to_have_css('background-color', 'rgb(245, 245, 245)')
                expect(search).to_have_css('border-color', 'rgba(0, 0, 0, 0)')
                search.click()
                expect(search).to_have_css('background-color', 'rgb(245, 245, 245)')
                expect(search).to_have_css('border-color', 'rgb(212, 212, 212)')
                expect(search).to_have_css('outline-style', 'none')
            requested = len(calls)
            page.evaluate("""() => {
              _accessRole='colaborador';state.myRole='colaborador';window.mailFixtureRole='colaborador';
              go('proyectos');go('mail');
            }""")
            expect(subject).to_have_count(0)
            assert len(calls)==requested
            assert not errors, errors
            assert not [item for item in remote if item[0] != 'GET'], remote
            print(width, 'PASS Mail empty, Sheet 8, provider controls, failed connection, retry, and subject readability', flush=True)
            page.close()
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=5)
