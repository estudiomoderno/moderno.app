"""Update button on the official isolated server; no real service calls or records."""
from pathlib import Path
import json,os,socket,subprocess,time,urllib.request,sys
from urllib.parse import urlsplit,parse_qs
from playwright.sync_api import sync_playwright,expect
repo=Path(__file__).resolve().parents[1]
output=Path(sys.argv[1]) if len(sys.argv)>1 else None
if output:output.mkdir(parents=True,exist_ok=True)
html=(repo/'app/index.html').read_text();native=html[html.index('async function prepareAppReload('):html.index('async function applyAppUpdate(')]
test_supabase='https://chsilowzrtumbcofspwv.supabase.co'
with socket.socket() as sock:sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
origin=f'http://127.0.0.1:{port}'
server=subprocess.Popen(['node','scripts/dev-server.mjs'],cwd=repo,env=dict(os.environ,PORT=str(port),SUPABASE_URL=test_supabase,SUPABASE_ANON_KEY='sb_publishable_offline_fixture_only_no_credentials_49'),stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
opener=urllib.request.build_opener(urllib.request.ProxyHandler({}))
setup="""()=>{
 if(sb!==null)throw Error('Backend must be disabled');
 state.sessionUser={id:'fixture',mail:'fixture@example.invalid',name:'Persona ficticia'};state.onboarded=true;state.myRole='admin';_accessRole='admin';_accessLoading=false;
 state.account.name='Estudio ficticio';state.account.apiToken='';state.account.billContacts=[];state.projects=[];state.clients=[];state.library=[];state.catalog=[];state.entries=[];state.invoices=[];state.quotes=[];state.docs=[];state.notifs=[];
 BRAND.cm.name='Estudio ficticio';ESTUDIO_ID='estudio-ficticio';applySessionUI();drawBrandSwitch();showLogin(false);go('proyectos');
 for(const b of Object.keys(CLOUD_BLOCKS))_cloudHash[b]=canon(CLOUD_BLOCKS[b].get());
 window.records=()=>JSON.stringify({projects:state.projects,library:state.library,quotes:state.quotes,invoices:state.invoices,account:state.account});window.baseline=records();
}"""


def isolate(page, writes):
    def route(request):
        if not request.request.url.startswith(origin + "/"):
            request.abort()
            return
        if request.request.method not in ("GET", "HEAD"):
            writes.append(request.request.method)
            request.abort()
            return
        if "vchk" in parse_qs(urlsplit(request.request.url).query):
            request.fulfill(status=200, content_type="text/html", body='<script>const MODERNO_VER="v99.0.0";</script>')
            return
        request.continue_()

    page.route("**/*", route)


def fill_native_local_storage(page):
    result = page.evaluate("""() => {
      let index=0, lastError;
      for(let size=65536;size>=8;size>>=1){
        while(true){
          try{localStorage.setItem('__update_test_quota_'+index,'x'.repeat(size));index++;}
          catch(error){lastError=error.name;break;}
        }
      }
      try{localStorage.setItem('__update_test_quota_probe','y'.repeat(2048));return 'unexpected-success';}
      catch(error){return {count:index, error:error.name, fillerError:lastError};}
    }""")
    assert result["count"] > 0 and result["error"] == result["fillerError"] == "QuotaExceededError", result


def free_native_local_storage(page):
    page.evaluate("""() => {
      for(const key of Object.keys(localStorage))if(key.startsWith('__update_test_quota_'))localStorage.removeItem(key);
    }""")


def allow_restored_fixture(page):
    page.wait_for_function("window.ModernoProfileComponent && !document.documentElement.classList.contains('app-boot')")
    page.evaluate("""() => {
      if(sb!==null||!state.sessionUser)throw Error('No se recuperó la sesión ficticia');
      _accessRole='admin';_accessLoading=false;applySessionUI();render();
    }""")


def click_update_and_wait(page):
    previous_url = page.url
    page.get_by_role("button", name="Actualizar ahora", exact=True).click()
    page.wait_for_url(lambda url: url != previous_url and "v" in parse_qs(urlsplit(url).query), timeout=10000)
    allow_restored_fixture(page)


def verify_native_failure_and_draft(browser, width):
    context = browser.new_context(viewport={"width": width, "height": 900}, locale="es-ES")
    try:
        page = context.new_page()
        errors, writes = [], []
        page.on("pageerror", lambda error: errors.append(str(error)))
        isolate(page, writes)
        page.goto(origin, wait_until="domcontentloaded")
        page.wait_for_function("window.ModernoProfileComponent && !document.documentElement.classList.contains('app-boot')")
        page.evaluate(setup)
        page.evaluate("""() => {
          state.clients=[
            {name:'Ana Ficticia',type:'Cliente',brand:'cm',num:'Cliente - 1'},
            {name:'Bruno Ficticio',type:'Cliente',brand:'cm',num:'Cliente - 2'},
          ];
          state.invoices=[{ref:'FC-0042',brand:'cm',client:'Ana Ficticia',clientIdx:0,lines:[{name:'Instalación ficticia',qty:1,unit:'ud',price:40}],
            date:'2026-12-09',due:'2027-01-05',iva:{on:true,pct:21},irpf:{on:false,pct:0},disc:{on:false,pct:0},total:48.4,sub:40}];
          state.fView=state.qView=state.draft=null;
          go('agenda');persistNow({sync:false});
        }""")
        agenda = page.locator("[data-agenda-grid]")
        search = agenda.get_by_role("searchbox", name="Buscar contactos", exact=True)
        ana = agenda.get_by_role("button", name="Ana Ficticia", exact=True)
        bruno = agenda.get_by_role("button", name="Bruno Ficticio", exact=True)
        expect(ana).to_be_visible()
        expect(bruno).to_be_visible()
        if not search.is_visible():
            agenda.get_by_role("button", name="Buscar contactos", exact=True).click()
        expect(search).to_be_visible()
        assert page.evaluate("!_saveErr")
        old_copy = page.evaluate("localStorage.getItem(LS_KEY)")
        fill_native_local_storage(page)
        search.press_sequentially("Ana", delay=20)
        expect(search).to_have_value("Ana")
        expect(ana).to_be_visible()
        expect(bruno).to_have_count(0)
        search.fill("")
        expect(search).to_have_value("")
        expect(bruno).to_be_visible()
        assert page.evaluate("(old)=>!_saveErr && localStorage.getItem(LS_KEY)===old", old_copy)
        free_native_local_storage(page)
        assert page.evaluate("Object.hasOwn(state,'agQ') && state.agQ===''")
        page.evaluate("versionSentinel()")
        click_update_and_wait(page)
        expect(ana).to_be_visible()
        expect(bruno).to_be_visible()
        if not search.is_visible():
            agenda.get_by_role("button", name="Buscar contactos", exact=True).click()
        expect(search).to_have_value("")
        assert page.evaluate("!_saveErr")

        page.evaluate("go('facturas')")
        page.get_by_role("button", name="Opciones de FC-0042", exact=True).click()
        page.get_by_role("menuitem", name="Editar", exact=True).click()
        editor = page.locator(".finance-document-editor")
        expect(editor.get_by_role("heading", name="Editando FC-0042", exact=True)).to_be_visible()
        legend = editor.get_by_role("textbox", name="Leyenda", exact=True)
        first_edit = "Leyenda inicial ficticia."
        legend.fill(first_edit)
        page.wait_for_function("text=>JSON.parse(localStorage.getItem(LS_KEY)).state.draft.legend===text", arg=first_edit)
        old_copy = page.evaluate("localStorage.getItem(LS_KEY)")
        document_marker = page.evaluate("window.updateFixtureDocument=crypto.randomUUID()")
        before_url = page.url
        page.evaluate("versionSentinel()")
        bar = page.locator("#verBar")
        update = bar.get_by_role("button", name="Actualizar ahora", exact=True)
        expect(update).to_be_visible()

        cdp = context.new_cdp_session(page)
        cdp.send("Storage.overrideQuotaForOrigin", {"origin": origin, "quotaSize": 1024})
        quota = cdp.send("Storage.getUsageAndQuota", {"origin": origin})
        assert quota["overrideActive"] and quota["quota"] == 1024, quota
        fill_native_local_storage(page)
        failed_edit = "Borrador ficticio cuando el navegador se queda sin espacio. " * 24
        latest_edit = "Última edición ficticia escrita después del aviso. " * 26
        legend.fill(failed_edit)
        page.wait_for_function("_saveErr && !_localWrite && !_localRepair")
        assert page.evaluate("(old)=>localStorage.getItem(LS_KEY)===old", old_copy)
        update.click()

        recovery = bar.get_by_role("alert")
        download = recovery.get_by_role("button", name="Descargar cambios actuales", exact=True)
        retry = recovery.get_by_role("button", name="Reintentar guardado", exact=True)
        expect(bar).to_contain_text("copia")
        if output:
            page.screenshot(path=str(output / f"copia-fallida-factura-{width}.png"), animations="disabled")
        expect(download).to_be_visible()
        expect(retry).to_be_visible()
        expect(recovery).to_have_attribute("data-slot", "alert")
        expect(recovery).to_contain_text("Actualización en pausa")
        assert page.url == before_url and page.evaluate("window.updateFixtureDocument") == document_marker
        expect(legend).to_have_value(failed_edit)

        legend.fill(latest_edit)
        page.wait_for_function("_saveErr && !_localWrite && !_localRepair")
        previous_revision = page.evaluate("_localRevision")
        retry.click()
        page.wait_for_function("revision=>_localRevision>revision && _saveErr && !_localWrite && !_localRepair", arg=previous_revision)
        expect(download).to_be_visible()
        assert page.url == before_url and page.evaluate("window.updateFixtureDocument") == document_marker
        with page.expect_download() as downloaded:
            download.click()
        backup = json.loads(downloaded.value.path().read_text())
        assert downloaded.value.suggested_filename.startswith("moderno-cambios-actuales-")
        assert backup["state"]["draft"]["editRef"] == "FC-0042" and backup["state"]["draft"]["legend"] == latest_edit
        assert not backup["state"]["invoices"][0].get("legend")

        cdp.send("Storage.overrideQuotaForOrigin", {"origin": origin})
        free_native_local_storage(page)
        retry.click()
        page.wait_for_function("""async text => {
          if(_saveErr || _localWrite || _localRepair)return false;
          const copy=JSON.parse(await ModernoPendingArchive.resolve(localStorage,LS_KEY,pendingArchiveStore()));
          return copy.state.draft?.legend===text;
        }""", arg=latest_edit)
        expect(legend).to_have_value(latest_edit)
        expect(bar.locator("#verBarStatus")).to_contain_text("Copia local verificada")
        expect(update).to_be_focused()
        assert page.url == before_url and page.evaluate("window.updateFixtureDocument") == document_marker

        page.on("dialog", lambda dialog: dialog.accept() if dialog.type == "beforeunload" else dialog.dismiss())
        click_update_and_wait(page)
        assert not page.evaluate("window.updateFixtureDocument")
        expect(editor).to_have_count(0)
        page.get_by_role("button", name="Recuperar borrador local", exact=True).click()
        expect(editor.get_by_role("heading", name="Editando FC-0042", exact=True)).to_be_visible()
        expect(legend).to_have_value(latest_edit)
        assert page.evaluate("!state.invoices[0].legend")
        assert page.evaluate("sb===null") and not errors and not writes, (errors, writes)
        print(width, "PASS Agenda search cleared and app updated; native quota error, newest draft downloaded, retry without reload and explicit recovery after updating", flush=True)
    finally:
        context.close()


try:
 for attempt in range(100):
  try:
   with opener.open(origin,timeout=1) as response:assert 'moderno_pruebas_chsilowzrtumbcofspwv' in response.read().decode()
   break
  except OSError:time.sleep(.05)
 else:raise AssertionError('Official isolated server did not start')
 with sync_playwright() as p:
  browser=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox'])
  for width in [1440,390]:
   page=browser.new_page(viewport={'width':width,'height':900},locale='es-ES');errors=[];writes=[]
   page.on('pageerror',lambda e:errors.append(str(e)))
   isolate(page,writes);page.goto(origin+'/?fixture=kept',wait_until='networkidle');page.evaluate(setup);page.evaluate('versionSentinel()')
   button=page.get_by_role('button',name='Actualizar ahora',exact=True);status=page.locator('#verBarStatus')
   expect(button).to_be_visible();assert page.locator('#verBar').count()==1
   # Native guard with only its cloud transport mocked; actual app SDK stays null.
   page.evaluate("source=>{prepareAppReload=new Function('sb',source+';return prepareAppReload;')({});cloudFlush=async()=>{for(const b of Object.keys(CLOUD_BLOCKS))_cloudHash[b]=canon(CLOUD_BLOCKS[b].get());};_cloudConflicts={proyectos:{fixture:true}};}",native)
   button.click();expect(status).to_contain_text('Hay cambios pendientes');expect(status).to_be_visible();expect(button).to_be_enabled();assert page.evaluate('records()===baseline')
   bounds=button.bounding_box();assert bounds['x']>=0 and bounds['x']+bounds['width']<=width,bounds
   assert page.locator('#verBarStatus').evaluate('(e)=>e.getBoundingClientRect().bottom<=innerHeight')
   if output:page.screenshot(path=str(output/f'update-blocked-{width}.png'),full_page=True)
   # Actual click waits for the active save, then performs a real cache-busting navigation.
   page.evaluate('_cloudConflicts={};_cloudBusy=true;window.beforeUpdateHash=location.hash;')
   before_hash=page.evaluate('beforeUpdateHash');before_save_url=page.url;button.click();expect(page.locator('#verBarBtn')).to_be_disabled()
   assert page.url==before_save_url
   page.evaluate('_cloudBusy=false')
   page.wait_for_url(lambda url:'v=' in urlsplit(url).query,timeout=10000)
   assert parse_qs(urlsplit(page.url).query)['fixture']==['kept'];assert urlsplit(page.url).fragment==before_hash.removeprefix('#')
   page.wait_for_load_state('networkidle');page.evaluate(setup);page.evaluate('versionSentinel()')
   # Fill real Chromium localStorage with fictional old copies until the current snapshot fails.
   page.evaluate("""async()=>{
     window.realWriteCurrent=ModernoPendingArchive.writeCurrent;
     ModernoPendingArchive.writeCurrent=async()=>{throw new DOMException('Fictional unavailable live storage','QuotaExceededError');};
     window.expectedCopies=[];
     for(let i=0;i<30;i++){
       const key=LS_KEY+'_pendiente_'+(2000000000000+i),raw=JSON.stringify({v:1,fixture:i,padding:'x'.repeat(400000)});
       try{localStorage.setItem(key,raw);expectedCopies.push([key,raw]);}catch(e){break;}
     }
     if(!expectedCopies.length)throw Error('No quota fixture');
     state.account.quotaFixture='current-memory-'+ 'y'.repeat(800000);window.currentCopy=JSON.stringify([state,BRAND,wsOrder]);
     _localRepairAfter=Date.now()+30000;persistNow();if(_localWrite)await _localWrite;if(!_saveErr)throw Error('Real quota failure was not reproduced');
     window.fixtureCopyCount=expectedCopies.length;
   }""")
   # Archive failure must preserve originals and the in-memory record, without navigating.
   page.evaluate("""source=>{
     prepareAppReload=new Function('sb',source+';return prepareAppReload;')({});
     cloudFlush=async()=>{for(const b of Object.keys(CLOUD_BLOCKS))_cloudHash[b]=canon(CLOUD_BLOCKS[b].get());};
     window.realArchive=cloudArchivePendingCopies;cloudArchivePendingCopies=async()=>{throw Error('fictional unavailable archive');};
     window.beforeQuotaUpdate=location.href;
   }""",native)
   page.get_by_role('button',name='Actualizar ahora',exact=True).click()
   expect(page.locator('#verBarStatus')).to_contain_text('Descarga los cambios actuales')
   recovery=page.locator('#verBar').get_by_role('alert')
   expect(recovery.get_by_role('button',name='Descargar cambios actuales',exact=True)).to_be_visible()
   expect(recovery.get_by_role('button',name='Reintentar guardado',exact=True)).to_be_visible()
   assert page.evaluate("location.href===beforeQuotaUpdate&&JSON.stringify([state,BRAND,wsOrder])===currentCopy&&expectedCopies.every(([k,v])=>localStorage.getItem(k)===v)")
   if output:page.screenshot(path=str(output/f'update-local-failure-{width}.png'),full_page=True)
   # Restore verified expanded storage, allow archiving if needed, and confirm every copy survives the real reload.
   count=page.evaluate("cloudArchivePendingCopies=realArchive;ModernoPendingArchive.writeCurrent=realWriteCurrent;fixtureCopyCount")
   before_quota_url=page.url
   page.get_by_role('button',name='Actualizar ahora',exact=True).click()
   try:page.wait_for_url(lambda url:url!=before_quota_url,timeout=10000)
   except Exception:
     print('Quota update diagnostic',page.evaluate("({status:document.getElementById('verBarStatus')?.textContent,error:_saveErr,busy:_cloudBusy,changed:syncHasChanges(),copies:syncCopyKeys().map(k=>({length:localStorage.getItem(k)?.length})),modal:!!document.querySelector('.overlay.open,dialog[open]'),draft:SettingsUI.dirty()})"),flush=True)
     raise
   page.wait_for_load_state('networkidle')
   result=page.evaluate("""async count=>{
     const snapshot=JSON.parse(await ModernoPendingArchive.resolve(localStorage,LS_KEY,pendingArchiveStore()));
     if(snapshot.state.account.quotaFixture!=='current-memory-'+ 'y'.repeat(800000))throw Error('Current snapshot was lost');
     for(let i=0;i<count;i++){
       const key=LS_KEY+'_pendiente_'+(2000000000000+i),expected=JSON.stringify({v:1,fixture:i,padding:'x'.repeat(400000)});
       const stored=localStorage.getItem(key);if(stored!==expected&&stored!==ModernoPendingArchive.marker(key))throw Error('Historical copy changed without a verified pointer');
       if(await ModernoPendingArchive.resolve(localStorage,key,pendingArchiveStore())!==expected)throw Error('Old copy differs');
     }
     return {copies:count,current:true};
   }""",count)
   print(width,'PASS real quota, archive failure preserves all originals, verified current IndexedDB copy, historical originals or verified pointers, actual reload:',result,flush=True)
   page.evaluate(setup);page.evaluate('versionSentinel()')
   # The real settings wrapper must report the draft reason and preserve the entered value.
   page.evaluate("SettingsUI.open('estudio')")
   field=page.get_by_role('textbox',name='Tipo de estudio',exact=True);field.fill('Borrador ficticio conservado')
   page.get_by_role('button',name='Actualizar ahora',exact=True).click()
   expect(page.locator('#verBarStatus')).to_contain_text('cambios de Ajustes');expect(field).to_have_value('Borrador ficticio conservado');assert page.evaluate('SettingsUI.dirty()')
   if output:page.screenshot(path=str(output/f'update-settings-draft-{width}.png'),full_page=True)
   assert page.evaluate('sb===null');assert not writes,writes;assert not errors,errors
   print(width,'PASS: visible reason, retry enabled, waiting for save, real update navigation with query/hash retained, settings draft preserved; no remote writes',flush=True)
   page.close()
   verify_native_failure_and_draft(browser,width)
  browser.close()
finally:server.terminate();server.wait(timeout=5)
