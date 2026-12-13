"""Verify licensed user settings against a synthetic Auth service in Moderno Prueba."""
import os
import re
import shutil
import socket
import subprocess
import time
import urllib.request
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


ROOT = Path(__file__).resolve().parents[1]
CAPTURES = os.environ.get('MODERNO_ACCOUNT_CAPTURES')
AUTH_SDK = """window.supabase={createClient:()=>({auth:{
    getSession:async()=>({data:{session:null}}),
    onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),
}})};"""
FIXTURE = """() => {
    if (!sb?.auth || typeof sb.auth.getUser === 'function') throw Error('Se esperaba el cliente ficticio de Auth');
    const readUser = () => ({
        id:'7a540251-1c70-4bb7-862f-81efc03fcb9a',email:'estudio@example.invalid',
        user_metadata:JSON.parse(localStorage.getItem('moderno-qa-account-auth') || 'null')
          || { given_name:'Elena',family_name:'Valle',full_name:'Elena Valle',timezone:'Europe/Madrid' },
    });
    window.accountFixture={fails:false,saves:0,pending:false,hold:false,release:null};
    state.sessionUser=sbUserToSession(readUser());
    state.onboarded=true;state.myRole='admin';_accessRole='admin';_accessLoading=false;
    state.account.name='Estudio ficticio';
    applySessionUI();showLogin(false);go('proyectos');
    Object.assign(sb.auth,{
      async getUser(){return {data:{user:readUser()}};},
      async updateUser({data}){
        accountFixture.saves++;accountFixture.pending=true;
        try {
          if(accountFixture.hold)await new Promise(resolve=>{accountFixture.release=resolve;});
          if(accountFixture.fails)return {error:{message:'Failed to fetch'}};
          localStorage.setItem('moderno-qa-account-auth',JSON.stringify(data));
          return {data:{user:readUser()}};
        } finally { accountFixture.pending=false; }
      },
    });
}"""


def menu(page, name):
    page.locator('button[aria-label="Perfil"][aria-haspopup="menu"]').click()
    page.get_by_role('menuitem', name=name, exact=True).click()


def capture(page, name, width):
    if CAPTURES:
        target = Path(CAPTURES)
        target.mkdir(parents=True, exist_ok=True)
        page.locator('.main').evaluate("node => node.scrollTo({top:0,behavior:'instant'})")
        page.screenshot(path=str(target / f'{name}-{width}.png'), animations='disabled')


with socket.socket() as sock:
    sock.bind(('127.0.0.1', 0))
    port = sock.getsockname()[1]
origin = f'http://127.0.0.1:{port}'
server = subprocess.Popen(
    ['node', 'scripts/dev-server.mjs', '--preview'],
    cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    env=dict(os.environ, PORT=str(port),
             SUPABASE_URL='https://chsilowzrtumbcofspwv.supabase.co',
             SUPABASE_ANON_KEY='sb_publishable_isolated_account_fixture_only_no_credentials')
)
try:
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    for _ in range(100):
        try:
            with opener.open(origin, timeout=1) as response:
                assert 'moderno_pruebas_chsilowzrtumbcofspwv' in response.read().decode()
            break
        except OSError:
            time.sleep(.05)
    else:
        raise AssertionError('No se pudo iniciar Moderno Prueba')

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=shutil.which('chromium'), args=['--no-sandbox'])
        for width, height in [(1440, 960), (820, 1024)]:
            page = browser.new_page(viewport={'width': width, 'height': height}, locale='es-ES')
            page.set_default_timeout(20000)
            errors, writes = [], []
            page.on('pageerror', lambda error: errors.append(str(error)))

            def isolate(route):
                request = route.request
                if request.url == 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2':
                    route.fulfill(content_type='application/javascript', body=AUTH_SDK)
                elif request.method not in ('GET', 'HEAD'):
                    writes.append(request.method)
                    route.abort()
                elif request.url.startswith(origin + '/'):
                    route.continue_()
                else:
                    route.abort()

            page.route('**/*', isolate)
            page.goto(origin, wait_until='domcontentloaded', timeout=45000)
            page.wait_for_function("!!window.ModernoProfileComponent?.mountAccountSettings && !document.documentElement.classList.contains('app-boot')")
            page.evaluate(FIXTURE)
            menu(page, 'Perfil')
            profile = page.locator('[data-account-view=perfil]')
            expect(profile.get_by_role('heading', name='Perfil', exact=True)).to_be_visible()
            expect(profile.get_by_role('textbox', name='Nombre', exact=True)).to_have_value('Elena')
            expect(profile.get_by_role('textbox', name='Correo electrónico')).to_have_value('estudio@example.invalid')
            expect(profile.get_by_role('combobox', name='Zona horaria')).to_have_value('Europe/Madrid')
            form = profile.locator('form')
            save = form.get_by_role('button', name='Guardar cambios')
            expect(save).to_be_enabled()
            capture(page, 'perfil', width)
            profile.get_by_role('textbox', name='Nombre', exact=True).fill('Elena de prueba')
            page.evaluate('accountFixture.fails=true;accountFixture.hold=true')
            save.click()
            page.wait_for_function('accountFixture.pending && !!accountFixture.release')
            expect(profile.get_by_text(re.compile(r'^Guardando|^Guardado en la nube'))).to_have_count(0)
            page.evaluate('accountFixture.hold=false;accountFixture.release()')
            expect(profile.get_by_text('No se han podido guardar los cambios', exact=True)).to_be_visible()
            expect(profile.get_by_role('textbox', name='Nombre', exact=True)).to_have_value('Elena de prueba')
            page.evaluate('accountFixture.fails=false')
            profile.get_by_role('button', name='Reintentar').click()
            expect(profile.locator('[data-save-failure]')).to_have_count(0)
            page.wait_for_function("JSON.parse(localStorage.getItem('moderno-qa-account-auth')).given_name==='Elena de prueba'")
            assert page.evaluate('accountFixture.saves') == 2
            expect(profile.get_by_text('Perfil guardado', exact=True)).to_have_count(0)

            menu(page, 'Facturación')
            billing = page.locator('[data-account-view=facturacion]')
            expect(billing.get_by_role('heading', name='Facturación', exact=True)).to_be_visible()
            expect(billing.get_by_text('No tienes facturas de la suscripción.')).to_be_visible()
            expect(billing.get_by_role('button', name=re.compile('Contratar|Pagar|Descargar'))).to_have_count(0)
            capture(page, 'facturacion-cuenta', width)
            billing.get_by_role('button', name='Volver al perfil').click()
            expect(profile.get_by_role('textbox', name='Nombre', exact=True)).to_have_value('Elena de prueba')

            menu(page, 'Ajustes')
            settings = page.locator('[data-account-view=ajustes]')
            expect(settings.get_by_role('heading', name='Ajustes', exact=True)).to_be_visible()
            setting = settings.get_by_role('switch', name='Me asignan una tarea')
            expect(setting).not_to_be_checked()
            setting.check()
            settings.get_by_role('button', name='Guardar cambios').click()
            page.wait_for_function("JSON.parse(localStorage.getItem('moderno-qa-account-auth'))?.task_email_preferences?.assigned===true")
            settings.get_by_role('button', name='Oscuro').click()
            expect(settings.get_by_role('button', name='Oscuro')).to_have_attribute('aria-pressed', 'true')
            capture(page, 'ajustes-cuenta', width)

            page.reload(wait_until='domcontentloaded', timeout=45000)
            page.wait_for_function("!!window.ModernoProfileComponent?.mountAccountSettings && !document.documentElement.classList.contains('app-boot')")
            page.evaluate(FIXTURE)
            menu(page, 'Ajustes')
            expect(settings.get_by_role('switch', name='Me asignan una tarea')).to_be_checked()
            expect(settings.get_by_role('button', name='Oscuro')).to_have_attribute('aria-pressed', 'true')
            page.evaluate("_accessRole='colaborador';state.myRole='colaborador';render()")
            page.locator('button[aria-label="Perfil"][aria-haspopup="menu"]').click()
            expect(page.get_by_role('menuitem', name='Facturación', exact=True)).to_have_count(0)
            assert not writes and not errors, (writes, errors)
            print(f'{width} PASS: Perfil, reintento silencioso, Facturación y preferencias al recargar', flush=True)
            page.close()
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=5)
