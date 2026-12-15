"""Exercise the shared line editor from invoices and budgets with fictional documents."""
import argparse
import ast
import os
import shutil
import socket
import subprocess
import tempfile
import time
import urllib.request
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


TEST_REPO = Path(__file__).resolve().parents[1]
TEST_SUPABASE = "chsilowzrtumbcofspwv.supabase.co"
INVOICE = "FC-0042"
BUDGET = "PS-0020"
EXISTING = "Instalación ficticia inicial"
MANUAL = "Replanteo ficticio añadido"
REVISED = "Instalación ficticia revisada"
LIBRARY = "Servicio ficticio copiado a Biblioteca"
SUPPLIER = "Industrial privado ficticio"


def session_fixture():
    tree = ast.parse((TEST_REPO / "scripts/shopping-loading-browser.test.py").read_text())
    return next(ast.literal_eval(node.value) for node in tree.body if isinstance(node, ast.Assign)
                and any(isinstance(target, ast.Name) and target.id == "fixture_setup" for target in node.targets))


DOCUMENTS = """() => {
  const project = state.projects[0], brand = project.brand;
  state.brandFilter = brand;
  state.account.country = 'España';
  state.account.currency = 'EUR';
  state.account.vat = 21;
  state.account.taxName = 'IVA';
  state.emitter.name = 'Estudio ficticio';
  state.irpf = false;
  state.clients.push({name:'Industrial privado ficticio', type:'Contratista', brand});
  const base = {
    brand, client:project.client, clientIdx:0, projectId:project.id,
    lines:[{name:'Instalación ficticia inicial', cap:'Instalaciones', qty:2, unit:'ud', price:50, cost:11}],
    sub:100, total:121, iva:{on:true,pct:21}, irpf:{on:false,pct:0}, disc:{on:false,pct:0},
    date:'2026-12-09', validUntil:'2027-01-05', due:'2027-01-05', status:'pend',
  };
  state.quotes = [{...structuredClone(base), ref:'PS-0020'}];
  state.invoices = [{...structuredClone(base), ref:'FC-0042'}];
  state.entries = [{id:7042, brand, pid:project.id, kind:'in', amount:121, base:100, iva:21, status:'pend',
    date:'09/12/2026', due:'05/01/2027', concept:'Factura FC-0042 · Cliente ficticio', link:'FC-0042'}];
  state.quoteCounter = 20;
  state.invCounter = 42;
  state.qView = state.fView = state.draft = null;
  go('facturas');
}"""


def open_document(page, invoice):
    ref = INVOICE if invoice else BUDGET
    page.get_by_role("tab", name="Ventas" if invoice else "Presupuestos", exact=True).click()
    page.get_by_role("button", name=f"Opciones de {ref}", exact=True).click()
    page.get_by_role("menuitem", name="Editar" if invoice else "Editar el presupuesto", exact=True).click()
    editor = page.locator(".finance-document-editor")
    expect(editor.get_by_role("heading", name=f"Editando {ref}", exact=True)).to_be_visible()
    return editor


def leave_document(editor, invoice):
    editor.get_by_role("button", name="Volver a Facturas" if invoice else "Volver a Presupuestos", exact=True).click()
    expect(editor).to_have_count(0)


def draft_lines(page):
    return page.evaluate("state.draft.lines")


def closed_panel(page, panel):
    expect(panel).to_have_count(0)
    expect(page.locator("[data-document-line-editor]")).to_have_count(0)
    expect(page.locator("#overlay.open")).to_have_count(0)


def open_panel(page, trigger, title):
    trigger.click()
    panel = page.get_by_role("dialog", name=title, exact=True)
    expect(panel).to_be_visible()
    expect(panel).to_have_attribute("data-side", "right")
    expect(page.locator("[data-document-line-editor] [data-slot=sheet-content]")).to_have_count(1)
    expect(page.locator("#overlay.open")).to_have_count(0)
    viewport = page.viewport_size
    panel.evaluate("node=>Promise.all(node.getAnimations().map(animation=>animation.finished.catch(()=>{})))")
    geometry = panel.bounding_box()
    assert geometry and geometry["x"] > 0 and geometry["x"] >= viewport["width"] / 3, geometry
    assert -1 <= geometry["y"] and geometry["y"] + geometry["height"] <= viewport["height"] + 1, geometry
    assert geometry["x"] + geometry["width"] <= viewport["width"] + 1, geometry
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
    return panel


def assert_private_pdf(page, editor, directory, invoice):
    editor.get_by_role("button", name="Vista previa", exact=True).click()
    preview = page.locator(".document-pdf-viewer")
    document_text = preview.locator(".pdf-text-layer").first
    expect(document_text).to_contain_text(REVISED)
    expect(document_text).to_contain_text(MANUAL)
    expect(document_text).not_to_contain_text(SUPPLIER)
    expect(document_text).not_to_contain_text("17,43")
    preview.get_by_role("button", name="Acciones PDF", exact=True).click()
    with page.expect_download() as downloaded:
        page.get_by_role("menuitem", name="Descargar PDF", exact=True).click()
    path = directory / ("factura.pdf" if invoice else "presupuesto.pdf")
    downloaded.value.save_as(path)
    assert path.read_bytes().startswith(b"%PDF")
    body = subprocess.check_output(["pdftotext", "-layout", str(path), "-"], text=True)
    assert all(value in body for value in (REVISED, MANUAL, "383,57")), body
    assert all(value not in body for value in (SUPPLIER, "17,43", "69,72", LIBRARY)), body
    preview.get_by_role("button", name="Cerrar visor PDF", exact=True).click()


def exercise(page, invoice, captures, temporary):
    label = "factura" if invoice else "presupuesto"
    editor = open_document(page, invoice)
    draft_original = draft_lines(page)
    totals = editor.locator("[data-document-totals]")
    expect(totals).to_contain_text("121,00")
    add_line = editor.get_by_role("button", name="Añadir línea", exact=True)
    line = open_panel(page, add_line, "Nueva línea")
    expect(line.get_by_text(f"Factura {INVOICE}" if invoice else f"Presupuesto {BUDGET}", exact=True)).to_be_visible()
    assert draft_lines(page) == draft_original
    expect(line.get_by_role("button", name="Quitar", exact=True)).to_have_count(0)
    line.get_by_label("Concepto", exact=True).fill("Línea ficticia descartada")
    line.get_by_label("Precio unitario", exact=True).fill("325")
    line.get_by_role("button", name="Cancelar", exact=True).click()
    closed_panel(page, line)
    expect(add_line).to_be_focused()
    assert draft_lines(page) == draft_original
    expect(totals).to_contain_text("121,00")

    if invoice:
        for dismiss in ("Cerrar panel", "Escape"):
            line = open_panel(page, add_line, "Nueva línea")
            concept = line.get_by_label("Concepto", exact=True)
            concept.fill("Línea ficticia descartada")
            if dismiss == "Escape":
                concept.press("Escape")
            else:
                line.get_by_role("button", name=dismiss, exact=True).click()
            closed_panel(page, line)
            expect(add_line).to_be_focused()
            assert draft_lines(page) == draft_original

        line = open_panel(page, add_line, "Nueva línea")
        line.get_by_label("Concepto", exact=True).fill(LIBRARY)
        line.get_by_label("Precio unitario", exact=True).fill("90")
        line.get_by_label("Coste interno", exact=True).fill("20")
        library_action = line.get_by_role("button", name="Guardar en biblioteca", exact=True)
        library_action.click()
        page.wait_for_function("name => state.library.filter(item => item.name === name).length === 1", arg=LIBRARY)
        expect(library_action).to_be_disabled()
        assert draft_lines(page) == draft_original
        line.get_by_role("button", name="Cancelar", exact=True).click()
        closed_panel(page, line)
        assert draft_lines(page) == draft_original

    line = open_panel(page, add_line, "Nueva línea")
    line.get_by_label("Concepto", exact=True).fill(MANUAL)
    line.get_by_label("Capítulo", exact=True).fill("Instalaciones")
    line.get_by_label("Detalle (opcional)", exact=True).fill("Montaje de prueba")
    line.get_by_label("Cantidad", exact=True).fill("2,5")
    line.get_by_label("Precio unitario", exact=True).fill("64")
    line.get_by_label("Coste interno", exact=True).fill("13")
    expect(line.get_by_text("Información interna", exact=True)).to_be_visible()
    expect(line.get_by_label("Importe de la línea", exact=True)).to_contain_text("160,00")
    if captures and invoice:
        expect(page.locator("[data-sonner-toast]")).to_have_count(0)
        page.screenshot(path=captures / f"factura-nueva-linea-{page.viewport_size['width']}.png", animations="disabled")
    line.get_by_role("button", name="Añadir línea", exact=True).click()
    closed_panel(page, line)
    after_add = draft_lines(page)
    assert len(after_add) == 2 and after_add[0] == draft_original[0]
    assert [after_add[1][key] for key in ("name", "qty", "price", "cost", "desc")] == [MANUAL, 2.5, 64, 13, "Montaje de prueba"]
    expect(editor.get_by_role("button", name=MANUAL, exact=True)).to_be_visible()

    edit_line = editor.get_by_role("button", name=f"Editar {EXISTING}", exact=True)
    edit_concept = editor.get_by_role("button", name=EXISTING, exact=True) if invoice else edit_line
    line = open_panel(page, edit_concept, "Editar línea")
    expect(line.get_by_label("Concepto", exact=True)).to_have_value(EXISTING)
    expect(line.get_by_role("button", name="Quitar", exact=True)).to_be_visible()
    line.get_by_label("Concepto", exact=True).fill("Cambio ficticio descartado")
    line.get_by_role("button", name="Cancelar", exact=True).click()
    closed_panel(page, line)
    expect(edit_concept).to_be_focused()
    assert draft_lines(page) == after_add
    line = open_panel(page, edit_line, "Editar línea")
    line.get_by_label("Concepto", exact=True).fill(REVISED)
    line.get_by_label("Cantidad", exact=True).fill("4")
    line.get_by_label("Precio unitario", exact=True).fill("39,25")
    line.get_by_label("Coste interno", exact=True).fill("17,43")
    line.get_by_label("Proveedor o constructor", exact=True).fill(SUPPLIER)
    page.get_by_role("option", name=SUPPLIER, exact=True).click()
    line.get_by_role("button", name="Guardar cambios", exact=True).click()
    closed_panel(page, line)
    expect(editor.get_by_role("button", name=REVISED, exact=True)).to_have_count(1)
    expect(editor.get_by_role("button", name=EXISTING, exact=True)).to_have_count(0)
    expect(totals).to_contain_text("IVA (21%)")
    expect(totals).to_contain_text("383,57")
    revised = draft_lines(page)
    assert len(revised) == 2 and revised[1] == after_add[1]
    assert [revised[0][key] for key in ("name", "qty", "price", "cost", "provider")] == [REVISED, 4, 39.25, 17.43, SUPPLIER]
    assert_private_pdf(page, editor, temporary, invoice)

    editor.get_by_role("button", name="Guardar", exact=True).click()
    expect(editor).to_have_count(0)
    saved = page.evaluate("invoice => invoice ? state.invoices : state.quotes", invoice)
    assert len(saved) == 1 and saved[0]["lines"] == revised and abs(saved[0]["total"] - 383.57) < .001
    entries = page.evaluate("state.entries.filter(entry=>entry.link==='FC-0042')")
    assert len(entries) == 1 and entries[0]["id"] == 7042 and abs(entries[0]["amount"] - 383.57) < .001
    editor = open_document(page, invoice)
    assert draft_lines(page) == revised
    expect(editor.get_by_role("button", name=REVISED, exact=True)).to_be_visible()
    expect(editor.locator("[data-document-totals]")).to_contain_text("383,57")
    leave_document(editor, invoice)
    print(f"{page.viewport_size['width']} PASS {label}: alta, edición, cancelación, totales, guardar y reabrir, PDF", flush=True)


def inspect_baseline(page, captures):
    editor = open_document(page, True)
    original = draft_lines(page)
    editor.get_by_role("button", name="Añadir línea", exact=True).click()
    overlay = page.locator("#overlay.open")
    expect(overlay.get_by_role("heading", name="Nueva línea", exact=True)).to_be_visible()
    assert len(draft_lines(page)) == len(original) + 1
    if captures:
        page.screenshot(path=captures / f"factura-nueva-linea-antes-{page.viewport_size['width']}.png", animations="disabled")
    overlay.get_by_role("button", name="Cancelar", exact=True).click()
    assert draft_lines(page) == original
    editor.get_by_role("button", name=f"Editar {EXISTING}", exact=True).click()
    expect(overlay.get_by_role("heading", name="Editar línea", exact=True)).to_be_visible()
    overlay.get_by_role("button", name="Cancelar", exact=True).click()
    expect(overlay).to_have_count(0)
    leave_document(editor, True)
    editor = open_document(page, False)
    line = open_panel(page, editor.get_by_role("button", name="Añadir línea", exact=True), "Nueva línea")
    line.get_by_role("button", name="Cancelar", exact=True).click()
    closed_panel(page, line)
    line = open_panel(page, editor.get_by_role("button", name=f"Editar {EXISTING}", exact=True), "Editar línea")
    line.get_by_role("button", name="Cancelar", exact=True).click()
    closed_panel(page, line)
    print(f"{page.viewport_size['width']} BASELINE: Factura usa el diálogo antiguo en ambos accesos; Presupuesto ya usa Sheet 8", flush=True)


def check_local_reload(page):
    page.wait_for_function("""() => {
      const saved = JSON.parse(localStorage.getItem(LS_KEY))?.state;
      return [saved?.invoices, saved?.quotes].every(list => list?.length === 1 && list[0].lines?.length === 2)
        && saved?.library?.filter(item => item.name === 'Servicio ficticio copiado a Biblioteca').length === 1;
    }""")
    page.reload(wait_until="domcontentloaded", timeout=45000)
    assert page.evaluate("[state.invoices[0]?.lines[0].name, state.quotes[0]?.lines[0].name]") == [REVISED, REVISED]
    page.evaluate("""() => {
      const saved = { invoices:state.invoices, quotes:state.quotes, clients:state.clients, entries:state.entries, library:state.library };
      (""" + session_fixture() + """)();
      Object.assign(state, saved);
      go('facturas');
    }""")
    for invoice in (True, False):
        editor = open_document(page, invoice)
        expect(editor.get_by_role("button", name=REVISED, exact=True)).to_be_visible()
        expect(editor.get_by_role("button", name=MANUAL, exact=True)).to_be_visible()
        leave_document(editor, invoice)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--repo", type=Path, default=TEST_REPO)
    parser.add_argument("--captures", type=Path)
    parser.add_argument("--inspect-baseline", action="store_true")
    args = parser.parse_args()
    if args.captures:
        args.captures.mkdir(parents=True, exist_ok=True)
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    origin = f"http://127.0.0.1:{port}"
    server = subprocess.Popen(
        ["node", "scripts/dev-server.mjs"], cwd=args.repo, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        env=dict(os.environ, PORT=str(port), SUPABASE_URL=f"https://{TEST_SUPABASE}",
                 SUPABASE_ANON_KEY="sb_publishable_isolated_document_line_fixture_only_01"),
    )
    try:
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        for _ in range(100):
            try:
                with opener.open(origin, timeout=1) as response:
                    assert f"moderno_pruebas_{TEST_SUPABASE.split('.')[0]}" in response.read().decode()
                break
            except OSError:
                time.sleep(.05)
        else:
            raise AssertionError("Isolated development server unavailable")
        with sync_playwright() as playwright, tempfile.TemporaryDirectory() as output:
            browser = playwright.chromium.launch(executable_path=shutil.which("chromium"), args=["--no-sandbox"])
            expect.set_options(timeout=12000)
            for width, height in ((1440, 900), (820, 1180)):
                tablet = width == 820
                page = browser.new_page(viewport={"width": width, "height": height}, locale="es-ES",
                                        has_touch=tablet, device_scale_factor=2 if tablet else 1,
                                        color_scheme="dark" if tablet else "light", reduced_motion="reduce")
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
                page.goto(origin, wait_until="domcontentloaded", timeout=45000)
                page.evaluate(session_fixture())
                page.evaluate(DOCUMENTS)
                if tablet:
                    page.evaluate("document.body.classList.add('dark')")
                if args.inspect_baseline:
                    inspect_baseline(page, args.captures)
                else:
                    exercise(page, True, args.captures, Path(output))
                    exercise(page, False, args.captures, Path(output))
                    check_local_reload(page)
                    print(f"{width} PASS recarga local, reapertura desde listado y copia independiente en Biblioteca", flush=True)
                assert not writes, writes
                assert not errors, errors
                page.close()
            browser.close()
    finally:
        server.terminate()
        server.wait(timeout=5)


if __name__ == "__main__":
    main()
