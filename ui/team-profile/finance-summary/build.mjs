import { build } from 'esbuild';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const dir = fileURLToPath(new URL('.', import.meta.url));
const profile = path.resolve(dir, '..');
const out = path.resolve(dir, '../../../app/brand/finance-summary');
const requireProfile = createRequire(path.join(profile, 'package.json'));
const requireSummary = createRequire(path.join(dir, 'package.json'));
await mkdir(out, { recursive: true });
const result = await build({
  entryPoints: [path.join(dir, 'index.tsx')], outfile: path.join(out, 'charts.js'), absWorkingDir: dir,
  bundle: true, minify: true, metafile: true, format: 'esm', jsx: 'automatic', target: ['es2022'],
  define: { 'process.env.NODE_ENV': '"production"' }, legalComments: 'linked',
  alias: {
    react: path.dirname(requireProfile.resolve('react/package.json')),
    'react-dom': path.dirname(requireProfile.resolve('react-dom/package.json')),
    recharts: path.dirname(requireSummary.resolve('recharts/package.json')),
    '@/app/(create)/components/icon-placeholder': path.join(profile, 'icon-placeholder.tsx'),
    '@/registry/bases/base/ui/button': path.join(profile, 'vendor/reui/button.tsx'),
    '@/registry/bases/base/ui/separator': path.join(profile, 'vendor/reui/separator.tsx'),
  },
  banner: { js: '/*! ReUI Pro Dashboard 7 and Cashflow Trend (licensed), ReUI and shadcn/ui (MIT). Dependency licenses: /brand/finance-summary/LICENSES.txt. */' },
});
const packageDirectories = new Set();
for (const name of Object.keys(result.metafile.inputs)) {
  const match = /^(.*node_modules\/((?:@[^/]+\/)?[^/]+))\//.exec(name);
  if (match) packageDirectories.add(path.resolve(dir, match[1]));
}
const licenses = ['ReUI MIT: /brand/reui/LICENSE-ReUI.txt', 'shadcn/ui\n' + await readFile(path.join(dir, 'LICENSE-Shadcn.txt'), 'utf8')];
const packages = await Promise.all([...packageDirectories].map(async folder => ({
  folder, pkg: JSON.parse(await readFile(path.join(folder, 'package.json'), 'utf8')),
})));
packages.sort((a, b) => a.pkg.name.localeCompare(b.pkg.name, 'en') || a.pkg.version.localeCompare(b.pkg.version, 'en'));
for (const { folder, pkg } of packages) {
  const names = (await readdir(folder)).filter(name => /^licen[cs]e(?:\.|$)/i.test(name));
  if (!names.length) licenses.push(`${pkg.name} ${pkg.version} · ${pkg.license || 'Ver licencia del paquete'}`);
  for (const name of names) licenses.push(`${pkg.name} ${pkg.version}\n${await readFile(path.join(folder, name), 'utf8')}`);
}
await writeFile(path.join(out, 'LICENSES.txt'), licenses.join('\n\n--------------------\n\n').replace(/\r\n/g, '\n'));
const css = spawnSync(process.execPath, [path.join(profile, 'node_modules/@tailwindcss/cli/dist/index.mjs'),
  '-i', path.join(dir, 'style.css'), '-o', path.join(out, 'style.css'), '--minify'], { cwd: dir, encoding: 'utf8' });
if (css.status !== 0) throw Error(css.stderr || css.stdout);
