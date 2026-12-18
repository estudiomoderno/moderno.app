import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import postcss from 'postcss';
import { writeOnboardingSources } from './onboarding-adapt.mjs';

const cwd = fileURLToPath(new URL('.', import.meta.url));
const output = (asset) => new URL('../../app/' + asset, import.meta.url);
const temporary = await mkdtemp(new URL('.onboarding-', import.meta.url));
const license = '/*! Moderno.app · ReUI Pro onboarding-7, licensed end product. https://reui.io/legal/license */';

try {
  await writeOnboardingSources(temporary, cwd);
  const bundle = await build({
    absWorkingDir: cwd,
    entryPoints: ['onboarding-entry.tsx'],
    outfile: fileURLToPath(output('reui-onboarding.js')),
    bundle: true,
    format: 'esm',
    jsx: 'automatic',
    minify: true,
    metafile: true,
    legalComments: 'eof',
    banner: { js: license },
    alias: {
      '@/onboarding': temporary,
      '@/components/ui': './vendor/components/ui',
      '@/registry/base-nova/ui': './vendor/components/ui',
      '@/components/reui': './vendor/components/reui',
      '@/lib/utils': './vendor/lib/utils.ts',
      '@/app/(create)/components/icon-placeholder': './onboarding-icons.tsx',
    },
    plugins: [{
      name: 'onboarding-popups',
      setup({ onLoad }) {
        onLoad({ filter: /\/components\/ui\/(select|combobox)\.tsx$/ }, async ({ path }) => ({
          contents: (await readFile(path, 'utf8')).replace(
            /<(\w+Primitive\.Portal)(?=[\s>])/g,
            '<$1 container={document.getElementById("studio-onboarding")?.shadowRoot?.getElementById("moderno-onboarding-popups")}',
          ),
          loader: 'tsx',
          resolveDir: dirname(path),
        }));
      },
    }],
  });

  const theme = await readFile(new URL('theme.css', import.meta.url), 'utf8');
  const primitives = Object.keys(bundle.metafile.inputs)
    .filter(path => /^vendor\/components\/(ui|reui)\//.test(path))
    .sort().map(path => `@source "../${path}";`).join('\n');
  await writeFile(temporary + '/input.css', `@import "tailwindcss" source(none);
@import "tw-animate-css";
@import "shadcn/tailwind.css";
@source ".";
${primitives}
${theme.slice(theme.indexOf('@custom-variant dark'))}
:host {
  display: block;
  color-scheme: light;
  font: 400 var(--moderno-font-size)/1.5 var(--moderno-font-sans);
  background: var(--background);
  color: var(--foreground);
}
:host(#studio-onboarding) {
  position: fixed;
  inset: 0;
  z-index: 120;
  overflow-y: auto;
  overscroll-behavior: contain;
}
:host([hidden]) { display: none; }
`);
  execFileSync(process.execPath, ['node_modules/@tailwindcss/cli/dist/index.mjs', '-i', temporary + '/input.css', '-o', temporary + '/output.css', '--minify'], { cwd });
  const stylesheet = postcss.parse(await readFile(temporary + '/output.css', 'utf8'));
  stylesheet.append(postcss.parse(await readFile(new URL('reui-palette.css', import.meta.url), 'utf8')));
  // Tailwind's HTML variables and property defaults belong to the shadow host.
  stylesheet.walkRules(rule => {
    rule.selectors = rule.selectors.map(selector => [':root', 'html', 'body'].includes(selector) ? ':host' : selector);
  });
  await writeFile(output('brand/reui-onboarding.css'), license + '\n' + stylesheet.toString() + '\n');
} finally {
  await rm(temporary, { recursive: true, force: true });
}
