"""Finance workspace regression with fictitious, in-memory records only.

The official isolated server is used with the backend disabled. External
requests and every non-GET request are blocked so this test cannot mutate
production data.
"""
from pathlib import Path
import ast
import os
import re
import shutil
import socket
import subprocess
import sys
import time
import urllib.request

from playwright.sync_api import expect, sync_playwright


repo = Path(__file__).resolve().parents[1]
output = Path(sys.argv[1]) if len(sys.argv) > 1 else None
if output:
    output.mkdir(parents=True, exist_ok=True)

parsed = ast.parse((repo / "scripts/shopping-loading-browser.test.py").read_text())
fixture_setup = next(
    ast.literal_eval(node.value)
    for node in parsed.body
    if isinstance(node, ast.Assign)
    and any(isinstance(target, ast.Name) and target.id == "fixture_setup" for target in node.targets)
)

finance_setup = """()=>{
 const p=state.projects[0];
 Object.assign(p,{status:'En progreso',total:15400,payPlan:[
  {id:501,concept:'Segundo pago',amount:3200,due:'2026-12-15'},
  {id:502,concept:'Tercer pago',amount:1800,due:'2027-01-20'}
 ]});
 state.entries=[
  {id:101,kind:'in',brand:'cm',concept:'Factura F-0101 · Cliente ficticio',client:'Cliente ficticio',amount:6050,base:5000,date:'03/11/2026',due:'03/12/2026',status:'env',link:'F-0101',pid:p.id,cobros:[{amount:2000,date:'2026-11-08',note:'Transferencia parcial'}]},
  {id:102,kind:'in',brand:'cm',concept:'Factura F-0102 · Cliente ficticio',client:'Cliente ficticio',amount:3630,base:3000,date:'15/10/2026',due:'14/11/2026',status:'cobr',link:'F-0102',pid:p.id,cobros:[{amount:3630,date:'2026-11-02',note:'Transferencia'}]},
  {id:201,kind:'out',brand:'cm',concept:'Factura de iluminación',sup:'Proveedor ficticio',amount:1250,date:'12/11/2026',status:'pend',pid:p.id,file:{name:'proveedor-201.pdf',type:'application/pdf'}},
  {id:202,kind:'out',brand:'cm',concept:'Honorarios técnicos',sup:'Técnico ficticio',amount:680,date:'21/10/2026',status:'cobr',pid:p.id}
 ];
 state.invoices=[
  {ref:'F-0101',num:101,date:'2026-11-03',client:'Cliente ficticio',brand:'cm',total:6050,sub:5000,projectId:p.id,sourceQuoteRef:'PS-0201',lines:[{name:'Dirección de obra',qty:1,price:5000}]},
  {ref:'F-0102',num:102,date:'2026-10-15',client:'Cliente ficticio',brand:'cm',total:3630,sub:3000,projectId:p.id,lines:[{name:'Proyecto básico',qty:1,price:3000}]}
 ];
 state.quotes=[
  {ref:'PS-0201',num:201,date:'2026-11-04',client:'Cliente ficticio',brand:'cm',total:14520,sub:12000,status:'acc',projectId:p.id,lines:[{name:'Reforma integral',qty:1,price:12000}]},
  {ref:'PS-0202',num:202,date:'2026-11-09',client:'Cliente pendiente',brand:'cm',total:4840,sub:4000,status:'pend',lines:[{name:'Asesoría',qty:1,price:4000}]},
  {ref:'PS-0203',num:203,date:'2026-10-07',client:'Cliente descartado',brand:'cm',total:1210,sub:1000,status:'rej',lines:[{name:'Consulta',qty:1,price:1000}]}
 ];
 state.period={mode:'todo',year:2026,month:11,quarter:4};
 state.financeSummaryPeriod='year:2026';state.financeSearch='';state.invoiceBookTab='emitidas';
 state.accTab='in';state.accF={};state.fFilter={from:'',to:'',client:'',status:''};
 window.financeRecords=()=>JSON.stringify({projects:state.projects,entries:state.entries,invoices:state.invoices,quotes:state.quotes});
 go('informes');window.financeBaseline=financeRecords();
}"""

def assert_fits(locator, width):
    box = locator.bounding_box()
    assert box and box["x"] >= -1 and box["x"] + box["width"] <= width + 1, (width, box)


def choose_summary_period(summary, label):
    summary = summary.page.locator("#page-route-bar")
    summary.locator("[data-finance-period-trigger]").click()
    if not label.isdigit():
        summary.locator("[data-finance-presets]").click()
        summary.get_by_role("menuitem", name=label, exact=True).click()
        return
    summary.get_by_role("tab", name="Año", exact=True).click()
    summary.get_by_role("button", name=label, exact=True).click()
    summary.get_by_role("button", name="Aplicar", exact=True).click()


def assert_mobile_layout(page, width):
    toolbar = page.locator("#page-route-bar")
    finder = toolbar.get_by_role("search", name="Buscar en Finanzas")
    search = finder.bounding_box()
    bar = toolbar.locator("[data-finance-navbar-divider]").bounding_box()
    actions = toolbar.locator(".finance-navbar-actions")
    assert search["height"] >= 44, (width, search, bar)
    if (bar["width"] <= 448
        or (bar["width"] <= 672 and toolbar.locator("[data-finance-period-trigger]").count())
        or (bar["width"] <= 672 and toolbar.locator(".finance-ledger-controls").count())
        or (bar["width"] <= 672 and toolbar.locator(".finance-forecast-filters").count())):
        assert search["width"] >= bar["width"] - 2, (width, search, bar)
        assert actions.bounding_box()["y"] >= search["y"] + search["height"], width
    else:
        assert abs(actions.bounding_box()["y"] - search["y"]) <= 1, (width, search, actions.bounding_box())
    for action in actions.get_by_role("button").all():
        assert_fits(action, width)
        assert action.bounding_box()["height"] >= 44, action.bounding_box()
    page.wait_for_function("""()=>{
      const shadow=document.querySelector('#page-route-bar>.route-component-host').shadowRoot;
      const tab=shadow.querySelector('[data-finance-view][aria-selected=true]');
      if(!tab)return false;
      const box=tab.getBoundingClientRect(), scroll=tab.closest('.finance-sections').getBoundingClientRect();
      return box.left>=scroll.left-1&&box.right<=scroll.right+1&&tab.scrollWidth<=tab.clientWidth+1;
    }""", timeout=2500)
    assert page.evaluate("""()=>{
      const main=document.querySelector('.main');
      return document.documentElement.scrollWidth<=innerWidth+1 && main.scrollWidth<=main.clientWidth+1;
    }"""), width


with socket.socket() as sock:
    sock.bind(("127.0.0.1", 0))
    port = sock.getsockname()[1]
origin = f"http://127.0.0.1:{port}"
server = subprocess.Popen(
    ["node", "scripts/dev-server.mjs"],
    cwd=repo,
    env=dict(
        os.environ,
        PORT=str(port),
        SUPABASE_URL="https://finance-redesign-fixture.supabase.co",
        SUPABASE_ANON_KEY="sb_publishable_offline_fixture_only_no_credentials_51",
    ),
    stdout=subprocess.DEVNULL,
    stderr=subprocess.DEVNULL,
)
opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))

try:
    for _ in range(100):
        try:
            with opener.open(origin, timeout=1) as response:
                assert "moderno_pruebas_finance-redesign-fixture" in response.read().decode()
            break
        except OSError:
            time.sleep(0.05)
    else:
        raise AssertionError("Official isolated server unavailable")

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(
            executable_path=shutil.which("chromium"), headless=True, args=["--no-sandbox"]
        )
        for width, height in [(1440, 1000), (1100, 850), (768, 900), (430, 932), (390, 844), (375, 812), (320, 740)]:
            mobile = width <= 900
            page = browser.new_page(viewport={"width": width, "height": height}, has_touch=mobile,
                                    reduced_motion="reduce" if width == 1440 else "no-preference")
            errors = []
            writes = []
            page.on("pageerror", lambda error: errors.append(str(error)))

            def route(request_route):
                request = request_route.request
                if not request.url.startswith(origin + "/"):
                    request_route.abort()
                elif request.method not in ("GET", "HEAD"):
                    writes.append((request.method, request.url))
                    request_route.abort()
                else:
                    request_route.continue_()

            page.route("**/*", route)
            page.goto(origin, wait_until="networkidle")
            page.wait_for_function("!!window.ModernoProfileComponent")
            page.evaluate(fixture_setup)
            page.evaluate(finance_setup)
            page.wait_for_function("""()=>{
              if (!window.ModernoProfileComponent || !state.sessionUser) return false;
              if (document.querySelector('#page-route-bar > .route-component-host')) return true;
              if (!window.financeFixtureRefreshed) {
                window.financeFixtureRefreshed=true;
                render();
              }
              return !!document.querySelector('#page-route-bar > .route-component-host');
            }""")

            route = page.locator("#desktop-header").get_by_role("navigation", name="Ruta de Oficina", exact=True)
            expect(route).to_have_count(0)
            sections = page.get_by_role("tablist", name="Secciones de Finanzas", exact=True)
            expect(sections.get_by_role("tab")).to_have_text(
                ["Resumen", "Ventas", "Gastos", "Presupuestos", "Previsión"]
            )
            expect(sections).to_have_attribute("data-variant", "line")
            expect(sections.get_by_role("tab", selected=True)).to_have_text("Resumen")

            expect(page.locator(".finance-overview")).to_be_visible()
            summary = page.locator(".finance-overview")
            dashboard = summary.locator("[data-finance-summary-dashboard]")
            expect(dashboard.locator("[data-finance-kpi-label]")).to_have_text(
                ["Facturado", "Cobrado", "Pendiente de cobro", "Gastos", "Resultado económico"]
            )
            assert "IVA" not in summary.inner_text() and "IRPF" not in summary.inner_text()
            expect(dashboard.locator("[data-finance-kpi-amount]")).to_have_text(
                ["9.680,00 €", "5.630,00 €", "4.050,00 €", "1.930,00 €", "7.750,00 €"]
            )
            for label in ("Pipeline", "Trazabilidad", "Más análisis"):
                expect(summary.get_by_text(label, exact=True)).to_have_count(0)
            toolbar = page.locator("#page-route-bar")
            divider = toolbar.locator("[data-finance-navbar-divider]")
            expect(divider).to_have_count(1)
            expect(dashboard.locator('[aria-label="Cabecera del resumen financiero"]')).to_have_count(0)
            header = dashboard.locator("[data-finance-kpi]").first
            bar_box, header_box = toolbar.bounding_box(), header.bounding_box()
            line_box = divider.bounding_box()
            sections_box = toolbar.locator(".finance-sections").bounding_box()
            assert line_box["height"] == 1 and abs(line_box["width"] - sections_box["width"]) <= 1, line_box
            search_box = toolbar.get_by_role("search", name="Buscar en Finanzas").bounding_box()
            assert search_box["y"] >= line_box["y"] + line_box["height"], (line_box, search_box)
            assert abs(header_box["x"] - search_box["x"]) <= 1
            assert 0 <= header_box["y"] - bar_box["y"] - bar_box["height"] <= 18, (bar_box, header_box)
            assert len({tab.bounding_box()["y"] for tab in sections.get_by_role("tab").all()}) == 1
            if width == 1440:
                picker = toolbar.get_by_role("button", name=re.compile(r"^Periodo del resumen:"))
                picker_box = picker.bounding_box()
                new_quote = toolbar.get_by_role("button", name="Nuevo presupuesto")
                assert search_box["x"] + search_box["width"] <= picker_box["x"]
                assert picker_box["x"] + picker_box["width"] <= new_quote.bounding_box()["x"]
                search = toolbar.get_by_role("search", name="Buscar en Finanzas")
                icon = search.get_by_role("button", name="Buscar").locator("svg")
                controls = [icon, picker, search.get_by_role("searchbox"), toolbar.get_by_role("button", name="Nuevo presupuesto")]
                centers = [box["y"] + box["height"] / 2 for box in (control.bounding_box() for control in controls)]
                assert max(centers) - min(centers) <= 1, centers
            charts = page.locator("[data-finance-summary-charts]")
            chart_panels = [charts.get_by_role("region", name=name, exact=True) for name in (
                "Ingresos frente a gastos", "Cobros de facturas emitidas en el periodo",
                "Evolución económica", "Facturación por proyecto"
            )]
            for panel in chart_panels:
                expect(panel.locator("svg.recharts-surface")).to_be_visible()
                assert_fits(panel, width)
                assert_fits(panel.locator("svg.recharts-surface"), width)
            border = "el=>[getComputedStyle(el).border,getComputedStyle(el).boxShadow]"
            assert header.evaluate(border) == chart_panels[0].locator('[data-slot="card"]').evaluate(border)
            field = "el=>[getComputedStyle(el).backgroundColor,getComputedStyle(el).border]"
            assert toolbar.locator("[data-finance-period-trigger]").evaluate(field) == toolbar.get_by_role("search").evaluate(field)
            selector = toolbar.locator('[data-reui="c-date-selector-4"]')
            expect(selector.get_by_role("button")).to_have_count(1)
            if width in (1440, 768, 320):
                selector.locator("[data-finance-period-trigger]").click()
                dialog = toolbar.get_by_role("dialog")
                expect(dialog.get_by_role("tab", name="Día", exact=True, selected=True)).to_be_visible()
                expect(dialog.locator("[data-slot=calendar] table")).to_have_count(2 if width == 1440 else 1)
                expect(dialog.get_by_role("tab")).to_have_text(
                    ["es", "antes de", "después de", "entre", "Día", "Mes", "Trimestre", "Semestre", "Año"]
                )
                assert_fits(dialog, width)
                assert dialog.evaluate("el=>el.scrollWidth<=el.clientWidth+1"), width
                assert dialog.evaluate("""dialog => {
                    const groups=[...dialog.querySelectorAll('[data-slot=tabs-list]'),
                                  dialog.querySelector('[aria-label="Mes anterior"]').parentElement];
                    return groups.every(group => {
                        const buttons=Array.from(group.querySelectorAll('button'), b=>b.getBoundingClientRect());
                        return buttons.length>1 && buttons.slice(1).every((b,i)=>
                            b.left>=buttons[i].right+4 || b.top>=buttons[i].bottom+4);
                    });
                }"""), width
                dialog.get_by_role("button", name="Cancelar", exact=True).click()
            expect(charts.locator("[data-finance-chart-paid]")).to_have_text("5.630,00 €")
            expect(charts.locator("[data-finance-chart-pending]")).to_have_text("4.050,00 €")
            expect(chart_panels[3].get_by_role("list", name="Desglose de los proyectos del gráfico")).to_contain_text("8.000,00 €")
            if width == 1440:
                assert chart_panels[0].bounding_box()["y"] == chart_panels[1].bounding_box()["y"]
                assert chart_panels[0].bounding_box()["x"] < chart_panels[1].bounding_box()["x"]
                bars = chart_panels[0].locator(".recharts-bar .recharts-rectangle")
                bars.first.hover()
                tooltip = chart_panels[0].locator(".recharts-tooltip-wrapper")
                expect(tooltip).to_contain_text("01/10/2026 – 31/10/2026")
                expect(tooltip).to_contain_text("3.630,00 €")
                expect(tooltip).to_contain_text("680,00 €")
                bars.first.click()
                page.wait_for_function("state.view==='facturas'")
                page.locator('[data-finance-view="informes"]').click()
                chart_panels[3].locator(".recharts-bar .recharts-rectangle").first.click()
                page.wait_for_function("state.view==='proyecto' && state.currentProject===9001 && state.projTab==='fin'")
                page.evaluate("go('informes')")
                segment = chart_panels[1].locator(".recharts-pie-sector .recharts-sector").first
                segment.scroll_into_view_if_needed()
                point = segment.evaluate("""shape => {
                  const b=shape.getBBox();
                  for(let j=1;j<10;j++)for(let i=1;i<10;i++){
                    const p=new DOMPoint(b.x+b.width*i/10,b.y+b.height*j/10);
                    if(!shape.isPointInFill(p))continue;
                    const {x,y}=p.matrixTransform(shape.getScreenCTM());
                    return {x,y};
                  }
                  return null;
                }""")
                assert point, 'The ring segment should have a clickable interior'
                page.mouse.move(point['x'], point['y'])
                expect(chart_panels[1].locator(".recharts-tooltip-wrapper")).to_contain_text("5.630,00 €")
                page.mouse.click(point['x'], point['y'])
                page.wait_for_function("state.view==='facturas'")
                page.locator('[data-finance-view="informes"]').click()
                chart_panels[0].locator('.recharts-bar').last.locator('.recharts-rectangle').first.click()
                page.wait_for_function("state.view==='contabilidad'")
                page.locator('[data-finance-view="informes"]').click()
                page.evaluate("""()=>{
                  state.entries.push({id:555,kind:'out',brand:'cm',amount:75,date:'20/06/2024'});
                  render();
                }""")
                choose_summary_period(summary, "2024")
                for panel in (chart_panels[0], chart_panels[2]):
                    expect(panel.locator("svg.recharts-surface")).to_be_visible()
                for panel in (chart_panels[1], chart_panels[3]):
                    expect(panel.get_by_role("status")).to_contain_text("Sin ")
                    expect(panel.locator("svg.recharts-surface")).to_have_count(0)
                choose_summary_period(summary, "Todo el histórico")
                earlier = charts.get_by_role('button', name='Meses anteriores', exact=True)
                expect(earlier).to_be_enabled()
                earlier.click()
                expect(charts.get_by_role('button', name='Meses siguientes', exact=True)).to_be_enabled()
                expect(charts.get_by_role('group', name='Meses visibles en los gráficos')).to_contain_text('24')
                page.evaluate("state.entries=state.entries.filter(entry=>entry.id!==555);render()")
                choose_summary_period(summary, "2026")
                expect(chart_panels[0].locator("svg.recharts-surface")).to_be_visible()
            if mobile:
                assert chart_panels[1].bounding_box()["y"] > chart_panels[0].bounding_box()["y"]
            if mobile:
                assert_mobile_layout(page, width)
                for kpi in dashboard.locator("[data-finance-kpi]").all():
                    assert_fits(kpi, width)

            if output and width in (1440, 768, 390):
                page.screenshot(path=str(output / f"finance-summary-light-{width}.png"), full_page=True)

            page.locator('[data-finance-view="facturas"]').click()
            page.wait_for_function("state.view==='facturas'")
            expect(page.get_by_text("F-0101", exact=True)).to_be_visible()
            table = page.locator('[data-slot="data-grid-table"]')
            cards = page.locator("[data-finance-card-list]")
            grid = cards if mobile else table
            if mobile:
                expect(table).to_have_count(0)
                assert_mobile_layout(page, width)
                total_box = page.get_by_role("region", name="Importe de facturas").bounding_box()
                open_box = page.get_by_role("region", name="Por cobrar").bounding_box()
                paid_box = page.get_by_role("region", name="Cobradas").bounding_box()
                assert open_box["y"] == paid_box["y"], width
                assert total_box["y"] <= open_box["y"], width
                expect(grid.get_by_text("Cliente ficticio", exact=True)).to_have_count(2)
                expect(grid.get_by_text("03/11/2026", exact=True)).to_be_visible()
            else:
                expect(cards).to_have_count(0)
                expect(grid.locator("thead th")).to_contain_text(
                    ["Factura", "Estado", "Cliente", "Proyecto", "Importe (con IVA)"]
                )
                expect(grid.locator("thead th")).to_have_count(5)
            expect(grid.get_by_text("Cobrada en parte", exact=True)).to_be_visible()
            expect(grid.get_by_text("Vence 03/12/2026", exact=True)).to_be_visible()
            search = page.get_by_role("searchbox", name="Buscar en Finanzas")
            page.get_by_role("search", name="Buscar en Finanzas").get_by_role("button", name="Buscar", exact=True).click()
            expect(search).to_be_focused()
            search.press_sequentially("F-0101")
            expect(search).to_be_focused()
            expect(search).to_have_value("F-0101")
            expect(grid.get_by_text("F-0101", exact=True)).to_be_visible()
            expect(grid.get_by_text("F-0102", exact=True)).to_have_count(0)
            search.fill("")
            expect(grid.get_by_text("F-0102", exact=True)).to_be_visible()
            if width in (1440, 320):
                if width == 1440:
                    grid.get_by_role("button", name="Estado de F-0101: Cobrada en parte", exact=True).click()
                else:
                    grid.get_by_role("button", name="Opciones de F-0101", exact=True).click()
                    page.get_by_role("menuitem", name="Cobros", exact=True).click()
                settlement = page.frame_locator(".project-settlement-frame")
                expect(settlement.get_by_role("heading", name="Cobros de F-0101", exact=True)).to_be_visible()
                settlement.get_by_role("button", name="Cerrar panel", exact=True).click()
                expect(page.locator(".project-settlement-frame")).to_have_count(0)
            if mobile:
                document = grid.get_by_role("button", name="Ver documento · F-0101", exact=True)
                expect(document).to_be_visible()
                assert_fits(document, width)
                if width == 320:
                    document.click()
                    viewer = page.get_by_role("dialog", name="Factura F-0101", exact=True)
                    expect(viewer).to_be_visible()
                    expect(viewer.locator('.pdf-text-layer').first).to_contain_text("F-0101", timeout=25000)
                    viewer.get_by_role("button", name="Cerrar visor PDF").click()
                    expect(viewer).to_have_count(0)
            expect(grid.locator('button:has(img[src*="folder-simple-star-light.svg"])').first).to_be_visible()
            expect(grid.get_by_text("Acciones", exact=True)).to_have_count(0)
            expect(page.get_by_role("region", name="Por cobrar", exact=True)).to_be_visible()
            title_style = page.locator('[data-finance-overview] h3').first.evaluate(
                "element=>{const style=getComputedStyle(element);return {family:style.fontFamily,size:style.fontSize,weight:style.fontWeight,fontStyle:style.fontStyle,lineHeight:style.lineHeight}}"
            )
            assert "Moderno Manrope" in title_style["family"], title_style
            assert title_style["size"] == "13px", title_style
            assert title_style["weight"] == "500", title_style
            assert title_style["fontStyle"] == "normal", title_style
            def check_ledger(statuses):
                ledger=page.locator('[data-finance-ledger]')
                expect(ledger.locator('[data-slot=card-header]')).to_have_count(0)
                overview=ledger.locator('[data-finance-overview]')
                expect(overview.locator('section')).to_have_count(3)
                for label,tone in statuses.items():
                    status=grid.get_by_text(label,exact=True).first
                    expect(status).to_have_attribute('data-finance-status-tone',tone)
                    expect(status).to_have_css('box-shadow','none')
                    expect(status).to_have_attribute('data-reui','c-badge-2')
                    expect(status).to_have_css('border-width','0px')
                    expect(status).to_have_css('height','20px')
                    expect(status).to_have_css('font-size','12px')
                    expect(status.locator(':scope > *')).to_have_count(0)
                    assert status.evaluate('''el=>{
                        const css=getComputedStyle(el)
                        return el.tagName==="BUTTON" && el.classList.contains("bg-secondary")
                            && parseFloat(css.borderRadius)>0 && parseFloat(css.borderRadius)<10
                    }'''), label
                return overview.evaluate("""el=>[getComputedStyle(el).gap,...Array.from(el.children,card=>{
                    const css=getComputedStyle(card)
                    return [css.border,css.borderRadius,css.padding,css.boxShadow]
                })]""")
            card_style=check_ledger({"Cobrada en parte":"warning"})
            expect(page.get_by_role("combobox", name="Facturas por página")).to_have_count(0)
            if width in (1440, 320):
                page.get_by_role("button", name="Filtro avanzado").click()
                advanced_filters = toolbar.locator('[data-slot="filters-advanced"]')
                expect(advanced_filters).to_be_visible()
                if mobile:
                    assert_fits(advanced_filters, width)
                expect(advanced_filters.locator('[data-slot="filter-row"]')).to_have_count(2)
                expect(advanced_filters.locator('[data-slot="filter-static-field"]')).to_have_text(
                    ["Estado", "Fecha"]
                )
                expect(advanced_filters.get_by_role("button", name="Estado", exact=True)).to_have_count(0)
                expect(advanced_filters.get_by_role("button", name="Fecha", exact=True)).to_have_count(0)
                status_filter = advanced_filters.get_by_role("button", name="Seleccionar…", exact=True)
                expect(status_filter).to_be_visible()
                expect(advanced_filters.get_by_role("button", name="cualquier fecha", exact=True)).to_be_visible()
                expect(advanced_filters.get_by_role("button", name="Añadir filtro", exact=True)).to_have_count(0)
                expect(advanced_filters.get_by_role("button", name="Añadir grupo", exact=True)).to_have_count(0)
                page.wait_for_timeout(250)
                if output:
                    page.screenshot(path=str(output / "finance-sales-filters-1440.png"), full_page=True)
                status_filter.click()
                expect(toolbar.get_by_text("Cobrada en parte", exact=True)).to_be_visible()
                expect(toolbar.get_by_text("Cobrada", exact=True)).to_be_visible()
                page.keyboard.press("Escape")
                advanced_filters.get_by_role("button", name="cualquier fecha", exact=True).click()
                expect(page.locator('[data-slot="calendar"]')).to_be_visible()
                if mobile:
                    assert_fits(page.locator('[data-slot="calendar"]'), width)
                page.keyboard.press("Escape")
                page.keyboard.press("Escape")
                expect(page.locator('[data-slot="filters-advanced"]')).not_to_be_visible()
            if output and width == 1440:
                page.screenshot(path=str(output / "finance-sales-grid-1440.png"), full_page=True)

            page.locator('[data-finance-view="contabilidad"]').click()
            page.wait_for_function("state.view==='contabilidad'")
            expect(page.get_by_text("Factura de iluminación", exact=False).first).to_be_visible()
            assert check_ledger({"Pendiente":"danger","Pagada":"success"}) == card_style
            if mobile:
                assert_mobile_layout(page, width)
                expect(grid.get_by_text("Proveedor ficticio", exact=True)).to_be_visible()
                document = grid.get_by_role("button", name="Ver documento · Factura de iluminación")
                expect(document).to_be_visible()
                if width == 320:
                    document.click()
                    expect(page.get_by_role("heading", name=re.compile("Factura del gasto"))).to_be_visible()
                    page.evaluate("closeModal()")
            if output and width == 1440:
                page.screenshot(path=str(output / "finance-expenses-grid-1440.png"), full_page=True)

            page.locator('[data-finance-view="presupuestos"]').click()
            page.wait_for_function("state.view==='presupuestos'")
            expect(page.get_by_text("PS-0201", exact=True)).to_be_visible()
            quotes = page.locator('[data-finance-grid-book="quotes"]')
            if mobile:
                assert_mobile_layout(page, width)
                expect(quotes.locator("[data-finance-card-list]")).to_be_visible()
            else:
                expect(quotes.locator("thead th")).to_contain_text(["Presupuesto", "Estado", "Cliente", "Proyecto", "Importe"])
            expect(quotes.get_by_text("Convertido en Factura", exact=True)).to_be_visible()
            expect(quotes.get_by_role("combobox", name="Presupuestos por página")).to_have_count(0)
            expect(quotes.get_by_role("region", name="Aceptados")).to_contain_text("14.520,00")
            assert check_ledger({"Pendiente":"warning","Aceptado":"success","Rechazado":"danger"}) == card_style
            assert quotes.locator('[data-finance-overview] h3').first.evaluate(
                "element=>{const style=getComputedStyle(element);return {family:style.fontFamily,size:style.fontSize,weight:style.fontWeight,fontStyle:style.fontStyle,lineHeight:style.lineHeight}}"
            ) == title_style
            if width == 1440:
                toolbar.get_by_role("button", name="Filtro avanzado").click()
                quote_filters = toolbar.locator('[data-slot="filters-advanced"]')
                expect(quote_filters.locator('[data-slot="filter-static-field"]')).to_have_text(["Estado", "Desde", "Hasta", "Cliente"])
                status = quote_filters.locator('[data-slot="filter-row"]').first
                status.get_by_role("button", name="Seleccionar…", exact=True).click()
                toolbar.get_by_text("Aceptado", exact=True).click()
                page.keyboard.press("Escape")
                page.keyboard.press("Escape")
                expect(quotes.get_by_text("PS-0201", exact=True)).to_be_visible()
                expect(quotes.get_by_text("PS-0202", exact=True)).to_have_count(0)
                page.evaluate("render()")
                expect(quotes.get_by_text("PS-0202", exact=True)).to_have_count(0)
                toolbar.get_by_role("button", name="Restablecer", exact=True).click()
                expect(quotes.get_by_text("PS-0202", exact=True)).to_be_visible()
                quotes.get_by_role("button", name="Opciones de PS-0201", exact=True).click()
                expect(page.get_by_role("menuitem", name="Convertir en factura", exact=True)).to_have_count(0)
                expect(page.get_by_role("menuitem", name="Duplicar", exact=True)).to_be_visible()
                page.keyboard.press("Escape")
                quotes.get_by_role("button", name="Estado de PS-0202: Pendiente", exact=True).click()
                page.get_by_role("menuitem", name="Rechazado", exact=True).click()
                quotes.get_by_role("button", name="Estado de PS-0202: Rechazado", exact=True).click()
                page.get_by_role("menuitem", name="Pendiente", exact=True).click()
                expect(quotes.get_by_role("button", name="Estado de PS-0202: Pendiente", exact=True)).to_be_visible()
            quote_card = quotes.locator('[data-slot="card"]').first
            light_quotes = quote_card.evaluate("node=>getComputedStyle(node).backgroundColor")
            page.evaluate("document.body.classList.add('dark')")
            expect(quotes).to_have_class(re.compile(r"\bdark\b"))
            assert quote_card.evaluate("node=>getComputedStyle(node).backgroundColor") != light_quotes
            page.evaluate("document.body.classList.remove('dark')")
            budget_tabs = page.get_by_role("tablist", name="Vistas de presupuestos")
            expect(budget_tabs).to_have_count(0)
            # Direct project tracking links from Secretario remain supported.
            page.evaluate("ModernoPageBreadcrumbs.selectBudgetMode('projects')")
            budget = page.locator("[data-finance-grid-budget]")
            expect(budget.get_by_text("Venta estimada", exact=True)).to_be_visible()
            for value in ("1.930,00 €", "13.470,00 €"):
                metric = budget.locator("[data-finance-card-list]").get_by_text(value, exact=True) if mobile else budget.get_by_role("cell", name=value, exact=True)
                expect(metric).to_have_count(1)
            expect(page.get_by_text("PS-0201", exact=True)).to_have_count(0)
            page.evaluate("ModernoPageBreadcrumbs.selectBudgetMode('quotes')")
            expect(page.get_by_text("PS-0201", exact=True)).to_be_visible()

            page.locator('[data-finance-view="prevision"]').click()
            page.wait_for_function("state.view==='prevision'")
            forecast = page.locator(".finance-forecast")
            expect(forecast.get_by_role("table", name="Cobros previstos por mes")).to_be_visible()
            expect(forecast.locator("[data-finance-forecast-total]")).to_have_text("5.000,00 €")
            if mobile:
                assert_mobile_layout(page, width)
                assert_fits(forecast.get_by_role("table", name="Cobros previstos por mes"), width)

            assert page.evaluate("financeRecords()===financeBaseline")
            assert page.evaluate("document.documentElement.scrollWidth<=window.innerWidth+1"), width

            page.evaluate("document.body.classList.add('dark');go('informes')")
            expect(page.locator(".finance-overview")).to_be_visible()
            expect(charts).to_have_class(re.compile(r"\bdark\b"))
            expect(chart_panels[0].locator("svg.recharts-surface")).to_be_visible()
            dark_card = chart_panels[0].locator('[data-slot="card"]')
            assert dark_card.evaluate("element=>getComputedStyle(element).backgroundColor") not in ("rgb(255, 255, 255)", "oklch(1 0 0)")
            if output and width == 1440:
                page.screenshot(path=str(output / "finance-summary-dark-1440.png"), full_page=True)

            if width == 390:
                # Exercise a second tranche and preserve the order after switching layouts.
                page.evaluate("""()=>{
                    state.invoices.push(...Array.from({length:32},(_,i)=>({
                        ...state.invoices[0],ref:`F-02${String(i+1).padStart(2,'0')}`,num:201+i,total:100+i,
                    })));
                    go('facturas');
                }""")
                records = cards.locator("[data-finance-record]")
                expect(records).to_have_count(24)
                page.get_by_role("button", name="Ordenar", exact=True).click()
                page.get_by_role("menuitemradio", name="Importe · Ascendente").click()
                expect(records.first).to_contain_text("F-0201")
                total = page.locator("[data-finance-filtered-total]")
                expected_total = total.inner_text()
                viewport = page.locator("[data-finance-records-viewport]")
                # Compact ledgers scroll in the workspace and leave the records viewport open.
                position, end = viewport.evaluate("""node=>{
                    const scroller=getComputedStyle(node).overflowY==='visible'
                        ? node.getRootNode().host.closest('.main') : node;
                    scroller.scrollTo({top:scroller.scrollHeight,behavior:'instant'});
                    return [scroller.scrollTop,scroller.scrollHeight-scroller.clientHeight];
                }""")
                assert position > 0 and abs(position - end) <= 1, (width, position, end)
                expect(records).to_have_count(34)
                expect(records.last).to_contain_text("F-0101")
                expect(total).to_have_text(expected_total)
                page.set_viewport_size({"width": 1440, "height": 1000})
                expect(table.get_by_text("F-0201", exact=True)).to_be_visible()
                expect(total).to_have_text(expected_total)
                page.set_viewport_size({"width": width, "height": height})
                expect(records.first).to_contain_text("F-0201")
                expect(total).to_have_text(expected_total)

            page.evaluate("""()=>{
             state.entries=[];state.invoices=[];state.quotes=[];state.projects[0].payPlan=[];
             state.projects[0].total=0;state.invoiceBookTab='emitidas';document.body.classList.remove('dark');go('informes');
            }""")
            expect(chart_panels[3].get_by_text("Sin facturación por proyecto activo en el periodo.", exact=True)).to_be_visible()
            page.locator('[data-finance-view="facturas"]').click()
            expect(page.get_by_text("Todavía no has emitido ninguna factura.", exact=True)).to_be_visible()
            page.locator('[data-finance-view="prevision"]').click()
            expect(page.get_by_role("table", name="Cobros previstos por mes").get_by_text("Sin hitos con fecha prevista en el periodo.", exact=True)).to_be_visible()

            assert not errors, errors
            assert not writes, writes
            print(
                width,
                "PASS: five finance sections, real/forecast split, issued/received, empty/dark/responsive, no writes",
                flush=True,
            )
            page.close()
        page = browser.new_page(viewport={"width":1440,"height":950},reduced_motion="reduce")
        outgoing = []

        def finance_secretary_route(request_route):
            request = request_route.request
            if request.method not in ("GET", "HEAD"):
                outgoing.append(request.method)
                request_route.abort()
            elif request.url == origin + "/":
                response = request_route.fetch()
                body = response.text().replace('Object.freeze({"enabled":false});',
                    'Object.freeze({enabled:true,financeEnabled:false,financeNavigation:true});')
                request_route.fulfill(response=response,body=body)
            elif request.url.startswith(origin + "/"):
                request_route.continue_()
            else:
                request_route.abort()

        page.route("**/*", finance_secretary_route)
        page.goto(origin,wait_until="networkidle")
        page.evaluate(fixture_setup)
        page.evaluate(finance_setup)
        page.evaluate("ESTUDIO_ID='finance-fictional';go('agenda')")
        finance_link = page.get_by_role("button", name="Finanzas", exact=True)
        if not finance_link.is_visible():
            page.get_by_role("button", name="Oficina", exact=True).click()
        finance_link.click()
        panel = page.locator("#moderno-secretary")
        thread = panel.get_by_role("log")
        expect(page.locator(".finance-overview")).to_be_visible()
        expect(panel).to_be_hidden()
        expect(page.locator("#desktop-header #secretary-reopen, #app-header-actions #secretary-reopen")).to_have_count(0)
        launcher = page.get_by_role("button",name="Abrir Secretario",exact=True)
        expect(launcher).to_be_visible()
        position = launcher.bounding_box()
        assert position["x"] > 1200 and position["y"] > 800, position
        page.get_by_role("button",name="Nuevo presupuesto",exact=True).click()
        expect(page.locator(".finance-document-editor")).to_be_visible()
        expect(panel).to_be_hidden()
        launcher.click()
        expect(page.locator("body")).to_have_class(re.compile(r"\bsecretary-lateral\b"))
        panel.get_by_role("button",name="Volver al chat",exact=True).click()
        expect(panel).to_have_class(re.compile(r"\bis-home\b"))
        panel.locator("textarea").fill("Abre facturas recibidas")
        panel.locator("textarea").press("Enter")
        page.wait_for_function("state.view==='contabilidad'&&document.body.classList.contains('secretary-lateral')")
        expect(thread.get_by_text('He abierto «Facturas recibidas».',exact=True)).to_be_visible()
        panel.locator("textarea").fill("Abre seguimiento por proyecto")
        panel.locator("textarea").press("Enter")
        expect(page.locator("[data-finance-grid-budget]")).to_be_visible()
        expect(thread.get_by_text('He abierto «Facturas recibidas».',exact=True)).to_be_visible()
        panel.locator("textarea").fill("Calcula cuánto falta por pagar")
        panel.locator("textarea").press("Enter")
        expect(thread.get_by_text("Las consultas de IA de Finanzas están en pausa.",exact=False)).to_be_visible()
        panel.get_by_role("button",name="Plegar el Secretario",exact=True).click()
        expect(panel).to_be_hidden()
        launcher.click()
        expect(thread.get_by_text('He abierto «Facturas recibidas».',exact=True)).to_be_visible()
        assert not outgoing,outgoing
        assert page.evaluate("financeRecords()===financeBaseline")
        print("PASS: local Finance navigation keeps the conversation and issues no requests",flush=True)
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=5)
