import {chromium} from 'playwright'
import {defs} from '../model.mjs'
import assert from 'node:assert/strict'
import {readFile,mkdir} from 'node:fs/promises'
import path from 'node:path'
const browser=await chromium.launch({channel:'chrome'})
const errors=[]
const me={id:crypto.randomUUID(),title:'Equipo de pruebas',role:'Superadministrador',email:'test@example.invalid'}
const state={me,rows:[],studios:[],staff:[{...me,status:'Activo'}],events:[],comments:[]}
const client={id:crypto.randomUUID(),kind:'clients',title:'Estudio Prueba',country:'España',city:'Jaén',email:'estudio@example.invalid',status:'Activo',rev:1,created:new Date().toISOString(),updated:new Date().toISOString()}
state.rows.push(client)
const now=new Date().toISOString().slice(0,10)
function example(kind,title,status,extras={}){
 state.rows.push({kind,id:crypto.randomUUID(),title,status,created:client.created,updated:client.updated,rev:1,...extras})
}
for(const [title,country,city] of [['Línea','España','Madrid'],['Atelier P','Portugal','Oporto'],['Muestra','España','Sevilla'],['Casa Norte','Francia','Lyon']])example('clients',title,'Activo',{country,city})
example('tasks','Preparar la demostración','En curso',{owner:me.id,date:now})
example('calendar','Reunión de producto','Programado',{owner:me.id,date:now,time:'10:30'})
example('support','Revisar el acceso al portal','Abierto',{client:client.id,priority:'Urgente'})
example('plans','Estudio','Activa',{client:client.id,date:now,amount:84})
example('invoices','PR-001','Impagada',{client:client.id,date:now,amount:68})
;[420,750,610,820,920,1120,1060,1250,1380,1270,1470,1630].forEach((amount,i)=>example('invoices','F-'+i,'Cobrada',{amount,paid:now.slice(0,5)+String(i+1).padStart(2,'0')+'-01'}))
if(process.env.ADMIN_CAPTURE==='1')await mkdir('checks',{recursive:true})
const page=await browser.newPage({viewport:{width:1440,height:950}})
page.setDefaultTimeout(5000)
page.on('pageerror',e=>{errors.push(e.message);console.error('UI:',e.message)})
page.on('console',m=>{if(m.type()==='error')console.error('console:',m.text().slice(0,200))})
await page.route('**/*',async r=>{
 const url=new URL(r.request().url())
 if(url.hostname==='chsilowzrtumbcofspwv.supabase.co'){
  const {op,args}=r.request().postDataJSON()
  let json
  if(['login','renew','verify'].includes(op))json={access:'test',refresh:'testing',expires:3000}
  else if(op==='factor')json={id:'test'}
  else if(op==='read'||op==='open')json=state
  else if(op==='save'){
   const it={...client,id:args.id||crypto.randomUUID(),kind:args.kind,...args.data}
   state.rows=[it,...state.rows.filter(x=>x.id!==it.id)]
   json={id:it.id}
  }else if(op==='comment'){state.comments.push({id:1,item:args.id,body:args.body,author:me.title,at:client.updated});json={id:args.id}}
  else json={}
  return r.fulfill({json,headers:{'Access-Control-Allow-Origin':'https://admin.moderno.app'}})
 }
 if(url.hostname!=='admin.moderno.app')return r.abort()
 const name=path.basename(url.pathname)||'index.html'
 return r.fulfill({path:'admin/dist/'+name})
})
const btn=name=>page.getByRole('button',{name,exact:true})
const title=t=>page.getByRole('heading',{name:t,exact:true}).first().waitFor()
const capture=async name=>process.env.ADMIN_CAPTURE==='1'&&page.screenshot({path:'checks/'+name+'.png'})
const route=async k=>{await page.locator('[data-desktop-view="'+k+'"]').first().click();await title(defs[k.replace('proyecto:','')]?.label||({workspace:'Mis tareas',calendario:'Calendario',mail:'Conversaciones',informes:'Estadísticas',integraciones:'Sistema','settings:equipo':'Equipo','settings:cuenta':'Seguridad','settings:preferencias':'Configuración'})[k])}
try{
 await page.goto('https://admin.moderno.app/')
 await btn('Iniciar sesión').waitFor()
 await capture('01-login')
 await page.getByLabel('Correo de trabajo').fill(me.email)
 await page.getByLabel('Contraseña').fill('ficticia-de-prueba')
 await btn('Iniciar sesión').click()
 await page.getByLabel('Código de seis cifras').fill('123456')
 await btn('Verificar y entrar').click()
 await title('Centro de control')
 await page.locator('.recharts-bar-rectangle').first().waitFor();await page.evaluate(()=>document.fonts.ready);await capture('02-inicio')
 await page.locator('[data-desktop-view="proyecto:clients"]').first().click();await title('Clientes')
 await btn('Estudio Prueba').click()
 await page.getByLabel('Comentario interno').fill('Consulta ficticia')
 await btn('Añadir').click()
 await page.getByText('Consulta ficticia').waitFor()
 await capture('03-cliente')
 await page.keyboard.press('Escape')
 await btn('Añadir estudio').click()
 await page.locator('#field-title').fill('Otro estudio')
 await page.locator('#field-email').fill('otro@example.invalid')
 await page.locator('#field-country').fill('España')
 await btn('Guardar').click()
 await page.getByRole('dialog').getByText('Otro estudio',{exact:true}).first().waitFor()
 await page.keyboard.press('Escape')
 await btn('Plataforma').click()
 console.log('Vistas:',await page.locator('[data-desktop-view]').evaluateAll(els=>els.map(el=>el.getAttribute('data-desktop-view'))))
 const all=await page.locator('[data-desktop-view]').evaluateAll(els=>els.map(el=>el.getAttribute('data-desktop-view')))
 for(const k of all.filter(k=>k!=='home'&&k!=='oficina'&&k!=='proyectos')){
  await route(k)
  const form=page.getByRole('button',{name:/^Añadir /}).first()
  if(await form.count()){
   await form.click()
   await page.getByRole('dialog').waitFor()
   await page.keyboard.press('Escape')
   await page.getByRole('dialog').waitFor({state:'hidden'})
  }
 }
 assert.ok(all.length>=25)
 await route('calendario')
 await capture('04-calendario')
 await btn('Cambiar tema').click()
 for(const width of [820,390]){
  await page.setViewportSize({width,height:844})
  await page.waitForTimeout(300)
  await capture('05-movil-'+width)
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 }
 await page.getByRole('button',{name:/Abrir men|Mostrar men|Desplegar men/i}).first().click()
 await page.getByText('Clientes y negocio',{exact:true}).first().waitFor()
 await page.keyboard.press('Escape')
 await btn('Cerrar sesión').first().click()
 await btn('Iniciar sesión').waitFor()
 assert.deepEqual(errors,[])
} catch(e){
 console.error('Contenido:',(await page.locator('body').innerText()).slice(0,1200))
 await capture('error')
 throw e
} finally{await browser.close()}
