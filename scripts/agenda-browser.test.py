"""Validate Agenda against fictitious records with the backend disabled."""
import ast
import os
from pathlib import Path
import shutil
import socket
import subprocess
import time
import urllib.request

from playwright.sync_api import expect, sync_playwright


repo = Path(__file__).resolve().parents[1]
parsed = ast.parse((repo / "scripts/shopping-loading-browser.test.py").read_text())
fixture_setup = next(
    ast.literal_eval(node.value)
    for node in parsed.body
    if isinstance(node, ast.Assign)
    and any(isinstance(target, ast.Name) and target.id == "fixture_setup" for target in node.targets)
)

agenda_setup = """()=>{
  const project=state.projects[0];
  project.client='Ángela Estudio';
  project.obraAgenda=['Técnica de obra'];
  project.rooms[0].sections[0].items[0].supplier='Nórdica Materiales';
  state.clients=[
    {name:'Ángela Estudio',fiscal:'Ángela Diseño S.L.',num:'Cliente - 1',type:'Cliente',brand:'cm',phone:'+34 600 000 000',email:'estudio@example.invalid',nif:'B00000000',addr:'Calle Ficticia 1',cp:'23001',city:'Jaén',country:'España'},
    {name:'Nórdica Materiales',fiscal:'Nórdica S.L.',num:'Prov - 2',type:'Proveedor',brand:'cm'},
    {name:'Técnica de obra',num:'Tec - 3',type:'Técnico',brand:'cm',trade:'Arquitectura'},
    {name:'Equipo ficticio',num:'Team - 4',type:'Team',brand:'cm'},
    {name:'Contratista ficticio',num:'Contra - 5',type:'Contratista',brand:'cm',trade:'Carpintería'},
    {name:'Solo en el otro espacio',num:'Cliente - 6',type:'Cliente',brand:'em'},
  ];
  state.brandFilter='cm';
  go('agenda');
  window.fixtureAgendaRecords=()=>JSON.stringify(state.clients);
  window.fixtureAgendaBaseline=fixtureAgendaRecords();
}"""


with socket.socket() as local_socket:
    local_socket.bind(("127.0.0.1", 0))
    port = local_socket.getsockname()[1]
origin = f"http://127.0.0.1:{port}"
server = subprocess.Popen(
    ["node", "scripts/dev-server.mjs"], cwd=repo,
    env=dict(os.environ, PORT=str(port), SUPABASE_URL="https://agenda-fixture.supabase.co", SUPABASE_ANON_KEY="sb_publishable_offline_fixture_only_no_credentials_53"),
    stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
)
opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))

try:
    for _ in range(100):
        try:
            with opener.open(origin, timeout=1) as response:
                assert "moderno_pruebas_agenda-fixture" in response.read().decode()
            break
        except OSError:
            time.sleep(0.05)
    else:
        raise AssertionError("Official isolated server unavailable")

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=shutil.which("chromium"), headless=True, args=["--no-sandbox"])
        for width in (1440, 820, 390):
            page = browser.new_page(viewport={"width":width,"height":900}, reduced_motion="reduce")
            writes = []
            errors = []
            page.on("pageerror",lambda error:errors.append(str(error)))

            def route(request_route):
                request = request_route.request
                if request.method not in ("GET","HEAD"):
                    writes.append(request.method)
                    request_route.abort()
                elif not request.url.startswith(origin + "/"):
                    request_route.abort()
                else:
                    request_route.continue_()

            page.route("**/*",route)
            page.goto(origin,wait_until="networkidle")
            page.evaluate(fixture_setup)
            page.evaluate(agenda_setup)
            frame = page.locator("[data-agenda-grid] [data-slot=frame]").first
            grid = frame.get_by_role("table")
            expect(grid).to_be_visible()
            expect(grid.get_by_text("Solo en el otro espacio",exact=True)).to_have_count(0)
            expect(grid.get_by_text("Ángela Estudio",exact=True)).to_be_visible()
            light = frame.evaluate("element=>getComputedStyle(element).backgroundColor")
            page.evaluate("document.body.classList.add('dark')")
            assert frame.evaluate("element=>getComputedStyle(element).backgroundColor") != light
            page.evaluate("document.body.classList.remove('dark')")

            def select_category(category):
                frame.get_by_role("combobox",name="Tipo de contacto").click()
                page.get_by_role("option",name=category,exact=True).click()

            select_category("Todos")
            expect(grid.get_by_text("Equipo ficticio",exact=True)).to_be_visible()
            expect(grid.get_by_text("Contratista ficticio",exact=True)).to_be_visible()
            if width < 640:
                frame.get_by_role("button",name="Buscar contactos",exact=True).click()
            search = frame.get_by_role("searchbox",name="Buscar contactos",exact=True)
            search.fill("angela diseño")
            expect(grid.get_by_text("Ángela Estudio",exact=True)).to_be_visible()
            expect(grid.get_by_text("Nórdica Materiales",exact=True)).to_have_count(0)
            search.fill("nada por aquí")
            expect(frame.get_by_text("Ningún contacto coincide con la búsqueda")).to_be_visible()
            frame.get_by_role("button",name="Borrar búsqueda",exact=True).click()
            select_category("Proveedores")
            supplier = grid.get_by_role("button",name="Nórdica Materiales",exact=True)
            supplier.press("Enter")
            detail = page.get_by_role("dialog",name="Nórdica Materiales",exact=True)
            expect(detail.get_by_text("Proveedor en listas",exact=False)).to_be_visible()
            assert detail.bounding_box()["x"]+detail.bounding_box()["width"]<=width+1
            detail.get_by_role("button",name="Cerrar ficha",exact=True).click()
            expect(supplier).to_be_focused()
            select_category("Técnicos")
            grid.get_by_role("button",name="Técnica de obra",exact=True).click()
            detail = page.get_by_role("dialog",name="Técnica de obra",exact=True)
            expect(detail.get_by_text("Agenda de obra",exact=False)).to_be_visible()
            detail.get_by_role("button",name="Proyecto ficticio",exact=False).click()
            page.wait_for_function("state.view==='proyecto'&&state.currentProject===9001")
            assert page.evaluate("fixtureAgendaRecords()===fixtureAgendaBaseline")
            page.evaluate("go('agenda')")
            select_category("Clientes")
            grid.get_by_text("Cliente - 1",exact=True).click()
            detail = page.get_by_role("dialog",name="Ángela Estudio",exact=True)
            expect(detail.get_by_text("estudio@example.invalid",exact=True)).to_be_visible()
            expect(detail.get_by_text("B00000000",exact=True)).to_be_visible()
            detail.get_by_role("button",name="Editar contacto",exact=True).click()
            form = page.locator(".agenda-contact-editor")
            expect(form.locator("#clName")).to_have_value("Ángela Estudio")
            form.locator("#clEmail").fill("cambio@example.invalid")
            form.get_by_role("button",name="Guardar cambios",exact=True).click()
            expect(form).to_be_hidden()
            assert page.evaluate("state.clients[0].email==='cambio@example.invalid'&&state.projects[0].client==='Ángela Estudio'")
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")

            if width==1440:
                def menu_action(label):
                    frame.get_by_role("button",name="Importar y exportar contactos",exact=True).click()
                    page.get_by_role("menuitem",name=label,exact=True).click()

                frame.get_by_role("button",name="Nuevo contacto",exact=True).click()
                form.locator("#clName").fill("Contacto ficticio nuevo")
                form.get_by_role("button",name="Añadir",exact=True).click()
                expect(grid.get_by_role("button",name="Contacto ficticio nuevo",exact=True)).to_be_visible()
                grid.get_by_role("button",name="Editar Contacto ficticio nuevo",exact=True).click()
                form.get_by_role("button",name="Eliminar contacto",exact=True).click()
                page.get_by_role("button",name="Eliminar contacto",exact=True).click()
                expect(grid.get_by_text("Contacto ficticio nuevo",exact=True)).to_have_count(0)

                with page.expect_download() as download:
                    menu_action("Exportar CSV")
                csv = download.value.path().read_text(encoding="utf-8-sig")
                assert download.value.suggested_filename=="agenda-moderno-clientes.csv"
                assert "Ángela Estudio" in csv and "Nórdica Materiales" not in csv
                page.evaluate("printAs=async()=>{window.agendaPrinted=document.getElementById('printZone').textContent}")
                menu_action("Exportar PDF")
                page.wait_for_function("window.agendaPrinted?.includes('Ángela Estudio')")
                assert not page.evaluate("window.agendaPrinted.includes('Nórdica Materiales')")

                for filename, mime, content, label in (
                    ("contactos.csv","text/csv",b"nombre;email\nContacto CSV;csv@example.invalid","Contacto CSV"),
                    ("contactos.vcf","text/vcard",b"BEGIN:VCARD\nVERSION:3.0\nFN:Contacto VCF\nEND:VCARD","Contacto VCF"),
                ):
                    menu_action("Importar contactos")
                    page.locator(".agenda-import-file input").set_input_files({"name":filename,"mimeType":mime,"buffer":content})
                    expect(page.locator("#impPreview")).to_contain_text(label)
                    page.locator("#impGo").click()
                    expect(grid.get_by_role("button",name=label,exact=True)).to_be_visible()

                page.evaluate("""()=>{
                  for(let i=0;i<30;i++)state.clients.push({name:`Contacto paginado ${i}`,num:`Cliente - ${200+i}`,type:'Cliente',brand:'cm'});
                  render();
                }""")
                frame.get_by_role("button",name="Página siguiente",exact=True).click()
                expect(grid.get_by_role("button",name="Contacto paginado 29",exact=True)).to_be_visible()
                search.fill("Ángela Estudio")
                expect(grid.get_by_role("button",name="Ángela Estudio",exact=True)).to_be_visible()

            assert not errors,errors
            assert not writes,writes
            print(width,"PASS: Agenda grid, types, search, theme, sheet, project links and original editor",flush=True)
            page.close()

        page=browser.new_page()
        def fallback_route(request_route):
            request=request_route.request
            if request.url.startswith(origin+"/") and "/agenda-grid.js" not in request.url and request.method in ("GET","HEAD"):
                request_route.continue_()
            else:
                request_route.abort()

        page.route("**/*",fallback_route)
        page.goto(origin,wait_until="networkidle")
        page.evaluate(fixture_setup)
        page.evaluate(agenda_setup)
        expect(page.locator(".agenda-contact-table")).to_be_visible()
        page.locator(".contact-category-tabs").get_by_role("button",name="Proveedores",exact=True).click()
        page.locator(".agenda-contact-table").get_by_role("button",name="Editar Nórdica Materiales",exact=True).click()
        expect(page.locator("#clName")).to_have_value("Nórdica Materiales")
        print("PASS: Agenda remains usable when the ReUI integration cannot load",flush=True)
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=5)
