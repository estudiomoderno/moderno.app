import test from 'node:test';
import assert from 'node:assert/strict';
import C from '../app/catalog-core.js';
const item={id:7,name:'Instalación de enchufe',code:'ELE.01.01',tipo:'Partida',cat:'Electricidad',unit:'ud',price:45,cost:null,brand:'both',synonyms:['punto de luz'],desc:'Incluye mecanismo'};
const cfg=()=>({catalog:[structuredClone(item)],account:{name:'Estudio privado'},docs:[{id:8}],other:{keep:true}});
test('search accents, codes, synonyms, filters and products',()=>{
 const items=[item,{...item,id:8,tipo:'Producto'},{...item,id:9,extra:true,cat:'Otra'}];
 assert.deepEqual(C.search(items,{q:'instalacion ELE.01',brand:'cm'}).map(x=>x.id),[7,9]);
 assert.equal(C.search(items,{q:'punto luz',view:'usual'}).length,1);
 assert.equal(C.search(items,{view:'extras',family:'Otra'}).length,1);
});
test('null price never becomes zero; exact snapshots preserve price and unknown cost',()=>{
 assert.throws(()=>C.line({...item,price:null}),/medición/);
 assert.equal(C.line({...item,price:null},{unitPrice:0}).price,0);
 const l=C.line(item);assert.equal(l.cost,null);assert.equal(l.desc,item.desc);assert.equal(l.catId,7);
 item.price=60;assert.equal(l.price,45);item.price=45;
});
test('variant is explicit and retains its own scope and price',()=>{
 const c={...item,variants:[{code:'ELE.02',name:'Otro alcance',desc:'Solo montaje',price:20}]};
 const l=C.line(c,{variantCode:'ELE.02'});assert.equal(l.price,20);assert.equal(l.desc,'Solo montaje');
 assert.throws(()=>C.priceIntent(l,c,25,'ud',{role:'admin',studyId:'a'}),/variante/);
});
test('price intent requires exact ID, admin, current snapshot and same unit',()=>{
 const l=C.line(item),context={role:'admin',studyId:'a'};
 assert.throws(()=>C.priceIntent({...l,catId:8},item,50,'ud',context),/exacto/);
 assert.throws(()=>C.priceIntent(l,item,50,'ud',{...context,role:'colaborador'}),/administrador/);
 assert.throws(()=>C.priceIntent(l,item,50,'m2',context),/unidad/);
 assert.throws(()=>C.priceIntent(l,{...item,price:46},50,'ud',context),/cambió/);
});
test('draft intent does not mutate config; save affects only selected price',()=>{
 const config=cfg(),before=structuredClone(config),l=C.line(item),ctx={role:'admin',studyId:'a'};
 l.catalogPriceIntent=C.priceIntent(l,item,50,'ud',ctx);l.price=50;
 assert.deepEqual(config,before);
 const next=C.applyPriceIntents(config,[l],ctx);assert.equal(next.catalog[0].price,50);assert.equal(next.catalog[0].cost,null);assert.deepEqual(next.docs,before.docs);assert.deepEqual(config,before);
 assert.deepEqual(C.applyPriceIntents(config,[],ctx),config);
});
test('stale, cross-study and conflicting repeated lines are rejected',()=>{
 const l=C.line(item),ctx={role:'admin',studyId:'a'};l.catalogPriceIntent=C.priceIntent(l,item,50,'ud',ctx);l.price=50;
 assert.throws(()=>C.applyPriceIntents({...cfg(),catalog:[{...item,price:49}]},[l],ctx),/ha cambiado/);
 assert.throws(()=>C.applyPriceIntents(cfg(),[l],{...ctx,studyId:'b'}),/Revisa/);
 assert.throws(()=>C.applyPriceIntents(cfg(),[l,{...l,price:51,catalogPriceIntent:null}],ctx),/distintos/);
});
test('replacement archives old resolver input and keeps unrelated config unchanged',()=>{
 const config=cfg(),before=structuredClone(config),tpl={version:'es-1',locale:'es-ES',items:[item]};
 assert.throws(()=>C.replacement(config,tpl,{studyId:'a',verifiedStudyId:'b'}),/verificar/);
 const next=C.replacement(config,tpl,{studyId:'a',verifiedStudyId:'a',reservedIds:[-1,-2]});
 assert.equal(next.catalog.find(c=>!c.archived).id,-3);assert.equal(next.catalog[0].id,7);assert.equal(next.catalog[0].archived,true);assert.deepEqual(next.docs,config.docs);assert.deepEqual(next.account,config.account);assert.deepEqual(config,before);
 assert.equal(C.displaySource({catId:7},next).desc,item.desc);assert.equal(C.displaySource({name:item.name},next).id,7);
 const restored=C.restoreCatalog({...next,account:{name:'Nuevo nombre'}},config,next.catalogSeed);assert.deepEqual(restored.catalog,config.catalog);assert.equal(restored.account.name,'Nuevo nombre');
});
test('remote unit change after local save cannot merge with a proposed price',()=>{const base={catalog:[{id:8,price:40,unit:'ud'}]},local={catalog:[{id:8,price:60,unit:'ud'}]};assert.throws(()=>C.validatePriceMerge(base,local,{catalog:[{id:8,price:40,unit:'m2'}]}),/Conflicto/);assert.throws(()=>C.validatePriceMerge(base,local,{catalog:[]}),/Conflicto/);assert.doesNotThrow(()=>C.validatePriceMerge(base,local,{catalog:[{id:8,price:40,unit:'ud',name:'Nombre revisado'}]}));});

test('workbook rows retain exact codes, notes, units and require a price for listed review rows',()=>{
 const pending={...item,id:32,code:'01.032',name:'Maquinaria',itemType:'Maquinaria / medios aux.',desc:'Con descripción',unit:'jor',price:0,priceStatus:'revisar'};
 assert.deepEqual(C.search([pending],{q:'DESCRIPCION',type:pending.itemType,unit:'jor',review:'pending'}),[pending]);
 assert.throws(()=>C.line(pending),/precio positivo/);
 assert.throws(()=>C.line(pending,{unitPrice:0}),/precio positivo/);
 const line=C.line(pending,{unitPrice:120});
 assert.equal(line.code,'01.032');
 assert.equal(line.unit,'jor');
 assert.equal(line.desc,pending.desc);
 assert.equal(line.price,120);
 assert.equal(pending.price,0);
});

test('a repeated workbook import preserves custom edits and historical links without adding records',()=>{
 const template={version:'es-obra',locale:'es-ES',sourceSha256:'test-fixture',items:[{...item,id:12,code:'02.012',name:'Partida nueva',catalogImport:'test-fixture'}]};
 const before={...cfg(),catalogArchive:[{...item,price:35}],catalog:[item,{...item,id:9,tipo:'Producto'}]};
 const options={studyId:'a',verifiedStudyId:'a',reservedIds:[-1,-2]};
 const next=C.replacement(before,template,options);
 const after={...next,catalog:next.catalog.map(row=>row.id===-3?{...row,price:75}:row)};
 assert.deepEqual(C.replacement(after,template,options),after);
 assert.equal(after.catalogArchive.length,1);
 assert.equal(after.catalog.find(row=>row.id===9).archived,undefined);
 assert.equal(C.displaySource({catId:7},after).price,35);
 assert.equal(C.displaySource({name:'Partida nueva'},after),undefined);
 assert.throws(()=>C.replacement(after,{...template,sourceSha256:'different'},options),/origen/);
 assert.throws(()=>C.replacement(before,{...template,items:[template.items[0],{...item,code:'02.012'}]},options),/duplicados/);
});
test('workbook v3 updates exact codes in place, preserving referenced source and refusing edited rows',()=>{
 const studyId='fixture',options={studyId,verifiedStudyId:studyId,firstId:-10};
 const original={code:'01.001',name:'Puesta a punto',unit:'m',desc:'',tipo:'Partida',price:18,priceStatus:'orientativo',notes:'Referencia estimada 2026 (Andalucía)',catalogImport:'old'};
 const previous={version:'v2',locale:'es-ES',sourceSha256:'old',items:[original]};
 const before=C.replacement({},previous,options);
 const document=C.line(before.catalog[0],{unitPrice:37});
 const update={...original,unit:'ml',desc:'Puesta a punto de prueba',cost:18,price:null,
  priceStatus:'medicion',costReview:false,notes:null,catalogImport:'new'};
 const workbook={...previous,version:'v3',sourceSha256:'new',items:[update]};
 const after=C.updateWorkbook(before,workbook,previous,{...options,referencedIds:['-10']});
 assert.equal(C.search(after.catalog).length,1);
 assert.deepEqual(after.catalog[0],{...update,id:-10,brand:'both'});
 assert.equal(C.displaySource(document,after).unit,'m');
 assert.equal(document.price,37);
 assert.equal(document.desc,'');
 assert.deepEqual(C.updateWorkbook(after,workbook,previous,options),after);
 assert.throws(()=>C.updateWorkbook({...before,catalog:[{...before.catalog[0],price:40}]},workbook,previous,options),/conciliación/);
});

test('cost edits reconcile breakdown independently of sale and copy both values into new lines',()=>{
 const item={id:50,name:'Puesta a punto',code:'01.001',unit:'m2',price:null,cost:null,costReview:true};
 assert.throws(()=>C.line(item),/precio de venta/);
 const costOnly=C.editCosts(item,{cost:9});
 assert.equal(costOnly.cost,9);
 assert.equal(costOnly.costReview,true);
 const resolved=C.editCosts({...item,...costOnly},{labor:10,materials:1.75});
 assert.deepEqual(resolved,{cost:11.75,costBreakdown:{labor:10,materials:1.75,equipment:null},costReview:false});
 assert.throws(()=>C.editCosts({...item,...resolved},{cost:13}),/suma del desglose/);
 const line=C.line({...item,...resolved,price:31});
 assert.deepEqual({unit:line.unit,cost:line.cost,price:line.price},{unit:'m2',cost:11.75,price:31});
 assert.equal(C.normalizeUnit('m²'),'m2');
 assert.equal(C.catalogUnitLabel('mt3'),'m³');
 assert.equal(C.cleanNotes('Referencia estimada 2026 (Andalucía); Partida alzada: depende del proyecto'),'Partida alzada: depende del proyecto');
});
