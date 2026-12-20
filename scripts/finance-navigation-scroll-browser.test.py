"""Finance Tabs scrolling, keyboard focus and fallback with fictitious records."""
from pathlib import Path
import ast,os,re,shutil,socket,subprocess,time,urllib.request,sys
from playwright.sync_api import sync_playwright,expect
repo=Path(__file__).resolve().parents[1]
output=Path(sys.argv[1]) if len(sys.argv)>1 else None
if output:output.mkdir(parents=True,exist_ok=True)
parsed=ast.parse((repo/'scripts/shopping-loading-browser.test.py').read_text())
setup=next(ast.literal_eval(n.value) for n in parsed.body if isinstance(n,ast.Assign) and any(isinstance(t,ast.Name) and t.id=='fixture_setup' for t in n.targets))

finance_routes=[('informes','/es/informes','Nuevo presupuesto'),('facturas','/es/facturas','Nueva factura'),
 ('contabilidad','/es/contabilidad','Nuevo gasto'),('presupuestos','/es/presupuestos','Nuevo presupuesto'),
 ('prevision','/es/prevision-cobros','Nuevo presupuesto')]

def workspace_frame_style(page):
 return page.locator('#moderno-reui-shell [data-reui-workspace-frame]').evaluate("""frame=>{
  const style=getComputedStyle(frame), inset=frame.closest('[data-slot=sidebar-inset]');
  return {edges:[style.borderWidth,style.borderRadius,style.boxShadow],
   background:[style.backgroundColor,getComputedStyle(inset).backgroundColor]};
 }""")

def expect_finance_positions(expected,actual,context):
 for key,tolerance in [('layout',.1),('options',.5),('gaps',.1)]:
  assert all(abs(a-b)<tolerance for a,b in zip(expected[key],actual[key])),(context,key,expected[key],actual[key])

def check_main_menu_divider(page,width):
 def check(menu):
  expect(menu).to_be_visible()
  result=menu.evaluate("""(container,divider)=>{
   const panel=container.querySelector('[data-slot=sidebar-inner]') || container;
   const style=getComputedStyle(panel), line=getComputedStyle(container,'::after'), reference=getComputedStyle(divider);
   return {frame:[style.borderWidth,style.borderRadius,style.boxShadow,style.backgroundColor],
    visible:line.content==='""' && line.pointerEvents==='none',
    matches:line.width===reference.height && line.backgroundColor===reference.backgroundColor && line.opacity===reference.opacity,
    fullHeight:line.top==='0px' && parseFloat(line.height)===innerHeight,
    right:container.getBoundingClientRect().right-parseFloat(line.right)===panel.getBoundingClientRect().right};
  }""",page.locator('[data-finance-navbar-divider]').element_handle())
  assert result=={'frame':['0px','0px','none','rgb(255, 255, 255)'],'visible':True,'matches':True,'fullHeight':True,'right':True},(width,result)
 if width<768:
  page.get_by_role('button',name='Abrir menú',exact=True).click()
  mobile=page.locator('#moderno-shell-popups [data-slot=sidebar][data-mobile=true]')
  check(mobile)
  page.keyboard.press('Escape')
  expect(mobile).to_be_hidden()
 else:
  menu=page.locator('#moderno-reui-shell [data-slot=sidebar-container]')
  check(menu)
  for action,size in [('Comprimir','64px'),('Desplegar','260px')]:
   page.get_by_role('button',name=action+' menú lateral',exact=True).click()
   expect(page.locator('[data-slot=sidebar-gap]')).to_have_css('width',size)
   check(menu)

def check_finance_header(page,width,origin):
 page.evaluate("go('agenda')")
 expect(page.locator('[data-agenda-grid]').get_by_role('heading',name='Agenda',exact=True)).to_be_visible()
 agenda_frame=workspace_frame_style(page)
 assert agenda_frame=={'edges':['0px','0px','none'],'background':['rgb(255, 255, 255)']*2},agenda_frame
 page.evaluate("go('informes')")
 bar=page.locator('#moderno-reui-shell [data-reui-workspace] > #page-route-bar')
 mounted_bar=bar.element_handle()
 toolbar=bar.locator('.route-component-host').locator('.finance-navbar')
 tabs=toolbar.get_by_role('tablist',name='Secciones de Finanzas',exact=True)
 check_main_menu_divider(page,width)
 reference=None
 for view,path,action in finance_routes:
  tab=tabs.locator(f'[data-finance-view="{view}"]')
  if view!='informes':tab.click()
  expect(tab).to_have_attribute('aria-selected','true')
  expect(tab).to_have_attribute('aria-current','page')
  assert bar.evaluate('(bar,mountedBar)=>bar===mountedBar',mounted_bar),view
  expect(page).to_have_url(origin+path)
  expect(page.locator('body')).to_have_class(re.compile(r'\boffice-finance-workspace\b'))
  expect(page.get_by_role('navigation',name='Ruta de Oficina',exact=True)).to_have_count(0)
  expect(page.locator('#view .crumbs')).to_have_count(0)
  frame=workspace_frame_style(page)
  assert frame=={'edges':['0px','0px','none'],'background':['rgb(255, 255, 255)']*2},(view,frame)
  if width>=768:expect(page.locator('#desktop-header')).to_be_hidden()
  else:expect(page.locator('#desktop-header').get_by_role('button',name='Abrir menú',exact=True)).to_be_visible()
  expect(toolbar.get_by_role('search',name='Buscar en Finanzas')).to_be_visible()
  expect(toolbar.get_by_role('button',name=action,exact=True)).to_be_visible()
  expect(toolbar.get_by_role('button',name='Compartir Finanzas',exact=True)).to_be_visible()
  measurements=toolbar.evaluate("""async (header,measureScroll)=>{
   await document.fonts.ready;
   await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
   const bar=header.getRootNode().host.parentElement;
   const scroller=bar.nextElementSibling;
   const view=scroller.querySelector(':scope > #view');
   const tabs=header.querySelector('.finance-sections');
   const divider=header.querySelector('[data-finance-navbar-divider]');
   const controls=header.querySelector('.finance-navbar-controls');
   const active=tabs.querySelector('[aria-selected=true]');
   const transitions=tabs.getAnimations({subtree:true}).filter(animation=>animation instanceof CSSTransition);
   await Promise.allSettled(transitions.map(animation=>animation.finished));
   const optionNodes=[...tabs.querySelectorAll('[data-finance-view]')];
   const coordinates=()=>{
    const options=optionNodes.map(element=>element.getBoundingClientRect());
    return {layout:[tabs,divider].flatMap(element=>{
      const {x,y,width,height}=element.getBoundingClientRect();return [x,y,width,height];
     }),options:options.flatMap(({x,y,width,height})=>[x+tabs.scrollLeft,y,width,height]),
     gaps:options.slice(1).map((current,index)=>current.left-options[index].right)};
   };
   const line=divider.getBoundingClientRect(), after=getComputedStyle(active,'::after');
   const result={position:coordinates(), dividerHeight:line.height, dividerColor:getComputedStyle(divider).backgroundColor,
    independent:scroller.matches('.main') && !scroller.contains(bar) && !!view,
    controlsBelow:controls.getBoundingClientRect().top>=line.bottom-.5 && !tabs.contains(controls),
    underline:!['none','normal'].includes(after.content)&&after.display!=='none'&&after.opacity!=='0'&&after.height!=='0px'};
   if(measureScroll){
    // Keep the real viewport and header, varying only the height of the area below the header.
    const content=[...view.children];
    const original=content.map(element=>element.getAttribute('style'));
    const probe=document.createElement('div');
    try{
     content.forEach(element=>element.style.setProperty('display','none','important'));
     result.noScroll={position:coordinates(),overflow:scroller.scrollHeight>scroller.clientHeight+1};
     probe.style.height='200vh';
     view.append(probe);
     scroller.scrollTop=64;
     result.scroll={position:coordinates(),overflow:scroller.scrollHeight>scroller.clientHeight+1,top:scroller.scrollTop};
    } finally {
     probe.remove();
     content.forEach((element,index)=>original[index]===null?element.removeAttribute('style'):element.setAttribute('style',original[index]));
     scroller.scrollTop=0;
    }
   }
   return result;
  }""",view=='facturas')
  assert measurements['dividerHeight']==1 and measurements['dividerColor']!='rgba(0, 0, 0, 0)',(width,view,measurements)
  assert measurements['independent'] and measurements['controlsBelow'] and not measurements['underline'],(width,view,measurements)
  if reference is None:reference=measurements['position']
  expect_finance_positions(reference,measurements['position'],(width,view))
  if view=='facturas':
   assert measurements['scroll']['top']>0 and measurements['scroll']['overflow'] and not measurements['noScroll']['overflow'],(width,measurements)
   expect_finance_positions(measurements['noScroll']['position'],measurements['scroll']['position'],(width,view,'scroll'))
 page.evaluate("go('agenda')")
 expect(page.locator('#page-route-bar')).to_have_count(0)
 assert not page.evaluate("document.body.classList.contains('office-finance-workspace')")
 assert workspace_frame_style(page)==agenda_frame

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
   page=browser.new_page(viewport={'width':width,'height':height},locale='es-ES');errors=[];writes=[]
   page.on('pageerror',lambda e:errors.append(str(e)))
   def route(r):
    if not r.request.url.startswith(origin+'/'):r.abort();return
    if r.request.method not in ['GET','HEAD']:writes.append(r.request.method);r.abort();return
    r.continue_()
   page.route('**/*',route);page.goto(origin,wait_until='networkidle');page.evaluate(setup)
   page.evaluate("state.projects.forEach(project => project.payPlan ??= [])")
   baseline=page.evaluate('JSON.stringify({projects:state.projects,entries:state.entries,invoices:state.invoices,quotes:state.quotes})')
   check_finance_header(page,width,origin)
   page.evaluate("go('contabilidad')")
   tabs=page.locator('#page-route-bar .finance-sections');expect(tabs).to_be_visible()
   toolbar=page.locator('#page-route-bar')
   assert toolbar.evaluate("""bar=>{
    const bounds=bar.getBoundingClientRect();
    return [...bar.querySelector('.route-component-host').shadowRoot.querySelectorAll('input, [data-slot=button]')].every(element=>{
     const rect=element.getBoundingClientRect();return rect.left>=bounds.left-1&&rect.right<=bounds.right+1;
    });
   }""")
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
    await Promise.allSettled(tab.getAnimations({subtree:true}).map(animation=>animation.finished));
    const line=getComputedStyle(tab,'::after');
    return ['none','normal'].includes(line.content)||line.display==='none'||line.opacity==='0'||line.height==='0px';
   }""")
   page.keyboard.press('ArrowLeft')
   previous=tabs.locator('[data-finance-view=presupuestos]')
   expect(previous).to_be_focused()
   page.keyboard.press('Space')
   expect(previous).to_have_attribute('aria-selected','true')
   expect(previous).to_be_focused()
   assert page.evaluate('JSON.stringify({projects:state.projects,entries:state.entries,invoices:state.invoices,quotes:state.quotes})')==baseline
   assert not errors,errors;assert not writes,writes
   print(width,'PASS: aligned Finance header with and without scroll, isolated frame, horizontal navigation and keyboard retained',flush=True)
   page.close()
  # The native fallback has the same axis restriction when the component cannot load.
  page=browser.new_page(viewport={'width':390,'height':844})
  def fallback_route(r):
   if not r.request.url.startswith(origin+'/') or r.request.method not in ['GET','HEAD']:r.abort();return
   r.continue_()
  page.route('**/*',fallback_route);page.goto(origin,wait_until='networkidle');page.evaluate(setup)
  page.evaluate("window.ModernoProfileComponent = {...window.ModernoProfileComponent, mountFinanceToolbar: undefined}; go('contabilidad')")
  expect(page.locator('#moderno-reui-shell [data-reui-workspace] > #page-route-bar')).to_have_count(1)
  fallback=page.locator('.finance-fallback');expect(fallback).to_be_visible()
  assert fallback.evaluate("e=>getComputedStyle(e).overflowY==='hidden'&&getComputedStyle(e).scrollbarWidth==='none'")
  line=page.locator('.finance-fallback-sections')
  expect(line).to_have_css('border-bottom-width','1px')
  search=page.get_by_role('search',name='Buscar en Finanzas',exact=True)
  assert search.bounding_box()['y']>=line.bounding_box()['y']+line.bounding_box()['height']
  fallback.locator('[data-finance-view=prevision]').click();page.wait_for_function("state.view==='prevision'")
  page.evaluate('ModernoDesktopShell.setEnabled(false)')
  expect(page.locator('#view > #page-route-bar .finance-fallback')).to_be_visible()
  print('fallback PASS: horizontal navigation with no vertical scrollbar',flush=True)
  browser.close()
finally:server.terminate();server.wait(timeout=5)
