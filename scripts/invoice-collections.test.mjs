import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';
import finance from '../app/project-finance.js';

const html=readFileSync(new URL('../app/index.html',import.meta.url),'utf8');
function setup(){
 const c={};vm.createContext(c);
 vm.runInContext(html.slice(html.indexOf('function aCobrar('),html.indexOf('function cobrosModal(')),c);
 return c;
}
test('legacy paid invoice has no pending balance and no invented payments',()=>{
 const c=setup(),e={amount:2825.58,base:2335,irpf:15,status:'cobr',kind:'in'};
 const before=JSON.stringify(e);assert.equal(c.pendienteCobro(e),0);assert.equal(c.cobrado(e),0);
 assert.equal(finance.balance(e).recorded,0);assert.equal(finance.balance(e).historical,true);assert.equal(JSON.stringify(e),before);
});
test('partial payment balance subtracts withholding',()=>{
 const c=setup(),entry={amount:1210,base:1000,irpf:15,status:'env',kind:'in',cobros:[{amount:500}]};
 assert.equal(c.pendienteCobro(entry),560);assert.equal(finance.balance(entry).pending,560);
});
test('annulled receipts are preserved but excluded from the recorded total',()=>{
 const c=setup(),e={amount:100,status:'cobr',kind:'in',cobros:[{amount:40},{amount:60}]};
 const recorded=finance.movementChange(e,{type:'annul',index:1,reason:'Corrección ficticia'},{id:'fiction'},'2026-03-02');
 assert.equal(recorded.status,'env');assert.equal(c.pendienteCobro(recorded),60);assert.equal(recorded.cobros.length,2);
});
