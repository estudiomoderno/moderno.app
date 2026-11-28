// Build after installing the Base Nova sidebar and its peer primitives in vendor/.
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { parseHTML } from 'linkedom';
import postcss from 'postcss';

const cwd = fileURLToPath(new URL('.', import.meta.url));
const output = (asset) => new URL('../../app/' + asset, import.meta.url);
const temp = await mkdtemp(new URL('.app-shell-', import.meta.url));
const license = '/*! Moderno.app · ReUI app-shell-21, licensed end product. https://reui.io/legal/license */\n';

try {
  await build({
    absWorkingDir: cwd,
    entryPoints: ['app-shell-render.tsx'],
    bundle: true,
    outfile: temp + '/render.cjs',
    platform: 'node',
    packages: 'external',
    alias: {
      '@/registry/base-nova/ui': './vendor/components/ui',
      '@/registry/base-nova/hooks': './vendor/hooks',
      '@/app/(create)/components/icon-placeholder': './app-shell-icons.tsx',
    },
  });
  const markup = execFileSync(process.execPath, [temp + '/render.cjs'], {encoding:'utf8'});
  const {document} = parseHTML(markup);
  const parts = Object.fromEntries([...document.querySelectorAll('[data-shell-part]')].map(part => {
    const node = part.firstElementChild;
    return [part.dataset.shellPart, {
      attributes: Object.fromEntries([...node.attributes].map(attr => [attr.name, attr.value])),
      ...(node.innerHTML ? {content: node.innerHTML} : {}),
    }];
  }));
  await writeFile(output('reui-app-shell.js'), license + 'window.ModernoReuiShell = ' + JSON.stringify(parts, null, 2) + ';\n');

  const theme = await readFile(new URL('theme.css', import.meta.url), 'utf8');
  const inlineTheme = theme.slice(theme.indexOf('@theme inline'), theme.indexOf('@layer base')).trim();
  const css = `@import "tailwindcss/theme.css" layer(theme);
@import "tailwindcss/utilities.css" layer(utilities) source(none);
@source "./render.html";
@custom-variant dark (&:where(body.dark, body.dark *));
${inlineTheme}`;
  await writeFile(temp + '/render.html', markup);
  await writeFile(temp + '/input.css', css);
  execFileSync(process.execPath, ['node_modules/@tailwindcss/cli/dist/index.mjs','-i',temp+'/input.css','-o',temp+'/output.css','--minify'], {cwd});
  const stylesheet = postcss.parse(await readFile(temp+'/output.css','utf8'));
  stylesheet.walkAtRules('layer', rule => {if(rule.nodes)rule.replaceWith(...rule.nodes);else rule.remove();});
  stylesheet.walkRules(rule => {
    if (rule.parent.type === 'atrule' && /keyframes$/.test(rule.parent.name)) return;
    rule.selectors = rule.selectors.flatMap(selector => (
      selector === ':root' || selector === ':host'
        ? ['.reui-app-shell']
        : ['.reui-app-shell :is('+selector+')','.reui-app-shell:is('+selector+')']
    ));
  });
  await writeFile(output('brand/reui-app-shell.css'), license + stylesheet.toString() + '\n');
} finally {
  await rm(temp,{recursive:true,force:true});
}
