import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';

const require=createRequire(import.meta.url);
const {prepare,read,list,withPdf}=require('../app/rayon-plans.js');
const first='https://app.rayon.design/model/ficticio-001';
const second='https://app.rayon.design/model/ficticio-002';
const shared='https://www.rayon.design/app/model/ficticio-001';

test('only recognized HTTPS model and view links are accepted',()=>{
 for(const url of [first,first+'/view/vista-ficticia',first.replace('/model/','/view/'),first.replace('/model/','/share/'),shared,shared+'/?source=compartir#planta']){
  assert.equal(prepare({}, {url}, null, 'resource-a').record.description.url,url);
 }
 for(const url of ['',first.replace('https','http'),'https://app.rayon.design','https://app.rayon.design/settings/ficticio-001',
  'https://app.rayon.design.ejemplo.invalid/model/ficticio-001','https://app.rayon.design@ejemplo.invalid/model/ficticio-001',
  'https://otra:clave@app.rayon.design/model/ficticio-001','https://app.rayon.design:8743/model/ficticio-001',
  'https://app.rayon.design/model/ficticio-001\\invalid','https://app.rayon.design/model/%2fmalicioso','javascript:void(0)',
  'https://app.rayon.design/model/ficticio-001/cualquier/otra/pagina',
  shared.replace('https','http'),shared.replace('www.rayon.design','www.rayon.design.example.invalid'),
  shared.replace('www.rayon.design','www.rayon.design:8443'),shared.replace('www.rayon.design','user@www.rayon.design'),
  shared.replace('/app/model/','/app/view/'),shared.replace('/app/model/','/model/'),shared+'/view/vista-ficticia',
  'https://www.rayon.design/app/model/corto','https://www.rayon.design/app/model/%2fmodelo-ficticio']){
  assert.equal(prepare({}, {url}, null, 'resource-a').field,'url',url);
 }
});

test('validated reference stays private to project resources and reuses the saved ID',()=>{
 const {record}=prepare({}, {url:first,name:' Entrada '},null,'reference-a');
 assert.deepEqual(record,{id:'reference-a',cat:'rayon-link',description:{name:'Entrada',url:first}});
 assert.equal(read(record).name,'Entrada');
 const candidate=prepare({files:[record]}, {url:second,name:''},read(record),'unused');
 assert.equal(candidate.record.id,record.id);
 assert.equal(read(candidate.record).name,'Plano de Rayon');
 assert.equal(list({files:[{id:'file-a',name:'Plano.pdf',cat:'plano',url:first},record]}).length,1);
 assert.equal(read({...record,description:{...record.description,url:'https://otro.invalid/model/ficticio-001'}}),null);
});

test('duplicated references are detected per project without inflating the record list',()=>{
 const {record}=prepare({}, {url:first,name:'Plano repetido'},null,'reference-a');
 const project={files:[record]};
 assert.match(prepare(project,{url:first+'/'},null,'reference-b').message,/Plano repetido/);
 assert.equal(prepare(project,{url:first,name:'Nombre nuevo'},read(record),'unused').record.id,record.id);
 assert.equal(prepare({files:[]},{url:first},null,'reference-in-another-project').record.id,'reference-in-another-project');
 assert.equal(prepare(project,{url:second,name:'a'.repeat(121)},null,'long-name').field,'name');
 assert.deepEqual(project.files,[record]);
});

test('a shared model keeps its original URL and uses the same duplicate key on both hosts',()=>{
 const suffix='?source=compartir#planta';
 const url=shared+suffix;
 const {record}=prepare({}, {url,name:'Plano compartido'},null,'shared-reference');
 assert.equal(record.description.url,url);
 assert.equal(read(record).url,url);
 const project={files:[record]};
 assert.match(prepare(project,{url:first+suffix},null,'duplicate').message,/Plano compartido/);
 assert.equal(prepare(project,{url:first+suffix,name:'Editar'},read(record),'unused').record.id,record.id);
 assert.equal(prepare(project,{url:first+'?source=compartir#otra-planta'},null,'another-view').record.id,'another-view');
});

test('a PDF view stores a project file reference and keeps it across edits to the same link',()=>{
 const {record}=prepare({}, {url:shared},null,'rayon-legacy');
 const ref={collection:'files',id:'id:document-a'};
 const linked=withPdf(record,ref);
 assert.deepEqual(linked.description,{...record.description,src:'files',id:'id:document-a'});
 assert.equal(read(record).pdf,undefined);
 assert.deepEqual(read(linked).pdf,ref);
 const project={files:[linked]};
 assert.deepEqual(read(prepare(project,{url:first,name:'Cambiar nombre'},read(linked)).record).pdf,ref);
 assert.equal(read(prepare(project,{url:second},read(linked)).record).pdf,undefined);
 const legacy={collection:'obraPlanos',id:'legacy:'+'a'.repeat(64)};
 assert.deepEqual(read(withPdf(linked,legacy)).pdf,legacy);
 assert.equal(withPdf(linked,{collection:'accounting',id:'id:document-a'}),null);
 assert.equal(withPdf(linked,{collection:'files',id:'https://example.invalid/document-a'}),null);
});
