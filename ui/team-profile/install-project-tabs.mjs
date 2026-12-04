import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';

const license = process.env.REUI_LICENSE_KEY;
if (!license) throw Error('La compilación necesita la licencia ReUI del entorno.');
const origin = 'https://reui.io';
let url = new URL('/r/base-nova/app-shell-31.json', origin);
const options = { headers: { Authorization: 'Bearer ' + license }, redirect: 'manual' };
let response = await fetch(url, options);
for (let redirects = 0; [301, 302, 303, 307, 308].includes(response.status) && redirects < 4; redirects++) {
  url = new URL(response.headers.get('location'), url);
  if (url.origin !== origin) throw Error('Redirección inesperada del registro ReUI.');
  response = await fetch(url, options);
}
if (!response.ok) throw Error('Registro ReUI app-shell-31: HTTP ' + response.status);
const block = await response.json();
if (block.name !== 'app-shell-31') throw Error('El registro no devolvió app-shell-31.');

function original(path, expectedHash) {
  const source = block.files?.find(file => file.path === path)?.content;
  if (!source || createHash('sha256').update(source).digest('hex') !== expectedHash) {
    throw Error('Cambió la fuente de ReUI ' + path + '. Revisa la adaptación antes de compilar.');
  }
  return source;
}

const panel = original('workspace-panel.tsx', 'f35b2751011283a15d1a508b751edbf4a871f6c728a4566caf55633498727c21');
const tokens = original('shell-tokens.ts', 'c3fd13dea23634c0af09eab5dcfe14e6a57d501249e498981b9dde4849c8b687');
const geometry = panel.slice(panel.indexOf('const EAR ='), panel.indexOf('function StackedTabs'))
  .replace(/const SEAMS = (\[[^\n]+\])/, [
    'const originalSeams = $1',
    'const step = originalSeams[2] - originalSeams[1]',
    'const SEAMS = Array.from({ length: count }, (_, index) =>',
    '  originalSeams[index] ?? round(originalSeams[2] + step * (index - 2)))',
  ].join('\n'))
  .replace('SEAMS[2] + RUN', 'SEAMS[count - 1] + RUN');
const classes = [...panel.matchAll(/className="([^"]+)"/g)].map(match => match[1]);
const originalClass = prefix => classes.find(value => value.startsWith(prefix));
const fullTrack = value => value.replace('w-[calc(100%-var(--radius)-12px)]', 'w-full')
  .replace(' lg:w-[723.681px]', '').replace(' lg:w-fit', '');
const styles = {
  stacked: fullTrack(originalClass('pointer-events-none absolute top-0 left-0')),
  raised: fullTrack(originalClass('absolute top-0 left-0 h-[')),
  shadow: originalClass('absolute inset-0 text-(') + ' pointer-events-none',
  list: fullTrack(originalClass('relative h-9!')),
  tab: originalClass('group/tab h-full!').replace('w-[calc(var(--tab-f)*100%)]', 'w-full').replace(' lg:w-(--tab-w)', ''),
  label: originalClass('rounded-full px-2 py-0.5 group-focus-visible/tab:'),
};

// Keep the original SVG curves, tints, typography and states. Only repeat
// the last interval for additional projects and put widths on the scroll track.
const output = [
  '// ReUI Pro App Shell 31 · licensed Moderno.app end product.',
  tokens.slice(0, tokens.indexOf('// The glass leans lighter')),
  'export const folderTabStyles = ' + JSON.stringify(styles, null, 2),
  'export function folderTrack(count: number, activeIndex: number) {',
  geometry,
  'return { width: TRACK, widths: TAB_WIDTHS, raised: RAISED_TABS[activeIndex],',
  '  stacked: SEAMS.map((_, index) => index).filter(index => index !== activeIndex).reverse().map(index => ({',
  '    index, path: tabCard(index, index === activeIndex - 1), tint: TAB_TINTS[Math.min(index, TAB_TINTS.length - 1)],',
  '  })) }',
  '}',
].join('\n');

const folder = new URL('./licensed/', import.meta.url);
await mkdir(folder, { recursive: true, mode: 0o700 });
await writeFile(new URL('project-folder-track.ts', folder), output, { mode: 0o600 });
