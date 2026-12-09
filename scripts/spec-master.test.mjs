import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import spec from '../app/specifications.js';
const source=fs.readFileSync(new URL('../app/spec-master.js',import.meta.url),'utf8');
function fixture(){
 const library=[{id:8,name:'<Silla nueva>',price:120,cost:70,qty:999,files:['master']}];
 const item={id:1,libId:8,name:'Silla propia',qty:2,files:['propio']};
 const context={ModernoSpec:spec};vm.createContext(context);vm.runInContext(source,context);return {library,item,comparison:context.SpecMaster.comparison};
}
test('library preview reads selectable fields without changing the product or its master',()=>{
 const {item,library,comparison}=fixture(),before=JSON.stringify([item,library]);
 const review=comparison(item.libId,library,true);
 assert.equal(review.fields[0].value,'<Silla nueva>');
 assert.ok(review.fields.every(field=>['name','price','cost'].includes(field.key)));
 assert.equal(JSON.stringify([item,library]),before);
});
test('changing the master invalidates the previously displayed signature',()=>{
 const {item,library,comparison}=fixture(),review=comparison(item.libId,library,true);
 library[0].name='Revisión posterior';assert.notEqual(review.master,comparison(item.libId,library,true).master);
});
test('a collaborator cannot retrieve editable master fields and a missing master is reported',()=>{
 const {item,library,comparison}=fixture();const denied=comparison(item.libId,library,false);
 assert.equal(denied.master,null);assert.equal(denied.fields.length,0);
 assert.match(comparison(item.libId,[],true).note,/no está disponible/);
});
