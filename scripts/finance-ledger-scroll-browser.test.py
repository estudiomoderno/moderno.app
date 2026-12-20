"""Ventas, Gastos and Presupuestos with a fully isolated fictitious ledger."""
import argparse
import ast
from pathlib import Path
import os
import re
import shutil
import socket
import subprocess
import time
import urllib.request

from playwright.sync_api import expect, sync_playwright


parser = argparse.ArgumentParser()
parser.add_argument("--baseline", action="store_true")
parser.add_argument("--output", type=Path)
parser.add_argument("--repo", type=Path, default=Path(__file__).resolve().parents[1])
args = parser.parse_args()
repo = args.repo.resolve()
if args.output:
    args.output.mkdir(parents=True, exist_ok=True)

tree = ast.parse((repo / "scripts/shopping-loading-browser.test.py").read_text())
session = next(ast.literal_eval(node.value) for node in tree.body if isinstance(node, ast.Assign)
               and any(isinstance(target, ast.Name) and target.id == "fixture_setup" for target in node.targets))
ledger = """() => {
    const project=state.projects[0], pid=project.id;
    state.account.currency='EUR';state.brandFilter='cm';
    const record = (n) => ({
      ref:'FC-'+n, date:n===105?'2025-01-03':'2026-03-'+String(n%28+1).padStart(2,'0'),
      due:n%2 ? '2024-01-01' : '2090-01-01', brand:'cm',projectId:pid,client:'Cliente ficticio',clientIdx:0,
      total:1000-n, sub:1000-n, lines:[],
    });
    state.invoices=Array.from({length:105},(_,i)=>record(i+1));
    state.invoices.push({...record(100),ref:'FA-100',date:'2025-02-01',total:3});
    state.invoices.push({...record(100),ref:'FC-0100',date:'2025-02-01',total:5});
    state.entries=state.invoices.map((item,i)=>({
       id:2000+i,kind:'in',brand:'cm',concept:'Factura '+item.ref,link:item.ref,pid,date:item.date,
       due:item.due.split('-').reverse().join('/'),base:item.total,amount:item.total,status:i%3===0?'cobr':'env',
    }));
    state.entries.push(...Array.from({length:105},(_,i)=>({
       id:4000+i,kind:'out',brand:'cm',concept:'Gasto ficticio '+(i+1),sup:'Proveedor ficticio',date:'2026-04-04',
       amount:1000-i,pid,status:'pend'
    })));
    state.quotes=Array.from({length:105},(_,i)=>({
       ref:'PS-'+(i+1),brand:'cm',date:'2026-04-05',client:'Cliente ficticio',clientIdx:0,
       projectId:pid,total:1000-i,status:'pend',lines:[],
    }));
    state.financeSearch='';state.fView=null;state.qView=null;state.borradores=[];
    state.accTab='in';state.accF={}; state.period={mode:'todo'};
    window.ledgerRecords=()=>JSON.stringify([state.invoices,state.entries,state.quotes]);
    window.originalLedgerRecords=ledgerRecords();
}"""

books = [
    ("sales", "facturas", "ventas", "99.443,00 €", "FC-105", "FC-1", 107),
    ("expenses", "contabilidad", "gastos", "99.540,00 €", "Gasto ficticio 1", "Gasto ficticio 105", 105),
    ("quotes", "presupuestos", "presupuestos", "99.540,00 €", "PS-105", "PS-1", 105),
]

def assert_workspace_edge(page, viewport, host, width):
    main = page.locator(".main").filter(has=host)
    edge = main.evaluate("node=>node.getBoundingClientRect().right")
    box = viewport.bounding_box()
    assert abs(box["x"] + box["width"] - edge) <= 2, (width, edge, box)
    assert main.evaluate("node=>node.scrollHeight-node.clientHeight<=2")
    card = host.locator("[data-finance-ledger]").bounding_box()
    bottom = main.evaluate("node=>node.getBoundingClientRect().bottom")
    assert abs(card["y"] + card["height"] - bottom) <= 2, (width, bottom, card)
    rightmost = host.locator('[data-slot="data-grid-table"]' if width >= 900 else '[data-finance-record]').first.bounding_box()
    assert rightmost["x"] + rightmost["width"] <= card["x"] + card["width"] + 2, (width, card, rightmost)
    if width == 1440:
        assert host.locator("tbody tr[data-row-id] td:last-child").first.evaluate(
            "node=>parseFloat(getComputedStyle(node).paddingInlineEnd)>=8"
        )
        page.mouse.move(edge - 16, box["y"] + box["height"] / 2)
        page.mouse.wheel(0, 360)
        page.wait_for_function("node=>node.scrollTop>0", arg=viewport.element_handle())
        viewport.evaluate("node=>node.scrollTop=0")


with socket.socket() as sock:
    sock.bind(("127.0.0.1", 0))
    port = sock.getsockname()[1]
origin = f"http://127.0.0.1:{port}"
server = subprocess.Popen(
    ["node", "scripts/dev-server.mjs"], cwd=repo, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    env=dict(os.environ, PORT=str(port), SUPABASE_URL="https://finance-ledger-fixture.supabase.co",
             SUPABASE_ANON_KEY="sb_publishable_offline_fixture_only_no_credentials_78"),
)

try:
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    for _ in range(100):
        try:
            with opener.open(origin, timeout=1) as response:
                assert "moderno_pruebas_finance-ledger-fixture" in response.read().decode()
            break
        except OSError:
            time.sleep(.05)
    else:
        raise AssertionError("Isolated server unavailable")

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=shutil.which("chromium"), args=["--no-sandbox"])
        for width, height in ((1440, 1000), (820, 1024), (390, 844)):
            if args.baseline and width == 390:
                continue
            page = browser.new_page(viewport={"width": width, "height": height}, locale="es-ES",
                                    reduced_motion="reduce", has_touch=width < 900)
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
            page.evaluate(session)
            page.evaluate(ledger)

            for book, view, label, amount, first, last, count in books:
                page.evaluate("(view)=>go(view)", view)
                host = page.locator(f'[data-finance-grid-book="{book}"]')
                card = host.locator(".finance-ledger")
                expect(card).to_be_visible()
                if args.output and width != 390:
                    version = "antes" if args.baseline else "despues"
                    page.screenshot(path=str(args.output / f"{label}-{version}-{width}.png"))
                if args.baseline:
                    continue
                expect(host.locator('[data-slot="data-grid-pagination"]')).to_have_count(0)
                expect(card.locator("[data-finance-filtered-total]")).to_have_text(amount)
                viewport = host.locator("[data-finance-records-viewport]" if width < 900 else '[data-slot="scroll-area-viewport"]')
                page.wait_for_function("""book=>Boolean(document.querySelector('[data-finance-grid-book='+book+']')
                    ?.shadowRoot?.querySelector('[data-finance-ledger]')?.style.getPropertyValue('--finance-ledger-height'))""", arg=book)
                if width < 900 and card.get_attribute("data-compact-ledger") is not None:
                    assert viewport.evaluate("node=>getComputedStyle(node).overflowY==='visible'&&node.scrollHeight===node.clientHeight")
                    viewport = page.locator(".main").filter(has=host)
                else:
                    assert_workspace_edge(page, viewport, host, width)
                    if width == 1440 and book == "sales":
                        page.get_by_role("button", name="Comprimir menú lateral", exact=True).click()
                        expand = page.get_by_role("button", name="Desplegar menú lateral", exact=True)
                        expect(expand).to_be_visible()
                        assert_workspace_edge(page, viewport, host, width)
                        expand.click()
                records = host.locator("[data-finance-record]" if width < 900 else 'tbody tr[data-row-id]')
                expect(records.first.get_by_text(first, exact=True)).to_be_visible()
                if book == "quotes":
                    expect(records.nth(5).get_by_text("PS-100", exact=True)).to_have_count(1)
                    expect(records.nth(6).get_by_text("PS-99", exact=True)).to_have_count(1)
                assert records.count() < count, (book, width, records.count())

                if book == "sales":
                    tiles = [card.get_by_role("region", name=name, exact=True) for name in
                             ("Importe de facturas", "Por cobrar", "Cobradas")]
                    expect(tiles[0]).to_contain_text(amount)
                    expect(tiles[1]).to_contain_text("vencidas")
                    for tile, tone in zip(tiles[1:], ("due", "paid")):
                        expect(tile.locator("[data-finance-invoice-tile-amount]")).to_have_attribute("data-tone", tone)
                    if width in (1440, 820):
                        positions = [tile.locator("[data-finance-invoice-tile-amount]").bounding_box()["y"] for tile in tiles]
                        assert max(positions) - min(positions) < 1, positions
                        assert tiles[0].locator("[data-finance-invoice-tile-amount]").evaluate(
                            "node=>node.getBoundingClientRect().height<=parseFloat(getComputedStyle(node).lineHeight)+1"
                        )
                    if width == 1440:
                        colored_amounts = [tile.locator("[data-finance-invoice-tile-amount]") for tile in tiles]
                        colors = [value.evaluate("node=>getComputedStyle(node).color") for value in colored_amounts]
                        assert set(colors) == {"rgb(74, 74, 74)"}, colors
                        paid_status = records.get_by_text("Cobrada", exact=True).first
                        overdue_status = records.get_by_text("Vencida", exact=True).first
                        expect(paid_status).to_have_css("color", "rgb(74, 74, 74)")
                        expect(paid_status).to_have_css("background-color", "rgb(245, 245, 245)")
                        assert overdue_status.evaluate("node=>getComputedStyle(node).color") != colors[0]
                        page.evaluate("document.body.classList.add('dark')")
                        expect(host).to_have_class(re.compile(r"\bdark\b"))
                        dark_colors = [value.evaluate("node=>getComputedStyle(node).color") for value in colored_amounts]
                        assert dark_colors != colors and len(set(dark_colors)) == 3, dark_colors
                        expect(paid_status).to_have_css("color", dark_colors[2])
                        page.evaluate("document.body.classList.remove('dark')")
                        assert records.locator("td:first-child > div > div:first-child").all_text_contents()[:9] == [
                            "FC-105", "FC-104", "FC-103", "FC-102", "FC-101", "FC-100", "FC-0100", "FA-100", "FC-99",
                        ]
                        page.locator("#page-route-bar").get_by_role("button", name="Filtro avanzado").click()
                        page.locator('[data-slot="filters-advanced"]').get_by_role("button", name="Seleccionar…", exact=True).click()
                        page.locator("#page-route-bar").get_by_text("Cobrada", exact=True).click()
                        page.keyboard.press("Escape")
                        page.keyboard.press("Escape")
                        expect(card.locator("[data-finance-filtered-total]")).to_have_text("33.183,00 €")
                        viewport.evaluate("el=>el.scrollTop=el.scrollHeight")
                        expect(records.last.get_by_text("FC-1", exact=True)).to_be_visible()
                        expect(card.locator("[data-finance-filtered-total]")).to_have_text("33.183,00 €")
                        page.locator("#page-route-bar").get_by_role("button", name="Restablecer", exact=True).click()
                        expect(records.first.get_by_text("FC-105", exact=True)).to_be_visible()

                if width < 900:
                    while records.count() < count:
                        previous = records.count()
                        scroll_top = viewport.evaluate("el=>{el.scrollTop=el.scrollHeight;return el.scrollTop}")
                        expect(records).to_have_count(min(previous + 24, count))
                        assert abs(viewport.evaluate("el=>el.scrollTop") - scroll_top) <= 1
                        expect(card.locator("[data-finance-filtered-total]")).to_have_text(amount)
                    assert len(set(records.evaluate_all("nodes=>nodes.map(node=>node.dataset.financeRecord)"))) == count
                else:
                    viewport.evaluate("el=>el.scrollTop=el.scrollHeight")
                expect(records.last.get_by_text(last, exact=True)).to_be_visible()
                expect(card.locator("[data-finance-filtered-total]")).to_have_text(amount)
                expect(card).to_have_css("border-top-width", "0px")
                expect(card).to_have_css("box-shadow", "none")
                advanced = page.locator("#page-route-bar").get_by_role("button", name="Filtro avanzado")
                expect(advanced).to_be_visible()
                expect(advanced).to_have_css("border-top-width", "0px")
                assert viewport.evaluate("node=>node.scrollHeight>node.clientHeight")

            assert page.evaluate("ledgerRecords()===originalLedgerRecords")
            if not args.baseline:
                page.evaluate("""() => {
                    state.invoices=state.invoices.slice(0,1);state.quotes=state.quotes.slice(0,1);
                    state.entries=state.entries.filter(entry=>!entry.link||entry.link===state.invoices[0].ref)
                        .filter((entry,i)=>i<2);
                }""")
                for book, view, *_ in books:
                    page.evaluate("(view)=>go(view)", view)
                    card = page.locator(f'[data-finance-ledger="{book}"]')
                    expect(card).to_be_visible()
                    page.wait_for_function("""book=>{
                      const host=document.querySelector('[data-finance-grid-book='+book+']');
                      const card=host?.shadowRoot?.querySelector('[data-finance-ledger]');
                      const main=host?.closest('.main');
                      if(!card?.style.getPropertyValue('--finance-ledger-height')||!main)return false;
                      const bottom=Math.min(innerHeight,main.getBoundingClientRect().bottom)-parseFloat(getComputedStyle(main).paddingBottom);
                      if(card.hasAttribute('data-compact-ledger')){
                        const records=card.querySelector('.finance-ledger-records');
                        const viewport=records.querySelector('[data-finance-records-viewport]');
                        return records.getBoundingClientRect().height>=127&&card.getBoundingClientRect().bottom>=bottom-3
                          &&getComputedStyle(viewport).overflowY==='visible';
                      }
                      return Math.abs(card.getBoundingClientRect().bottom-bottom)<=3;
                    }""", arg=book)
                    if width < 900:
                        card.get_by_role("button", name=re.compile(r"^Opciones de ")).first.click()
                        expect(page.get_by_role("menu")).to_be_visible()
                        page.keyboard.press("Escape")

            assert not writes, writes
            assert not errors, errors
            page.close()
            print(f"{width} PASS: {'baseline views' if args.baseline else 'continuous ledgers, stable full totals and bounds'}", flush=True)
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=5)
