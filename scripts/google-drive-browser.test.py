"""Google Drive from Integraciones to Documentos, with a fictitious provider."""
import ast
import os
from pathlib import Path
import shutil
import socket
import subprocess
import time
import urllib.request

from playwright.sync_api import expect, sync_playwright


ROOT = Path(__file__).resolve().parents[1]
settings = ast.parse((ROOT / 'scripts/account-settings-browser.test.py').read_text())
fixtures = {node.targets[0].id: ast.literal_eval(node.value) for node in settings.body
            if isinstance(node, ast.Assign) and isinstance(node.targets[0], ast.Name)
            and node.targets[0].id in {'FIXTURE', 'AUTH_SDK'}}
shared_file = 'https://docs.google.com/document/d/fixture-file/edit'
oauth = """window.google = { accounts: { oauth2: {
    initTokenClient: options => ({
        requestAccessToken: () => {
          if (options.include_granted_scopes || options.scope !== 'https://www.googleapis.com/auth/drive.file')
            throw Error('Permiso de prueba incorrecto');
          options.callback({access_token:'token-fixture', expires_in:3600});
        },
    }),
    hasGrantedAllScopes: () => true,
    revoke: (token, callback) => {
        if(token !== 'token-fixture') throw Error('Token inesperado');
        window.driveRevoked = true;
        callback({successful:true});
    },
}}};"""
picker = """window.gapi={load:(name, options)=>options.callback()};
window.google.picker={
  Action:{PICKED:'picked',CANCEL:'cancel'}, ViewId:{DOCS:'docs'},
  DocsView: class {
    setEnableDrives(value) { if (!value) throw Error('Shared drives required'); return this; }
    setIncludeFolders() { return this; }
    setSelectFolderEnabled() { return this; }
    setParent(id) { if (id !== 'fixture-drive') throw Error('Unexpected shared drive'); return this; }
  },
  PickerBuilder: class {
    setAppId() { return this; } setDeveloperKey() { return this; } setOrigin() { return this; }
    setOAuthToken(token) { if(token !== 'token-fixture') throw Error('Unexpected token'); return this; }
    addView() { return this; }
    setCallback(callback) { this.callback=callback; return this; }
    build() { return {setVisible:() => this.callback({action:'picked',docs:[{id:'fixture-file'}]})}; }
  },
};"""

with socket.socket() as sock:
    sock.bind(('127.0.0.1', 0))
    port = sock.getsockname()[1]
origin = f'http://127.0.0.1:{port}'
server = subprocess.Popen(['node', 'scripts/dev-server.mjs'], cwd=ROOT, stdout=subprocess.DEVNULL,
    env=dict(os.environ, PORT=str(port), SUPABASE_URL='https://chsilowzrtumbcofspwv.supabase.co',
             SUPABASE_ANON_KEY='sb_publishable_isolated_drive_fixture_only',
             MODERNO_GOOGLE_DRIVE_CLIENT_ID='fixture.apps.googleusercontent.com',
             MODERNO_GOOGLE_DRIVE_PICKER_KEY='AIzaFixture', MODERNO_GOOGLE_DRIVE_PROJECT_NUMBER='12345',
             MODERNO_GOOGLE_DRIVE_SHARED_DRIVE_ID='fixture-drive'))
try:
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    for _ in range(120):
        try:
            with opener.open(origin, timeout=1) as response:
                assert 'moderno_pruebas_chsilowzrtumbcofspwv' in response.read().decode()
            break
        except OSError:
            time.sleep(.05)
    else:
        raise AssertionError('No se pudo abrir Moderno Prueba aislado.')

    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which('chromium'), args=['--no-sandbox'])
        for width in (1440, 390):
            context = browser.new_context(viewport={'width': width, 'height': 900}, locale='es-ES')
            page = context.new_page()
            errors, unexpected_writes, selected_drives = [], [], []
            provider = {'driveId': 'otra-unidad'}
            page.on('pageerror', lambda error: errors.append(str(error)))
            headers = {'access-control-allow-origin': origin, 'access-control-allow-headers': 'authorization'}

            def route(request):
                url = request.request.url
                if request.request.method not in ('GET', 'HEAD', 'OPTIONS'):
                    unexpected_writes.append(url)
                    return request.abort()
                if url.startswith(origin + '/'):
                    return request.continue_()
                if url == 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2':
                    return request.fulfill(content_type='application/javascript', body=fixtures['AUTH_SDK'])
                if url == 'https://accounts.google.com/gsi/client':
                    return request.fulfill(content_type='application/javascript', body=oauth)
                if url == 'https://apis.google.com/js/api.js':
                    return request.fulfill(content_type='application/javascript', body=picker)
                if url.startswith('https://www.googleapis.com/drive/v3/'):
                    if request.request.method == 'OPTIONS':
                        return request.fulfill(status=204, headers=headers)
                    assert request.request.headers.get('authorization') == 'Bearer token-fixture'
                    if '/about?' in url:
                        return request.fulfill(json={'user': {'emailAddress': 'drive@example.invalid'}}, headers=headers)
                    assert 'supportsAllDrives=true' in url
                    selected_drives.append(provider['driveId'])
                    return request.fulfill(json={'id': 'fixture-file', 'name': 'Memoria ficticia',
                        'driveId': provider['driveId'], 'webViewLink': shared_file,
                        'mimeType': 'application/vnd.google-apps.document'}, headers=headers)
                if url == shared_file:
                    return request.fulfill(content_type='text/plain', body='Documento original ficticio')
                return request.abort()

            context.route('**/*', route)
            page.goto(origin + '/es/ajustes/integraciones', wait_until='networkidle')
            page.evaluate(fixtures['FIXTURE'])
            page.evaluate("""() => {
                Object.assign(state.projects[0], {id: 9001, num: 'PR-9001', name: 'Proyecto ficticio', tpl: false, files: []});
                const save = persistEditorCopy;
                window.savedDriveRecords = [];
                persistEditorCopy = async () => {
                    await save();
                    savedDriveRecords.push(structuredClone(state.projects[0].files));
                };
            }""")
            center = page.locator('#reui-integrations')
            drive = center.locator('[data-integration=drive]')
            expect(center.locator('[data-integrations-grid]')).to_have_count(1)
            expect(center.locator('[data-integration]')).to_have_count(18)
            expect(center.get_by_role('tab', name='Todas')).to_have_attribute('aria-selected', 'true')
            drive.get_by_role('button', name='Conectar cuenta · Google Drive').click()
            sheet = center.get_by_role('dialog', name='Google Drive')
            sheet.get_by_role('button', name='Conectar cuenta', exact=True).click()
            expect(drive.get_by_text('Conectada', exact=True)).to_be_visible()
            drive.get_by_role('button', name='Configurar · Google Drive').click()
            expect(sheet.get_by_text('drive@example.invalid')).to_be_visible()
            sheet.get_by_role('button', name='Abrir Proyectos').click()
            page.evaluate('projectOpen(9001)')
            page.locator('.studio-project-tools').get_by_role('tab', name='Documentos', exact=True).click()
            docs = page.locator('.project-google-drive')
            pick = docs.get_by_role('button', name='Vincular desde Google Drive')
            pick.click()
            expect(docs.get_by_role('status')).to_have_text('Elige un documento de la unidad compartida autorizada.')
            assert page.evaluate('state.projects[0].files.length') == 0
            provider['driveId'] = 'fixture-drive'
            pick.click()
            link = docs.get_by_role('link', name='Memoria ficticia')
            expect(link).to_have_attribute('href', shared_file)
            assert page.evaluate("""() => {
                const file = savedDriveRecords.at(-1)[0];
                return file.cli === false && !fileOk(file) && !file.data && !file.url &&
                    !JSON.stringify(file).includes('token-fixture');
            }""")
            assert 'token-fixture' not in page.evaluate('JSON.stringify(localStorage)')
            with page.expect_popup() as popup:
                link.click()
            expect(popup.value.locator('body')).to_have_text('Documento original ficticio')
            popup.value.close()
            pick.click()
            expect(docs.get_by_role('status')).to_have_text('El documento ya está vinculado a este proyecto.')
            page.locator('.studio-project-tools').get_by_role('tab', name='Planos', exact=True).click()
            page.locator('.studio-project-tools').get_by_role('tab', name='Documentos', exact=True).click()
            expect(link).to_be_visible()
            docs.get_by_role('button', name='Desvincular Memoria ficticia').click()
            page.locator('#modalBox').get_by_role('button', name='Desvincular', exact=True).click()
            expect(link).to_have_count(0)
            assert page.evaluate('savedDriveRecords.at(-1).length') == 0
            response = context.new_page()
            response.goto(shared_file)
            expect(response.locator('body')).to_have_text('Documento original ficticio')
            response.close()
            page.evaluate("SettingsUI.open('integraciones')")
            drive.get_by_role('button', name='Configurar · Google Drive').click()
            sheet.get_by_role('button', name='Desconectar cuenta').click()
            sheet.get_by_role('button', name='Desconectar', exact=True).click()
            expect(drive.get_by_text('Conectada', exact=True)).to_have_count(0)
            assert page.evaluate('window.driveRevoked')
            assert selected_drives == ['otra-unidad', 'fixture-drive', 'fixture-drive']
            assert not errors, errors
            assert not unexpected_writes, unexpected_writes
            print(f'{width} PASS: cuenta verificada, unidad autorizada, vinculación, apertura, desvinculación y revocación simuladas.', flush=True)
            context.close()
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=5)
