import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {roles,defs,can,validate,measures} from '../model.mjs'
test('Los 25 módulos respetan los permisos de servidor',()=>{
 const sql=readFileSync(new URL('../pruebas.sql',import.meta.url),'utf8')
 assert.equal(Object.keys(defs).length,25)
 for(const [key,d] of Object.entries(defs)){
  assert.ok(sql.includes("('"+key+"','"+d.read+"','"+d.write+"')"))
  for(const role of roles)if(can(role,key,'write'))assert.ok(can(role,key))
  assert.ok(!can('Invitado',key))
 }
 assert.ok(!can('Soporte','invoices'))
 assert.ok(!can('Dirección','team','write'))
})
test('Validar datos e ignorar campos de privilegios',()=>{
 assert.throws(()=>validate('clients',{title:'Falta correo'}))
 assert.throws(()=>validate('promos',{title:'TEST',status:'Activa',discount:101,date:'2027-01-03'}))
 assert.throws(()=>validate('chat',{title:'Prueba',status:'Abierta',channel:'General',body:'  '}))
 assert.throws(()=>validate('academy',{title:'Prueba',url:'javascript:alert(1)',status:'Borrador',owner:'00000000-0000-0000-0000-000000000001',body:'Ayuda'}))
 assert.equal(validate('clients',{title:'Prueba',email:'a@example.org',country:'España',status:'Activo',role:'x'}).role,undefined)
})
test('MRR y cobros con facturas archivadas y devueltas',()=>{
 const rows=[{kind:'plans',status:'Activa',amount:25},{kind:'plans',status:'Cancelada',amount:50},{kind:'invoices',status:'Cobrada',amount:9,paid:'2026-02-02'},{kind:'invoices',status:'Reembolsada',amount:10,paid:'2026-02-02'},{kind:'invoices',status:'Cobrada',amount:17,paid:'2026-01-01',archived:true}]
 const m=measures(rows,'2026-02-03')
 assert.equal(m.mrr,25);assert.equal(m.annual,9);assert.equal(m.months[1].paid,9)
})
