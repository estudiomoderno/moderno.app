import { validate } from "./model.mjs"

const project='https://chsilowzrtumbcofspwv.supabase.co'
const origin='https://admin.moderno.app'
const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization,content-type','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'private, no-store','Content-Type':'application/json','Vary':'Origin'}
const respond=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers})
class Failure extends Error {constructor(public status:number,message:string){super(message)}}
const unauthorized=()=>new Failure(403,'Acceso no autorizado. Comprueba tu cuenta interna.')
async function call(path:string,body?:unknown,auth='',admin=false){
 const key=Deno.env.get(admin?'SUPABASE_SERVICE_ROLE_KEY':'SUPABASE_ANON_KEY')!
 const res=await fetch(project+path,{method:body===undefined?'GET':'POST',headers:{apikey:key,Authorization:auth||'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(12000)})
 const data=await res.json().catch(()=>null)
 if(!res.ok){
   if(res.status===429)throw new Failure(429,'Demasiados intentos. Espera antes de volver a intentarlo.')
   if(data?.code==='23505')throw new Failure(409,'Hay otro registro con ese correo, número o código.')
   const errors:Record<string,string>={conflict:'Otro compañero modificó esta ficha. Actualiza antes de continuar.',linked:'Revisa los registros vinculados antes de archivar o recuperar.',self_change:'Tu propio perfil está protegido.',immutable_email:'Suspende la cuenta anterior y crea otra para el nuevo correo.',invalid_relation:'Vuelve a elegir un registro activo.'}
   if(Object.hasOwn(errors,data?.message))throw new Failure(409,errors[data.message])
   if(res.status>=500)throw new Failure(502,'Servicio temporalmente no disponible.')
   if(data?.code==='42501')throw unauthorized()
   if(path.endsWith('/verify'))throw new Failure(400,'Código incorrecto o caducado.')
   if(path.includes('/token?'))throw new Failure(401,'Credenciales incorrectas, correo sin confirmar o sesión caducada.')
   throw unauthorized()
 }
 return data
}
const rpc=(op:string,args:unknown,actor_id:string|null=null,sid:string|null=null)=>call('/rest/v1/rpc/moderno_staff_rpc',{op,args,actor_id,sid},'',true)
const tokens=(x:any)=>({access:x.access_token,refresh:x.refresh_token,expires:x.expires_in})
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers})
 if(req.method!=='POST'||req.headers.get('origin')!==origin||Deno.env.get('SUPABASE_URL')!==project)return respond({error:'Petición no admitida'},403)
 try{
   if(!req.headers.get('content-type')?.startsWith('application/json')||Number(req.headers.get('content-length'))>48000)throw new Failure(400,'Formato incorrecto')
   const text=await req.text()
   if(text.length>48000)throw new Failure(400,'Registro demasiado grande')
   const {op,args={}}=JSON.parse(text)
   if(op==='health')return respond({environment:'Moderno Prueba',version:1})
   if(op==='register'||op==='login'){
     const email=String(args.email||'').trim().toLowerCase(),password=String(args.password||'')
     if(!email||!password||password.length>256)throw unauthorized()
     if(op==='register'){
       if(password.length<12)throw new Failure(400,'Utiliza al menos doce caracteres.')
       if(await rpc('allowed',{email}))await call('/auth/v1/signup?redirect_to='+encodeURIComponent(origin+'/'),{email,password})
       return respond({requested:true})
     }
     const res=await call('/auth/v1/token?grant_type=password',{email,password})
     if(!res.user.email_confirmed_at||!(await rpc('allowed',{email:res.user.email})))throw unauthorized()
     return respond(tokens(res))
   }
   if(op==='renew')return respond(tokens(await call('/auth/v1/token?grant_type=refresh_token',{refresh_token:args.refresh})))
   const auth=req.headers.get('authorization')||''
   if(!/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/.test(auth))throw unauthorized()
   // Only decode the very token just validated by Auth. SQL independently rechecks session ownership and AAL.
   const user=await call('/auth/v1/user',undefined,auth)
   if(!user?.id||!user.email_confirmed_at)throw unauthorized()
   const claims=JSON.parse(atob(auth.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')))
   if(claims.sub!==user.id||!claims.session_id||claims.is_anonymous)throw unauthorized()
   if(op==='logout'){
     try{if(claims.aal==='aal2')await rpc('close',{},user.id,claims.session_id)}
     finally{await call('/auth/v1/logout?scope=local',{},auth)}
     return respond({ok:true})
   }
   if(op==='factor'||op==='verify'){
     if(!(await rpc('allowed',{email:user.email})))throw unauthorized()
     const factor=(user.factors||[]).find((f:any)=>f.factor_type==='totp'&&f.status==='verified')
     if(op==='factor'){
       if(factor)return respond({id:factor.id})
       const created=await call('/auth/v1/factors',{factor_type:'totp',friendly_name:'Moderno Admin '+crypto.randomUUID().slice(0,6),issuer:'Moderno Admin'},auth)
       // El QR procede de Auth. Nunca se envía la clave a un generador externo.
       return respond({id:created.id,secret:created.totp.secret,qr:created.totp.qr_code})
     }
     if(!/^[a-f0-9-]{36}$/.test(args.id)||!/^\d{6}$/.test(args.code)||(factor&&factor.id!==args.id))throw new Failure(400,'Escribe seis cifras.')
     const prefix='/auth/v1/factors/'+args.id
     const {id}=await call(prefix+'/challenge',{},auth)
     return respond(tokens(await call(prefix+'/verify',{challenge_id:id,code:args.code},auth)))
   }
   if(claims.aal!=='aal2'||!['open','read','save','archive','restore','comment','stripe','refund'].includes(op))throw unauthorized()
   if(op==='save'){
     try{args.data=validate(args.kind,args.data)}catch{throw new Failure(400,'Revisa el contenido de la ficha.')}
   }
   if(op==='comment'&&(!String(args.body||'').trim()||String(args.body).length>4000))throw new Failure(400,'Escribe entre 1 y 4000 caracteres.')
   if(op==='stripe'||op==='refund'){
     const snapshot=await rpc('read',{},user.id,claims.session_id)
     if(!['Superadministrador','Administración'].includes(snapshot.me.role))throw unauthorized()
     const key=Deno.env.get('MODERNO_ADMIN_STRIPE_TEST')||''
     if(!/^(sk|rk)_test_/.test(key))throw new Failure(409,'Falta conectar la clave de Stripe de pruebas.')
     const row=snapshot.rows.find((x:any)=>x.kind==='invoices'&&!x.archived&&x.id===args.id&&x.rev===args.rev)
     if(!row||row.status==='Anulada'||!/^pi_[a-zA-Z0-9]+$/.test(row.stripe))throw new Failure(400,'Se necesita un pago de Stripe de prueba válido.')
     const res=await fetch('https://api.stripe.com/v1/payment_intents/'+row.stripe+'?expand[]=latest_charge',{headers:{authorization:'Bearer '+key,'Stripe-Version':'2026-11-18.endive'}})
     const payment=await res.json()
     if(!res.ok||payment.livemode!==false||payment.currency!=='eur'||payment.amount!==Math.round(row.amount*100))throw new Failure(409,'No coincide el importe, la moneda o el pago de prueba.')
     if(payment.status!=='succeeded'||payment.latest_charge?.amount_refunded&&!payment.latest_charge.refunded)throw new Failure(409,'El pago no está completado o tiene una devolución parcial.')
     if(op==='refund'&&!payment.latest_charge.refunded){
       if(args.confirm!==true||row.status!=='Cobrada'||payment.latest_charge.livemode!==false)throw new Failure(409,'Confirma una factura de prueba cobrada.')
       const refund=await fetch('https://api.stripe.com/v1/refunds',{method:'POST',
        headers:{authorization:'Bearer '+key,'Content-Type':'application/x-www-form-urlencoded','Stripe-Version':'2026-11-18.endive','Idempotency-Key':'admin-test-'+row.id+'-'+row.stripe},
        body:new URLSearchParams({payment_intent:row.stripe,amount:String(payment.amount)})})
       const receipt=await refund.json()
       if(!refund.ok||receipt.livemode!==false||receipt.status!=='succeeded'||receipt.amount!==payment.amount)throw new Failure(409,'Devolución sin confirmar. Concilia la factura antes de continuar.')
       payment.latest_charge.refunded=true
     }
     args.data=validate('invoices',{...row,status:payment.latest_charge?.refunded?'Reembolsada':'Cobrada',paid:new Date(payment.latest_charge.created*1000).toISOString().slice(0,10)})
     return respond(await rpc('save',{kind:'invoices',id:row.id,rev:row.rev,data:args.data},user.id,claims.session_id))
   }
   return respond(await rpc(op,args,user.id,claims.session_id))
 } catch(e){
   return e instanceof Failure?respond({error:e.message},e.status):respond({error:'No se pudo completar la operación.'},500)
 }
})
