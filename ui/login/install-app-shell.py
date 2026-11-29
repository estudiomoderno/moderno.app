"""Install the unmodified ReUI Pro block and its Base Nova primitives locally."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import json
import os
from urllib.request import Request, urlopen

vendor = Path(__file__).resolve().parent / 'vendor'
primitives = (
    'sidebar', 'sheet', 'tooltip', 'breadcrumb', 'use-mobile', 'separator',
    'skeleton', 'avatar', 'dialog', 'dropdown-menu', 'input', 'item', 'kbd', 'button',
)

def install(name):
    example = name == 'c-sidebar-1'
    block = name == 'app-shell-2'
    if block or example:
        url = f'https://reui.io/r/base-nova/{name}.json'
        headers = {'Authorization': 'Bearer ' + os.environ['REUI_LICENSE_KEY']} if block else {}
        request = Request(url, headers=headers)
    else:
        request = Request(f'https://ui.shadcn.com/r/styles/base-nova/{name}.json')
    with urlopen(request, timeout=20) as response:
        item = json.load(response)
    for entry in item['files']:
        path = Path(entry.get('target') or entry['path'])
        if '..' in path.parts or path.is_absolute():
            raise ValueError(f'Ruta no admitida en el registro de {name}')
        if block:
            root = Path('components/blocks') / name
            if not path.is_relative_to(root):
                continue
            path = Path(name) / path.relative_to(root)
        elif example:
            path = path.relative_to('components/examples')
        elif path.parent == Path('registry/base-nova/ui'):
            path = Path('components/ui') / path.name
        else:
            path = Path('hooks') / path.relative_to('registry/base-nova/hooks')
        target = vendor / path
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(entry['content'].encode('utf8'))

if __name__ == '__main__':
    with ThreadPoolExecutor(max_workers=8) as pool:
        list(pool.map(install, ('c-sidebar-1', 'app-shell-2', *primitives)))
