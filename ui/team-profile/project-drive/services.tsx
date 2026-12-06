import {useEffect,useState} from 'react';
import {zip} from 'fflate';
import {Button} from '../vendor/reui/button';
import {Dialog,DialogContent,DialogDescription,DialogFooter,DialogHeader,DialogTitle} from '../vendor/reui/dialog';
import {collectFiles,type DriveRow} from '../licensed/project-drive/data';

export type Preview={name:string;blob?:Blob;text?:string};
export type DriveSession={
  preview(id:string):Promise<Preview|null>;
  get(id:string):Promise<{name:string;blob:Blob}>;
  download(name:string,blob:Blob):void;
  upload(file:File,folder:string):Promise<void>;
  mutate(action:string,id:string,value?:string):Promise<void>;
  origin(id:string):void;
  library?:()=>void;
  owner:string;
  projectId:string;
  settings:{view?:'list'|'grid';search?:string;format?:string};
  valid():boolean;
  localPreview(name:string,generate:()=>Promise<Blob>):boolean;
};

export function DrivePreview({value,close,download}:{value:Preview|null;close:()=>void;download?:()=>void}){
  const [url,setUrl]=useState('');
  useEffect(()=>{
    if(!value?.blob){setUrl('');return;}
    const source=URL.createObjectURL(value.blob);
    setUrl(source);
    return ()=>URL.revokeObjectURL(source);
  },[value]);
  return <Dialog open={!!value} onOpenChange={open=>{if(!open)close();}}>
    {value&&<DialogContent className="sm:max-w-3xl">
      <DialogHeader><DialogTitle className="break-all">{value.name}</DialogTitle><DialogDescription>Vista previa del archivo</DialogDescription></DialogHeader>
      {value.blob?<img src={url||undefined} alt={value.name} className="max-h-[65dvh] w-full object-contain"/>:
        <pre className="max-h-[60dvh] overflow-auto whitespace-pre-wrap break-words text-sm">{value.text}</pre>}
      <DialogFooter><Button type="button" variant="outline" onClick={close}>Cerrar</Button>
        {download&&<Button type="button" onClick={download}>Descargar</Button>}</DialogFooter>
    </DialogContent>}
  </Dialog>;
}

export async function downloadRows(session:DriveSession,rows:DriveRow[]){
  const files=[...new Map(collectFiles(rows).filter(row=>row.node.downloadable).map(row=>[row.id,row])).values()];
  if(!files.length)throw Error('La selección no contiene archivos descargables.');
  if(files.length===1){
    const {name,blob}=await session.get(files[0].id);
    session.download(name,blob);
    return;
  }
  const contents:Record<string,Uint8Array>=Object.create(null);
  let bytes=0;
  for(const row of files){
    const {name,blob}=await session.get(row.id);
    bytes+=blob.size;
    if(bytes>250*1024*1024)throw Error('La descarga conjunta admite hasta 250 MB. Reduce la selección.');
    const safe=name.replace(/[\\/:*?"<>|\u0000-\u001f]/g,'-').replace(/^\.+/,'').slice(0,200)||'archivo';
    const dot=safe.lastIndexOf('.');
    const stem=dot>0?safe.slice(0,dot):safe,extension=dot>0?safe.slice(dot):'';
    let unique=safe,index=2;
    while(Object.hasOwn(contents,unique)){unique=stem+' ('+index+')'+extension;index++;}
    contents[unique]=new Uint8Array(await blob.arrayBuffer());
  }
  const archive=await new Promise<Uint8Array>((resolve,reject)=>zip(contents,{level:0},(error,result)=>error?reject(error):resolve(result)));
  session.download('Documentos del proyecto.zip',new Blob([archive],{type:'application/zip'}));
}
