import test from 'node:test';import assert from 'node:assert/strict';import {spawn} from 'node:child_process';import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
const script=new URL('./dev-server.mjs',import.meta.url);
function start(extra={},args=[]){return spawn(process.execPath,[fileURLToPath(script),...args],{env:{...process.env,PORT:'0',SUPABASE_URL:'https://pruebasdemo.supabase.co',SUPABASE_ANON_KEY:'sb_publishable_ficticia',MODERNO_SECRETARY_ENABLED:'false',MODERNO_SECRETARY_FEEDBACK_ENABLED:'false',...extra},stdio:['ignore','pipe','pipe']});}
test('local server replaces backend, isolates cache and limits connections',async()=>{
 const child=start();let timer;
 try{
  const ready=new Promise((resolve,reject)=>{let out='';child.stdout.on('data',c=>{out+=c;const m=/localhost:(\d+)/.exec(out);if(m)resolve(Number(m[1]));});child.once('exit',()=>reject(Error('servidor cerrado')));timer=setTimeout(()=>reject(Error('timeout')),5000);});
  const port=await ready;const res=await fetch('http://127.0.0.1:'+port+'/proyectos');const html=await res.text();assert.equal(res.status,200);
  assert.ok(html.includes('const SUPABASE_URL = "https://pruebasdemo.supabase.co";'));
  assert.ok(html.includes('const LS_KEY="moderno_pruebas_pruebasdemo";'));
  assert.ok(!html.includes('const LS_KEY="moderno_prod_v1";'));
  assert.ok(html.includes('window.MODERNO_SECRETARY_CONFIG=Object.freeze({"enabled":false})'));
  assert.equal(res.headers.get('content-security-policy'),"connect-src 'self' https://pruebasdemo.supabase.co wss://pruebasdemo.supabase.co");
  const asset=await fetch('http://127.0.0.1:'+port+'/specifications.js');assert.equal(asset.status,200);assert.match(await asset.text(),/var ModernoSpec/);
 }finally{clearTimeout(timer);if(child.exitCode===null){const stopped=once(child,'exit');child.kill();await stopped;}}
});
test('local server refuses production',async()=>{const child=start({SUPABASE_URL:'https://cgqtylvaapwbuwqvpjtb.supabase.co'});child.stderr.resume();assert.notEqual((await once(child,'exit'))[0],0);});
test('local server refuses administrative keys',async()=>{const payload=Buffer.from(JSON.stringify({ref:'pruebasdemo',role:'service_role'})).toString('base64url');const child=start({SUPABASE_ANON_KEY:'eyJ.'+payload+'.ficticio'});child.stderr.resume();assert.notEqual((await once(child,'exit'))[0],0);});

test('secretary only activates on the verified test backend and exposes no provider secret',async()=>{
 const child=start({SUPABASE_URL:'https://chsilowzrtumbcofspwv.supabase.co',MODERNO_SECRETARY_ENABLED:'true',MODERNO_SECRETARY_FEEDBACK_ENABLED:'true',OPENAI_API_KEY:'test-secret-not-for-browser'});let timer;
 try{
  const ready=new Promise((resolve,reject)=>{let out='';child.stdout.on('data',c=>{out+=c;const m=/localhost:(\d+)/.exec(out);if(m)resolve(Number(m[1]));});child.once('exit',()=>reject(Error('servidor cerrado')));timer=setTimeout(()=>reject(Error('timeout')),5000);});
  const port=await ready;const res=await fetch('http://127.0.0.1:'+port+'/');const html=await res.text();
  assert.ok(html.includes('window.MODERNO_SECRETARY_CONFIG=Object.freeze({"enabled":true,"endpoint":"https://chsilowzrtumbcofspwv.supabase.co/functions/v1/secretario","feedbackEnabled":true})'));
  assert.ok(!html.includes('test-secret-not-for-browser'));
  assert.ok(!res.headers.get('content-security-policy').includes('openai.com'));
 }finally{clearTimeout(timer);if(child.exitCode===null){const stopped=once(child,'exit');child.kill();await stopped;}}
});
test('secretary refuses a different backend even if it is not production',async()=>{const child=start({MODERNO_SECRETARY_ENABLED:'true'});child.stderr.resume();assert.notEqual((await once(child,'exit'))[0],0);});

test('preview listens on the configured interface and serves only Moderno Prueba',async()=>{
 const child=start({SUPABASE_URL:'https://chsilowzrtumbcofspwv.supabase.co'},['--preview']);let timer;
 try{
  const port=await new Promise((resolve,reject)=>{
   let output='';child.stdout.on('data',chunk=>{output+=chunk;const match=/http:\/\/0\.0\.0\.0:(\d+)/.exec(output);if(match)resolve(Number(match[1]));});
   child.once('exit',()=>reject(Error('No se abrió la vista previa')));timer=setTimeout(()=>reject(Error('timeout')),5000);
  });
  const response=await fetch(`http://127.0.0.1:${port}/`);
  assert.equal(response.status,200);
  assert.match(await response.text(),/const SUPABASE_URL = "https:\/\/chsilowzrtumbcofspwv\.supabase\.co";/);
  assert.equal(response.headers.get('content-security-policy'),"connect-src 'self' https://chsilowzrtumbcofspwv.supabase.co wss://chsilowzrtumbcofspwv.supabase.co");
 }finally{clearTimeout(timer);if(child.exitCode===null){const stopped=once(child,'exit');child.kill();await stopped;}}
});
test('preview refuses other Supabase projects',async()=>{
 const child=start({},['--preview']);let error='';child.stderr.on('data',chunk=>{error+=chunk;});
 assert.notEqual((await once(child,'close'))[0],0);
 assert.match(error,/vista previa solo se puede abrir contra Moderno Prueba/);
});

test('Vista proyecto runs as a standalone, same-origin trial even when a key is inherited',async()=>{
 const child=start({SUPABASE_URL:'https://chsilowzrtumbcofspwv.supabase.co'},['--vista-proyecto']);let timer;
 try{
  const port=await new Promise((resolve,reject)=>{
   child.stdout.on('data',chunk=>{const match=/localhost:(\d+)/.exec(String(chunk));if(match)resolve(Number(match[1]));});
   child.once('exit',()=>reject(Error('No se abrió Vista proyecto')));timer=setTimeout(()=>reject(Error('timeout')),5000);
  });
  const url='http://127.0.0.1:'+port;
  const response=await fetch(url+'/es/vista-proyecto');
  assert.equal(response.status,200);
  assert.match(await response.text(),/<title>Vista proyecto · Moderno Prueba<\/title>/);
  assert.match(response.headers.get('content-security-policy'),/connect-src 'self';/);
  const root=await fetch(url,{redirect:'manual'});
  assert.equal(root.headers.get('location'),'/es/pruebas');
  for(const [route,role] of [['/es/pruebas','shell'],['/brand/vista-proyecto/native.html','native']]){
   const fixture=await fetch(url+route);
   const html=await fixture.text();
   assert.equal(fixture.status,200);
   assert.ok(html.includes('data-project-fixture="'+role+'"'));
   assert.ok(html.includes('const SUPABASE_ANON_KEY = "";'));
   assert.ok(!html.includes('const LS_KEY="moderno_prod_v1";'));
   assert.ok(html.includes('/brand/vista-proyecto/stage.js'));
   if(role==='native'){
    assert.match(fixture.headers.get('content-security-policy'),/connect-src 'none';/);
    assert.ok(html.includes('http-equiv="Content-Security-Policy"'));
    assert.ok(html.indexOf('native-storage.js')<html.indexOf('settings-core.js'));
   }else assert.match(fixture.headers.get('content-security-policy'),/connect-src 'self';/);
  }
  for(const pathname of ['/index.html','/brand/vista-proyecto/','/brand/project-icons/','/admin/']){
   assert.equal((await fetch(url+pathname)).status,404,pathname);
  }
  assert.equal((await fetch(url+'/brand/vista-proyecto/example.pdf')).headers.get('content-type'),'application/pdf');
 }finally{clearTimeout(timer);if(child.exitCode===null){const stopped=once(child,'exit');child.kill();await stopped;}}
});
test('Vista proyecto is gated to Moderno Prueba',async()=>{
 const child=start({},['--vista-proyecto']);child.stderr.resume();
 assert.notEqual((await once(child,'exit'))[0],0);
});
