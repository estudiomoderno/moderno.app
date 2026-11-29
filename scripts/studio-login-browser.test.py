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
    window.authCalls=[];window.dbCalls=[];window.authError='Invalid credentials';
    window.fixtureUser={id:'login-user',email:'persona@example.invalid',email_confirmed_at:'2026-11-28T00:00:00Z',user_metadata:{name:'Persona ficticia'},app_metadata:{provider:'email'}};
    window.fixtureSession=null;
    window.fixtureMembership=null;window.fixtureStudyName='Mi estudio';
    const signIn=()=>{window.fixtureSession={user:fixtureUser,access_token:'fictitious-test-token'};fixtureAuthEvent('SIGNED_IN',fixtureSession);};
    window.fixtureGoogle=(existing=false)=>{
      fixtureUser.app_metadata.provider='google';fixtureUser.user_metadata={name:'Persona ficticia'};
      fixtureMembership=existing?{estudio_id:'login-study',rol:'colaborador'}:null;
      if(existing)window.fixtureRows=[];
      signIn();
    };
    if(sessionStorage.getItem('fixture-resume')==='true'){
      fixtureUser.user_metadata.moderno_studio_setup='pending';
      window.fixtureSession={user:fixtureUser,access_token:'fictitious-test-token'};
    }
    window.supabase={createClient(url,key){if(url!=='https://login-fixture.supabase.co')throw Error('Unexpected backend');return {auth:{
     getSession:async()=>({data:{session:fixtureSession},error:null}),
     onAuthStateChange:cb=>{window.fixtureAuthEvent=cb;return {data:{subscription:{unsubscribe(){}}}};},
     getUser:async()=>({data:{user:fixtureUser}}),
     signInWithPassword:async args=>{authCalls.push({kind:'password',args});await new Promise(r=>setTimeout(r,150));if(!authError)signIn();return {error:authError?{message:authError,code:window.authErrorCode}:null};},
     signUp:async args=>{authCalls.push({kind:'signup',args});return {data:{session:null},error:null};},
     verifyOtp:async args=>{authCalls.push({kind:'verify',args});if(args.token!=='714625')return {error:{status:403}};window.fixtureRows=[];fixtureUser.user_metadata.moderno_studio_setup='pending';signIn();return {data:{session:fixtureSession},error:null};},
     resend:async args=>{authCalls.push({kind:'resend',args});return {data:{},error:null};},
     resetPasswordForEmail:async(email,args)=>{authCalls.push({kind:'reset',email,args});return {error:null};},
     updateUser:async args=>{authCalls.push({kind:'update',args});Object.assign(fixtureUser.user_metadata,args.data);return {data:{user:fixtureUser},error:null};},
     signInWithOAuth:async args=>{authCalls.push({kind:'oauth',args});return {data:{url:'https://google.example.invalid'},error:null};},
     signOut:async()=>{window.fixtureSession=null;fixtureAuthEvent('SIGNED_OUT');return {error:null};}
    },from(table){
      if(table==='miembros')return {select(){return this},eq(){return this},limit(){return this},maybeSingle:async()=>({data:fixtureMembership})};
      if(table==='estudios')return {
        update(change){dbCalls.push({name:'rename',change});this.change=change;return this;},
        eq(column,id){if(column!=='id'||id!=='new-study')throw Error('Wrong study ID');return this;},
        select(){return this},
        async single(){
          if(window.fixtureRenameError){window.fixtureRenameError=false;return {error:{message:'simulated connection failure'}};}
          window.fixtureStudyName=this.change.nombre;return {data:{id:'new-study'}};
        }
      };
      throw Error('Unexpected table '+table);
    },rpc:async(name,args)=>{
      dbCalls.push({name,args});
      if(name==='unirse_al_estudio'){
        if(fixtureMembership)return {data:{...fixtureMembership,nombre:fixtureStudyName,nuevo:false}};
        if(fixtureUser.user_metadata.moderno_studio_setup==='pending'||fixtureUser.app_metadata.provider==='google'){
          fixtureMembership={estudio_id:'new-study',rol:'admin'};return {data:{...fixtureMembership,nuevo:true}};
        }
        return {data:{estudio_id:'login-study',rol:'colaborador'}};
      }
      if(name==='app_rol')return {data:fixtureMembership?.rol||'colaborador'};
      if(name==='app_equipo')return {data:{roles:[{id:'fixture-collaborator',perfil:'colaborador'}]}};
      if(name==='app_equipo_invitar')return {data:null};
      if(name==='app_leer_bloques')return {data:fixtureRows};
      if(name==='app_guardar_lote'||name==='app_guardar_lote_delta')return {data:[]};
      throw Error('Unexpected RPC '+name);
    },channel:()=>({on(){return this},subscribe(){return this}}),removeChannel:async()=>{}};}};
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
  for width,height in [(1440,1000),(1024,768),(900,500),(768,1024),(390,844),(320,568)]:
   page=browser.new_page(viewport={'width':width,'height':height},locale='es-ES',color_scheme='light');errors=[];writes=[]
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
   logo=page.locator('.studio-login-symbol:visible').bounding_box();field=page.locator('#lgEmail').bounding_box()
   assert abs(logo['x']+logo['width']/2-field['x']-field['width']/2)<1,(logo,field)
   assert logo['y']+logo['height']<field['y']
   expect(page.locator('#lg-apple')).to_have_count(0)
   assert page.locator('#lgEmail').get_attribute('autocomplete')=='username'
   assert page.locator('#lgPass').get_attribute('autocomplete')=='current-password'
   assert page.locator('.studio-login-scene').is_visible()==(width>=768)
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
   assert screen.evaluate('e=>e.scrollWidth<=e.clientWidth')
   page.wait_for_function("document.querySelector('.studio-login-photo').complete&&document.querySelector('.studio-login-photo').naturalWidth===640")
   expect(screen.locator('#login-language,#login-theme,.studio-login-footer')).to_have_count(0)
   expect(screen.get_by_role('button',name='Regístrate Gratis',exact=True)).to_be_visible()
   expect(page.get_by_role('heading',name='Iniciar sesión',exact=True)).to_be_visible()
   assert 'Geist Variable' in screen.evaluate('e=>getComputedStyle(e).fontFamily')
   assert 'Geist Variable' in page.locator('#login-step h1').evaluate('e=>getComputedStyle(e).fontFamily')
   assert page.locator('#lgEmail').evaluate('e=>parseFloat(getComputedStyle(e).fontSize)>=14')
   assert page.locator('#lg-mail').evaluate('e=>e.getBoundingClientRect().height>=32')
   assert page.locator('#loginScreen .verTag').count()==0
   expect(screen).to_have_attribute('lang','es')
   light=screen.evaluate('e=>getComputedStyle(e).backgroundColor')
   expect(screen.locator('.studio-login-symbol:visible')).to_have_attribute('src','/brand/moderno_app_simbolo_negro.svg?v=201')
   page.emulate_media(color_scheme='dark')
   page.evaluate("document.body.classList.add('dark');localStorage.setItem('moderno.settings.theme','dark')")
   expect(screen).to_have_class('studio-login')
   assert screen.evaluate('e=>getComputedStyle(e).backgroundColor')==light
   assert screen.evaluate('e=>getComputedStyle(e).colorScheme')=='light'
   expect(screen.locator('.studio-login-symbol:visible')).to_have_attribute('src','/brand/moderno_app_simbolo_negro.svg?v=201')
   if width==1440:
    grid=screen.locator('#login-grid svg svg rect')
    expect(grid).to_have_count(44)
    page.wait_for_function("Array.from(document.querySelectorAll('#login-grid svg svg rect')).some(r=>Number(r.style.opacity)>0)")
    page.emulate_media(reduced_motion='reduce');expect(grid).to_have_count(0)
    expect(screen.locator('#login-grid pattern')).to_have_count(1)
    page.emulate_media(reduced_motion='no-preference');expect(grid).to_have_count(44)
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
   assert page.evaluate("authCalls.every(x=>x.kind!=='signup')")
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
   print(width,height,'PASS: ReUI layout, light theme even on dark devices, password visibility, Enter, login, reset, Google and sign-out; fictitious auth only',flush=True)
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
  for width in [1440,768,320]:
   page=browser.new_page(viewport={'width':width,'height':920},locale='es-ES',color_scheme='dark' if width==320 else 'light',reduced_motion='reduce')
   errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
   page.add_init_script(auth_fixture)
   messages=[]
   def route_registration(route):
    request=route.request
    if request.method=='POST' and request.url==origin+'/api/enviar-invitacion.php':
     messages.append(request.post_data_json)
     assert request.headers['authorization']=='Bearer fictitious-test-token'
     route.fulfill(status=200,json={'ok':True})
    elif request.url.startswith(origin+'/') and request.method in ['GET','HEAD']:route.continue_()
    else:route.abort()
   page.route('**/*',route_registration)
   page.goto(origin,wait_until='networkidle')
   page.emulate_media(color_scheme='dark')
   page.evaluate("document.body.classList.add('dark')")
   progress=page.locator('#registration-progress')
   expect(progress).to_be_hidden()
   page.get_by_role('button',name='Regístrate Gratis',exact=True).click()
   expect(progress.get_by_text('Paso 1 de 6',exact=True)).to_be_visible()
   expect(progress.get_by_role('navigation')).to_be_visible()
   assert progress.evaluate("e=>getComputedStyle(e).colorScheme==='light'")
   assert progress.get_by_text('Paso 1 de 6').bounding_box()['y']<page.locator('#register-step h1').bounding_box()['y']
   expect(page.get_by_text('Crea tu cuenta para continuar con la configuración de tu estudio.',exact=True)).to_be_visible()
   assert page.evaluate("authCalls.length===0&&dbCalls.length===0")
   if width==1440:
    progress.get_by_role('button',name='Volver al paso anterior').click()
    expect(progress).to_be_hidden()
    expect(page.get_by_role('heading',name='Iniciar sesión',exact=True)).to_be_visible()
    page.get_by_role('button',name='Regístrate Gratis',exact=True).click()
    expect(progress.get_by_text('Paso 1 de 6',exact=True)).to_be_visible()
   expect(page.locator('#register-step .studio-login-symbol:visible')).to_have_attribute('src','/brand/moderno_app_simbolo_negro.svg?v=201')
   assert page.locator('#register-step').evaluate("e=>getComputedStyle(e).colorScheme==='light'")
   expect(page.get_by_role('heading',name='Crea tu cuenta gratis',exact=True)).to_be_visible()
   google_icon=page.locator('#register-google svg')
   expect(google_icon).to_be_visible()
   assert google_icon.evaluate("""icon => {
    const original=document.querySelector('#lg-google svg');
    const loginPaths=Array.from(original.querySelectorAll('path'),p=>p.getAttribute('d'));
    const registerPaths=Array.from(icon.querySelectorAll('path'),p=>p.getAttribute('d'));
    const links=Array.from(icon.querySelectorAll('*')).flatMap(el=>Array.from(el.attributes)).flatMap(attr=>[
      ...Array.from(attr.value.matchAll(/url\\(#([^)]+)\\)/g), match=>match[1]),
      ...((attr.localName==='href'&&attr.value.startsWith('#'))?[attr.value.slice(1)]:[])
    ]);
    const bounds=icon.getBoundingClientRect();
    return bounds.width===16&&bounds.height===16&&icon.getAttribute('viewBox')===original.getAttribute('viewBox')&&
      JSON.stringify(loginPaths)===JSON.stringify(registerPaths)&&links.length>0&&
      links.every(id=>icon.contains(document.getElementById(id)));
   }"""), 'Registration must render the original auth-1 Google drawing with all SVG references inside its own icon'
   expect(page.get_by_label('Nombre',exact=True)).to_be_focused()
   expect(page.locator('#lgAlt')).to_be_hidden()
   page.locator('#register-name').fill('Persona ficticia')
   page.locator('#register-email').fill('persona@example.invalid')
   page.locator('#register-password').fill('Contraseña-ficticia-123')
   page.get_by_role('button',name='Crear cuenta gratis',exact=True).click()
   expect(page.get_by_role('heading',name='Verifica tu correo',exact=True)).to_be_visible()
   expect(progress.get_by_text('Paso 1 de 6',exact=True)).to_be_visible()
   assert page.evaluate("authCalls.some(x=>x.kind==='signup'&&x.args.options.data.moderno_auth_flow==='signup-otp'&&x.args.email==='persona@example.invalid')")
   assert page.locator('#register-password').input_value()==''
   expect(page.locator('#register-verify-step .studio-login-symbol:visible')).to_have_attribute('src','/brand/moderno_app_simbolo_negro.svg?v=201')
   assert page.locator('#register-verify-content [data-slot=card]').evaluate("e=>getComputedStyle(e).colorScheme==='light'&&getComputedStyle(e).backgroundColor===getComputedStyle(document.getElementById('loginScreen')).backgroundColor")
   expect(page.locator('#register-verify-step')).to_contain_text('sigue el enlace de confirmación')
   expect(page.locator('[data-slot=input-otp-slot]')).to_have_count(6)
   assert page.locator('[data-slot=input-otp-slot]').evaluate_all('slots => slots.every(slot => { const box=slot.getBoundingClientRect(), card=slot.closest("[data-slot=card]").getBoundingClientRect(); return box.width===44&&box.height===36&&box.left>=card.left&&box.right<=card.right; })')
   assert page.locator('#register-verify-step').evaluate('e=>e.scrollWidth<=e.clientWidth')
   expect(page.get_by_role('button',name='Verificar',exact=True)).to_be_disabled()
   expect(page.get_by_role('button',name='Reenviar código',exact=True)).to_be_disabled()
   if width==1440:
    page.reload(wait_until='networkidle')
    page.evaluate("window.authError='Email not confirmed';window.authErrorCode='email_not_confirmed'")
    page.locator('#lgEmail').fill('persona@example.invalid')
    page.locator('#lgPass').fill('Contraseña-ficticia-123')
    page.locator('#lg-mail').click()
    expect(page.get_by_role('heading',name='Verifica tu correo',exact=True)).to_be_visible()
    page.get_by_role('button',name='Reenviar código',exact=True).click()
    expect(page.get_by_role('status').filter(has_text='Hemos solicitado un nuevo código')).to_be_visible()
    assert page.evaluate("authCalls.some(x=>x.kind==='resend'&&x.args.type==='signup'&&x.args.email==='persona@example.invalid')")
   otp=page.get_by_label('Código',exact=True)
   otp.fill('137532')
   page.get_by_role('button',name='Verificar',exact=True).click()
   expect(page.get_by_role('status').filter(has_text='El código no es válido')).to_be_visible()
   expect(otp).to_have_attribute('aria-invalid','true')
   expect(otp).to_have_value('')
   otp.fill('714625')
   page.get_by_role('button',name='Verificar',exact=True).click()
   wizard=page.locator('#studio-onboarding')
   expect(wizard.get_by_role('heading',name='Configuración del estudio',exact=True)).to_be_visible()
   expect(page.locator('#loginScreen')).to_be_hidden()
   expect(progress).to_be_hidden()
   expect(wizard.get_by_text('Paso 2 de 6',exact=True)).to_be_visible()
   assert wizard.evaluate("e=>getComputedStyle(e).colorScheme==='light'&&e.scrollWidth<=e.clientWidth")
   assert wizard.get_by_role('heading',name='Configuración del estudio').evaluate("e=>getComputedStyle(e).fontFamily.includes('Geist Variable')")
   expect(wizard.locator('header img')).to_have_attribute('src','/brand/moderno_app_simbolo_negro.svg?v=201')
   page.wait_for_function("Array.from(document.querySelector('#studio-onboarding').shadowRoot.querySelectorAll('img[src$=\".jpg\"]')).filter(i=>i.complete&&i.naturalWidth===1080).length>=3")
   assert page.evaluate("!dbCalls.some(x=>x.name==='unirse_al_estudio')")
   assert page.evaluate("authCalls.some(x=>x.kind==='verify'&&x.args.type==='email'&&x.args.email==='persona@example.invalid')")
   wizard.get_by_label('Nombre completo').fill('Lucía Martin')
   wizard.get_by_label('Zona horaria').fill('Madrid')
   wizard.get_by_role('option',name='Europa · Madrid',exact=True).click()
   wizard.get_by_role('button',name='Continuar',exact=True).click()
   expect(wizard.get_by_role('heading',name='Tipo de estudio',exact=True)).to_be_visible()
   expect(wizard.get_by_role('button',name='Continuar',exact=True)).to_be_disabled()
   expect(wizard.get_by_role('radio')).to_have_count(3)
   wizard.get_by_role('radio',name='Arquitectura',exact=True).click()
   wizard.get_by_role('button',name='Continuar',exact=True).click()
   expect(wizard.get_by_role('heading',name='¿Cómo nos has conocido?',exact=True)).to_be_visible()
   if width==768:
    wizard.get_by_role('button',name='Otro',exact=True).click()
    wizard.get_by_label('¿Dónde conociste Moderno.app?').fill('Feria ficticia')
    wizard.get_by_role('button',name='Continuar',exact=True).click()
   else:
    wizard.get_by_role('button',name='Omitir',exact=True).click()
   wizard.get_by_label('Nombre del estudio',exact=False).fill('Estudio Ficticio')
   wizard.get_by_role('button',name='2-10',exact=True).click()
   wizard.get_by_role('button',name='Continuar',exact=True).click()
   expect(wizard.get_by_role('heading',name='Invita a miembros',exact=True)).to_be_visible()
   expect(wizard.get_by_text('Paso 6 de 6',exact=True)).to_be_visible()
   if width==1440:
    page.evaluate("sessionStorage.setItem('fixture-resume','true')")
    page.reload(wait_until='networkidle')
    expect(wizard.get_by_role('heading',name='Invita a miembros',exact=True)).to_be_visible()
    wizard.get_by_label('Correo de la persona 1').fill('colaborador@example.invalid')
    wizard.get_by_label('Rol de la persona 1',exact=True).click()
    expect(wizard.get_by_role('option',name='Administrador',exact=False)).to_be_visible()
    wizard.get_by_role('option',name='Colaborador',exact=False).click()
    wizard.get_by_role('button',name='Añadir otra invitación').click()
    wizard.get_by_label('Correo de la persona 2').fill('colaborador@example.invalid')
    wizard.get_by_role('button',name='Crear espacio de trabajo').click()
    expect(wizard.get_by_role('alert')).to_contain_text('correo diferente')
    assert page.evaluate("!dbCalls.some(x=>x.name==='unirse_al_estudio')")
    wizard.get_by_label('Correo de la persona 2').fill('')
    page.evaluate("window.fixtureRenameError=true")
    wizard.get_by_role('button',name='Crear espacio de trabajo').click()
    expect(wizard.get_by_role('alert')).to_contain_text('No se pudo guardar el nombre')
   wizard.get_by_role('button',name='Crear espacio de trabajo').click()
   expect(wizard.get_by_role('heading',name='Estudio Ficticio ya está listo')).to_be_visible()
   assert page.evaluate("dbCalls.filter(x=>x.name==='unirse_al_estudio').length===1")
   assert page.evaluate("authCalls.some(x=>x.kind==='update'&&x.args.data?.timezone==='Europe/Madrid'&&x.args.data.moderno_studio_onboarding.type==='arquitectura'&&x.args.data.moderno_studio_onboarding.teamSize==='small')")
   selected_source=page.evaluate("fixtureUser.user_metadata.moderno_studio_onboarding")
   assert selected_source['discovery']==('other' if width==768 else None)
   assert selected_source['discoveryOther']==('Feria ficticia' if width==768 else None)
   if width==1440:
    assert messages==[{'email':'colaborador@example.invalid','estudio_id':'new-study'}],messages
    assert page.evaluate("dbCalls.some(x=>x.name==='app_equipo_invitar'&&x.args.p_role_id==='fixture-collaborator'&&!x.args.p_admin)")
   else:assert messages==[]
   page.evaluate("sessionStorage.removeItem('fixture-resume');window.fixtureRows=[]")
   wizard.get_by_role('button',name='Abrir espacio de trabajo').click()
   expect(wizard).to_be_hidden()
   page.wait_for_function("!_accessLoading&&ESTUDIO_ID==='new-study'")
   assert page.evaluate("state.account.name==='Estudio Ficticio'&&state.account.studioDetails.type==='Arquitectura'")
   page.reload(wait_until='networkidle')
   page.get_by_role('button',name='Regístrate Gratis',exact=True).click()
   page.locator('#register-google').click()
   page.wait_for_function("authCalls.some(x=>x.kind==='oauth'&&x.args.provider==='google')")
   assert page.evaluate("authCalls.length===1&&authCalls[0].args.options.redirectTo.startsWith(location.origin)")
   expect(page.locator('#register-verify-step')).to_be_hidden()
   page.evaluate(f"fixtureGoogle({'true' if width==768 else 'false'})")
   if width==768:
    page.wait_for_function("!_accessLoading&&ESTUDIO_ID==='login-study'")
    expect(wizard).to_be_hidden()
    assert page.evaluate("!dbCalls.some(x=>x.name==='rename')")
   else:
    expect(wizard.get_by_role('heading',name='Configuración del estudio',exact=True)).to_be_visible()
    expect(wizard.get_by_role('button',name='Volver al paso anterior')).to_be_visible()
    assert page.evaluate("authCalls.every(x=>x.kind!=='verify')&&!dbCalls.some(x=>x.name==='unirse_al_estudio')")
    wizard.get_by_role('button',name='Volver al paso anterior').click()
    expect(wizard).to_be_hidden()
    expect(page.get_by_role('heading',name='Iniciar sesión')).to_be_visible()
   assert not errors,errors
   print(width,'PASS: registration, OTP, Google, ReUI onboarding, workspace and optional invitations',flush=True)
   page.close()
  browser.close()
finally:server.terminate();server.wait(timeout=5)
