import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';

const require=createRequire(import.meta.url);
const {prepare,read,list}=require('../app/rayon-plans.js');
const first='https://app.rayon.design/model/ficticio-001';
const second='https://app.rayon.design/model/ficticio-002';

test('only recognized HTTPS model and view links are accepted',()=>{
 for(const url of [first,first+'/view/vista-ficticia',first.replace('/model/','/view/'),first.replace('/model/','/share/')]){
  assert.equal(prepare({}, {url}, null, 'resource-a').record.description.url,url);
 }
 for(const url of ['',first.replace('https','http'),'https://app.rayon.design','https://app.rayon.design/settings/ficticio-001',
  'https://app.rayon.design.ejemplo.invalid/model/ficticio-001','https://app.rayon.design@ejemplo.invalid/model/ficticio-001',
  'https://otra:clave@app.rayon.design/model/ficticio-001','https://app.rayon.design:8743/model/ficticio-001',
  'https://app.rayon.design/model/ficticio-001\\invalid','https://app.rayon.design/model/%2fmalicioso','javascript:void(0)',
  'https://app.rayon.design/model/ficticio-001/cualquier/otra/pagina']){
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
