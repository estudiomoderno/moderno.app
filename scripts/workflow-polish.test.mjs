import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
const source=fs.readFileSync(new URL('../app/workflow-polish.js',import.meta.url),'utf8');
const html=fs.readFileSync(new URL('../app/index.html',import.meta.url),'utf8');
const search=html.slice(html.indexOf('function financeSearchText()'),html.indexOf('function invoiceRows()'));
function setup(){let writes=0;const c=vm.createContext({state:{account:{},customCats:['Luz','Muebles'],library:[],sessionUser:{id:'a'}},ESTUDIO_ID:'one',_accessRole:'admin',persistSoon(){writes++},render(){},document:{activeElement:null},V:{querySelectorAll:()=>[]},matchMedia:()=>({matches:true}),fmt:n=>String(n),financeChartDate:value=>String(value||'')});vm.runInContext(search+source+';globalThis.api=WorkflowPolish',c);return {c,api:c.api,writes:()=>writes};}
test('category order persists in account and refuses non-admin changes',()=>{const {c,api,writes}=setup();api.categoryMove('Muebles',0);assert.deepEqual(JSON.parse(JSON.stringify(c.state.account.libraryCategoryOrder)),['Muebles','Luz']);assert.equal(writes(),1);c._accessRole='member';api.categoryMove('Luz',0);assert.equal(writes(),1);c.state.account={};assert.equal(api.categoryOrder(['Muebles','Luz'])[0],'Luz');});
test('forecast filters accents and month without modifying payment rows',()=>{const {api,c}=setup();const rows=[{p:{name:'Reforma Ático'},h:{concept:'Entrega',due:'2026-09-21',amount:15}},{p:{name:'Reforma Ático'},h:{concept:'Entrega',due:'2026-10-21',amount:20}}];const before=JSON.stringify(rows);api.forecastChange('month','2026-09');c.state.financeSearch='atico';assert.equal(api.forecastRows(rows).length,1);assert.equal(JSON.stringify(rows),before);api.forecastChange('anchor','2026-10-01');assert.equal(api.forecastRows(rows)[0].h.amount,20);});
test('forecast preferences isolated by study and day calendar contains one date',()=>{const {api,c}=setup();api.forecastChange('view','dia');api.forecastChange('anchor','2026-09-21');const html=api.forecastCalendar([]);assert.equal((html.match(/<section /g)||[]).length,1);assert.match(html,/forecast-calendar-scroll/);c.ESTUDIO_ID='two';assert.equal(api.forecastState().view,'lista');assert.equal(api.forecastState().month,'');});
test('all inline scripts compile with the new navigation helpers',()=>{const html=fs.readFileSync(new URL('../app/index.html',import.meta.url),'utf8');for(const m of html.matchAll(/<script(?![^>]*src=)[^>]*>([\s\S]*?)<\/script>/g))new vm.Script(m[1]);});
test('contact switch replaces only listing and never rerenders shell',()=>{const {api,c}=setup();let replaced=0,rendered=0;const table={};c.render=()=>rendered++;c.vAgenda=()=>'<table></table>';c.document.createElement=()=>({querySelector:()=>table});c.V.querySelector=()=>({replaceWith:n=>{assert.equal(n,table);replaced++;}});api.contact('Proveedores');assert.equal(replaced,1);assert.equal(rendered,0);assert.equal(c.state.agendaTab,'Proveedores');});
test('forecast shares the main search without a second field',()=>{
 assert.doesNotMatch(source+html,/Buscar pago previsto|forecast-search|forecastControls/);
 const {c,api}=setup();
 const rows=[{p:{num:'PR-15',client:'Mónica',name:'Reforma'},h:{concept:'Primer cobro'}}];
 for(const value of ['pr-15','monica','reforma','cobro','']){
  c.state.financeSearch=value;
  assert.equal(api.forecastRows(rows).length,1);
 }
 c.state.financeSearch='ausente';
 assert.equal(api.forecastRows(rows).length,0);
});
