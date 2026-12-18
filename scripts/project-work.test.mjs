import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
const require=createRequire(import.meta.url);
const work=require('../app/project-work.js');
const initial=()=>[{id:'chapter-existing',name:'Capítulo anterior',color:'#64748b',items:[
 {t:'Terminado anterior',done:true,file:{name:'Documento ficticio'}},
 {t:'Pendiente anterior',done:false},
 {id:'work-existing',t:'En ejecución',start:'2026-12-01',end:'2026-12-03',status:42,done:false},
]}];
let counter=0;
const id=()=>`new-${++counter}`;

test('la lectura conserva la información histórica y calcula el promedio sin tocar los registros',()=>{
 const chapters=initial();const original=JSON.stringify(chapters);
 const summary=work.rows(chapters,'2026-12-09')[0];
 assert.equal(summary.progress,47);
 assert.deepEqual(summary.works.map(({progress,status,late})=>[progress,status,late]),[[100,'done',false],[0,'pending',false],[42,'active',true]]);
 assert.equal(summary.works[2].key,'work:work-existing');
 assert.equal(JSON.stringify(chapters),original);
 assert.deepEqual(work.rows(undefined,'2026-12-09'),[]);
});

test('crear, reordenar, mover y duplicar conservan identificadores y separan los adjuntos del original',()=>{
 let chapters=initial();const legacy=work.rows(chapters,'')[0].works[0];
 chapters=work.apply(chapters,{type:'chapter',value:{title:'Nuevo capítulo',color:'#205060'}},id);
 const target='chapter:'+chapters[1].id;
 chapters=work.apply(chapters,{type:'reorder',key:target,value:{step:-1}},id);
 assert.equal('chapter:'+chapters[0].id,target);
 const originalKey=legacy.key;
 chapters=work.apply(chapters,{type:'work',key:originalKey,expected:work.version(legacy),
  value:{chapter:target,title:'Trabajo movido',status:'done',progress:100}},id);
 assert.equal(work.rows(chapters,'')[0].works[0].key,originalKey);
 assert.equal(chapters[0].items[0].file.name,'Documento ficticio');
 chapters=work.apply(chapters,{type:'duplicate',key:target},id);
 assert.notEqual(chapters[1].id,chapters[0].id);
 assert.notEqual(chapters[1].items[0].id,chapters[0].items[0].id);
 assert.equal(chapters[1].items[0].file,undefined);
 assert.equal(chapters[1].items[0].status,100);
});

test('los cambios de fecha no aceptan rangos inválidos, propuestas antiguas ni el arrastre de otro registro',()=>{
 const chapters=initial();const key='work:work-existing';
 const update={type:'dates',key,value:{beforeStart:'2026-12-01',beforeEnd:'2026-12-03',start:'2026-12-02',end:'2026-12-04'}};
 assert.throws(()=>work.apply(chapters,{...update,value:{...update.value,end:'2026-12-01'}},id),/anterior/);
 assert.throws(()=>work.apply(chapters,{...update,value:{...update.value,end:'2026-02-31'}},id),/válidas/);
 assert.throws(()=>work.apply(chapters,{...update,key:'work:inexistente'},id),/disponible/);
 const next=work.apply(chapters,update,id);
 assert.throws(()=>work.apply(next,update,id),/fechas han cambiado/);
 const events=work.calendarRows({obraF:next});
 assert.deepEqual(events.map(({key,start,end})=>[key,start,end]),[[key,'2026-12-02','2026-12-04']]);
 assert.equal(next[0].items[0].start,undefined);
});

test('terminar y desmarcar cierran el porcentaje y la plantilla reinicia planificación y avance',()=>{
 const chapters=initial(), key='work:work-existing';
 const changed=work.apply(chapters,{type:'toggle',key,value:{done:true}},id);
 assert.equal(changed[0].items[2].status,100);
 const reopened=work.apply(changed,{type:'toggle',key,value:{done:false}},id);
 assert.equal(reopened[0].items[2].status,0);
 const template=work.template(chapters);
 assert.deepEqual(template[0].items.map(item=>[item.status,item.done,item.start,item.file]),Array.from({length:3},()=>[0,false,undefined,undefined]));
 assert.throws(()=>work.apply(chapters,{type:'work',key,value:{title:'Trabajo',chapter:'chapter:chapter-existing',status:'active',progress:''}},id),/porcentaje/);
});

test('importar combina coincidencias por nombre y conserva la planificación, los historiales y los identificadores originales',()=>{
 const original={name:'Albañilería y tabiquería',color:'#64748b',start:'2026-12-01',end:'2026-12-03',items:[
  {id:'work-existing',t:'Colocar el pavimento',start:'2026-12-01',end:'2026-12-03',assignee:'Equipo ficticio',description:'Revisado',status:42,done:false,file:{name:'Documento ficticio'}},
 ]};
 const chapters=[original,{id:'legacy-other',name:'ALBAÑILERIA Y TABIQUERÍA',items:[{t:'Sellado perimetral',status:100,done:true}]}];
 const source=[
  {name:' albañileria  y   tabiqueria ',color:'#123456',items:[{t:'COLOCAR EL PAVIMÉNTO'},{t:'Sellado perimetral'},{t:'Preparar juntas'}]},
  {name:'Carpintería',color:'#123456',items:[{t:'Ajustar puertas',description:'Probar holguras',status:100,done:true,assignee:'Taller ficticio',start:'2026-12-05'}]},
  {name:'  CARPINTERIA ',items:[{t:'ajustar  puertas'},{t:'Preparar juntas'}]},
 ];
 const before=JSON.stringify(chapters), sourceBefore=JSON.stringify(source);
 assert.deepEqual(work.previewImport(chapters,source),{chapters:1,works:3,duplicates:5,matches:[
  {status:'existing',items:['existing','existing','new']},
  {status:'new',items:['new']},
  {status:'duplicate',items:['duplicate','new']},
 ]});
 const result=work.apply(chapters,{type:'import',value:{chapters:source}},id);
 assert.equal(JSON.stringify(chapters),before);
 assert.equal(JSON.stringify(source),sourceBefore);
 assert.equal(result[0].id,undefined);
 assert.equal(result[0].color,original.color);
 assert.equal(result[0].items[0],original.items[0]);
 assert.equal(result[1],chapters[1]);
 assert.equal(result[1].items[0].id,undefined);
 assert.deepEqual(result.map(chapter=>chapter.items.map(work=>work.t)),[
  ['Colocar el pavimento','Preparar juntas'],['Sellado perimetral'],['Ajustar puertas','Preparar juntas'],
 ]);
 assert.deepEqual({name:result[2].name,color:result[2].color,start:result[2].start,end:result[2].end},
  {name:'Carpintería',color:'#123456',start:'',end:''});
 const {id:importedId,...imported}=result[2].items[0];
 assert.ok(importedId&&importedId!==result[2].id);
 assert.deepEqual(imported,{t:'Ajustar puertas',description:'Probar holguras',assignee:'',start:'',end:'',done:false,status:0});
 assert.equal(work.calendarRows({obraF:result}).length,2);
 assert.equal(work.apply(result,{type:'import',value:{chapters:source}},id),result);
});

test('la importación de capítulos solos o de una selección utiliza exclusivamente las filas seleccionadas',()=>{
 const source=[{name:'Demoliciones',items:[]},{name:'Instalaciones',items:[{t:'Revisar tomas'}]}];
 const empty=work.apply(undefined,{type:'import',value:{chapters:source}},id);
 assert.deepEqual(work.previewImport(undefined,source),{chapters:2,works:1,duplicates:0,matches:[
  {status:'new',items:[]},{status:'new',items:['new']},
 ]});
 assert.deepEqual(empty.map(chapter=>[chapter.name,chapter.items.map(work=>work.t)]),[
  ['Demoliciones',[]],['Instalaciones',['Revisar tomas']],
 ]);
 assert.throws(()=>work.previewImport(empty,[{name:'Capítulo',items:[{t:' '}]}]),/nombre/);
 assert.throws(()=>work.apply(empty,{type:'import',value:{chapters:[{name:'Capítulo',items:null}]}},id),/inválido/);
});

test('la ñ sigue siendo una letra distinta en capítulos y trabajos',()=>{
 const existing=[{name:'Caña',items:[{t:'Instalar cañería'}]}];
 const source=[{name:'CAN\u0303A',items:[{t:'INSTALAR CAÑERIA'},{t:'Instalar caneria'}]},{name:'Cana',items:[]}];
 assert.deepEqual(work.previewImport(existing,source),{chapters:1,works:1,duplicates:2,matches:[
  {status:'existing',items:['existing','new']},{status:'new',items:[]},
 ]});
});

test('el CSV reconoce las columnas por nombre, comillas escapadas y saltos de línea',()=>{
 const csv='\uFEFF\r\n"Trabajo";"CAPÍTULO";Fecha\r\n"Retirar el suelo; revisar ""Plano, A""";"Demolición";2030-01-01\r\n'
  +'"Comprobar\r\nmedidas"; demolición ;2030-01-02\r\n;Solo capítulo;2030-01-03\r\n';
 assert.deepEqual(work.parseImportCsv(csv),[
  {name:'Demolición',items:[{t:'Retirar el suelo; revisar "Plano, A"'},{t:'Comprobar\r\nmedidas'}]},
  {name:'Solo capítulo',items:[]},
 ]);
 assert.deepEqual(work.parseImportCsv('Capítulo,Trabajo\n"Obra, interior","Retirar; ordenar"'),[
  {name:'Obra, interior',items:[{t:'Retirar; ordenar'}]},
 ]);
 assert.deepEqual(work.parseImportCsv('Capitulo\tTrabajo\rInstalaciones\tRevisión'),[
  {name:'Instalaciones',items:[{t:'Revisión'}]},
 ]);
});

test('el CSV rechaza cabeceras ambiguas y filas inválidas sin devolver una importación parcial',()=>{
 assert.throws(()=>work.parseImportCsv(''),/vacío/);
 assert.throws(()=>work.parseImportCsv('Capítulo;Capitulo;Trabajo\nA;A;B'),/columna/);
 assert.throws(()=>work.parseImportCsv('Capítulo;Tarea\nA;B'),/columna/);
 assert.throws(()=>work.parseImportCsv('Capítulo;Trabajo\n\n'),/no contiene capítulos/);
 assert.throws(()=>work.parseImportCsv('Capítulo;Trabajo\nCapítulo correcto;Trabajo correcto\nA;"Sin cerrar'),/comillas.*fila 3/);
 assert.throws(()=>work.parseImportCsv('Capítulo;Trabajo\nA;"Texto"añadido'),/comillas.*fila 2/);
 assert.throws(()=>work.parseImportCsv('Capítulo;Trabajo\nA;B;C'),/columnas.*fila 2/);
 assert.throws(()=>work.parseImportCsv('Capítulo;Trabajo\n;B'),/Fila 2.*nombre/);
});

test('guardar una importación vuelve a comprobar coincidencias y omite escrituras si ya se importó',async()=>{
 const script=await readFile(new URL('../app/project-work.js',import.meta.url),'utf8');
 const project={obraF:initial()};
 let saved=0,cloudCalls=0;
 const context=vm.createContext({crypto:{randomUUID:id},state:{projects:[project]},
  cloudDirty(){cloudCalls++;},async persistEditorCopy(){saved++;}});
 vm.runInContext(script,context);
 const model=context.ModernoProjectWork;
 const chapters=[{name:'capitulo anterior',items:[{t:'Trabajo nuevo'}]}];
 const change={type:'import',value:{chapters}};
 assert.equal(model.previewImport(project.obraF,chapters).works,1);
 await model.persist(project,change,()=>true);
 const imported=project.obraF;
 await model.persist(project,change,()=>true);
 assert.equal(project.obraF,imported);
 assert.equal(project.obraF[0].items.at(-1).t,'Trabajo nuevo');
 assert.equal(saved,1);
 assert.equal(cloudCalls,1);
});

test('el estado se revierte al fallar la copia local y se impiden dos escrituras simultáneas',async()=>{
 const script=await readFile(new URL('../app/project-work.js',import.meta.url),'utf8');
 const project={obraF:initial()},before=project.obraF;
 let fail,cloudCalls=0;
 const context=vm.createContext({crypto:{randomUUID:id},state:{projects:[project]},
  cloudDirty(){cloudCalls++;},persistEditorCopy:()=>new Promise((resolve,reject)=>{fail=reject;})});
 vm.runInContext(script,context);
 const change={type:'toggle',key:'work:work-existing',value:{done:true}};
 const pending=context.ModernoProjectWork.persist(project,change,()=>true);
 await assert.rejects(context.ModernoProjectWork.persist(project,change,()=>true),/guardado actual/);
 fail(Error('Disco lleno'));
 await assert.rejects(pending,/Disco lleno/);
 assert.equal(project.obraF,before);
 assert.equal(cloudCalls,0);
});
