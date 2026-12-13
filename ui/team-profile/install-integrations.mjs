import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';

const license = process.env.REUI_LICENSE_KEY;
if (!license || /[\r\n"\\]/.test(license)) throw Error('Se necesita la licencia de ReUI Pro del entorno');

const resources = {
  'settings-13': {
    'integrations-gallery.tsx': 'fa501d5ca6c651e39d001996cae5ac93000533f7e425256969f0a77947ee0ef9',
  },
  'settings-4': {
    'app-connections.tsx': 'b6ff4d462f1aca8140476b716f2ab64e0a008f087d6c5213ceb40288d58ab099',
    'connection-row.tsx': '09dfd5fa5d5d82f9265e904ae00033889f5e68d552178cbee7e1bad015353c7e',
    'connection-section-panel.tsx': '95a81a037554e4c17d80ebf3e3a69f56695742a03c0a45c3687a6bbd72fdb1c5',
    'connection-status.tsx': '07d4f0578cb90a1d2723f90f88f42b33b6fd1517161f07e0627a29a00f4f4d87',
    'connection-actions-menu.tsx': 'bdf7b45829d4c818945758c0a18370b6061aae53bd63bee1593ccf1488e7ae55',
  },
  'c-input-group-4': {
    'c-input-group-4.tsx': 'd4e7736061664c9c48d0f125793d91a84ad627ce34e8dd8fb32776b1bfb9efcf',
  },
};

const folder = new URL('./licensed/integrations-source/', import.meta.url);
await mkdir(folder, { recursive: true, mode: 0o700 });
const sources = {};
for (const [resource, hashes] of Object.entries(resources)) {
  const block = JSON.parse(execFileSync('curl', [
    '--config', '-', '--location', '--proto-redir', '=https', '--fail', '--silent', '--show-error',
    '--max-time', '30', 'https://reui.io/r/base-nova/' + resource + '.json',
  ], { input: 'header = "Authorization: Bearer ' + license + '"\n', encoding: 'utf8' }));
  if (block.name !== resource) throw Error('El registro no devolvió ' + resource);
  for (const [name, hash] of Object.entries(hashes)) {
    const source = block.files?.find(file => file.path === name)?.content;
    if (!source || createHash('sha256').update(source).digest('hex') !== hash) {
      throw Error('Cambió el original de ' + resource + ': ' + name);
    }
    sources[name] = source;
    await writeFile(new URL(name, folder), source, { mode: 0o600 });
  }
}

function layout(name, positions) {
  const classes = Array.from(sources[name].matchAll(/className="([^"]+)"/g), match => match[1]);
  return Object.fromEntries(Object.entries(positions).map(([key, index]) => [key, classes[index]]));
}
const layouts = {
  gallery: layout('integrations-gallery.tsx', {
    panel: 0, top: 1, media: 2, logo: 3, description: 5, footer: 6,
    root: 7, header: 8, heading: 9, title: 10, subtitle: 11, grid: 12,
  }),
  list: layout('app-connections.tsx', { root: 0, header: 1, heading: 2, action: 3, actionLabel: 4, actionIcon: 5 }),
  row: layout('connection-row.tsx', { root: 0, media: 1, icon: 2, actions: 3 }),
  group: layout('connection-section-panel.tsx', { root: 0, title: 1, description: 2 }),
  input: layout('c-input-group-4.tsx', { wrapper: 0 }),
};
await writeFile(new URL('../integrations-layouts.ts', folder),
  '// ReUI Base Nova, licensed end product. https://reui.io/legal/license\n' +
  'export const layouts = ' + JSON.stringify(layouts, null, 2) + ' as const;\n', { mode: 0o600 });
