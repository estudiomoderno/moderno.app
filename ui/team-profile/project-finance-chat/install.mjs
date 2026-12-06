import {createHash} from 'node:crypto';
import {mkdir,mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {tmpdir} from 'node:os';
import path from 'node:path';

const key=process.env.REUI_LICENSE_KEY;
if(!key)throw Error('La compilación necesita la licencia ReUI del entorno.');
const sources=JSON.parse(await readFile(new URL('sources.json',import.meta.url)));
const target=fileURLToPath(new URL('../licensed/project-finance-chat/',import.meta.url));
const raw=await mkdtemp(path.join(tmpdir(),'moderno-dashboard-'));
await mkdir(target,{recursive:true});
try{
  await Promise.all(Object.entries(sources).map(async([name,pinned])=>{
    const reui=name==='dashboard-8'||name==='c-message-2';
    const origin=reui?'https://reui.io':'https://ui.shadcn.com';
    const prefix=reui?'/r/base-nova/':'/r/styles/base-nova/';
    let url=new URL(prefix+name+'.json',origin),response;
    for(let n=0;n<5;n++){
      response=await fetch(url,{redirect:'manual',headers:name==='dashboard-8'?{Authorization:'Bearer '+key}:{}});
      if(![301,302,303,307,308].includes(response.status))break;
      url=new URL(response.headers.get('location'),url);
      if(url.origin!==origin)throw Error('Redirección inesperada del registro '+name+'.');
    }
    if(!response.ok)throw Error(name+' · HTTP '+response.status);
    const item=await response.json();
    if(item.name!==name||item.files?.length!==Object.keys(pinned).length||
      item.files.some(file=>pinned[file.path]!==createHash('sha256').update(file.content).digest('hex')))throw Error('Cambió el original de '+name+'.');
    if(name==='c-message-2')return; // Source identity of the two-sided composition.
    for(const file of item.files){
      const filename=reui?path.basename(file.path):name+'.tsx';
      await writeFile(path.join(reui?raw:target,filename),file.content+(reui?'':'\n'),{mode:0o600});
    }
  }));
  const adapted=spawnSync('python3',[fileURLToPath(new URL('adapt.py',import.meta.url)),raw,target],{encoding:'utf8'});
  if(adapted.status!==0)throw Error(adapted.stderr||'No se pudo adaptar Dashboard 8.');
}finally{
  await rm(raw,{recursive:true,force:true});
}
