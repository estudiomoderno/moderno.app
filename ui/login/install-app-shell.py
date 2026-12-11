"""Install the unmodified ReUI Pro block and its Base Nova primitives locally."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import json
import os
import sys
from urllib.request import Request, urlopen

vendor = Path(__file__).resolve().parent / 'vendor'
primitives = (
    'sidebar', 'sheet', 'tooltip', 'breadcrumb', 'use-mobile', 'separator',
    'skeleton', 'avatar', 'dialog', 'dropdown-menu', 'input', 'item', 'kbd', 'button',
)

workspace_blocks = ('kanban-board-6', 'event-calendar-1', 'ai-chat-1')
blocks = ('app-shell-2', *workspace_blocks, 'onboarding-7', 'ai-chat-13')

def install(reference):
    name = reference.removeprefix('@reui/')
    example = name in ('c-sidebar-1', 'c-sidebar-2', 'c-input-group-4')
    block = name in blocks
    licensed = reference.startswith('@reui/')
    if licensed or example:
        url = f'https://reui.io/r/base-nova/{name}.json'
        headers = {'Authorization': 'Bearer ' + os.environ['REUI_LICENSE_KEY']} if licensed else {}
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
            if path.is_relative_to(root):
                path = Path(name) / path.relative_to(root)
            elif name != 'ai-chat-1' or not path.is_relative_to('components/ui/svgs'):
                continue
        elif licensed:
            if not path.is_relative_to('components/reui'):
                raise ValueError(f'Ruta ReUI inesperada para {name}')
        elif example:
            path = path.relative_to('components/examples')
        elif path.parent == Path('registry/base-nova/ui'):
            path = Path('components/ui') / path.name
        else:
            path = Path('hooks') / path.relative_to('registry/base-nova/hooks')
        target = vendor / path
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(entry['content'].encode('utf8'))
    return item.get('registryDependencies') or []

if __name__ == '__main__':
    pending = {'c-sidebar-1', 'c-sidebar-2', 'c-input-group-4', '@reui/app-shell-2', *primitives}
    if '--workspace' in sys.argv:
        pending.update('@reui/' + block for block in workspace_blocks)
    if '--onboarding' in sys.argv:
        pending = {'@reui/onboarding-7'}
    if '--secretary-corner' in sys.argv:
        pending = {'@reui/ai-chat-13'}
    visited = set()
    with ThreadPoolExecutor(max_workers=8) as pool:
        while pending:
            visited.update(pending)
            dependencies = list(pool.map(install, sorted(pending)))
            pending = {dep for batch in dependencies for dep in batch} - visited
