"""Exercise the main menu entry against a fixture-only app."""
import ast
import os
from pathlib import Path
import re
import shutil
import socket
import subprocess

from playwright.sync_api import expect, sync_playwright


repo = Path(__file__).resolve().parents[1]
spec = ast.parse((repo / "scripts/shopping-loading-browser.test.py").read_text())
fixture_setup = next(ast.literal_eval(node.value) for node in spec.body
                     if isinstance(node, ast.Assign)
                     and any(isinstance(target, ast.Name) and target.id == "fixture_setup" for target in node.targets))

with socket.socket() as sock:
    sock.bind(("127.0.0.1", 0))
    port = sock.getsockname()[1]
origin = f"http://127.0.0.1:{port}"
route = origin + "/es/pruebas"
server = subprocess.Popen(
    ["node", "scripts/dev-server.mjs"], cwd=repo,
    env=dict(os.environ, PORT=str(port),
             SUPABASE_URL="https://vista-proyecto-fixture.supabase.co",
             SUPABASE_ANON_KEY="sb_publishable_ficticia_solo_para_el_servidor_local_201"),
    stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True,
)
try:
    assert "localhost:" + str(port) in server.stdout.readline()
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=shutil.which("chromium"), args=["--no-sandbox"])
        for width, height in [(1440, 900), (390, 844), (320, 740)]:
            page = browser.new_page(viewport={"width": width, "height": height}, has_touch=width < 700)
            errors = []
            writes = []
            external_preview_requests = []
            page.on("pageerror", lambda error: errors.append(str(error)))

            def filter_request(intercept):
                request = intercept.request
                if request.method not in ("GET", "HEAD"):
                    writes.append(request.url)
                    intercept.abort()
                elif not request.url.startswith(origin + "/"):
                    if "/brand/vista-proyecto/" in request.frame.url:
                        external_preview_requests.append(request.url)
                    intercept.abort()
                else:
                    intercept.continue_()

            page.route("**/*", filter_request)
            page.goto(route, wait_until="networkidle")
            embed = page.locator("#project-trial-preview")
            expect(embed).to_have_count(0)
            page.evaluate(fixture_setup)
            page.evaluate("ESTUDIO_ID='fixture-studio';go('informes');window.previewBaseline=records();")
            finance = page.get_by_role("tablist", name="Secciones de Finanzas", exact=True)
            expect(finance.get_by_role("tab")).to_have_text(
                ["Resumen", "Ventas", "Gastos", "Presupuestos", "Previsión"]
            )
            if width < 768:
                page.get_by_role("button", name="Abrir menú", exact=True).click()
            menu = page.get_by_role("navigation", name="Menú principal")
            link = menu.get_by_role("button", name="Pruebas", exact=True)
            expect(link).to_be_visible()
            link.click()
            expect(page).to_have_url(route)
            expect(finance).to_have_count(0)
            if width >= 768:
                expect(link).to_have_attribute("aria-current", "page")
            expect(page.get_by_role("searchbox", name="Buscar en Finanzas")).to_have_count(0)
            frame = page.frame_locator("#project-trial-preview")
            expect(frame.locator(".pv-paper:not([hidden]) canvas")).to_be_visible(timeout=15000)
            expect(frame.get_by_text("Casa Lirio", exact=True)).to_be_visible()
            expect(frame.get_by_text("Vista preliminar", exact=True)).to_be_visible()
            assert frame.locator(".pv-tools").bounding_box()["y"] < height
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
            sofa = frame.get_by_role("button", name="Sofá modular", exact=True)
            sofa.click()
            expect(frame.get_by_text("Propiedades de la compra")).to_be_visible()
            frame.get_by_role("button", name="Editar Cantidad").click()
            frame.get_by_role("spinbutton", name="Cantidad", exact=True).fill("12")
            frame.get_by_role("button", name="Guardar Cantidad").click()
            expect(frame.get_by_text("12", exact=True)).to_be_visible()
            page.evaluate("render()")
            expect(frame.get_by_text("12", exact=True)).to_be_visible()
            assert page.evaluate("records()===previewBaseline")

            page.go_back()
            expect(finance.get_by_role("tab", selected=True)).to_have_text("Resumen")
            expect(embed).to_have_count(0)
            page.go_forward()
            expect(page).to_have_url(route)
            sofa.click()
            expect(frame.get_by_text("12", exact=True)).to_be_visible()

            page.evaluate("state.sessionUser.id='fixture-other';render()")
            expect(embed).to_have_attribute("src", re.compile("fixture-other"))
            sofa.click()
            expect(frame.get_by_text("12", exact=True)).to_have_count(0)

            page.evaluate("_accessRole='colaborador';applyRoleNav();go('pruebas')")
            expect(embed).to_have_count(0)
            expect(page.locator("aside.sidebar [data-view=pruebas]")).to_be_hidden()
            assert not writes and not errors and not external_preview_requests, (writes, errors, external_preview_requests)
            page.close()
            print(f"Pruebas → Vista proyecto a {width}px OK", flush=True)
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=10)
