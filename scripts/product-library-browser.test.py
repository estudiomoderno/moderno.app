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
            expect(library.locator("[data-library-product]")).to_have_count(2)
            library.get_by_role("button", name="Quitar filtros").click()
            expect(library.locator("[data-library-product]")).to_have_count(5)

            product.get_by_role("button", name="Abrir ficha de Mesa Álamo").click()
            expect(page.locator("#lbN")).to_have_value("Mesa Álamo")
            expect(page.locator("#lbK")).to_have_value("AL-001")
            page.get_by_role("button", name="Usar en proyecto").click()
            page.locator("#luR").select_option(label="Dormitorio ficticio")
            page.get_by_role("button", name="Añadir a la lista").click()
            assert page.evaluate("""() => {
              const item=state.projects[0].rooms[1].sections[0].items.at(-1);
              return JSON.stringify(state.library)===productsBefore && item.id!==101 &&
               item.libId===101 && item.sku==='AL-001' && item.price===128.75 && item.qty===2 && item.unit==='m2';
            }""")

            library.get_by_role("tab", name="Marcas", exact=True).click()
            expect(library.get_by_text("Todavía no hay catálogos de marcas")).to_be_visible()
            library.get_by_role("tab", name="Mi estudio").click()
            expect(library.locator("[data-library-product]")).to_have_count(5)
            assert not writes and not errors, (writes, errors)
            print(f"{width} PASS: Product Grid 2, búsqueda, filtro, ficha existente y copia independiente en Compras", flush=True)
            page.close()
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=10)
