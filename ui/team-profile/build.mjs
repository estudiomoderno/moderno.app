import {build} from 'esbuild';
import {readFile,writeFile,copyFile,mkdir,readdir,cp} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import path from 'node:path';
const dir=fileURLToPath(new URL('.',import.meta.url)),repo=path.resolve(dir,'../..'),out=path.join(repo,'app/brand/reui');
await mkdir(out,{recursive:true});
const aliases={};
for(const name of ['button','button-group','calendar','checkbox','context-menu','input','label','skeleton','spinner','switch','tabs','scroll-area','separator','textarea'])aliases['@/registry/bases/base/ui/'+name]=path.join(dir,'vendor/reui/'+name+'.tsx');
aliases['@/registry/bases/base/ui/toggle']=path.join(dir,'vendor/reui/toggle-nova.tsx');
for(const name of ['dropdown-menu','popover','select','tooltip'])aliases['@/registry/bases/base/ui/'+name]=path.join(dir,'calendar-ui/'+name+'.tsx');
aliases['@/registry-reui/bases/base/reui']=path.join(dir,'vendor/reui');
aliases['@/app/(create)/components/icon-placeholder']=path.join(dir,'icon-placeholder.tsx');
const calendarResult=await build({entryPoints:[path.join(dir,'calendar-index.tsx')],outfile:path.join(repo,'app/calendar-component.js'),bundle:true,minify:true,metafile:true,format:'iife',globalName:'ModernoCalendarComponent',jsx:'automatic',target:['es2022'],define:{'process.env.NODE_ENV':'"production"'},legalComments:'linked',alias:aliases,banner:{js:'/*! ReUI MIT: /brand/reui/LICENSE-ReUI.txt. Dependency licenses: /brand/reui/THIRD-PARTY-LICENSES.txt. */'}});
const result=await build({entryPoints:[path.join(dir,'index.tsx')],outfile:path.join(repo,'app/profile-component.js'),bundle:true,minify:true,metafile:true,format:'iife',globalName:'ModernoProfileComponent',jsx:'automatic',target:['es2022'],define:{'process.env.NODE_ENV':'"production"'},legalComments:'linked',banner:{js:'/*! ReUI MIT: /brand/reui/LICENSE-ReUI.txt. Dependency licenses: /brand/reui/THIRD-PARTY-LICENSES.txt. */\n/*! Moderno.app · ReUI Pro App Shell 16, App Shell 31, Card 21, Dialog 9 and Kanban Board 6, licensed end product. https://reui.io/legal/license */'},alias:aliases});
const ganttResult=await build({entryPoints:[path.join(dir,'project-work-gantt.tsx')],outfile:path.join(repo,'app/project-work-gantt.js'),bundle:true,minify:true,metafile:true,format:'esm',jsx:'automatic',target:['es2022'],define:{'process.env.NODE_ENV':'"production"'},legalComments:'linked',banner:{js:'/*! ReUI MIT: /brand/reui/LICENSE-ReUI.txt. Dependency licenses: /brand/reui/THIRD-PARTY-LICENSES.txt. */\n/*! Moderno.app · ReUI Pro Gantt 1 and Data Grid Grouping 7, licensed end product. https://reui.io/legal/license */'},alias:aliases});
const pdfOut=path.join(repo,"app/brand/document-pdf");
await mkdir(pdfOut,{recursive:true});
const pdfjs=path.join(dir,"node_modules/pdfjs-dist");
for(const asset of ["pdf","pdf.worker"])await copyFile(path.join(pdfjs,"legacy/build",asset+".min.mjs"),path.join(pdfOut,asset+".js"));
await copyFile(path.join(pdfjs,"LICENSE"),path.join(pdfOut,"LICENSE-PDFjs.txt"));
for(const folder of ["cmaps","iccs","standard_fonts","wasm"]){
  await cp(path.join(pdfjs,folder),path.join(pdfOut,folder),{
    recursive:true,filter:file=>path.basename(file)!=="quickjs-eval.wasm"
  });
}
const writer=await build({entryPoints:[path.join(dir,"document-pdf-writer.js")],outfile:path.join(pdfOut,"writer.js"),bundle:true,minify:true,metafile:true,format:"esm",target:["es2022"],legalComments:"linked"});
const cadOutput=path.join(repo,"app/brand/cad/dwg-preview-worker.js");
const cad=await build({entryPoints:[path.join(dir,"dwg-preview-worker.js")],outfile:cadOutput,bundle:true,minify:true,metafile:true,format:"iife",target:["es2022"],legalComments:"linked",banner:{js:"/*! DWG reader MIT: /brand/reui/THIRD-PARTY-LICENSES.txt */"}});
const packages=new Set(Object.keys({...result.metafile.inputs,...calendarResult.metafile.inputs,...ganttResult.metafile.inputs,...writer.metafile.inputs,...cad.metafile.inputs}).map(name=>name.match(/(?:^|\/)node_modules\/((?:@[^/]+\/)?[^/]+)/)?.[1]).filter(Boolean));
const licenses=[];
for(const name of [...packages].sort()){
 const folder=path.join(dir,'node_modules',name),meta=JSON.parse(await readFile(path.join(folder,'package.json'),'utf8'));
 const files=(await readdir(folder)).filter(file=>/^licen[cs]e(?:\.|$)/i.test(file)).map(file=>path.join(folder,file));
 // npm omits the repository's MIT licence from these two locked packages.
 if(!files.length&&['@headless-tree/core','@headless-tree/react'].includes(name)&&meta.version==='1.8.1'){
  files.push(path.join(dir,'vendor/reui/LICENSE-Headless-Tree.txt'));
 }
 // The locked Embla packages share the upstream v8.6.0 MIT license omitted by npm.
 if(!files.length&&['embla-carousel','embla-carousel-react','embla-carousel-reactive-utils'].includes(name)&&meta.version==='8.6.0'){
  files.push(path.join(dir,'vendor/reui/LICENSE-Embla.txt'));
 }
 if(!files.length&&name==='@pdf-lib/fontkit')continue;
 if(!files.length)throw Error('Falta licencia de '+name);
 for(const file of files)licenses.push(name+' '+meta.version+'\n'+await readFile(file,'utf8'));
}
await writeFile(path.join(out,'THIRD-PARTY-LICENSES.txt'),licenses.join('\n\n--------------------\n\n'));
const css=spawnSync(process.execPath,[path.join(dir,'node_modules/@tailwindcss/cli/dist/index.mjs'),'-i',path.join(dir,'component.css'),'-o',path.join(out,'team-profile.css'),'--minify'],{cwd:dir,encoding:'utf8'});if(css.status!==0)throw Error(css.stderr||css.stdout);
await copyFile(path.join(dir,'node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2'),path.join(out,'inter-latin-wght-normal.woff2'));
await copyFile(path.join(dir,'node_modules/@fontsource-variable/inter/LICENSE'),path.join(out,'LICENSE-Inter.txt'));
// CSS property registrations must be document-wide for Shadow DOM. No global
// selectors: these are the original Tailwind initial values, not app styles.
const properties=(await readFile(path.join(out,'team-profile.css'),'utf8')).match(/@property\s+[^{}]+\{[^{}]*\}/g)||[];
await writeFile(path.join(out,'font.css'),'@font-face{font-family:"Moderno ReUI Inter";font-style:normal;font-weight:100 900;font-display:swap;src:url("/brand/reui/inter-latin-wght-normal.woff2") format("woff2")}\n'+properties.join('\n')+'\n');
const sources=[];async function walk(folder){for(const item of await readdir(folder,{withFileTypes:true})){if(['node_modules','licensed','documents','project-notes','project-drive','project-finance-chat','build-manifest.json'].includes(item.name))continue;const file=path.join(folder,item.name);if(item.isDirectory())await walk(file);else sources.push(path.relative(repo,file));}}await walk(dir);
const outputs=['app/calendar-component.js','app/calendar-component.js.LEGAL.txt','app/profile-component.js','app/profile-component.js.LEGAL.txt','app/brand/reui/team-profile.css','app/brand/reui/inter-latin-wght-normal.woff2','app/brand/reui/font.css','app/brand/reui/LICENSE-ReUI.txt','app/brand/reui/LICENSE-Inter.txt','app/brand/reui/THIRD-PARTY-LICENSES.txt'];
outputs.push('app/project-work-gantt.js','app/project-work-gantt.js.LEGAL.txt',path.relative(repo,cadOutput),'app/dwg-preview.js','app/brand/planos/stack-light.svg','app/brand/planos/cards-three-light.svg','app/brand/planos/check-square-offset-light.svg','app/brand/planos/LICENSE-Phosphor.txt');
for(const file of await readdir(pdfOut,{recursive:true,withFileTypes:true})){
  if(file.isFile())outputs.push(path.relative(repo,path.join(file.parentPath,file.name)));
}
const manifest={};for(const name of [...sources.sort(),...outputs])manifest[name]=createHash('sha256').update(await readFile(path.join(repo,name))).digest('hex');
await writeFile(path.join(dir,'build-manifest.json'),JSON.stringify(manifest,null,2)+'\n');
console.log('Componente original compilado; JS, CSS, fuente y manifiesto locales.');
