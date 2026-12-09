import {build} from 'esbuild';
import {createHash} from 'node:crypto';
import {cp,mkdir,readFile,readdir,rm,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import path from 'node:path';

const dir=fileURLToPath(new URL('.',import.meta.url));
const parent=path.resolve(dir,'..'),repo=path.resolve(parent,'../..');
const output=path.join(repo,'app/brand/project-notes');
const licensed=path.join(parent,'licensed/project-notes');
const vendor=path.join(parent,'vendor/reui');
const notices=path.join(dir,'vendor');
const library=path.join(parent,'node_modules/@excalidraw/excalidraw');
await mkdir(output,{recursive:true});
const aliases={
 '@/app/(create)/components/icon-placeholder':path.join(licensed,'icons.tsx'),
 '@/registry/base-nova/hooks/use-mobile':path.join(licensed,'sidebar/use-mobile.ts'),
 '@/components/ui/sidebar':path.join(licensed,'sidebar/sidebar.tsx'),
};
for(const name of (await readdir(vendor)).filter(name=>name.endsWith('.tsx'))){
 const key=name.slice(0,-4),file=path.join(vendor,name);
 for(const prefix of ['@/components/ui/','@/components/reui/','@/registry/base-nova/ui/','@/registry/bases/base/ui/'])if(key!=='sidebar')aliases[prefix+key]=file;
}
aliases['@/components/ui/empty']=path.join(vendor,'empty-nova.tsx');
aliases['@/components/ui/toggle']=path.join(vendor,'toggle-nova.tsx');
aliases['@/registry/bases/base/ui/toggle']=path.join(vendor,'toggle-nova.tsx');
const localFonts={name:'excalidraw-local-fonts',setup(builder){
 builder.onLoad({filter:/[/\\]excalidraw[/\\]dist[/\\]prod[/\\].+\.js$/},async args=>{
  const contents=await readFile(args.path,'utf8');
  const fallback='`https://esm.sh/${M.PKG_NAME?`${M.PKG_NAME}@${M.PKG_VERSION}`:"@excalidraw/excalidraw"}/dist/prod/`';
  if(!contents.includes(fallback))return;
  return {contents:contents.replace(fallback,'new URL("/brand/project-notes/assets/",location.origin).href'),loader:'js'};
 });
}};
const compiled=await build({entryPoints:{index:path.join(dir,'index.tsx')},outdir:output,bundle:true,write:false,
 format:'esm',splitting:true,minify:true,chunkNames:'chunks/[name]-[hash]',assetNames:'assets/[name]-[hash]',
 jsx:'automatic',target:['es2022'],metafile:true,legalComments:'linked',conditions:['production'],alias:aliases,plugins:[localFonts],
 define:{'process.env.NODE_ENV':'"production"'},loader:{'.woff2':'file','.woff':'file','.png':'file','.svg':'file'},
 banner:{js:'/*! Moderno.app. Original ReUI Sidebar 3, Rich Text Editor 1 and Whiteboard 1. Licensed end product. https://reui.io/legal/license */'},});
for(const folder of ['chunks','assets'])await rm(path.join(output,folder),{recursive:true,force:true});
for(const file of compiled.outputFiles){await mkdir(path.dirname(file.path),{recursive:true});await writeFile(file.path,file.contents);}
// Reuse Moderno's OFL-licensed Liberation Sans 2.1.5 for Excalidraw's fallback.
await cp(path.join(library,'dist/prod/fonts'),path.join(output,'assets/fonts'),{recursive:true,
 filter:source=>path.basename(source)!=='LiberationSans-Regular.woff2'});
await cp(path.join(notices,'LiberationSans-Regular.woff2'),path.join(output,'assets/fonts/Liberation/LiberationSans-Regular.woff2'));
const modules=Object.keys(compiled.metafile.inputs).flatMap(name=>{
 const index=name.lastIndexOf('node_modules/');if(index<0)return [];
 const base=name.slice(0,index+'node_modules/'.length),rest=name.slice(base.length).split('/');
 return [path.resolve(base,...rest.slice(0,rest[0][0]==='@'?2:1))];
});
const licenses=[];
for(const folder of [...new Set(modules)].sort()){
 const meta=JSON.parse(await readFile(path.join(folder,'package.json'),'utf8'));
 const files=(await readdir(folder)).filter(name=>/^licen[cs]e(?:[.-]|$)/i.test(name));
 const label=meta.name+' '+meta.version+' · '+(meta.license||'Ver licencia del paquete');
 const terms=await Promise.all(files.map(name=>readFile(path.join(folder,name),'utf8')));
 if(!terms.length){
  if(meta.name==='@excalidraw/excalidraw')terms.push('Ver el aviso Excalidraw y Excalifont.');
  else if(meta.name.startsWith('@radix-ui/'))terms.push('Ver el aviso Radix UI.');
  else if(meta.name==='react-remove-scroll-bar')terms.push('Ver el aviso React Remove Scroll Bar.');
  else if(['@headless-tree/core','@headless-tree/react'].includes(meta.name)&&meta.version==='1.8.1')terms.push(await readFile(path.join(vendor,'LICENSE-Headless-Tree.txt'),'utf8'));
  else if(meta.name==='fastdom')terms.push((await readFile(path.join(folder,'README.md'),'utf8')).split('## License').at(-1).trim());
  else throw Error('Falta el aviso de licencia de '+meta.name);
 }
 licenses.push(label+'\n'+terms.join('\n'));
}
const fontNotices={Assistant:'Assistant',Cascadia:'Cascadia Code', 'Comic-Shanns':'Comic Shanns',Excalidraw:'Excalidraw y Excalifont',
 Lilita:'Lilita One',Nunito:'Nunito',Radix:'Radix UI','React-Remove-Scroll-Bar':'React Remove Scroll Bar',Virgil:'Virgil',Xiaolai:'Xiaolai'};
for(const [file,title] of Object.entries(fontNotices))licenses.push(title+'\n'+await readFile(path.join(notices,'LICENSE-'+file+'.txt'),'utf8'));
licenses.push('Liberation Sans 2.1.5\n'+await readFile(path.join(repo,'app/brand/document-pdf/LICENSE-Liberation.txt'),'utf8'));
await writeFile(path.join(output,'LICENSES.txt'),licenses.map(notice=>notice.split(/\r?\n/).map(line=>line.trimEnd()).join('\n').trimEnd()).join('\n\n--------------------\n\n')+'\n');
const css=spawnSync(process.execPath,[path.join(parent,'node_modules/@tailwindcss/cli/dist/index.mjs'),'-i',path.join(dir,'style.css'),'-o',path.join(output,'style.css'),'--minify'],{cwd:parent,encoding:'utf8'});
if(css.status!==0)throw Error(css.stderr||css.stdout);
const style=path.join(output,'style.css');
await writeFile(style,(await readFile(style,'utf8')).replaceAll(':host(.dark)',':root.dark').replaceAll(':host',':root'));
const checks={};
for(const file of (await readdir(output,{recursive:true,withFileTypes:true})).filter(file=>file.isFile()).sort((a,b)=>a.parentPath.localeCompare(b.parentPath)||a.name.localeCompare(b.name))){
 const absolute=path.join(file.parentPath,file.name),relative=path.relative(output,absolute);
 checks[relative]=createHash('sha256').update(await readFile(absolute)).digest('hex');
}
await writeFile(path.join(dir,'build-manifest.json'),JSON.stringify(checks,null,2)+'\n');
