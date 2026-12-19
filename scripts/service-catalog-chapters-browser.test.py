"""Edit and use the new service chapters against an isolated, disconnected app."""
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


REPO = Path(__file__).resolve().parents[1]
INTERIORS = "30.001"
ARCHITECTURE = "31.001"
SHARED = "29.005"
SELLING_PRICE = 95.75
INTERNAL_COST = 36.25
TEMPORARY_PRICE = 185.50


def load_template():
    path = os.environ.get("CATALOG_TEST_TEMPLATE")
    if path:
        return json.loads(Path(path).read_text())
    examples = [
        (SHARED, "29 Honorarios, gestión y costes indirectos", "Replanteo y toma de datos", "ud"),
        (INTERIORS, "30 Interiorismo", "Consulta de interiorismo", "h"),
        (ARCHITECTURE, "31 Arquitectura", "Consulta de arquitectura", "h"),
    ]
    items = [
        {"id": -index, "code": code, "cat": chapter, "chapterCode": code[:2], "chapterOrder": int(code[:2]),
         "name": name, "unit": unit, "tipo": "Servicio", "itemType": "Servicio", "desc": "Alcance ficticio",
         "price": None, "priceStatus": "revisar", "cost": None, "brand": "both"}
        for index, (code, chapter, name, unit) in enumerate(examples, 1)
    ]
    return {"items": items, "catalogSeed": {"sharedChapters": {str(items[0]["id"]): ["30 Interiorismo"]}}}


def open_catalog(page):
    office = page.get_by_role("navigation", name="Menú principal").get_by_role("button", name="Oficina", exact=True)
    if office.get_attribute("aria-expanded") == "false":
        office.click()
    page.get_by_role("button", name="Servicios", exact=True).click()
    catalog = page.locator("[data-service-catalog]")
    expect(catalog.get_by_text("Catálogo de Servicios", exact=True)).to_be_visible()
    return catalog


def item_in_chapter(page, table, item, *, chapter_name=None):
    chapter = table.get_by_role("row").filter(has=page.get_by_text(chapter_name or item["cat"], exact=True))
    toggle = chapter.get_by_role("button").and_(chapter.locator("[aria-expanded]"))
    if toggle.get_attribute("aria-expanded") == "false":
        toggle.click()
    row = table.get_by_role("row").filter(has=page.get_by_text(item["code"], exact=True))
    expect(row.get_by_text(item["name"], exact=True)).to_be_visible()
    return row


def edit_service(page, catalog, item):
    catalog.get_by_role("searchbox", name="Buscar en el catálogo").fill(item["code"])
    row = item_in_chapter(page, catalog, item)
    row.get_by_role("button", name=f"Acciones de {item['code']}").click()
    catalog.get_by_role("menuitem", name="Editar partida").click()
    sheet = catalog.get_by_role("dialog", name="Editar partida", exact=True)
    expect(sheet).to_have_attribute("data-side", "right")
    return sheet


def check_shared_chapter(page, catalog, item):
    catalog.get_by_role("button", name="Filtros", exact=False).first.click()
    filters = catalog.locator('[data-slot="filters-advanced"]')
    chapter_filter = filters.locator('[data-slot="filter-row"]').first
    expect(chapter_filter.locator('[data-slot="filter-static-field"]')).to_have_text("Capítulo")
    chapter_filter.get_by_role("button", name="Seleccionar…", exact=True).click()
    page.get_by_text("30 Interiorismo", exact=True).last.click()
    page.keyboard.press("Escape")
    page.keyboard.press("Escape")
    catalog.get_by_role("searchbox", name="Buscar en el catálogo").fill(SHARED)
    item_in_chapter(page, catalog, item, chapter_name="30 Interiorismo")


def add_services_to_document(page, items, *, invoice):
    view = "facturas" if invoice else "presupuestos"
    page.evaluate("view=>go(view)", view)
    action = "Nueva factura" if invoice else "Nuevo presupuesto"
    page.locator("#page-route-bar").get_by_role("button", name=action, exact=True).click()
    editor = page.locator("[data-document-editor]")
    expect(editor.get_by_role("heading", name=action, exact=True)).to_be_visible()
    customer = editor.get_by_role("combobox", name="Cliente o proveedor" if invoice else "Cliente", exact=True)
    customer.fill("Cliente ficticio")
    page.get_by_role("option", name=re.compile(r"^Cliente ficticio")).click()

    catalog_before = page.evaluate("JSON.stringify(state.catalog)")
    editor.get_by_role("button", name="Catálogo", exact=True).click()
    picker = page.get_by_role("dialog", name="Añadir del catálogo", exact=True)
    search = picker.get_by_role("searchbox", name="Buscar en el catálogo")
    expect(search).to_have_value("")
    for item in items:
        search.fill(item["code"])
        item_in_chapter(page, picker, item).get_by_role("checkbox").check()
    add = picker.get_by_role("button", name="Añadir 2 partidas", exact=True)
    add.click()

    architecture_price = page.evaluate("code=>ModernoCatalog.saleOf(state.catalog.find(item=>item.code===code))", ARCHITECTURE)
    if architecture_price is None:
        picker.get_by_role("spinbutton", name=f"Precio de venta de {ARCHITECTURE}").fill(str(TEMPORARY_PRICE))
        add.click()
        architecture_price = TEMPORARY_PRICE
    expect(picker).to_have_count(0)
    expected_prices = [SELLING_PRICE, architecture_price]
    draft = page.evaluate("state.draft")
    assert draft["kind"] == ("factura" if invoice else "presupuesto")
    assert len(draft["lines"]) == len(items)
    for line, item, price in zip(draft["lines"], items, expected_prices):
        assert (line["catId"], line["code"], line["cap"], line["unit"], line["qty"], line["price"]) == (
            item["id"], item["code"], item["cat"], item["unit"], 1, price,
        ), line
        expect(editor.get_by_role("button", name=item["name"], exact=True)).to_be_visible()
    assert draft["lines"][0]["cost"] == INTERNAL_COST
    assert page.evaluate("JSON.stringify(state.catalog)") == catalog_before

    editor.get_by_role("button", name="Guardar", exact=True).click()
    expect(editor).to_have_count(0)
    saved = page.evaluate("invoice=>(invoice ? state.invoices : state.quotes).at(-1)", invoice)
    assert saved["lines"] == draft["lines"] and saved["client"] == "Cliente ficticio"
    assert abs(saved["sub"] - sum(expected_prices)) < .001, saved


def main():
    template = load_template()
    by_code = {item["code"]: item for item in template["items"]}
    interior = by_code[INTERIORS]
    architecture = by_code[ARCHITECTURE]
    assert (interior["name"], interior["chapterCode"], interior["unit"]) == ("Consulta de interiorismo", "30", "h")
    assert (architecture["name"], architecture["chapterCode"], architecture["unit"]) == ("Consulta de arquitectura", "31", "h")
    assert by_code[SHARED]["chapterCode"] == "29"
    tree = ast.parse((REPO / "scripts/shopping-loading-browser.test.py").read_text())
    session_fixture = next(ast.literal_eval(node.value) for node in tree.body if isinstance(node, ast.Assign)
        and any(isinstance(target, ast.Name) and target.id == "fixture_setup" for target in node.targets))

    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    origin = f"http://127.0.0.1:{port}"
    server = subprocess.Popen(["node", "scripts/dev-server.mjs"], cwd=REPO,
        env=dict(os.environ, PORT=str(port), SUPABASE_URL="https://service-chapters-fixture.supabase.co",
                 SUPABASE_ANON_KEY="sb_publishable_isolated_service_chapters_fixture_only_01"),
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        for _ in range(100):
            try:
                with opener.open(origin, timeout=1) as response:
                    assert "moderno_pruebas_service-chapters-fixture" in response.read().decode()
                break
            except OSError:
                time.sleep(.05)
        else:
            raise AssertionError("El servidor aislado no está disponible")

        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(executable_path=shutil.which("chromium"), args=["--no-sandbox"])
            page = browser.new_page(viewport={"width": 1440, "height": 900}, locale="es-ES")
            page.set_default_timeout(12000)
            errors, writes = [], []
            page.on("pageerror", lambda error: errors.append(str(error)))

            def route(request):
                if request.request.method not in ("GET", "HEAD"):
                    writes.append(request.request.method)
                    request.abort()
                elif not request.request.url.startswith(origin + "/"):
                    request.abort()
                else:
                    request.continue_()

            page.route("**/*", route)
            page.goto(origin, wait_until="domcontentloaded")
            page.wait_for_function("!!window.ModernoProfileComponent?.mountServiceCatalog")
            page.evaluate(session_fixture)
            page.evaluate("""template=>{
                state.catalog=template.items.map(item=>({...item,brand:item.brand??'both'}));
                state.catalogSeed=template.catalogSeed;
                state.brandFilter=state.projects[0].brand;
                state.account.country='España';state.account.currency='EUR';state.account.vat=21;state.account.taxName='IVA';
                state.emitter.name='Estudio ficticio';go('home');
            }""", template)
            catalog = open_catalog(page)
            chapters = len({item["cat"] for item in template["items"]})
            count = len(template["items"])
            expect(catalog.get_by_text(f"{chapters} capítulos · {count} de {count} partidas", exact=True)).to_be_visible()
            check_shared_chapter(page, catalog, by_code[SHARED])
            sheet = edit_service(page, catalog, interior)
            sheet.get_by_label("Precio unitario", exact=True).fill(str(SELLING_PRICE))
            sheet.get_by_label("Coste interno", exact=True).fill(str(INTERNAL_COST))
            sheet.get_by_role("button", name="Guardar partida", exact=True).click()
            expect(sheet).to_have_count(0)
            page.wait_for_function("""async ({code,price,cost})=>{
                const raw=await ModernoPendingArchive.resolve(localStorage,LS_KEY,pendingArchiveStore());
                const item=JSON.parse(raw)?.state?.catalog?.find(item=>item.code===code);
                return item?.price===price&&item.cost===cost;
            }""", arg={"code": INTERIORS, "price": SELLING_PRICE, "cost": INTERNAL_COST}, polling=100)

            page.reload(wait_until="domcontentloaded")
            page.wait_for_function("() => _resumed && !_localResumePending")
            assert page.evaluate("sb===null")
            restored = page.evaluate("code=>state.catalog.find(item=>item.code===code)", INTERIORS)
            assert (restored["id"], restored["price"], restored["cost"]) == (interior["id"], SELLING_PRICE, INTERNAL_COST)
            page.evaluate("_accessRole='admin';_accessLoading=false;applySessionUI();showLogin(false);go('home')")
            sheet = edit_service(page, open_catalog(page), interior)
            expect(sheet.get_by_label("Precio unitario", exact=True)).to_have_value(str(SELLING_PRICE))
            expect(sheet.get_by_label("Coste interno", exact=True)).to_have_value(str(INTERNAL_COST))
            sheet.get_by_role("button", name="Cancelar", exact=True).click()
            expect(sheet).to_have_count(0)

            add_services_to_document(page, [restored, architecture], invoice=False)
            add_services_to_document(page, [restored, architecture], invoice=True)
            assert not writes and not errors, (writes, errors)
            print("PASS: capítulos 30/31, filtro de 29.005, coste y precio tras F5, presupuesto y factura ficticios", flush=True)
            browser.close()
    finally:
        server.terminate()
        server.wait(timeout=5)


if __name__ == "__main__":
    main()
