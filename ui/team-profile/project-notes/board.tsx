import {useEffect,useMemo,useRef,useState} from 'react';
import {DownloadIcon,SaveIcon} from 'lucide-react';
import {Whiteboard,type WhiteboardController,type WhiteboardInitialData,type WhiteboardScene} from '../licensed/project-notes/board/whiteboard';
import {ExportDialog,saveBlob} from '../licensed/project-notes/board/export-dialog';
import {Button} from '../vendor/reui/button';
import {TooltipProvider} from '../vendor/reui/tooltip';
import {Skeleton} from '../vendor/reui/skeleton';

export default function NotesBoard({title,content,load,readOnly,dark,capture,onChange,save}:{
 title:string;content:WhiteboardInitialData;load:(source:string)=>Promise<string>;readOnly:boolean;dark:boolean;
 capture:(callback:(()=>void)|null)=>void;onChange:(scene:WhiteboardInitialData)=>void;save:()=>void;
}){
 const initial=useRef(content);
 const lastScene=useRef<{version:number;grid?:boolean;snapping?:boolean;library:WhiteboardInitialData['library']} | null>(null);
 const [epoch,retry]=useState(0);
 const [ready,setReady]=useState<WhiteboardInitialData|null>(null);
 const [error,setError]=useState('');
 const [controller,setController]=useState<WhiteboardController|null>(null);
 const [exportOpen,setExportOpen]=useState(false);
 const [request,setRequest]=useState({id:0,scope:'board'});
 const [frames,setFrames]=useState<{id:string;name:string;count:number}[]>([]);
 const latest=useRef({onChange,save,title,readOnly});latest.current={onChange,save,title,readOnly};
 const library=useRef(content.library);
 useEffect(()=>{
  let alive=true;
  setError('');
  Promise.all((initial.current.files||[]).map(async file=>({...file,dataURL:await load(file.dataURL)})))
   .then(files=>{if(alive)setReady({...initial.current,files});},()=>{if(alive)setError('No se pudieron abrir las imágenes del lienzo.');});
  return ()=>{alive=false;};
 },[epoch,load]);
 function snapshot(scene:WhiteboardScene){
  return {version:scene.version,grid:scene.appState.gridModeEnabled,snapping:scene.appState.objectsSnapModeEnabled,library:library.current};
 }
 function publish(scene:WhiteboardScene){
  if(latest.current.readOnly)return;
  const previous=lastScene.current,next=snapshot(scene);
  if(previous?.version===next.version&&previous.grid===next.grid&&previous.snapping===next.snapping&&previous.library===next.library)return;
  lastScene.current=next;
  latest.current.onChange({elements:scene.elements,files:scene.files,appState:scene.appState,library:next.library});
 }
 const callbacks=useRef({publish});callbacks.current={publish};
 useEffect(()=>{
  if(!controller)return;
  capture(()=>callbacks.current.publish(controller.getScene()));
  return ()=>capture(null);
 },[capture,controller]);
 const menu=useMemo(()=>controller?[{id:'files',items:[
  {id:'save',label:'Guardar',icon:<SaveIcon/>,disabled:readOnly,onSelect:()=>{
   callbacks.current.publish(controller.getScene());
   latest.current.save();
  }},
  {id:'editable',label:'Descargar lienzo editable',icon:<DownloadIcon/>,onSelect:()=>{
   saveBlob(new Blob([controller.toJSON()],{type:'application/json'}),latest.current.title.replace(/[^\p{L}\p{N}\s._-]+/gu,'-')+'.excalidraw');
  }},
 ]}]:undefined,[controller,readOnly]);
 if(error)return <div className="p-4" role="alert"><p className="text-sm">{error}</p><Button type="button" size="sm" variant="outline" className="mt-2" onClick={()=>retry(n=>n+1)}>Reintentar</Button></div>;
 if(!ready)return <Skeleton className="m-3 h-24" aria-label="Cargando el lienzo"/>;
 function exportBoard(){
  if(!controller)return;
  const elements=controller.getScene().elements;
  setFrames(elements.filter(element=>element.type==='frame').map(frame=>({id:frame.id,name:frame.name||'Marco',count:elements.filter(element=>element.frameId===frame.id).length})));
  setRequest(previous=>({id:previous.id+1,scope:controller.getSelectedIds().length?'selection':'board'}));setExportOpen(true);
 }
 return <TooltipProvider>
  <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
   <div className="bg-background flex h-12 shrink-0 items-center justify-between gap-2 border-b px-3">
    <h2 className="truncate text-sm font-medium">{title}</h2>
    <Button type="button" size="sm" variant="outline" disabled={!controller} onClick={exportBoard}><DownloadIcon aria-hidden="true"/> Exportar</Button>
   </div>
   <div className="relative min-h-0 flex-1">
    <Whiteboard initialData={ready} readOnly={readOnly} theme={dark?'dark':'light'} name={title} label="Lienzo editable"
     langCode="es-ES" assetPath="/brand/project-notes/assets/" onReady={api=>{lastScene.current=snapshot(api.getScene());setController(api);}} menu={menu} autosaveDelay={20} onSave={publish}
     onLibraryChange={entries=>{if(!controller||latest.current.readOnly)return;library.current=entries;publish(controller.getScene());}}/>
   </div>
   <ExportDialog open={exportOpen} onOpenChange={setExportOpen} controller={controller} frames={frames} dark={dark} request={request}/>
  </div>
 </TooltipProvider>;
}
