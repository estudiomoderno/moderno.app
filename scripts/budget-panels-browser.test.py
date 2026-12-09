"""One fictional budget through the real selectors, saved lines and split PDFs."""
import ast
import os
from pathlib import Path
import re
import shutil
import socket
import subprocess
import tempfile
import time
import urllib.request

from playwright.sync_api import expect, sync_playwright


test_repo = Path(__file__).resolve().parents[1]
repo = Path(os.environ.get("MODERNO_QUOTE_TEST_REPO", test_repo))
fixture = ast.parse((test_repo / "scripts/shopping-loading-browser.test.py").read_text())
fixture_setup = next(
    ast.literal_eval(node.value)
    for node in fixture.body
    if isinstance(node, ast.Assign)
    and any(isinstance(target, ast.Name) and target.id == "fixture_setup" for target in node.targets)
)
reference = "PS-0020"
manual = "Replanteo manual ficticio"
service = "Servicio sin imagen ficticio"
products = ("Silla de prueba", "Estante de prueba")
contractors = ("Colaborador ficticio Alba", "Colaborador ficticio Bruno")

budget_setup = """() => {
  const project = state.projects[0], brand = project.brand;
  ESTUDIO_ID = 'budget-panel-fixture';
  state.clients.push(
    {name:'Colaborador ficticio Alba', type:'Contratista', brand},
    {name:'Colaborador ficticio Bruno', type:'Contratista', brand},
  );
  state.emitter.name = 'Estudio ficticio';
  state.account.country = 'España';
  state.account.currency = 'EUR';
  state.account.vat = 21;
  state.account.taxName = 'IVA';
  state.brandFilter = brand;
  state.irpf = false;
  state.catalog = [{
    id:401, code:'SERV-FICT-401', name:'Servicio sin imagen ficticio',
    tipo:'Servicio', cat:'Dirección de obra', desc:'Preparación de una visita de prueba',
    unit:'h', price:40, cost:null, brand:'both',
  }];
  project.rooms[0].sections[0].items = [
    {id:'ficha-a', name:'Silla de prueba', sku:'FICT-001', qty:2, unit:'ud', price:121, cost:60, material:'Roble'},
  ];
  project.rooms[1].sections[0].items = [
    {id:'ficha-b', name:'Estante de prueba', sku:'FICT-002', qty:1, unit:'ud', price:60.5, material:'Acero'},
  ];
  project.rooms.slice(2).forEach(room => { room.sections[0].items = []; });
  state.quotes = [{
    ref:'PS-0020', brand, client:project.client, clientIdx:0, projectId:project.id,
    lines:[], sub:0, total:0, iva:{on:true,pct:21}, irpf:{on:false,pct:0}, disc:{on:false,pct:0},
    date:'2026-12-09', validUntil:'2027-01-05', status:'pend',
  }];
  state.quoteCounter = 20;
  state.qView = state.fView = state.draft = null;
  window.fixturePrints = [];
  window.print = () => { window.fixturePrints.push(document.title); };
  go('presupuestos');
}"""


def parse_pdf(page, output):
    page.pdf(path=output, format="A4", print_background=True)
    assert output.read_bytes().startswith(b"%PDF")
    return subprocess.check_output(["pdftotext", "-layout", str(output), "-"], text=True)


def exercise(page, width, directory):
    def edit_budget():
        page.get_by_role("button", name=f"Opciones de {reference}", exact=True).click()
        page.get_by_role("menuitem", name="Editar el presupuesto", exact=True).click()
        expect(editor.get_by_role("heading", name=f"Editando {reference}")).to_be_visible()

    def panel(title):
        dialog = page.get_by_role("dialog", name=title, exact=True)
        expect(dialog).to_be_visible()
        geometries = dialog.bounding_box()
        assert geometries and geometries["x"] >= -1
        assert geometries["x"] + geometries["width"] <= width + 1
        return dialog

    assert page.evaluate("navigator.language") == "en-US"
    editor = page.locator(".finance-document-editor")
    edit_budget()
    expect(editor.get_by_role("button", name="Fecha de emisión", exact=True)).to_contain_text("09/12/2026")
    expect(editor.get_by_role("button", name="Válido hasta", exact=True)).to_contain_text("05/01/2027")

    editor.get_by_role("button", name="Añadir línea", exact=True).click()
    line = panel("Nueva línea")
    line.get_by_label("Concepto", exact=True).fill(manual)
    line.get_by_label("Precio unitario", exact=True).fill("50")
    line.get_by_label("Coste interno", exact=True).fill("20")
    line.get_by_label("Proveedor o constructor", exact=True).fill(contractors[0])
    page.get_by_role("option", name=contractors[0], exact=True).click()
    line.get_by_role("button", name="Añadir línea", exact=True).click()
    expect(line).not_to_be_visible()

    editor.get_by_role("button", name="Biblioteca", exact=True).click()
    library = panel("Añadir desde biblioteca")
    library.get_by_role("searchbox", name="Buscar por nombre o referencia").fill("SERV-FICT-401")
    library.get_by_role("checkbox", name=f"Seleccionar {service}").check()
    library.get_by_role("button", name="Añadir 1 partida", exact=True).click()
    expect(library).not_to_be_visible()

    editor.get_by_role("button", name=f"Editar {service}", exact=True).click()
    line = panel("Editar línea")
    line.get_by_label("Proveedor o constructor", exact=True).fill(contractors[1])
    page.get_by_role("option", name=contractors[1], exact=True).click()
    line.get_by_role("button", name="Guardar cambios", exact=True).click()
    expect(line).not_to_be_visible()

    editor.get_by_role("button", name="Fichas del proyecto", exact=True).click()
    fichas = panel("Añadir fichas del proyecto")
    for product in products:
        fichas.get_by_role("checkbox", name=f"Seleccionar {product}").check()
    fichas.get_by_role("combobox", name="IVA de los precios sin criterio registrado (21 %)").click()
    page.get_by_role("option", name="IVA incluido", exact=True).click()
    fichas.get_by_role("button", name="Añadir 2 partidas", exact=True).click()
    expect(fichas).not_to_be_visible()
    totals = editor.locator("[data-document-totals]")
    expect(totals).to_contain_text("IVA (21%)")
    expect(totals).to_contain_text("411,40")

    editor.get_by_role("button", name="Guardar", exact=True).click()
    expect(editor).not_to_be_visible()
    saved = page.evaluate("state.quotes.find(quote => quote.ref === 'PS-0020')")
    assert saved["date"] == "2026-12-09" and saved["validUntil"] == "2027-01-05"
    assert saved["sub"] == 340 and abs(saved["total"] - 411.40) < 0.001
    assert len(saved["lines"]) == 4
    first, second = [line for line in saved["lines"] if (line.get("source") or {}).get("project") == 9001]
    assert (first["source"]["snapshot"]["price"], first["price"], first["qty"]) == (121, 100, 2)
    assert (second["source"]["snapshot"]["price"], second["price"], second["qty"]) == (60.5, 50, 1)
    assert first["source"]["tax"]["mode"] == second["source"]["tax"]["mode"] == "included"
    page.evaluate("""() => {
      Object.assign(state.projects[0].rooms[0].sections[0].items[0], {price:999, material:'Material modificado'});
    }""")
    edit_budget()
    expect(editor.locator("[data-document-totals]")).to_contain_text("411,40")
    expect(editor.get_by_text("FICT-001 · Roble", exact=True)).to_be_visible()
    expect(editor.get_by_text("Material modificado", exact=False)).to_have_count(0)

    editor.get_by_role("button", name="Vista previa", exact=True).click()
    preview = page.locator(".document-pdf-viewer")
    document_text = preview.locator(".pdf-text-layer").first
    expect(document_text).to_contain_text("09/12/2026")
    expect(document_text).to_contain_text("05/01/2027")
    preview.get_by_role("button", name="Acciones PDF").click()
    with page.expect_download() as downloaded:
        page.get_by_role("menuitem", name="Descargar PDF").click()
    quote_pdf = directory / f"presupuesto-{width}.pdf"
    downloaded.value.save_as(quote_pdf)
    assert quote_pdf.read_bytes().startswith(b"%PDF")
    extracted = subprocess.check_output(["pdftotext", "-layout", str(quote_pdf), "-"], text=True)
    assert re.search(r"Fecha de emisión\s*·\s*09/12/2026", extracted)
    assert re.search(r"Válido hasta\s*·\s*05/01/2027", extracted)
    preview.get_by_role("button", name="Cerrar visor PDF").click()

    export_title = "Exportar partes a colaboradores"
    editor.get_by_role("button", name=export_title, exact=True).click()
    exports = panel(export_title)
    expect(exports.get_by_text(contractors[0], exact=True)).to_be_visible()
    expect(exports.get_by_text(contractors[1], exact=True)).to_be_visible()
    pdfs = []
    for index in range(2):
        exports.get_by_role("button", name="Exportar su parte", exact=True).nth(index).click()
        page.wait_for_function("(index) => fixturePrints.length === index + 1", arg=index)
        assert contractors[index] in page.evaluate("(index) => fixturePrints[index]", index)
        pdfs.append(parse_pdf(page, directory / f"part-{width}-{index}.pdf"))
    for index, (current, other) in enumerate(((manual, service), (service, manual))):
        assert contractors[index] in pdfs[index] and contractors[1 - index] not in pdfs[index]
        assert current in pdfs[index] and other not in pdfs[index]
        assert all(product not in pdfs[index] for product in products)
    assert re.search(r"20,00", pdfs[0])
    assert re.search(r"40,00", pdfs[1]) and re.search(rf"{service}\s*\*", pdfs[1])
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")


def main():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    origin = f"http://127.0.0.1:{port}"
    server = subprocess.Popen(
        ["node", "scripts/dev-server.mjs"], cwd=repo, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        env=dict(os.environ, PORT=str(port), SUPABASE_URL="https://budget-panel-fixture.supabase.co",
                 SUPABASE_ANON_KEY="sb_publishable_offline_budget_panel_fixture_only_01"),
    )
    try:
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        for _ in range(100):
            try:
                with opener.open(origin, timeout=1) as response:
                    assert "moderno_pruebas_budget-panel-fixture" in response.read().decode()
                break
            except OSError:
                time.sleep(0.05)
        else:
            raise AssertionError("Isolated development server unavailable")

        with sync_playwright() as playwright, tempfile.TemporaryDirectory() as output:
            browser = playwright.chromium.launch(executable_path=shutil.which("chromium"), args=["--no-sandbox"])
            expect.set_options(timeout=12000)
            for width, height in ((1440, 1000), (820, 900)):
                page = browser.new_page(viewport={"width": width, "height": height}, locale="en-US",
                                        timezone_id="Europe/Madrid", has_touch=width <= 820, reduced_motion="reduce")
                page.set_default_timeout(12000)
                errors, writes = [], []
                page.on("pageerror", lambda error: errors.append(str(error)))

                def route(request_route):
                    request = request_route.request
                    if request.method not in ("GET", "HEAD"):
                        writes.append(request.method)
                        request_route.abort()
                    elif not request.url.startswith(origin + "/"):
                        request_route.abort()
                    else:
                        request_route.continue_()

                page.route("**/*", route)
                page.goto(origin, wait_until="networkidle")
                page.evaluate(fixture_setup)
                page.evaluate(budget_setup)
                exercise(page, width, Path(output))
                assert not writes, writes
                assert not errors, errors
                print(f"{width}: presupuesto, dos fichas, IVA, fechas y dos partes independientes verificados", flush=True)
                page.close()
            browser.close()
    finally:
        server.terminate()
        server.wait(timeout=5)


if __name__ == "__main__":
    main()
