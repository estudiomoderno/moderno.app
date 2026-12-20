"""ReUI auth-1 in the existing app: responsive UI and auth contracts; no screenshots or real requests."""
from pathlib import Path
import os,socket,subprocess,sys,time,urllib.request,shutil
from playwright.sync_api import sync_playwright,expect
baseline=os.environ.get('MODERNO_LOGIN_BASE')
captures=os.environ.get('MODERNO_LOGIN_CAPTURES')
repo=Path(baseline) if baseline else Path(__file__).resolve().parents[1]
with socket.socket() as sock:sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
origin=f'http://127.0.0.1:{port}'
server=subprocess.Popen(['node','scripts/dev-server.mjs'],cwd=repo,env=dict(os.environ,PORT=str(port),SUPABASE_URL='https://login-fixture.supabase.co',SUPABASE_ANON_KEY='sb_publishable_offline_fixture_only_no_credentials_49'),stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
opener=urllib.request.build_opener(urllib.request.ProxyHandler({}))
auth_fixture="""
    window.authCalls=[];window.dbCalls=[];window.authError='Invalid credentials';
    window.fixtureUser={id:'login-user',email:'persona@example.invalid',email_confirmed_at:'2026-11-28T00:00:00Z',user_metadata:{name:'Persona ficticia'},app_metadata:{provider:'email'}};
    window.fixtureSession=null;
    window.fixtureMembership=null;window.fixtureStudyName='Mi estudio';window.fixtureCreatedStudies=0;
    const signIn=()=>{window.fixtureSession={user:fixtureUser,access_token:'fictitious-test-token'};fixtureAuthEvent('SIGNED_IN',fixtureSession);};
    const request=window.fetch;
    window.fetch=async (url,options)=>{
      if(new URL(url,location.origin).pathname!=='/functions/v1/alta-directa')return request(url,options);
      const payload=JSON.parse(options.body), {action,email,password,name}=payload;
      if(action==='signup'){
        authCalls.push({kind:'direct-signup',email,name});
        if(window.fixtureSignupConflict)return Response.json({error:'signup_unavailable'},{status:409});
        fixtureUser.app_metadata.moderno_direct_signup=true;
        fixtureUser.app_metadata.moderno_contact_email=email;
        fixtureUser.email='00000000-0000-0000-0000-000000000000@acceso.moderno.invalid';
        fixtureUser.user_metadata={full_name:name,moderno_studio_setup:'pending'};
        fixtureRows=[];
        return Response.json({access_token:'fictitious-signup',refresh_token:'fictitious-refresh'});
      }
      if(action==='login'){
        if(!window.fixturePasswordAccess)return Response.json({error:'invalid_credentials'},{status:401});
        authCalls.push({kind:'direct-login',email});
        return Response.json({access_token:'fictitious-signup',refresh_token:'fictitious-refresh'});
      }
      if(action==='recover'){
        authCalls.push({kind:'direct-recover'});
        return Response.json({token_hash:'fictitious-recovery-proof'});
      }
      if(action==='reset'){
        authCalls.push({kind:'reset',email});
        return Response.json({accepted:true});
      }
      throw Error('Unexpected direct auth action');
    };
    if(sessionStorage.getItem('fixture-resume')==='true'){
      fixtureUser.user_metadata.moderno_studio_setup='pending';
      if(sessionStorage.getItem('fixture-alias')==='true'){
        fixtureUser.app_metadata.moderno_direct_signup=true;
        fixtureUser.app_metadata.moderno_contact_email=fixtureUser.email;
        fixtureUser.email='00000000-0000-0000-0000-000000000000@acceso.moderno.invalid';
      }
      window.fixtureSession={user:fixtureUser,access_token:'fictitious-test-token'};
    }
    const googleReturn=sessionStorage.getItem('fixture-google-return');
    if(googleReturn){
      sessionStorage.removeItem('fixture-google-return');
      fixtureUser.app_metadata.provider='google';fixtureUser.user_metadata={name:'Persona ficticia'};
      fixtureMembership=googleReturn==='existing'?{estudio_id:'login-study',rol:'colaborador'}:null;
      window.fixtureRows=[];
      window.fixtureSession={user:fixtureUser,access_token:'fictitious-test-token'};
    }
    window.supabase={createClient(url,key){if(url!=='https://login-fixture.supabase.co')throw Error('Unexpected backend');return {auth:{
     getSession:async()=>({data:{session:fixtureSession},error:null}),
     onAuthStateChange:cb=>{window.fixtureAuthEvent=cb;return {data:{subscription:{unsubscribe(){}}}};},
     getUser:async()=>({data:{user:fixtureUser}}),
     signInWithPassword:async args=>{authCalls.push({kind:'password',args});if(window.holdFixtureLogin){await new Promise(resolve=>window.releaseFixtureLogin=resolve);}if(!authError)signIn();return authError?{error:{message:authError,code:window.authErrorCode}}:{data:{user:fixtureUser,session:fixtureSession},error:null};},
     signUp:async args=>{authCalls.push({kind:'signup',args});return {data:{session:null},error:null};},
     setSession:async tokens=>{if(tokens.access_token!=='fictitious-signup')throw Error('Unexpected access token');signIn();return {data:{user:fixtureUser,session:fixtureSession},error:null};},
     verifyOtp:async args=>{
      authCalls.push({kind:'verify',args});
      if(args.type==='recovery'&&args.token_hash==='fictitious-recovery-proof'){
        fixtureUser.app_metadata.moderno_direct_signup=true;
        fixtureUser.app_metadata.moderno_contact_email=fixtureUser.email;
        fixtureUser.email='00000000-0000-0000-0000-000000000000@acceso.moderno.invalid';
        fixtureRows=[];signIn();return {data:{session:fixtureSession},error:null};
      }
      if(args.token!=='714625')return {error:{status:403}};
      fixtureRows=[];fixtureUser.user_metadata.moderno_studio_setup='pending';signIn();return {data:{session:fixtureSession},error:null};
     },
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
          fixtureCreatedStudies++;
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
def fill_setup(wizard, custom_source=False):
 expect(wizard.get_by_role('heading',name='Configuración del estudio',exact=True)).to_be_visible()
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
 if custom_source:
  wizard.get_by_role('button',name='Otro',exact=True).click()
  wizard.get_by_label('¿Dónde conociste Moderno.app?').fill('Feria ficticia')
  wizard.get_by_role('button',name='Continuar',exact=True).click()
 else:
  wizard.get_by_role('button',name='Omitir',exact=True).click()
 wizard.get_by_label('Nombre del estudio',exact=False).fill('Estudio Ficticio')
 wizard.get_by_role('button',name='2-10',exact=True).click()
 wizard.get_by_role('button',name='Continuar',exact=True).click()
 expect(wizard.get_by_text('Paso 6 de 6',exact=True)).to_be_visible()
 expect(wizard.get_by_role('button',name='Crear espacio de trabajo',exact=True)).to_be_visible()

try:
 for attempt in range(100):
  try:
   with opener.open(origin,timeout=1) as response:assert 'moderno_pruebas_login-fixture' in response.read().decode()
   break
  except OSError:time.sleep(.05)
 else:raise AssertionError('Official isolated server unavailable')
 with sync_playwright() as p:
  browser=p.chromium.launch(executable_path=shutil.which('chromium'),headless=True,args=['--no-sandbox'])
  if captures:
   target=Path(captures)
   target.mkdir(parents=True,exist_ok=True)
   for width,height,dark in [(1440,960,False),(820,1180,True),(390,844,True)]:
    page=browser.new_page(viewport={'width':width,'height':height},locale='es-ES',color_scheme='dark' if dark else 'light')
    page.add_init_script(auth_fixture)
    page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') and r.request.method in ('GET','HEAD') else r.abort())
    page.goto(origin,wait_until='domcontentloaded',timeout=45000)
    expect(page.locator('#loginScreen')).to_be_visible(timeout=30000)
    page.evaluate('(dark) => document.body.classList.toggle("dark",dark)',dark)
    page.get_by_label('Correo electrónico',exact=True).fill('persona@example.invalid')
    page.get_by_role('button',name='¿La has olvidado?',exact=True).click()
    request=page.locator('#rstMail')
    expect(request).to_have_value('persona@example.invalid')
    expect(request).to_be_visible()
    prefix='antes' if baseline else 'despues'
    if not baseline:
     expect(page.get_by_role('dialog',name='Recuperar contraseña')).to_have_attribute('data-slot','sheet-content')
    page.screenshot(path=str(target/f'{prefix}-solicitar-recuperacion-{width}.png'),animations='disabled')
    page.get_by_role('button',name='Enviar enlace',exact=True).click()
    page.wait_for_function("authCalls.filter(call=>call.kind==='reset').length===1")
    expect(request).to_be_hidden()
    page.evaluate("fixtureAuthEvent('PASSWORD_RECOVERY',null)")
    expect(page.locator('#np1')).to_be_visible()
    if not baseline:
     reset=page.get_by_role('dialog',name='Elige tu nueva contraseña')
     expect(reset).to_have_attribute('data-slot','sheet-content')
    page.screenshot(path=str(target/f'{prefix}-nueva-contrasena-{width}.png'),animations='disabled')
    if not baseline:
     page.locator('#np1').fill('Ficticia-456')
     page.locator('#np2').fill('Ficticia-789')
     page.get_by_role('button',name='Guardar contraseña',exact=True).click()
     expect(reset.get_by_role('alert')).to_contain_text('Las contraseñas no coinciden')
     assert page.evaluate("authCalls.every(call=>call.kind!=='update')")
    page.locator('#np1').fill('Ficticia-456')
    page.locator('#np2').fill('Ficticia-456')
    page.get_by_role('button',name='Guardar contraseña',exact=True).click()
    page.wait_for_function("authCalls.filter(call=>call.kind==='update'&&call.args.password==='Ficticia-456').length===1")
    expect(page.locator('#np1')).to_be_hidden()
    print(width,'PASS: solicitud de recuperación y actualización de contraseña con Auth ficticio',flush=True)
    page.close()
   browser.close()
   sys.exit(0)
  for width,height in [(1440,1000),(1024,768),(900,500),(768,1024),(390,844),(320,568)]:
   page=browser.new_page(viewport={'width':width,'height':height},locale='es-ES',color_scheme='light');errors=[];writes=[]
   page.on('pageerror',lambda e:errors.append(str(e)))
   page.add_init_script(auth_fixture)
   def route(r):
    if not r.request.url.startswith(origin+'/'):r.abort();return
    if r.request.method not in ['GET','HEAD']:writes.append(r.request.method);r.abort();return
    r.continue_()
   page.route('**/*',route);page.goto(origin,wait_until='networkidle')
   screen=page.locator('#loginScreen');expect(screen).to_be_visible(timeout=30000)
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
   assert 'Moderno Manrope' in screen.evaluate('e=>getComputedStyle(e).fontFamily')
   assert 'Moderno Manrope' in page.locator('#login-step h1').evaluate('e=>getComputedStyle(e).fontFamily')
   expect(page.locator('#lgEmail')).to_have_css('font-size', '13px' if width >= 768 else '16px')
   assert page.locator('#lg-mail').evaluate('e=>e.getBoundingClientRect().height>=32')
   assert page.locator('#loginScreen .verTag').count()==0
   expect(screen).to_have_attribute('lang','es')
   light=screen.evaluate('e=>getComputedStyle(e).backgroundColor')
   assert light=='rgb(255, 255, 255)'
   expect(screen.locator('.studio-login-symbol:visible')).to_have_attribute('src','/brand/moderno_app_simbolo_negro.svg?v=201')
   page.emulate_media(color_scheme='dark')
   page.evaluate("document.body.classList.add('dark');localStorage.setItem('moderno.settings.theme','dark')")
   expect(screen).to_have_class('studio-login')
   assert screen.evaluate('e=>getComputedStyle(e).backgroundColor')==light
   assert screen.evaluate('e=>getComputedStyle(e).colorScheme')=='light'
   expect(screen.locator('#lgEmail')).to_have_css('background-color','rgb(245, 245, 245)')
   expect(screen.locator('#lg-mail')).to_have_css('background-color','rgb(13, 109, 255)')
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
   page.evaluate('window.holdFixtureLogin=true')
   page.locator('#lgPass').press('Enter')
   page.wait_for_function("authCalls.filter(x=>x.kind==='password').length===1")
   expect(page.locator('#lg-mail')).to_be_disabled()
   page.evaluate('window.holdFixtureLogin=false;window.releaseFixtureLogin()')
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
   page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') and r.request.method in ['GET','HEAD'] else r.abort())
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
   page.locator('#register-submit').click()
   expect(page.locator('#register-verify-step')).to_be_hidden()
   expect(page.locator('#register-password')).to_have_value('')
   assert page.evaluate('authCalls.length===0&&dbCalls.length===0&&fixtureSession===null')
   assert page.evaluate("!dbCalls.some(x=>x.name==='unirse_al_estudio')")
   wizard=page.locator('#studio-onboarding')
   expect(wizard.get_by_role('heading',name='Configuración del estudio',exact=True)).to_be_visible()
   expect(page.locator('#loginScreen')).to_be_hidden()
   expect(progress).to_be_hidden()
   expect(wizard.get_by_text('Paso 2 de 6',exact=True)).to_be_visible()
   if width==320:
    wizard.get_by_role('button',name='Volver al paso anterior').click()
    expect(wizard).to_be_hidden()
    expect(page.get_by_role('heading',name='Crea tu cuenta gratis',exact=True)).to_be_visible()
    assert page.evaluate('authCalls.length===0&&dbCalls.length===0&&fixtureSession===null')
    expect(page.locator('#register-password')).to_have_value('')
    page.locator('#register-password').fill('Contraseña-ficticia-123')
    page.locator('#register-submit').click()
    expect(wizard.get_by_text('Paso 2 de 6',exact=True)).to_be_visible()
   expect(page.locator('#register-status')).to_have_text('')
   assert wizard.evaluate("e=>getComputedStyle(e).colorScheme==='light'&&e.scrollWidth<=e.clientWidth")
   expect(wizard).to_have_css('background-color','rgb(255, 255, 255)')
   assert wizard.get_by_role('heading',name='Configuración del estudio').evaluate("e=>getComputedStyle(e).fontFamily.includes('Moderno Manrope')")
   expect(wizard.locator('header img')).to_have_attribute('src','/brand/moderno_app_simbolo_negro.svg?v=201')
   preview_selector='img[src*="/brand/reui-onboarding-"]'
   page.wait_for_function('''selector => {
     const preview = document.querySelector('#studio-onboarding').shadowRoot.querySelectorAll(selector);
     const loaded = new Set(Array.from(preview).filter(image => image.complete && image.naturalWidth > 0).map(image => image.src));
     return loaded.size === 3;
   }''',arg=preview_selector)
   if width==1440:
    initial_preview=wizard.locator(preview_selector).first.get_attribute('src')
    page.wait_for_function('''([selector, initial]) => {
      const shown = document.querySelector('#studio-onboarding').shadowRoot.querySelector(selector);
      return shown?.complete && shown.naturalWidth > 0 && shown.getAttribute('src') !== initial;
    }''',arg=[preview_selector,initial_preview],timeout=12000)
   assert page.evaluate("!dbCalls.some(x=>x.name==='unirse_al_estudio')")
   fill_setup(wizard,custom_source=width==768)
   expect(wizard.locator('form input')).to_have_count(0)
   expect(wizard.locator('form button')).to_have_count(1)
   assert page.evaluate('authCalls.length===0&&dbCalls.length===0&&fixtureSession===null')
   assert page.evaluate("![...Object.values(sessionStorage),...Object.values(localStorage)].some(value=>value.includes('Contraseña-ficticia-123'))")
   if width==1440:
    page.evaluate('window.fixtureRenameError=true')
    wizard.get_by_role('button',name='Crear espacio de trabajo',exact=True).click()
    expect(wizard.get_by_role('alert')).to_contain_text('No se pudo guardar el nombre')
   wizard.get_by_role('button',name='Crear espacio de trabajo',exact=True).click()
   expect(wizard).to_be_hidden()
   page.wait_for_function("!_accessLoading&&ESTUDIO_ID==='new-study'")
   assert page.evaluate("authCalls.filter(x=>x.kind==='direct-signup').length===1&&authCalls[0].email==='persona@example.invalid'")
   assert page.evaluate('fixtureCreatedStudies===1')
   assert page.evaluate("!dbCalls.some(x=>x.name==='app_equipo_invitar')")
   assert page.evaluate("authCalls.some(x=>x.kind==='update'&&x.args.data?.timezone==='Europe/Madrid'&&x.args.data.moderno_studio_onboarding.type==='arquitectura'&&x.args.data.moderno_studio_onboarding.teamSize==='small')")
   selected_source=page.evaluate('fixtureUser.user_metadata.moderno_studio_onboarding')
   assert selected_source['discovery']==('other' if width==768 else None)
   assert selected_source['discoveryOther']==('Feria ficticia' if width==768 else None)
   assert page.evaluate("state.account.name==='Estudio Ficticio'&&state.account.studioDetails.type==='Arquitectura'&&state.sessionUser.mail==='persona@example.invalid'")
   assert not errors,errors
   print(width,'PASS: final confirmation creates one account and study without email or invitations',flush=True)
   page.close()
  for account in ['new','existing','cancelled']:
   page=browser.new_page(viewport={'width':1100,'height':900},locale='es-ES',reduced_motion='reduce')
   page.add_init_script(auth_fixture)
   page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') and r.request.method in ['GET','HEAD'] else r.abort())
   page.goto(origin,wait_until='networkidle')
   page.get_by_role('button',name='Regístrate Gratis',exact=True).click()
   page.locator('#register-google').click()
   wizard=page.locator('#studio-onboarding')
   fill_setup(wizard)
   assert page.evaluate('authCalls.length===0&&dbCalls.length===0&&fixtureSession===null')
   wizard.get_by_role('button',name='Crear espacio de trabajo',exact=True).click()
   page.wait_for_function("authCalls.some(x=>x.kind==='oauth'&&x.args.provider==='google')")
   assert page.evaluate("authCalls.length===1&&!dbCalls.length")
   target=page.evaluate("authCalls[0].args.options.redirectTo")
   assert target.startswith(origin+'/?registro_google=')
   if account!='cancelled':
    page.evaluate("account=>sessionStorage.setItem('fixture-google-return',account)",account)
   page.goto(target,wait_until='networkidle')
   if account=='cancelled':
    expect(wizard.get_by_text('Paso 6 de 6',exact=True)).to_be_visible()
    assert page.evaluate('authCalls.length===0&&dbCalls.length===0&&fixtureSession===null')
   else:
    expected_study='new-study' if account=='new' else 'login-study'
    page.wait_for_function("study=>!_accessLoading&&ESTUDIO_ID===study",arg=expected_study)
    expect(wizard).to_be_hidden()
    assert page.evaluate("expected=>dbCalls.filter(x=>x.name==='rename').length===expected",1 if account=='new' else 0)
   assert page.evaluate("!new URL(location.href).searchParams.has('registro_google')&&!sessionStorage.getItem('moderno:studio-registration:google')")
   print(account,'PASS: Google starts only at final click and its return preserves the intended enrollment',flush=True)
   page.close()
  for scenario in ['existing','pending-direct','wrong-password']:
   page=browser.new_page(viewport={'width':768,'height':900},locale='es-ES')
   setup="window.fixtureSignupConflict=true;window.fixtureRows=[];"
   if scenario=='existing':
    setup+="window.authError=null;fixtureMembership={estudio_id:'login-study',rol:'colaborador'};"
   if scenario=='pending-direct':
    setup+="""window.fixturePasswordAccess=true;
      fixtureUser.app_metadata.moderno_direct_signup=true;
      fixtureUser.app_metadata.moderno_contact_email=fixtureUser.email;
      fixtureUser.email='00000000-0000-0000-0000-000000000000@acceso.moderno.invalid';
      fixtureUser.user_metadata.moderno_studio_setup='pending';"""
   page.add_init_script(auth_fixture+'\n'+setup)
   page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') and r.request.method in ['GET','HEAD'] else r.abort())
   page.goto(origin,wait_until='networkidle')
   page.get_by_role('button',name='Regístrate Gratis',exact=True).click()
   page.locator('#register-name').fill('Persona ficticia')
   page.locator('#register-email').fill('persona@example.invalid')
   page.locator('#register-password').fill('Contraseña-ficticia-123')
   page.locator('#register-submit').click()
   wizard=page.locator('#studio-onboarding')
   fill_setup(wizard)
   assert page.evaluate('authCalls.length===0&&dbCalls.length===0&&fixtureSession===null')
   wizard.get_by_role('button',name='Crear espacio de trabajo',exact=True).click()
   if scenario=='existing':
    page.wait_for_function("!_accessLoading&&ESTUDIO_ID==='login-study'")
    expect(wizard).to_be_hidden()
    assert page.evaluate("!dbCalls.some(x=>x.name==='rename')")
   elif scenario=='pending-direct':
    page.wait_for_function("!_accessLoading&&ESTUDIO_ID==='new-study'")
    expect(wizard).to_be_hidden()
   else:
    expect(page.locator('#register-status')).to_have_text('Usa la contraseña de tu cuenta o recupera el acceso desde «Iniciar sesión».')
    expect(wizard).to_be_hidden()
    page.get_by_role('button',name='Iniciar sesión',exact=True).click()
    expect(page.locator('#lgEmail')).to_have_value('persona@example.invalid')
    expect(page.get_by_role('button',name='¿La has olvidado?')).to_be_visible()
    assert page.evaluate('fixtureSession===null&&!dbCalls.length')
   expected=['direct-signup','password','direct-login','update'] if scenario=='pending-direct' else ['direct-signup','password']
   observed=page.evaluate('authCalls.map(call=>call.kind)')
   assert observed==expected,observed
   print(scenario,'PASS: registration conflict reuses the existing identity only with a valid password',flush=True)
   page.close()
  page=browser.new_page(viewport={'width':768,'height':900},locale='es-ES')
  page.add_init_script("sessionStorage.setItem('fixture-resume','true');\n"+auth_fixture)
  page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') and r.request.method in ['GET','HEAD'] else r.abort())
  page.goto(origin+'/?recuperar=registro',wait_until='networkidle')
  expect(page.locator('#np1')).to_be_visible()
  assert page.evaluate("authCalls.map(call=>call.kind).join(',')==='direct-recover,verify'&&!dbCalls.some(call=>call.name==='unirse_al_estudio')")
  assert page.evaluate("!new URL(location.href).searchParams.has('recuperar')")
  print('PASS: direct recovery callback opens password reset without opening a study for the email proof session',flush=True)
  page.close()
  for role, signed_in in [('admin',True),('admin',False),('colaborador',True)]:
   page=browser.new_page(viewport={'width':1440,'height':900},locale='es-ES')
   errors=[];writes=[]
   page.on('pageerror',lambda e:errors.append(str(e)))
   page.add_init_script(auth_fixture+f"""
    fixtureMembership={{estudio_id:'login-study',rol:'{role}'}};
    window.fixtureRows=[{{bloque:'proyectos',contenido:[],updated_at:'2026-11-28T00:00:00Z',rol:'{role}'}}];
    window.authError=null;
    if({str(signed_in).lower()})window.fixtureSession={{user:fixtureUser,access_token:'fictitious-test-token'}};
   """)
   page.route('**/*',route)
   page.goto(origin+'/es/documentos',wait_until='networkidle')
   if not signed_in:
    expect(page.locator('#loginScreen')).to_be_visible()
    expect(page.locator('#office-documents')).to_have_count(0)
    page.get_by_label('Correo electrónico',exact=True).fill('persona@example.invalid')
    page.get_by_label('Contraseña',exact=True).fill('Fictional-password-123')
    page.locator('#lg-mail').click()
   page.wait_for_function("!_accessLoading&&ESTUDIO_ID==='login-study'",timeout=15000)
   expect(page.locator('#loginScreen')).to_be_hidden()
   menu=page.get_by_role('navigation',name='Menú principal')
   if role=='admin':
    expect(page).to_have_url(origin+'/es/documentos')
    expect(page.locator('#office-documents').get_by_role('tab',name='Mis documentos')).to_be_visible()
    office=menu.get_by_role('button',name='Oficina',exact=True)
    if office.get_attribute('aria-expanded')=='false':office.click()
    expect(menu.get_by_role('button',name='Agenda',exact=True)).to_be_visible()
    expect(menu.get_by_role('button',name='Documentos',exact=True)).to_have_count(0)
   else:
    expect(page.locator('#office-documents')).to_have_count(0)
    expect(page.locator('aside.sidebar [data-view=documentos]')).to_be_hidden()
    expect(menu.get_by_role('button',name='Documentos',exact=True)).to_have_count(0)
    expect(page.locator('#toast')).to_contain_text('Documentos está disponible para administradores del estudio')
   assert not errors,errors;assert not writes,writes
   print(role,signed_in,'PASS: direct Documents route after access verification; no real authentication or data writes',flush=True)
   page.close()
  browser.close()
finally:server.terminate();server.wait(timeout=5)
