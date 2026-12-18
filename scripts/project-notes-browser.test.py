"""Project notebooks, complete ReUI editors and local recovery with synthetic records."""
from pathlib import Path
import ast,base64,os,re,shutil,socket,subprocess,time,urllib.request
from playwright.sync_api import sync_playwright,expect,TimeoutError as BrowserTimeout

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
screenshots=os.environ.get('MODERNO_SAVE_CAPTURES')
if screenshots:Path(screenshots).mkdir(parents=True,exist_ok=True)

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
            page.route('**/*',route)
            for attempt in range(2):
                page.goto(origin,wait_until='load')
                try:page.wait_for_function('Boolean(window.ModernoProjectStudio)',timeout=5000);break
                except BrowserTimeout:
                    if attempt==1:raise
            page.evaluate(fixture)
            page.evaluate("ESTUDIO_ID='fixture-notes';state.projects[0].notes='Nota previa sin cambios';projTab('planos')")
            page.wait_for_function("""()=>{
              if(!document.querySelector('.studio-project-tools')){render();ModernoProjectStudio.refresh();}
              return Boolean(document.querySelector('.studio-project-tools')?.shadowRoot?.querySelector('[role=tab]'));
            }""",polling=250)
            dock=page.locator('.studio-project-tools')
            dock.get_by_role('tab',name='Notas',exact=True).click()
            expect(dock.get_by_role('tab',name='Notas',exact=True)).to_have_attribute('aria-selected','true')
            frame=page.frame_locator('.project-notes-frame')
            expect(frame.get_by_role('textbox',name='Notas internas del proyecto',exact=True)).to_have_value('Nota previa sin cambios')
            iframe=page.locator('.project-notes-frame')
            assert iframe.evaluate("""frame=>{
                const bottom=frame.getBoundingClientRect().bottom;
                return Math.abs(bottom-document.querySelector('.main').getBoundingClientRect().bottom)<2 &&
                    bottom>document.querySelector('.studio-project-tools').getBoundingClientRect().top;
            }""")
            def show_sidebar():
                trigger=frame.get_by_role('button',name='Cuadernos',exact=True)
                if trigger.is_visible() and not frame.get_by_role('navigation',name='Cuadernos y páginas').is_visible():trigger.click()
                expect(frame.get_by_role('navigation',name='Cuadernos y páginas')).to_be_visible()
            show_sidebar()
            rail=frame.locator('[data-project-notes-rail]')
            assert rail.evaluate("""element=>{
                const style=getComputedStyle(element);
                const edge=element.getBoundingClientRect().bottom;
                const editor=document.querySelector('[data-project-notes-editor]');
                const editorEdge=editor.getBoundingClientRect().bottom;
                return Math.abs(edge-innerHeight)<2 && style.backgroundColor!=='rgba(0, 0, 0, 0)' &&
                    (editorEdge===0 || Math.abs(edge-editorEdge)<2 && style.borderInlineEndWidth==='1px');
            }""")
            folders=frame.get_by_role('navigation',name='Cuadernos y páginas')
            expect(folders.get_by_role('button',name='Notas anteriores',exact=True)).to_have_css('background-color','rgb(240, 245, 252)')
            assert folders.evaluate("""element=>{
                const style=getComputedStyle(element);
                return parseFloat(style.paddingBlockEnd)>0 && style.paddingBlockEnd===style.scrollPaddingBlockEnd;
            }""")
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
            page.wait_for_function("!ModernoProjectNotes.dirty()")
            expect(frame.get_by_text(re.compile(r'^Guardando|^Guardado$'))).to_have_count(0)
            if width in (1440,768):
                page.evaluate(r"""() => {
                    window.previousNoteSave = persistEditorCopy;
                    window.noteSaveStarted = false;
                    window.saveSignals = [];
                    const notes = document.querySelector('.project-notes-frame').contentDocument;
                    const observe = () => {
                        if(document.getElementById('moderno-sync-feedback')||
                            notes.body.innerText.split('\n').some(line=>/^(Guardando|Guardado$)/.test(line.trim())))
                          saveSignals.push('indicador visible');
                    };
                    window.saveMonitor=new MutationObserver(observe);
                    for(const body of [document.body, notes.body])saveMonitor.observe(body,{subtree:true,characterData:true,childList:true});
                    observe();
                    persistEditorCopy=async()=>{
                        noteSaveStarted=true;
                        await new Promise(resolve=>{window.releaseNoteSave=resolve;});
                        return previousNoteSave();
                    };
                }""")
                editor.press('End');editor.press('Enter');page.keyboard.insert_text('Edición con respuesta lenta')
                page.wait_for_function('noteSaveStarted')
                dock.get_by_role('tab',name='Planos',exact=True).click()
                expect(dock.get_by_role('tab',name='Notas',exact=True)).to_have_attribute('aria-selected','true')
                expect(page.locator('#moderno-sync-feedback')).to_have_count(0)
                page.evaluate("()=>{persistEditorCopy=previousNoteSave;releaseNoteSave()}")
                expect(dock.get_by_role('tab',name='Planos',exact=True)).to_have_attribute('aria-selected','true')
                dock.get_by_role('tab',name='Notas',exact=True).click()
                expect(editor).to_contain_text('Edición con respuesta lenta')
                assert page.evaluate('()=>{saveMonitor.disconnect();return saveSignals.length===0}')
                page.evaluate("()=>{persistEditorCopy=async()=>{throw Error('Almacenamiento ficticio no disponible')};}")
                editor.press('Control+End');editor.press('Enter');page.keyboard.insert_text('Cambios conservados para reintentar')
                alert=frame.get_by_role('alert').filter(has_text='No se han podido guardar los cambios')
                expect(alert).to_contain_text('Almacenamiento ficticio no disponible')
                expect(editor).to_contain_text('Cambios conservados para reintentar')
                if screenshots:page.screenshot(path=str(Path(screenshots)/f'guardado-reintentar-{width}.png'))
                page.evaluate("()=>{persistEditorCopy=previousNoteSave;}")
                alert.get_by_role('button',name='Reintentar',exact=True).click()
                expect(alert).to_have_count(0)
                page.wait_for_function("("+workbooks+")().some(b=>b.pages.some(p=>JSON.stringify(p.content).includes('Cambios conservados para reintentar')))")
                if screenshots:page.screenshot(path=str(Path(screenshots)/f'guardado-silencioso-{width}.png'))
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
            if width==768:
                frame.get_by_role('button',name='Lápiz',exact=True).click()
                pen_mode=frame.get_by_role('button',name='Escribir solo con lápiz digital',exact=True)
                if pen_mode.get_attribute('aria-pressed')!='true':pen_mode.click()
                expect(pen_mode).to_have_attribute('aria-pressed','true')
                for kind,dx,dy,pressure in [('mousePressed',5,4,.28),('mouseMoved',24,10,.45),('mouseMoved',52,24,.75),('mouseReleased',52,24,0)]:
                    cdp.send('Input.dispatchMouseEvent',{'type':kind,'button':'left','buttons':0 if kind=='mouseReleased' else 1,
                        'clickCount':1,'pointerType':'pen','x':x+dx,'y':y+dy,'force':pressure})
                page.wait_for_function("("+workbooks+")().some(b=>b.pages.some(p=>p.content.elements?.some(e=>e.type==='freedraw'&&e.simulatePressure===false&&e.pressures.length>1)))")
                strokes=page.evaluate("("+workbooks+")().flatMap(b=>b.pages).flatMap(p=>p.content.elements||[]).length")
                paper=frame.locator('.note-paper')
                original=float(paper.evaluate("e=>parseFloat(e.style.width)"))
                cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'id':1,'x':x-32,'y':y},{'id':2,'x':x+32,'y':y}]})
                cdp.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'id':1,'x':x-60,'y':y},{'id':2,'x':x+60,'y':y}]})
                cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
                expect(paper).to_have_attribute('data-position',re.compile('width:'))
                assert float(paper.evaluate("e=>parseFloat(e.style.width)"))>original
                assert page.evaluate("("+workbooks+")().flatMap(b=>b.pages).flatMap(p=>p.content.elements||[]).length")==strokes
                page.set_viewport_size({'width':1024,'height':768})
                expect(drawing).to_be_visible()
                page.set_viewport_size({'width':width,'height':900})
            with page.expect_file_chooser() as picker:
                board.get_by_role('button',name='Imagen',exact=False).first.click()
            picker.value.set_files({'name':'foto-ficticia.png','mimeType':'image/png','buffer':image})
            page.mouse.click(x+25,y+80)
            page.wait_for_function("("+workbooks+")().some(b=>b.pages.some(p=>p.content.elements?.some(element=>element.type==='image')&&p.content.files?.length===1))" )
            if width==1440:
                board.get_by_role('button',name='Dibujar',exact=False).first.click()
                page.mouse.move(x+18,y+74);page.mouse.down();page.mouse.move(x+55,y+108,steps=8);page.mouse.up()
                page.wait_for_function("("+workbooks+")().some(b=>b.pages.some(p=>p.content.elements?.some(element=>element.type==='freedraw')))" )
                pdf=page.evaluate("""async ()=>{
                 const canvas=document.createElement('canvas');canvas.width=160;canvas.height=120;
                 const ctx=canvas.getContext('2d');ctx.fillStyle='#ffde00';ctx.fillRect(0,0,160,120);
                 const jpg=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg'));
                 return await _readDataURL(ModernoPlanEditor.pdf([{width:160,height:120,jpeg:new Uint8Array(await jpg.arrayBuffer())}]));
                }""")
                frame.locator('input[aria-label="Elegir PDF del lienzo"]').set_input_files({'name':'Ficha ficticia.pdf','mimeType':'application/pdf','buffer':base64.b64decode(pdf.split(',',1)[1])})
                dialog=frame.get_by_role('dialog',name='Importar PDF como fondo',exact=True)
                expect(dialog.get_by_role('spinbutton',name='Página del PDF')).to_have_value('1')
                try:expect(dialog.get_by_role('button',name='Incorporar fondo',exact=True)).to_be_enabled(timeout=15000)
                except AssertionError:raise AssertionError(dialog.inner_text())
                dialog.get_by_role('button',name='Incorporar fondo',exact=True).click()
                expect(dialog).to_have_count(0,timeout=20000)
                page.wait_for_function("ModernoProjectNotes.documents(state.projects[0]).some(f=>f.name==='Ficha ficticia.pdf')")
                assert page.evaluate("("+workbooks+")().some(b=>b.pages.some(p=>p.content.files?.some(f=>f.dataURL.startsWith('moderno-notas-pdf/1:1:'))))")
                frame.get_by_role('button',name='Formato de papel',exact=True).click()
                choose('Formato de la página','A4 horizontal')
                choose('Fondo del papel','Puntos')
                expect(frame.locator('.note-paper')).to_have_attribute('data-pattern','dots')
                page.keyboard.press('Escape')
            frame.get_by_role('button',name='Exportar',exact=True).click()
            download_button=frame.get_by_role('menuitem',name='Exportar página como imagen',exact=True)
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
            section=frame.get_by_role('treeitem',name='Cuaderno de muestra',exact=True)
            section.click();expect(section).to_have_attribute('aria-expanded','false')
            section.click();expect(section).to_have_attribute('aria-expanded','true')
            frame.get_by_role('treeitem',name='Acta ficticia',exact=True).click()
            expect(editor.locator('strong')).to_have_text('Nota con formato')
            expect(editor.get_by_role('img',name='archivo-ficticio.png')).to_be_visible()
            dock.get_by_role('tab',name='Planos',exact=True).click()
            expect(page.locator('.project-notes-frame')).to_have_count(0)
            dock.get_by_role('tab',name='Notas',exact=True).click()
            expect(editor.locator('strong')).to_have_text('Nota con formato')
            assert page.evaluate('state.projects[0].notes')=='Nota previa sin cambios'
            if width==1440:
                show_sidebar()
                frame.get_by_role('button',name='Acciones del cuaderno Cuaderno de muestra',exact=True).click()
                with page.expect_download() as downloaded:frame.get_by_role('menuitem',name='Exportar cuaderno en PDF',exact=True).click()
                file=downloaded.value.path().read_bytes();assert file.startswith(b'%PDF')
                assert page.evaluate("""async data=>{
                  const module=await import('/brand/document-pdf/pdf.js');module.GlobalWorkerOptions.workerSrc='/brand/document-pdf/pdf.worker.js';
                  const task=module.getDocument({data:Uint8Array.from(atob(data),c=>c.charCodeAt(0)),isEvalSupported:false});
                  const pdf=await task.promise;const pages=pdf.numPages;await task.destroy();return pages;
                }""",base64.b64encode(file).decode())==2
                frame.get_by_role('button',name='Acciones de Croquis ficticio',exact=True).click()
                original_actions=frame.get_by_role('menu',name='Acciones de Croquis ficticio',exact=True)
                original_actions.get_by_role('menuitem',name='Duplicar página',exact=True).click()
                expect(frame.get_by_role('treeitem',name='Croquis ficticio (copia)',exact=True)).to_be_visible()
                expect(original_actions).to_be_hidden()
                frame.get_by_role('button',name='Acciones de Croquis ficticio (copia)',exact=True).click()
                copy_actions=frame.get_by_role('menu',name='Acciones de Croquis ficticio (copia)',exact=True)
                copy_actions.get_by_role('menuitem',name='Eliminar página',exact=True).click()
                frame.get_by_role('alertdialog',name='Eliminar página').get_by_role('button',name='Eliminar',exact=True).click()
                expect(frame.get_by_role('treeitem',name='Croquis ficticio (copia)',exact=True)).to_have_count(0)
                assert len(page.evaluate('ModernoProjectNotes.documents(state.projects[0]).filter(f=>f.name==="Ficha ficticia.pdf")'))==1
                page.wait_for_function("(localStorage.getItem(LS_KEY)||'').includes('moderno-notas/1')")
                page.wait_for_function('!ModernoProjectNotes.dirty()')
                page.reload(wait_until='networkidle')
                page.evaluate("""()=>{ESTUDIO_ID='fixture-notes';_accessRole='admin';_accessLoading=false;
                 state.sessionUser={name:'Persona ficticia',mail:'persona@example.invalid',id:'fixture'};
                 applySessionUI();showLogin(false);projectOpen(9001);projTab('notas');render();}""")
                expect(dock.get_by_role('tab',name='Notas',exact=True)).to_have_attribute('aria-selected','true')
                show_sidebar()
                section=frame.get_by_role('treeitem',name='Cuaderno de muestra',exact=True)
                if section.get_attribute('aria-expanded')=='false':section.click()
                frame.get_by_role('treeitem',name='Acta ficticia',exact=True).click()
                expect(editor.locator('strong')).to_have_text('Nota con formato')
                show_sidebar();frame.get_by_role('treeitem',name='Croquis ficticio',exact=True).click()
                expect(board).to_have_attribute('aria-busy','false',timeout=20000)
                assert page.evaluate("("+workbooks+")().some(b=>b.pages.some(p=>p.content.elements?.some(element=>element.type==='image')&&p.paper?.format==='landscape'))")
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
            assert not writes,writes
            assert not errors,errors
            assert not external,external
            print(width,'PASS: Notas anteriores, Tree, Tiptap, Excalidraw, PNG y persistencia',flush=True)
            page.close()
        browser.close()
finally:
    server.terminate();server.wait(timeout=10)
