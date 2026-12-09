"""Offline regression for compact accounting controls and configured currencies."""
from pathlib import Path
import re
from playwright.sync_api import sync_playwright

repo = Path(__file__).resolve().parents[1]
source = (repo / 'app/index.html').read_text()
style = source[source.index('<style>')+7:source.index('</style>')]
start = source.index('function stSelect(')
selector_source = source[start:source.index('function setEntryStatus(', start)]
start = re.search(r'const CURR\s*=', source).start()
currency_source = source[start:source.index('function wsVisible(', start)]
selector_setup = """
window.state={account:{currency:'GBP'},entries:[{id:21,kind:'in',status:'cobr'}]};
window.calls=[];window.setEntryStatus=(...args)=>calls.push(args);
const ST_LABEL={pend:'Pendiente',env:'Factura enviada',cobr:'Cobrado'};
"""
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox'])
    for width in [1280, 390]:
        page = browser.new_page(viewport={'width': width, 'height': 850})
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.route('**/*', lambda request: request.abort())
        page.set_content('<meta name="viewport" content="width=device-width"><style>'+style+'</style><div class="account-row-status"></div>')
        for path in re.findall(r'<link[^>]+href="(/[^"?]+\.css)', source):
            file = repo / 'app' / path.lstrip('/')
            if file.exists():
                page.add_style_tag(path=str(file))
        page.add_script_tag(content=selector_setup + currency_source + selector_source)
        currency_function = re.search(r'^function projectCurrencySymbol\(\).*$', (repo / 'app/project-ui.js').read_text(), re.M)
        page.add_script_tag(content=currency_function.group())
        page.evaluate("document.querySelector('.account-row-status').innerHTML=stSelect(21)")
        selector = page.locator('select.finance-status')
        assert selector.bounding_box()['height'] <= 34
        assert selector.input_value() == 'cobr'
        selector.select_option('pend')
        assert page.evaluate('calls.pop()') == [21, 'pend']
        for currency, symbol in [('GBP','£'),('USD','$'),('EUR','€')]:
            assert page.evaluate('(currency)=>{state.account.currency=currency;return projectCurrencySymbol()}', currency) == symbol
        assert not errors, errors
        print(width, 'PASS: control contable compacto y moneda del estudio')
        page.close()
    browser.close()
