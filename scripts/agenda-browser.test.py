"""Validate Agenda against fictitious records with the backend disabled."""
import ast
import csv
import io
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
capture_dir = os.getenv("MODERNO_AGENDA_CAPTURES")
captures = Path(capture_dir) if capture_dir else None
if captures:
    captures.mkdir(parents=True, exist_ok=True)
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

def csv_names(download):
    content = download.path().read_text(encoding="utf-8-sig")
    reader = csv.DictReader(io.StringIO(content), delimiter=";")
    assert reader.fieldnames == ["ID", "Nombre", "Razón social", "Tipo", "Especialidad", "Teléfono", "Email",
                                 "NIF/CIF", "Dirección", "Código postal", "Ciudad", "País", "Notas"]
    return {row["Nombre"] for row in reader}


GRID_LAYOUT = """element=>{
    const root=element.getRootNode(),main=root.host.closest('.main');
    const viewport=element.querySelector('[data-slot=scroll-area-viewport]');
    const table=viewport.querySelector('table');
    const header=table.tHead.getBoundingClientRect();
    const workspace=main.getBoundingClientRect(),box=viewport.getBoundingClientRect();
    const shell=root.host.closest('[data-reui-workspace-frame]');
    const outer=shell.getBoundingClientRect(),style=getComputedStyle(shell);
    const panel=getComputedStyle(shell.querySelector("[data-reui-workspace]"));
    return { height:viewport.clientHeight, scrollHeight:viewport.scrollHeight,
      xOverflow:viewport.scrollWidth>viewport.clientWidth+1, headerTop:header.top,
      bottomGap:workspace.bottom-box.bottom, rightGap:workspace.right-box.right,
      leftGap:box.left-workspace.left, bottom:box.bottom, mainOverflow:main.scrollHeight-main.clientHeight,
      outerTop:outer.top,outerRight:innerWidth-outer.right,outerBottom:innerHeight-outer.bottom,
      edges:[style.borderWidth,style.borderRadius,style.boxShadow,panel.borderWidth,panel.borderRadius,panel.boxShadow],innerBorder:getComputedStyle(element).borderWidth,
      mainScroll:main.scrollTop, scrollbarCount:element.querySelectorAll('[data-orientation=vertical][data-slot=data-grid-scrollbar]').length };
}"""

def check_agenda_layout(frame, overflowing=True):
    layout = frame.evaluate(GRID_LAYOUT)
    assert all(abs(layout[edge]) <= 2 for edge in ("bottomGap","rightGap","leftGap")), layout
    assert layout["mainOverflow"] <= 1 and layout["mainScroll"] == 0, layout
    assert layout["scrollbarCount"] <= 1, layout
    assert (layout["scrollHeight"] > layout["height"]) == overflowing, layout
    assert layout["edges"] == ["0px","0px","none"]*2 and layout["innerBorder"] == "0px", layout
    assert all(abs(layout[edge]) <= 1 for edge in ("outerTop","outerRight","outerBottom")), layout
    return layout


def read_contact_window(viewport, loaded, expected_total, minimum_batches):
    seen = {}
    counts = set()
    scroll_handle = viewport.element_handle()
    for _ in range(65):
        current_count = int(loaded.get_attribute("data-agenda-loaded"))
        counts.add(current_count)
        pairs = viewport.locator("tbody tr[data-row-id]").evaluate_all("""rows=>rows.map(row=>
            [row.dataset.rowId,row.querySelector('[data-agenda-contact]')?.textContent.trim()])""")
        assert len({key for key, _ in pairs}) == len(pairs), pairs
        for key, name in pairs:
            assert name and (key not in seen or name == seen[key]), (key,name,seen.get(key))
            seen[key] = name
        at_end = viewport.evaluate("node=>node.scrollHeight-node.clientHeight-node.scrollTop<=1")
        if current_count == expected_total and at_end:
            break
        viewport.evaluate("node=>node.scrollBy(0, Math.max(100, node.clientHeight * 0.75))")
        # Overscan can render the final contact before the viewport reaches the bottom.
        viewport.page.wait_for_function("""({node,first,previous,batch,total})=>{
            const rows = node.querySelectorAll('tbody tr[data-row-id]');
            const last = rows[rows.length-1]?.dataset.rowId;
            const current = Number(node.closest('[data-agenda-loaded]').dataset.agendaLoaded);
            return rows[0]?.dataset.rowId !== first || last !== previous || current !== batch ||
                (current===total && node.scrollHeight-node.clientHeight-node.scrollTop<=1);
        }""",arg={"node":scroll_handle,"first":pairs[0][0] if pairs else None,"previous":pairs[-1][0] if pairs else None,
                 "batch":current_count,"total":expected_total},polling=50,timeout=5000)
    assert len(counts) >= minimum_batches, counts
    assert len(seen) == expected_total, (len(seen),expected_total)
    return set(seen.values())


with socket.socket() as local_socket:
    local_socket.bind(("127.0.0.1", 0))
    port = local_socket.getsockname()[1]
origin = f"http://127.0.0.1:{port}"
server = subprocess.Popen(
    ["node", "scripts/dev-server.mjs", "--preview"], cwd=repo,
    env=dict(os.environ, PORT=str(port), SUPABASE_URL="https://chsilowzrtumbcofspwv.supabase.co", SUPABASE_ANON_KEY="sb_publishable_offline_fixture_only_no_credentials_53"),
    stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
)
opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))

try:
    for _ in range(100):
        try:
            with opener.open(origin, timeout=1) as response:
                assert "moderno_pruebas_chsilowzrtumbcofspwv" in response.read().decode()
            break
        except OSError:
            time.sleep(0.05)
    else:
        raise AssertionError("Official isolated server unavailable")

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=shutil.which("chromium"), headless=True, args=["--no-sandbox"])
        for width in (1440, 820, 390):
            options = playwright.devices["iPad Pro 11"].copy() if width == 820 else {}
            options.update(viewport={"width":width,"height":900}, reduced_motion="reduce", service_workers="block")
            page = browser.new_page(**options)
            page.set_default_timeout(9000)
            writes = []
            errors = []
            page.on("pageerror",lambda error:errors.append(str(error)))
            page.on("console",lambda message:errors.append(message.text) if
                    (message.type=="error" and ("Failed to load resource" not in message.text or
                     message.location["url"].startswith(origin))) or "Perfil ReUI no disponible" in message.text else None)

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
            page.route_web_socket("**/*", lambda ws: ws.close())
            page.goto(origin,wait_until="networkidle")
            page.evaluate(fixture_setup)
            page.evaluate(agenda_setup)
            page.evaluate("window.ModernoAppLoading?.sessionReady()")
            frame = page.locator("[data-agenda-grid] [data-slot=frame]").first
            grid = frame.get_by_role("table")
            transfer = frame.get_by_role("button", name="Importar y exportar contactos", exact=True)
            expect(transfer).to_have_css("border-width", "0px")
            expect(transfer).to_have_css("box-shadow", "none")
            expect(frame.get_by_role("heading",name="Agenda",exact=True)).to_be_visible()
            expect(page.get_by_role("navigation",name="Ruta de Oficina",exact=True)).to_have_count(0)
            expect(grid).to_be_visible()
            headers = grid.locator("thead th[data-col-id]")
            assert headers.evaluate_all("cells=>cells.map(cell=>cell.dataset.colId)") == [
                "select","contact","num","type","phone","fiscal","nif","email","actions",
            ]
            assert headers.evaluate_all("cells=>cells.slice(1,7).map(cell=>cell.textContent.trim())") == [
                "Nombre","ID","Tipo","Teléfono","Empresa","NIF/CIF",
            ]
            assert headers.nth(2).evaluate("""cell=>{
                const style=getComputedStyle(cell);
                return style.borderInlineEndWidth==='1px' && cell.closest('thead')!==null && cell.getBoundingClientRect().height===32;
            }""")
            assert frame.locator("[data-slot=separator]").first.evaluate("element=>element.getBoundingClientRect().height===1")
            expect(frame.get_by_label("Columnas visibles",exact=True)).to_have_count(0)
            expect(grid.get_by_text("Solo en el otro espacio",exact=True)).to_have_count(0)
            expect(grid.get_by_text("Ángela Estudio",exact=True)).to_be_visible()
            check_agenda_layout(frame, overflowing=False)
            expect(frame).to_have_css("background-color", "rgb(255, 255, 255)")
            header = frame.locator('[data-slot="frame-panel-header"]').first
            expect(header).to_contain_text("Agenda")
            expect(header).to_contain_text("contactos")
            assert header.evaluate("""node=>['rgba(0, 0, 0, 0)', 'rgb(255, 255, 255)'].includes(getComputedStyle(node).backgroundColor)""")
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
            page.evaluate("""()=>{
                window.agendaOpenBackup=window.open;
                window.agendaWhatsAppCalls=[];
                window.open=(...args)=>{window.agendaWhatsAppCalls.push(args);return null;};
            }""")
            if width < 640:
                scroller = frame.locator("[data-slot=scroll-area-viewport]")
                scroller.evaluate("element=>element.scrollLeft=element.scrollWidth")
            whatsapp_trigger = grid.get_by_role("button",name="Acciones de Ángela Estudio",exact=True)
            whatsapp_trigger.click()
            contact_menu = page.get_by_role("menu")
            expect(contact_menu).to_be_visible()
            assert page.evaluate("agendaWhatsAppCalls.length") == 0
            contact_menu.get_by_role("menuitem",name="Abrir conversación en WhatsApp",exact=True).press("Enter")
            assert page.evaluate("agendaWhatsAppCalls") == [["https://wa.me/34600000000","_blank","noopener,noreferrer"]]
            expect(contact_menu).to_be_hidden()
            expect(whatsapp_trigger).to_be_focused()
            contractor_trigger = grid.get_by_role("button",name="Acciones de Contratista ficticio",exact=True)
            contractor_trigger.click()
            expect(contact_menu).to_be_visible()
            expect(contact_menu.get_by_role("menuitem",name="Abrir conversación en WhatsApp",exact=True)).to_have_count(0)
            contact_menu.get_by_role("menuitem",name="Ver ficha",exact=True).press("Escape")
            expect(contact_menu).to_be_hidden()
            expect(contractor_trigger).to_be_focused()
            if width < 640:
                scroller.evaluate("element=>element.scrollLeft=0")
            angela = grid.get_by_role("row").filter(has_text="Ángela Estudio")
            supplier_row = grid.get_by_role("row").filter(has_text="Nórdica Materiales")
            expect(angela.locator("[data-slot=avatar-image]")).to_have_count(1)
            expect(supplier_row.locator("[data-slot=avatar-fallback]")).to_have_text("NM")
            contractor = grid.get_by_role("row").filter(has_text="Contratista ficticio")
            review = contractor.get_by_text("Revisar",exact=True)
            expect(review).to_have_count(2)
            expect(contractor.locator("[data-agenda-contact-type]")).to_have_css("color", "rgb(74, 74, 74)")
            expect(contractor.locator("[data-agenda-contact-type]")).to_have_css("background-color", "rgb(245, 245, 245)")
            assert review.first.evaluate("node=>getComputedStyle(node).color") != "rgb(74, 74, 74)"
            angela.get_by_role("checkbox").check()
            expect(grid.get_by_role("checkbox",name="Seleccionar todos los contactos cargados")).to_have_attribute("aria-checked","mixed")
            selection = page.get_by_role("region",name="Contactos seleccionados",exact=True)
            expect(selection).to_contain_text("1 contacto seleccionado")
            supplier_row.get_by_role("checkbox").check()
            expect(selection).to_contain_text("2 contactos seleccionados")
            expect(selection.get_by_text("Eliminar",exact=False)).to_have_count(0)
            if width == 1440:
                with page.expect_download() as download:
                    selection.get_by_role("button",name="Exportar selección en CSV").click()
                assert download.value.suggested_filename=="agenda-moderno-seleccion.csv"
                assert csv_names(download.value) == {"Ángela Estudio","Nórdica Materiales"}
            selection.get_by_role("button",name="Limpiar selección").click()
            expect(selection).to_be_hidden()
            grid.get_by_role("checkbox",name="Seleccionar todos los contactos cargados").check()
            expect(selection).to_contain_text("5 contactos seleccionados")
            selection.get_by_role("button",name="Limpiar selección").click()
            if width < 640 and not frame.get_by_role("searchbox",name="Buscar contactos").is_visible():
                frame.get_by_role("button",name="Buscar contactos",exact=True).click()
            search = frame.get_by_role("searchbox",name="Buscar contactos",exact=True)
            search.focus()
            assert search.evaluate("""input=>{
                const group=input.closest('[data-slot=input-group]');
                const style=getComputedStyle(group);
                return input.matches(':focus') && group.getBoundingClientRect().height===32 &&
                    style.borderRadius!=='0px' && style.borderTopWidth==='1px' &&
                    getComputedStyle(input).fontFamily.includes('Moderno Manrope') &&
                    group.querySelector('[data-align=inline-start] svg')!==null;
            }""")
            search.fill("angela diseño")
            expect(grid.get_by_text("Ángela Estudio",exact=True)).to_be_visible()
            expect(grid.get_by_text("Nórdica Materiales",exact=True)).to_have_count(0)
            search.fill("nada por aquí")
            expect(frame.get_by_text("Ningún contacto coincide con la búsqueda")).to_be_visible()
            frame.get_by_role("button",name="Borrar búsqueda",exact=True).click()
            search.fill("nada por aquí")
            select_category("Proveedores")
            assert page.evaluate("state.agQ===''")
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
            detail.get_by_role("button",name="Abrir conversación en WhatsApp",exact=True).click()
            assert page.evaluate("agendaWhatsAppCalls.at(-1)") == ["https://wa.me/34600000000","_blank","noopener,noreferrer"]
            assert page.evaluate("fixtureAgendaRecords()===fixtureAgendaBaseline")
            page.evaluate("window.open=window.agendaOpenBackup")
            detail.get_by_role("button",name="Editar contacto",exact=True).click()
            form = page.get_by_role("dialog", name="Editar contacto", exact=True)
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
                form = page.get_by_role("dialog", name="Nuevo contacto", exact=True)
                form.locator("#clName").fill("Contacto ficticio nuevo")
                form.get_by_role("button",name="Añadir",exact=True).click()
                expect(grid.get_by_role("button",name="Contacto ficticio nuevo",exact=True)).to_be_visible()
                grid.get_by_role("button",name="Acciones de Contacto ficticio nuevo",exact=True).click()
                page.get_by_role("menuitem",name="Eliminar contacto",exact=True).click()
                confirmation = page.get_by_role("alertdialog", name="Confirmar", exact=True)
                expect(confirmation).to_contain_text("Contacto ficticio nuevo")
                confirmation.get_by_role("button",name="Eliminar contacto",exact=True).click()
                expect(grid.get_by_text("Contacto ficticio nuevo",exact=True)).to_have_count(0)

                with page.expect_download() as download:
                    menu_action("Exportar CSV")
                assert download.value.suggested_filename=="agenda-moderno.csv"
                assert csv_names(download.value)=={"Ángela Estudio","Nórdica Materiales","Técnica de obra","Equipo ficticio","Contratista ficticio"}
                page.evaluate("printAs=async()=>{window.agendaPrinted=document.getElementById('printZone').textContent}")
                menu_action("Exportar PDF")
                page.wait_for_function("window.agendaPrinted?.includes('Ángela Estudio')")
                assert page.evaluate("window.agendaPrinted.includes('Nórdica Materiales')&&!window.agendaPrinted.includes('Solo en el otro espacio')")

                for filename, mime, content, label in (
                    ("contactos.csv","text/csv","Nombre,Empresa,País,Teléfono,NIF/CIF\nContacto CSV,\"Estudio, S.L.\",Portugal,+351 220 000 001,PT100000000".encode(),"Contacto CSV"),
                    ("contactos.vcf","text/vcard",b"BEGIN:VCARD\nVERSION:3.0\nFN:Contacto VCF\nEND:VCARD","Contacto VCF"),
                ):
                    menu_action("Importar contactos")
                    importer = page.get_by_role("dialog", name="Importar contactos", exact=True)
                    importer.get_by_label("Archivo de contactos", exact=True).set_input_files({"name":filename,"mimeType":mime,"buffer":content})
                    expect(importer.get_by_role("region", name="Vista previa de contactos")).to_contain_text(label)
                    importer.get_by_role("button", name="Importar 1", exact=True).click()
                    expect(grid.get_by_role("button",name=label,exact=True)).to_be_visible()
                assert page.evaluate("state.clients.some(c=>c.name==='Contacto CSV'&&c.phone==='+351 220 000 001'&&c.nif==='PT100000000'&&c.country==='Portugal')")

            page.evaluate("""()=>{
              for(let i=0;i<155;i++)state.clients.push({name:`Contacto ficticio ${i}`,num:`Cliente - ${200+i}`,type:'Cliente',brand:'cm'});
              state.clients.push({name:'AAA Contacto del último lote',num:'Cliente - 999',type:'Cliente',brand:'cm'});
              render();
            }""")
            viewport = frame.locator("[data-slot=scroll-area-viewport]")
            loaded = frame.locator("[data-agenda-loaded]")
            row_list = grid.locator("tbody tr[data-row-id]")
            total = page.evaluate("agendaContactList().shown.length")
            # ReUI can prefetch one additional batch while measuring the viewport at any width.
            initial_batch = re.compile(r"^(40|80)$")
            expect(frame.get_by_role("combobox",name="Por página",exact=True)).to_have_count(0)
            expect(frame.get_by_role("button",name="Página siguiente",exact=True)).to_have_count(0)
            expect(frame.locator("[data-slot=frame-panel-description]")).to_contain_text(f"{total} contactos")
            expect(loaded).to_have_attribute("data-agenda-loaded",initial_batch)
            expect(row_list.first).to_be_visible()
            # At full height, the viewport and overscan can render the entire first batch.
            initial_rows = loaded.evaluate("""element=>({
                loaded:Number(element.dataset.agendaLoaded),
                rendered:element.querySelectorAll('tbody tr[data-row-id]').length
            })""")
            assert initial_rows["loaded"] in (40,80) and 0 < initial_rows["rendered"] <= initial_rows["loaded"], initial_rows
            full = check_agenda_layout(frame)
            if captures and width in (1440,820):
                expect(page.locator("[data-sonner-toast]")).to_have_count(0, timeout=10000)
                page.screenshot(path=captures/f"agenda-{width}.png", animations="disabled", scale="css")
                page.evaluate("document.body.classList.add('dark')")
                check_agenda_layout(frame)
                page.screenshot(path=captures/f"agenda-oscura-{width}.png", animations="disabled", scale="css")
                page.evaluate("document.body.classList.remove('dark')")
            page.set_viewport_size({"width":width,"height":620})
            short = check_agenda_layout(frame)
            assert short["height"] < full["height"] and short["bottom"] < full["bottom"]
            assert short["xOverflow"] == (width < 1440), short
            page.wait_for_function("""element=>{
                const rendered=element.querySelectorAll('tbody tr[data-row-id]').length;
                return rendered>0 && rendered<Number(element.dataset.agendaLoaded);
            }""", arg=loaded.element_handle())
            page.set_viewport_size({"width":width,"height":900})

            if width>=820:
                page.get_by_role("button",name="Comprimir menú lateral",exact=True).click()
                expect(page.get_by_role("button",name="Desplegar menú lateral",exact=True)).to_be_visible()
                check_agenda_layout(frame)
                if captures:
                    page.screenshot(path=captures/f"agenda-plegada-{width}.png", animations="disabled", scale="css")
                page.get_by_role("button",name="Desplegar menú lateral",exact=True).click()
            if width==1440:
                angela.get_by_role("checkbox").check()

            expected_names = set(page.evaluate("agendaContactList().shown.map(contact=>contact.name)"))
            start_header = check_agenda_layout(frame)["headerTop"]
            minimum_batches = 3 if loaded.get_attribute("data-agenda-loaded") == "80" else 4
            assert read_contact_window(viewport,loaded,total,minimum_batches) == expected_names
            expect(loaded).to_have_attribute("data-agenda-loaded",str(total))
            assert row_list.count() < total
            assert abs(check_agenda_layout(frame)["headerTop"]-start_header) <= 2
            last_name = "AAA Contacto del último lote"
            last_contact = grid.get_by_role("row").filter(has_text=last_name)
            expect(last_contact).to_be_visible()
            viewport.evaluate("element=>element.scrollLeft=element.scrollWidth")
            last_action = last_contact.get_by_role("button",name=f"Acciones de {last_name}")
            last_action.click()
            expect(page.get_by_role("menuitem",name="Ver ficha",exact=True)).to_be_visible()
            page.get_by_role("menuitem",name="Ver ficha",exact=True).press("Escape")
            expect(last_action).to_be_focused()
            check_agenda_layout(frame)
            if captures and width in (1440,820):
                page.screenshot(path=captures/f"agenda-ultimo-lote-{width}.png", animations="disabled", scale="css")

            if width==1440:
                last_contact.get_by_role("checkbox").check()
                expect(selection).to_contain_text("2 contactos seleccionados")
                with page.expect_download() as download:
                    menu_action("Exportar CSV")
                assert csv_names(download.value)=={"Ángela Estudio",last_name}
                page.evaluate("window.agendaPrinted=''")
                menu_action("Exportar PDF")
                page.wait_for_function("window.agendaPrinted.includes('Ángela Estudio')")
                assert page.evaluate("""name=>{
                    const rows=[...document.querySelectorAll('#printZone tr')].slice(1);
                    return rows.length===2&&rows.some(row=>row.cells[1].textContent===name);
                }""",last_name)
                viewport.evaluate("element=>element.scrollTop=0")
                expect(angela.get_by_role("checkbox")).to_be_checked()
                selection.get_by_role("button",name="Limpiar selección").click()
                search.fill("Ángela Estudio")
                with page.expect_download() as download:
                    menu_action("Exportar CSV")
                expected = {"Ángela Estudio","Nórdica Materiales","Técnica de obra","Equipo ficticio","Contratista ficticio",
                            "Contacto CSV","Contacto VCF",last_name} | {f"Contacto ficticio {i}" for i in range(155)}
                assert csv_names(download.value)==expected

            if width < 640 and not search.is_visible():
                frame.get_by_role("button",name="Buscar contactos",exact=True).click()
            search.fill(last_name)
            expect(loaded).to_have_attribute("data-agenda-loaded","1")
            expect(last_contact).to_be_visible()
            assert viewport.evaluate("element=>element.scrollTop") == 0
            check_agenda_layout(frame, overflowing=False)
            search.fill("Contacto inexistente para prueba")
            expect(grid.get_by_text("Ningún contacto coincide con la búsqueda")).to_be_visible()
            check_agenda_layout(frame, overflowing=False)
            if captures and width in (1440,820):
                page.screenshot(path=captures/f"agenda-sin-resultados-{width}.png", animations="disabled", scale="css")
            search.fill("")
            expect(loaded).to_have_attribute("data-agenda-loaded",initial_batch)
            assert viewport.evaluate("element=>element.scrollTop") == 0

            if width==1440:
                sort = headers.nth(1).get_by_role("button")
                sort.press("Enter")
                expect(loaded).to_have_attribute("data-agenda-loaded","40")
                expect(row_list.first.locator("[data-agenda-contact]")).to_have_text(last_name)
                expect(sort).to_be_focused()
                last_contact.hover()
                last_contact.get_by_role("button",name="Fijar contacto",exact=True).click()
                expect(last_contact).to_have_attribute("data-row-pinned","top")
                last_contact.get_by_role("checkbox").check()
                expect(last_contact.locator("td[data-pinned]").first).to_have_css("background-color", "rgb(240, 245, 252)")
                last_contact.get_by_role("checkbox").uncheck()
                search.fill("Contactos que no existen")
                expect(last_contact).to_have_count(0)
                search.fill("")
                page.evaluate("go('proyectos');go('agenda')")
                expect(last_contact).to_have_attribute("data-row-pinned","top")
                frame.get_by_role("button",name="Desfijar todos los contactos").click()
                expect(grid.locator("tr[data-row-pinned]")).to_have_count(0)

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
                expect(loaded).to_have_attribute("data-agenda-loaded","1")
                assert viewport.evaluate("element=>element.scrollTop") == 0

            assert not errors,errors
            assert not writes,writes
            print(width,"PASS: Agenda a página completa, carga por lotes sin duplicados, búsqueda, filtros y operaciones",flush=True)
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
        search = page.locator("#agQBox")
        search.fill("nada por aquí")
        page.locator(".contact-category-tabs").get_by_role("button",name="Proveedores",exact=True).click()
        expect(search).to_have_value("")
        page.locator(".agenda-contact-table").get_by_role("button",name="Editar Nórdica Materiales",exact=True).click()
        expect(page.locator("#clName")).to_have_value("Nórdica Materiales")
        print("PASS: Agenda remains usable when the ReUI integration cannot load",flush=True)
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=5)
