"""Exercise the complete browser billing flow with isolated, fictitious replies."""
import os
import re
import shutil
import socket
import subprocess
import time
import urllib.request
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


ROOT = Path(__file__).resolve().parents[1]
AUTH = """window.supabase={createClient:()=>({auth:{
  getSession:async()=>({data:{session:null}}),
  onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),
}})};"""
CHECKOUT = 'https://checkout.stripe.com/c/pay/cs_test_fixture_checkout'

FIXTURE = """() => {
  const user={id:'f70894f0-842d-434a-a975-b33c893b2d42',email:'persona@example.invalid',
    user_metadata:{full_name:'Persona ficticia',owner:true}};
  state.sessionUser=sbUserToSession(user);state.onboarded=true;
  _accessLoading=false;_accessRole='admin';state.myRole='admin';
  ESTUDIO_ID='f7a76022-553b-4d7e-a464-49679390ac91';
  state.account.name='Estudio ficticio';
  window.billingFixture={state:'free',used:false,rpcs:[],edge:[]};
  const overview=()=>{
    const type=billingFixture.state;
    return {state:type,plan:type==='paid'?'profesional':type==='trial'?'estudio':type==='free'?'free':null,
      checkout_available:['free','trial'].includes(type),portal_available:type==='paid',
      trial:{available:type==='free'&&!billingFixture.used,days_remaining:type==='trial'?14:0,ends_at:type==='trial'?'2026-12-27T14:00:00Z':null},
      subscription:type==='paid'?{status:'active',interval:'month',current_period_end:'2027-01-13T14:00:00Z',cancel_at_period_end:false}:null,
    };
  };
  sb.auth.getUser=async()=>({data:{user}});
  sb.rpc=async (name,args)=>{
    if(!name.startsWith('app_billing_'))return {error:{code:'PGRST202'}};
    billingFixture.rpcs.push({name,args});
    if(args.p_estudio!==ESTUDIO_ID||_accessRole!=='admin')return {error:{code:'42501'}};
    if(name==='app_billing_overview')return {data:overview()};
    if(name==='app_billing_start_trial'&&!billingFixture.used&&billingFixture.state==='free'){
      billingFixture.used=true;billingFixture.state='trial';return {data:overview()};
    }
    return {error:{code:'42501'}};
  };
  sb.functions={invoke:async (name,{body})=>{
    billingFixture.edge.push({name,body});
    if(body.studioId!==ESTUDIO_ID||_accessRole!=='admin')return {error:{code:'42501'}};
    if(name==='billing-checkout')return {data:{url:'https://checkout.stripe.com/c/pay/cs_test_fixture_checkout'}};
    if(body.action==='details')return {data:{
      checkout_available:['free','trial'].includes(billingFixture.state),portal_available:billingFixture.state==='paid',
      change_available:billingFixture.state==='paid',
      invoices:billingFixture.state==='paid'?[{id:'invoice_fixture',number:'SANDBOX-1',currency:'eur',total:2299,
        status:'paid',created_at:'2026-12-13T14:00:00Z',url:'https://invoice.stripe.com/i/fixture'}]:[],
      payment_method:billingFixture.state==='paid'?{type:'card',brand:'visa',last4:'4242'}:null,
    }};
    if(body.action==='change')return {data:{status:'scheduled'}};
    if(body.action==='open')return {data:{url:'https://billing.stripe.com/p/session/test_fixture_portal'}};
    return {error:{code:'unsupported'}};
  }};
  applySessionUI();showLogin(false);
  for(const [key,block] of Object.entries(CLOUD_BLOCKS))_cloudHash[key]=canon(block.get());
  SettingsUI.open('facturacion');
}"""


def open_with_state(page, state):
    page.evaluate("state=>{go('proyectos');billingFixture.state=state;SettingsUI.open('facturacion')}", state)
    panel = page.locator(f'[data-billing-state={state}]')
    expect(panel).to_be_visible()
    return panel


with socket.socket() as sock:
    sock.bind(('127.0.0.1', 0))
    port = sock.getsockname()[1]
origin = f'http://127.0.0.1:{port}'
server = subprocess.Popen(
    ['node', 'scripts/dev-server.mjs', '--preview'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    env=dict(os.environ, PORT=str(port), MODERNO_BILLING_SANDBOX='true',
             SUPABASE_URL='https://chsilowzrtumbcofspwv.supabase.co',
             SUPABASE_ANON_KEY='sb_publishable_isolated_billing_fixture_only_no_credentials'),
)
try:
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    for _ in range(100):
        try:
            with opener.open(origin, timeout=1) as response:
                assert b'Object.freeze({"enabled":true})' in response.read()
            break
        except OSError:
            time.sleep(.05)
    else:
        raise AssertionError('No se pudo abrir la vista previa de Moderno Prueba')

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=shutil.which('chromium'), args=['--no-sandbox'])
        for width, height in [(1440, 980), (820, 1024)]:
            page = browser.new_page(viewport={'width': width, 'height': height}, locale='es-ES', reduced_motion='reduce')
            page.set_default_timeout(12000)
            errors, writes, opened = [], [], []
            page.on('pageerror', lambda error: errors.append(str(error)))

            def isolate(route):
                request = route.request
                if request.url == 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2':
                    route.fulfill(content_type='application/javascript', body=AUTH)
                elif request.url == CHECKOUT or request.url == 'https://billing.stripe.com/p/session/test_fixture_portal':
                    opened.append(request.url)
                    route.fulfill(content_type='text/html', body='<h1>Destino ficticio del Sandbox</h1>')
                elif request.method in ('GET', 'HEAD') and request.url.startswith(origin + '/'):
                    route.continue_()
                else:
                    if request.method not in ('GET', 'HEAD'):
                        writes.append(request.url)
                    route.abort()

            page.route('**/*', isolate)
            page.goto(origin, wait_until='domcontentloaded', timeout=45000)
            page.wait_for_function("!!window.ModernoProfileComponent?.mountAccountSettings && !document.documentElement.classList.contains('app-boot')")
            page.evaluate(FIXTURE)
            free = page.locator('[data-billing-state=free]')
            expect(free).to_be_visible()
            expect(free.get_by_text(re.compile(r'^Free · 0\s?€$'))).to_be_visible()
            assert opened == []
            free.get_by_role('button', name='Probar Estudio 14 días', exact=True).click()
            page.get_by_role('dialog', name='Iniciar prueba de Estudio').get_by_role('button', name='Iniciar prueba', exact=True).click()
            trial = page.locator('[data-billing-state=trial]')
            expect(trial).to_be_visible()
            expect(trial.get_by_text(re.compile('14 días rest'))).to_be_visible()
            assert opened == []
            assert page.evaluate("billingFixture.edge.every(call=>call.body.action==='details')")

            free = open_with_state(page, 'free')
            expect(free.get_by_role('button', name='Probar Estudio 14 días', exact=True)).to_have_count(0)
            free.get_by_role('button', name='Ver planes', exact=True).click()
            plans = page.get_by_role('dialog', name='Planes de Moderno.app')
            expect(plans).to_be_visible()
            expect(plans.get_by_text(re.compile('sin IVA')).first).to_be_visible()
            plans.get_by_role('tab', name='Anual', exact=True).click()
            expect(plans.locator('[data-billing-plan=profesional] [data-billing-price]')).to_contain_text(re.compile('192'))
            plans.get_by_role('button', name='Elegir Profesional', exact=True).click()
            confirmation = page.get_by_role('dialog', name='Contratar Profesional', exact=True)
            expect(confirmation).to_be_visible()
            assert opened == []
            with page.expect_navigation(url=CHECKOUT):
                confirmation.get_by_role('button', name='Continuar a Stripe', exact=True).click()
            expect(page.get_by_role('heading', name='Destino ficticio del Sandbox')).to_be_visible()

            page.goto(origin + '/es/ajustes/facturacion?billing=checkout_success', wait_until='domcontentloaded')
            page.wait_for_function("!!window.ModernoProfileComponent?.mountAccountSettings && !document.documentElement.classList.contains('app-boot')")
            page.evaluate(FIXTURE)
            expect(page.locator('[data-billing-state=free]')).to_be_visible()
            expect(page.locator('[data-billing-state=paid]')).to_have_count(0)
            paid = open_with_state(page, 'paid')
            expect(paid.get_by_text('SANDBOX-1', exact=True)).to_be_visible()
            expect(paid.get_by_text(re.compile('4242'))).to_be_visible()
            expect(paid.get_by_role('button', name='Gestionar suscripción', exact=True)).to_be_visible()
            paid.get_by_role('button', name='Ver planes', exact=True).click()
            page.get_by_role('dialog', name='Planes de Moderno.app').get_by_role('button', name='Elegir Estudio', exact=True).click()
            change = page.get_by_role('dialog', name='Cambiar a Estudio', exact=True)
            change.get_by_role('button', name='Confirmar cambio', exact=True).click()
            expect(paid.get_by_text(re.compile('Cambio programado'))).to_be_visible()
            expect(paid.get_by_text(re.compile('Profesional'))).to_be_visible()
            owner = open_with_state(page, 'owner')
            expect(owner.get_by_text('Propietario · Acceso completo', exact=True)).to_be_visible()
            expect(owner.get_by_role('button', name=re.compile('Contratar|Probar|Gestionar|Ver planes'))).to_have_count(0)
            assert page.evaluate("billingFixture.edge.length > 0")
            pilot = open_with_state(page, 'pilot')
            expect(pilot.get_by_role('button', name=re.compile('Contratar|Probar|Gestionar|Ver planes'))).to_have_count(0)
            page.evaluate("_accessRole='colaborador';state.myRole='colaborador';render()")
            expect(page.locator('[data-settings-page=preferencias]')).to_be_visible()
            expect(page.locator('[data-billing-state]')).to_have_count(0)
            assert not writes and not errors, (writes, errors)
            print(f'{width} PASS: Free, prueba agotada, Sandbox simulado, retorno sin concesión, facturas, cambio programado, propietario y piloto', flush=True)
            page.close()
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=5)
