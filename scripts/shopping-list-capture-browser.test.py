"""Exercise the purchase list and staged capture in an isolated browser."""

import ast
import os
from pathlib import Path
import shutil
import socket
import subprocess
import sys
import time
import urllib.request

from playwright.sync_api import expect, sync_playwright


REPO = Path(__file__).resolve().parents[1]
CAPTURES = Path(sys.argv[1]) if len(sys.argv) > 1 else None
TEST_SUPABASE = "https://chsilowzrtumbcofspwv.supabase.co"
CAPTURE_IMAGE = (REPO / "app/brand/illustrations/nuevo-producto.webp").read_bytes()
SOURCE_IMAGE = (REPO / "app/brand/illustrations/nueva-estancia.webp").read_bytes()
CLIPPER_SOURCE = (REPO / "app/product-clipper.js").read_text()
FIXTURE_SOURCE = ast.parse((REPO / "scripts/shopping-loading-browser.test.py").read_text())
PROJECT_FIXTURE = next(
    ast.literal_eval(node.value)
    for node in FIXTURE_SOURCE.body
    if isinstance(node, ast.Assign)
    and any(isinstance(target, ast.Name) and target.id == "fixture_setup" for target in node.targets)
)

FILE_FIXTURE = """() => {
  ESTUDIO_ID = '28c43e0a-c6e1-4e50-8f4a-08a51b120789';
  fileSignMember = async path => SUPABASE_URL + '/storage/v1/object/sign/archivos/' + path + '?token=offline-fixture';
  _fileRequestCache = null;
}"""

CLIPPER_FIXTURE = """({source, origin}) => {
  const block = 'proyectos';
  const copy = value => JSON.parse(JSON.stringify(value));
  const staged = new Map();
  const writes = window.fixtureCaptureWrites = [];
  const requests = window.fixtureCaptureRequests = [];
  let cloud = copy(CLOUD_BLOCKS[block].get());
  window.fixtureCloud = () => copy(cloud);
  window.fixtureFailure = 'before';
  window.fixtureLegacyCapture = false;
  window.fixtureListFlushes = 0;
  _cloudBusy = false;
  _cloudHash[block] = canon(cloud);
  cloudFlush = async () => {
    if (!window.fixtureLegacyCapture) return;
    window.fixtureListFlushes++;
    cloud = copy(CLOUD_BLOCKS[block].get());
    _cloudHash[block] = canon(cloud);
  };
  cloudReadBlock = async name => {
    if (name !== block) throw Error('Unexpected read: ' + name);
    return {data: {contenido: copy(cloud), updated_at: 'version-ficticia'}};
  };
  cloudApplyRemote = (name, data) => {
    if (name !== block) throw Error('Unexpected apply: ' + name);
    state.projects = copy(data);
    _cloudHash[block] = canon(data);
  };

  const mockFetch = async (url, {body: requestBody}) => {
    if (url !== '/api/product-clipper.php') throw Error('Unexpected URL: ' + url);
    const body = JSON.parse(requestBody).payload;
    requests.push(body);
    if (body.action !== 'capture' && body.action !== 'read') throw Error('Unexpected action: ' + body.action);
    if (body.action === 'capture') {
      const {p, r} = getRoom();
      const section = r.sections.find(s => String(s.id) === body.destination.sectionId);
      if (!section || String(p.id) !== body.destination.projectId || String(r.id) !== body.destination.roomId) {
        throw Error('Capture destination did not match the open list');
      }
      const saved = cloud[0].rooms.some(room => String(room.id) === body.destination.roomId);
      if (saved ? body.destination.draftRoom : body.destination.draftRoom?.name !== r.name) {
        throw Error('Capture did not distinguish a saved list from a draft');
      }
      if (!saved && window.fixtureLegacyCapture) {
        return {ok:false, status:409, json:async () => ({code:'PT409',error:'Destino aún no guardado'})};
      }
      const storagePath = ESTUDIO_ID + '/clipper/' + body.id + '/front.webp';
      const name = body.url.endsWith('/lampara') ? 'Lámpara de muestra' : 'Aplique de muestra';
      staged.set(body.id, {id: body.id, estado: 'listo', destino: body.destination,
        destino_snapshot: {kind: 'lista', projectName: p.name, roomName: r.name, sectionName: section.name},
        captura: {fields: {name: {value: name}, price: {value: '80'}, currency: {value: 'EUR'}, unit: {value: 'ud'}},
          tax: {status: 'included'}, variant: {verified: true}, dimensions: [], domain: 'tienda.example.invalid',
          capturedAt: '2026-10-20T12:00:00Z', suggestions: {category: 'Iluminación'},
          images: [{storagePath, storageUrl: SUPABASE_URL + '/storage/v1/object/public/archivos/' + storagePath,
            previewUrl: origin + '/fixture-capture.webp'}]}});
      return {ok: true, status: 200, json: async () => ({id: body.id})};
    }
    return {ok: true, status: 200, json: async () => copy(staged.get(body.id))};
  };

  const fixtureClient = {
    auth: {getSession: async () => ({data: {session: {access_token: 'token-ficticio', user: state.sessionUser}}})},
    rpc: async (name, args) => {
      writes.push({name, args: copy(args)});
      if (window.fixtureFailure === 'before') return {error: {message: 'Error ficticio de guardado'}};
      const row = staged.get(args.p_id);
      if (!row) throw Error('Unknown staged capture');
      const dest = row.destino;
      const project = cloud.find(p => String(p.id) === dest.projectId);
      let room = project.rooms.find(r => String(r.id) === dest.roomId);
      if (!room && dest.draftRoom) {
        room = {...copy(dest.draftRoom), sections: [{id: dest.sectionId, name: 'General', items: []}]};
        project.rooms.push(room);
      }
      const items = room.sections.find(s => String(s.id) === dest.sectionId).items;
      const id = 'producto-' + row.id;
      const existed = items.some(item => item.id === id);
      const cover = row.captura.images.find(image => image.storagePath === args.p_revision.primaryImage);
      if (!existed) items.push({id, captureId: row.id, name: args.p_revision.name,
        price: 80, qty: 1, unit: 'ud', img: cover.storageUrl, files: [], status:'Borrador'});
      if (window.fixtureFailure === 'after') return {error: {message: 'Respuesta ficticia interrumpida'}};
      return {data: {status: existed ? 'already_absorbed' : 'absorbed', itemId: id}};
    },
  };
  const clipper = new Function('sb','fetch',source + ';return ProductClipper;')(fixtureClient,mockFetch);
  Object.assign(ProductClipper, clipper);
}"""


def activate(control, touch):
    if touch:
        control.tap()
    else:
        control.click()


def screenshot(page, name, device):
    if CAPTURES:
        page.screenshot(path=CAPTURES / f"{name}-{device}.png", animations="disabled", scale="css")


def list_card(index, name):
    return index.locator(".dl-card").filter(has_text=name)


def cover_state(card, state):
    cover = card.locator(".dl-mosaic")
    expect(cover).to_have_attribute("data-shopping-image-state", state)
    return cover


def expect_visible_image(cover):
    image = cover.locator("img").first
    expect(image).to_be_visible()
    assert image.evaluate("image => image.complete && image.naturalWidth > 0")


def check_list_capture(page, origin, device, release_image):
    touch = device == "ipad"
    page.wait_for_function("!!window.ModernoProjectStudio && !!window.ModernoProjectShopping && !!window.ModernoProfileComponent", timeout=45000)
    page.evaluate(PROJECT_FIXTURE)
    page.evaluate(FILE_FIXTURE)
    page.evaluate("""() => {
      const [living, bed, floors] = state.projects[0].rooms;
      living.sections[0].items[0].img = '/fixture-capture.webp';
      living.sections[0].items.push({id:'mosaic2', name:'Segundo producto con foto', files:[{type:'image/webp', data:'/fixture-slow.webp'}]});
      bed.sections[0].items.push({id:'no-photo', name:'Segundo producto sin foto'});
      floors.sections[0].items[0].img = '/fixture-failed.webp';
      projTab('planos');
    }""")
    page.evaluate(CLIPPER_FIXTURE, {"source": CLIPPER_SOURCE, "origin": origin})
    index = page.locator("[data-shopping-list-index]")
    menu = page.locator(".studio-project-tools").get_by_role("tab", name="Compras", exact=True)
    activate(menu, touch)
    heading = index.get_by_role("heading", name="Listas de compra", exact=True)
    expect(heading).to_be_visible()
    expect(index.locator(".dl-card")).to_have_count(4)
    living = list_card(index, "Salón ficticio")
    bed = list_card(index, "Dormitorio ficticio")
    floors = list_card(index, "Pavimentos ficticios")
    expect(bed).to_contain_text("2 productos")
    expect(cover_state(bed, "fallback").locator("svg")).to_have_count(1)
    expect(cover_state(floors, "fallback").locator("img:visible")).to_have_count(0)
    expect(living).to_contain_text("2 productos")
    assert abs(heading.bounding_box()["x"] - living.bounding_box()["x"]) <= 2
    expect(cover_state(living, "loading").get_by_role("status", name="Cargando imágenes")).to_be_visible()
    screenshot(page, "indice-cargando-foto", device)
    release_image()
    living_cover = cover_state(living, "ready")
    expect(living_cover.locator("img:visible")).to_have_count(2)
    expect_visible_image(living_cover)
    expect(living_cover.get_by_role("status")).to_have_count(0)
    screenshot(page, "indice-inicial", device)

    grip = living.get_by_role("button", name="Mover Salón ficticio", exact=True)
    activate(grip, touch)
    expect(index).to_be_visible()
    activate(living.get_by_role("button", name="Abrir Salón ficticio", exact=True), touch)
    detail = page.locator(".studio-project-shopping")
    expect(detail.get_by_role("button", name="Cambiar lista: Salón ficticio", exact=True)).to_be_visible()
    activate(detail.get_by_role("button", name="Volver a listas", exact=True), touch)
    expect(index.locator(".dl-card")).to_have_count(4)

    new_list_button = index.get_by_role("button", name="Nueva lista", exact=True)
    creator = page.get_by_role("dialog", name="Nueva lista", exact=True)
    assistant = page.locator("#moderno-secretario-corner")
    expect(assistant).to_be_visible()
    if not touch:
        new_list_button.press("Enter")
        expect(creator).to_be_visible()
        creator.get_by_role("button", name="Cancelar", exact=True).click()
        expect(creator).not_to_be_visible()
        expect(new_list_button).to_be_focused()
        expect(index.locator(".dl-card")).to_have_count(4)
    activate(new_list_button, touch)
    expect(creator).to_have_attribute("data-side", "right")
    expect(assistant).to_be_hidden()
    screenshot(page, "nueva-lista-lateral", device)
    creator.locator("#nrName").fill("Iluminación")
    activate(creator.get_by_role("button", name="Icono bulb", exact=True), touch)
    activate(creator.get_by_role("button", name="Crear", exact=True), touch)
    expect(detail.get_by_role("button", name="Cambiar lista: Iluminación", exact=True)).to_be_visible()
    expect(assistant).to_be_visible()
    assert page.evaluate("!fixtureCloud()[0].rooms.some(room => room.name === 'Iluminación')")

    capture = page.get_by_role("dialog", name="Añadir producto desde URL", exact=True)
    add = capture.get_by_role("button", name="Añadir a la lista", exact=True)
    activate(detail.get_by_role("button", name="Capturar producto", exact=True), touch)
    expect(capture).to_be_visible()
    expect(add).to_be_in_viewport(ratio=1)
    link = capture.get_by_label("Enlace del producto", exact=True)
    url = "https://tienda.example.invalid/lampara"
    link.fill(url)
    activate(capture.get_by_role("button", name="Obtener datos", exact=True), touch)
    product = capture.get_by_label("Nombre", exact=True)
    expect(product).to_have_value("Lámpara de muestra")
    product.fill("Lámpara revisada ficticia")
    assert page.evaluate("!fixtureCloud()[0].rooms.some(room => room.name === 'Iluminación') && !fixtureCaptureWrites.length")
    screenshot(page, "captura-nueva-lista", device)

    activate(add, touch)
    expect(capture.get_by_role("alert").last).to_contain_text("Error ficticio de guardado")
    expect(link).to_have_value(url)
    expect(product).to_have_value("Lámpara revisada ficticia")
    assert page.evaluate("!fixtureCloud()[0].rooms.some(room => room.name === 'Iluminación')")
    page.evaluate("fixtureFailure = 'after'")
    activate(add, touch)
    expect(capture.get_by_role("alert").last).to_contain_text("Respuesta ficticia interrumpida")
    expect(product).to_have_value("Lámpara revisada ficticia")
    page.evaluate("fixtureFailure = null")
    activate(add, touch)
    expect(capture).not_to_be_visible()
    expect(page.locator('[data-shopping-panel="editor"]')).to_have_count(0)
    expect(detail.get_by_text("Lámpara revisada ficticia", exact=True)).to_be_visible()
    assert page.evaluate("""() => {
      const room = fixtureCloud()[0].rooms.filter(r => r.name === 'Iluminación');
      return room.length === 1 && room[0].icon === 'bulb' && room[0].sections[0].items.length === 1 && fixtureCaptureWrites.length === 3 &&
        new Set(fixtureCaptureWrites.map(write => write.args.p_id)).size === 1;
    }""")

    activate(detail.get_by_role("button", name="Volver a listas", exact=True), touch)
    new_list = list_card(index, "Iluminación")
    expect(new_list).to_contain_text("1 producto")
    expect_visible_image(cover_state(new_list, "ready"))
    assert page.evaluate("""() => JSON.parse(localStorage.getItem(LS_KEY)).state.projects[0].rooms
      .find(room => room.name === 'Iluminación').sections[0].items.length === 1""")
    page.reload(wait_until="domcontentloaded", timeout=45000)
    page.wait_for_function("!!window.ModernoProjectStudio && !!window.ModernoProjectShopping && !!window.ModernoProfileComponent")
    page.evaluate(FILE_FIXTURE)
    page.evaluate("""() => {
      if (!state.projects.some(p => p.id === 9001 && p.rooms.some(r => r.name === 'Iluminación'))) {
        throw Error('The saved list did not rehydrate from the local snapshot');
      }
      _accessRole = 'admin';
      _accessLoading = false;
      applySessionUI(); showLogin(false); render(); ModernoProjectStudio.refresh();
    }""")
    expect(heading).to_be_visible()
    expect(index.locator(".dl-card")).to_have_count(5)
    expect(new_list).to_contain_text("1 producto")
    expect_visible_image(cover_state(new_list, "ready"))
    expect(page.locator("#moderno-action-toasts").get_by_text("No se pudo abrir el archivo.", exact=False)).not_to_be_visible(timeout=10000)
    screenshot(page, "indice-recargado", device)

    page.evaluate("delete state.projects[0].rooms.find(room => room.name === 'Dormitorio ficticio').sections[0].id")
    page.evaluate(CLIPPER_FIXTURE, {"source": CLIPPER_SOURCE, "origin": origin})
    page.evaluate("fixtureFailure = null; fixtureLegacyCapture = true")
    activate(bed.get_by_role("button", name="Abrir Dormitorio ficticio", exact=True), touch)
    activate(detail.get_by_role("button", name="Capturar producto", exact=True), touch)
    expect(capture).to_be_visible()
    link.fill("https://tienda.example.invalid/aplique")
    activate(capture.get_by_role("button", name="Obtener datos", exact=True), touch)
    expect(product).to_have_value("Aplique de muestra")
    assert page.evaluate("""() => {
      const request = fixtureCaptureRequests.find(request => request.action === 'capture');
      const room = fixtureCloud()[0].rooms.find(room => room.name === 'Dormitorio ficticio');
      return Boolean(room.sections[0].id) && request.destination.sectionId === String(room.sections[0].id);
    }""")
    activate(add, touch)
    expect(capture).not_to_be_visible()
    expect(page.locator('[data-shopping-panel="editor"]')).to_have_count(0)
    expect(detail.get_by_text("Aplique de muestra", exact=True)).to_be_visible()
    activate(menu, touch)
    expect(index.get_by_role("heading", name="Listas de compra", exact=True)).to_be_visible()
    expect(index.locator(".dl-card")).to_have_count(5)
    expect(bed).to_contain_text("3 productos")
    expect_visible_image(cover_state(bed, "ready"))
    expect(page.get_by_role("tab", name="PR-9001 Proyecto ficticio", exact=True)).to_have_attribute("aria-selected", "true")

    page.evaluate("fixtureListFlushes = 0")
    activate(index.get_by_role("button", name="Nueva lista", exact=True), touch)
    creator.locator("#nrName").fill("Cortinas")
    activate(creator.get_by_role("button", name="Crear", exact=True), touch)
    activate(detail.get_by_role("button", name="Capturar producto", exact=True), touch)
    link.fill(url)
    activate(capture.get_by_role("button", name="Obtener datos", exact=True), touch)
    expect(product).to_have_value("Lámpara de muestra")
    assert page.evaluate("""() => {
      const last = fixtureCaptureRequests.filter(request => request.action === 'capture').slice(-2);
      const room = fixtureCloud()[0].rooms.find(room => room.name === 'Cortinas');
      return fixtureListFlushes === 1 && room.sections[0].items.length === 0 && last[0].id === last[1].id &&
        last[0].destination.draftRoom?.name === 'Cortinas' && !last[1].destination.draftRoom;
    }""")
    activate(add, touch)
    expect(capture).not_to_be_visible()
    activate(menu, touch)
    expect(index.locator(".dl-card")).to_have_count(6)
    expect(list_card(index, "Cortinas")).to_contain_text("1 producto")


def run():
    if CAPTURES:
        CAPTURES.mkdir(parents=True, exist_ok=True)
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    origin = f"http://127.0.0.1:{port}"
    server = subprocess.Popen(["node", "scripts/dev-server.mjs"], cwd=REPO,
                              env=dict(os.environ, PORT=str(port), SUPABASE_URL=TEST_SUPABASE,
                                       SUPABASE_ANON_KEY="sb_publishable_offline_fixture_only_no_credentials_49"),
                              stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        for _ in range(100):
            try:
                with opener.open(origin, timeout=1) as response:
                    html = response.read().decode()
                assert 'const LS_KEY="moderno_pruebas_chsilowzrtumbcofspwv"' in html
                assert f'const SUPABASE_URL = "{TEST_SUPABASE}"' in html
                break
            except OSError:
                time.sleep(0.05)
        else:
            raise AssertionError("Official isolated server unavailable")
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(executable_path=shutil.which("chromium"), args=["--no-sandbox"])
            tablet = dict(playwright.devices["iPad Pro 11"])
            del tablet["default_browser_type"]
            devices = {"escritorio": {"viewport": {"width": 1440, "height": 900}},
                       "ipad": tablet}
            for device, options in devices.items():
                page = browser.new_page(locale="es-ES", **options)
                page.set_default_timeout(12000)
                errors, writes = [], []
                pending = []
                image_released = False
                page.on("pageerror", lambda error: errors.append(str(error)))

                def release_image():
                    nonlocal image_released
                    image_released = True
                    for request in pending:
                        request.fulfill(content_type="image/webp", body=SOURCE_IMAGE)
                    pending.clear()

                def route(request):
                    url = request.request.url
                    if request.request.method not in {"GET", "HEAD"}:
                        writes.append(url)
                        request.abort()
                    elif url.startswith(TEST_SUPABASE + "/storage/v1/object/sign/archivos/") and url.endswith("?token=offline-fixture"):
                        request.fulfill(content_type="image/webp", body=CAPTURE_IMAGE)
                    elif url == origin + "/fixture-capture.webp":
                        request.fulfill(content_type="image/webp", body=CAPTURE_IMAGE)
                    elif url == origin + "/fixture-slow.webp":
                        if image_released:
                            request.fulfill(content_type="image/webp", body=SOURCE_IMAGE)
                        else:
                            pending.append(request)
                    elif url == origin + "/fixture-failed.webp":
                        request.fulfill(status=404, body="")
                    elif url.startswith(origin + "/"):
                        request.continue_()
                    else:
                        request.abort()

                page.route("**/*", route)
                page.goto(origin, wait_until="domcontentloaded", timeout=45000)
                try:
                    check_list_capture(page, origin, device, release_image)
                except AssertionError:
                    screenshot(page, "fallo-comprobacion", device)
                    raise
                assert not writes, writes
                assert not errors, errors
                print(device, "PASS: índice, miniaturas, lista nueva, reintento sin duplicados, recarga, captura existente y servidor anterior", flush=True)
                page.close()
            browser.close()
    finally:
        server.terminate()
        server.wait(timeout=5)


if __name__ == "__main__":
    run()
