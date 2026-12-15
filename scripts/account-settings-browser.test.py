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


BASELINE = os.environ.get('MODERNO_ACCOUNT_BASE')
ROOT = Path(BASELINE) if BASELINE else Path(__file__).resolve().parents[1]
CAPTURES = os.environ.get('MODERNO_ACCOUNT_CAPTURES')
TEAM_ONLY = BASELINE or os.environ.get('MODERNO_ACCOUNT_TEAM_ONLY')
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
    window.integrationsFixture={appleIssued:false,mailConnected:true,mailAlternate:true,mailStatus:'connected',
      mailDeleteFails:true,mailDeleteAttempts:0};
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
    window.teamFixture={writes:[],sent:[],duplicate:false, data:{
        miembros:[{id:'owner-demo',nombre:'Elena Valle',email:'estudio@example.invalid',perfil:'admin'},
          {id:'member-demo',nombre:'Mateo Prueba',email:'mateo@example.invalid',perfil:'colaborador',role_id:'role-demo'}],
        roles:[{id:'role-demo',nombre:'Colaborador',perfil:'colaborador',revision:1}],
        invitaciones:[{email:'invitada@example.invalid',rol:'colaborador',role_id:'role-demo'}],
    }};
    mailFnSend=async ({email},study)=>{if(study!==ESTUDIO_ID)throw Error('Estudio incorrecto');teamFixture.sent.push(email);};
    sb.rpc=async (name,args)=>{
      if(name==='app_equipo'&&args.p_estudio===ESTUDIO_ID&&_accessRole==='admin')return {data:structuredClone(teamFixture.data)};
      if(['app_rol_guardar','app_equipo_asignar','app_equipo_invitar'].includes(name)){
        if(args.p_estudio!==ESTUDIO_ID||_accessRole!=='admin')return {error:{code:'42501'}};
        const fixture=teamFixture;
        fixture.writes.push({name,args});
        if(name==='app_rol_guardar'){
          if(fixture.duplicate)return {error:{code:'23505'}};
          if(!args.p_id){
            fixture.data.roles.push({id:'role-created',nombre:args.p_nombre,perfil:args.p_perfil,revision:1});
          }else{
            const role=fixture.data.roles.find(item=>item.id===args.p_id);
            if(!role||role.revision!==args.p_revision)return {error:{code:'PT409'}};
            Object.assign(role,{nombre:args.p_nombre,perfil:args.p_perfil,revision:role.revision+1});
          }
        }else if(name==='app_equipo_asignar'){
          const member=fixture.data.miembros.find(item=>item.id===args.p_usuario);
          const role=fixture.data.roles.find(item=>item.id===args.p_role_id);
          if(!member||member.perfil==='admin'||!role)return {error:{code:'42501'}};
          Object.assign(member,{role_id:role.id,perfil:role.perfil});
        }else{
          fixture.data.invitaciones.push({email:args.p_email,rol:args.p_admin?'admin':'colaborador',role_id:args.p_role_id});
        }
        return {data:true};
      }
      if(name==='app_avisos_leidos')return {data:[]};
      if(name==='mail_connection_status'&&args.p_estudio===ESTUDIO_ID&&_accessRole==='admin')return {data:[
        ...(integrationsFixture.mailConnected?[{provider:'gmail',id:'ficticio-gmail',
          email:'buzon-ficticio@example.invalid',status:integrationsFixture.mailStatus,lastCheckedAt:'2026-12-13T10:00:00Z'}]:[]),
        ...(integrationsFixture.mailAlternate?[{provider:'gmail',id:'ficticio-gmail-alterno',
          email:'buzon-alterno@example.invalid',status:'connected',lastCheckedAt:'2026-12-13T11:00:00Z'}]:[]),
      ]};
      if(name==='mail_connection_delete'&&args.p_estudio===ESTUDIO_ID&&args.p_connection==='ficticio-gmail'&&_accessRole==='admin'){
        integrationsFixture.mailDeleteAttempts++;
        if(integrationsFixture.mailDeleteFails)return {error:{code:'timeout'}};
        integrationsFixture.mailConnected=false;return {data:true};
      }
      if(name==='app_calendario_suscripcion'&&args?.p_estudio===ESTUDIO_ID)return {data:integrationsFixture.appleIssued};
      if(name==='calendario_token'&&args?.p_estudio===ESTUDIO_ID){integrationsFixture.appleIssued=true;return {data:'a'.repeat(48)};}
      if(name==='app_calendario_revocar'&&args?.p_estudio===ESTUDIO_ID){integrationsFixture.appleIssued=false;return {data:true};}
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
         ('equipo', 'Equipo'), ('facturacion', 'Plan'), ('impuestos', 'Impuestos')]
ACCOUNT_LABELS = ['Perfil', 'Preferencias', 'Estudio', 'Ajustes', 'Plan', 'Team', 'Integraciones']
PROFILE_LABELS = ['Perfil', 'Preferencias', 'Integraciones', 'Notificaciones', 'Cerrar sesión']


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
    link = page.locator(f'[data-desktop-view="settings:{key}"]')
    if not link.is_visible():
        page.get_by_role('button', name='Abrir menú', exact=True).click()
    link.click()
    expect(page).to_have_url(origin + '/es/ajustes/' + key)
    host = page.locator('#reui-account-settings[data-reui-ready]')
    section = host.locator(f'[data-settings-page={key}]')
    expect(section.get_by_role('heading', name=title, exact=True, level=1)).to_be_visible()
    return section


def settings_links(page):
    return page.locator('[data-desktop-view^="settings:"]:not([data-desktop-view="settings:back"])')


def alignment(section):
    return section.evaluate('''element => {
        const main = element.getRootNode().host.closest('.main');
        const box = element.getBoundingClientRect();
        const outer = main.getBoundingClientRect();
        const title = element.querySelector('h1');
        const heading = title.getBoundingClientRect();
        const description = element.querySelector('header p').getBoundingClientRect();
        const panel = element.querySelector('[data-slot=card],[data-slot=frame]')?.getBoundingClientRect();
        const style = getComputedStyle(title);
        return { x: heading.x, y: heading.y, margins: [box.left - outer.left, outer.left + main.clientWidth - box.right],
          aligned: Math.abs(heading.x - description.x)<1 && (!panel || Math.abs(heading.x-panel.x)<1),
          font: style.fontFamily, size: style.fontSize, weight: style.fontWeight, line: style.lineHeight };
    }''')


def exercise_team(page, origin, width):
    team = open_settings(page, origin, 'equipo', 'Equipo')
    team.get_by_role('button', name='Crear rol', exact=True).click()
    if BASELINE:
        expect(page.locator('#team-role-name')).to_be_visible()
        capture(page, 'antes-equipo-crear-rol', width)
        page.locator('#modalBox').get_by_role('button', name='Cancelar', exact=True).click()
    else:
        role_sheet = page.get_by_role('dialog', name='Crear rol', exact=True)
        expect(role_sheet).to_have_attribute('data-slot', 'sheet-content')
        capture(page, 'despues-equipo-crear-rol', width)
        role_sheet.get_by_role('textbox', name='Nombre del rol').fill('Revisión ficticia')
        role_sheet.get_by_label('Permisos', exact=True).click()
        page.get_by_role('option', name=re.compile(r'^Gestoría')).click()
        page.evaluate('teamFixture.duplicate=true')
        role_sheet.get_by_role('button', name='Guardar cambios').click()
        expect(role_sheet.get_by_role('alert')).to_contain_text('Ya existe un rol con ese nombre')
        expect(role_sheet.get_by_role('textbox', name='Nombre del rol')).to_have_value('Revisión ficticia')
        page.evaluate('teamFixture.duplicate=false')
        role_sheet.get_by_role('button', name='Guardar cambios').click()
        expect(role_sheet).to_have_count(0)
        team.get_by_role('button', name='Editar rol Revisión ficticia').click()
        role_sheet = page.get_by_role('dialog', name='Editar rol', exact=True)
        role_sheet.get_by_role('textbox', name='Nombre del rol').fill('Revisión actualizada')
        role_sheet.get_by_role('button', name='Guardar cambios').click()
        expect(role_sheet).to_have_count(0)
        team.get_by_role('button', name='Acciones de Mateo Prueba').click()
        page.get_by_role('menuitem', name='Cambiar rol', exact=True).click()
        assignment = page.get_by_role('dialog', name='Cambiar rol', exact=True)
        expect(assignment).to_have_attribute('data-slot', 'sheet-content')
        assignment.get_by_label('Rol', exact=True).click()
        page.get_by_role('option', name='Revisión actualizada', exact=True).click()
        capture(page, 'despues-equipo-cambiar-rol', width)
        assignment.get_by_role('button', name='Guardar cambios').click()
        expect(assignment).to_have_count(0)
        expect(team.get_by_role('row', name=re.compile('Mateo Prueba'))).to_contain_text('Revisión actualizada')
        assert page.evaluate('teamFixture.writes.map(write=>[write.name,write.args.p_id??null,write.args.p_revision??null])') == [
            ['app_rol_guardar', None, None], ['app_rol_guardar', None, None], ['app_rol_guardar', 'role-created', 1],
            ['app_equipo_asignar', None, None]]
        assert page.evaluate('teamFixture.writes.at(-1).args.p_usuario') == 'member-demo'
        team.get_by_role('button', name='Invitar al equipo', exact=True).click()
        invite = page.get_by_role('dialog', name='Invitar al equipo', exact=True)
        expect(invite).to_have_attribute('data-slot', 'sheet-content')
        invite.get_by_role('textbox', name='Correo electrónico').fill('nueva-persona@example.invalid')
        capture(page, 'despues-equipo-invitar', width)
        invite.get_by_role('button', name='Invitar', exact=True).click()
        expect(invite).to_have_count(0)
        assert page.evaluate('teamFixture.sent') == ['nueva-persona@example.invalid']
        assert page.evaluate('teamFixture.writes.at(-1).args.p_admin') is False
        expect(team.get_by_role('button', name='Acciones de Elena Valle')).to_have_count(0)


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
                elif request.url == 'https://chsilowzrtumbcofspwv.supabase.co/functions/v1/calendario-ics' and request.method == 'HEAD':
                    route.fulfill(status=204, headers={'access-control-allow-origin': '*'})
                elif request.url == 'https://chsilowzrtumbcofspwv.supabase.co/functions/v1/calendario-ics?t=' + ('a' * 48) and request.method == 'GET':
                    route.fulfill(content_type='text/calendar; charset=utf-8', headers={'access-control-allow-origin': '*'},
                                  body='BEGIN:VCALENDAR\r\nVERSION:2.0\r\nEND:VCALENDAR\r\n')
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
            if TEAM_ONLY:
                menu(page, 'Perfil')
                exercise_team(page, origin, width)
                assert not writes and not errors, (writes, errors)
                print(f'{width} PASS: equipo ficticio', flush=True)
                page.close()
                continue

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

            open_settings(page, origin, 'facturacion', 'Plan')
            billing = page.locator('[data-account-view=facturacion]')
            expect(billing.get_by_role('heading', name='Plan', exact=True, level=1)).to_be_visible()
            expect(billing.get_by_text('Los datos del plan de tu estudio todavía no están disponibles.')).to_be_visible()
            expect(billing.get_by_role('button', name=re.compile('Contratar|Pagar|Descargar'))).to_have_count(0)
            capture(page, 'facturacion-cuenta', width)
            billing.get_by_role('button', name='Volver al perfil').click()
            expect(profile.get_by_role('textbox', name='Nombre', exact=True)).to_have_value('Elena de prueba')

            avatar = page.locator('button[aria-label="Perfil"][aria-haspopup="menu"]')
            avatar.click()
            commands = page.locator('#moderno-shell-popups').get_by_role('menuitem')
            expect(commands).to_have_text(PROFILE_LABELS)
            capture(page, 'menu-usuario', width)
            page.keyboard.press('Escape')
            open_settings(page, origin, 'impuestos', 'Impuestos')
            open_settings(page, origin, 'equipo', 'Equipo')
            expect(page.locator('[data-team-upgrade]')).to_have_count(0)
            open_settings(page, origin, 'estudio', 'Estudio')
            menu(page, 'Perfil')
            menu(page, 'Integraciones')
            expect(page).to_have_url(origin + '/es/ajustes/integraciones')
            center = page.locator('#reui-integrations[data-reui-ready]')
            expect(center.get_by_role('heading', name='Integraciones', exact=True, level=1)).to_be_visible()
            integration_link = page.locator('#moderno-reui-shell [data-desktop-view="settings:integraciones"]')
            expect(integration_link).to_have_attribute('aria-current', 'page')
            expect(settings_links(page)).to_have_text(ACCOUNT_LABELS)
            capture(page, 'menu-lateral-ajustes', width)
            search = center.get_by_role('textbox', name='Buscar integraciones')
            grid = center.locator('[data-integrations-grid]')
            expect(grid).to_have_count(1)
            cards = grid.locator('[data-integration]')
            expect(cards).to_have_count(18)
            logos = cards.locator('img')
            expect(logos).to_have_count(18)
            assert logos.evaluate_all('''async images => {
                await Promise.all(images.map(image => image.decode()));
                return images.every(image => image.naturalWidth > 0);
            }''')
            for category, count in [('all', 18), ('archivos', 3), ('correo', 1), ('calendarios', 2),
                                    ('comunicacion', 2), ('planos', 4), ('ia', 2), ('automatizaciones', 3), ('captura', 1)]:
                expect(center.locator(f'[data-integration-filter={category}] [data-slot=badge]')).to_have_text(str(count))
            all_filter = center.get_by_role('tab', name='Todas', exact=True)
            mail_filter = center.get_by_role('tab', name='Correo', exact=True)
            expect(center.get_by_role('tablist', name='Tipo de integración')).to_have_attribute('data-variant', 'line')
            expect(all_filter).to_have_attribute('aria-selected', 'true')
            assert all_filter.evaluate('tab => getComputedStyle(tab, "::after").opacity === "1"')
            assert mail_filter.evaluate('tab => getComputedStyle(tab, "::after").opacity === "0"')
            gmail = grid.locator('[data-integration=gmail]')
            expect(gmail.locator(':scope > [data-slot=frame-panel] + [data-slot=frame-panel-footer]')).to_have_count(1)
            connection_badges = grid.locator('[data-integration-connected]')
            expect(connection_badges).to_have_count(1)
            gmail_badge = gmail.locator('[data-integration-connected]')
            expect(gmail_badge).to_have_text('Conectada')
            color = gmail_badge.evaluate('''element => {
                const canvas = document.createElement('canvas');
                canvas.width = canvas.height = 1;
                const context = canvas.getContext('2d');
                context.fillStyle = getComputedStyle(element).backgroundColor;
                context.fillRect(0, 0, 1, 1);
                return Array.from(context.getImageData(0, 0, 1, 1).data);
            }''')
            assert color[3] > 0 and color[1] > max(color[0], color[2]), color
            measure = alignment(center.locator('[data-integrations-center]'))
            assert abs(measure['margins'][0] - measure['margins'][1]) < 3, measure
            assert 'Moderno ReUI Inter' in measure['font'], measure
            geometry = grid.evaluate('''element => {
                const bounds = element.getBoundingClientRect();
                const cards = [...element.querySelectorAll('[data-integration]')].map(card => card.getBoundingClientRect());
                const rows = new Map();
                for (const card of cards) {
                    const row = Math.round(card.y);
                    if (!rows.has(row)) rows.set(row, []);
                    rows.get(row).push(card.height);
                }
                return {
                    columns: new Set(cards.map(card => Math.round(card.x))).size,
                    widths: cards.map(card => card.width),
                    rowHeights: [...rows.values()],
                    inside: cards.every(card => card.left >= bounds.left - 1 && card.right <= bounds.right + 1),
                    pageWidth: document.documentElement.scrollWidth,
                    viewport: window.innerWidth,
                };
            }''')
            assert geometry['columns'] in ([4] if width >= 1100 else [2, 3]), geometry
            assert max(geometry['widths']) - min(geometry['widths']) <= 1, geometry
            assert all(max(row) - min(row) <= 1 for row in geometry['rowHeights']), geometry
            assert geometry['inside'] and geometry['pageWidth'] <= geometry['viewport'], geometry
            capture(page, 'catalogo-integraciones', width)
            if CAPTURES and width >= 1100:
                complete_height = int(grid.evaluate('element => element.getBoundingClientRect().bottom')) + 24
                page.set_viewport_size({'width': width, 'height': max(height, complete_height)})
                capture(page, 'catalogo-integraciones-completo', width)
                page.set_viewport_size({'width': width, 'height': height})
            center.locator('[data-integration-filter=captura]').click()
            expect(cards).to_have_count(1)
            expect(grid.locator('[data-integration=clipper]')).to_be_visible()
            if width < 1100:
                assert center.locator('[data-integration-filters]').evaluate('row => row.scrollLeft > 0')
                capture(page, 'filtro-integraciones-desplazado', width)
            all_filter.click()
            search.fill('Google')
            expect(cards).to_have_count(3)
            for provider in ['drive', 'gmail', 'google-calendar']:
                expect(grid.locator(f'[data-integration={provider}]')).to_be_visible()
            mail_filter.click()
            expect(mail_filter).to_have_attribute('aria-selected', 'true')
            expect(search).to_have_value('Google')
            expect(cards).to_have_count(1)
            expect(gmail).to_be_visible()
            capture(page, 'filtro-integraciones-correo', width)
            all_filter.click()
            expect(search).to_have_value('Google')
            expect(cards).to_have_count(3)
            search.fill('')
            expect(cards).to_have_count(18)
            frame = page.locator('#moderno-reui-shell [data-reui-workspace-frame]')
            expect(frame).to_be_visible()
            frame_before_detail = frame.bounding_box()
            gmail.get_by_role('button', name='Configurar · Gmail').click()
            sheet = center.get_by_role('dialog', name='Gmail')
            account_picker = sheet.get_by_role('combobox', name='Cuenta o servicio')
            expect(account_picker).to_have_text('buzon-ficticio@example.invalid')
            assert frame.bounding_box() == frame_before_detail
            capture(page, 'panel-gmail', width)
            account_picker.click()
            center.get_by_role('option', name='buzon-alterno@example.invalid').click()
            expect(account_picker).to_have_text('buzon-alterno@example.invalid')
            sheet.get_by_role('button', name='Desconectar cuenta').click()
            expect(sheet.get_by_text('Tus mensajes y archivos permanecerán en Gmail.', exact=False)).to_be_visible()
            sheet.get_by_role('button', name='Cancelar', exact=True).click()
            assert page.evaluate('integrationsFixture.mailDeleteAttempts') == 0
            expect(sheet.get_by_role('button', name='Desconectar cuenta')).to_be_visible()
            sheet.get_by_role('button', name='Cerrar', exact=True).last.click()
            page.evaluate("""() => {
                integrationsFixture.mailAlternate = false;
                integrationsFixture.mailStatus = 'error';
                window.dispatchEvent(new Event('focus'));
            }""")
            expect(gmail).to_be_visible()
            expect(connection_badges).to_have_count(0)
            expect(gmail.get_by_text('Requiere reconexión', exact=True)).to_have_count(0)
            gmail.get_by_role('button', name='Ver detalles · Gmail').click()
            sheet.get_by_role('button', name='Desconectar cuenta').click()
            sheet.get_by_role('button', name='Desconectar', exact=True).click()
            expect(sheet.get_by_role('alert').get_by_text('No se ha podido desconectar esta cuenta.', exact=False)).to_be_visible()
            assert page.evaluate('integrationsFixture.mailDeleteAttempts') == 1
            page.evaluate('integrationsFixture.mailDeleteFails=false')
            sheet.get_by_role('button', name='Desconectar', exact=True).click()
            expect(sheet).to_have_count(0)
            assert page.evaluate('integrationsFixture.mailDeleteAttempts') == 2
            assert page.evaluate('!integrationsFixture.mailConnected')
            expect(gmail).to_be_visible()
            expect(cards).to_have_count(18)
            expect(search).to_have_value('')
            apple = grid.locator('[data-integration=apple-calendar]')
            apple.get_by_role('button', name=re.compile(r'· Apple Calendar$')).click()
            apple_sheet = center.get_by_role('dialog', name='Apple Calendar')
            apple_sheet.get_by_role('button', name='Mostrar enlace').click()
            expect(apple_sheet.get_by_role('link', name='Abrir en Apple Calendar')).to_have_attribute('href', re.compile(r'^webcals://'))
            expect(page.locator('#moderno-secretario-corner')).to_be_hidden()
            capture(page, 'panel-apple-calendar', width)
            apple_sheet.get_by_role('button', name='Cerrar', exact=True).last.click()
            apple.get_by_role('button', name=re.compile(r'· Apple Calendar$')).click()
            apple_sheet.get_by_role('button', name='Revocar enlace').click()
            apple_sheet.get_by_role('button', name='Revocar enlace', exact=True).last.click()
            expect(apple_sheet).to_have_count(0)
            assert page.evaluate('!integrationsFixture.appleIssued')
            expect(apple).to_be_visible()
            search.fill('Rayon')
            center.get_by_role('button', name='Ver detalles · Rayon Design').click()
            rayon_sheet = center.get_by_role('dialog', name='Rayon Design')
            expect(rayon_sheet.get_by_role('button', name='Abrir Proyectos')).to_be_visible()
            capture(page, 'panel-rayon', width)
            rayon_sheet.get_by_role('button', name='Cerrar', exact=True).last.click()
            page.go_back()
            expect(profile.get_by_role('textbox', name='Nombre', exact=True)).to_have_value('Elena de prueba')
            menu(page, 'Integraciones')
            expect(search).to_have_value('')
            expect(center.locator('[data-integration]')).to_have_count(18)

            menu(page, 'Preferencias')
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
            menu(page, 'Preferencias')
            expect(settings.get_by_role('switch', name='Me asignan una tarea')).to_be_checked()
            expect(settings.get_by_role('button', name='Oscuro')).to_have_attribute('aria-pressed', 'true')

            settings.get_by_role('button', name='Claro').click()
            measurements = []
            frame_before_navigation = frame.bounding_box()
            for key, title in PAGES:
                section = open_settings(page, origin, key, title)
                assert frame.bounding_box() == frame_before_navigation, key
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

            exercise_team(page, origin, width)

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
            menu(page, 'Integraciones')
            expect(center).to_have_class(re.compile(r'\bdark\b'))
            expect(center.locator('[data-integration]')).to_have_count(18)
            capture(page, 'catalogo-integraciones-oscuro', width)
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
            expect(settings_links(page)).to_have_text(['Perfil', 'Preferencias', 'Integraciones'])
            page.locator('button[aria-label="Perfil"][aria-haspopup="menu"]').click()
            expect(page.locator('#moderno-shell-popups').get_by_role('menuitem')).to_have_text(PROFILE_LABELS)
            page.get_by_role('menuitem', name='Integraciones', exact=True).click()
            expect(gmail).to_be_visible()
            expect(connection_badges).to_have_count(0)
            gmail.get_by_role('button', name='Ver detalles · Gmail').click()
            expect(sheet.get_by_text('buzon-ficticio@example.invalid', exact=False)).to_have_count(0)
            expect(sheet.get_by_role('button', name='Desconectar cuenta')).to_have_count(0)
            assert not writes and not errors, (writes, errors)
            print(f'{width} PASS: Ajustes, navegación, catálogo, Gmail y Apple Calendar con datos ficticios', flush=True)
            page.close()

            sandbox = browser.new_page(viewport={'width': width, 'height': height}, locale='es-ES', reduced_motion='reduce')
            sandbox.on('pageerror', lambda error: errors.append(str(error)))
            sandbox.route('**/*', isolate)
            sandbox.route('**/settings-ui.js?*', lambda route: route.fulfill(
                content_type='application/javascript',
                body='window.MODERNO_BILLING_CONFIG={enabled:true};\n' + (ROOT / 'app/settings-ui.js').read_text()))
            sandbox.goto(origin, wait_until='domcontentloaded', timeout=45000)
            sandbox.wait_for_function("!!window.ModernoProfileComponent?.mountAccountSettings && !document.documentElement.classList.contains('app-boot')")
            sandbox.evaluate(FIXTURE)
            sandbox.evaluate('''() => {
                const original = sb.rpc;
                window.teamPlanFixture = {reads:0, edge:[], state:'free', plan:'free', collaboration:false};
                sb.rpc = (name, args) => {
                    if (name !== 'app_billing_overview') return original(name, args);
                    const fixture = teamPlanFixture;
                    fixture.reads++;
                    if (args.p_estudio !== ESTUDIO_ID || _accessRole !== 'admin') throw new Error('Acceso incorrecto');
                    return Promise.resolve({data:{state:fixture.state,plan:fixture.plan,checkout_available:true,
                        entitlements:{collaboration:fixture.collaboration}}});
                };
                sb.functions = {invoke:(name, {body}) => {
                    teamPlanFixture.edge.push([name, body.action]);
                    return Promise.resolve({data:{checkout_available:body.action === 'details'}});
                }};
            }''')
            menu(sandbox, 'Perfil')
            open_settings(sandbox, origin, 'equipo', 'Equipo')
            upgrade = sandbox.locator('[data-team-upgrade]')
            expect(upgrade.get_by_role('heading', name='Trabajo en equipo')).to_be_visible()
            assert sandbox.evaluate('teamPlanFixture.edge') == []
            capture(sandbox, 'team-ampliar', width)
            upgrade.get_by_role('button', name='Ver planes', exact=True).click()
            expect(sandbox).to_have_url(origin + '/es/ajustes/facturacion')
            plans = sandbox.get_by_role('dialog', name='Planes de Moderno.app')
            expect(plans.get_by_role('button', name='Elegir Estudio')).to_be_visible()
            assert sandbox.evaluate('teamPlanFixture.edge') == [['billing-portal', 'details']]
            sandbox.keyboard.press('Escape')
            sandbox.evaluate("Object.assign(teamPlanFixture,{state:'paid',plan:'estudio',collaboration:true})")
            open_settings(sandbox, origin, 'equipo', 'Equipo')
            sandbox.wait_for_function('teamPlanFixture.reads === 3')
            expect(upgrade).to_have_count(0)
            expect(sandbox.get_by_text('Mateo Prueba', exact=True)).to_be_visible()
            assert sandbox.evaluate('teamPlanFixture.edge') == [['billing-portal', 'details']]
            assert not writes and not errors, (writes, errors)
            print(f'{width} PASS: menú de usuario y ampliación de Team en Sandbox ficticio', flush=True)
            sandbox.close()
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=5)
