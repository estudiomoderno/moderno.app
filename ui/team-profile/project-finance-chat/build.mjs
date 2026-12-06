import {build} from 'esbuild';
import {createHash} from 'node:crypto';
import {copyFile,mkdir,readFile,readdir,rm,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import path from 'node:path';

const dir=fileURLToPath(new URL('.',import.meta.url));
const parent=path.resolve(dir,'..'),repo=path.resolve(parent,'../..');
const output=path.join(repo,'app/brand/project-finance-chat');
const licensed=path.join(parent,'licensed/project-finance-chat');
const vendor=path.join(parent,'vendor/reui');
const aliases={
  '@/app/(create)/components/icon-placeholder':path.join(dir,'icons.tsx'),
  '@/registry-reui/bases/base/reui':vendor,
  '@/components/reui/data-grid':path.join(vendor,'data-grid'),
};
for(const name of (await readdir(vendor)).filter(name=>name.endsWith('.tsx'))){
  const key=name.slice(0,-4),file=path.join(vendor,name);
  for(const prefix of ['@/components/ui/','@/components/reui/','@/registry/bases/base/ui/','@/registry/base-nova/ui/'])aliases[prefix+key]=file;
}
for(const pair of [['empty','empty-nova'],['toggle','toggle-nova']]){
  for(const prefix of ['@/components/ui/','@/registry/bases/base/ui/','@/registry/base-nova/ui/'])aliases[prefix+pair[0]]=path.join(vendor,pair[1]+'.tsx');
}
for(const name of ['message','bubble','message-scroller','attachment','chart'])aliases['@/components/ui/'+name]=path.join(licensed,name+'.tsx');
await copyFile(path.join(dir,'data.tsx'),path.join(licensed,'data.tsx'));
await mkdir(output,{recursive:true});
await copyFile(path.join(dir,'frame.html'),path.join(output,'frame.html'));
await rm(path.join(output,'chunks'),{recursive:true,force:true});
const bundle=await build({metafile:true,entryPoints:{index:path.join(dir,'index.tsx')},outdir:output,bundle:true,format:'esm',splitting:true,
  chunkNames:'chunks/[name]-[hash]',minify:true,target:['es2022'],jsx:'automatic',legalComments:'linked',alias:aliases,
  banner:{js:'/*! Moderno.app. Original ReUI Pro Dashboard 8 and ReUI chat components. Licensed end product. https://reui.io/legal/license */'},
  define:{'process.env.NODE_ENV':'"production"'}});
const css=spawnSync(process.execPath,[path.join(parent,'node_modules/@tailwindcss/cli/dist/index.mjs'),'-i',path.join(dir,'style.css'),'-o',path.join(output,'style.css'),'--minify'],{cwd:parent,encoding:'utf8'});
if(css.status!==0)throw Error(css.stderr||css.stdout);
const cssFile=path.join(output,'style.css');
await writeFile(cssFile,(await readFile(cssFile,'utf8')).replaceAll(':host(.dark)',':root.dark').replaceAll(':host',':root'));
const packages=new Set(Object.keys(bundle.metafile.inputs).flatMap(name=>
  name.match(/(?:^|\/)node_modules\/((?:@[^/]+\/)?[^/]+)/)?.[1] || []));
const sharedLicenses=await readFile(path.join(repo,'app/brand/reui/THIRD-PARTY-LICENSES.txt'),'utf8');
const licenses=[];
for(const name of [...packages].sort()){
  const folder=path.join(parent,'node_modules',name);
  const pkg=JSON.parse(await readFile(path.join(folder,'package.json'),'utf8'));
  if(sharedLicenses.startsWith(name+' '+pkg.version+'\n')||sharedLicenses.includes('\n'+name+' '+pkg.version+'\n'))continue;
  const files=(await readdir(folder)).filter(file=>/^licen[cs]e(?:\.|$)/i.test(file));
  if(!files.length)throw Error('Falta licencia de '+name);
  for(const file of files)licenses.push(name+' '+pkg.version+' · '+pkg.license+'\n'+await readFile(path.join(folder,file),'utf8'));
}
await writeFile(path.join(output,'THIRD-PARTY-LICENSES.txt'),licenses.join('\n\n--------------------\n\n'));
const checks={};
for(const file of (await readdir(output,{recursive:true,withFileTypes:true})).filter(file=>file.isFile()).sort((a,b)=>a.parentPath.localeCompare(b.parentPath)||a.name.localeCompare(b.name))){
  const absolute=path.join(file.parentPath,file.name);
  checks[path.relative(output,absolute)]=createHash('sha256').update(await readFile(absolute)).digest('hex');
}
await writeFile(path.join(dir,'build-manifest.json'),JSON.stringify(checks,null,2)+'\n');
