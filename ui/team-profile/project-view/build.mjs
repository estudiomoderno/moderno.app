import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const dir = fileURLToPath(new URL('.', import.meta.url));
const profile = path.resolve(dir, '..');
const vendor = path.join(profile, 'vendor/reui');
const out = path.resolve(dir, '../../../app/brand/vista-proyecto');
const styles = await readFile(path.join(vendor, 'theme.css'), 'utf8');
await writeFile(path.join(dir, 'theme.generated.css'), styles.replaceAll(':host(.dark)', ':root.dark').replaceAll(':host', ':root'));
const aliases = Object.fromEntries(['button','button-group','checkbox','input','label','separator','skeleton','spinner','switch','select','tooltip','popover','dropdown-menu','scroll-area','textarea','badge'].map(name =>
  ['@/registry/bases/base/ui/' + name,path.join(vendor,name+'.tsx')]));
Object.assign(aliases, {
  '@/app/(create)/components/icon-placeholder': path.join(profile,'icon-placeholder.tsx'),
  '@/registry-reui/bases/base/reui': vendor,
  '@/registry/base-nova/ui/toggle': path.join(dir,'toggle.tsx'),
  '@/registry/base-nova/ui/separator': path.join(vendor,'separator.tsx'),
});
await build({
  entryPoints: [path.join(dir, 'index.tsx')],
  outfile: path.join(out, 'index.js'),
  bundle: true, minify: true, format: 'esm', jsx: 'automatic', target: ['es2022'],
  legalComments: 'linked',
  define: {'process.env.NODE_ENV':'"production"'},
  alias: aliases,
  banner: {js:'/*! Moderno.app · ReUI Pro licensed end product. https://reui.io/legal/license */'},
});
const css = spawnSync(process.execPath, [path.join(profile, 'node_modules/@tailwindcss/cli/dist/index.mjs'),
  '-i', path.join(dir, 'style.css'), '-o', path.join(out, 'style.css'), '--minify'], { cwd: dir, encoding: 'utf8' });
if (css.status !== 0) throw Error(css.stderr || css.stdout);
