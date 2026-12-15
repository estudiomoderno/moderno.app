"""Measure one ordinary edit against real Chromium storage and an isolated RPC fixture."""

import argparse
from contextlib import contextmanager, ExitStack
from copy import deepcopy
from hashlib import sha256
import json
import os
from pathlib import Path
import socket
import statistics
import subprocess
import time
import urllib.request

from playwright.sync_api import sync_playwright


SUPABASE_URL = 'https://save-benchmark-fixture.supabase.co'
CDN = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2'
STUB = """window.supabase = {createClient(url) {
  if (url !== 'https://save-benchmark-fixture.supabase.co') throw Error('Unexpected environment');
  return {
    auth: {getSession: async () => ({data:{session:null}}), onAuthStateChange: () => ({data:{subscription:{unsubscribe(){}}}})},
    rpc(name,args) {
      const call = signal => fetch('/__save-benchmark-rpc', {method:'POST', headers:{'content-type':'application/json'},
        body:JSON.stringify({name,args}), signal}).then(response => response.json());
      return {then: (resolve,reject) => call().then(resolve,reject), abortSignal: call};
    },
  };
}};"""

SEED = """({projects,products,padding,user}) => {
  if (!sb) throw Error('Fixture transport unavailable');
  clearTimeout(_saveT);clearTimeout(_cloudT);clearTimeout(_cloudRetryT);
  ESTUDIO_ID='save-benchmark-study';_cloudLoadedStudy=ESTUDIO_ID;
  state.sessionUser={id:user,mail:user+'@example.invalid',name:'Autor ficticio'};
  state.onboarded=true;state.myRole='admin';_accessRole='admin';_accessLoading=false;
  _cloudUserId=state.sessionUser.id;
  state.view='proyectos';state.brandFilter='all';BRAND.cm.name='Estudio ficticio';
  state.account.name='Estudio ficticio';state.notifs=[];
  state.projects=Array.from({length:projects},(_,p)=>({
    id:9001+p,num:'PR-'+(9001+p),name:'Proyecto ficticio '+p,brand:'cm',status:'Activo',client:'Cliente ficticio',
    tasks:[],files:[],rooms:[{id:'room-'+p,name:'Salón ficticio',kind:'estancia',sections:[{
      id:'general-'+p,name:'General',items:Array.from({length:products},(_,i)=>({id:'i-'+p+'-'+i,
        name:'Producto ficticio '+i,sku:'FIC-'+i,qty:1,unit:'ud',price:25.5,supplier:'Proveedor ficticio',
        desc:('Descripcion del producto ficticio '+i+'. ').repeat(padding)}))
    }]}],
  }));
  state.clients=[{id:'client-1',brand:'cm',type:'Cliente',name:'Cliente ficticio',mail:'cliente@example.invalid'}];
  state.library=[];state.catalog=[];state.docs=[];state.entries=[];state.invoices=[];state.quotes=[];state.borradores=[];
  CatalogUI.trySeed=()=>{};
  const rows={};
  for(const [block,adapter] of Object.entries(CLOUD_BLOCKS)){
    const canonValue=canon(adapter.get());
    const contenido=JSON.parse(canonValue);
    rows[block]={bloque:block,contenido,updated_at:'v0',rol:'admin'};
    _cloudHash[block]=canonValue;_cloudSeen[block]='v0';_cloudCount[block]=blockCount(contenido);
  }
  return rows;
}"""

OBSERVE = """() => {
  window.saveBench={trial:null};
  const record=efficiencyMetrics.record;
  efficiencyMetrics.record=function(name,measurement){
    const trial=saveBench.trial;
    if(trial&&name==='local'&&measurement.ok!==false&&trial.localMs==null){
      trial.localMs=performance.now()-trial.start;
      trial.storageBytesUtf16=measurement.bytes;
      trial.storage=ModernoPendingArchive.pointer(localStorage.getItem(LS_KEY))?'IndexedDB':'localStorage';
    }
    return record.call(this,name,measurement);
  };
  const tag=syncTag;
  syncTag=function(mode,...args){
    const trial=saveBench.trial;
    if(trial&&mode==='ok'&&_cloudSeen.proyectos!==trial.baseVersion&&trial.cloudMs==null)
      trial.cloudMs=performance.now()-trial.start;
    return tag(mode,...args);
  };
}"""

EDIT = """({quantity,item=0}) => {
  const trial=saveBench.trial={start:performance.now(),baseVersion:_cloudSeen.proyectos};
  state.projects[0].rooms[0].sections[0].items[item].qty=quantity;
  persistSoon();
  trial.dispatchMs=performance.now()-trial.start;
}"""


def encoded(value):
    return json.dumps(value, ensure_ascii=False, separators=(',', ':')).encode()


def apply_delta(value, operations):
    updated = deepcopy(value)
    for operation in operations:
        path = operation['path']
        parent = updated
        for key in path[:-1]:
            parent = parent[int(key) if isinstance(parent, list) else key]
        key = path[-1] if path else None
        if path and isinstance(parent, list):
            key = int(key)
        if operation['op'] == 'splice':
            target = parent[key] if path else updated
            start = operation['index']
            target[start:start + operation['delete']] = deepcopy(operation['items'])
        elif operation['op'] == 'remove':
            del parent[key]
        elif path:
            parent[key] = deepcopy(operation['value'])
        else:
            updated = deepcopy(operation['value'])
    return updated


class RpcFixture:
    def __init__(self, origin, delay_ms):
        self.origin = origin
        self.delay = delay_ms / 1000
        self.rows = {}
        self.calls = []
        self.revision = 0

    def seed(self, rows):
        self.rows = rows
        self.calls.clear()
        self.revision = 0

    def serve(self, route):
        url = route.request.url
        if url == CDN:
            route.fulfill(content_type='application/javascript', body=STUB)
        elif url == self.origin + '/__save-benchmark-rpc' and route.request.method == 'POST':
            request = route.request.post_data_buffer
            payload = json.loads(request)
            response = encoded(self.rpc(payload['name'], payload['args']))
            self.calls.append({'rpc': payload['name'], 'requestBytes': len(request), 'responseBytes': len(response)})
            time.sleep(self.delay)
            route.fulfill(content_type='application/json', body=response)
        elif url.startswith(self.origin + '/') and route.request.method in ('GET', 'HEAD'):
            route.continue_()
        else:
            route.abort()

    def rpc(self, name, args):
        assert args['p_estudio'] == 'save-benchmark-study', args['p_estudio']
        if name in ('app_leer_versiones', 'app_leer_bloques'):
            rows = [self.rows[block] for block in (args.get('p_bloques') or self.rows) if block in self.rows]
            if name == 'app_leer_versiones':
                rows = [{key: row[key] for key in ('bloque', 'updated_at', 'rol')} for row in rows]
            return {'data': rows}
        if name not in ('app_guardar_lote', 'app_guardar_lote_delta'):
            raise AssertionError(f'Unexpected RPC {name}')
        changes = args['p_cambios']
        if any(change['base'] != self.rows[change['bloque']]['updated_at'] for change in changes):
            return {'error': {'code': 'PT409', 'message': 'Conflicto de versión ficticio'}}
        self.revision += 1
        saved = []
        for change in changes:
            block = change['bloque']
            row = self.rows[block]
            row['contenido'] = (apply_delta(row['contenido'], change['cambios']) if 'cambios' in change else change['contenido'])
            row['updated_at'] = f'v{self.revision}'
            saved.append({'bloque': block, 'updated_at': row['updated_at']})
        return {'data': saved}


@contextmanager
def isolated_server(repo):
    with socket.socket() as available:
        available.bind(('127.0.0.1', 0))
        port = available.getsockname()[1]
    origin = f'http://127.0.0.1:{port}'
    server = subprocess.Popen(['node', 'scripts/dev-server.mjs'], cwd=repo, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                              env=dict(os.environ, PORT=str(port), SUPABASE_URL=SUPABASE_URL,
                                       SUPABASE_ANON_KEY='sb_publishable_save_benchmark_fixture_no_credentials'))
    try:
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        for _ in range(120):
            try:
                with opener.open(origin, timeout=1) as response:
                    assert 'moderno_pruebas_save-benchmark-fixture' in response.read().decode()
                break
            except OSError:
                time.sleep(.05)
        else:
            raise RuntimeError('No se pudo iniciar el entorno local aislado')
        yield origin
    finally:
        server.terminate()
        server.wait(timeout=5)


def open_device(browser, transport, fixture, user='autor'):
    context = browser.new_context(viewport={'width': 1440, 'height': 900}, locale='es-ES')
    context.route('**/*', transport.serve)
    page = context.new_page()
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(transport.origin, wait_until='load')
    rows = page.evaluate(SEED, {**fixture, 'user': user})
    page.evaluate(OBSERVE)
    page.evaluate("async()=>{persistNow({sync:false});if(_localWrite)await _localWrite;clearTimeout(_saveT)}")
    return context, page, rows, errors


def measure(page, transport, quantity):
    transport.calls.clear()
    page.evaluate(EDIT, {'quantity': quantity})
    page.wait_for_function('saveBench.trial.localMs!=null && saveBench.trial.cloudMs!=null', timeout=30000)
    trial = page.evaluate('()=>{const result={...saveBench.trial};saveBench.trial=null;return result}')
    page.wait_for_timeout(150)
    saved = page.evaluate("""async()=>{
      if(_localWrite)await _localWrite;
      const state=JSON.parse(await ModernoPendingArchive.resolve(localStorage,LS_KEY,pendingArchiveStore())).state;
      return state.projects[0].rooms[0].sections[0].items[0].qty;
    }""")
    values = transport.rows['proyectos']['contenido'][0]['rooms'][0]['sections'][0]['items'][0]
    assert values['qty'] == saved == quantity, (values['qty'], saved, quantity)
    calls = transport.calls.copy()
    return {**trial, 'rpc': calls, 'requestBytes': sum(call['requestBytes'] for call in calls),
            'responseBytes': sum(call['responseBytes'] for call in calls)}


def benchmark(browser, transports, fixture, repeats):
    pages = []
    with ExitStack() as devices:
        for transport in transports:
            context, page, rows, errors = open_device(browser, transport, fixture)
            devices.callback(context.close)
            transport.seed(rows)
            pages.append((page, transport, errors, len(encoded(rows['proyectos']['contenido'])), []))
        for run in range(repeats + 1):
            for page, transport, errors, _, samples in (pages if run % 2 == 0 else reversed(pages)):
                result = measure(page, transport, 2 + run)
                assert not errors, errors
                if run:
                    samples.append(result)
        return [{'fixture': fixture, 'projectBlockBytes': size, 'repeats': samples,
                 'medianMs': {metric: round(statistics.median(result[metric] for result in samples), 1)
                              for metric in ('dispatchMs', 'localMs', 'cloudMs')}}
                for _, _, _, size, samples in pages]


def recovery(browser, transport):
    fixture = {'projects': 3, 'products': 4, 'padding': 4}
    first, a, rows, errors_a = open_device(browser, transport, fixture)
    transport.seed(rows)
    second, b, _, errors_b = open_device(browser, transport, fixture, user='otro-autor')
    online = """value=>{
      Object.defineProperty(navigator,'onLine',{configurable:true,value});
      dispatchEvent(new Event(value?'online':'offline'));
    }"""
    try:
        a.evaluate(online, False)
        a.evaluate(EDIT, {'quantity': 7})
        a.wait_for_function('saveBench.trial.localMs!=null')
        assert a.evaluate("syncView().label!=='Guardado en nube'&&saveBench.trial.cloudMs==null")
        assert not transport.calls, transport.calls

        b.evaluate(EDIT, {'quantity': 9, 'item': 1})
        b.wait_for_function('saveBench.trial.cloudMs!=null')
        assert transport.rows['proyectos']['contenido'][0]['rooms'][0]['sections'][0]['items'][1]['qty'] == 9

        reopened = first.new_page()
        reopened.goto(transport.origin, wait_until='load')
        plan = reopened.evaluate("""async rows=>{
          if(!_resumed||!_resumeRaw)throw Error('Missing resumed snapshot');
          const raw=_resumeRaw;
          const parsed=JSON.parse(raw),project=parsed.state.projects[0];
          const build=user=>ModernoPendingRecovery.plan(raw,rows,{study:'save-benchmark-study',user,role:'admin'},
            {canonical:canon,merge:ModernoSync.mergeSavedData});
          const good=build('autor');
          return {localQty:project.rooms[0].sections[0].items[0].qty,status:good.status,wrongOwner:build('otro-autor').status,
            merged:good.changes.proyectos?.[0].rooms[0].sections[0].items.slice(0,2).map(item=>item.qty)};
        }""", list(transport.rows.values()))
        reopened.close()
        assert plan == {'localQty': 7, 'status': 'pending', 'wrongOwner': 'other-owner', 'merged': [7, 9]}, plan

        a.evaluate(online, True)
        a.wait_for_function('saveBench.trial.cloudMs!=null')
        await_both = '[7,9].every((qty,i)=>state.projects[0].rooms[0].sections[0].items[i].qty===qty)'
        assert a.evaluate(await_both)
        b.evaluate('async()=>{await cloudPoll()}')
        b.wait_for_function(await_both)
        assert not errors_a and not errors_b, (errors_a, errors_b)
        return {'offlineCopyRecovered': True, 'wrongOwnerRejected': True, 'bothContextsMerged': True, 'plan': plan,
                'rpc': transport.calls.copy()}
    finally:
        second.close()
        first.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--repo', type=Path, default=Path(__file__).resolve().parents[1])
    parser.add_argument('--label', required=True)
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--baseline', type=Path, help='Alternate measurements against this checkout in the same browser')
    parser.add_argument('--baseline-output', type=Path)
    parser.add_argument('--baseline-label', default='base')
    parser.add_argument('--repeats', type=int, default=5)
    parser.add_argument('--delay-ms', type=int, default=20)
    parser.add_argument('--recovery', action='store_true')
    options = parser.parse_args()
    if bool(options.baseline) != bool(options.baseline_output) or options.repeats < 1:
        parser.error('Use --baseline and --baseline-output together, and use at least one repeat.')
    targets = [(options.repo, options.label, options.output)]
    if options.baseline:
        targets.insert(0, (options.baseline, options.baseline_label, options.baseline_output))
    results = [{
        'label': label, 'repeatsPerSize': options.repeats, 'delayMsPerRpc': options.delay_ms,
        'source': {file: sha256((repo / file).read_bytes()).hexdigest()
                   for file in ('app/index.html', 'app/pending-archive.js', 'app/save-efficiency.js')},
    } for repo, label, _ in targets]

    def write_results():
        for (_, _, output), result in zip(targets, results):
            output.parent.mkdir(parents=True, exist_ok=True)
            output.write_text(json.dumps(result, indent=2, ensure_ascii=False) + '\n')

    with ExitStack() as servers, sync_playwright() as playwright:
        transports = [RpcFixture(servers.enter_context(isolated_server(path.resolve())), options.delay_ms)
                      for path, _, _ in targets]
        browser = playwright.chromium.launch(executable_path='/usr/bin/chromium',
            args=['--no-sandbox', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'])
        for size, fixture in [('small', {'projects': 3, 'products': 4, 'padding': 4}),
                              ('large', {'projects': 12, 'products': 400, 'padding': 36})]:
            measured = benchmark(browser, transports, fixture, options.repeats)
            for result, samples in zip(results, measured):
                result[size] = samples
                print(result['label'], size, samples['medianMs'], flush=True)
        write_results()
        if options.recovery:
            for result, transport in zip(results, transports):
                result['recovery'] = recovery(browser, transport)
                print(result['label'], 'recovery: offline copy, owner and reconnect verified', flush=True)
        browser.close()
    write_results()


if __name__ == '__main__':
    main()
