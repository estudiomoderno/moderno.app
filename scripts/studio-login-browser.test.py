"""ReUI auth-1 in the existing app: responsive UI and auth contracts; no screenshots or real requests."""
from pathlib import Path
import os,socket,subprocess,time,urllib.request,shutil
from playwright.sync_api import sync_playwright,expect
repo=Path(__file__).resolve().parents[1]
with socket.socket() as sock:sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
origin=f'http://127.0.0.1:{port}'
server=subprocess.Popen(['node','scripts/dev-server.mjs'],cwd=repo,env=dict(os.environ,PORT=str(port),SUPABASE_URL='https://login-fixture.supabase.co',SUPABASE_ANON_KEY='sb_publishable_offline_fixture_only_no_credentials_49'),stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
opener=urllib.request.build_opener(urllib.request.ProxyHandler({}))
auth_fixture="""
    window.authCalls=[];window.authError='Invalid credentials';
    window.fixtureUser={id:'login-user',email:'persona@example.invalid',user_metadata:{name:'Persona ficticia'},app_metadata:{provider:'email'}};
    window.supabase={createClient(url,key){if(url!=='https://login-fixture.supabase.co')throw Error('Unexpected backend');return {auth:{
     getSession:async()=>({data:{session:null},error:null}),
     onAuthStateChange:cb=>{window.fixtureAuthEvent=cb;return {data:{subscription:{unsubscribe(){}}}};},
     getUser:async()=>({data:{user:fixtureUser}}),
     signInWithPassword:async args=>{authCalls.push({kind:'password',args});await new Promise(r=>setTimeout(r,150));if(!authError)fixtureAuthEvent('SIGNED_IN',{user:fixtureUser});return {error:authError?{message:authError}:null};},
     signUp:async args=>{authCalls.push({kind:'signup',args});return {error:null};},
     resetPasswordForEmail:async(email,args)=>{authCalls.push({kind:'reset',email,args});return {error:null};},
     updateUser:async args=>{authCalls.push({kind:'update',args});return {error:null};},
     signInWithOAuth:async args=>{authCalls.push({kind:'oauth',args});return {error:null};}
    },rpc:async name=>{if(name==='unirse_al_estudio')return {data:{estudio_id:'login-study',rol:'colaborador'}};if(name==='app_rol')return {data:'colaborador'};if(name==='app_leer_bloques')return {data:fixtureRows};throw Error('Unexpected RPC '+name);},channel:()=>({on(){return this},subscribe(){return this}}),removeChannel:async()=>{}};}};
   """
try:
 for attempt in range(100):
  try:
   with opener.open(origin,timeout=1) as response:assert 'moderno_pruebas_login-fixture' in response.read().decode()
   break
  except OSError:time.sleep(.05)
 else:raise AssertionError('Official isolated server unavailable')
 with sync_playwright() as p:
  browser=p.chromium.launch(executable_path=shutil.which('chromium'),headless=True,args=['--no-sandbox'])
  for width,height in [(1440,1000),(1024,768),(900,500),(800,900),(390,844),(320,568)]:
   page=browser.new_page(viewport={'width':width,'height':height},locale='es-ES');errors=[];writes=[]
   page.on('pageerror',lambda e:errors.append(str(e)))
   page.add_init_script(auth_fixture)
   def route(r):
    if not r.request.url.startswith(origin+'/'):r.abort();return
    if r.request.method not in ['GET','HEAD']:writes.append(r.request.method);r.abort();return
    r.continue_()
   page.route('**/*',route);page.goto(origin,wait_until='networkidle')
   screen=page.locator('#loginScreen');expect(screen).to_be_visible()
   page.wait_for_function("!document.getElementById('appLoading')||getComputedStyle(document.getElementById('appLoading')).display==='none'",timeout=15000)
   expect(page.get_by_role('region',name='Inicio de sesión',exact=True)).to_be_visible()
   expect(page.locator('.studio-login-scene-logo,.studio-login-story,.studio-login-heading')).to_have_count(0)
   logo=page.locator('.studio-login-wordmark').bounding_box();field=page.locator('#lgEmail').bounding_box()
   assert abs(logo['x']+logo['width']/2-field['x']-field['width']/2)<1,(logo,field)
   assert logo['y']+logo['height']<field['y']
   assert page.locator('#lg-apple').is_hidden(), 'Unconfigured Apple must remain hidden'
   assert page.locator('#lgEmail').get_attribute('autocomplete')=='username'
   assert page.locator('#lgPass').get_attribute('autocomplete')=='current-password'
   assert page.locator('.studio-login-scene').is_visible()==(width>=1024)
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
   assert screen.evaluate('e=>e.scrollWidth<=e.clientWidth')
   page.wait_for_function("document.querySelector('.studio-login-photo').complete&&document.querySelector('.studio-login-photo').naturalWidth>0")
   expect(page.locator('.studio-login-footer')).to_have_text('Moderno.app · Versión 2')
   expect(page.get_by_role('heading',name='Iniciar sesión',exact=True)).to_be_visible()
   assert 'Geist Variable' in screen.evaluate('e=>getComputedStyle(e).fontFamily')
   assert 'Geist Variable' in page.locator('#loginScreen h1').evaluate('e=>getComputedStyle(e).fontFamily')
   assert page.locator('#lgEmail').evaluate('e=>parseFloat(getComputedStyle(e).fontSize)>=14')
   assert page.locator('#lg-mail').evaluate('e=>e.getBoundingClientRect().height>=32')
   assert page.locator('#loginScreen .verTag').count()==0
   language=page.locator('#login-language');expect(language).to_be_visible()
   language_box=language.bounding_box();logo_box=page.locator('.studio-login-wordmark').bounding_box()
   assert language_box['x']+language_box['width']<=width and language_box['y']+language_box['height']<logo_box['y'],(language_box,logo_box,page.locator('.studio-login-layout').evaluate('e=>({rect:e.getBoundingClientRect().toJSON(),padding:getComputedStyle(e).padding,align:getComputedStyle(e).alignItems,rootScroll:e.parentElement.scrollTop})'))
   for code,label in [('en','Email address'),('fr','Adresse e-mail'),('it','Indirizzo email'),('pt','Endereço de email'),('es','Correo electrónico')]:
    language.select_option(code);expect(page.get_by_label(label,exact=True)).to_be_visible();expect(screen).to_have_attribute('lang',code)
   assert page.evaluate("APP_LANG==='es'"), 'Login preference must not enable incomplete app translations'
   if width in [1440,390]:
    language.select_option('en');page.reload(wait_until='networkidle')
    expect(page.get_by_label('Email address',exact=True)).to_be_visible();expect(language).to_have_value('en')
    language.select_option('es')
   light=screen.evaluate('e=>getComputedStyle(e).backgroundColor')
   page.get_by_role('button',name='Usar modo oscuro',exact=True).click()
   expect(screen).to_have_class('studio-login dark')
   assert screen.evaluate('e=>getComputedStyle(e).backgroundColor')!=light
   assert page.locator('.studio-login-wordmark').evaluate('e=>getComputedStyle(e).content').find('modernoapp-blanco')>=0
   page.get_by_role('button',name='Usar modo claro',exact=True).click()
   assert screen.evaluate('e=>getComputedStyle(e).backgroundColor')==light
   page.get_by_label('Correo electrónico',exact=True).fill('persona@example.invalid')
   page.get_by_label('Contraseña',exact=True).fill('Fictional-password-123')
   page.get_by_role('button',name='Mostrar contraseña',exact=True).click()
   expect(page.locator('#lgPass')).to_have_attribute('type','text')
   expect(page.locator('#lgPass')).to_have_value('Fictional-password-123')
   page.get_by_role('button',name='Ocultar contraseña',exact=True).click()
   expect(page.locator('#lgPass')).to_have_attribute('type','password')
   page.locator('#lgPass').press('Enter')
   page.wait_for_function("authCalls.filter(x=>x.kind==='password').length===1")
   expect(page.locator('#lg-mail')).to_be_disabled()
   expect(page.locator('#toast')).to_contain_text('Correo o contraseña incorrectos')
   expect(page.locator('#lg-mail')).to_be_enabled();expect(screen).to_be_visible()
   page.get_by_role('button',name='Crear cuenta',exact=True).click()
   page.wait_for_function("authCalls.some(x=>x.kind==='signup')")
   page.get_by_role('button',name='¿La has olvidado?',exact=True).click()
   expect(page.locator('#rstMail')).to_have_value('persona@example.invalid')
   page.get_by_role('button',name='Enviar enlace',exact=True).click()
   page.wait_for_function("authCalls.some(x=>x.kind==='reset')")
   page.evaluate("fixtureAuthEvent('PASSWORD_RECOVERY',null)")
   expect(page.locator('#np1')).to_be_visible()
   page.locator('#np1').fill('Fictional-password-456');page.locator('#np2').fill('Fictional-password-456')
   page.get_by_role('button',name='Guardar contraseña',exact=True).click()
   page.wait_for_function("authCalls.some(x=>x.kind==='update'&&x.args.password==='Fictional-password-456')")
   page.get_by_role('button',name='Continuar con Google',exact=True).click()
   page.wait_for_function("authCalls.some(x=>x.kind==='oauth'&&x.args.provider==='google')")
   assert page.evaluate("authCalls.every(x=>x.kind!=='oauth'||x.args.options.redirectTo.startsWith(location.origin))")
   language.select_option('en');expect(page.locator('#lg-mail')).to_have_text('Sign in')
   language.select_option('es');expect(page.locator('#lg-mail')).to_have_text('Entrar')
   page.evaluate("showLogin(false)");expect(screen).to_be_hidden()
   page.evaluate("showLogin(true)");expect(screen).to_be_visible()
   page.evaluate("""()=>{
    const cfg=structuredClone(CLOUD_BLOCKS.config.get());cfg.account.name='Estudio ficticio';cfg.users=[];cfg.onboarded=true;
    window.fixtureRows=[{bloque:'config',contenido:cfg,updated_at:'2026-11-28T00:00:00Z',rol:'colaborador'},{bloque:'proyectos',contenido:[],updated_at:'2026-11-28T00:00:00Z',rol:'colaborador'}];
    window.authError=null;
   }""")
   page.locator('#lg-mail').click()
   page.wait_for_function("!_accessLoading&&ESTUDIO_ID==='login-study'",timeout=15000)
   expect(screen).to_be_hidden()
   assert page.evaluate("state.sessionUser.mail==='persona@example.invalid'&&_accessRole==='colaborador'")
   page.evaluate("fixtureAuthEvent('SIGNED_OUT',null)");expect(screen).to_be_visible()
   assert not errors,errors;assert not writes,writes
   print(width,height,'PASS: ReUI layout, two themes, password visibility, Enter, failed/successful login, signup, reset request/callback, Google, Apple hidden, sign-out; fictitious auth only',flush=True)
   page.close()
  for width in [1440,390]:
   for invitation in ['valid','invalid']:
    page=browser.new_page(viewport={'width':width,'height':900},locale='es-ES')
    page.add_init_script(auth_fixture)
    page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') and r.request.method in ['GET','HEAD'] else r.abort())
    study='33333333-3333-4333-8333-333333333333' if invitation=='valid' else 'invalid'
    page.goto(origin+'/?invitacion='+study+'&correo=invited%40example.invalid',wait_until='networkidle')
    expect(page.locator('#login-invite-note')).to_be_visible()
    if invitation=='invalid':
     expect(page.locator('#lgAlt')).to_be_hidden();expect(page.locator('.studio-login-social')).to_be_hidden()
     assert page.evaluate('authCalls.length===0')
    else:
     expect(page.locator('#lgEmail')).to_be_hidden();expect(page.locator('#login-signup')).to_be_hidden()
     expect(page.locator('#lgPassConfirm')).to_be_visible();expect(page.locator('#login-forgot')).to_be_hidden()
     page.locator('#lgPass').fill('Fictional-password-123');page.locator('#lgPassConfirm').fill('Different-password-123')
     page.get_by_role('button',name='Aceptar invitación',exact=True).click()
     expect(page.locator('#toast')).to_contain_text('no coinciden');assert page.evaluate('authCalls.length===0')
     page.locator('#lgPassConfirm').fill('Fictional-password-123')
     page.get_by_role('button',name='Aceptar invitación',exact=True).click()
     page.wait_for_function("authCalls.some(x=>x.kind==='signup'&&x.args.email==='invited@example.invalid'&&x.args.options.emailRedirectTo.includes('invitacion='))")
     page.get_by_role('button',name='Ya tengo cuenta',exact=True).click()
     expect(page.locator('#lgPassConfirm')).to_be_hidden();expect(page.locator('#login-forgot')).to_be_visible()
     expect(page.locator('#lg-mail')).to_have_text('Entrar')
     page.get_by_role('button',name='Continuar con Google',exact=True).click()
     assert page.evaluate("authCalls.some(x=>x.kind==='oauth'&&x.args.options.queryParams.login_hint==='invited@example.invalid'&&x.args.options.redirectTo.includes('invitacion='))")
    print(width,invitation,'PASS: invitation presentation preserves validation, account mode and OAuth hint; no real requests',flush=True)
    page.close()
  browser.close()
finally:server.terminate();server.wait(timeout=5)
