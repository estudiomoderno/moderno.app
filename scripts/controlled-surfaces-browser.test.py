"""Exercise Administration, accounting consultation and shared portals with synthetic data."""

import os
import re
import shutil
import socket
import subprocess
import time
import urllib.request
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


SOURCE = Path(os.environ.get("MODERNO_CONTROL_SOURCE", Path(__file__).resolve().parents[1]))
CAPTURES = os.environ.get("MODERNO_CONTROL_CAPTURES")
BEFORE = os.environ.get("MODERNO_CONTROL_BEFORE") == "1"
DEVICES = os.environ.get("MODERNO_CONTROL_DEVICES", "escritorio,ipad,movil").split(",")
SDK = """window.supabase={createClient:()=>({auth:{
  getSession:async()=>({data:{session:null}}),
  onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),
}})};"""
SETUP = """(dark) => {
  const project = state.projects[0];
  const canvas = document.createElement('canvas');canvas.width=280;canvas.height=150;
  const context=canvas.getContext('2d');context.fillStyle='#ded9cc';context.fillRect(0,0,280,150);
  context.fillStyle='#889488';context.fillRect(25,36,230,75);
  const image=canvas.toDataURL();
  state.sessionUser={id:'ficticio',name:'Persona ficticia',mail:'ficticio@example.invalid'};
  state.onboarded=true;state.myRole='admin';_accessRole='admin';_accessLoading=false;
  state.account.name='Estudio ficticio';
  ESTUDIO_ID='dfcfb9ad-cd67-493a-a115-3a658380b6c4';
  const file={name:'Croquis ficticio.png',data:image,type:'image/png',cli:true};
  const proof={name:'Resumen de prueba.pdf',data:'data:application/pdf;base64,JVBERi0xLjQ=',type:'application/pdf'};
  Object.assign(project,{id:9123,name:'Proyecto ficticio',num:'PR-9123',brand:'cm',client:'Cuenta ficticia',rooms:[
    {id:921, name:'Iluminación', cliMode:'ver', sections:[{id:'seccion',name:'General',items:[{name:'Lámpara ficticia',img:image,qty:2,price:45}]}]},
    {id:922, name:'Lista privada', cliMode:'off', sections:[]},
  ],files:[{...file,docKind:'portal-cover'}, {name:'Acta compartida',body:'Acta de prueba',cli:true}],
  clientShoppingCollaboration:true,cliShare:{token:'portal-cliente-ficticio',obra:true,obraContactos:true},
  obraPlanos:[file],obraContactos:[{name:'Contacto ficticio',phone:'600000000',email:'obra@example.invalid',trade:'Montaje'}],
  obraF:[{name:'Instalación',color:'#b8b8b8',items:[{t:'Revisar croquis',done:true,file}]}],
  cliChat:[],tasks:[]});
  state.projects=[project];state.logos={};state.entries=[];state.invoices=[];
  window.controlFixture={project,proof,writes:[],reads:0,failed:false,portalRefreshes:0,checkedHistory:[]};
  sb.rpc=async(name,args)=>{
    if(name==='gestoria_consultar'&&args.p_estudio===ESTUDIO_ID&&_accessRole==='gestoria'){
      controlFixture.reads++;
      if(controlFixture.failed)return {error:{message:'Error ficticio'}};
      return {data:{readonly:true,projects:[{name:project.name,num:project.num,client:project.client,total:180}],
        entries:[{date:'2026-12-15',concept:'Gasto ficticio',kind:'out',amount:83.25,status:'pag',file:proof}],
        invoices:[{ref:'FAC-FICTICIA',date:'2026-12-15',total:180,client:project.client,lines:[{name:'Importe de prueba',qty:1,price:180}],file:proof}]}};
    }
    if(name==='portal_cliente_producto_anadir'&&args.p_token==='portal-cliente-ficticio'&&state.view==='portalcli'){
      controlFixture.writes.push({name,args});
      return {data:{created:true}};
    }
    if(name==='app_avisos_leidos')return {data:[]};
    return {error:{message:'Llamada ausente en la prueba: '+name}};
  };
  sb.from=name=>{
    const filter={};
    return {select(){return this;},eq(key,value){filter[key]=value;return this;},order(){return this;},
      async limit(){
        if(name!=='datos_estudio_hist'||filter.estudio_id!==ESTUDIO_ID||_accessRole!=='admin')return {data:[]};
        controlFixture.checkedHistory.push(filter.bloque);
        return {data: filter.bloque==='proyectos'?[{id:1,bloque:'proyectos',guardado_en:'2026-12-15T11:00:00Z',actor:'Historial ficticio',contenido:[project]}]:[]};
      }};
  };
  fileResolveForView=async file=>file.data||false;
  window.ModernoDocumentEditor={...window.ModernoDocumentEditor,openAttachment:input=>{controlFixture.attachment={title:input.title,url:input.url};return true;}};
  printAs=async label=>{controlFixture.print={label,body:document.getElementById('printZone').innerText};};
  portalAnonBoot=()=>{controlFixture.portalRefreshes++;};
  persistSoon=()=>{};cloudFlush=async()=>{};
  applySessionUI();showLogin(false);SettingsUI.theme(dark);go('admin');
}"""


def capture(page, label):
    if CAPTURES:
        folder = Path(CAPTURES)
        folder.mkdir(parents=True, exist_ok=True)
        page.screenshot(path=str(folder / f"{label}.png"), animations="disabled")


def admin(page, suffix):
    mobile_menu = page.get_by_role("button", name="Abrir menú", exact=True)
    if mobile_menu.is_visible():
        mobile_menu.click()
    page.get_by_role("button", name="Estudio", exact=True).click()
    page.get_by_role("button", name="Historial de versiones", exact=True).click()
    expect(page.get_by_text("Historial ficticio", exact=True).filter(visible=True)).to_be_visible()
    if not BEFORE:
        expect(page.locator("[data-settings-history-reui]")).to_be_visible()
    capture(page, f"administracion-{suffix}")
    page.get_by_role("button", name="Restaurar esta versión", exact=True).click()
    page.get_by_role("button", name="Cancelar", exact=True).click()
    assert page.evaluate("state.projects.length===1 && state.projects[0]===controlFixture.project && controlFixture.checkedHistory.includes('proyectos')")
    if BEFORE:
        page.get_by_role("button", name="config", exact=True).click()
    else:
        page.get_by_role("combobox", name="Bloque", exact=True).click()
        page.get_by_role("option", name="config", exact=True).click()
    page.wait_for_function("controlFixture.checkedHistory.includes('config')")
    expect(page.get_by_text(re.compile("no hay versiones anteriores", re.I)).filter(visible=True)).to_be_visible()
    page.evaluate("_accessRole='colaborador';state.myRole='colaborador';SettingsUI.setRouteSection('historial');render()")
    expect(page.get_by_role("button", name="Restaurar esta versión", exact=True)).to_have_count(0)
    assert page.evaluate("controlFixture.checkedHistory.length===2")


def gestoria(page, suffix):
    page.evaluate("_accessRole='gestoria';state.myRole='gestoria';state.view='contabilidad';applySessionUI();gestoriaLoad()")
    expect(page.get_by_role("heading", name="Finanzas y Contabilidad", exact=True)).to_be_visible()
    if not BEFORE:
        expect(page.locator("[data-gestoria-grid]")).to_have_count(3)
    expense = page.get_by_text("Gasto ficticio", exact=True).filter(visible=True)
    expect(expense).to_be_visible()
    expect(page.get_by_role("button", name="Nuevo gasto", exact=True)).to_have_count(0)
    capture(page, f"gestoria-{suffix}")
    page.get_by_role("button", name="Resumen de prueba.pdf", exact=True).first.click()
    assert page.evaluate("controlFixture.attachment.title") == "Resumen de prueba.pdf"
    page.get_by_role("button", name="Resumen PDF", exact=True).click()
    assert page.evaluate("controlFixture.print.body.includes('Importe de prueba') && controlFixture.print.label==='Factura FAC-FICTICIA'")
    page.evaluate("controlFixture.failed=true")
    page.get_by_role("button", name="Actualizar consulta", exact=True).click()
    expect(page.get_by_role("button", name="Reintentar", exact=True)).to_be_visible()
    expect(expense).to_have_count(0)
    page.evaluate("controlFixture.failed=false")
    page.get_by_role("button", name="Reintentar", exact=True).click()
    expect(expense).to_be_visible()
    assert page.evaluate("controlFixture.reads===3 && !controlFixture.writes.length")


def portals(page, suffix):
    page.evaluate("state.sessionUser=null;_accessRole='cliente';state.currentProject=9123;state.portalAnon='portal-cliente-ficticio';state.view='portalcli';document.body.classList.add('portalmode');render()")
    page.get_by_role("button", name="Ampliar portada del proyecto", exact=True).click()
    expect(page.get_by_role("dialog")).to_be_visible()
    capture(page, f"portal-cliente-galeria-{suffix}")
    page.keyboard.press("Escape")
    expect(page.get_by_role("dialog")).to_have_count(0)
    page.locator("[data-client-nav='selecciones']").click()
    expect(page.get_by_text("Lista privada", exact=True)).to_have_count(0)
    page.locator(".client-add-product").click()
    page.get_by_label("Nombre del producto", exact=True).fill("Propuesta ficticia")
    page.get_by_label("Precio cliente (€)", exact=True).fill("59.90")
    capture(page, f"portal-cliente-alta-{suffix}")
    page.get_by_role("button", name="Añadir producto", exact=True).last.click(no_wait_after=True)
    page.wait_for_function("controlFixture.portalRefreshes===1")
    assert page.evaluate("""() => {
      const request=controlFixture.writes[0];
      return controlFixture.writes.length===1 && request.args.p_lista==='921' && request.args.p_seccion_nombre==='General' &&
       request.args.p_producto.name==='Propuesta ficticia' && request.args.p_producto.price===59.9 && !('cost' in request.args.p_producto);
    }""")
    page.evaluate("_accessRole='contratista';state.portalAnon='portal-obra-ficticio';state.view='portalobra';render()")
    expect(page.get_by_role("heading", name=re.compile("PR-9123")).first).to_be_visible()
    expect(page.get_by_role("button", name="Añadir producto", exact=True)).to_have_count(0)
    capture(page, f"portal-obra-{suffix}")
    entry = page.get_by_text("Croquis ficticio.png", exact=True).first if BEFORE else page.get_by_role("button", name=re.compile("Croquis ficticio")).first
    entry.click()
    if BEFORE:
        expect(page.locator("#overlay").get_by_role("link", name=re.compile("Descargar"))).to_be_visible()
    else:
        expect(page.get_by_role("dialog").get_by_role("link", name="Descargar", exact=True)).to_be_visible()
    capture(page, f"portal-obra-archivo-{suffix}")


def run():
    with socket.socket() as reserve:
        reserve.bind(("127.0.0.1", 0))
        port=reserve.getsockname()[1]
    origin=f"http://127.0.0.1:{port}"
    server=subprocess.Popen(["node","scripts/dev-server.mjs"],cwd=SOURCE,env=dict(os.environ,PORT=str(port),
        SUPABASE_URL="https://chsilowzrtumbcofspwv.supabase.co",SUPABASE_ANON_KEY="sb_publishable_ficticio_control_superficies_123456789"),
        stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    try:
        opener=urllib.request.build_opener(urllib.request.ProxyHandler({}))
        for _ in range(100):
            try:
                with opener.open(origin,timeout=1) as response:
                    assert b"moderno_pruebas_chsilowzrtumbcofspwv" in response.read()
                break
            except OSError:
                time.sleep(.05)
        else:
            raise AssertionError("El servidor aislado no está disponible")
        with sync_playwright() as playwright:
            browser=playwright.chromium.launch(executable_path=shutil.which("chromium"),args=["--no-sandbox"])
            for label,width,height,dark in [("escritorio",1440,1000,False),("ipad",834,1194,True),("movil",390,844,False)]:
                if label not in DEVICES:
                    continue
                page=browser.new_page(viewport={"width":width,"height":height},has_touch=label!="escritorio",
                                      locale="es-ES",reduced_motion="reduce")
                page.set_default_timeout(10000)
                errors=[];external=[]
                page.on("pageerror",lambda error:errors.append(str(error)))
                def route(request):
                    if request.request.url=="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2":
                        request.fulfill(content_type="text/javascript",body=SDK)
                    elif request.request.url.startswith(origin+"/") and request.request.method in {"GET","HEAD"}:
                        request.continue_()
                    else:
                        external.append(request.request.url);request.abort()
                page.route("**/*",route)
                page.goto(origin,wait_until="load",timeout=90000)
                page.evaluate(SETUP,dark)
                admin(page,label);gestoria(page,label);portals(page,label)
                assert not errors,errors
                print(label,"PASS: permisos, consulta/descarga de Gestoría y alta/galería/archivo de portales con datos ficticios",flush=True)
                page.close()
            browser.close()
    finally:
        server.terminate();server.wait(timeout=5)


if __name__ == "__main__":
    run()
