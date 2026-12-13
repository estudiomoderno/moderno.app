import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';

const license = process.env.REUI_LICENSE_KEY;
if (!license || /[\r\n"\\]/.test(license)) throw Error('Se necesita la licencia de ReUI Pro del entorno');

const resources = {
  'settings-13': {
    'integrations-gallery.tsx': 'fa501d5ca6c651e39d001996cae5ac93000533f7e425256969f0a77947ee0ef9',
  },
  'c-tabs-7': {
    'c-tabs-7.tsx': '0f79aa8c13378c53c19b58047f33e9988361236fb35d91109750f3385669660f',
  },
  'c-badge-4': {
    'c-badge-4.tsx': 'a40b66348705bb9e2ef96fb80ee316d5ca1ddb700df721dd88a1e19ada1456aa',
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
    media: 2, logo: 3, description: 5, footer: 6,
    root: 7, heading: 9, title: 10, subtitle: 11,
  }),
  tabs: layout('c-tabs-7.tsx', { trigger: 2 }),
  connected: sources['c-badge-4.tsx'].match(/<Badge variant="([^"]+)"/)?.[1],
  input: layout('c-input-group-4.tsx', { wrapper: 0 }),
};
await writeFile(new URL('../integrations-layouts.ts', folder),
  '// ReUI Base Nova, licensed end product. https://reui.io/legal/license\n' +
  'export const layouts = ' + JSON.stringify(layouts, null, 2) + ' as const;\n', { mode: 0o600 });
