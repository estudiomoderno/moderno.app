"""Browser regression for pending-plan navigation and reopening. Uses fictitious local data only."""
import pathlib
import shutil
from playwright.sync_api import expect, sync_playwright

repo = pathlib.Path(__file__).resolve().parents[1]
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=shutil.which('chromium'), headless=True, args=['--no-sandbox','--disable-crash-reporter','--disable-crashpad'])
    page = browser.new_page(viewport={'width': 1360, 'height': 900})
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    def request(route):
        if route.request.url.endswith('/'):
            route.fulfill(body='<main><section id="view"><nav class="project-tabs project-dock"></nav><section id="project-tab-panel" style="height:760px"></section></section></main>', content_type='text/html')
        elif '/brand/reui/team-profile.css?' in route.request.url:
            route.fulfill(path=repo / 'app/brand/reui/team-profile.css', content_type='text/css')
        else:
            route.abort()

    page.route('**/*', request)
    page.goto('https://plan-navigation-prueba.invalid/')
    page.add_style_tag(path=str(repo/'app/brand/moderno-palette.css'))
    page.add_style_tag(path=str(repo/'app/plan-editor.css'))
    page.add_style_tag(path=str(repo/'app/brand/app-identity.css'))
    for name in ['profile-component.js', 'unsaved-changes.js', 'plan-annotations.js', 'plan-editor.js', 'project-documents.js']:
        page.add_script_tag(path=str(repo/'app'/name))
    page.evaluate("""async()=>{
      const source=document.createElement('canvas');source.width=900;source.height=600;const ctx=source.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,900,600);ctx.strokeStyle='#242424';ctx.strokeRect(80,80,740,440);
      const data=source.toDataURL('image/png');
      window.state={projects:[{id:1,files:[{id:'fake-plan',name:'Plano ficticio.png',type:'image/png',cat:'plano',data}],rooms:[]}],sessionUser:{id:'fake-user'},portalAnon:false};
      window._accessLoading=false;window._accessRole='admin';window.ESTUDIO_ID='fake-study';
      window.uiIcon=()=>'<svg aria-hidden="true"></svg>';window.fileViewIdentity=()=>[ESTUDIO_ID,state.sessionUser.id,_accessRole].join('|');window.fileSrc=file=>file.data;window.fileResolveForView=async file=>file.data;
      window.fileUp=async()=> window.fixtureSaveError?null:'data:application/pdf;base64,JVBERi0xLjQK';window.persistEditorCopy=async()=>{window.persisted=true};window.cloudDirty=()=>{};window.persistSoon=()=>{window.persisted=true};window.render=()=>{};window.toast=message=>{window.lastToast=message};window.hoyEs=()=> '2026-11-06';window.trashFile=()=>{};window.ModernoDaily={escape:value=>String(value)};
      window.navigated=false;projectPlanOpen(1,0,'files');
    }""")
    page.wait_for_selector('.plan-paper canvas')
    page.wait_for_function("document.querySelector('.plan-paper canvas').width>0")

    def add_text(value):
        page.get_by_role('button', name='Texto', exact=True).click()
        canvas=page.get_by_label('Lienzo de anotación');box=canvas.bounding_box();canvas.click(position={'x':box['width']*.3,'y':box['height']*.3})
        editor=page.get_by_label('Texto en el plano', exact=True);editor.fill(value);editor.press('Enter')

    add_text('Cambio pendiente')
    page.evaluate("projectPlanDialog.navigate(()=>window.navigated=true)")
    alert=page.get_by_role('alertdialog', name='¿Quieres guardar los cambios?')
    expect(alert).to_be_visible()
    assert not page.evaluate('window.navigated')
    alert_box=alert.bounding_box();assert abs((alert_box['x']+alert_box['width']/2)-680)<2 and abs((alert_box['y']+alert_box['height']/2)-450)<2
    assert alert.locator('[data-slot="alert-dialog-media"]').count()==1 and alert.locator('[data-slot="alert-dialog-footer"]').count()==1
    page.get_by_role('button', name='Seguir editando', exact=True).click()
    expect(alert).to_have_count(0)
    assert page.locator('.project-plan-dialog').count()==1

    page.evaluate("projectPlanDialog.navigate(()=>window.navigated=true)")
    page.get_by_role('button', name='Salir sin guardar', exact=True).click()
    page.wait_for_function('window.navigated===true && document.querySelector(".project-plan-dialog")===null')
    page.evaluate("window.navigated=false;projectPlanOpen(1,0,'files')")
    page.wait_for_selector('.plan-paper canvas')
    page.wait_for_function("document.querySelector('.plan-paper canvas').width>0")
    save=page.get_by_role('button', name='Guardar', exact=True)
    expect(save).to_have_css('background-color','rgb(13, 109, 255)')
    save.hover()
    expect(save).to_have_css('background-color','rgb(13, 92, 255)')
    page.mouse.move(0,0)
    assert page.get_by_role('button', name='Guardar como copia', exact=True).evaluate("el=>getComputedStyle(el).borderRadius")=='8px'
    header_buttons=page.locator('.plan-dialog-actions>button');assert header_buttons.count()==5
    boxes=[button.bounding_box() for button in header_buttons.all()];assert len({round(box['y']+box['height']/2) for box in boxes})==1
    assert [box['height'] for box in boxes]==[32,32,32,32,28]
    assert all(button.evaluate("el=>getComputedStyle(el).borderRadius")=='8px' for button in header_buttons.all())
    assert header_buttons.evaluate_all("els=>els.map(el=>[el.dataset.variant,el.dataset.size])")==[['default','default'],['outline','icon'],['destructive','default'],['ghost','default'],['outline','icon-xs']]
    assert page.get_by_role('button', name='Eliminar plano', exact=True).inner_text()=='Eliminar' and page.get_by_role('button', name='Editar plano', exact=True).inner_text()=='Editar'
    assert page.get_by_role('button', name='Eliminar plano', exact=True).locator('svg').count()==1 and page.get_by_role('button', name='Editar plano', exact=True).locator('svg').count()==1
    assert page.get_by_role('button', name='Guardar como copia', exact=True).inner_text()=='' and page.get_by_role('button', name='Cerrar', exact=True).inner_text()==''
    page.get_by_role('button', name='Eliminar plano', exact=True).click();delete_alert=page.get_by_role('alertdialog', name='¿Eliminar plano?');assert delete_alert.is_visible()
    assert delete_alert.locator('[data-slot="alert-dialog-media"]').count()==1 and delete_alert.locator('[data-slot="alert-dialog-footer"]').count()==1
    delete_alert.get_by_role('button', name='Cancelar', exact=True).click()

    page.evaluate('state.projects[0].files[0].cli=true;window.originalFile=JSON.stringify(state.projects[0].files[0])')
    page.get_by_role('button', name='Guardar como copia', exact=True).click()
    page.wait_for_function("state.projects[0].files.length===2")
    assert page.evaluate('state.projects[0].files[1].cli===false&&JSON.stringify(state.projects[0].files[0])===window.originalFile')
    page.evaluate('window.persisted=false')
    add_text('Guardar antes de salir')
    page.evaluate("projectPlanDialog.navigate(()=>window.navigated=true)")
    page.evaluate('window.fixtureSaveError=true')
    alert.get_by_role('button', name='Guardar cambios', exact=True).click()
    alert.get_by_role('alert').get_by_text('No se pudo subir el plano').wait_for()
    assert page.locator('.project-plan-dialog').count()==1 and not page.evaluate('window.navigated')
    page.evaluate('window.fixtureSaveError=false')
    alert.get_by_role('button', name='Guardar cambios', exact=True).click()
    page.wait_for_function('window.navigated===true && window.persisted===true')
    assert page.evaluate("state.projects[0].files[0].type==='application/pdf'")
    assert not errors, errors
    browser.close()
print('PASS: aviso de salida, guardado y reapertura del plano')
