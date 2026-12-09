"""ReUI quote dates, local persistence and the downloaded PDF with fictional records."""
import ast
import os
import re
import shutil
import socket
import subprocess
import tempfile
import time
import urllib.request
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


repo = Path(__file__).resolve().parents[1]


def fixture(filename, variable):
    return next(
        ast.literal_eval(node.value)
        for node in ast.parse((repo / "scripts" / filename).read_text()).body
        if isinstance(node, ast.Assign)
        and any(isinstance(target, ast.Name) and target.id == variable for target in node.targets)
    )


session_fixture = fixture("shopping-loading-browser.test.py", "fixture_setup")
document_fixture = fixture("document-editor-browser.test.py", "document_setup")
expect.set_options(timeout=15000)

with socket.socket() as sock:
    sock.bind(("127.0.0.1", 0))
    port = sock.getsockname()[1]
origin = f"http://127.0.0.1:{port}"
server = subprocess.Popen(
    ["node", "scripts/dev-server.mjs"], cwd=repo, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    env=dict(os.environ, PORT=str(port), SUPABASE_URL="https://budget-date-fixture.supabase.co",
             SUPABASE_ANON_KEY="sb_publishable_offline_fixture_only_no_credentials_49"),
)

try:
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    for _ in range(100):
        try:
            with opener.open(origin, timeout=1) as response:
                assert "moderno_pruebas_budget-date-fixture" in response.read().decode()
            break
        except OSError:
            time.sleep(.05)
    else:
        raise AssertionError("Isolated server unavailable")

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(
            executable_path=os.getenv("MODERNO_PDF_TEST_EXECUTABLE") or shutil.which("chromium"),
            args=["--no-sandbox"],
        )
        for width, zone in ((1440, "America/Los_Angeles"), (390, "Pacific/Kiritimati")):
            page = browser.new_page(viewport={"width": width, "height": 900}, locale="en-US", timezone_id=zone,
                                    reduced_motion="reduce", has_touch=width < 400, is_mobile=width < 400)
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
            page.evaluate(session_fixture)
            page.evaluate(document_fixture)
            page.evaluate("""() => {
              const quote=state.quotes[0];
              quote.lines=[{name:"Partida ficticia",qty:1,price:200,desc:"Muestra sin datos reales"}];
              quote.status="pend";quote.validUntil="";
              const totals=documentAmounts(quote);quote.total=totals.total;quote.sub=totals.sub;
              render();
            }""")
            assert page.evaluate("navigator.language === 'en-US' && APP_LANG === 'es'")

            def edit():
                page.get_by_role("button", name="Opciones de PS-0020", exact=True).click()
                page.get_by_role("menuitem", name="Editar el presupuesto", exact=True).click()

            editor = page.locator(".finance-document-editor")
            issuance = editor.get_by_role("button", name="Fecha de emisión", exact=True)
            expiry = editor.get_by_role("button", name="Válido hasta", exact=True)
            popup = editor.locator("[data-slot=popover-content]")
            apply = popup.get_by_role("button", name="Aplicar", exact=True)
            save = editor.get_by_role("button", name="Guardar", exact=True)
            preview = page.locator(".document-pdf-viewer")
            text_layer = preview.locator(".pdf-text-layer").first
            preview_action = editor.get_by_role("button", name="Vista previa", exact=True)

            edit()
            expect(issuance).to_have_text("09/11/2026")
            expect(expiry).to_have_text("Elegir fecha")
            issuance.click()
            date_input = popup.get_by_role("textbox", name="Fecha de emisión (DD/MM/AAAA)")
            expect(date_input).to_have_value("09/11/2026")
            expect(popup.locator(".rdp-weekday").first).to_have_text("Lu")
            expect(popup.locator(".rdp-weekday").first).to_have_attribute("aria-label", "lunes")
            assert popup.bounding_box()["width"] <= width
            date_input.fill("31/02/2026")
            expect(popup.get_by_role("alert")).to_contain_text("fecha válida")
            expect(apply).to_be_disabled()
            date_input.fill("12/09/26")
            expect(apply).to_be_disabled()
            popup.get_by_role("button", name="Cancelar", exact=True).click()
            expect(issuance).to_have_text("09/11/2026")

            issuance.click()
            popup.get_by_role("button", name="Borrar fecha").click()
            expect(apply).to_be_disabled()
            date_input.fill("08/12/2026")
            expect(popup.get_by_text("diciembre 2026", exact=True)).to_be_visible()
            popup.get_by_role("button", name=re.compile(r"\b9 de diciembre de 2026")).click()
            expect(date_input).to_have_value("09/12/2026")
            apply.click()
            expect(issuance).to_have_text("09/12/2026")
            expect(expiry).to_have_text("Elegir fecha")

            expiry.click()
            date_input = popup.get_by_role("textbox", name="Válido hasta (DD/MM/AAAA)")
            expect(popup.get_by_role("button", name=re.compile(r"\b8 de diciembre de 2026"))).to_be_disabled()
            date_input.fill("08/12/2026")
            expect(popup.get_by_role("alert")).to_contain_text("igual o posterior")
            expect(apply).to_be_disabled()
            date_input.fill("05/01/2027")
            expect(popup.get_by_text("enero 2027", exact=True)).to_be_visible()
            apply.click()
            expect(expiry).to_have_text("05/01/2027")
            assert page.evaluate("[state.draft.date, state.draft.validUntil]") == ["2026-12-09", "2027-01-05"]

            issuance.click()
            popup.get_by_role("textbox").fill("06/01/2027")
            apply.click()
            expect(editor.get_by_role("alert")).to_contain_text("igual o posterior")
            save.click()
            expect(editor).to_be_visible()
            assert page.evaluate("state.quotes[0].date") == "2026-11-09"
            issuance.click()
            popup.get_by_role("textbox").fill("09/12/2026")
            apply.click()
            expect(editor.get_by_role("alert")).to_have_count(0)

            preview_action.click()
            expect(text_layer).to_contain_text("09/12/2026")
            expect(text_layer).to_contain_text("05/01/2027")
            if width == 1440:
                preview.get_by_role("button", name="Acciones PDF").click()
                with page.expect_download() as downloaded:
                    page.get_by_role("menuitem", name="Descargar PDF").click()
                with tempfile.TemporaryDirectory() as temporary:
                    pdf = Path(temporary) / "presupuesto.pdf"
                    downloaded.value.save_as(pdf)
                    extracted = subprocess.check_output(["pdftotext", "-layout", str(pdf), "-"], text=True)
                assert re.search(r"Fecha de emisión\s*·\s*09/12/2026", extracted)
                assert re.search(r"Válido hasta\s*·\s*05/01/2027", extracted)
            preview.get_by_role("button", name="Cerrar visor PDF").click()
            save.click()
            expect(editor).to_have_count(0)
            assert page.evaluate("[state.quotes[0].date, state.quotes[0].validUntil]") == ["2026-12-09", "2027-01-05"]

            edit()
            expect(issuance).to_have_text("09/12/2026")
            expect(expiry).to_have_text("05/01/2027")
            expiry.click()
            popup.get_by_role("button", name="Borrar fecha").click()
            apply.click()
            expect(expiry).to_have_text("Elegir fecha")
            preview_action.click()
            expect(text_layer).to_contain_text("09/12/2026")
            expect(text_layer).not_to_contain_text("Válido hasta")
            preview.get_by_role("button", name="Cerrar visor PDF").click()
            save.click()
            expect(editor).to_have_count(0)
            page.wait_for_function("""() => {
              const quote=JSON.parse(localStorage.getItem(LS_KEY))?.state?.quotes?.[0];
              return quote?.date === "2026-12-09" && quote.validUntil === "";
            }""")
            page.reload(wait_until="networkidle")
            assert page.evaluate("[state.quotes[0].date, state.quotes[0].validUntil]") == ["2026-12-09", ""]
            page.evaluate("""() => {
                const quotes=state.quotes, clients=state.clients;
                (""" + session_fixture + """)();
                state.quotes=quotes;state.clients=clients;go("presupuestos");
            }""")
            edit()
            expect(issuance).to_have_text("09/12/2026")
            expect(expiry).to_have_text("Elegir fecha")
            assert not writes, writes
            assert not errors, errors
            print(f"{width} {zone} PASS: Spanish calendar, manual validation, date-only save/reload and PDF", flush=True)
            page.close()
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=5)
