import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';import Catalog from '../app/catalog-core.js';
const source=fs.readFileSync(new URL('../app/catalog-ui.js',import.meta.url),'utf8');
function context(){
 const item={id:8,name:'Partida',price:40,unit:'ud',tipo:'Partida',cat:'Obra'},inputs={};
 const ctx={window:{},state:{catalog:[item],draft:{kind:'presupuesto',lines:[Catalog.line(item)]},_catSel:{8:1}},ESTUDIO_ID:'a',_accessRole:'admin',ModernoCatalog:Catalog,ModernoDaily:{escape:s=>s},fmt:String,unitLabel:String,byBrand:x=>x,ico:()=>'',catPickCount(){},persistNow(){},cloudDirty(){},render(){},closeModal(){},modal(html){ctx.html=html;},toast(m){ctx.messages.push(m);},messages:[],askConfirm(a,b,fn){ctx.confirm=fn;},document:{getElementById(id){return inputs[id]??= {value:''};}},inputs};
 vm.createContext(ctx);vm.runInContext(source+';globalThis.ui=CatalogUI;',ctx);return ctx;
}
function changedLine(c){
 const draft=c.state.draft,old=draft.lines[0];
 const line=c.ui.lineFromFields(old,{name:'Partida',price:'60',qty:'1',cost:'',desc:'',cap:'Obra',unit:'ud',provider:''});
 return {draft,old,line};
}
test('budget and new invoice can propose a catalog price without changing the catalog or original line',()=>{
 for(const kind of ['presupuesto','factura']){
  const c=context();c.state.draft.kind=kind;
  const {draft,old,line}=changedLine(c);
  const choice=c.ui.priceChoice(draft,old,line);
  assert.ok(choice.intent);
  assert.equal(old.price,40);
  assert.equal(line.price,60);
  assert.equal(line.catalogPriceIntent,undefined);
  assert.equal(c.state.catalog[0].price,40);
 }
});
test('collaborator and issued invoice do not offer catalog update',()=>{
 for(const change of [c=>c._accessRole='colaborador',c=>Object.assign(c.state.draft,{kind:'factura',editRef:'FC-1'})]){
  const c=context();change(c);
  const {draft,old,line}=changedLine(c);
  assert.equal(c.ui.priceChoice(draft,old,line),null);
  assert.equal(line.price,60);
  assert.equal(line.catalogPriceIntent,undefined);
 }
});
test('delete archives historical source but rejects changed study or item',()=>{const c=context();c.ui.remove(8);c.confirm();assert.equal(Catalog.search(c.state.catalog).length,0);assert.equal(c.state.catalogArchive[0].price,40);assert.equal(c.state.catalog[0].id,8);for(const change of [c=>c.ESTUDIO_ID='b',c=>c.state.catalog[0].price=99]){const c=context();c.ui.remove(8);change(c);c.confirm();assert.equal(c.state.catalog[0].archived,undefined);}});
test('picker refuses stale prices and changed draft instead of copying unseen values',()=>{for(const change of [c=>c.state.catalog[0].price=99,c=>c.ESTUDIO_ID='b',c=>c.state.draft={lines:[]}]){const c=context();c.ui.openPicker();change(c);const count=c.state.draft.lines.length;c.ui.add();assert.equal(c.state.draft.lines.length,count);assert.ok(c.messages.length);}});
test('picker copies selected items with explicit snapshots',()=>{const c=context();c.ui.openPicker();c.ui.add();assert.equal(c.state.draft.lines.length,2);assert.equal(c.state.draft.lines[1].catalogSource.id,8);assert.equal(c.state.draft.lines[1].price,40);});
test('service costs and sales are editable only by the study administrator and do not change document snapshots',()=>{
 const c=context();c.canView=()=>true;c.state.view='catalogo';
 const item=c.state.catalog[0];
 Object.assign(item,{code:'30.001',brand:'both',tipo:'Servicio',catalogImport:'test',subcat:'Grupo',price:null,priceStatus:'revisar',cost:null});
 const initial=JSON.stringify(c.state.draft);
 const data=c.ui.gridData();
 c._accessRole='colaborador';
 assert.equal(data.onSave(item.id,{cost:23,price:98},item),false);
 c._accessRole='admin';
 assert.equal(data.onSave(item.id,{cost:-1,price:98},item),false);
 assert.equal(data.onSave(item.id,{cost:23,price:98},item),true);
 assert.equal(data.onSave(item.id,{cost:45},item),false);
 const edited=c.state.catalog[0];
 assert.equal(edited.cost,23);
 assert.equal(Catalog.saleOf(edited),98);
 assert.equal(edited.subcat,'Grupo');
 assert.equal(c.ui.gridData().onSave(item.id,{price:null},edited),true);
 assert.equal(c.state.catalog[0].cost,23);
 assert.equal(c.state.catalog[0].priceStatus,'revisar');
 assert.equal(JSON.stringify(c.state.draft),initial);
});
