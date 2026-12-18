import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import postcss from 'postcss';
import * as lucide from 'lucide-react';
import { writeCornerSources } from './secretary-corner-adapt.mjs';

const cwd=fileURLToPath(new URL('.',import.meta.url));
const output=asset=>new URL('../../app/'+asset,import.meta.url);
const temp=await mkdtemp(new URL('.secretary-corner-',import.meta.url));
const license='/*! Moderno.app · ReUI Pro ai-chat-13, licensed end product. https://reui.io/legal/license */';
try {
  await writeCornerSources(temp,cwd);
  const componentPaths=await readdir(temp);
  const sources=await Promise.all([
    ...componentPaths.map(file=>readFile(join(temp,file),'utf8')),
    ...['alert-dialog','button','dropdown-menu','popover','tabs','tooltip','input-group','spinner','attachment'].map(file=>
      readFile(join(cwd,'vendor/components/ui',file+'.tsx'),'utf8')),
    readFile(join(cwd,'vendor/components/reui/code-block/code-block.tsx'),'utf8'),
  ]);
  const names=[...new Set(sources.flatMap(source=>[...source.matchAll(/lucide="(\w+)"/g)].map(match=>match[1])))].sort();
  for(const name of names)if(!lucide[name])throw Error('Icono ReUI no disponible: '+name);
  await writeFile(join(temp,'local-icons.tsx'), `import { ${names.join(', ')} } from 'lucide-react';
const icons = { ${names.join(', ')} };
export function IconPlaceholder({lucide,tabler,hugeicons,phosphor,remixicon,...props}) {
  const Icon=icons[lucide];
  return Icon ? <Icon {...props}/> : null;
}
`);
  const bundle=await build({
    absWorkingDir:cwd,
    entryPoints:['secretary-corner-entry.tsx'],
    outfile:fileURLToPath(output('reui-secretario-corner.js')),
    bundle:true,
    format:'esm',
    jsx:'automatic',
    minify:true,
    metafile:true,
    legalComments:'eof',
    banner:{js:license},
    alias:{
      '@/secretary-corner-entry':'./secretary-corner-entry.tsx',
      '@/secretary-corner-source':temp,
      '@/components/ui':'./vendor/components/ui',
      '@/components/reui':'./vendor/components/reui',
      '@/registry/base-nova/ui':'./vendor/components/ui',
      '@/lib/utils':'./vendor/lib/utils.ts',
      '@/app/(create)/components/icon-placeholder':join(temp,'local-icons.tsx'),
    },
    plugins:[{
      name:'secretary-corner-portals',
      setup({onLoad}){
        onLoad({filter:/\/components\/ui\/(alert-dialog|dropdown-menu|popover|tooltip)\.tsx$/},async ({path})=>({
          contents:(await readFile(path,'utf8')).replace(/<(\w+Primitive\.Portal)(?=[\s>])/g,
            '<$1 container={document.getElementById("moderno-secretario-corner")?.shadowRoot?.getElementById("secretario-corner-portals")}'),
          loader:'tsx',resolveDir:dirname(path),
        }));
      },
    }],
  });
  const loginTheme=await readFile(new URL('theme.css',import.meta.url),'utf8');
  const light=loginTheme.slice(loginTheme.indexOf('@theme inline'),loginTheme.indexOf('@layer base'));
  const profileTheme=await readFile(new URL('../team-profile/vendor/reui/theme.css',import.meta.url),'utf8');
  const from=profileTheme.indexOf(':host(.dark)');
  const dark=profileTheme.slice(from,profileTheme.indexOf('}',from)+1);
  const primitives=Object.keys(bundle.metafile.inputs).filter(path=>path.startsWith('vendor/components/'))
    .sort().map(path=>`@source "../${path}";`).join('\n');
  await writeFile(temp+'/input.css',`@import "tailwindcss" source(none);
@import "tw-animate-css";
@import "shadcn/tailwind.css";
@source ".";
${primitives}
@custom-variant dark (&:where(:host(.dark) *));
${light}
${dark}
@layer base { * { @apply border-border outline-ring/50; } }
:host {
  position: fixed;
  inset: 0;
  z-index: 151;
  pointer-events: none;
  color: var(--foreground);
  font: 400 var(--moderno-font-size)/1.5 var(--moderno-font-sans);
  color-scheme: light;
}
:host(.dark) { color-scheme: dark; }
:host([hidden]) { display: none; }
[aria-haspopup="dialog"], [role="dialog"], [data-size="minimized"], [data-slot*="content"], [data-slot*="positioner"] { pointer-events: auto; }
:host, :host(.dark) {
  --background: var(--moderno-surface);
  --foreground: var(--moderno-text);
  --card: var(--moderno-surface);
  --card-foreground: var(--moderno-text);
  --popover: var(--moderno-surface);
  --popover-foreground: var(--moderno-text);
  --primary: var(--moderno-action);
  --primary-foreground: var(--moderno-action-text);
  --secondary: var(--moderno-field);
  --secondary-foreground: var(--moderno-text);
  --muted: var(--moderno-field);
  --muted-foreground: var(--moderno-muted);
  --accent: var(--moderno-hover);
  --accent-foreground: var(--moderno-text);
  --border: var(--moderno-line);
  --input: var(--moderno-control-border);
  --ring: var(--moderno-action);
  --destructive: var(--moderno-danger-text);
}
[data-slot="button"].fixed[aria-haspopup="dialog"] {
  background-color: var(--moderno-secretary);
  color: var(--moderno-secretary-text);
}
[data-slot="button"].fixed[aria-haspopup="dialog"]:hover {
  background-color: color-mix(in srgb, var(--moderno-secretary) 88%, black);
}
[data-slot="button"].fixed[aria-haspopup="dialog"]:focus-visible {
  outline: 2px solid var(--moderno-action);
  outline-offset: 2px;
  box-shadow: none;
}
`);
  execFileSync(process.execPath,['node_modules/@tailwindcss/cli/dist/index.mjs','-i',temp+'/input.css','-o',temp+'/output.css','--minify'],{cwd});
  const stylesheet=postcss.parse(await readFile(temp+'/output.css','utf8'));
  stylesheet.walkRules(rule=>{
    rule.selectors=rule.selectors.map(selector=>[':root','html','body'].includes(selector)?':host':selector);
  });
  await writeFile(output('brand/reui-secretario-corner.css'),license+'\n'+stylesheet.toString()+'\n');
} finally {await rm(temp,{recursive:true,force:true});}
