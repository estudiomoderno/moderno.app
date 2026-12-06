"""Project notebooks, complete ReUI editors and local recovery with synthetic records."""
from pathlib import Path
import ast,base64,os,re,shutil,socket,subprocess,time,urllib.request
from playwright.sync_api import sync_playwright,expect

repo=Path(__file__).resolve().parents[1]
parsed=ast.parse((repo/'scripts/shopping-loading-browser.test.py').read_text())
fixture=next(ast.literal_eval(n.value) for n in parsed.body if isinstance(n,ast.Assign) and any(isinstance(t,ast.Name) and t.id=='fixture_setup' for t in n.targets))
image=base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jzS0AAAAASUVORK5CYII=')
with socket.socket() as sock:
    sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
origin=f'http://127.0.0.1:{port}'
server=subprocess.Popen(['node','scripts/dev-server.mjs'],cwd=repo,env=dict(os.environ,PORT=str(port),SUPABASE_URL='https://chsilowzrtumbcofspwv.supabase.co',SUPABASE_ANON_KEY='sb_publishable_offline_fixture_only_no_credentials_49'),stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
opener=urllib.request.build_opener(urllib.request.ProxyHandler({}))
workbooks="""()=>JSON.parse(state.projects[0].note?.split('\\n').slice(1).join('\\n')||'{"books":[]}').books"""

try:
    for _ in range(120):
        try:
            with opener.open(origin,timeout=1) as response:
                assert 'moderno_pruebas_chsilowzrtumbcofspwv' in response.read().decode()
            break
        except OSError:time.sleep(.05)
    else:raise AssertionError('The isolated server did not start')

    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or shutil.which('chromium'),headless=True,args=['--no-sandbox'])
        for width in map(int,os.environ.get('MODERNO_NOTES_TEST_WIDTHS','1440,768,390').split(',')):
            page=browser.new_page(viewport={'width':width,'height':900},has_touch=width<1000)
            page.add_init_script('window.MODERNO_PROJECT_SIDEBAR_ENABLED=false;')
            writes=[];errors=[];external=[]
            page.on('pageerror',lambda error:errors.append(str(error)))
            def route(request):
                url=request.request.url
                if not url.startswith(origin+'/'):
                    if '/brand/project-notes/frame.html' in request.request.frame.url and not url.startswith(('data:','blob:')):external.append(url)
                    request.abort()
                elif request.request.method not in ['GET','HEAD']:
                    writes.append(request.request.method);request.abort()
                else:request.continue_()
            page.route('**/*',route);page.goto(origin,wait_until='networkidle');page.evaluate(fixture)
            page.evaluate("ESTUDIO_ID='fixture-notes';state.projects[0].notes='Nota previa sin cambios';projTab('planos')")
            dock=page.locator('.studio-project-tools')
            dock.get_by_role('tab',name='Notas',exact=True).click()
            expect(dock.get_by_role('tab',name='Notas',exact=True)).to_have_attribute('aria-selected','true')
            frame=page.frame_locator('.project-notes-frame')
            expect(frame.get_by_role('textbox',name='Notas internas del proyecto',exact=True)).to_have_value('Nota previa sin cambios')
            def show_sidebar():
                trigger=frame.get_by_role('button',name='Cuadernos',exact=True)
                if trigger.is_visible() and not frame.get_by_role('navigation',name='Cuadernos y páginas').is_visible():trigger.click()
                expect(frame.get_by_role('navigation',name='Cuadernos y páginas')).to_be_visible()
            def choose(label,option):
                frame.get_by_role('combobox',name=label,exact=True).click()
                frame.get_by_role('option',name=option,exact=True).click()
            def make_book(name):
                show_sidebar();frame.get_by_role('button',name='Nuevo cuaderno',exact=True).click()
                dialog=frame.get_by_role('dialog',name='Nuevo cuaderno')
                dialog.get_by_role('textbox',name='Nombre').fill(name)
                choose('Color del cuaderno','Azul')
                dialog.get_by_role('button',name='Guardar',exact=True).click()
                expect(dialog).to_have_count(0)
            def make_page(book,name,kind):
                show_sidebar();frame.get_by_role('button',name='Acciones del cuaderno '+book,exact=True).click()
                frame.get_by_role('menuitem',name='Nueva página').click()
                dialog=frame.get_by_role('dialog',name='Nueva página')
                dialog.get_by_role('textbox',name='Nombre').fill(name)
                if kind!='Documento':choose('Tipo de página',kind)
                dialog.get_by_role('button',name='Guardar',exact=True).click()
                expect(dialog).to_have_count(0)
            make_book('Cuaderno de muestra')
            make_page('Cuaderno de muestra','Acta ficticia','Documento')
            editor=frame.locator('.tiptap[contenteditable=true]')
            expect(editor).to_be_visible(timeout=12000)
            editor.press('Control+b');editor.press_sequentially('Nota con formato');editor.press('Control+b')
            expect(editor.locator('strong')).to_have_text('Nota con formato')
            frame.locator('input[aria-label="Elegir imagen de la nota"]').set_input_files({'name':'archivo-ficticio.png','mimeType':'image/png','buffer':image})
            expect(editor.get_by_role('img',name='archivo-ficticio.png')).to_be_visible()
            page.wait_for_function("("+workbooks+")().some(b=>b.pages.some(p=>JSON.stringify(p.content).includes('archivo-ficticio.png')))" )
            make_page('Cuaderno de muestra','Croquis ficticio','Lienzo')
            board=frame.get_by_role('region',name='Lienzo editable')
            expect(board).to_have_attribute('aria-busy','false',timeout=20000)
            board.get_by_role('button',name='Rectángulo',exact=False).first.click()
            drawing=board.locator('canvas.interactive')
            expect(drawing).to_be_visible()
            bounds=drawing.bounding_box()
            x=bounds['x']+bounds['width']*.50;y=bounds['y']+bounds['height']*.43
            if width==768:
                cdp=page.context.new_cdp_session(page)
                cdp.send('Input.dispatchMouseEvent',{'type':'mousePressed','button':'left','buttons':1,'clickCount':1,'pointerType':'pen','x':x,'y':y,'force':.4})
                cdp.send('Input.dispatchMouseEvent',{'type':'mouseMoved','button':'left','buttons':1,'pointerType':'pen','x':x+70,'y':y+60,'force':.6})
                cdp.send('Input.dispatchMouseEvent',{'type':'mouseReleased','button':'left','pointerType':'pen','x':x+70,'y':y+60,'clickCount':1})
            else:
                page.mouse.move(x,y);page.mouse.down();page.mouse.move(x+72,y+62,steps=6);page.mouse.up()
            page.wait_for_function("("+workbooks+")().some(b=>b.pages.some(p=>p.content.elements?.some(element=>element.type==='rectangle')))" )
            with page.expect_file_chooser() as picker:
                board.get_by_role('button',name='Imagen',exact=False).first.click()
            picker.value.set_files({'name':'foto-ficticia.png','mimeType':'image/png','buffer':image})
            page.mouse.click(x+25,y+80)
            page.wait_for_function("("+workbooks+")().some(b=>b.pages.some(p=>p.content.elements?.some(element=>element.type==='image')&&p.content.files?.length===1))" )
            if width==1440:
                board.get_by_role('button',name='Dibujar',exact=False).first.click()
                page.mouse.move(x+18,y+74);page.mouse.down();page.mouse.move(x+55,y+108,steps=8);page.mouse.up()
                page.wait_for_function("("+workbooks+")().some(b=>b.pages.some(p=>p.content.elements?.some(element=>element.type==='freedraw')))" )
            frame.get_by_role('button',name='Exportar',exact=True).click()
            expect(frame.get_by_role('dialog')).to_be_visible()
            download_button=frame.get_by_role('dialog').get_by_role('button',name='Download',exact=True)
            expect(download_button).to_be_enabled(timeout=12000)
            with page.expect_download() as downloaded:download_button.click()
            assert downloaded.value.path().read_bytes().startswith(b'\x89PNG\r\n\x1a\n')
            page.evaluate("document.body.classList.add('dark')")
            expect(board.locator('.excalidraw')).to_have_class(re.compile('theme--dark'))
            dock.get_by_role('tab',name='Planos',exact=True).click()
            expect(page.locator('.project-notes-frame')).to_have_count(0)
            dock.get_by_role('tab',name='Notas',exact=True).click()
            expect(board).to_have_attribute('aria-busy','false',timeout=20000)
            show_sidebar()
            section=frame.get_by_role('button',name='Cuaderno de muestra',exact=True)
            section.click();expect(section).to_have_attribute('aria-expanded','false')
            section.click();expect(section).to_have_attribute('aria-expanded','true')
            frame.get_by_role('button',name='Acta ficticia',exact=True).click()
            expect(editor.locator('strong')).to_have_text('Nota con formato')
            expect(editor.get_by_role('img',name='archivo-ficticio.png')).to_be_visible()
            dock.get_by_role('tab',name='Planos',exact=True).click()
            expect(page.locator('.project-notes-frame')).to_have_count(0)
            dock.get_by_role('tab',name='Notas',exact=True).click()
            expect(editor.locator('strong')).to_have_text('Nota con formato')
            assert page.evaluate('state.projects[0].notes')=='Nota previa sin cambios'
            if width==1440:
                page.wait_for_function("(localStorage.getItem(LS_KEY)||'').includes('moderno-notas/1')")
                page.reload(wait_until='networkidle')
                page.evaluate("""()=>{ESTUDIO_ID='fixture-notes';_accessRole='admin';_accessLoading=false;
                 state.sessionUser={name:'Persona ficticia',mail:'persona@example.invalid',id:'fixture'};
                 applySessionUI();showLogin(false);projectOpen(9001);projTab('notas');render();}""")
                expect(dock.get_by_role('tab',name='Notas',exact=True)).to_have_attribute('aria-selected','true')
                show_sidebar()
                section=frame.get_by_role('button',name='Cuaderno de muestra',exact=True)
                if section.get_attribute('aria-expanded')=='false':section.click()
                frame.get_by_role('button',name='Acta ficticia',exact=True).click()
                expect(editor.locator('strong')).to_have_text('Nota con formato')
                show_sidebar();frame.get_by_role('button',name='Croquis ficticio',exact=True).click()
                expect(board).to_have_attribute('aria-busy','false',timeout=20000)
                assert page.evaluate("("+workbooks+")().some(b=>b.pages.some(p=>p.content.elements?.some(element=>element.type==='image')&&p.content.files?.length===1))")
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
            assert not writes,writes
            assert not errors,errors
            assert not external,external
            print(width,'PASS: Notas anteriores, Sidebar 3, Tiptap, Excalidraw, guarda y recupera ambas páginas',flush=True)
            page.close()
        browser.close()
finally:
    server.terminate();server.wait(timeout=10)
