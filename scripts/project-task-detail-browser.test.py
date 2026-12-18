"""Exercise the shared Sheet 9 and its records in the official isolated app server."""
from pathlib import Path
import ast
import base64
import os
import re
import shutil
import socket
import subprocess
import time
import urllib.request
from playwright.sync_api import expect, sync_playwright

expect.set_options(timeout=12000)
repo = Path(__file__).resolve().parents[1]
parsed = ast.parse((repo / 'scripts/shopping-loading-browser.test.py').read_text())
setup = next(ast.literal_eval(n.value) for n in parsed.body if isinstance(n, ast.Assign)
             and any(isinstance(t, ast.Name) and t.id == 'fixture_setup' for t in n.targets))
with socket.socket() as sock:
    sock.bind(('127.0.0.1', 0))
    port = sock.getsockname()[1]
origin = f'http://127.0.0.1:{port}'
server = subprocess.Popen(['node', 'scripts/dev-server.mjs'], cwd=repo, env=dict(os.environ, PORT=str(port),
    SUPABASE_URL='https://tasks-fixture.supabase.co', SUPABASE_ANON_KEY='sb_publishable_offline_fixture_only_no_credentials_49'),
    stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
image = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR42mP4DwQACfsD/euUa9kAAAAASUVORK5CYII=')


def fill_task(page):
    page.evaluate('''image=>{
      ESTUDIO_ID='fixture-task-studio';
      const p=state.projects[0],file={id:'photo',name:'Visita ficticia.png',data:image,type:'image/png'};
      p.events=[{id:'visita',cat:'diario-obra',date:'2026-12-09',txt:'Prueba',files:[file],items:[{id:101}]}];
      const ref=projectDiaryPhotoRef(p.events[0],file,0);
      p.tasks=[{id:101,title:'Tarea ficticia de visita',type:'Diseño',due:'2026-12-09',col:'pend',files:[{name:file.name,type:file.type,src:ref}]},
       {id:102,title:'Dependencia ficticia',col:'prog',deps:[101]}, {id:103,title:'Revisión ficticia',col:'rev'}, {id:104,title:'Terminada ficticia',col:'listo'}];
      state.projects.push({...p,id:9002,name:'Ajenas',brand:'other',tasks:[{id:101,title:'Tarea de otro ámbito',col:'pend'}]});
      state.brandFilter='cm';state.view='proyecto';state.currentProject=p.id;state.projTab='tareas';render();
      if(!document.querySelector('.studio-task-board'))ModernoProjectStudio.refresh();
    }''', 'data:image/png;base64,' + base64.b64encode(image).decode())


def exercise(page, width):
    board = page.locator('.studio-task-board')
    columns = board.locator('[data-slot=kanban-column]')
    expect(columns).to_have_count(4)
    sizes = columns.evaluate_all('nodes=>nodes.map(node=>node.getBoundingClientRect().width)')
    minimum_width = 223 if width >= 1024 else 256
    assert min(sizes) >= minimum_width and max(sizes)-min(sizes) < 1, (width, sizes)
    last_column = columns.last
    measures = last_column.evaluate('''column=>{
      const root=column.getRootNode();
      const viewport=column.closest('[data-slot=scroll-area-viewport]');
      const toolbar=root.querySelector('[aria-label="Acciones del tablero"]');
      const overflow=viewport.scrollWidth-viewport.clientWidth;
      viewport.scrollLeft=overflow;
      const right=column.getBoundingClientRect().right;
      const toolbarRight=toolbar.getBoundingClientRect().right;
      viewport.scrollLeft=0;
      return {overflow,right,toolbarRight};
    }''')
    assert abs(measures['right']-measures['toolbarRight']) < 1, (width, measures)
    assert measures['toolbarRight'] <= width, (width, measures)
    assert (measures['overflow'] <= 1 if width >= 1280 else measures['overflow'] > 0), (width, measures)
    if width == 1600:
        assert min(sizes) > 256, sizes
        toggle = page.get_by_role('button', name='Comprimir menú lateral')
        if toggle.is_visible():
            toggle.click()
            page.wait_for_function('previous=>document.querySelector(".studio-task-board").shadowRoot.querySelector("[data-slot=kanban-column]").getBoundingClientRect().width>previous',arg=sizes[0])
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'), width
    title = board.get_by_role('heading', name='Tareas', exact=True)
    toolbar = board.get_by_role('group', name='Acciones del tablero')
    assert title.bounding_box()['x'] < toolbar.bounding_box()['x']
    for theme in (True, False):
        page.evaluate('(dark)=>document.body.classList.toggle("dark",dark)', theme)
        if theme: expect(board).to_have_class(re.compile(r'\bdark\b'))
    board.get_by_role('button', name='Tarea ficticia de visita', exact=True).click()
    sheet = page.get_by_role('dialog', name='Detalle de tarea', exact=True)
    expect(sheet.get_by_role('region', name='Archivos adjuntos')).to_be_visible()
    expect(sheet.get_by_role('button',name='Editar Fecha límite').get_by_text('09/12/2026',exact=True)).to_be_visible()
    sheet.get_by_role('button',name='Editar Fecha límite').click()
    sheet.locator('#sheet-9-due-date').click()
    expect(page.get_by_role('button',name='Ir al mes siguiente')).to_be_visible()
    nav = page.locator('[data-slot=popover-content]')
    expect(nav.get_by_text(re.compile('diciembre(?: de)? 2026'))).to_be_visible()
    assert nav.locator('th').first.get_attribute('aria-label') == 'lunes'
    nav.get_by_role('button',name=re.compile('21 de diciembre')).click()
    sheet.get_by_role('button',name='Guardar Fecha límite').click()
    expect(sheet.get_by_role('button',name='Editar Fecha límite').get_by_text('21/12/2026',exact=True)).to_be_visible()
    uploader = sheet.locator('input[type=file]')
    uploader.set_input_files([{'name':'Hoja ficticia.txt','mimeType':'text/plain','buffer':b'Solo datos ficticios'},
                              {'name':'Imagen ficticia.png','mimeType':'image/png','buffer':image}])
    expect(sheet.get_by_role('button',name='Descargar Hoja ficticia.txt')).to_be_visible()
    expect(sheet.get_by_role('img',name='Imagen ficticia.png')).to_be_visible()
    with page.expect_download() as downloaded:
        sheet.get_by_role('button',name='Descargar Hoja ficticia.txt').click()
    assert downloaded.value.path().read_bytes() == b'Solo datos ficticios'
    sheet.locator('div.border-dashed').first.evaluate('''element=>{
      const dataTransfer = new DataTransfer();
      dataTransfer.items.add(new File(['Prueba de arrastre'], 'Arrastrado.txt', {type:'text/plain'}));
      for (const type of ['dragenter','dragover','drop']) element.dispatchEvent(new DragEvent(type,{bubbles:true,cancelable:true,dataTransfer}));
    }''')
    expect(sheet.get_by_role('button',name='Descargar Arrastrado.txt')).to_be_visible()
    sheet.get_by_role('button',name='Quitar Visita ficticia.png').click()
    expect(sheet.get_by_role('button',name='Quitar Visita ficticia.png')).to_have_count(0)
    assert page.evaluate("state.projects[0].events[0].files[0].name") == 'Visita ficticia.png'
    assert page.evaluate("state.projects[0].tasks[0].files.some(file=>file.name==='Hoja ficticia.txt'&&file.url.startsWith('data:text/plain'))")
    sheet.get_by_role('button',name='Cerrar detalle').click()
    expect(sheet).to_have_count(0)

    page.evaluate("projTab('archivos')")
    drive = page.frame_locator('.project-drive-frame')
    expect(drive.get_by_role('button',name='Hoja ficticia.txt',exact=True)).to_be_visible()
    expect(drive.get_by_role('button',name='Visita ficticia.png',exact=True)).to_be_visible()

    page.evaluate("go('workspace');taskModal(9001,0)")
    expect(sheet.get_by_text('Tarea ficticia de visita',exact=True)).to_be_visible()
    sheet.get_by_role('button',name='Acciones de la tarea').click()
    page.get_by_role('menuitem',name='Eliminar tarea').click()
    delete = page.get_by_role('alertdialog',name='Eliminar tarea',exact=True)
    expect(delete.get_by_text('Tarea ficticia de visita',exact=False)).to_be_visible()
    delete.get_by_role('button',name='Cancelar',exact=True).click()
    expect(delete).to_have_count(0)
    assert page.evaluate("state.projects[0].tasks.length") == 4
    sheet.get_by_role('button',name='Acciones de la tarea').click()
    page.get_by_role('menuitem',name='Eliminar tarea').click()
    delete.get_by_role('button',name='Eliminar tarea',exact=True).click()
    expect(sheet).to_have_count(0)
    assert page.evaluate("""state.projects[0].tasks.length===3&&state.projects[0].tasks[0].deps.length===0&&
      state.projects[0].events[0].items.length===0&&state.projects[0].events[0].files.length===1&&state.projects[1].tasks.length===1""")
    page.evaluate('taskModal(9002,0)')
    expect(sheet).to_have_count(0)
    page.evaluate("go('proyecto',9001);projTab('tareas')")
    board.get_by_role('button',name='Nueva tarea',exact=True).click()
    create = page.get_by_role('dialog',name='Nueva tarea',exact=True)
    create.locator('input[type=file]').set_input_files({'name':'Borrador ficticio.txt','mimeType':'text/plain','buffer':b'No desplegar'})
    expect(create.get_by_role('button',name='Quitar Borrador ficticio.txt')).to_be_visible()
    create.get_by_role('button',name='Cerrar detalle').click()
    expect(create).to_have_count(0)
    assert page.evaluate("state.projects[0].tasks.every(task=>!task.files?.some(file=>file.name==='Borrador ficticio.txt'))")
    board.get_by_role('button',name='Nueva tarea',exact=True).click()
    create.get_by_role('textbox',name='Nombre de la tarea').fill('Tarea creada con adjunto')
    create.locator('input[type=file]').set_input_files({'name':'Creación ficticia.txt','mimeType':'text/plain','buffer':b'Adjunto confirmado'})
    create.get_by_role('button',name='Crear tarea',exact=True).click()
    expect(create).to_have_count(0)
    expect(board.get_by_role('button',name='Tarea creada con adjunto',exact=True)).to_be_visible()
    page.wait_for_function("JSON.parse(localStorage.getItem(LS_KEY)||'{}').state?.projects[0]?.tasks.some(task=>task.title==='Tarea creada con adjunto'&&task.files[0]?.name==='Creación ficticia.txt')")


try:
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    for _ in range(100):
        try:
            with opener.open(origin, timeout=1) as response:
                assert 'moderno_pruebas_tasks-fixture' in response.read().decode()
            break
        except OSError:
            time.sleep(.05)
    else:
        raise AssertionError('No se pudo iniciar el entorno ficticio')
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or shutil.which('chromium'),headless=True,args=['--no-sandbox'])
        for width, height in [(1600, 980), (1280, 900), (768, 1024), (390, 844)]:
            page = browser.new_page(viewport={'width': width, 'height': height}, locale='es-ES')
            page.set_default_timeout(12000)
            errors = []
            page.on('pageerror', lambda error: errors.append(str(error)))
            page.route('**/*', lambda route: route.continue_() if route.request.url.startswith(('data:', 'blob:')) or route.request.url.startswith(origin + '/') and route.request.method in ('GET','HEAD') else route.abort())
            page.goto(origin, wait_until='networkidle')
            page.wait_for_function('!!window.ModernoProjectStudio')
            page.evaluate(setup)
            fill_task(page)
            try:
                exercise(page, width)
            except Exception:
                print(f'{width} page errors: {errors}', page.evaluate('({view:state.view, project:state.currentProject, tab:state.projTab, role:_accessRole, pending:_accessLoading, board:!!document.querySelector(".studio-task-board")})'), flush=True)
                raise
            assert not errors, errors
            page.close()
            print(f'{width} PASS: tablero, Sheet 9, fecha, adjuntos, descarga, Documentos y eliminación',flush=True)
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=10)
