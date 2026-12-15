import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';

const license = process.env.REUI_LICENSE_KEY;
if (!license) throw Error('Se necesita la licencia ReUI Pro del entorno.');
const origin = 'https://reui.io';

async function registry(name, headers) {
  let url = new URL('/r/base-nova/' + name + '.json', origin);
  let response;
  for (let attempt = 0; attempt < 4; attempt++) {
    response = await fetch(url, {headers, redirect: 'manual'});
    if (![301, 302, 307, 308].includes(response.status)) break;
    url = new URL(response.headers.get('location'), url);
    if (url.origin !== origin) throw Error('Redirección inesperada del registro ReUI.');
  }
  if (!response?.ok) throw Error(`Registro ReUI ${name}: HTTP ${response?.status}`);
  const block = await response.json();
  if (block.name !== name) throw Error('El registro no devolvió ' + name);
  return block;
}

function original(block, path, digest) {
  const code = block.files?.find(file => file.path === path)?.content;
  if (!code || createHash('sha256').update(code).digest('hex') !== digest) {
    throw Error(`Cambió el original de ${block.name}: ${path}`);
  }
  return code;
}

function through(source, start, end) {
  const from = source.indexOf(start);
  const to = source.indexOf(end, from + start.length);
  if (from < 0 || to < 0) throw Error('Cambió la composición original de Agenda: ' + start);
  return source.slice(from, to + end.length);
}

const [contacts, remoteScroll] = await Promise.all([
  registry('data-grid-base-2', {Authorization: 'Bearer ' + license}),
  registry('c-data-grid-28'),
]);
const view = original(contacts, 'data-grid-view.tsx', '0eb69afe9ac56c12216790c95933fd644588734152fbc31889f047dbfb1cb7f7');
const toolbar = original(contacts, 'grid-toolbar.tsx', '3d40ed0a2591aeb505436ab9f9868b9b448fb080d924dc1ac453378194d02135');
const remote = original(remoteScroll, 'c-data-grid-28.tsx', '7edd683a5dcfe46f71b65ccd7feafaa5b2fde701400e3e5c6c482b8b2930ec66');
const descriptionOpen = '                <FrameDescription className="flex h-4 min-w-0 items-center gap-2 text-xs tabular-nums">';
const descriptionClose = '                </FrameDescription>';
const toolbarClass = toolbar.match(/<div className="(flex flex-wrap items-center gap-2 px-\(--frame-panel-header-px\) py-\(--frame-panel-header-py\) max-sm:gap-1\.5)"/)?.[1];
if (!toolbarClass) throw Error('Cambió la barra de herramientas de Agenda.');

const frame = [
  through(view, '          <Frame dense', descriptionOpen)
    .replace('className="w-full"', 'data-agenda-contact-frame className="h-full min-h-0 w-full"')
    .replace('className="flex-row', 'className="shrink-0 flex-row')
    .replace('<FrameTitle>Contacts</FrameTitle>', '<FrameTitle role="heading" aria-level={1}>Agenda</FrameTitle>'),
  '                  {description}',
  through(view, descriptionClose, '<div className="flex shrink-0 items-center gap-2 max-sm:gap-1.5">'),
  '                {actions}',
  through(view, '              </div>\n            </FrameHeader>', '<FramePanel className="p-0">')
    .replace('className="p-0"', 'data-agenda-contact-panel className="flex min-h-0 flex-1 flex-col p-0"'),
  '              {children}',
  '            </FramePanel>',
  '          </Frame>',
].join('\n');

const infiniteScroll = through(remote, '          <DataGridScrollArea key={resetVersion}', '</DataGridScrollArea>')
  .replace('className="h-[480px]"', 'orientation="both" className="h-full"')
  .replace('estimateSize={57}', 'estimateSize={estimateSize}')
  .replace('isFetchingMore={isFetching}', 'fetchMoreOffset={6}');

const folder = new URL('./licensed/agenda-grid/', import.meta.url);
await mkdir(folder, {recursive: true, mode: 0o700});
await writeFile(new URL('layout.tsx', folder), `// Base Nova · ReUI Pro data-grid-base-2 and ReUI c-data-grid-28.
import type { ReactNode } from "react"
import { Frame, FrameDescription, FrameHeader, FramePanel, FrameTitle } from "../../vendor/reui/frame"
import { DataGridScrollArea } from "../../vendor/reui/data-grid/data-grid-scroll-area"
import { DataGridTableVirtual } from "../../vendor/reui/data-grid/data-grid-table-virtual"

export const agendaToolbarClass = ${JSON.stringify(toolbarClass.replace('flex flex-wrap', 'flex shrink-0 flex-wrap'))}

export function AgendaContactFrame({description,actions,children}: {
  description: ReactNode; actions: ReactNode; children: ReactNode
}) {
  return (
${frame}
  )
}

export function AgendaInfiniteScroll({resetVersion,estimateSize,fetchMore,hasMore}: {
  resetVersion: number; estimateSize: number; fetchMore: () => void; hasMore: boolean
}) {
  return (
${infiniteScroll}
  )
}
`, {mode: 0o600});
console.log('Recursos originales de Agenda instalados en Base Nova.');
