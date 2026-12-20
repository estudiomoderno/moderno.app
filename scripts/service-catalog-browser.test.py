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
captures = os.environ.get("CATALOG_TEST_CAPTURES")
if captures:
    Path(captures).mkdir(parents=True, exist_ok=True)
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
         "itemType": "Suministro y ejecución", "unit": "m2", "price": 14.5, "cost": 9,
         "notes": "Referencia estimada 2026 (Andalucía); Observación técnica de prueba",
         "costBreakdown": {"labor": 4.5, "materials": 10, "equipment": 0}},
        {"code": "29.001", "cat": "29 Maquinaria", "chapterCode": "29", "chapterOrder": 29,
         "name": "Carga con grúa", "tipo": "Partida", "itemType": "Maquinaria / medios aux.",
         "unit": "jor", "price": None, "cost": 70, "priceStatus": "revisar",
         "costBreakdown": {"labor": None, "materials": None, "equipment": None}},
    ]
    rows.extend({
        "code": f"01.{i:03}", "cat": "01 Demoliciones", "chapterCode": "01", "chapterOrder": 1,
        "name": f"Trabajo ficticio {i}", "tipo": "Partida", "unit": "ud", "itemType": "Suministro y ejecución",
        "price": 25, "extra": True,
    } for i in range(2, 28))
    rows.extend({
        "code": f"{i:02}.001", "cat": f"{i:02} Capítulo ficticio", "chapterCode": f"{i:02}", "chapterOrder": i,
        "name": f"Partida del capítulo {i}", "tipo": "Partida", "unit": "ud", "itemType": "Suministro y ejecución",
        "price": 25,
    } for i in range(2, 12))
first = next(row for row in rows if (row["price"] or 0) > 0)
pending = next(row for row in rows if row.get("priceStatus") == "revisar")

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
            page.goto(origin, wait_until="domcontentloaded", timeout=45000)
            page.wait_for_function("!!window.ModernoProfileComponent?.mountServiceCatalog", timeout=45000)
            page.evaluate(fixture_setup)
            page.evaluate("""items=>{
                state.catalog=items.map((item,index)=>({...item,id:-(index+1),brand:'both'}));
                state.quotes=[{ref:'PS-ANTERIOR',lines:[{catId:551,code:'OLD',name:'Histórica',desc:'Alcance original',qty:2,unit:'ud',price:33}]}];
                state.catalogArchive=[{id:551,name:'Histórica',desc:'Alcance original',code:'OLD',unit:'ud',price:33,tipo:'Partida'}];
                window.oldQuote=JSON.stringify(state.quotes);
                go('catalogo');
            }""", rows)
            catalog = page.locator("[data-service-catalog]")
            expect(catalog.get_by_text("Catálogo de Servicios", exact=True)).to_be_visible(timeout=45000)
            expect(catalog.get_by_text(f"{len({row['cat'] for row in rows})} capítulos · {len(rows)} de {len(rows)} partidas")).to_be_visible()
            expect(page.get_by_role("navigation", name="Ruta de Oficina")).to_have_count(0)
            for surface in [page.locator("[data-reui-workspace-frame]"), page.locator("[data-reui-workspace]"),
                            catalog.locator(".service-catalog-frame"), catalog.locator(".catalog-grid-panel")]:
                expect(surface).to_have_css("border-width", "0px")
                expect(surface).to_have_css("border-radius", "0px")
                expect(surface).to_have_css("box-shadow", "none")
                expect(surface).to_have_css("background-color", "rgb(255, 255, 255)")
            def check_toolbar():
                divider = catalog.locator('.service-catalog-frame > [data-slot="separator"]')
                expect(divider).to_be_visible()
                assert divider.evaluate("""line=>{
                    const box = line.getBoundingClientRect();
                    const heading = line.previousElementSibling, toolbar = line.nextElementSibling;
                    return heading.dataset.slot === 'frame-panel-header' && toolbar.matches('.catalog-grid-toolbar')
                        && box.top >= heading.getBoundingClientRect().bottom && box.bottom <= toolbar.getBoundingClientRect().top
                        && box.height === 1 && box.width === toolbar.getBoundingClientRect().width
                        && getComputedStyle(line).backgroundColor !== 'rgba(0, 0, 0, 0)';
                }""")
                for name in ['Filtros', 'Restablecer']:
                    button = catalog.locator('.catalog-grid-toolbar').get_by_role('button', name=name, exact=False)
                    expect(button).to_have_css("border-width", "0px")
                    expect(button).to_have_css("box-shadow", "none")
            check_toolbar()
            if mobile:
                expect(catalog.get_by_role("table")).to_have_count(0)
                chapter = catalog.get_by_role("button", name=first["cat"], exact=False)
            else:
                expect(catalog.get_by_role("columnheader")).to_contain_text(
                    ["Seleccionar partida", "Código", "Nombre de la partida", "Tipo", "Unidad", "Precio unitario", "Acciones"])
                chapter = catalog.get_by_role("row", name=first["cat"], exact=False).get_by_role("button", name="Expandir fila")
            chapter.click()
            expect(catalog.get_by_text(first["name"], exact=True)).to_be_visible()
            search = catalog.get_by_role("searchbox", name="Buscar en el catálogo")
            search.fill(first["code"])
            expect(catalog.get_by_text("1 de " + str(len(rows)) + " partidas", exact=False)).to_be_visible()
            if mobile:
                catalog.get_by_role("button", name="Detalle", exact=True).click()
            else:
                catalog.get_by_role("row", name=first["name"], exact=False).get_by_role("button", name="Expandir fila").click()
            details = catalog.locator("[data-catalog-details]")
            expect(details.get_by_text("Mano de obra", exact=True)).to_be_visible()
            clean_note = re.sub(r"Referencia estimada 2026 \(Andalucía\)", "", first.get("notes") or "", flags=re.I).strip(" .;|\n")
            expect(details.get_by_text(clean_note or "Sin notas registradas", exact=True)).to_be_visible()
            expect(details.get_by_text("Referencia estimada 2026 (Andalucía)", exact=False)).to_have_count(0)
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
                                           (2, "unit", first["unit"]), (3, "priceStatus", "Por revisar")]:
                    catalog.get_by_role("button", name="Filtros", exact=False).first.click()
                    panel = catalog.locator('[data-slot="filters-advanced"]')
                    expect(panel.locator('[data-slot="filter-static-field"]')).to_have_text(
                        ["Capítulo", "Tipo", "Unidad", "Estado de revisión"])
                    panel.locator('[data-slot="filter-row"]').nth(index).get_by_role("button", name="Seleccionar…", exact=True).click()
                    page.get_by_text(option, exact=True).last.click()
                    page.keyboard.press("Escape")
                    page.keyboard.press("Escape")
                    count = sum(row.get(key) == ("revisar" if index == 3 else option) for row in rows)
                    expect(catalog.locator('[data-slot="frame-panel-description"]')).to_contain_text(f" · {count} de {len(rows)} partidas")
                    check_toolbar()
                    catalog.get_by_role("button", name="Restablecer", exact=True).click()
                search.fill(first["code"])

            if width in (1440, 320):
                catalog.get_by_role("button", name="Acciones de " + first["code"]).click()
                catalog.get_by_role("menuitem", name="Editar precio").click()
                price = catalog.get_by_role("spinbutton", name="Precio unitario de " + first["code"])
                price.fill("-1")
                catalog.get_by_role("button", name="Guardar precio", exact=True).click()
                expect(catalog.get_by_role("status")).to_contain_text("Introduce un precio válido")
                price.fill(str(first["price"] + 1))
                assert page.evaluate("(code)=>state.catalog.find(item=>item.code===code).price", first["code"]) == first["price"]
                catalog.get_by_role("button", name="Guardar precio", exact=True).click()
                expect(catalog.get_by_role("status")).to_contain_text("Precio guardado")
                assert page.evaluate("(code)=>state.catalog.find(item=>item.code===code).price", first["code"]) == first["price"] + 1
                revised = "Descripción breve persistida de prueba"
                for pass_index in range(2):
                    catalog.get_by_role("button", name="Acciones de " + first["code"]).click()
                    catalog.get_by_role("menuitem", name="Editar partida").click()
                    sheet = catalog.get_by_role("dialog")
                    expect(sheet).to_have_attribute("data-side", "right")
                    field = sheet.get_by_label("Descripción breve")
                    expect(field).to_have_value(first.get("desc", "") if pass_index == 0 else revised)
                    expect(sheet.get_by_label("Notas y observaciones")).to_have_value(clean_note)
                    if pass_index == 0:
                        if captures:
                            page.screenshot(path=str(Path(captures) / f"editar-servicio-{width}.png"), animations="disabled")
                        field.fill(revised)
                        sheet.get_by_role("button", name="Guardar partida").click()
                        if not data_path:
                            stored = page.evaluate("code=>JSON.parse(localStorage.getItem(LS_KEY)).state.catalog.find(item=>item.code===code)", first["code"])
                            assert (stored["desc"],stored["unit"],stored["price"],stored["cost"],stored["notes"]) == (
                                revised,first["unit"],first["price"]+1,first["cost"],clean_note)
                    else:
                        sheet.get_by_role("button", name="Cancelar").click()
                    expect(sheet).not_to_be_visible()
                catalog.get_by_role("button", name="Nueva partida").click()
                sheet = catalog.get_by_role("dialog")
                expect(sheet.get_by_label("Código", exact=True)).to_be_visible()
                expect(sheet.get_by_role("button", name="Guardar partida", exact=True)).to_be_in_viewport(ratio=1)
                for label, value in [("Código", "PRUEBA.001"), ("Nombre de la partida", "Partida ficticia creada"),
                                     ("Capítulo", first["cat"]), ("Tipo", first["itemType"]), ("Unidad", first["unit"])]:
                    sheet.get_by_label(label, exact=True).fill(value)
                sheet.get_by_role("button", name="Guardar partida").click()
                expect(sheet).not_to_be_visible()
                search.fill("PRUEBA.001")
                expect(catalog.get_by_text("Partida ficticia creada", exact=True)).to_be_visible()

            if width==390:
                page.evaluate("document.body.classList.add('dark')")
            page.evaluate("ModernoPageBreadcrumbs.openGenerator('presupuestos')")
            picker_button = page.locator("[data-document-editor]").get_by_role("button", name="Catálogo", exact=True)
            picker_button.click()
            picker = page.get_by_role("dialog", name="Añadir del catálogo")
            finder = picker.get_by_role("searchbox", name="Buscar en el catálogo")
            expect(finder).to_be_focused()
            if width==390:
                expect(page.locator("[data-catalog-picker-host]")).to_have_class(re.compile(r"\bdark\b"))
            picker.evaluate("async dialog=>{await Promise.allSettled(dialog.getAnimations().map(animation=>animation.finished));}")
            box = picker.bounding_box()
            assert box["height"] <= 900 and (box["width"] == width if width <= 760 else width * .85 < box["width"] < width * .90), box
            assert picker.evaluate("e=>e.scrollWidth<=e.clientWidth+1")
            if mobile:
                expect(picker.get_by_role("table")).to_have_count(0)
            else:
                expect(picker.get_by_role("columnheader").nth(4)).to_have_text("Precio de venta sin IVA")
            assert page.evaluate("state.draft.lines.length") == 0
            if not data_path:
                expect(picker.locator('[data-slot="data-grid-pagination"]')).to_contain_text(str(len(rows)+(width in (1440,320)))+" partidas")
            def row(code):
                selector = picker.locator("[data-picker-mobile-row]") if mobile else picker.get_by_role("row")
                return selector.filter(has=page.get_by_text(code, exact=True))

            def chapter(name):
                if mobile:
                    return picker.get_by_role("button", name=name, exact=True)
                return picker.get_by_role("row").filter(has=page.get_by_text(name, exact=True)).get_by_role("button")

            def open_chapter(name):
                button = chapter(name)
                if button.get_attribute("aria-expanded") == "false":
                    button.click()
                expect(button).to_have_attribute("aria-expanded", "true")

            chapter_names = sorted({item["cat"] for item in rows})
            def expect_initial_picker():
                expect(finder).to_have_value("")
                expect(picker.get_by_role("button", name="Filtros", exact=True)).to_have_text("Filtros")
                expect(picker.get_by_role("button", name="Limpiar filtros")).to_have_count(0)
                for name in chapter_names:
                    expect(chapter(name)).to_have_attribute("aria-expanded", "false")
                expect(row(first["code"])).to_have_count(0)
                expect(picker.get_by_role("checkbox", name="Seleccionar partidas visibles")).to_be_disabled()

            expect_initial_picker()
            if width == 1440:
                # The last chapter can be opened immediately, even when chapter 1 has more than 25 lines.
                last_chapter = chapter_names[-1]
                last_item = next(item for item in rows if item["cat"]==last_chapter)
                open_chapter(last_chapter)
                expect(row(last_item["code"])).to_be_visible()
                chapter(last_chapter).click()
                picker.get_by_role("combobox", name="Capítulos por página").click()
                page.get_by_role("option", name="10", exact=True).click()
                open_chapter(first["cat"])
                panel = picker.locator(".catalog-picker-body")
                footer = picker.locator("[data-slot=dialog-footer]")
                before_y = footer.bounding_box()["y"]
                scroll = panel.locator('[data-slot="scroll-area-viewport"]')
                scroll.evaluate("e=>e.scrollTop=e.scrollHeight")
                assert scroll.evaluate("e=>e.scrollTop") > 0
                assert footer.bounding_box()["y"] == before_y
                scroll.evaluate("e=>e.scrollTop=0")
                select_page = picker.get_by_role("checkbox", name="Seleccionar partidas visibles")
                select_page.check()
                visible_count = picker.get_by_role("checkbox", name="Seleccionar partida", exact=True).count()
                expect(picker.get_by_role("status")).to_contain_text(f"{visible_count} partidas seleccionadas")
                select_page.uncheck()
                expect(picker.get_by_role("status")).to_contain_text("0 partidas seleccionadas")
                row(first["code"]).get_by_role("button", name="Ver detalle").click()
                expect(picker.locator("[data-picker-detail]").get_by_text(revised, exact=True)).to_be_visible()
                row(first["code"]).get_by_role("checkbox").check()
                expect(picker.get_by_role("status")).to_contain_text("1 partida seleccionada")
                picker.get_by_role("button", name="Página siguiente").click()
                expect(picker.get_by_role("status")).to_contain_text("1 partida seleccionada")
                next_chapter = chapter_names[10]
                next_item = next(item for item in rows if item["cat"]==next_chapter)
                open_chapter(next_chapter)
                expect(row(next_item["code"])).to_be_visible()
                for index, field, value in [(0,"Capítulo",pending["cat"]),(1,"Tipo",pending["itemType"])]:
                    picker.get_by_role("button", name="Filtros", exact=False).first.click()
                    filter_panel = page.locator('[data-catalog-picker-host] [data-slot="filters-advanced"]')
                    expect(filter_panel.locator('[data-slot="filter-static-field"]')).to_have_text(["Capítulo", "Tipo"])
                    filter_panel.locator('[data-slot="filter-row"]').nth(index).get_by_role("button", name="Seleccionar…", exact=True).click()
                    page.get_by_text(value, exact=True).last.click()
                    expect(picker.get_by_text(field + " · " + value, exact=True)).to_be_visible()
                    expect(picker.get_by_role("button", name="Filtros, 1 filtro activo")).to_have_text("Filtros1")
                    picker.get_by_role("heading",name="Añadir del catálogo").click()
                    expect(filter_panel).not_to_be_visible()
                    expect(picker.get_by_role("status")).to_contain_text("1 partida seleccionada")
                    picker.get_by_role("button", name="Limpiar filtros").click()
                finder.fill(pending["code"])
                open_chapter(pending["cat"])
                row(pending["code"]).get_by_role("checkbox").check()
                expect(picker.get_by_role("status")).to_contain_text("2 partidas seleccionadas")
                expect(row(pending["code"]).get_by_text("Pendiente de definir")).to_be_visible()
                picker.get_by_role("button", name="Añadir 2 partidas").click()
                price_input = picker.get_by_role("spinbutton", name="Precio de venta de " + pending["code"])
                expect(price_input).to_have_value("")
                assert page.evaluate("state.draft.lines.length") == 0
                picker.get_by_role("button", name="Volver al catálogo").click()
                expect(picker.get_by_role("status")).to_contain_text("2 partidas seleccionadas")
                picker.get_by_role("button", name="Añadir 2 partidas").click()
                price_input.fill("56")
                picker.get_by_role("button", name="Añadir 2 partidas").click()
                expect(picker).not_to_be_visible()
                lines = page.evaluate("state.draft.lines")
                assert [(l["code"],l["unit"],l["price"],l["desc"]) for l in lines] == [
                    (first["code"], first["unit"], first["price"]+1, revised),
                    (pending["code"], pending["unit"], 56, pending.get("desc", "")),
                ]
                assert page.evaluate("(c)=>state.catalog.find(i=>i.code===c).price", pending["code"]) == pending["price"]
                picker_button.click()
                expect_initial_picker()
                finder.fill(first["code"])
                open_chapter(first["cat"])
                expect(row(first["code"]).get_by_text("Ya añadida")).to_be_visible()
                expect(row(first["code"]).get_by_role("checkbox")).to_have_count(0)
            else:
                finder.fill("Descripción breve persistida" if width==320 else first["code"])
                open_chapter(first["cat"])
                row(first["code"]).get_by_role("button", name="Detalle", exact=True).click()
                expect(picker.locator("[data-picker-detail]").get_by_text("Descripción breve", exact=True)).to_be_visible()
                row(first["code"]).get_by_role("checkbox").check()
                expect(picker.get_by_role("button", name="Añadir 1 partida")).to_be_enabled()
            page.keyboard.press("Escape")
            expect(picker).not_to_be_visible()
            expect(picker_button).to_be_focused()
            assert page.evaluate("state.draft.lines.length") == (2 if width==1440 else 0)
            if width in (1440,390):
                page.evaluate("""()=>{
                    state.draft=null;state.qView=null;
                    Object.assign(state,{catQ:'sin coincidencias',catPickFamily:'otro capítulo',catPickType:'otro tipo',catPickView:'extras'});
                    ModernoPageBreadcrumbs.openGenerator('facturas');
                }""")
                picker_button.click()
                expect_initial_picker()
                expect(picker.get_by_text("Selecciona las partidas que quieres incorporar a la factura.")).to_be_visible()
                open_chapter(first["cat"])
                row(first["code"]).get_by_role("checkbox").check()
                picker.get_by_role("button", name="Añadir 1 partida").click()
                expect(picker).not_to_be_visible()
                assert page.evaluate("state.draft.kind==='factura'&&state.draft.lines.length===1")
            page.evaluate("state.draft=null;state.qView=null;go('catalogo')")

            page.evaluate("document.body.classList.add('dark')")
            expect(catalog).to_have_class(re.compile(r"\bdark\b"))
            check_toolbar()
            assert page.evaluate("JSON.stringify(state.quotes)===oldQuote")
            assert not writes and not errors, (writes, errors)
            print(f"{width} px: catálogo, capítulos, detalle y modo oscuro correctos", flush=True)
            page.close()
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=5)
