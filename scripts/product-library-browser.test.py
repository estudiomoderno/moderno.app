"""Verify the Office product library and project-list copy with fictional records."""
import ast
import os
from pathlib import Path
import shutil
import socket
import subprocess
import sys
import time
import urllib.request

from playwright.sync_api import expect, sync_playwright


repo = Path(__file__).resolve().parents[1]
captures = Path(sys.argv[1]) if len(sys.argv) > 1 else None
if captures:
    captures.mkdir(parents=True, exist_ok=True)

fixture_source = ast.parse((repo / "scripts/shopping-loading-browser.test.py").read_text())
fixture = next(ast.literal_eval(node.value) for node in fixture_source.body
               if isinstance(node, ast.Assign)
               and any(isinstance(target, ast.Name) and target.id == "fixture_setup" for target in node.targets))
clipper_source = (repo / "app/product-clipper.js").read_text()
library_capture_fixture = """source => {
  const copy = value => JSON.parse(JSON.stringify(value));
  let cloud = copy(state.library), staged;
  window.libraryCaptureWrites = [];
  window.libraryCaptureFail = true;
  cloudFlush = async () => {};
  _cloudBusy = false;
  _cloudHash.compras = canon(cloud);
  cloudReadBlock = async block => ({data:{contenido:copy(cloud),updated_at:'version ficticia'}});
  cloudApplyRemote = (block,contents) => {if(block!=='compras')throw Error('Bloque incorrecto');state.library=copy(contents);_cloudHash.compras=canon(contents);};
  const mockFetch = async (endpoint,{body}) => {
    if(endpoint!=='/api/product-clipper.php')throw Error('Destino inesperado: '+endpoint);
    const request=JSON.parse(body).payload;
    if(request.action==='capture'){
      if(request.destination.kind!=='biblioteca')throw Error('Destino incorrecto');
      staged={id:request.id,estado:'listo',destino:request.destination,destino_snapshot:{kind:'biblioteca'},captura:{
        fields:{name:{value:'Banqueta ficticia capturada'},unit:{value:'ud'},price:{value:'18'},currency:{value:'EUR'}},
        tax:{status:'included'},variant:{verified:true},images:[],dimensions:[],domain:'tienda.example.invalid',suggestions:{category:'Mobiliario'},
      }};
      return {ok:true,status:200,json:async()=>({id:request.id})};
    }
    if(request.action!=='read')throw Error('Acción inesperada');
    return {ok:true,status:200,json:async()=>copy(staged)};
  };
  const client={auth:{getSession:async()=>({data:{session:{access_token:'token-ficticio',user:state.sessionUser}}})},rpc:async(name,params)=>{
    if(name!=='clipper_absorber'||params.p_id!==staged.id)throw Error('Solicitud incorrecta');
    libraryCaptureWrites.push(copy(params));
    if(libraryCaptureFail)return {error:{message:'Error ficticio de confirmación'}};
    const id='producto-'+staged.id;
    if(!cloud.some(product=>product.id===id))cloud.push({id,captureId:staged.id,name:params.p_revision.name,cat:params.p_revision.category,
      price:params.p_revision.useSourcePrice?18:null,qty:1,unit:params.p_revision.unit});
    return {data:{status:'absorbed',itemId:id}};
  }};
  Object.assign(ProductClipper,new Function('sb','fetch',source+';return ProductClipper;')(client,mockFetch));
}"""

with socket.socket() as sock:
    sock.bind(("127.0.0.1", 0))
    port = sock.getsockname()[1]
origin = f"http://127.0.0.1:{port}"
server = subprocess.Popen(
    ["node", "scripts/dev-server.mjs"], cwd=repo,
    env=dict(os.environ, PORT=str(port),
             SUPABASE_URL="https://chsilowzrtumbcofspwv.supabase.co",
             SUPABASE_ANON_KEY="sb_publishable_isolated_product_library_fixture"),
    stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
)

try:
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    for attempt in range(100):
        try:
            with opener.open(origin, timeout=1) as response:
                assert "moderno_pruebas_chsilowzrtumbcofspwv" in response.read().decode()
            break
        except OSError:
            time.sleep(.05)
    else:
        raise AssertionError("El servidor aislado no está disponible.")

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(
            executable_path=os.environ.get("CHROMIUM_PATH") or shutil.which("chromium"),
            headless=True, args=["--no-sandbox", "--no-proxy-server"],
        )
        for width, height in [(1440, 960), (820, 1024)]:
            page = browser.new_page(viewport={"width": width, "height": height}, locale="es-ES")
            errors, writes = [], []
            page.on("pageerror", lambda error: errors.append(str(error)))

            def isolate(route):
                request = route.request
                if request.method not in ("GET", "HEAD"):
                    writes.append(request.method)
                    route.abort()
                elif not request.url.startswith(origin + "/"):
                    route.abort()
                else:
                    route.continue_()

            page.route("**/*", isolate)
            page.goto(origin, wait_until="domcontentloaded", timeout=45000)
            page.wait_for_function("typeof sb!=='undefined'&&typeof window.ModernoProfileComponent?.mountProductLibrary==='function'")
            page.evaluate(fixture)
            page.evaluate("""() => {
              ESTUDIO_ID = '28c43e0a-c6e1-4e50-8f4a-08a51b120789';
              const photo='/brand/illustrations/nuevo-producto.webp';
              state.library=[
                {id:101,name:'Mesa Álamo',cat:'Mobiliario',supplier:'Taller ficticio',sku:'AL-001',price:128.75,cost:75,qty:2,unit:'m2',img:photo},
                {id:102,name:'Lámpara Norte',cat:'Iluminación',supplier:'Estudio Luz',sku:'NOR-26',price:94,qty:1,unit:'ud'},
                {id:103,name:'Butaca Avellana',cat:'Mobiliario',supplier:'Casa ficticia',sku:'AV-204',price:235,qty:1,unit:'ud',img:photo},
                {id:104,name:'Aplique Orión',cat:'Iluminación',supplier:'Estudio Luz',sku:'OR-90',price:72.5,qty:1,unit:'ud'},
                {id:105,name:'Alfombra Arena',cat:'Textil y alfombras',supplier:'Casa ficticia',sku:'AR-11',price:300,qty:1,unit:'ud',img:photo},
              ];
              window.productsBefore=JSON.stringify(state.library);
              go('biblioteca');
            }""")
            library = page.locator("[data-product-library]")
            expect(library).to_have_attribute("data-reui-ready", "true")
            expect(library.get_by_role("heading", name="Productos", exact=True)).to_be_visible()
            expect(library.locator("[data-library-product]")).to_have_count(5)
            product = library.locator("[data-library-product]").filter(has_text="Mesa Álamo")
            expect(product.locator("img")).to_be_visible()
            expect(product.locator("[data-slot=frame-panel]")).to_have_count(2)
            expect(product).to_contain_text("AL-001")
            expect(product).to_contain_text("128,75")
            expect(product).to_contain_text("m²")
            expect(library.locator("[data-library-product]").filter(has_text="Lámpara Norte").get_by_role("img", name="Sin imagen")).to_be_visible()
            columns = library.locator("[aria-label=Productos] > .grid").evaluate("node=>getComputedStyle(node).gridTemplateColumns.split(' ').length")
            assert columns >= (4 if width == 1440 else 2), (width, columns)
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
            if captures:
                page.screenshot(path=str(captures / f"productos-{width}.png"), animations="disabled")
                page.evaluate("document.body.classList.add('dark')")
                expect(library).to_have_class("dark")
                page.screenshot(path=str(captures / f"productos-{width}-oscuro.png"), animations="disabled")
                page.evaluate("document.body.classList.remove('dark')")

            search = library.get_by_role("searchbox", name="Buscar producto")
            search.fill("alamO")
            expect(library.locator("[data-library-product]")).to_have_count(1)
            search.fill("")
            library.get_by_role("button", name="Filtrar productos").click()
            library.get_by_role("combobox", name="Proveedor").click()
            library.get_by_role("option", name="Estudio Luz").click()
            library.get_by_role("button", name="Aplicar").click()
            filters = library.get_by_role("button", name="Filtrar productos")
            expect(filters).to_have_css("background-color", "rgb(240, 245, 252)")
            expect(filters).to_have_css("color", "rgb(0, 102, 255)")
            expect(library.locator("[data-library-product]")).to_have_count(2)
            library.get_by_role("button", name="Quitar filtros").click()
            expect(library.locator("[data-library-product]")).to_have_count(5)
            categories = library.get_by_role("button", name="Categorías", exact=True)
            categories.click()
            category = library.locator('[data-category="Mobiliario"] button[aria-pressed]')
            category.click()
            expect(category).to_have_attribute("aria-pressed", "true")
            expect(category).to_have_css("background-color", "rgb(240, 245, 252)")
            category.click()
            expect(category).to_have_attribute("aria-pressed", "false")
            categories.click()

            product.get_by_role("button", name="Abrir ficha de Mesa Álamo").click()
            editor = page.get_by_role("dialog", name="Editar producto de biblioteca")
            expect(editor).to_have_attribute("data-side", "right")
            expect(editor.get_by_label("Nombre", exact=True)).to_have_value("Mesa Álamo")
            expect(editor.get_by_label("SKU", exact=True)).to_have_value("AL-001")
            expect(editor.get_by_text("257,50 €", exact=True)).to_be_visible()
            expect(editor.get_by_text("107,50 €", exact=True)).to_be_visible()
            if captures:
                page.screenshot(path=str(captures / f"editar-biblioteca-{width}.png"), animations="disabled")
            editor.get_by_role("button", name="Usar en proyecto").click()
            destination = page.get_by_role("dialog", name="Usar «Mesa Álamo» en un proyecto")
            destination.get_by_role("combobox", name="Lista").click()
            page.get_by_role("option", name="Dormitorio ficticio").click()
            destination.get_by_role("button", name="Añadir a la lista").click()
            assert page.evaluate("""() => {
              const item=state.projects[0].rooms[1].sections[0].items.at(-1);
              return JSON.stringify(state.library)===productsBefore && item.id!==101 &&
               item.libId===101 && item.sku==='AL-001' && item.price===128.75 && item.qty===2 && item.unit==='m2';
            }""")

            library.get_by_role("tab", name="Marcas", exact=True).click()
            expect(library.get_by_text("Todavía no hay catálogos de marcas")).to_be_visible()
            library.get_by_role("tab", name="Mi estudio").click()
            expect(library.locator("[data-library-product]")).to_have_count(5)

            library.get_by_role("button", name="Añadir producto", exact=True).click()
            draft = page.get_by_role("dialog", name="Añadir producto de biblioteca")
            draft.get_by_label("Nombre", exact=True).fill("Borrador conservado")
            draft.get_by_role("button", name="Importar producto", exact=True).click()
            expect(draft.get_by_label("Nombre", exact=True)).to_have_value("Borrador conservado")
            draft.get_by_role("button", name="Cancelar", exact=True).click()
            expect(draft).to_have_count(0)
            assert page.evaluate("state.library.length===5")

            page.evaluate(library_capture_fixture,clipper_source)
            library.get_by_role("button", name="Capturar producto", exact=True).click()
            capture = page.get_by_role("dialog", name="Añadir producto desde URL")
            expect(capture).to_have_attribute("data-side", "right")
            url = "https://tienda.example.invalid/banqueta"
            capture.get_by_label("Enlace del producto", exact=True).fill(url)
            capture.get_by_role("button", name="Obtener datos", exact=True).click()
            expect(capture.get_by_role("alert").last).to_contain_text("Error ficticio de confirmación")
            expect(capture.get_by_label("Enlace del producto", exact=True)).to_have_value(url)
            expect(capture.get_by_label("Nombre", exact=True)).to_have_value("Banqueta ficticia capturada")
            assert page.evaluate("state.library.length===5&&libraryCaptureWrites.length===1")
            if captures:
                page.screenshot(path=str(captures / f"capturar-biblioteca-{width}.png"), animations="disabled")
            page.evaluate("libraryCaptureFail=false")
            capture.get_by_role("button", name="Añadir a la biblioteca", exact=True).click()
            expect(capture).to_have_count(0)
            expect(editor.get_by_label("Nombre", exact=True)).to_have_value("Banqueta ficticia capturada")
            editor.get_by_label("Proveedor", exact=True).fill("Proveedor revisado")
            editor.get_by_role("button", name="Guardar", exact=True).click()
            expect(editor).to_have_count(0)
            assert page.evaluate("""()=>{
              const product=state.library.find(x=>x.name==='Banqueta ficticia capturada');
              return state.library.length===6&&product?.supplier==='Proveedor revisado'&&product?.price===18&&product?.qty===1&&
               libraryCaptureWrites.length===2&&new Set(libraryCaptureWrites.map(write=>write.p_id)).size===1;
            }""")
            assert not writes and not errors, (writes, errors)
            print(f"{width} PASS: Product Grid 2, búsqueda, filtro, edición, copia a Compras y captura en Biblioteca con reintento", flush=True)
            page.close()
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=10)
