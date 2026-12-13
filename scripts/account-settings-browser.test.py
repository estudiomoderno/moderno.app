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
    state.account.studioDetails={type:'Interiorismo',country:'España',email:'estudio@example.invalid',city:'Madrid'};
    Object.assign(state.account,{country:'España',currency:'EUR',taxName:'IVA',vat:21,irpf:15});
    state.emitter={name:'Emisor ficticio',nif:'FICTICIO',country:'España'};
    const configKey='moderno-qa-settings-config';
    const savedConfig=JSON.parse(localStorage.getItem(configKey)||'null');
    if(savedConfig)CLOUD_BLOCKS.config.set(savedConfig);
    ESTUDIO_ID='f7a76022-553b-4d7e-a464-49679390ac91';
    let remote=Object.fromEntries(Object.entries(CLOUD_BLOCKS).map(([block,adapter])=>[block,{
      bloque:block,contenido:JSON.parse(canon(adapter.get())),updated_at:'2026-12-13T10:00:00.000Z',
    }]));
    for(const [block,row] of Object.entries(remote)){
      _cloudHash[block]=canon(row.contenido);_cloudSeen[block]=row.updated_at;
    }
    cloudReadSaveVersions=async snapshots=>snapshots.map(({b})=>remote[b]);
    cloudSaveBatch=async (study,plans)=>{
      if(study!==ESTUDIO_ID)throw Error('Estudio de prueba incorrecto');
      const saved=plans.map(plan=>remote[plan.b]={bloque:plan.b,contenido:plan.merged,updated_at:new Date().toISOString()});
      if(plans.some(plan=>plan.b==='config'))localStorage.setItem(configKey,JSON.stringify(remote.config.contenido));
      return {data:saved};
    };
    sb.rpc=async (name,args)=>{
      if(name==='app_equipo'&&args.p_estudio===ESTUDIO_ID)return {data:{
        miembros:[{id:'owner-demo',nombre:'Elena Valle',email:'estudio@example.invalid',perfil:'admin'},
          {id:'member-demo',nombre:'Mateo Prueba',email:'mateo@example.invalid',perfil:'colaborador',role_id:'role-demo'}],
        roles:[{id:'role-demo',nombre:'Colaborador',perfil:'colaborador',revision:1}],
        invitaciones:[{email:'invitada@example.invalid',rol:'colaborador',role_id:'role-demo'}],
      }};
      if(name==='app_avisos_leidos')return {data:[]};
      return {error:{code:'PGRST202'}};
    };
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
    applySessionUI();showLogin(false);
    go(location.pathname.startsWith('/es/ajustes/')?'ajustes':'proyectos');
}"""

PAGES = [('preferencias', 'Preferencias'), ('cuenta', 'Mi cuenta'), ('estudio', 'Estudio'),
         ('equipo', 'Equipo'), ('facturacion', 'Facturación'), ('impuestos', 'Impuestos')]


def menu(page, name):
    page.locator('button[aria-label="Perfil"][aria-haspopup="menu"]').click()
    page.get_by_role('menuitem', name=name, exact=True).click()


def capture(page, name, width):
    if CAPTURES:
        target = Path(CAPTURES)
        target.mkdir(parents=True, exist_ok=True)
        page.locator('.main').evaluate("node => node.scrollTo({top:0,behavior:'instant'})")
        page.screenshot(path=str(target / f'{name}-{width}.png'), animations='disabled')


def open_settings(page, origin, key, title):
    sidebar = page.locator('#moderno-reui-shell [data-slot=sidebar]')
    link = sidebar.get_by_role('button', name=title, exact=True)
    if not link.is_visible():
        page.get_by_role('button', name='Abrir menú', exact=True).click()
    link.click()
    expect(page).to_have_url(origin + '/es/ajustes/' + key)
    host = page.locator('#reui-account-settings[data-reui-ready]')
    section = host.locator(f'[data-settings-page={key}]')
    expect(section.get_by_role('heading', name=title, exact=True, level=1)).to_be_visible()
    return section


def alignment(section):
    return section.evaluate('''element => {
        const main = element.getRootNode().host.closest('.main');
        const box = element.getBoundingClientRect();
        const outer = main.getBoundingClientRect();
        const title = element.querySelector('h1');
        const heading = title.getBoundingClientRect();
        const description = element.querySelector('header>p').getBoundingClientRect();
        const panel = element.querySelector('[data-slot=card],[data-slot=frame]')?.getBoundingClientRect();
        const style = getComputedStyle(title);
        return { x: heading.x, y: heading.y, margins: [box.left - outer.left, outer.left + main.clientWidth - box.right],
          aligned: Math.abs(heading.x - description.x)<1 && (!panel || Math.abs(heading.x-panel.x)<1),
          font: style.fontFamily, size: style.fontSize, weight: style.fontWeight, line: style.lineHeight };
    }''')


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
            page = browser.new_page(viewport={'width': width, 'height': height}, locale='es-ES', reduced_motion='reduce')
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
            expect(profile.get_by_role('heading', name='Mi cuenta', exact=True)).to_be_visible()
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
            expect(billing.get_by_text('Los datos del plan de tu estudio todavía no están disponibles.')).to_be_visible()
            expect(billing.get_by_role('button', name=re.compile('Contratar|Pagar|Descargar'))).to_have_count(0)
            capture(page, 'facturacion-cuenta', width)
            billing.get_by_role('button', name='Volver al perfil').click()
            expect(profile.get_by_role('textbox', name='Nombre', exact=True)).to_have_value('Elena de prueba')

            menu(page, 'Ajustes')
            settings = page.locator('[data-account-view=ajustes]')
            expect(settings.get_by_role('heading', name='Preferencias', exact=True)).to_be_visible()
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

            settings.get_by_role('button', name='Claro').click()
            measurements = []
            for key, title in PAGES:
                section = open_settings(page, origin, key, title)
                if key == 'equipo':
                    expect(section.get_by_text('Mateo Prueba', exact=True)).to_be_visible()
                measure = alignment(section)
                assert abs(measure['margins'][0] - measure['margins'][1]) < 3, (key, measure)
                assert measure['aligned'] and 'Moderno ReUI Inter' in measure['font'], (key, measure)
                measurements.append(measure)
                capture(page, key, width)
            for measure in measurements[1:]:
                assert abs(measure['x'] - measurements[0]['x']) < 1 and abs(measure['y'] - measurements[0]['y']) < 1, measurements
                assert all(measure[key] == measurements[0][key] for key in ('font', 'size', 'weight', 'line')), measurements

            study = open_settings(page, origin, 'estudio', 'Estudio')
            study.get_by_role('textbox', name='Nombre del estudio', exact=True).fill('Estudio ficticio actualizado')
            study.get_by_role('button', name='Guardar cambios').click()
            page.wait_for_function("JSON.parse(localStorage.getItem('moderno-qa-settings-config'))?.account?.name==='Estudio ficticio actualizado'")
            expect(study.get_by_text(re.compile(r'^Guardando|^Guardado en la nube'))).to_have_count(0)
            tax = open_settings(page, origin, 'impuestos', 'Impuestos')
            expect(tax.locator('#settings-vat')).to_have_value('21')
            tax.locator('#settings-vat').fill('105')
            tax.get_by_role('button', name='Guardar cambios').click()
            assert tax.locator('#settings-vat').evaluate('(input) => !input.validity.valid')
            tax.locator('#settings-vat').fill('20')
            tax.get_by_role('button', name='Guardar cambios').click()
            page.wait_for_function("JSON.parse(localStorage.getItem('moderno-qa-settings-config'))?.account?.vat===20")
            expect(page.get_by_text(re.compile(r'^Guardando|^Guardado en la nube'))).to_have_count(0)

            page.reload(wait_until='domcontentloaded', timeout=45000)
            page.wait_for_function("!!window.ModernoProfileComponent?.mountAccountSettings && !document.documentElement.classList.contains('app-boot')")
            page.evaluate(FIXTURE)
            expect(page).to_have_url(origin + '/es/ajustes/impuestos')
            expect(tax.locator('#settings-vat')).to_have_value('20')
            expect(open_settings(page, origin, 'estudio', 'Estudio').get_by_role('textbox', name='Nombre del estudio', exact=True)).to_have_value('Estudio ficticio actualizado')
            open_settings(page, origin, 'cuenta', 'Mi cuenta')
            page.go_back()
            expect(page.locator('[data-settings-page=estudio]')).to_be_visible()

            prefs = open_settings(page, origin, 'preferencias', 'Preferencias')
            prefs.get_by_role('button', name='Oscuro').click()
            expect(page.locator('body')).to_have_class(re.compile(r'\bdark\b'))
            for key, title in PAGES:
                dark_section = open_settings(page, origin, key, title)
                expect(page.locator('#reui-account-settings')).to_have_class(re.compile(r'\bdark\b'))
                measure = alignment(dark_section)
                assert measure['aligned'] and abs(measure['margins'][0] - measure['margins'][1]) < 3, (key, measure)
                assert 'Moderno ReUI Inter' in measure['font'], (key, measure)
            tax.locator('#settings-country').click()
            popup = page.locator('#reui-account-settings').get_by_role('listbox')
            expect(popup).to_be_visible()
            assert 'Moderno ReUI Inter' in popup.evaluate('(element) => getComputedStyle(element).fontFamily')
            page.keyboard.press('Escape')
            capture(page, 'impuestos-oscuro', width)
            if width >= 1100:
                toggle = page.get_by_role('button', name='Comprimir menú lateral', exact=True)
                toggle.click()
                expect(page.get_by_role('button', name='Desplegar menú lateral', exact=True)).to_be_visible()
                for key, title in PAGES:
                    narrow_menu = open_settings(page, origin, key, title)
                    measure = alignment(narrow_menu)
                    assert measure['aligned'] and abs(measure['margins'][0] - measure['margins'][1]) < 3, (key, measure)
                    assert measure['x'] < measurements[0]['x'], measure
                capture(page, 'impuestos-menu-contraido', width)
            page.evaluate("_accessRole='colaborador';state.myRole='colaborador';render()")
            expect(page.locator('[data-settings-page=preferencias]')).to_be_visible()
            page.locator('button[aria-label="Perfil"][aria-haspopup="menu"]').click()
            expect(page.get_by_role('menuitem', name='Facturación', exact=True)).to_have_count(0)
            assert not writes and not errors, (writes, errors)
            print(f'{width} PASS: seis pestañas centradas, guardado silencioso, rutas directas, recarga y permisos', flush=True)
            page.close()
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=5)
