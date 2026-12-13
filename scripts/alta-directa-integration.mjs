import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createPasswordRegistration } from '../supabase/functions/alta-directa/core.ts';
const device='7'.repeat(64);
const origin='http://localhost:4101',auth=process.env.MODERNO_TEST_AUTH,mail=process.env.MODERNO_TEST_MAIL,db=process.env.MODERNO_TEST_DB;
assert.match(db,/^moderno-alta-\d+-db$/);
for(const address of [auth,mail]) assert.equal(new URL(address).hostname,'127.0.0.1');
const jwt=role=>{
  const b=o=>Buffer.from(JSON.stringify(o)).toString('base64url');
  const unsigned=b({alg:'HS256',typ:'JWT'})+'.'+b({role,iss:'supabase',exp:Math.floor(Date.now()/1000)+3600});
  return unsigned+'.'+createHmac('sha256','isolated-test-secret-only-at-least-32-bytes').update(unsigned).digest('base64url');
};
function pg(sql,variables={}){
  const args=Object.entries(variables).flatMap(([k,v])=>['-v',k+'='+v]);
  return execFileSync('docker',['exec','-i',db,'psql','-XAt','-U','postgres','-v','ON_ERROR_STOP=1',...args],{input:sql+'\n',encoding:'utf8',stdio:['pipe','pipe','pipe']}).trim();
}
for (const signature of ['app_altas_directas_contexto(text,text,text)', 'app_altas_directas_dispositivo(uuid,text)']) {
  const access=pg("select string_agg(has_function_privilege(rol, :'fn', 'execute')::text, ',' order by rol) from unnest(array['anon','authenticated','service_role']) as rol;",{fn:'public.'+signature});
  assert.equal(access,'false,false,true');
}
const handler=createPasswordRegistration({url:auth,publicKey:jwt('anon'),serviceKey:jwt('service_role'),appOrigin:origin},async (url,init)=>{
  assert.equal(url.origin,auth,'Direct sign-up may only access the isolated Supabase service');
  if(url.pathname.startsWith('/rest/v1/rpc/app_altas_directas_')){
    const args=JSON.parse(init.body);
    if(url.pathname.endsWith('app_altas_directas_dispositivo')){
      pg("select public.app_altas_directas_dispositivo(:'user',:'device');",{user:args.p_usuario,device:args.p_dispositivo});
      return new Response(null,{status:204});
    }
    const {p_email,p_accion,p_dispositivo}=args;
    return Response.json(JSON.parse(pg("select public.app_altas_directas_contexto(:'email',:'action',:'device');",{email:p_email,action:p_accion,device:p_dispositivo})));
  }
  assert.ok(url.pathname.startsWith('/auth/v1/'),'Unexpected endpoint: '+url.pathname);
  return fetch(new URL(url.pathname.slice('/auth/v1'.length)+url.search,auth),init);
});
async function call(action,fields,bearer,requestOrigin=origin){
  const response=await handler(new Request(origin+'/endpoint',{method:'POST',headers:{origin:requestOrigin,'content-type':'application/json',...(bearer?{Authorization:'Bearer '+bearer}:{})},body:JSON.stringify({action,device,...fields})}));
  return {status:response.status,data:await response.json()};
}
async function gotrue(path,fields,bearer){
  const res=await fetch(auth+path,{method:fields?'POST':'GET',headers:{'Content-Type':'application/json',...(bearer?{Authorization:'Bearer '+bearer}:{})},...(fields?{body:JSON.stringify(fields)}:{})});
  return {status:res.status,data:await res.json()};
}
const email='invitee@example.invalid',password='Fictitious-password-21';
const invitedStudy='33333333-3333-4333-8333-333333333333';
pg("insert into public.estudios(id,nombre) values (:'study','Inviting studio'); insert into public.invitaciones(estudio_id,email,rol) values (:'study',:'email','admin');",{study:invitedStudy,email});
const stats=async()=>(await (await fetch(mail+'/api/v1/messages')).json()).total;
const signup=await call('signup',{email,name:'Persona ficticia',password});
assert.equal(signup.status,200,JSON.stringify({error:signup.data.error}));
assert.equal(await stats(),0);
const user=await gotrue('/user',undefined,signup.data.access_token);
assert.equal(user.status,200);
assert.match(user.data.email,/@acceso\.moderno\.invalid$/);
assert.equal(user.data.app_metadata.moderno_contact_email,email);
assert.throws(()=>pg("begin;set local role authenticated;select set_config('request.jwt.claim.sub',:'user',true);select public.app_aceptar_invitacion(:'study');commit;",{user:user.data.id,study:invitedStudy}),/Command failed/);
assert.equal(pg('select count(*) from public.invitaciones;'),'1');
assert.throws(()=>pg("insert into public.invitaciones(estudio_id,email,rol) values (:'study',:'email','admin');",{study:invitedStudy,email:user.data.email}),/Command failed/);
assert.equal((await call('login',{email,password})).status,200);
assert.equal((await call('login',{email,password:'Incorrecta-56789'})).status,401);
assert.equal((await call('signup',{email,name:'Duplicate',password})).status,409);
assert.equal((await call('recover',{},signup.data.access_token)).status,403);
assert.equal((await call('recovery',{email},undefined,'https://another.example.invalid')).status,403);
console.log('PASS: real GoTrue signup without mail, protected aliases, duplicate handling, login, invitation rejected.');
assert.equal((await call('reset',{email})).status,200);
for(let n=0;n<40 && !(await stats());n++) await new Promise(resolve=>setTimeout(resolve,100));
const messages=await (await fetch(mail+'/api/v1/messages')).json();
assert.equal(messages.total,1);
const body=await (await fetch(mail+'/api/v1/message/'+messages.messages[0].ID)).json();
const content=body.HTML||body.Text;
const token=content.match(/token=([\w-]+)/)?.[1];
assert.ok(token,'Missing OTP token in test mail');
const type=content.match(/type=([\w-]+)/)?.[1];
assert.ok(type==='signup'||type==='magiclink');
const otp=await gotrue('/verify',{type,token_hash:token});
assert.equal(otp.status,200);
const proof=JSON.parse(Buffer.from(otp.data.access_token.split('.')[1],'base64url').toString());
assert.ok(proof.amr.some(method=>method.method==='otp'));
assert.equal((await call('recover',{device:'3'.repeat(64)},otp.data.access_token)).status,403);
const recovery=await call('recover',{},otp.data.access_token);
assert.equal(recovery.status,200,JSON.stringify({error:recovery.data.error}));
const switched=await gotrue('/verify',{type:'recovery',token_hash:recovery.data.token_hash});
assert.equal(switched.status,200);
assert.equal(switched.data.user.id,user.data.id);
const replacement='Another-fictitious-password-123';
const changed=await fetch(auth+'/user',{method:'PUT',headers:{Authorization:'Bearer '+switched.data.access_token,'content-type':'application/json'},body:JSON.stringify({password:replacement})});
assert.equal(changed.status,200);
assert.equal((await call('login',{email,password})).status,401);
assert.equal((await call('login',{email,password:replacement})).status,200);
assert.equal(pg("begin;set local role authenticated;select set_config('request.jwt.claim.sub',:'user',true);select public.app_aceptar_invitacion(:'study')->>'estudio_id';commit;",{user:otp.data.user.id,study:invitedStudy}).split('\n').filter(line=>line===invitedStudy).length,1);
console.log('PASS: mailbox and known browser proof, password actually changed, existing invitation accepted by its real recipient.');

const pendingEmail='pending@example.invalid';
const pending=await gotrue('/signup',{email:pendingEmail,password});
assert.equal(pending.status,200);
assert.equal(pending.data.access_token,undefined);
assert.equal((await call('signup',{email:pendingEmail,name:'New study',password:replacement})).status,200);
assert.equal((await call('reset',{email:pendingEmail})).status,200);
assert.equal(pg("select email_confirmed_at is null from auth.users where email=:'email';",{email:pendingEmail}),'t');
assert.equal(await stats(),2,'Only the earlier password signup should send mail to this unverified mailbox.');
console.log('PASS: direct password recovery does not confirm a legacy pending password signup.');
