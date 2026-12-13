import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {stripTypeScriptTypes} from 'node:module';
const source=fs.readFileSync(new URL('../supabase/functions/calendario-ics/index.ts',import.meta.url),'utf8').replace(/^import .*;\s*$/m,'');
const code=stripTypeScriptTypes(source);
function fixture(result){let handler;const calls=[];const c={URL,Response,createClient:()=>({from(){assert.fail('No leer tablas sin comprobar permisos');},async rpc(name,args){calls.push({name,args});return result;}}),Deno:{env:{get:()=> 'ficticio'},serve:f=>handler=f}};vm.createContext(c);vm.runInContext(code,c);return {calls,run:(token,method='GET')=>handler(new Request('https://example.invalid/?t='+token,{method}))};}
test('invalid calendar tokens never query the server',async()=>{const f=fixture({});assert.equal((await f.run('incorrecto')).status,404);assert.equal(f.calls.length,0);});
test('a revoked calendar subscription exposes no events',async()=>{const f=fixture({data:null});const response=await f.run('a'.repeat(48));assert.equal(response.status,404);assert.equal(f.calls[0].name,'app_calendario_consultar');assert.doesNotMatch(await response.text(),/VEVENT/);});
test('calendar permission failures are not presented as an empty successful calendar',async()=>{const f=fixture({error:{message:'fallo'}});assert.equal((await f.run('a'.repeat(48))).status,503);});
test('allowed calendar renders events without caching an authorization result',async()=>{const f=fixture({data:{proyectos:[{id:1,num:'FICTICIO',name:'Prueba',tasks:[{id:2,title:'Entrega',due:'2026-09-10'}]}],agenda:{events:[]}}});const response=await f.run('a'.repeat(48));assert.equal(response.status,200);assert.equal(response.headers.get('Cache-Control'),'private, no-store');assert.match(await response.text(),/Entrega/);assert.equal(f.calls[0].args.p_token,'a'.repeat(48));});
test('completed tasks are excluded for current and legacy status formats',async()=>{const tasks=[{title:'Visible',col:'todo'},{title:'Terminada',col:'listo'},{title:'Legacy',col:'done'},{title:'Marcada',done:true}].map((t,i)=>({...t,id:i,due:'2026-09-10'}));const f=fixture({data:{proyectos:[{id:1,tasks}]}});const text=await(await f.run('a'.repeat(48))).text();assert.match(text,/Visible/);assert.doesNotMatch(text,/Terminada|Legacy|Marcada/);});

const subscriptionsSource=fs.readFileSync(new URL('../app/calendar-subscriptions.js',import.meta.url),'utf8');
const calendarClient=options=>vm.runInNewContext(subscriptionsSource+'\nModernoCalendarSubscriptions.create(options)',{URL,AbortSignal,options});

test('calendar availability does not issue tokens and the feed accepts only reading', async () => {
 const f=fixture({});
 const available=await f.run('','HEAD');
 assert.equal(available.status,204);
 assert.equal(available.headers.get('Cache-Control'),'private, no-store');
 assert.equal((await f.run('a'.repeat(48),'POST')).status,405);
 assert.equal(f.calls.length,0);
});

test('the Apple adapter reads status separately and verifies the actual feed before exposing the link', async () => {
 const f=fixture({data:{agenda:{events:[{title:'Visita ficticia',date:'2026-12-13'}]}}});
 const actions=[];
 const client=calendarClient({
  backend:'https://staging.example.invalid',
  study:()=>'studio-a',
  async rpc(name,args) {
   assert.equal(args.p_estudio,'studio-a');
   actions.push([name,args?.p_regenerar]);
   if(name==='app_calendario_suscripcion')return {data:false};
   if(name==='app_calendario_revocar')return {data:true};
   return {data:(args.p_regenerar?'b':'a').repeat(48)};
  },
  fetch(url,options) {
   assert.equal(url.origin,'https://staging.example.invalid');
   assert.equal(options.credentials,'omit');
   assert.equal(options.redirect,'error');
   return f.run(url.searchParams.get('t')||'',options.method);
  }
 });
 assert.equal((await client.status()).issued,false);
 assert.deepEqual(actions,[['app_calendario_suscripcion',undefined]]);
 assert.equal(f.calls.length,0);
 const initial=await client.open();
 assert.equal(initial.url,'https://staging.example.invalid/functions/v1/calendario-ics?t='+'a'.repeat(48));
 assert.equal(initial.webcal,'webcals://staging.example.invalid/functions/v1/calendario-ics?t='+'a'.repeat(48));
 assert.equal(new URL((await client.regenerate()).url).searchParams.get('t'),'b'.repeat(48));
 assert.equal(await client.revoke(),true);
 assert.deepEqual(f.calls.map(call=>call.args.p_token),['a'.repeat(48),'b'.repeat(48)]);
});

test('a missing feed offers the ICS file and actor changes discard outstanding work', async () => {
 let selectedStudy='studio-a';
 const client=calendarClient({
  backend:'https://staging.example.invalid',
  study:()=>selectedStudy,
  identity:()=>'alice',
  async rpc(name) {return {data:name==='app_calendario_suscripcion'?false:'a'.repeat(48)};},
  async fetch(url,options) {
   if(options.method==='HEAD')return new Response(null,{status:404});
   selectedStudy='studio-b';
   return new Response('BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n',{headers:{'Content-Type':'text/calendar'}});
  }
 });
 await assert.rejects(client.status(),/archivo ICS/);
 await assert.rejects(client.open(),/Tu sesión o estudio ha cambiado/);
});
