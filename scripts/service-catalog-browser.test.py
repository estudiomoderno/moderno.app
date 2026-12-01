"""Catalog and budget picker against the isolated app server, with all remote writes blocked."""
import ast
import json
import os
from pathlib import Path
import re
import shutil
import socket
import subprocess
import time
import urllib.request

from playwright.sync_api import expect, sync_playwright


repo = Path(__file__).resolve().parents[1]
parsed = ast.parse((repo / "scripts/shopping-loading-browser.test.py").read_text())
fixture_setup = next(ast.literal_eval(node.value) for node in parsed.body
                     if isinstance(node, ast.Assign) and any(isinstance(target, ast.Name) and target.id == "fixture_setup" for target in node.targets))
data_path = os.environ.get("CATALOG_TEST_TEMPLATE")
if data_path:
    template = json.loads(Path(data_path).read_text())
    rows = template["items"]
    assert len(rows) == 854 and len(template["chapters"]) == 29
else:
    rows = [
        {"code": "01.001", "cat": "01 Demoliciones", "chapterCode": "01", "chapterOrder": 1,
         "name": "Protección de pavimento", "desc": "Limpieza y protección", "tipo": "Partida",
         "itemType": "Suministro y ejecución", "unit": "m2", "cost": 14.5, "price": None, "notes": "Referencia de prueba",
         "costBreakdown": {"labor": 4.5, "materials": 10, "equipment": 0}},
        {"code": "02.001", "cat": "02 Maquinaria", "chapterCode": "02", "chapterOrder": 2,
         "name": "Carga con grúa", "tipo": "Partida", "itemType": "Maquinaria / medios aux.",
         "unit": "jor", "price": None, "cost": None, "costReview": True,
         "costBreakdown": {"labor": None, "materials": None, "equipment": None}},
    ]
first = next(row for row in rows if row.get("cost") is not None)
pending = next(row for row in rows if row.get("costReview"))
unit_symbol = {"m2": "m²", "m3": "m³"}.get(first["unit"], first["unit"])

with socket.socket() as sock:
    sock.bind(("127.0.0.1", 0))
    port = sock.getsockname()[1]
origin = f"http://127.0.0.1:{port}"
server = subprocess.Popen(
    ["node", "scripts/dev-server.mjs"], cwd=repo,
    env=dict(os.environ, PORT=str(port), SUPABASE_URL="https://catalog-fixture.supabase.co",
             SUPABASE_ANON_KEY="sb_publishable_isolated_catalog_fixture_only_01"),
    stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
)

try:
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    for _ in range(100):
        try:
            with opener.open(origin, timeout=1) as response:
                assert "moderno_pruebas_catalog-fixture" in response.read().decode()
            break
        except OSError:
            time.sleep(.05)
    else:
        raise AssertionError("El servidor aislado no está disponible")

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=shutil.which("chromium"), headless=True, args=["--no-sandbox"])
        for width in (1440, 768, 390, 320):
            mobile = width <= 900
            page = browser.new_page(viewport={"width": width, "height": 900}, has_touch=mobile)
            errors, writes = [], []
            page.on("pageerror", lambda error: errors.append(str(error)))
            def route(request):
                if not request.request.url.startswith(origin + "/"):
                    request.abort()
                elif request.request.method not in ("GET", "HEAD"):
                    writes.append(request.request.url)
                    request.abort()
                else:
                    request.continue_()
            page.route("**/*", route)
            page.goto(origin, wait_until="networkidle")
            page.evaluate(fixture_setup)
            page.evaluate("""items=>{
                state.catalog=items.map((item,index)=>({...item,id:-(index+1),brand:'both'}));
                state.quotes=[{ref:'PS-ANTERIOR',lines:[{catId:551,code:'OLD',name:'Histórica',desc:'Alcance original',qty:2,unit:'ud',price:33}]}];
                state.catalogArchive=[{id:551,name:'Histórica',desc:'Alcance original',code:'OLD',unit:'ud',price:33,tipo:'Partida'}];
                window.oldQuote=JSON.stringify(state.quotes);
                go('catalogo');
            }""", rows)
            catalog = page.locator("[data-service-catalog]")
            expect(catalog.get_by_text("Catálogo de Servicios", exact=True)).to_be_visible()
            expect(catalog.get_by_text(f"{len({row['cat'] for row in rows})} capítulos · {len(rows)} de {len(rows)} partidas")).to_be_visible()
            if mobile:
                expect(catalog.get_by_role("table")).to_have_count(0)
                chapter = catalog.get_by_role("button", name=first["cat"], exact=False)
            else:
                expect(catalog.get_by_role("columnheader")).to_contain_text(
                    ["Seleccionar partida", "Código", "Nombre", "Unidad", "Precio de coste", "Precio de venta sin IVA", "Acciones"])
                chapter = catalog.get_by_role("row", name=first["cat"], exact=False).get_by_role("button", name="Expandir fila")
            chapter.click()
            expect(catalog.get_by_text(first["name"], exact=True)).to_be_visible()
            search = catalog.get_by_role("searchbox", name="Buscar en el catálogo")
            search.fill(first["code"])
            expect(catalog.get_by_text("1 de " + str(len(rows)) + " partidas", exact=False)).to_be_visible()
            expect(catalog.get_by_text("Pendiente de definir", exact=True)).to_be_visible()
            if mobile:
                catalog.get_by_role("button", name="Detalle", exact=True).click()
            else:
                catalog.get_by_role("row", name=first["name"], exact=False).get_by_role("button", name="Expandir fila").click()
            details = catalog.locator("[data-catalog-details]")
            expect(details.get_by_text("Mano de obra", exact=True)).to_be_visible()
            expect(details.get_by_text(first["notes"] or "Sin notas registradas", exact=True)).to_be_visible()
            expect(details.get_by_text("Descripción breve", exact=True)).to_be_visible()
            expect(details.get_by_text(first.get("desc") or "Sin descripción registrada", exact=True)).to_be_visible()
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")

            if width == 1440:
                page.context.grant_permissions(["clipboard-read", "clipboard-write"], origin=origin)
                catalog.get_by_role("checkbox", name="Seleccionar partida", exact=True).click()
                expect(catalog.get_by_text("1 seleccionadas")).to_be_visible()
                catalog.get_by_role("button", name="Copiar códigos").click()
                assert page.evaluate("navigator.clipboard.readText()") == first["code"]
                catalog.get_by_role("button", name="Limpiar selección").click()
                search.fill("")
                for index, key, option in [(0, "cat", first["cat"]), (1, "itemType", first["itemType"]),
                                           (2, "unit", unit_symbol), (3, "costReview", "Por revisar")]:
                    catalog.get_by_role("button", name="Filtros", exact=False).first.click()
                    panel = catalog.locator('[data-slot="filters-advanced"]')
                    expect(panel.locator('[data-slot="filter-static-field"]')).to_have_text(
                        ["Capítulo", "Tipo", "Unidad", "Estado de revisión"])
                    panel.locator('[data-slot="filter-row"]').nth(index).get_by_role("button", name="Seleccionar…", exact=True).click()
                    page.get_by_text(option, exact=True).last.click()
                    page.keyboard.press("Escape")
                    page.keyboard.press("Escape")
                    expected = True if index == 3 else first["unit"] if index == 2 else option
                    count = sum(row.get(key) == expected for row in rows)
                    expect(catalog.locator('[data-slot="frame-panel-description"]')).to_contain_text(f" · {count} de {len(rows)} partidas")
                    catalog.get_by_role("button", name="Restablecer", exact=True).click()
                search.fill(first["code"])

            if width in (1440, 320):
                catalog.get_by_role("button", name="Acciones de " + first["code"]).click()
                catalog.get_by_role("menuitem", name="Editar precio de venta").click()
                price = catalog.get_by_role("spinbutton", name="Precio de venta de " + first["code"])
                price.fill("-1")
                catalog.get_by_role("button", name="Guardar precio", exact=True).click()
                expect(catalog.get_by_role("status")).to_contain_text("Introduce un precio válido")
                price.fill("88.25")
                assert page.evaluate("(code)=>state.catalog.find(item=>item.code===code).price", first["code"]) == first["price"]
                catalog.get_by_role("button", name="Guardar precio", exact=True).click()
                expect(catalog.get_by_role("status")).to_contain_text("Precio guardado")
                assert page.evaluate("(code)=>state.catalog.find(item=>item.code===code).price", first["code"]) == 88.25
                catalog.get_by_role("button", name="Acciones de " + first["code"]).click()
                catalog.get_by_role("menuitem", name="Editar partida").click()
                sheet = catalog.get_by_role("dialog")
                sheet.get_by_role("combobox", name="Unidad").click()
                page.get_by_role("option", name="jor — Jornada").click()
                sheet.get_by_label("Descripción breve").fill("Descripción revisada de prueba")
                sheet.get_by_label("Precio de coste (€)").fill("100")
                sheet.get_by_role("button", name="Guardar partida").click()
                expect(sheet).to_be_visible()
                sheet.get_by_label("Precio de coste (€)").fill(str(first["cost"]))
                sheet.get_by_label("Mano de obra", exact=True).fill(str(first["costBreakdown"]["labor"] + 1))
                sheet.get_by_role("button", name="Guardar partida").click()
                expect(sheet).not_to_be_visible()
                edited = page.evaluate("(code)=>state.catalog.find(item=>item.code===code)", first["code"])
                assert (edited["unit"], edited["cost"], edited["price"], edited["desc"]) == (
                    "jor", first["cost"] + 1, 88.25, "Descripción revisada de prueba")
                catalog.get_by_role("button", name="Nueva partida").click()
                sheet = catalog.get_by_role("dialog")
                expect(sheet.get_by_label("Código", exact=True)).to_be_visible()
                for label, value in [("Código", "PRUEBA.001"), ("Nombre de la partida", "Partida ficticia creada"),
                                     ("Capítulo", first["cat"]), ("Tipo", first["itemType"])]:
                    sheet.get_by_label(label, exact=True).fill(value)
                sheet.get_by_role("combobox", name="Unidad").press("Space")
                page.get_by_role("option", name="m² — Metro cuadrado").click()
                sheet.get_by_role("button", name="Guardar partida").click()
                expect(sheet).not_to_be_visible()
                search.fill("PRUEBA.001")
                expect(catalog.get_by_text("Partida ficticia creada", exact=True)).to_be_visible()

                page.evaluate("ModernoPageBreadcrumbs.openGenerator('presupuestos')")
                page.locator("[data-document-editor]").get_by_role("button", name="Catálogo", exact=True).click()
                picker = page.locator("#modalBox")
                picker.get_by_role("textbox", name="Buscar en el catálogo").fill(first["code"])
                picker.get_by_role("button", name="Seleccionar partida").click()
                picker.locator("#catPickAdd").click()
                line = page.evaluate("state.draft.lines.at(-1)")
                assert (line["code"], line["unit"], line["price"], line["cost"], line["desc"]) == (
                    first["code"], "jor", 88.25, first["cost"] + 1, "Descripción revisada de prueba")
                page.locator("[data-document-editor]").get_by_role("button", name="Catálogo", exact=True).click()
                picker.get_by_role("textbox", name="Buscar en el catálogo").fill(pending["code"])
                expect(picker.get_by_text("Pendiente de definir", exact=False)).to_be_visible()
                picker.get_by_role("button", name="Seleccionar partida").click()
                expect(picker.get_by_role("spinbutton")).to_have_value("")
                picker.get_by_role("spinbutton").fill("56")
                picker.get_by_role("button", name="Añadir al documento").click()
                assert page.evaluate("state.draft.lines.at(-1).price") == 56
                assert page.evaluate("(code)=>state.catalog.find(item=>item.code===code).price", pending["code"]) is None
                page.evaluate("state.draft=null;state.qView=null;go('catalogo')")

            page.evaluate("document.body.classList.add('dark')")
            expect(catalog).to_have_class(re.compile(r"\bdark\b"))
            assert page.evaluate("JSON.stringify(state.quotes)===oldQuote")
            assert not writes and not errors, (writes, errors)
            print(f"{width} px: catálogo, capítulos, detalle y modo oscuro correctos", flush=True)
            page.close()
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=5)
