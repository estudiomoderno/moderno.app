import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import postcss from 'postcss';
import { adapt, sourceHashes } from './app-shell-adapt.mjs';
import { writeWorkspaceSources } from './workspace-adapt.mjs';

const cwd = fileURLToPath(new URL('.', import.meta.url));
const output = (asset) => new URL('../../app/' + asset, import.meta.url);
const workspace = process.argv.includes('--workspace');
const temp = await mkdtemp(new URL('.app-shell-', import.meta.url));
const asset = workspace ? 'reui-workspace' : 'reui-app-shell';
const patterns = workspace ? 'kanban-board-6, event-calendar-1, ai-chat-1' : 'app-shell-2';
const license = '/*! Moderno.app · ReUI Pro ' + patterns + ', licensed end product. https://reui.io/legal/license */';
const vendor = (name) => resolve(cwd, 'vendor/components/ui', name + '.tsx');

try {
  if (workspace) await writeWorkspaceSources(temp, cwd);
  else {
    for (const name of Object.keys(sourceHashes)) {
      const dir = name.startsWith('c-') ? 'vendor/' : 'vendor/app-shell-2/components/';
      const original = await readFile(new URL(dir + name + '.tsx', import.meta.url), 'utf8');
      await writeFile(temp + '/' + name + '.tsx', adapt(name, original));
    }
  }
  const bundle = await build({
    absWorkingDir: cwd,
    entryPoints: [workspace ? 'workspace-entry.tsx' : 'app-shell-entry.tsx'],
    bundle: true,
    nodePaths: [resolve(cwd, 'node_modules')],
    minify: true,
    metafile: true,
    outfile: fileURLToPath(output(asset + '.js')),
    banner: { js: license },
    jsx: 'automatic',
    legalComments: 'eof',
    alias: {
      'lucide-react': resolve(cwd, 'node_modules/lucide-react'),
      '@/app-shell-source': temp,
      '@/moderno-workspace': './app-shell-workspace.tsx',
      '@/moderno-project-search': './project-search-dialog.tsx',
      '@/moderno-screens': './workspace-entry.tsx',
      '@/components/ui': './vendor/components/ui',
      '@/components/reui': './vendor/components/reui',
      '@/registry/base-nova/blocks': './vendor/components/blocks',
      '@/lib/utils': './vendor/lib/utils.ts',
      '@/hooks': './vendor/hooks',
      '@/registry/base-nova/ui': './vendor/components/ui',
      '@/registry/base-nova/hooks': './vendor/hooks',
      '@/app/(create)/components/icon-placeholder': workspace ? temp + '/icons.tsx' : './app-shell-icons.tsx',
    },
    plugins: [{
      name: 'workspace-popup-container',
      setup({ onLoad, onResolve, resolve: resolveImport }) {
        // The shared Frame belongs to the shell's runtime even when both UI packages are installed.
        onResolve({ filter: /^(cn|react(?:\/jsx(?:-dev)?-runtime)?)$/ }, args => {
          if (!args.importer.endsWith('/team-profile/vendor/reui/frame.tsx')) return;
          return resolveImport(args.path, { resolveDir: cwd, kind: args.kind });
        });
        if (workspace) onLoad({ filter: /\/components\/reui\/kanban\.tsx$/ }, async ({ path }) => {
          const source = await readFile(path,'utf8');
          return {
            contents: source.replace('    document.body\n', '    document.getElementById("moderno-workspace-popups") ?? document.body\n'),
            loader: 'tsx', resolveDir: dirname(path),
          };
        });
        onLoad({ filter: /\/(alert-dialog|sheet|dialog|dropdown-menu|tooltip|popover|select|combobox|sidebar)\.tsx$/ }, async ({ path }) => {
          if (path !== vendor(path.split('/').pop().replace(/\.tsx$/, ''))) return;
          const source = await readFile(path,'utf8');
          const container = workspace ? 'moderno-workspace-popups' : 'moderno-shell-popups';
          const contents = path === vendor('sidebar')
            ? source.replace('<SheetTitle>Sidebar</SheetTitle>', '<SheetTitle>Navegación</SheetTitle>')
              .replace('Displays the mobile sidebar.', 'Abre una sección o un proyecto del estudio.')
            : source.replace(/<(\w+Primitive\.Portal)(?=[\s>])/g,
              '<$1 container={document.getElementById("' + container + '")}');
          return { contents, loader: 'tsx', resolveDir: dirname(path) };
        });
      },
    }],
  });

  const loginTheme = await readFile(new URL('theme.css', import.meta.url), 'utf8');
  const sharedTheme = await readFile(new URL('../team-profile/vendor/reui/theme.css', import.meta.url), 'utf8');
  const light = loginTheme.slice(loginTheme.indexOf('@theme inline'),loginTheme.indexOf('@layer base')).trim();
  const themeClass = workspace ? '.reui-workspace-ui' : '.reui-shell-ui';
  const dark = sharedTheme.slice(sharedTheme.indexOf(':host(.dark)'),sharedTheme.indexOf('}',sharedTheme.indexOf(':host(.dark)'))+1)
    .replace(':host(.dark)', 'body.dark ' + themeClass);
  const primitiveSources = Object.keys(bundle.metafile.inputs)
    .filter(path => path.startsWith('vendor/components/ui/') || workspace && path.startsWith('vendor/components/reui/'))
    .sort().map(path => `@source "../${path}";`).join('\n');
  const css = `@import "tailwindcss" source(none);
@import "tw-animate-css";
@import "shadcn/tailwind.css";
@source ".";
@source "../${workspace ? 'workspace-entry.tsx' : 'app-shell-workspace.tsx'}";
${workspace ? '' : '@source "../office-breadcrumb.tsx";\n@source "../project-search-dialog.tsx";\n@source "../../team-profile/vendor/reui/frame.tsx";\n@custom-variant style-nova (&:where(.style-nova *));'}
${primitiveSources}
@custom-variant dark (&:where(body.dark, body.dark *));
${light}
${dark}
@layer base {
  * { @apply border-border outline-ring/50; }
  :root { font-family: var(--moderno-font-sans); font-size: var(--moderno-font-size); }
}
`;
  await writeFile(temp + '/input.css',css);
  execFileSync(process.execPath, ['node_modules/@tailwindcss/cli/dist/index.mjs','-i',temp+'/input.css','-o',temp+'/output.css','--minify'],{cwd});
  const stylesheet = postcss.parse(await readFile(temp+'/output.css','utf8'));
  stylesheet.append(postcss.parse(await readFile(new URL('reui-palette.css', import.meta.url), 'utf8')));
  const scope = postcss.atRule({ name:'scope', params:workspace ? '( .reui-workspace-ui )' :
    '(.reui-shell-ui) to ([data-reui-workspace] > .main, [data-reui-app-actions] > *, [data-reui-project-actions] > *)' });
  // Do not inherit Live app variables such as --card or --radius from the template.
  const tokens = new Set([...light.matchAll(/^    (--[a-z0-9-]+):/gm)].map(match=>match[1]));
  for (const token of ['--font-sans','--text-sm','--text-sm--line-height']) tokens.delete(token);
  const rename = (value) => value.replace(/--[a-z][a-z0-9-]*/g,token=>tokens.has(token)?'--shell-'+token.slice(2):token);
  stylesheet.walkDecls(decl=>{decl.prop=rename(decl.prop);decl.value=rename(decl.value);});
  stylesheet.walkAtRules('layer',rule=>{if(rule.nodes)rule.replaceWith(...rule.nodes);else rule.remove();});
  stylesheet.walkRules(rule=>{
    if(rule.parent.type==='atrule'&&/keyframes$/.test(rule.parent.name))return;
    rule.selectors=rule.selectors.map(selector=>[':root',':host','html'].includes(selector)?':scope':
      selector==='body.dark '+themeClass?':scope:where(body.dark *)':selector);
  });
  for (const node of [...stylesheet.nodes]) {
    if (node.type==='atrule' && (node.name==='property'||/keyframes$/.test(node.name)||node.name==='supports'&&node.toString().includes('--tw-animation-delay:')))continue;
    scope.append(node);
  }
  stylesheet.append(scope);
  await writeFile(output('brand/'+asset+'.css'),license+'\n'+stylesheet.toString()+'\n');
} finally {
  await rm(temp,{recursive:true,force:true});
}
