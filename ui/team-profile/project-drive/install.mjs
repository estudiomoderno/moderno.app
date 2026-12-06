import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {adapt} from './adapt.mjs';

const key=process.env.REUI_LICENSE_KEY;
if(!key)throw Error('La compilación necesita la licencia ReUI del entorno.');
const origin='https://reui.io';
async function registry(name,licensed=false){
 let source=new URL('/r/base-nova/'+name+'.json',origin);
 for(let redirects=0;redirects<5;redirects++){
  const response=await fetch(source,{headers:licensed?{Authorization:'Bearer '+key}:{},redirect:'manual'});
  if([301,302,303,307,308].includes(response.status)){
   source=new URL(response.headers.get('location'),source);
   if(source.origin!==origin)throw Error('Redirección inesperada del registro ReUI.');
  }else if(response.ok)return response.json();
  else throw Error(name+' · HTTP '+response.status);
 }
 throw Error('Demasiadas redirecciones en '+name);
}
const [item,hookItem]=await Promise.all([registry('solution-files-1',true),registry('use-file-upload')]);
const pinned=JSON.parse(await readFile(new URL('sources.json',import.meta.url)));
if(item.name!=='solution-files-1'||item.files?.length!==Object.keys(pinned).length||
 item.files.some(file=>pinned[file.path]!==createHash('sha256').update(file.content).digest('hex')))throw Error('Cambió el código original de Solution Files 1.');
const target=new URL('../licensed/project-drive/',import.meta.url);
await mkdir(target,{recursive:true});
const hook=JSON.parse(await readFile(new URL('hook-source.json',import.meta.url)));
const hookFile=hookItem.files?.[0];
if(hookItem.name!==hook.name||hookFile?.path!==hook.file||createHash('sha256').update(hookFile.content).digest('hex')!==hook.sha256)throw Error('Cambió el código original de Use File Upload.');
await writeFile(new URL(hookFile.path,target),hookFile.content,{mode:0o600});
const icons=new Set();
for(const file of item.files){
 const name=file.path.split('/').at(-1);
 const code=adapt(name,file.content);
 for(const match of code.matchAll(/lucide="([A-Za-z0-9]+Icon)"/g))icons.add(match[1]);
 await writeFile(new URL(name,target),code,{mode:0o600});
}
const names=[...icons].sort();
await writeFile(new URL('icons.tsx',target),`import { ${names.join(', ')} } from "lucide-react"
import type { ComponentProps } from "react"
const icons={${names.join(', ')}}
export function IconPlaceholder({lucide,tabler,hugeicons,phosphor,remixicon,...props}:ComponentProps<typeof FolderIcon>&{lucide:string;tabler?:string;hugeicons?:string;phosphor?:string;remixicon?:string}){const Icon=icons[lucide as keyof typeof icons];return Icon?<Icon {...props}/>:null;}
`);
