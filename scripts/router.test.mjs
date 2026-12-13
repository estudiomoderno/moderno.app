import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';
const router=createRequire(import.meta.url)('../app/router.js');
const parse=url=>{const u=new URL(url,'https://app.example.invalid');return router.parse(u);};
test('every Spanish view round trips through localized path',()=>{for(const view of Object.keys(router.locales.es)){const path=router.path({view});assert.equal(parse(path).view,view);assert.ok(path.startsWith('/es/'));}});
test('legacy hashes and unprefixed routes preserve their destinations',()=>{assert.equal(parse('/#/proyectos').view,'proyectos');assert.equal(parse('/proyectos').view,'proyectos');assert.equal(parse('/index.html#/calendario').view,'calendario');assert.equal(parse('/es/proyectos?filter=a').view,'proyectos');assert.equal(parse('/es/').view,'home');});
test('project room and presentation identifiers round trip',()=>{for(const view of ['proyecto','estancia','presedit']){const path=router.path({view,project:123,detail:456});const r=parse(path);assert.equal(r.view,view);assert.equal(r.project,123);if(view!=='proyecto')assert.equal(r.detail,456);}assert.equal(parse('/es/proyecto/no'),null);assert.equal(parse('/es/proyecto/1/estancia/bad'),null);});
test('settings link directly to their sections and preserve the original entry',()=>{
 for(const settingsSection of ['preferencias','cuenta','integraciones','estudio','equipo','facturacion','impuestos']){
  const path=router.path({view:'ajustes',settingsSection});
  assert.equal(path,'/es/ajustes/'+settingsSection);
  assert.deepEqual(parse(path),{locale:'es',view:'ajustes',settingsSection});
 }
 assert.deepEqual(parse('/es/ajustes'),{locale:'es',view:'ajustes'});
 assert.equal(parse('/es/ajustes/desconocido'),null);
});
test('legacy integration links open the account center with a canonical URL',()=>{
 const route={locale:'es',view:'ajustes',settingsSection:'integraciones'};
 for(const path of ['/integraciones','/es/integraciones','/#/integraciones'])assert.deepEqual(parse(path),route);
 assert.equal(router.path({view:'integraciones'}),'/es/ajustes/integraciones');
 assert.equal(router.path(route),'/es/ajustes/integraciones');
 assert.equal(parse('/es/plugins').view,'plugins');
});
test('retired project trial paths are no longer application routes',()=>{
 for(const path of ['/es/pruebas','/#/pruebas','/es/vista-proyecto','/es/pruebas/proyecto-demo'])assert.equal(parse(path),null);
});
test('portal tokens, endpoints and OAuth are excluded from clean app routing',()=>{for(const path of ['/#/cliente/TestToken','/#/obra/TestToken/planos','/cliente/TestToken','/api/test','/auth/callback','/storage/file','/es/obra/token'])assert.equal(parse(path),null);assert.equal(router.authCallback(new URL('https://x.invalid/#access_token=secret')),true);assert.equal(router.authCallback(new URL('https://x.invalid/?code=secret')),true);assert.equal(router.authCallback(new URL('https://x.invalid/#/proyectos')),false);assert.equal(parse('/fr/proyectos'),null);assert.throws(()=>router.path({locale:'fr',view:'proyectos'}));});
const html=readFileSync(new URL('../app/index.html',import.meta.url),'utf8');
test('legacy Office resolves to the first authorized submenu after access is known',()=>{
 assert.equal(parse('/es/oficina').view,'oficina');
 assert.equal(parse('/#/oficina').view,'oficina');
 let granted=new Set(['oficina','agenda','informes','documentos','biblioteca','catalogo']);
 const c={_accessLoading:true,ModernoRouter:router,canView:view=>granted.has(view)};
 vm.createContext(c);vm.runInContext(html.slice(html.indexOf('function resolveOfficeView('),html.indexOf('function go(view, arg)')),c);
 assert.equal(c.resolveOfficeView('oficina'),'oficina');
 c._accessLoading=false;
 assert.equal(c.resolveOfficeView('oficina'),'agenda');
 granted.delete('agenda');granted.delete('informes');granted.add('presupuestos');
 assert.equal(c.resolveOfficeView('oficina'),'presupuestos');
 granted.delete('presupuestos');granted.delete('documentos');
 assert.equal(c.resolveOfficeView('oficina'),'biblioteca');
 granted.delete('oficina');
 assert.equal(c.resolveOfficeView('oficina'),'home');
});
test('initial normalization replaces history, navigation pushes, rerender does not push',()=>{const calls=[],location={protocol:'https:',pathname:'/',search:'',hash:'#/proyectos'};const c={location,history:{replaceState(_,__,url){calls.push(['replace',url]);location.pathname=url;location.hash='';},pushState(_,__,url){calls.push(['push',url]);location.pathname=url;location.hash='';}},state:{view:'proyectos'},ModernoRouter:router,_wantCliToken:null,_wantProject:null,_accessLoading:false,_routingBack:false,_navDepth:0};vm.createContext(c);vm.runInContext(html.slice(html.indexOf('let _routeReady=false;'),html.indexOf('function routeAuthRedirect()')),c);c.routeWrite();c.routeWrite();c.state.view='calendario';c.routeWrite();c.routeWrite();assert.deepEqual(calls,[['replace','/es/proyectos'],['push','/es/calendario']]);c._wantProject=1;c.state.view='proyectos';c.routeWrite();assert.equal(calls.length,2);});
test('back navigation keeps the current editor until the shared confirmation accepts',()=>{
 let confirmed,restored=false,back=0;
 const c={state:{view:'presupuestos'},draftEditing:()=>true,draftDirty:()=>true,routeWrite(){restored=true},
  draftExitModal(view,detail,leave){assert.equal(view,'presupuestos');confirmed=leave;},
  history:{back(){back++;}},routeParse(){assert.fail('the route changed before confirmation');},go(){assert.fail('the editor closed');}};
 vm.createContext(c);vm.runInContext(html.slice(html.indexOf('function routeHistory(){'),html.indexOf("window.addEventListener('popstate',routeHistory);")),c);
 c.routeHistory();assert.ok(restored);assert.equal(back,0);confirmed();assert.equal(back,1);
});
test('view fade does not rerun on saves and respects reduced motion',()=>{let animations=0,reduced=false;const c={ESTUDIO_ID:'test-study',_accessRole:'admin',_accessLoading:false,clearSearchTexts(){},ModernoBrands:{resetSearch(){}},OrdersDashboard:{resetSearch(){}},WorkflowPolish:{forecastState:()=>({})},state:{view:'proyectos',currentProject:null,currentRoom:null},V:{setAttribute(){},animate(){animations++;return {cancel(){}};}},__origRender(){},persistSoon(){},roomsHint(){},routeWrite(){},matchMedia:()=>({matches:reduced})};vm.createContext(c);vm.runInContext(html.slice(html.indexOf("let _lastVisualRoute=''"),html.indexOf('window.addEventListener("beforeunload", persistNow);')),c);c.render();c.render();assert.equal(animations,0);c.state.view='calendario';c.render();c.render();assert.equal(animations,1);reduced=true;c.state.view='proyectos';c.render();assert.equal(animations,1);});
test('OAuth uses established root callback and restores pending project plus parameters',()=>{let stored,returned,parsed=false;const c={location:{origin:'https://app.example.invalid',pathname:'/es/proyecto/501',search:'?vista=lista',hash:''},ModernoRouter:router,URL,URLSearchParams,sessionStorage:{setItem(_,v){stored=v},getItem(){return stored},removeItem(){stored=null}},history:{replaceState(_,__,v){returned=v}},routeParse(){parsed=true}};vm.createContext(c);vm.runInContext(html.slice(html.indexOf('function routeAuthRedirect()'),html.indexOf('/* Atrás:')),c);assert.equal(c.routeAuthRedirect(),'https://app.example.invalid/');assert.equal(stored,'/es/proyecto/501?vista=lista');c.location.pathname='/';c.location.search='?code=ficticio';c.routeAuthReturn();assert.equal(returned,'/es/proyecto/501?vista=lista&code=ficticio');assert.equal(stored,null);assert.equal(parsed,true);});
test('project detail route survives loading and resolves without creating data',()=>{const c={state:{projects:[],view:'home'},ModernoRouter:router,location:{pathname:'/es/proyecto/501/estancia/42',hash:''},document:{documentElement:{}},_wantProject:null};vm.createContext(c);vm.runInContext(html.slice(html.indexOf('function routeParse(){'),html.indexOf('function routeHistory(){')),c);c.routeParse();assert.equal(c._wantProject,501);c.state.projects=[{id:501,rooms:[{id:42}]}];c.routeParse();assert.equal(c._wantProject,null);assert.equal(c.state.view,'estancia');assert.equal(c.state.currentRoom,42);});
