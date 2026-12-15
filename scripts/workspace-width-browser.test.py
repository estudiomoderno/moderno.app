"""Verify the global task board's workspace width with fictional tasks."""
import ast
import os
from pathlib import Path
import re
import shutil
import socket
import subprocess
import sys
import time
import urllib.request

from playwright.sync_api import expect, sync_playwright


repo = Path(__file__).resolve().parents[1]
tree = ast.parse((repo / "scripts/shopping-loading-browser.test.py").read_text())
fixture = next(ast.literal_eval(node.value) for node in tree.body if isinstance(node, ast.Assign)
               and any(isinstance(target, ast.Name) and target.id == "fixture_setup" for target in node.targets))
captures = Path(sys.argv[1]) if len(sys.argv) > 1 else None
if captures:
    captures.mkdir(parents=True, exist_ok=True)

with socket.socket() as sock:
    sock.bind(("127.0.0.1", 0))
    port = sock.getsockname()[1]
origin = f"http://127.0.0.1:{port}"
server = subprocess.Popen(
    ["node", "scripts/dev-server.mjs"], cwd=repo, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    env=dict(os.environ, PORT=str(port), SUPABASE_URL="https://tareas-width-fixture.supabase.co",
             SUPABASE_ANON_KEY="sb_publishable_isolated_tasks_width"),
)
try:
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    for _ in range(100):
        try:
            with opener.open(origin, timeout=1) as response:
                assert "moderno_pruebas_tareas-width-fixture" in response.read().decode()
            break
        except OSError:
            time.sleep(.05)
    else:
        raise AssertionError("El servidor aislado no arrancó")

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=shutil.which("chromium"))
        for width, height in [(1920, 1000), (820, 900)]:
            page = browser.new_page(viewport={"width": width, "height": height}, locale="es-ES")
            page.route("**/*", lambda route: route.continue_() if route.request.url.startswith(origin + "/")
                       and route.request.method in ("GET", "HEAD") else route.abort())
            page.goto(origin, wait_until="domcontentloaded")
            page.wait_for_function("typeof sb!=='undefined'&&typeof render==='function'")
            page.evaluate(fixture)
            page.evaluate("""() => {
                state.wsMine = false;
                state.projects[0].tasks = [
                  {title:'Revisar el plano ficticio',col:'pend'},
                  {title:'Coordinar entrega ficticia',col:'prog'},
                  {title:'Validar acabados ficticios',col:'rev'}
                ];
                go('workspace'); ModernoAppLoading.refresh();
            }""")
            workspace = page.locator('[data-workspace-screen="workspace"]')
            board = workspace.get_by_role("region", name="Tablero de tareas")
            expect(workspace.get_by_role("heading", name="Tareas", exact=True)).to_be_visible(timeout=20000)
            expect(board.get_by_role("button", name=re.compile("^Mover columna "))).to_have_count(4)
            expect(board.get_by_text("Revisar el plano ficticio", exact=True)).to_be_visible()
            check_width = """node => {
              const parent = node.parentElement.getBoundingClientRect();
              const box = node.getBoundingClientRect();
              return Math.abs(box.left - parent.left) < 2 && Math.abs(box.right - parent.right) < 2;
            }"""
            assert workspace.evaluate(check_width)
            assert board.evaluate("(node, tablet) => tablet ? node.scrollWidth>node.clientWidth : node.scrollWidth<=node.clientWidth+1", width==820)
            if captures:
                page.screenshot(path=str(captures / f"tareas-{width}.png"))
            page.get_by_role("button", name="Comprimir menú lateral").click()
            expect(page.get_by_role("button", name="Desplegar menú lateral")).to_be_visible()
            assert workspace.evaluate(check_width)
            workspace.get_by_role("button", name="Filtros", exact=True).click()
            workspace.get_by_role("searchbox", name="Buscar tareas").fill("Revisar el plano")
            expect(workspace.get_by_text("Revisar el plano ficticio", exact=True)).to_be_visible()
            expect(workspace.get_by_text("Coordinar entrega ficticia", exact=True)).to_have_count(0)
            task_snapshot = "state.projects[0].tasks.map(({title,col})=>[title,col])"
            before_tasks = page.evaluate(task_snapshot)
            workspace.get_by_role("button", name="Nueva tarea", exact=True).click()
            picker = page.get_by_role("dialog", name="Nueva tarea", exact=True)
            expect(picker.get_by_role("combobox", name="Proyecto", exact=True)).to_have_text("PR-9001 · Proyecto ficticio")
            picker.get_by_role("button", name="Continuar", exact=True).click()
            expect(picker.get_by_role("textbox", name="Nombre de la tarea", exact=True)).to_be_visible()
            picker.get_by_role("button", name="Cerrar detalle", exact=True).click()
            expect(picker).to_have_count(0)
            assert page.evaluate(task_snapshot) == before_tasks
            print(f"{width} PASS: ancho, tablero, menú contraído, búsqueda y creación cancelada", flush=True)
            page.close()
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=10)
