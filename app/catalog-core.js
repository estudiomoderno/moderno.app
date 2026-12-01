/* Pure catalog operations. No network, implicit initialization or document mutation. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.ModernoCatalog=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 const copy=x=>JSON.parse(JSON.stringify(x));
 const norm=x=>String(x??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ').trim();
 const price=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0;
 const active=c=>c&&c.tipo!=='Producto'&&!c.archived;
 const itemType=c=>c.itemType||c.tipo||'Servicio';
 const needsReview=c=>c?.priceStatus==='revisar'||c?.costReview===true;
 const units=[
  ['m2','m²','Metro cuadrado'],['ud','ud','Unidad'],['ml','ml','Metro lineal'],
  ['m3','m³','Metro cúbico'],['h','h','Hora'],['jor','jor','Jornada'],['kg','kg','Kilogramo'],
  ['mes','mes','Mes'],['kW','kW','Kilovatio'],['%','%','Porcentaje'],
  ['pa','pa','Partida alzada'],['t','t','Tonelada'],
 ];
 const unitAliases=new Map(Object.entries({
  'm':'ml','metros lineales':'ml','m²':'m2','mt2':'m2','m³':'m3','mt3':'m3',
  'unidad':'ud','uds':'ud','hora':'h','jornada':'jor','kw':'kW',
 }));
 const normalizeUnit=value=>unitAliases.get(norm(value))||units.find(([key])=>norm(key)===norm(value))?.[0]||String(value??'').trim();
 const catalogUnitLabel=value=>units.find(([key])=>key===normalizeUnit(value))?.[1]||value||'ud';
 const cleanNotes=value=>String(value??'').replace(/Referencia estimada 2026 \(Andalucía\)/gi,'').replace(/^[\s.;|]+|[\s;|]+$/g,'')||null;
 const breakdownKeys=['labor','materials','equipment'];
 function breakdownTotal(parts){
  const amounts=breakdownKeys.map(key=>parts?.[key]).filter(price);
  if(!amounts.length)return null;
  const total=amounts.reduce((sum,value)=>sum+value,0);
  return Number.isFinite(total)?Number(total.toPrecision(15)):Infinity;
 }
 const costOf=item=>breakdownTotal(item?.costBreakdown)??item?.cost??null;
 function editCosts(item,changes){
  const parts=Object.fromEntries(breakdownKeys.map(key=>[key,
   Object.hasOwn(changes,key)?changes[key]:item?.costBreakdown?.[key]??null]));
  const total=breakdownTotal(parts), previously=breakdownTotal(item?.costBreakdown);
  const oldCost=costOf(item), requested=Object.hasOwn(changes,'cost')?changes.cost:oldCost;
  if([requested,...Object.values(parts)].some(value=>value!==null&&!price(value))||total===Infinity){
   throw Error('Introduce importes de coste válidos');
  }
  if(total!==null&&requested!==oldCost&&(requested===null||Math.abs(requested-total)>1e-8)){
   throw Error('El coste debe coincidir con la suma del desglose. Ajusta la mano de obra, los materiales o la maquinaria.');
  }
  const cost=total??(previously!==null&&requested===oldCost?null:requested);
  return {cost,costBreakdown:parts,costReview:total===null&&(item?.costReview===true||cost===null&&(!item||previously!==null))};
 }
 function search(items,{q='',family='',type='',unit='',review='',view='all',brand}={}){
  const tokens=norm(q).split(' ').filter(Boolean);
  return (items||[]).filter(c=>active(c)&&(!family||c.cat===family)&&(!type||itemType(c)===type||(c.tipo===type&&['Servicio','Partida'].includes(type)))&&
   (!unit||c.unit===unit)&&(!review||(review==='pending')===needsReview(c))&&
   (view!=='usual'||!c.extra)&&(view!=='extras'||c.extra)&&(!brand||c.brand===brand||c.brand==='both')&&
   tokens.every(t=>norm([c.code,c.name,c.desc,c.cat,c.subcat,...(c.synonyms||[]),...(c.sourceCodes||[])].join(' ')).includes(t)));
 }
 function line(c,{unitPrice,variantCode}={}){
  if(!active(c))throw Error('Elige un servicio o partida activo');
  const v=variantCode?(c.variants||[]).find(x=>x.code===variantCode):null;
  if(variantCode&&!v)throw Error('La variante ya no existe');
  const p=unitPrice??(v?v.price:c.price);
  if(!price(p))throw Error('Revisa la medición e introduce un precio de venta antes de añadir la partida');
  if(c.priceStatus==='revisar'&&!(unitPrice>0))throw Error('Revisa el coste e introduce un precio positivo antes de añadir la partida');
  // Explicit strings also prevent legacy fallback from changing this document later.
  return {name:v?.name||c.name,code:v?.code||c.code||'',desc:v?.desc||c.desc||'',cap:c.cat||((c.tipo||'Servicio')==='Servicio'?'Servicios':'Partidas de obra'),catId:c.id,
   catalogSource:{id:c.id,code:c.code||'',variantCode:variantCode||null,price:c.price??null,unit:c.unit||'ud'},qty:1,unit:c.unit||'ud',price:p,cost:costOf(c)};
 }
 function legacyCatalog(config){
  // Frozen pre-replacement items preserve the old resolver's order and exact matches.
  return [...(config.catalogArchive||[]),...(config.catalog||[])];
 }
 function displaySource(l,config){
  const items=legacyCatalog(config),id=l?.catId;
  if(id!==null&&id!==undefined){const exact=items.find(x=>x.id===id);if(exact)return exact;}
  const name=norm(l?.name||l?.c||l?.concept);
  const historical=items.filter(x=>!x.catalogImport);
  return name?historical.find(x=>norm(x.name)===name)||historical.find(x=>norm(x.name).length>=12&&name.startsWith(norm(x.name))):undefined;
 }
 function priceIntent(l,c,newPrice,newUnit,{role,studyId}={}){
  if(role!=='admin'||!studyId)throw Error('Solo un administrador del estudio puede cambiar su catálogo');
  if(!active(c)||l.catId!==c.id)throw Error('La línea no tiene un vínculo exacto con el catálogo');
  if(l.catalogSource?.variantCode)throw Error('Este precio corresponde a una variante: el cambio se guardará solo en este documento');
  if(!price(newPrice))throw Error('Introduce un precio unitario válido');
  if(normalizeUnit(newUnit)!==normalizeUnit(c.unit||'ud'))throw Error('La unidad cambió: revisa la partida en Catálogo');
  if(l.catalogSource&&(l.catalogSource.price!==(c.price??null)||normalizeUnit(l.catalogSource.unit)!==normalizeUnit(c.unit||'ud')))throw Error('El catálogo cambió desde que añadiste esta línea; vuelve a revisar su precio');
  return {studyId,id:c.id,beforePrice:c.price??null,unit:c.unit||'ud',afterPrice:newPrice};
 }
 function applyPriceIntents(config,lines,{role,studyId}={}){
  const intents=lines.filter(l=>l.catalogPriceIntent).map(l=>({line:l,intent:l.catalogPriceIntent}));
  if(!intents.length)return copy(config);
  if(role!=='admin'||!studyId)throw Error('No tienes permiso para actualizar el catálogo');
  const unique=new Map();
  for(const {line:l,intent:i} of intents){
   if(i.studyId!==studyId||l.catId!==i.id||l.unit!==i.unit||l.price!==i.afterPrice||!price(i.afterPrice))throw Error('Revisa la actualización del catálogo de esta línea');
   const previous=unique.get(i.id);
   if(previous&&(previous.afterPrice!==i.afterPrice||previous.beforePrice!==i.beforePrice||previous.unit!==i.unit))throw Error('Hay dos precios propuestos para la misma partida: elige uno');
   // A second line using the same ID and a different unit price must be resolved explicitly.
   if(lines.some(other=>other.catId===i.id&&(other.price!==i.afterPrice||other.unit!==i.unit)))throw Error('La misma partida tiene precios distintos en el documento: resuelve la diferencia antes de actualizar el catálogo');
   const c=(config.catalog||[]).find(x=>x.id===i.id);
   if(!active(c)||(c.price??null)!==i.beforePrice||normalizeUnit(c.unit||'ud')!==normalizeUnit(i.unit))throw Error('El precio o unidad del catálogo ha cambiado; vuelve a revisar la propuesta');
   unique.set(i.id,i);
  }
  const result=copy(config);result.catalog=result.catalog.map(c=>unique.has(c.id)?{...c,price:unique.get(c.id).afterPrice,priceStatus:'personalizado',priceRange:null,priceBasis:'Precio personalizado por el estudio'}:c);return result;
 }
 function validatePriceMerge(base,local,remote){
  const originals=new Map((base.catalog||[]).map(item=>[item.id,item]));
  const latest=new Map((remote.catalog||[]).map(item=>[item.id,item]));
  const costChanged=(a,b)=>a.cost!==b.cost||breakdownKeys.some(key=>a.costBreakdown?.[key]!==b.costBreakdown?.[key]);
  const scopeChanged=(a,b)=>!a||a.archived!==b.archived||normalizeUnit(a.unit||'ud')!==normalizeUnit(b.unit||'ud');
  for(const item of local.catalog||[]){
   const before=originals.get(item.id);
   if(!before)continue;
   const current=latest.get(item.id), localPrice=item.price!==before.price, localCost=costChanged(item,before);
   if((localPrice||localCost)&&scopeChanged(current,before)
    ||current&&scopeChanged(item,before)&&(current.price!==before.price||costChanged(current,before))
    ||current&&localCost&&costChanged(current,before)&&costChanged(item,current)){
    throw Error('Conflicto: revisa la unidad, disponibilidad y desglose de la partida antes de guardar sus importes');
   }
  }
 }
 function replacement(config,template,{studyId,verifiedStudyId,reservedIds=[],firstId=-1}={}){
  if(!studyId||studyId!==verifiedStudyId)throw Error('Falta verificar el estudio de destino');
  if(!template?.version||!template.locale||!Array.isArray(template.items)||!template.items.length)throw Error('Plantilla vacía o sin versión');
  if(config.catalogSeed?.version===template.version){
   if(config.catalogSeed.studyId!==studyId||config.catalogSeed.sourceSha256!==template.sourceSha256)throw Error('La versión no corresponde al mismo catálogo de origen');
   return copy(config);
  }
  const codes=template.items.map(c=>norm(c.code));
  if(codes.some(code=>!code)||new Set(codes).size!==codes.length)throw Error('Hay códigos vacíos o duplicados en la plantilla');
  const used=new Set([...reservedIds,...(config.catalog||[]).map(c=>c.id),...(config.catalogArchive||[]).map(c=>c.id)]);
  let id=firstId;const catalog=template.items.map(c=>{
   if(!active(c)||!['Partida','Servicio'].includes(c.tipo)||!c.name||!c.unit||!(c.price===null||price(c.price)))throw Error('Partida de plantilla inválida');
   while(used.has(id)){id--;if(!Number.isSafeInteger(id))throw Error('No se pueden asignar identificadores');}
   if(!Number.isSafeInteger(id)||id>=0)throw Error('Los identificadores nuevos deben ser enteros negativos');
   const next={...copy(c),id,brand:'both'};used.add(id--);return next;
  });
  // Keep legacy IDs in the old collection as archived records as well. An older open
  // client still resolves historical document lines there until it updates.
  const archive=copy(config.catalogArchive||[]);
  const archivedIds=new Set(archive.map(c=>c.id));
  const previous=copy(config.catalog||[]).map(c=>{
   if(c.tipo==='Producto')return c;
   if(!archivedIds.has(c.id)){archive.push(c);archivedIds.add(c.id);}
   return {...c,archived:true};
  });
  const seed={version:template.version,locale:template.locale,studyId};
  if(template.sourceSha256)seed.sourceSha256=template.sourceSha256;
  return {...copy(config),catalog:[...previous,...catalog],catalogArchive:archive,catalogSeed:seed};
 }
 function restoreCatalog(current,snapshot,expectedSeed){
  // Caller must additionally enforce DB updated_at CAS; never restore an entire config.
  if(JSON.stringify(current.catalogSeed)!==JSON.stringify(expectedSeed))throw Error('El catálogo ya cambió: no se puede restaurar automáticamente');
  const next=copy(current);for(const key of ['catalog','catalogArchive','catalogSeed']){if(Object.hasOwn(snapshot,key))next[key]=copy(snapshot[key]);else delete next[key];}return next;
 }
 function updateWorkbook(config,template,previous,{studyId,verifiedStudyId,referencedIds=[]}={}){
  if(!studyId||studyId!==verifiedStudyId)throw Error('Falta verificar el estudio de destino');
  const seed={version:template.version,locale:template.locale,studyId,sourceSha256:template.sourceSha256};
  const installed=config.catalogSeed;
  if(installed?.studyId===studyId&&installed.version===seed.version&&installed.sourceSha256===seed.sourceSha256)return copy(config);
  if(installed?.studyId!==studyId||installed.version!==previous.version||installed.sourceSha256!==previous.sourceSha256){
   throw Error('El catálogo de origen no coincide con la versión anterior del Excel');
  }
  const old=new Map(previous.items.map(item=>[item.code,item]));
  const current=new Map((config.catalog||[]).filter(active).map(item=>[item.code,item]));
  const fresh=new Map(template.items.map(item=>[item.code,item]));
  if(old.size!==previous.items.length||fresh.size!==template.items.length||old.size!==fresh.size||
     current.size!==old.size||(config.catalog||[]).filter(active).length!==old.size||
     [...old].some(([code])=>!current.has(code)||!fresh.has(code))){
   throw Error('Los códigos activos no coinciden exactamente con los dos Excel');
  }
  for(const [code,item] of current){
   const before=old.get(code), next=fresh.get(code);
   const fields=['name','cat','chapterCode','chapterOrder','itemType','tipo','desc','notes',
    'price','priceStatus','cost','costReview','sourceReview','catalogImport'];
   if(fields.some(key=>item[key]!==before[key])||item.unit!==before.unit||
     breakdownKeys.some(key=>item.costBreakdown?.[key]!==before.costBreakdown?.[key])){
    throw Error('La partida '+code+' tiene cambios propios que requieren conciliación');
   }
   if(next.name!==before.name||next.cat!==before.cat||next.chapterCode!==before.chapterCode||
     next.chapterOrder!==before.chapterOrder||next.itemType!==before.itemType||
     normalizeUnit(next.unit)!==normalizeUnit(before.unit)||next.catalogImport!==template.sourceSha256||
     next.costReview!==(before.costReview??(before.priceStatus==='revisar'))||!next.desc){
    throw Error('La partida '+code+' no conserva su identidad de origen');
   }
  }
  const archive=copy(config.catalogArchive||[]);
  const ids=new Set(archive.map(item=>String(item.id)));
  const referenced=new Set(referencedIds.map(String));
  const catalog=copy(config.catalog).map(item=>{
   if(!active(item))return item;
   const id=String(item.id);
   if(referenced.has(id)&&!ids.has(id)){archive.push(item);ids.add(id);}
   return {...item,...copy(fresh.get(item.code)),id:item.id};
  });
  return {...copy(config),catalog,catalogArchive:archive,catalogSeed:seed};
 }
 return {norm,itemType,needsReview,units,normalizeUnit,catalogUnitLabel,cleanNotes,costOf,editCosts,
  search,line,legacyCatalog,displaySource,priceIntent,applyPriceIntents,validatePriceMerge,replacement,restoreCatalog,updateWorkbook};
});
