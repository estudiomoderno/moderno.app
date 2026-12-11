import {createRoot} from 'react-dom/client';
import {Toaster} from 'sonner';
import {DriveExplorer} from '../licensed/project-drive/drive-explorer';
import type {DriveNode} from '../licensed/project-drive/data';
import type {DriveSession} from './services';
import {documentStore} from '../documents/store';
import type {OfficeDocument} from '../documents/types';

function connect(parent:DriveSession){
  const target=document.getElementById('drive-root');
  if(!target)throw Error('No se encontró el explorador.');
  const root=createRoot(target);
  let project:DriveNode[]=[],writable=false,local:OfficeDocument[]=[];
  let searchVersion=0;
  const office=parent.owner?documentStore(parent.owner,parent.valid):null;
  const localFile=(id:string)=>local.find(document=>'local:'+document.id===id);
  async function localPdf(record:OfficeDocument){
    if(!parent.valid())throw Error('El proyecto ha cambiado.');
    const {makePdf}=await import('../documents/pdf');
    return makePdf(record);
  }
  const session:DriveSession={
    ...parent,
    preview:id=>{
      const record=localFile(id);
      if(!record)return parent.preview(id);
      if(!parent.localPreview(record.name,()=>localPdf(record)))return Promise.reject(Error('No se pudo abrir la vista previa.'));
      return Promise.resolve(null);
    },
    get:async id=>{
      const record=localFile(id);
      return record?{name:record.name+'.pdf',blob:await localPdf(record)}:parent.get(id);
    },
    origin:id=>localFile(id)?parent.library?.():parent.origin(id),
  };
  function render(){
    const extras=local.map(document=>({
      id:'local:'+document.id,name:document.name,kind:'document' as const,typeLabel:'PDF',sizeBytes:0,owner:{name:'—'},
      modifiedAt:new Date(document.updated).toISOString(),modifiedLabel:new Date(document.updated).toLocaleDateString('es-ES'),
      starred:false,downloadable:true,origin:!!parent.library,
    }));
    const nodes=project.map(node=>{
      const matches=extras.filter(extra=>/contrato|hoja de encargo|acuerdo|autorizaci[oó]n/i.test(extra.name)
        ? node.id==='category:contratos':node.id==='category:otros');
      return matches.length?{...node,children:[...(node.children||[]),...matches]}:node;
    });
    root.render(<><DriveExplorer tree={nodes} session={session} writable={writable} searchVersion={searchVersion}/><Toaster position="bottom-right"/></>);
  }
  async function reloadOffice(){
    if(!office)return;
    try{
      const data=await office.list();
      if(!parent.valid())return;
      const documents=data.documents.filter(document=>document.projectId===parent.projectId&&!document.archived&&!document.template);
      // Focus can arrive while a file menu is opening. Keep its rows mounted when the Office files have not changed.
      const unchanged=documents.length===local.length&&documents.every((document,index)=>{
        const previous=local[index];
        return document.id===previous.id&&document.updated===previous.updated&&document.name===previous.name;
      });
      local=documents;
      if(!unchanged)render();
    }catch{ /* The remote project catalogue is independent of browser drafts. */ }
  }
  void reloadOffice();
  window.addEventListener('focus',()=>void reloadOffice());
  return {
    update(nodes:DriveNode[],editable:boolean){project=nodes;writable=editable;render();},
    clearSearch(){searchVersion++;},
    theme(dark:boolean){document.documentElement.classList.toggle('dark',dark);},
  };
}
Object.assign(window,{ModernoDriveFrame:{connect}});
