// Static contracts for the test Edge Function. No network access or real accounts.
import {test} from 'node:test'
import assert from 'node:assert/strict'
const project='https://chsilowzrtumbcofspwv.supabase.co'
const origin='https://admin.moderno.app'
let serve,allowed=true,enrolled=false,requested
globalThis.Deno={env:{get:k=>k==='SUPABASE_URL'?project:'fixture'},serve:handler=>{serve=handler}}
await import('../index.ts')
const email='team@example.invalid'
const args={email,password:'contraseña-ficticia-de-prueba'}
const claims=Buffer.from(JSON.stringify({sub:'tester',session_id:'fixture',aal:'aal1'})).toString('base64url')
const message=(op,payload={})=>serve(new Request(origin,{method:'POST',
 headers:{origin,authorization:'Bearer test.'+claims+'.test','Content-Type':'application/json'},
 body:JSON.stringify({op,args:payload})}))
globalThis.fetch=async (target,init)=>{
 const url=new URL(target)
 assert.equal(url.origin,project)
 if(url.pathname==='/rest/v1/rpc/moderno_staff_rpc'){
   assert.equal(JSON.parse(init.body).op,'allowed')
   return Response.json(allowed)
 }
 if(url.pathname==='/auth/v1/signup'){
   assert.deepEqual(JSON.parse(init.body),args)
   requested=url
   return Response.json({})
 }
 if(url.pathname==='/auth/v1/user')return Response.json({id:'tester',email,email_confirmed_at:'confirmed',
   factors:enrolled?[{factor_type:'totp',status:'verified',id:'existing'}]:[]})
 if(url.pathname==='/auth/v1/factors'){
   assert.equal(enrolled,false)
   return Response.json({id:'new',totp:{secret:'fixture',qr_code:'<svg></svg>'}})
 }
 throw Error('Unexpected request')
}
test('Only the panel URL is used for allowed signups',async()=>{
 const res=await message('register',{...args,redirect_to:'https://other.invalid/'})
 assert.equal(res.status,200)
 assert.equal(requested.searchParams.get('redirect_to'),origin+'/')
 requested=null
 allowed=false
 const other=await message('register',args)
 assert.equal(other.status,200)
 assert.equal(requested,null)
 assert.deepEqual(await other.json(),await res.json())
 allowed=true
})
test('QR and manual key only during enrollment. No data before MFA',async()=>{
 const first=await message('factor')
 assert.match(first.headers.get('cache-control'),/no-store/)
 assert.deepEqual(await first.json(),{id:'new',secret:'fixture',qr:'<svg></svg>'})
 enrolled=true
 assert.deepEqual(await (await message('factor')).json(),{id:'existing'})
 assert.equal((await message('open')).status,403)
 allowed=false
 assert.equal((await message('factor')).status,403)
})
