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
