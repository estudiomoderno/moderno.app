"""Project Purchases against the isolated server with synthetic lists and no external network."""
from pathlib import Path
import ast
import os
import re
import shutil
import socket
import subprocess
import time
import urllib.request

from playwright.sync_api import expect, sync_playwright

repo = Path(__file__).resolve().parents[1]
fixture_source = ast.parse((repo / "scripts/shopping-loading-browser.test.py").read_text())
fixture_setup = next(ast.literal_eval(node.value) for node in fixture_source.body
                     if isinstance(node, ast.Assign)
                     and any(isinstance(target, ast.Name) and target.id == "fixture_setup" for target in node.targets))

with socket.socket() as sock:
    sock.bind(("127.0.0.1", 0))
    port = sock.getsockname()[1]
origin = f"http://127.0.0.1:{port}"
test_ref = "chsilowzrtumbcofspwv"
server = subprocess.Popen(
    ["node", "scripts/dev-server.mjs"], cwd=repo,
    env=dict(os.environ, PORT=str(port), SUPABASE_URL=f"https://{test_ref}.supabase.co",
             SUPABASE_ANON_KEY="sb_publishable_offline_fixture_only_no_credentials_49"),
    stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
)

def check_shop(page, width):
    page.wait_for_function("!!window.ModernoProjectStudio")
    page.evaluate(fixture_setup)
    page.evaluate("""() => {
      if(sb!==null)throw Error('Backend must be disabled');
      ESTUDIO_ID='estudio-ficticio';
      const p=state.projects[0],r=p.rooms[0];
      r.name='Salón de muestra';
      const image='/brand/illustrations/nuevo-producto.webp';
      r.sections=[
        {id:'muebles',name:'Mobiliario',description:'Piezas para el salón.',items:[
          {id:'mesa',name:'Mesa de roble',price:120,cost:90,qty:2,unit:'ud',status:'Aprobado',
           supplier:'Taller ficticio',sku:'MES-01',dims:'120 × 80 cm',material:'Roble',color:'Miel',
           plazo:'Dos semanas',url:'https://tienda.example.invalid/producto',note:'Entrega por la mañana',img:image,
           comments:[{who:'Cliente ficticio',txt:'Nos gusta la mesa.',when:'Hoy'}]},
          {id:'silla',name:'Silla auxiliar',price:30,cost:20,qty:1,unit:'ud',status:'Borrador',supplier:'Otro proveedor',img:image},
        ]},
        {id:'luz-a',name:'Iluminación',items:[{id:'lampara',name:'Lámpara de pared',price:80,qty:1,unit:'ud',supplier:'Otro proveedor'}]},
        {id:'luz-b',name:'Iluminación',items:[]},
      ];
      p.moods=[{id:8100,name:'Paleta del salón',mode:'pres',secs:[{name:'General',items:[]}]}];
      p.rooms.push({id:9900,name:'Comedor de muestra',kind:'estancia',sections:[{id:'comedor',name:'General',items:[]}]});
      state.library=[{id:10,name:'Aplique de biblioteca',supplier:'Fábrica ficticia',price:45,qty:1,unit:'ud',files:[]}];
      state.roomSearch='';state.rf=null;shoppingRoomViewMode='cards';shoppingRoomSort='manual';
      projTab('planos');
      ModernoProjectStudio.refresh();
      window.roomsBefore=JSON.stringify(p.rooms);
    }""")
    dock = page.locator(".studio-project-tools")
    expect(dock.get_by_role("tab")).to_have_count(9)
    purchases_tab = dock.get_by_role("tab", name="Compras", exact=True)
    purchases_tab.press("Enter")
    overview = page.locator(".shopping-list-index-host")
    salon = overview.get_by_role("button", name="Abrir Salón de muestra", exact=True)
    expect(overview.get_by_role("heading", name="Listas de compra", exact=True)).to_be_visible()
    expect(overview.get_by_role("button", name="Abrir Comedor de muestra", exact=True)).to_be_visible()
    salon.click()
    shop = page.locator(".studio-project-shopping")
    expect(shop).to_have_attribute("data-reui-ready", "true")
    expect(page.locator(".studio-plan-sidebar, .studio-layout, .studio-split-host")).to_have_count(0)
    expect(dock.get_by_role("tab", name="Compras", exact=True)).to_have_attribute("aria-selected", "true")
    expect(shop.get_by_role("button", name="Cambiar lista: Salón de muestra")).to_be_visible()
    expect(shop.locator("[data-shopping-total]")).to_contain_text("350")
    expect(shop.locator('[data-slot="accordion-trigger"]')).to_have_count(3)
    expect(shop.locator('[data-slot="accordion-trigger"][aria-expanded="true"]')).to_have_count(3)
    expect(shop.get_by_text("Piezas para el salón.", exact=True)).to_be_visible()
    image = shop.locator('article img').first
    expect(image).to_be_visible()
    assert image.evaluate("node=>node.naturalWidth>0&&Math.abs(node.clientWidth-node.clientHeight)<=1"), width
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"), width
    assert shop.bounding_box()["width"] > width * .85 if width < 761 else True
    expect(shop.locator("[data-slot=accordion-trigger]").first).to_have_css("font-weight", "600")

    shop.get_by_role("button", name="Vista lista", exact=True).click()
    expect(shop.get_by_role("button", name="Vista lista", exact=True)).to_have_css("background-color", "rgb(240, 245, 252)")
    expect(shop.get_by_role("button", name="Vista cuadrícula", exact=True)).to_have_css("background-color", "rgb(255, 255, 255)")
    mesa = shop.locator(".shopping-product-row").filter(has_text="Mesa de roble")
    expect(mesa).to_contain_text("Referencia / SKU")
    expect(mesa).to_contain_text("MES-01")
    expect(mesa).to_contain_text("Dos semanas")
    expect(mesa).to_contain_text("Entrega por la mañana")
    expect(mesa).to_contain_text("25")
    expect(mesa.get_by_role("link", name="Enlace de compra")).to_have_attribute("href", "https://tienda.example.invalid/producto")
    mesa.get_by_role("button", name="Comentarios de Mesa de roble, 1").click()
    expect(shop.get_by_text("Nos gusta la mesa.", exact=True)).to_be_visible()
    page.keyboard.press("Escape")
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"), width

    search = shop.get_by_role("searchbox", name="Buscar producto por nombre, SKU o proveedor")
    field = search.locator("..")
    expect(field).to_have_css("background-color", "rgb(245, 245, 245)")
    search.fill("lampara")
    expect(field).to_have_css("background-color", "rgb(245, 245, 245)")
    expect(field).to_have_css("border-top-color", "rgb(212, 212, 212)")
    expect(shop.locator(".shopping-product-card")).to_have_count(1)
    expect(shop.get_by_role("button", name="Lámpara de pared", exact=True)).to_be_visible()
    page.evaluate("render()")
    expect(search).to_have_value("lampara")
    dock.get_by_role("tab", name="Tareas", exact=True).click()
    expect(dock.get_by_role("tab", name="Tareas", exact=True)).to_have_attribute("aria-selected", "true")
    purchases_tab.click()
    expect(salon).to_be_visible()
    salon.click()
    expect(search).to_have_value("")
    expect(shop.locator(".shopping-product-card")).to_have_count(3)
    filters = shop.get_by_role("button", name="Filtrar productos", exact=True)
    expect(filters).not_to_have_attribute("data-filtered", "true")
    filters.click()
    provider = shop.get_by_role("combobox", name="Proveedor", exact=True)
    expect(provider).to_have_css("background-color", "rgb(245, 245, 245)")
    provider.hover()
    expect(provider).to_have_css("background-color", "rgb(212, 212, 212)")
    provider.click()
    shop.get_by_role("option", name="Taller ficticio", exact=True).click()
    shop.get_by_role("button", name="Aplicar", exact=True).click()
    expect(filters).to_have_css("background-color", "rgb(240, 245, 252)")
    expect(filters).to_have_css("color", "rgb(0, 102, 255)")
    expect(shop.locator(".shopping-product-card")).to_have_count(1)
    search.fill("lampara")
    expect(shop.locator(".shopping-product-card")).to_have_count(0)
    search.fill("")
    expect(shop.locator(".shopping-product-card")).to_have_count(1)
    expect(mesa).to_be_visible()
    shop.get_by_role("button", name="Quitar filtros", exact=True).click()
    expect(shop.locator(".shopping-product-card")).to_have_count(3)

    group = shop.locator("[data-slot=accordion-trigger]").first
    group.click()
    expect(group).to_have_attribute("aria-expanded", "false")
    expect(mesa).to_be_hidden()
    shop.get_by_role("button", name="Ir a la sección", exact=True).click()
    shop.get_by_role("menuitem", name="Mobiliario", exact=True).click()
    expect(group).to_have_attribute("aria-expanded", "true")
    expect(mesa).to_be_visible()
    assert page.evaluate("JSON.stringify(state.projects[0].rooms)===roomsBefore")

    page.evaluate("document.body.classList.add('dark')")
    expect(shop).to_have_class("studio-project-shopping dark")
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"), width
    page.evaluate("document.body.classList.remove('dark')")

    shop.get_by_role("button", name="Cambiar lista: Salón de muestra").click()
    shop.get_by_role("menuitemradio", name="Comedor de muestra", exact=True).click()
    expect(shop.get_by_role("button", name="Cambiar lista: Comedor de muestra")).to_be_visible()
    shop.get_by_role("button", name="Cambiar lista: Comedor de muestra").click()
    shop.get_by_role("menuitemradio", name="Salón de muestra", exact=True).click()
    expect(shop.get_by_role("button", name="Cambiar lista: Salón de muestra")).to_be_visible()
    assert page.evaluate("JSON.stringify(state.projects[0].rooms)===roomsBefore")

    if width == 1440:
        shop.get_by_role("button", name="Ajustes de visualización", exact=True).click()
        shop.get_by_role("menuitemradio", name="Precio: menor a mayor", exact=True).click()
        expect(shop.locator(".shopping-product-row").first).to_contain_text("Silla auxiliar")
        shop.get_by_role("button", name="Ajustes de visualización", exact=True).click()
        shop.get_by_role("menuitemradio", name="Orden manual", exact=True).click()
        expect(shop.locator(".shopping-product-row").first).to_contain_text("Mesa de roble")
        box = page.locator("#modalBox")
        editor = page.locator('[data-shopping-panel="editor"]')
        mesa.get_by_role("button", name="Editar Mesa de roble", exact=True).click()
        expect(editor.locator("#itName")).to_have_value("Mesa de roble")
        editor.get_by_role("button", name="Cancelar", exact=True).click()
        expect(shop.get_by_role("button", name="Visuales y moodboards", exact=True)).to_have_count(0)
        assert page.evaluate("state.projects[0].moods[0].name") == "Paleta del salón"
        shop.get_by_role("button", name="Exportar lista", exact=True).click()
        expect(box.get_by_text("Exportar", exact=False).first).to_be_visible()
        page.evaluate("closeModal()")
        # Two sections with the same name force the destination to come from the selected section.
        section = shop.locator("#shopping-group-2")
        section.get_by_role("button", name="Añadir producto en blanco", exact=True).click()
        expect(page.locator("#itLabel")).to_have_value("Iluminación")
        page.locator("#itName").fill("Luz manual")
        page.locator("#itPrice").fill("60")
        editor.get_by_role("button", name="Guardar", exact=True).click()
        expect(editor).to_have_count(0)
        assert page.evaluate("getRoom().r.sections[2].items[0].name") == "Luz manual"
        section.get_by_role("button", name="Añadir producto de la biblioteca", exact=True).click()
        box.get_by_role("button", name="Añadir Aplique de biblioteca", exact=True).click()
        assert page.evaluate("getRoom().r.sections[2].items[1].libId") == 10
        assert page.evaluate("getRoom().r.sections[1].items.map(item=>item.id)") == ["lampara"]
        # Replace only the importer transport. Its dialog, destination and absorb flow are real.
        page.evaluate("""source => {
          _cloudBusy=false;_cloudHash.proyectos=canon(CLOUD_BLOCKS.proyectos.get());
          window.clipCalls=[];
          let row, saved;
          cloudFlush=async()=>{};
          cloudReadBlock=async()=>({data:{contenido:saved,updated_at:'version-ficticia'}});
          cloudApplyRemote=(_block,value)=>{state.projects=value;};
          const transport=async(_url,options)=>{
            const data=JSON.parse(options.body).payload;
            clipCalls.push(data);
            if(data.action==='capture'){
              row={id:data.id,estado:'preparado',destino:data.destination,destino_snapshot:{
                kind:'lista',projectName:'Proyecto ficticio',roomName:'Salón de muestra',sectionName:'Iluminación'
              },captura:{fields:{name:{value:'Aplique de tienda'},price:{value:'30'},currency:{value:'EUR'},unit:{value:'ud'}},
                tax:{status:'included'},variant:{verified:true},dimensions:[],domain:'tienda.example.invalid',
                capturedAt:'2026-12-06T09:00:00Z',suggestions:{category:'Iluminación'},images:[]}};
              return {ok:true,status:200,json:async()=>({id:data.id})};
            }
            return {ok:true,status:200,json:async()=>row};
          };
          const client={auth:{getSession:async()=>({data:{session:{access_token:'token-ficticio'}}})},
            rpc:async(name,args)=>{
              if(name!=='clipper_absorber')throw Error('RPC inesperada');
              const destination=row.destino;
              saved=structuredClone(CLOUD_BLOCKS.proyectos.get());
              const target=saved.find(item=>String(item.id)===destination.projectId).rooms
                .find(item=>String(item.id)===destination.roomId).sections.find(item=>item.id===destination.sectionId);
              target.items.push({id:'url-ficticia',captureId:row.id,name:args.p_revision.name,price:30,qty:1,unit:'ud',status:'Borrador',files:[]});
              return {data:{status:'absorbed',itemId:'url-ficticia'}};
            }};
          ProductClipper.open=new Function('sb','fetch','SUPABASE_ANON_KEY',source+';return ProductClipper.open;')(
            client,transport,'sb_publishable_ficticia');
        }""", (repo / "app/product-clipper.js").read_text())
        section.get_by_role("button", name="Añadir producto desde un enlace", exact=True).click()
        dialog = page.get_by_role("dialog", name="Añadir producto desde URL")
        expect(dialog).to_be_visible()
        dialog.get_by_role("textbox", name="Enlace del producto").fill("https://tienda.example.invalid/aplique")
        dialog.get_by_role("button", name="Obtener datos", exact=True).click()
        page.wait_for_function("clipCalls.length>0")
        assert page.evaluate("clipCalls[0].destination.sectionId") == "luz-b"
        dialog.get_by_role("button", name="Añadir a la lista", exact=True).click()
        expect(dialog).to_be_hidden()
        assert page.evaluate("getRoom().r.sections[2].items.map(item=>item.name)") == [
            "Luz manual", "Aplique de biblioteca", "Aplique de tienda",
        ]
        expect(editor.locator("#itName")).to_have_value("Aplique de tienda")
        editor.get_by_role("button", name="Cancelar", exact=True).click()
        expect(shop.locator("[data-shopping-total]")).to_contain_text("485")
        shop.get_by_role("button", name="Mover Mesa de roble", exact=True).press("ArrowDown")
        assert page.evaluate("getRoom().r.sections[0].items.map(item=>item.id)") == ["silla", "mesa"]
        shop.get_by_role("button", name="Volver a listas", exact=True).click()
        expect(salon).to_be_visible()
        expect(overview.get_by_role("button", name="Nueva lista", exact=True)).to_be_visible()
    if width == 390:
        page.evaluate("()=>{_accessRole='colaborador';render()}")
        expect(shop.get_by_text("Coste profesional", exact=True)).to_have_count(0)
        expect(shop.get_by_text("Descuento profesional", exact=True)).to_have_count(0)
        expect(shop.get_by_role("button", name="Mesa de roble", exact=True)).to_be_visible()

opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
try:
    for _ in range(100):
        try:
            with opener.open(origin, timeout=1) as response:
                assert f"moderno_pruebas_{test_ref}" in response.read().decode()
            break
        except OSError:
            time.sleep(.05)
    else:
        raise AssertionError("The isolated server did not start")

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(
            executable_path=os.environ.get("CHROMIUM_PATH") or shutil.which("chromium"),
            headless=True, args=["--no-sandbox"],
        )
        widths = [int(value) for value in os.environ.get("MODERNO_SHOPPING_TEST_WIDTHS", "1440,768,390,320").split(",")]
        for width in widths:
            page = browser.new_page(viewport={"width": width, "height": 900}, locale="es-ES")
            page.set_default_timeout(12000)
            errors = []
            writes = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.on("console", lambda entry: errors.append(entry.text) if "Perfil ReUI no disponible" in entry.text else None)
            def route(request):
                if not request.request.url.startswith(origin + "/"):
                    request.abort()
                elif request.request.method not in ["GET", "HEAD"]:
                    writes.append(request.request.url)
                    request.abort()
                else:
                    request.continue_()
            page.route("**/*", route)
            page.goto(origin, wait_until="networkidle", timeout=30000)
            check_shop(page, width)
            assert not errors, (width, errors)
            assert not writes, (width, writes)
            page.close()
            print(f"{width} PASS: Compras agrupadas, filtros, ReUI, listas y navegación aisladas")
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=10)
