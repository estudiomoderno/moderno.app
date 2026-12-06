import {build} from 'esbuild';
import {createHash} from 'node:crypto';
import {readFile,readdir,rm,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import path from 'node:path';

const dir=fileURLToPath(new URL('.',import.meta.url));
const parent=path.resolve(dir,'..'),repo=path.resolve(parent,'../..');
const output=path.join(repo,'app/brand/project-drive');
const licensed=path.join(parent,'licensed/project-drive');
const vendor=path.join(parent,'vendor/reui');
const aliases={
  '@/app/(create)/components/icon-placeholder':path.join(licensed,'icons.tsx'),
  '@/hooks/use-file-upload':path.join(licensed,'use-file-upload.ts'),
  '@/registry-reui/bases/base/reui':vendor,
  '@/components/reui/data-grid':path.join(vendor,'data-grid'),
};
for(const name of (await readdir(vendor)).filter(name=>name.endsWith('.tsx'))){
  const key=name.slice(0,-4),file=path.join(vendor,name);
  for(const prefix of ['@/components/ui/','@/components/reui/','@/registry/bases/base/ui/'])aliases[prefix+key]=file;
}
for(const pair of [['empty','empty-nova'],['toggle','toggle-nova']]){
  for(const prefix of ['@/components/ui/','@/registry/bases/base/ui/'])aliases[prefix+pair[0]]=path.join(vendor,pair[1]+'.tsx');
}
await rm(path.join(output,'chunks'),{recursive:true,force:true});
await build({entryPoints:{index:path.join(dir,'index.tsx')},outdir:output,bundle:true,format:'esm',splitting:true,
  chunkNames:'chunks/[name]-[hash]',minify:true,target:['es2022'],jsx:'automatic',legalComments:'linked',alias:aliases,
  banner:{js:'/*! Moderno.app. Original ReUI Pro Solution Files 1. Licensed end product. https://reui.io/legal/license */'},
  define:{'process.env.NODE_ENV':'"production"'}});
const css=spawnSync(process.execPath,[path.join(parent,'node_modules/@tailwindcss/cli/dist/index.mjs'),'-i',path.join(dir,'style.css'),'-o',path.join(output,'style.css'),'--minify'],{cwd:parent,encoding:'utf8'});
if(css.status!==0)throw Error(css.stderr||css.stdout);
const cssFile=path.join(output,'style.css');
await writeFile(cssFile,(await readFile(cssFile,'utf8')).replaceAll(':host(.dark)',':root.dark').replaceAll(':host',':root'));
const checks={};
for(const file of (await readdir(output,{recursive:true,withFileTypes:true})).filter(file=>file.isFile()).sort((a,b)=>a.parentPath.localeCompare(b.parentPath)||a.name.localeCompare(b.name))){
  const absolute=path.join(file.parentPath,file.name);
  checks[path.relative(output,absolute)]=createHash('sha256').update(await readFile(absolute)).digest('hex');
}
await writeFile(path.join(dir,'build-manifest.json'),JSON.stringify(checks,null,2)+'\n');
