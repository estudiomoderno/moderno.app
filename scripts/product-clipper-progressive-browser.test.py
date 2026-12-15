"""Compare URL capture timing and exercise reviewed, one-cover saves in an isolated browser."""

import argparse
import ast
import base64
import json
import os
import re
import shutil
import socket
import struct
import subprocess
import time
import urllib.parse
import urllib.request
import zlib
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


TEST_REPO = Path(__file__).resolve().parents[1]
TEST_SUPABASE = "https://chsilowzrtumbcofspwv.supabase.co"
SOURCE_NAME = "Silla ficticia de la tienda"
URL = "https://tienda.example.invalid/producto"
STUDY = "28c43e0a-c6e1-4e50-8f4a-08a51b120789"
SOURCE_DELAYS_MS = {"metadata": 240, "preview": [150, 570, 950], "classification": 3600,
                    "legacyUpload": 850, "selectedUpload": 80}


def project_fixture():
    tree = ast.parse((TEST_REPO / "scripts/shopping-loading-browser.test.py").read_text())
    return next(ast.literal_eval(node.value) for node in tree.body if isinstance(node, ast.Assign)
                and any(isinstance(target, ast.Name) and target.id == "fixture_setup" for target in node.targets))


def thumbnail(rgb):
    def chunk(tag, content):
        return struct.pack(">I", len(content)) + tag + content + struct.pack(">I", zlib.crc32(tag + content))

    width = height = 60
    header = struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)
    pixels = (b"\0" + bytes(rgb) * width) * height
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header) + chunk(b"IDAT", zlib.compress(pixels)) + chunk(b"IEND", b"")


IMAGES = [thumbnail(color) for color in [(225, 141, 100), (95, 155, 175), (112, 149, 103)]]
FILE_FIXTURE = """study => {
  ESTUDIO_ID = study;
  fileSignMember = async path => SUPABASE_URL + '/storage/v1/object/sign/archivos/' + path + '?token=offline-fixture';
  _fileRequestCache = null;
}"""

CLIPPER_FIXTURE = """({source, origin, sourceName, images, delays}) => {
  const copy = value => structuredClone(value);
  const blocks = ['compras', 'proyectos'];
  const cloud = Object.fromEntries(blocks.map(block => [block,copy(CLOUD_BLOCKS[block].get())]));
  const captures = new Map(), storage = new Map();
  const stats = window.clipStats = {requests:[], confirmations:[], uploads:[], inserts:[], cancels:[], classification:[]};
  window.clipFailure = null;
  window.clipPreviewFailure = null;
  window.clipHoldThird = false;
  window.clipCloud = () => copy(cloud);
  _cloudBusy = false;
  for (const block of blocks) _cloudHash[block] = canon(cloud[block]);
  cloudFlush = async () => {};
  cloudReadBlock = async block => ({data:{contenido:copy(cloud[block]),updated_at:'version-ficticia'}});
  cloudApplyRemote = (block,contents) => {
    if (!blocks.includes(block)) throw Error('Bloque inesperado: '+block);
    CLOUD_BLOCKS[block].set(copy(contents));
    _cloudHash[block] = canon(contents);
  };
  const sleep = ms => new Promise(resolve => setTimeout(resolve,ms));
  const response = (detail,status=200) => ({ok:status<400,status,json:async()=>copy(detail)});
  const candidateId = index => String(index+1).repeat(64);
  function stagedImage(row,index) {
    const path = ESTUDIO_ID + '/clipper/' + row.id + '/foto-' + (index+1) + '.png';
    if (!storage.has(path)) {
      storage.set(path,index);
      stats.uploads.push({id:row.id,path,index});
    }
    return {storagePath:path,storageUrl:SUPABASE_URL+'/storage/v1/object/public/archivos/'+path,
      contentType:'image/png',previewUrl:origin+'/fixture-preview/'+index+'.png'};
  }
  function target(destination) {
    if (destination.kind === 'biblioteca') return {kind:'biblioteca',items:cloud.compras};
    const project = cloud.proyectos.find(item => String(item.id) === destination.projectId);
    const room = project?.rooms.find(item => String(item.id) === destination.roomId);
    const section = room?.sections.find(item => String(item.id) === destination.sectionId);
    if (!section) throw Error('Destino ficticio desconocido');
    return {kind:'lista',projectName:project.name,roomName:room.name,sectionName:section.name,items:section.items};
  }
  async function absorb(row, revision) {
    stats.confirmations.push({id:row.id, revision:copy(revision)});
    if (row.estado === 'absorbido') return {status:'already_absorbed', itemId:row.item_id};
    if (!revision.confirmed || row.estado !== 'listo') throw Error('La captura no está lista');
    if (window.clipFailure === 'before') throw Error('Error ficticio antes de guardar');
    const destination = target(row.destino);
    let attachments = [];
    if (row.captura.mode === 'cover-only') {
      if (revision.primaryImage) {
        const index = row.captura.images.findIndex(item => item.id === revision.primaryImage);
        if (index < 0) throw Error('Portada opaca no autorizada');
        await sleep(delays.selectedUpload);
        attachments = [stagedImage(row,index)];
      }
    } else {
      attachments = row.captura.images.slice().sort((a,b) => Number(b.storagePath===revision.primaryImage)-Number(a.storagePath===revision.primaryImage));
    }
    const id = 'producto-' + row.id;
    const item = {id, captureId:row.id, name:revision.name, brand:row.destino.brand, cat:revision.category,
      unit:revision.unit, url:row.url, price:revision.useSourcePrice?80:null, qty:1, status:'Borrador',
      img:attachments[0]?.storageUrl || '', files:attachments.map(file=>({name:'Imagen producto',type:file.contentType,data:file.storageUrl}))};
    destination.items.push(item);
    row.item_id = id;
    row.estado = 'absorbido';
    stats.inserts.push({id:row.id, destination:row.destino.kind, item:id});
    if (window.clipFailure === 'after') throw Error('Respuesta ficticia perdida después de guardar');
    return {status:'absorbed',itemId:id};
  }
  const mockFetch = async (endpoint,{body}) => {
    if (endpoint !== '/api/product-clipper.php') throw Error('Petición inesperada: '+endpoint);
    const request = JSON.parse(body).payload;
    stats.requests.push(copy(request));
    const {action,id} = request;
    if (action === 'capture') {
      const {items,...snapshot} = target(request.destination);
      const row = {id,estado:'procesando',destino:request.destination,destino_snapshot:snapshot,url:request.url};
      captures.set(id,row);
      await sleep(delays.metadata);
      row.captura = {fields:{name:{value:sourceName},unit:{value:'ud'},price:{value:'80'},currency:{value:'EUR'}},
        tax:{status:'included'},variant:{verified:true},images:[],dimensions:[],domain:'tienda.example.invalid',
        capturedAt:'2026-12-15T10:00:00Z', suggestions:{category:'Mobiliario'}};
      if (request.mode === 'cover-only') {
        row.captura.mode = 'cover-only';
        row.captura.images = images.map((_,index)=>({id:candidateId(index),mimeType:'image/png'}));
      } else {
        await sleep(Math.max(delays.classification, ...delays.preview) + delays.legacyUpload);
        row.captura.images = images.map((_,index)=>stagedImage(row,index));
      }
      row.estado = 'listo';
      return response({id,estado:row.estado,mode:request.mode,classificationAvailable:request.mode==='cover-only'});
    }
    const row = captures.get(id);
    if (!row) throw Error('Captura desconocida');
    if (action === 'read') return response(row);
    if (action === 'preview') {
      const index = row.captura.images.findIndex(item => item.id === request.imageId);
      if (index < 0) throw Error('Vista previa no autorizada');
      await sleep(delays.preview[index]);
      while (index===2 && window.clipHoldThird && row.estado==='listo') await sleep(20);
      if (row.estado === 'cancelado') return response({error:'Captura cancelada'},409);
      if (window.clipPreviewFailure === index) return response({error:'Miniatura ficticia no disponible'},404);
      return response({src:images[index]});
    }
    if (action === 'classification') {
      await sleep(delays.classification);
      stats.classification.push(id);
      return response({suggestions:{category:'Iluminación',room:'Salón',status:'suggestion'}});
    }
    if (action === 'cancel') {
      if (row.estado === 'absorbido') throw Error('El producto ya está guardado');
      row.estado = 'cancelado';
      stats.cancels.push(id);
      return response({status:'cancelled'});
    }
    if (action === 'confirm') {
      try { return response(await absorb(row,request.revision)); }
      catch (error) { return response({error:error.message},503); }
    }
    throw Error('Acción inesperada: '+action);
  };
  const client = {
    auth: {getSession:async()=>({data:{session:{access_token:'token-ficticio',user:state.sessionUser}}})},
    rpc: async (name,args) => {
      if (name!=='clipper_absorber') throw Error('RPC inesperada');
      try { return {data:await absorb(captures.get(args.p_id),args.p_revision)}; }
      catch (error) { return {error:{message:error.message}}; }
    },
  };
  Object.assign(ProductClipper,new Function('sb','fetch',source+';return ProductClipper;')(client,mockFetch));
}"""


def activate(control, touch):
    if touch:
        control.tap()
    else:
        control.click()


def begin_capture(page, destination, touch):
    if destination == "biblioteca":
        page.evaluate("go('biblioteca')")
        container = page.locator("[data-product-library]")
    else:
        page.evaluate("openRoom(9001,8001)")
        container = page.locator(".studio-project-shopping")
    activate(container.get_by_role("button", name="Capturar producto", exact=True), touch)
    dialog = page.get_by_role("dialog", name="Añadir producto desde URL", exact=True)
    expect(dialog).to_be_visible()
    expect(dialog).to_have_attribute("data-side", "right")
    dialog.get_by_label("Enlace del producto", exact=True).fill(URL)
    fetch_button = dialog.get_by_role("button", name="Obtener datos", exact=True)
    fetch_button.evaluate("""button => button.addEventListener('click',() => {
      const start = performance.now(), root = button.getRootNode();
      const timings = window.captureTimings = {};
      const sample = setInterval(() => {
        const name = root.querySelector('#clip-name');
        const third = root.querySelector('[aria-label="Usar imagen 3 como portada"]');
        if (name && !name.disabled) timings.editable_ms ??= Math.round(performance.now()-start);
        if (third && !third.disabled && third.querySelector('img')?.naturalWidth)
          timings.third_photo_ms ??= Math.round(performance.now()-start);
        if (Object.keys(timings).length === 2 || !button.isConnected) clearInterval(sample);
      }, 12);
    }, {once:true})""")
    activate(fetch_button, touch)
    return dialog


def capture_times(page, dialog, baseline, *, revise=None):
    name = dialog.get_by_label("Nombre", exact=True)
    expect(name).to_have_value(SOURCE_NAME)
    expect(name).to_be_editable()
    third = dialog.get_by_role("button", name="Usar imagen 3 como portada", exact=True)
    if not baseline:
        assert page.evaluate("""() => {
          const id = clipStats.requests.filter(request=>request.action==='capture').at(-1).id;
          return !clipStats.uploads.some(item=>item.id===id) && !clipStats.confirmations.some(item=>item.id===id);
        }""")
    if revise:
        name.fill(revise)
    first = dialog.get_by_role("button", name="Usar imagen 1 como portada", exact=True)
    expect(first).to_be_enabled()
    expect(first).to_have_attribute("aria-pressed", "true")
    expect(first.locator("img")).to_have_js_property("naturalWidth", 60)
    expect(third).to_be_enabled()
    image = third.locator("img")
    expect(image).to_be_visible()
    expect(image).to_have_js_property("naturalWidth", 60)
    if revise:
        expect(name).to_have_value(revise)
    page.wait_for_function("Object.keys(captureTimings).length === 2")
    timings = page.evaluate("captureTimings")
    if not baseline:
        assert timings["editable_ms"] < timings["third_photo_ms"], timings
    return timings


def counters(page):
    return page.evaluate("clipStats")


def load_source(page, source, origin):
    page.evaluate(CLIPPER_FIXTURE, {"source": source, "origin": origin, "sourceName": SOURCE_NAME,
                  "images": ["data:image/png;base64," + base64.b64encode(image).decode() for image in IMAGES],
                  "delays": SOURCE_DELAYS_MS})


def screenshot(page, directory, name):
    if directory:
        page.screenshot(path=directory / f"{name}.png", animations="disabled", scale="css")


def cancel_without_saving(page, touch):
    page.evaluate("window.clipPreviewFailure=1;window.clipHoldThird=true")
    choose = begin_capture(page, "biblioteca", touch)
    name = choose.get_by_label("Nombre", exact=True)
    expect(name).to_be_editable()
    name.fill("Nombre escrito antes de completar la galería")
    second = choose.get_by_role("button", name="Usar imagen 2 como portada", exact=True)
    expect(second).to_have_attribute("data-capture-image-state", "failed")
    expect(second).to_be_disabled()
    third = choose.get_by_role("button", name="Usar imagen 3 como portada", exact=True)
    expect(third).to_be_disabled()
    page.evaluate("window.clipHoldThird=false")
    expect(third).to_be_enabled()
    expect(name).to_have_value("Nombre escrito antes de completar la galería")
    expect(choose.get_by_role("button", name="Guardar en Biblioteca", exact=True)).to_be_enabled()
    activate(choose.get_by_role("button", name="Cancelar", exact=True), touch)
    expect(choose).to_have_count(0)
    page.wait_for_function("clipStats.cancels.length === 1")
    page.evaluate("window.clipPreviewFailure=null")
    state = counters(page)
    assert state["confirmations"] == state["uploads"] == state["inserts"] == []
    assert not page.evaluate("clipCloud().compras.length")


def confirm_review(page, dialog, kind, touch):
    name = dialog.get_by_label("Nombre", exact=True)
    final_name = "Silla guardada en Biblioteca" if kind == "biblioteca" else "Silla guardada en lista"
    expect(name).to_have_value(final_name)
    third = dialog.get_by_role("button", name="Usar imagen 3 como portada", exact=True)
    activate(third, touch)
    expect(third).to_have_attribute("aria-pressed", "true")
    save = dialog.get_by_role("button", name="Guardar en Biblioteca" if kind == "biblioteca" else "Añadir a la lista", exact=True)
    page.evaluate("mode => window.clipFailure=mode", "before" if kind == "biblioteca" else "after")
    before = counters(page)
    activate(save, touch)
    alert = dialog.get_by_role("alert").last
    expect(alert).to_contain_text("Error ficticio antes de guardar" if kind == "biblioteca" else "Respuesta ficticia perdida")
    expect(name).to_have_value(final_name)
    expect(dialog.get_by_label("Enlace del producto", exact=True)).to_have_value(URL)
    expect(third).to_have_attribute("aria-pressed", "true")
    during = counters(page)
    expected_first = 0 if kind == "biblioteca" else 1
    assert len(during["uploads"]) - len(before["uploads"]) == expected_first
    assert len(during["inserts"]) - len(before["inserts"]) == expected_first
    page.evaluate("window.clipFailure=null")
    activate(save, touch)
    expect(dialog).to_have_count(0)
    if kind == "biblioteca":
        editor = page.get_by_role("dialog", name="Editar producto de biblioteca", exact=True)
        expect(editor.get_by_label("Nombre", exact=True)).to_have_value(final_name)
        activate(editor.get_by_role("button", name="Cancelar", exact=True), touch)
        expect(editor).to_have_count(0)
        expect(page.locator("[data-library-product]").filter(has_text=final_name)).to_have_count(1)
    else:
        expect(page.locator(".studio-project-shopping").get_by_text(final_name, exact=True)).to_have_count(1)
    after = counters(page)
    assert len(after["uploads"]) - len(before["uploads"]) == 1
    assert len(after["inserts"]) - len(before["inserts"]) == 1
    requests = after["confirmations"][-2:]
    assert requests[0] == requests[1] and requests[0]["revision"]["primaryImage"] == "3" * 64, requests
    assert after["uploads"][-1]["index"] == 2
    item = page.evaluate("""kind => (kind==='biblioteca' ? state.library : getRoom().r.sections[0].items)
      .find(product=>product.name.startsWith('Silla guardada en'))""", kind)
    assert item["captureId"] == requests[0]["id"] and item["qty"] == 1
    assert len(item["files"]) == 1 and item["img"].endswith("/foto-3.png") and item["files"][0]["data"] == item["img"], item


def verify_reload(page):
    page.wait_for_function("""() => {
      const saved = JSON.parse(localStorage.getItem(LS_KEY))?.state;
      const names = items => (items||[]).filter(item=>item.name.startsWith('Silla guardada en'));
      const library = names(saved?.library), list = names(saved?.projects?.find(project=>project.id===9001)?.rooms?.find(room=>room.id===8001)?.sections[0]?.items);
      return [library,list].every(items=>items.length===1 && items[0].files.length===1 && items[0].img.endsWith('/foto-3.png'));
    }""")
    page.reload(wait_until="domcontentloaded", timeout=45000)
    page.wait_for_function("!!window.ModernoProjectStudio && !!window.ModernoProjectShopping && !!window.ModernoProfileComponent")
    page.evaluate(FILE_FIXTURE, STUDY)
    page.evaluate("""() => {
      _accessRole='admin';_accessLoading=false;
      if(!state.sessionUser)throw Error('La sesión ficticia no se recuperó');
      applySessionUI();showLogin(false);render();ModernoProjectStudio.refresh();
    }""")
    expect(page.locator(".studio-project-shopping").get_by_text("Silla guardada en lista", exact=True)).to_have_count(1)
    page.evaluate("go('biblioteca')")
    expect(page.locator("[data-library-product]").filter(has_text="Silla guardada en Biblioteca")).to_have_count(1)
    quantities = page.evaluate("""() => [state.library,state.projects.find(project=>project.id===9001).rooms.find(room=>room.id===8001).sections[0].items]
      .map(items=>items.filter(item=>item.name.startsWith('Silla guardada en')).map(({qty,files,img})=>[qty,files.length,img.endsWith('/foto-3.png')]))""")
    assert quantities == [[[1,1,True]], [[1,1,True]]], quantities


def exercise(page, baseline, device, destination, touch):
    dialog = begin_capture(page, "lista" if baseline else "biblioteca", touch)
    metrics = capture_times(page, dialog, baseline, revise=None if baseline else "Silla guardada en Biblioteca")
    screenshot(page, destination, f"{'antes-lista' if baseline else 'biblioteca-antes-de-guardar'}-{device}")
    if baseline:
        assert len(counters(page)["uploads"]) == 3
        activate(dialog.get_by_role("button", name="Cancelar", exact=True), touch)
        expect(dialog).to_have_count(0)
        assert counters(page)["inserts"] == []
        return {"lista": metrics}
    confirm_review(page, dialog, "biblioteca", touch)
    dialog = begin_capture(page, "lista", touch)
    list_metrics = capture_times(page, dialog, False, revise="Silla guardada en lista")
    screenshot(page, destination, f"despues-lista-{device}")
    confirm_review(page, dialog, "lista", touch)
    state = counters(page)
    assert len(state["inserts"]) == len(state["uploads"]) == 2 and len(state["confirmations"]) == 4
    assert len([value for value in state["requests"] if value["action"] == "confirm"]) == 4
    assert len(state["cancels"]) == 1 and len({item["id"] for item in state["inserts"]}) == 2
    assert all(value.get("mode") == "cover-only" for value in state["requests"] if value["action"] == "capture")
    for saved in state["inserts"]:
        previews = [value["imageId"] for value in state["requests"] if value["id"] == saved["id"] and value["action"] == "preview"]
        assert sorted(previews) == [str(index) * 64 for index in (1, 2, 3)], previews
    verify_reload(page)
    return {"biblioteca": metrics, "lista": list_metrics}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--repo", default=TEST_REPO, type=Path)
    parser.add_argument("--baseline", action="store_true")
    parser.add_argument("--captures", type=Path)
    args = parser.parse_args()
    if args.captures:
        args.captures.mkdir(parents=True, exist_ok=True)
    source = (args.repo / "app/product-clipper.js").read_text()
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    origin = f"http://127.0.0.1:{port}"
    server = subprocess.Popen(["node", "scripts/dev-server.mjs"], cwd=args.repo, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                              env=dict(os.environ, PORT=str(port), SUPABASE_URL=TEST_SUPABASE,
                                       SUPABASE_ANON_KEY="sb_publishable_isolated_product_capture_fixture"))
    metrics = {}
    try:
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        for _ in range(100):
            try:
                with opener.open(origin, timeout=1) as response:
                    assert "moderno_pruebas_chsilowzrtumbcofspwv" in response.read().decode()
                break
            except OSError:
                time.sleep(.05)
        else:
            raise AssertionError("Isolated development server unavailable")
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(executable_path=shutil.which("chromium"), args=["--no-sandbox"])
            expect.set_options(timeout=12000)
            tablet = dict(playwright.devices["iPad Pro 11"])
            del tablet["default_browser_type"]
            for device, options in (("escritorio", {"viewport":{"width":1440,"height":960}}), ("ipad", tablet)):
                page = browser.new_page(locale="es-ES", reduced_motion="reduce", **options)
                page.set_default_timeout(12000)
                touch = device == "ipad"
                errors, writes = [], []
                page.on("pageerror", lambda error: errors.append(str(error)))

                def route(request_route):
                    request = request_route.request
                    if request.method not in ("GET", "HEAD"):
                        writes.append(request.method)
                        request_route.abort()
                    elif "vchk" in urllib.parse.parse_qs(urllib.parse.urlsplit(request.url).query):
                        request_route.abort()
                    elif request.url.startswith(origin + "/fixture-preview/"):
                        index = int(request.url.rsplit("/", 1)[-1].split(".")[0])
                        request_route.fulfill(content_type="image/png", body=IMAGES[index])
                    elif request.url.startswith(TEST_SUPABASE + "/storage/v1/object/sign/archivos/" + STUDY + "/clipper/"):
                        photo = re.search(r"/foto-([1-3])\.png\?token=offline-fixture$", request.url)
                        assert photo, request.url
                        request_route.fulfill(content_type="image/png", body=IMAGES[int(photo[1])-1])
                    elif request.url.startswith(origin + "/"):
                        request_route.continue_()
                    else:
                        request_route.abort()

                page.route("**/*", route)
                page.goto(origin, wait_until="domcontentloaded", timeout=45000)
                page.wait_for_function("!!window.ModernoProjectStudio && !!window.ModernoProjectShopping && !!window.ModernoProfileComponent", timeout=45000)
                page.evaluate(project_fixture())
                page.evaluate(FILE_FIXTURE, STUDY)
                load_source(page, source, origin)
                if not args.baseline:
                    cancel_without_saving(page,touch)
                timings = exercise(page, args.baseline, device, args.captures, touch)
                assert not writes and not errors, (writes, errors)
                metrics[device] = timings
                print(f"{device} {'BASELINE' if args.baseline else 'PASS'} {timings}", flush=True)
                page.close()
            browser.close()
            if args.captures:
                (args.captures / ("tiempos-antes.json" if args.baseline else "tiempos-despues.json")).write_text(
                    json.dumps({"fuente_ficticia_ms":SOURCE_DELAYS_MS,"navegador":metrics}, indent=2) + "\n")
    finally:
        server.terminate()
        server.wait(timeout=5)


if __name__ == "__main__":
    main()
