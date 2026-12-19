import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import path from 'node:path'
const origin='https://admin.moderno.app'
const api='https://chsilowzrtumbcofspwv.supabase.co/functions/v1/moderno-admin'
const mode=process.env.ADMIN_TEST_MODE
const browser=await chromium.launch({channel:'chrome'})
// Both modes intercept every API request. Live mode only reads static resources.
try {
 for(const width of [1440,390]){
  const page=await browser.newPage({viewport:{width,height:844},serviceWorkers:'block',colorScheme:'dark'})
  page.setDefaultTimeout(7500)
  const errors=[],calls=[]
  let factor
  page.on('pageerror',err=>errors.push(err.message))
  await page.route('**/*',async r=>{
    const req=r.request(),url=new URL(req.url())
    if(req.url()===api && req.method()==='POST'){
      const {op,args}=req.postDataJSON()
      calls.push(op)
      const json=op==='login'?{access:'fixture',refresh:'fixture',expires:300}:op==='factor'?factor:
        op==='verify'?{error:'Código incorrecto o caducado.'}:{requested:true}
      if(op==='verify')assert.equal(args.code,'123456')
      return r.fulfill({status:op==='verify'?400:200,json,headers:{'Access-Control-Allow-Origin':origin}})
    }
    if(url.origin!==origin||req.method()!=='GET'){errors.push('unexpected request');return r.abort()}
    if(mode==='published')return r.continue()
    return r.fulfill({path:'admin/dist/'+(path.basename(url.pathname)||'index.html')})
  })
  const button=name=>page.getByRole('button',{name,exact:true})
  const login=async()=>{
    await page.locator('#email').fill('team@example.invalid')
    await page.locator('#password').fill('ficticia-de-prueba')
    await button('Iniciar sesión').click()
    await page.locator('#code').waitFor()
  }
  const fits=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await page.goto(origin+'/#access_token=demo&refresh_token=demo&type=signup')
  await page.getByText('Has vuelto del correo',{exact:false}).waitFor()
  assert.equal(page.url(),origin+'/')
  assert.deepEqual(calls,[])
  assert.equal(await page.evaluate(()=>localStorage.length+sessionStorage.length),0)
  await page.goto(origin+'/?error_code=otp_expired#error=access_denied')
  await page.getByRole('alert').waitFor()
  assert.equal(page.url(),origin+'/')
  assert.deepEqual(calls,[])
  await button('Primer acceso').click()
  await page.locator('#email').fill('team@example.invalid')
  await page.locator('#password').fill('ficticia-de-prueba')
  await button('Solicitar activación').click()
  await page.getByText('Confirm email address',{exact:false}).waitFor()
  assert.deepEqual(calls,['register'])
  assert.equal(await page.locator('#password').inputValue(),'')
  const key='FICTICIA'.repeat(5)
  factor={id:'fixture',secret:key,qr:'<?xml version="1.0"?><!--sample--><svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect width="100" height="100"/></svg>'}
  await login()
  await page.getByAltText('QR para vincular el autenticador').evaluate(img=>img.decode())
  await fits()
  assert.equal(await page.locator('code').count(),0)
  await button('Configurar sin escanear').click()
  assert.equal(await page.locator('code').innerText(),key)
  await fits()
  await button('Ocultar clave').click()
  assert.equal(await page.locator('code').count(),0)
  await page.locator('#code').fill('123 456')
  await button('Verificar y entrar').click()
  await page.getByRole('alert').waitFor()
  assert.equal(await page.locator('#code').inputValue(),'')
  assert.ok(!calls.includes('open'))
  await button('Volver a iniciar sesión').click()
  factor={id:'fixture',secret:key,qr:'https://other.invalid/not-permitted'}
  await login()
  await button('Copiar clave').waitFor()
  assert.equal(await page.locator('code').innerText(),key)
  await button('Volver a iniciar sesión').click()
  factor={id:'existing'}
  await login()
  assert.equal(await page.locator('code, img[alt^="QR"]').count(),0)
  assert.ok(await button('Verificar y entrar').isDisabled())
  assert.ok(await page.evaluate(()=>!document.documentElement.classList.contains('dark')))
  await fits()
  assert.deepEqual(errors,[])
  console.log('Acceso',mode||'local',width,'px. Retorno, registro, QR, clave manual, reintento y cuenta vinculada correctos.')
  await page.close()
 }
} finally {await browser.close()}
