import { build } from 'esbuild';
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import path from 'node:path';

const dir = fileURLToPath(new URL('.', import.meta.url));
const parent = path.dirname(dir.slice(0, -1));
const output = path.resolve(dir, '../../../app/brand/office-documents');
await mkdir(output, { recursive: true });
const alias = Object.fromEntries(['button', 'input', 'textarea', 'label', 'separator'].map(name =>
  ['@/registry/bases/base/ui/' + name, path.join(parent, 'vendor/reui', name + '.tsx')]));
alias['@/app/(create)/components/icon-placeholder'] = path.join(parent, 'icon-placeholder.tsx');
const built = await build({
  entryPoints: { index: path.join(dir, 'index.tsx') }, outdir: output, bundle: true, minify: true, write: false,
  format: 'esm', splitting: true, jsx: 'automatic', target: ['es2022'], metafile: true,
  legalComments: 'linked', chunkNames: 'chunks/[name]-[hash]', define: { 'process.env.NODE_ENV': '"production"' },
  alias,
  logLevel: 'warning',
});
const chunkDir = path.join(output, 'chunks');
await rm(chunkDir, { recursive: true, force: true });
await mkdir(chunkDir, { recursive: true });
await Promise.all(built.outputFiles.map(file => writeFile(file.path, file.contents)));
const packages = new Set(Object.keys(built.metafile.inputs).map(name => name.match(/(?:^|\/)node_modules\/((?:@[^/]+\/)?[^/]+)/)?.[1]).filter(Boolean));
const licenses = [];
for (const name of [...packages].sort()) {
  const folder = path.join(parent, 'node_modules', name);
  const manifest = JSON.parse(await readFile(path.join(folder, 'package.json'), 'utf8'));
  const files = (await readdir(folder)).filter(file => /^licen[cs]e(?:\.|$)/i.test(file));
  for (const file of files) licenses.push(name + ' ' + manifest.version + '\n' + await readFile(path.join(folder, file), 'utf8'));
  if (!files.length) licenses.push(name + ' ' + manifest.version + ' · ' + (manifest.license || 'Ver licencia del paquete'));
}
await writeFile(path.join(output, 'LICENSES.txt'), licenses.join('\n\n--------------------\n\n'));
const cli = spawnSync(process.execPath, [path.join(parent, 'node_modules/@tailwindcss/cli/dist/index.mjs'),
  '-i', path.join(dir, 'style.css'), '-o', path.join(output, 'style.css'), '--minify'], { cwd: parent, encoding: 'utf8' });
if (cli.status !== 0) throw Error(cli.stderr || cli.stdout);
