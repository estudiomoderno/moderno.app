"""Finance Tabs scrolling, keyboard focus and fallback with fictitious records."""
from pathlib import Path
import ast,os,shutil,socket,subprocess,time,urllib.request,sys
from playwright.sync_api import sync_playwright,expect
repo=Path(__file__).resolve().parents[1]
output=Path(sys.argv[1]) if len(sys.argv)>1 else None
if output:output.mkdir(parents=True,exist_ok=True)
parsed=ast.parse((repo/'scripts/shopping-loading-browser.test.py').read_text())
setup=next(ast.literal_eval(n.value) for n in parsed.body if isinstance(n,ast.Assign) and any(isinstance(t,ast.Name) and t.id=='fixture_setup' for t in n.targets))
with socket.socket() as sock:sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
origin=f'http://127.0.0.1:{port}'
server=subprocess.Popen(['node','scripts/dev-server.mjs'],cwd=repo,env=dict(os.environ,PORT=str(port),SUPABASE_URL='https://finance-fixture.supabase.co',SUPABASE_ANON_KEY='sb_publishable_offline_fixture_only_no_credentials_49'),stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
opener=urllib.request.build_opener(urllib.request.ProxyHandler({}))
try:
 for _ in range(100):
  try:
   with opener.open(origin,timeout=1) as r:assert 'moderno_pruebas_finance-fixture' in r.read().decode()
   break
  except OSError:time.sleep(.05)
 else:raise AssertionError('Official isolated server unavailable')
 with sync_playwright() as p:
  browser=p.chromium.launch(executable_path=shutil.which('chromium'),headless=True,args=['--no-sandbox'])
  for width,height in [(1440,900),(1100,700),(768,1024),(390,844),(320,740)]:
   page=browser.new_page(viewport={'width':width,'height':height});errors=[];writes=[]
   page.on('pageerror',lambda e:errors.append(str(e)))
   def route(r):
    if not r.request.url.startswith(origin+'/'):r.abort();return
    if r.request.method not in ['GET','HEAD']:writes.append(r.request.method);r.abort();return
    r.continue_()
   page.route('**/*',route);page.goto(origin,wait_until='networkidle');page.evaluate(setup)
   page.evaluate("state.projects.forEach(project => project.payPlan ??= [])")
   page.evaluate("go('contabilidad')")
   tabs=page.locator('#page-route-bar .finance-sections');expect(tabs).to_be_visible()
   toolbar=page.locator('#page-route-bar')
   assert toolbar.evaluate("""bar=>{
    const bounds=bar.getBoundingClientRect();
    return [...bar.querySelector('.route-component-host').shadowRoot.querySelectorAll('input, [data-slot=button]')].every(element=>{
     const rect=element.getBoundingClientRect();return rect.left>=bounds.left-1&&rect.right<=bounds.right+1;
    });
   }""")
   baseline=page.evaluate('JSON.stringify({projects:state.projects,entries:state.entries,invoices:state.invoices,quotes:state.quotes})')
   # Force actual horizontal overflow, as on narrower windows, without a vertical scrollbar.
   tabs.evaluate("e=>{e.style.width='220px';e.style.minWidth='220px';e.style.maxWidth='220px';e.scrollLeft=0;}")
   current=tabs.locator('[data-finance-view=contabilidad]');current.scroll_into_view_if_needed()
   current.hover();page.mouse.down();page.wait_for_timeout(250)
   info=tabs.evaluate("e=>({y:getComputedStyle(e).overflowY,bar:getComputedStyle(e).scrollbarWidth,hidden:getComputedStyle(e,'::-webkit-scrollbar').display,ch:e.clientHeight,sh:e.scrollHeight,sw:e.scrollWidth,cw:e.clientWidth,top:e.scrollTop})")
   assert info['y']=='hidden' and info['bar']=='none' and info['hidden']=='none',info
   assert info['sh']<=info['ch'] and info['top']==0 and info['sw']>info['cw'],info
   if output:page.screenshot(path=str(output/f'finance-pressed-{width}.png'))
   page.mouse.up()
   # Arrow/Home/End only move focus. Activate using Enter or Space.
   first=tabs.locator('[data-finance-view=informes]')
   last=tabs.locator('[data-finance-view=prevision]')
   current.press('Home');expect(first).to_be_focused()
   expect(current).to_have_attribute('aria-selected','true')
   page.keyboard.press('End');expect(last).to_be_focused()
   assert tabs.evaluate("""row=>{
    const tab=row.querySelector('[data-finance-view=prevision]').getBoundingClientRect(), box=row.getBoundingClientRect();
    return tab.left>=box.left-1&&tab.right<=box.right+1;
   }""")
   page.keyboard.press('Enter');page.wait_for_function("state.view==='prevision'")
   expect(last).to_have_attribute('aria-selected','true')
   expect(last).to_be_focused()
   assert last.evaluate("""async tab=>{
    await Promise.all(tab.getAnimations({subtree:true}).map(animation=>animation.finished));
    const line=getComputedStyle(tab,'::after');
    return line.opacity==='1'&&line.height==='2px';
   }""")
   page.keyboard.press('ArrowLeft')
   previous=tabs.locator('[data-finance-view=presupuestos]')
   expect(previous).to_be_focused()
   page.keyboard.press('Space')
   expect(previous).to_have_attribute('aria-selected','true')
   expect(previous).to_be_focused()
   assert page.evaluate('JSON.stringify({projects:state.projects,entries:state.entries,invoices:state.invoices,quotes:state.quotes})')==baseline
   assert not errors,errors;assert not writes,writes
   print(width,'PASS: long press without vertical overflow/bars, horizontal overflow and keyboard navigation retained, records unchanged',flush=True)
   page.close()
  # The native fallback has the same axis restriction when the component cannot load.
  page=browser.new_page(viewport={'width':390,'height':844})
  def fallback_route(r):
   if not r.request.url.startswith(origin+'/') or r.request.method not in ['GET','HEAD']:r.abort();return
   r.continue_()
  page.route('**/*',fallback_route);page.goto(origin,wait_until='networkidle');page.evaluate(setup)
  page.evaluate("window.ModernoProfileComponent = {...window.ModernoProfileComponent, mountFinanceToolbar: undefined}; go('contabilidad')")
  fallback=page.locator('.finance-fallback');expect(fallback).to_be_visible()
  assert fallback.evaluate("e=>getComputedStyle(e).overflowY==='hidden'&&getComputedStyle(e).scrollbarWidth==='none'")
  fallback.locator('[data-finance-view=prevision]').click();page.wait_for_function("state.view==='prevision'")
  print('fallback PASS: horizontal navigation with no vertical scrollbar',flush=True)
  browser.close()
finally:server.terminate();server.wait(timeout=5)
