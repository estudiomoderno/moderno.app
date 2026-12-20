"""Office Finance summary amounts and drill-downs using fictitious records only."""
import ast
from datetime import datetime, timezone
import os
from pathlib import Path
import re
import shutil
import socket
import subprocess
import time
import urllib.request

from playwright.sync_api import expect, sync_playwright


repo = Path(__file__).resolve().parents[1]
tree = ast.parse((repo / "scripts/shopping-loading-browser.test.py").read_text())
session_fixture = next(
    ast.literal_eval(node.value)
    for node in tree.body
    if isinstance(node, ast.Assign)
    and any(isinstance(target, ast.Name) and target.id == "fixture_setup" for target in node.targets)
)
summary_fixture = """() => {
  const projectA=state.projects[0];
  const projectB={...structuredClone(projectA),id:9002,num:'PR-9002',name:'Proyecto B ficticio',brand:'em'};
  const archived={...structuredClone(projectA),id:9003,num:'PR-9003',name:'Proyecto archivado ficticio'};
  [projectA,projectB,archived].forEach(project=>Object.assign(project,{status:'En progreso',rooms:[],payPlan:[]}));
  archived.status='Archivado';
  state.projects=[projectA,projectB,archived];
  BRAND.cm.name='Espacio A ficticio';
  BRAND.em={...BRAND.cm,name:'Espacio B ficticio'};
  wsOrder=['cm','em'];
  state.account.currency='EUR';
  state.entries=[];state.invoices=[];state.quotes=[];
  window.summaryRecords=()=>JSON.stringify([state.entries,state.invoices,state.quotes,state.projects]);
  const addInvoice=(project,ref,date,amount,base,options={})=>{
    const {entryDate=date,status='env',irpf,cobros=[]}=options;
    state.invoices.push({ref,date,brand:project.brand,projectId:project.id,client:'Cliente ficticio',total:amount,sub:base,lines:[]});
    return {id:500+state.entries.length,link:ref,date:entryDate,brand:project.brand,pid:project.id,
      concept:'Factura '+ref,kind:'in',amount,base,status,irpf,cobros};
  };
  const addEntry=(kind,project,date,amount,fields={})=>{
    state.entries.push({id:500+state.entries.length,date,brand:project.brand,pid:project.id,concept:'Apunte ficticio',
      kind,amount,base:amount,status:'env',...fields});
  };
  const collection=(amount,date,annulledAt)=>({amount,date,annulledAt});
  state.entries.push(addInvoice(projectA,'F-A-ANTERIOR','2024-12-30',121,100,{
    status:'cobr',cobros:[collection(121,'2025-02-01')]
  }));
  state.entries.push(addInvoice(projectA,'F-A-RETENCION','2025-01-03',121,100,{
    entryDate:'03/01/2025',irpf:15,status:'cobr',
    cobros:[collection(31,'2025-05-07'),collection(500,'2025-05-08','2025-05-09'),collection(75,'2026-01-02')]
  }));
  state.entries.push(addInvoice(projectA,'F-A-PENDIENTE','2025-12-31',242,200));
  state.entries.push(addInvoice(projectA,'F-A-HISTORICA','2025-06-08',60,50,{status:'cobr'}));
  state.entries.push(addInvoice(projectA,'F-A-DUPLICADA','2025-01-24',121,100));
  addEntry('in',projectA,'2025-01-24',34,{link:'F-A-DUPLICADA'});
  addInvoice(projectA,'F-A-SIN-ASIENTO','2025-05-16',95,95);
  addEntry('in',archived,'2025-02-20',30);
  addEntry('out',projectA,'2025-01-01',40);
  addEntry('out',projectA,'2025-06-15',-10);
  addEntry('out',projectA,'2025-12-31',64);
  state.entries.push(addInvoice(projectB,'F-B-PARCIAL','2025-08-03',50,50,{
    cobros:[collection(20,'2025-12-31'),collection(5,'2025-12-15','2025-12-16')]
  }));
  addEntry('out',projectB,'2025-08-19',80);
  state.entries.push(addInvoice(projectA,'F-A-HOY','2026-04-04',100,100,{
    status:'cobr',cobros:[collection(40,'2026-07-10'),collection(60,'2026-07-11')]
  }));
  state.entries.push(addInvoice(projectA,'F-A-FUTURA','2026-11-03',200,200));
  addEntry('out',projectA,'2026-04-02',25);
  state.entries.push(addInvoice(projectB,'F-B-OTRO-AÑO','2026-05-12',55,50,{cobros:[collection(10,'2026-06-10')]}));
  addEntry('out',projectB,'2026-06-14',60);
  state.brandFilter='all';state.financeSummaryPeriod='year:2025';state.financeSearch='';state.invoiceBookTab='emitidas';
  drawBrandSwitch();go('informes');
  window.originalSummaryRecords=summaryRecords();
}"""

labels = ["Facturado", "Cobrado", "Pendiente de cobro", "Gastos", "Resultado económico"]
period_names = {"all": "Todo el histórico", "last12": "Últimos 12 meses"}


def choose_period(summary, value):
    original = summary.get_by_role("combobox", name="Periodo del resumen", exact=True)
    if original.count():
        original.select_option(value)
    else:
        summary = summary.page.locator("#page-route-bar")
        if value in period_names:
            summary.locator("[data-finance-period-menu]").click()
            summary.get_by_role("menuitem", name=period_names[value], exact=True).click()
            return
        summary.get_by_role("button", name=re.compile(r"^Periodo del resumen:")).click()
        summary.get_by_role("tab", name="Año", exact=True).click()
        summary.get_by_role("button", name=value.removeprefix("year:"), exact=True).click()
        summary.get_by_role("button", name="Aplicar", exact=True).click()


def assert_summary(summary, *, year, kpis, months, donut, projects):
    cards = summary.locator("[data-finance-kpi], .finance-kpi")
    expect(cards).to_have_count(len(labels))
    for card, label, amount in zip(cards.all(), labels, kpis):
        expect(card.get_by_text(label, exact=True)).to_be_visible()
        expect(card.get_by_text(amount, exact=True)).to_be_visible()

    chart = summary.locator("[data-finance-summary-charts]")
    model = chart.evaluate("host=>JSON.parse(host.dataset.financeSummaryCharts)")
    assert model["range"]["from"] == f"{year}-01-01"
    assert model["range"]["to"] == f"{year}-12-31"
    assert len(model["months"]) == 12
    running_income = running_expense = 0
    for month, row in enumerate(model["months"], 1):
        income, expense = months.get(month, (0, 0))
        running_income += income
        running_expense += expense
        assert row["key"] == f"{year}-{month:02}"
        assert (row["income"], row["expense"]) == (income, expense), row
        assert (row["incomeTotal"], row["expenseTotal"]) == (running_income, running_expense), row
    assert model["collections"] == donut
    assert [(row["code"], row["amount"]) for row in model["projects"]] == projects

    for title in ("Ingresos frente a gastos", "Evolución económica", "Facturación por proyecto"):
        expect(chart.get_by_role("region", name=title, exact=True).locator("svg.recharts-surface")).to_be_visible()
    collection_chart = chart.get_by_role("region", name=re.compile(r"^Cobros( de facturas emitidas en el periodo)?$"))
    expect(collection_chart.locator("svg.recharts-surface")).to_be_visible()
    expect(collection_chart.locator("[data-finance-chart-paid]")).to_have_text(f"{donut['paid']},00 €")
    expect(collection_chart.locator("[data-finance-chart-pending]")).to_have_text(f"{donut['pending']},00 €")
    center = collection_chart.locator("[data-finance-chart-collection-total]")
    if collection_chart.get_by_role("heading", name="Cobros de facturas emitidas en el periodo").count():
        expect(center).to_have_text(f"{donut['paid'] + donut['pending']},00 €")
        expect(collection_chart.get_by_text("Fecha de corte", exact=False)).to_be_visible()
    if donut["excluded"]:
        expect(collection_chart.get_by_text(f"{donut['excluded']} facturas excluidas", exact=False)).to_be_visible()
    ranking = chart.get_by_role("list", name="Desglose de los proyectos del gráfico")
    expect(ranking.get_by_role("listitem")).to_have_count(len(projects))
    for row, (code, amount) in zip(ranking.get_by_role("listitem").all(), projects):
        expect(row).to_contain_text(code)
        expect(row).to_contain_text(f"{amount},00 €")
    expect(ranking).not_to_contain_text("PR-9003")


def assert_cumulative_tooltip(page, summary):
    trend = summary.get_by_role("region", name="Evolución económica", exact=True)
    graph = trend.locator("svg.recharts-surface")
    graph.scroll_into_view_if_needed()
    expect(trend.get_by_role("application")).to_contain_text("dic 26")
    position = trend.evaluate("""panel => {
      const lastTick=[...panel.querySelectorAll('text')].find(text=>text.textContent==='dic 26');
      const tickRect=lastTick.getBoundingClientRect();
      const graphRect=panel.querySelector('svg.recharts-surface').getBoundingClientRect();
      return {x:tickRect.x + tickRect.width / 2 - 1,y:graphRect.y + graphRect.height / 2};
    }""")
    page.mouse.move(position["x"], position["y"])
    tooltip = trend.locator(".recharts-tooltip-wrapper")
    expect(tooltip).to_contain_text("01/12/2026 – 31/12/2026")
    expect(tooltip).to_contain_text("300,00 €")
    expect(tooltip).to_contain_text("25,00 €")


with socket.socket() as sock:
    sock.bind(("127.0.0.1", 0))
    port = sock.getsockname()[1]
origin = f"http://127.0.0.1:{port}"
server = subprocess.Popen(
    ["node", "scripts/dev-server.mjs"], cwd=repo, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    env=dict(os.environ, PORT=str(port), SUPABASE_URL="https://finance-summary-scope-fixture.supabase.co",
             SUPABASE_ANON_KEY="sb_publishable_offline_fixture_only_no_credentials_72"),
)

try:
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    for _ in range(100):
        try:
            with opener.open(origin, timeout=1) as response:
                assert "moderno_pruebas_finance-summary-scope-fixture" in response.read().decode()
            break
        except OSError:
            time.sleep(.05)
    else:
        raise AssertionError("Isolated server unavailable")

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=shutil.which("chromium"), args=["--no-sandbox"])
        page = browser.new_page(viewport={"width": 1440, "height": 1000}, reduced_motion="reduce",
                                locale="es-ES", timezone_id="Europe/Madrid")
        page.clock.set_fixed_time(datetime(2026, 7, 10, 12, 0, tzinfo=timezone.utc))
        errors, writes = [], []
        page.on("pageerror", lambda error: errors.append(str(error)))

        def route(routed):
            request = routed.request
            if request.method not in ("GET", "HEAD"):
                writes.append(request.method)
                routed.abort()
            elif request.url.startswith(origin + "/"):
                routed.continue_()
            else:
                routed.abort()

        page.route("**/*", route)
        page.goto(origin, wait_until="networkidle")
        page.wait_for_function("!!window.ModernoProfileComponent && !document.documentElement.classList.contains('app-boot')")
        page.evaluate(session_fixture)
        page.evaluate(summary_fixture)
        summary = page.locator(".finance-overview")
        expect(summary).to_be_visible()
        all_2025 = dict(
            year=2025, kpis=["658,00 €", "232,00 €", "457,00 €", "174,00 €", "484,00 €"],
            months={1: (276, 40), 2: (30, 0), 6: (60, -10), 8: (50, 80), 12: (242, 64)},
            donut=dict(cutoff="2025-12-31", count=3, excluded=3, paid=51, pending=347),
            projects=[("PR-9001", 484), ("PR-9002", 50)],
        )
        assert_summary(summary, **all_2025)
        page.evaluate("projectChangeSpace('cm')")
        assert_summary(summary,
            year=2025, kpis=["608,00 €", "212,00 €", "427,00 €", "94,00 €", "514,00 €"],
            months={1: (276, 40), 2: (30, 0), 6: (60, -10), 12: (242, 64)},
            donut=dict(cutoff="2025-12-31", count=2, excluded=3, paid=31, pending=317),
            projects=[("PR-9001", 484)],
        )
        choose_period(summary, "year:2026")
        current = dict(
            year=2026, kpis=["300,00 €", "175,00 €", "200,00 €", "25,00 €", "275,00 €"],
            months={4: (100, 25), 11: (200, 0)},
            donut=dict(cutoff="2026-07-10", count=1, excluded=0, paid=40, pending=60),
            projects=[("PR-9001", 300)],
        )
        assert_summary(summary, **current)
        assert_cumulative_tooltip(page, summary)
        movement_chart = summary.get_by_role("region", name="Ingresos frente a gastos", exact=True)
        for label, tab in (("Ver ventas", "Ventas"), ("Ver gastos", "Gastos")):
            movement_chart.get_by_role("button", name=label, exact=True).click()
            navigation = page.get_by_role("tablist", name="Secciones de Finanzas", exact=True)
            expect(navigation.get_by_role("tab", name=tab, exact=True, selected=True)).to_be_visible()
            navigation.get_by_role("tab", name="Resumen", exact=True).click()
            assert_summary(summary, **current)
        choose_period(summary, "year:2025")
        page.evaluate("projectChangeSpace('em')")
        assert_summary(summary,
            year=2025, kpis=["50,00 €", "20,00 €", "30,00 €", "80,00 €", "-30,00 €"],
            months={8: (50, 80)},
            donut=dict(cutoff="2025-12-31", count=1, excluded=0, paid=20, pending=30),
            projects=[("PR-9002", 50)],
        )
        page.evaluate("projectChangeSpace('all')")
        assert_summary(summary, **all_2025)
        trigger = page.locator("#page-route-bar [data-finance-period-trigger]")
        trigger.click()
        dialog = page.get_by_role("dialog")
        dialog.get_by_role("tab", name="Mes", exact=True).click()
        dialog.get_by_text("2025", exact=True).locator("..").get_by_role("button", name="Ago", exact=True).click()
        dialog.get_by_role("button", name="Aplicar", exact=True).click()
        expect(trigger).to_have_text("Ago 2025")
        expect(summary.locator("[data-finance-kpi-amount]")).to_have_text(
            ["50,00 €", "0,00 €", "30,00 €", "80,00 €", "-30,00 €"]
        )
        trigger.click()
        expect(dialog.get_by_role("tab", name="Mes", exact=True, selected=True)).to_be_visible()
        dialog.get_by_role("tab", name="Trimestre").click()
        dialog.get_by_text("2025", exact=True).locator("..").get_by_role("button", name="T4", exact=True).click()
        dialog.get_by_role("button", name="Cancelar").click()
        expect(trigger).to_have_text("Ago 2025")
        language = page.locator("#page-route-bar [data-finance-period-menu]")
        language.click()
        page.get_by_role("menuitem", name="English").click()
        trigger.click()
        expect(dialog.get_by_role("tab", name="Day", exact=True)).to_be_visible()
        dialog.get_by_role("button", name="Cancel", exact=True).click()
        language.click()
        page.get_by_role("menuitem", name="Español").click()
        trigger.click()
        dialog.get_by_role("tab", name="Día", exact=True).click()
        dialog.get_by_role("tab", name="entre", exact=True).click()
        dialog.locator('td[data-day="2026-07-08"] button').click()
        expect(dialog.get_by_role("button", name="Aplicar")).to_be_disabled()
        dialog.locator('td[data-day="2026-07-10"] button').click()
        expect(dialog.get_by_role("button", name="Aplicar")).to_be_enabled()
        dialog.get_by_role("button", name="Aplicar").click()
        expect(trigger).to_have_text("08/07/2026 - 10/07/2026")
        expect(summary.locator('[data-finance-kpi="paid"] [data-finance-kpi-amount]')).to_have_text("40,00 €")
        trigger.click()
        dialog.locator('td[data-day="2026-07-10"] button').click()
        expect(dialog.get_by_role("button", name="Aplicar")).to_be_disabled()
        dialog.locator('td[data-day="2026-07-08"] button').click()
        expect(dialog.get_by_role("button", name="Aplicar")).to_be_enabled()
        expect(dialog.get_by_role("textbox")).to_have_value("08/07/2026 - 10/07/2026")
        dialog.get_by_role("button", name="Cancelar", exact=True).click()
        assert page.evaluate("summaryRecords()===originalSummaryRecords")
        assert not errors, errors
        assert not writes, writes
        browser.close()
        print("PASS: five indicators, four chart series, period and space isolation, cutoffs, and ledger navigation")
finally:
    server.terminate()
    server.wait(timeout=5)
