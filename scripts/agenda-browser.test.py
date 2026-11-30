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
    {name:'Ángela Estudio',fiscal:'Ángela Diseño S.L.',num:'Cliente - 1',type:'Cliente',brand:'cm',phone:'+34 600 000 000',email:'estudio@example.invalid',nif:'B00000000',addr:'Calle Ficticia 1',cp:'23001',city:'Jaén',country:'España',
     photo:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jzS0AAAAASUVORK5CYII='},
    {name:'Nórdica Materiales',fiscal:'Nórdica S.L.',num:'Prov - 2',type:'Proveedor',brand:'cm'},
    {name:'Técnica de obra',num:'Tec - 3',type:'Técnico',brand:'cm',trade:'Arquitectura'},
    {name:'Equipo ficticio',num:'Team - 4',type:'Team',brand:'cm'},
    {name:'Contratista ficticio',num:'Contra - 5',type:'Contratista',brand:'cm',trade:'Carpintería',phone:'España',nif:'Sin identificar',country:'España'},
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
            page.set_default_timeout(9000)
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
            angela = grid.get_by_role("row").filter(has_text="Ángela Estudio")
            supplier_row = grid.get_by_role("row").filter(has_text="Nórdica Materiales")
            expect(angela.locator("[data-slot=avatar-image]")).to_have_count(1)
            expect(supplier_row.locator("[data-slot=avatar-fallback]")).to_have_text("NM")
            expect(grid.get_by_role("row").filter(has_text="Contratista ficticio").get_by_text("Revisar",exact=True)).to_have_count(2)
            angela.get_by_role("checkbox").check()
            selection = page.get_by_role("region",name="Contactos seleccionados",exact=True)
            expect(selection).to_contain_text("1 contacto seleccionado")
            supplier_row.get_by_role("checkbox").check()
            expect(selection).to_contain_text("2 contactos seleccionados")
            expect(selection.get_by_text("Eliminar",exact=False)).to_have_count(0)
            if width == 1440:
                with page.expect_download() as download:
                    selection.get_by_role("button",name="Exportar selección en CSV").click()
                csv = download.value.path().read_text(encoding="utf-8-sig")
                assert download.value.suggested_filename=="agenda-moderno-seleccion.csv"
                assert "Ángela Estudio" in csv and "Nórdica Materiales" in csv and "Técnica de obra" not in csv
            selection.get_by_role("button",name="Limpiar selección").click()
            expect(selection).to_be_hidden()
            grid.get_by_role("checkbox",name="Seleccionar todos los contactos visibles").check()
            expect(selection).to_contain_text("5 contactos seleccionados")
            selection.get_by_role("button",name="Limpiar selección").click()
            if width < 640 and not frame.get_by_role("searchbox",name="Buscar contactos").is_visible():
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
            grid.get_by_role("button",name="Ángela Estudio",exact=True).click()
            detail = page.get_by_role("dialog",name="Ángela Estudio",exact=True)
            expect(detail.get_by_text("estudio@example.invalid",exact=True)).to_be_visible()
            expect(detail.get_by_text("B00000000",exact=True)).to_be_visible()
            detail.get_by_role("button",name="Editar contacto",exact=True).click()
            form = page.locator(".agenda-contact-editor")
            expect(form.locator("#clName")).to_have_value("Ángela Estudio")
            form.locator("#clEmail").fill("cambio@example.invalid")
            form.get_by_role("button",name="Guardar cambios",exact=True).click()
            expect(form).to_be_hidden()
            assert page.evaluate("state.clients[0].email==='cambio@example.invalid'&&state.clients[0].photo.startsWith('data:image/png')&&state.projects[0].client==='Ángela Estudio'")
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")

            if width==1440:
                def menu_action(label):
                    frame.get_by_role("button",name="Importar y exportar contactos",exact=True).click()
                    page.get_by_role("menuitem",name=label,exact=True).click()

                frame.get_by_role("button",name="Nuevo contacto",exact=True).click()
                form.locator("#clName").fill("Contacto ficticio nuevo")
                form.get_by_role("button",name="Añadir",exact=True).click()
                expect(grid.get_by_role("button",name="Contacto ficticio nuevo",exact=True)).to_be_visible()
                grid.get_by_role("button",name="Acciones de Contacto ficticio nuevo",exact=True).click()
                page.get_by_role("menuitem",name="Eliminar contacto",exact=True).click()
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
                    ("contactos.csv","text/csv","Nombre,Empresa,País,Teléfono,NIF/CIF\nContacto CSV,\"Estudio, S.L.\",Portugal,+351 220 000 001,PT100000000".encode(),"Contacto CSV"),
                    ("contactos.vcf","text/vcard",b"BEGIN:VCARD\nVERSION:3.0\nFN:Contacto VCF\nEND:VCARD","Contacto VCF"),
                ):
                    menu_action("Importar contactos")
                    page.locator(".agenda-import-file input").set_input_files({"name":filename,"mimeType":mime,"buffer":content})
                    expect(page.locator("#impPreview")).to_contain_text(label)
                    page.locator("#impGo").click()
                    expect(grid.get_by_role("button",name=label,exact=True)).to_be_visible()
                assert page.evaluate("state.clients.some(c=>c.name==='Contacto CSV'&&c.phone==='+351 220 000 001'&&c.nif==='PT100000000'&&c.country==='Portugal')")

                page.evaluate("""()=>{
                  for(let i=0;i<30;i++)state.clients.push({name:`Contacto paginado ${i}`,num:`Cliente - ${200+i}`,type:'Cliente',brand:'cm'});
                  render();
                }""")
                frame.get_by_role("combobox",name="Por página").click()
                page.get_by_role("option",name="25",exact=True).click()
                frame.get_by_role("button",name="Página siguiente",exact=True).click()
                expect(grid.get_by_role("button",name="Contacto paginado 29",exact=True)).to_be_visible()
                last = grid.get_by_role("row").filter(has_text="Contacto paginado 29")
                last.hover()
                last.get_by_role("button",name="Fijar contacto",exact=True).click()
                expect(grid.get_by_role("row").filter(has_text="Contacto paginado 29")).to_have_attribute("data-row-pinned","top")
                frame.get_by_role("button",name="Página anterior",exact=True).click()
                expect(grid.get_by_role("row").filter(has_text="Contacto paginado 29")).to_have_attribute("data-row-pinned","top")
                grid.get_by_role("checkbox",name="Seleccionar todos los contactos visibles").check()
                expect(grid.get_by_role("row").filter(has_text="Contacto paginado 29").get_by_role("checkbox")).to_be_checked()
                page.get_by_role("region",name="Contactos seleccionados").get_by_role("button",name="Limpiar selección").click()
                search.fill("Ángela Estudio")
                expect(grid.get_by_role("button",name="Ángela Estudio",exact=True)).to_be_visible()
                search.fill("")
                page.evaluate("go('proyectos');go('agenda')")
                expect(grid.get_by_role("row").filter(has_text="Contacto paginado 29")).to_have_attribute("data-row-pinned","top")
                frame.get_by_role("button",name="Desfijar todos los contactos").click()
                expect(grid.locator("tr[data-row-pinned]")).to_have_count(0)

                frame.get_by_label("Columnas visibles",exact=True).click()
                page.get_by_placeholder("Buscar columnas…").fill("Teléfono")
                page.get_by_role("option",name="Teléfono",exact=False).click()
                expect(grid.get_by_role("columnheader",name="Teléfono",exact=True)).to_have_count(0)
                page.keyboard.press("Escape")

                frame.get_by_role("button",name="Filtros avanzados").click()
                builder = page.locator("[data-slot=filters-advanced]")
                expect(builder).to_be_visible()
                builder.get_by_role("button",name="Añadir filtro",exact=True).click()
                page.get_by_role("option",name="Empresa",exact=True).click()
                page.get_by_role("option",name="contiene",exact=True).click()
                page.get_by_placeholder("Escribe un valor…").fill("Ángela Diseño")
                page.get_by_placeholder("Escribe un valor…").press("Enter")
                expect(grid.get_by_role("button",name="Ángela Estudio",exact=True)).to_be_visible()
                expect(grid.get_by_role("button",name="Contacto CSV",exact=True)).to_have_count(0)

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
