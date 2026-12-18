import {useEffect,useMemo,useRef,useState,type PointerEvent as ReactPointerEvent} from 'react';
import {CaptureUpdateAction,convertToExcalidrawElements,viewportCoordsToSceneCoords} from '@excalidraw/excalidraw';
import {CameraIcon,DownloadIcon,EllipsisIcon,FileUpIcon,HighlighterIcon,ImagePlusIcon,LassoIcon,Maximize2Icon,PanelTopIcon,PenIcon,PencilIcon,SlidersHorizontalIcon,SquarePenIcon} from 'lucide-react';
import {Whiteboard,type WhiteboardController,type WhiteboardInitialData,type WhiteboardScene} from '../licensed/project-notes/board/whiteboard';
import {ExportDialog,saveBlob} from '../licensed/project-notes/board/export-dialog';
import {ColorPicker} from '../licensed/project-notes/color-picker';
import {Button} from '../vendor/reui/button';
import {ButtonGroup} from '../vendor/reui/button-group';
import {Choice} from './notes-choice';
import {Dialog,DialogContent,DialogDescription,DialogFooter,DialogHeader,DialogTitle} from '../vendor/reui/dialog';
import {DropdownMenu,DropdownMenuContent,DropdownMenuItem,DropdownMenuTrigger} from '../vendor/reui/dropdown-menu';
import {Input} from '../vendor/reui/input';
import {Popover,PopoverContent,PopoverTrigger} from '../vendor/reui/popover';
import {ToggleGroup,ToggleGroupItem} from '../vendor/reui/toggle-group';
import {Tooltip,TooltipContent,TooltipProvider,TooltipTrigger} from '../vendor/reui/tooltip';
import {Skeleton} from '../vendor/reui/skeleton';
import {defaultPaper,exportNotes,paperSize,thumbnail} from './note-export';
import {bindPenGestures} from './pen-gestures';
import type {CanvasPage,NotesConnection,Paper} from './types';

const formats=[{value:'portrait',label:'A4 vertical'},{value:'landscape',label:'A4 horizontal'},{value:'infinite',label:'Lienzo infinito'}];
const patterns=[{value:'plain',label:'Blanco'},{value:'grid',label:'Cuadrícula'},{value:'ruled',label:'Líneas horizontales'},{value:'dots',label:'Puntos'}];
const inks={pencil:{label:'Lápiz',Icon:PencilIcon,width:1,opacity:70},pen:{label:'Bolígrafo',Icon:PenIcon,width:2,opacity:100},marker:{label:'Resaltador',Icon:HighlighterIcon,width:12,opacity:30}};
type Ink=keyof typeof inks;
type Point={x:number;y:number};
const message=(error:unknown,fallback:string)=>error&&typeof error==='object'&&'message' in error&&typeof error.message==='string'?error.message:fallback;
function contains(points:Point[],x:number,y:number){
 let inside=false;
 for(let i=0,j=points.length-1;i<points.length;j=i++){
  const a=points[i],b=points[j];
  if((a.y>y)!==(b.y>y)&&x<(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x)inside=!inside;
 }
 return inside;
}
function ToolTip({label,children}:{label:string;children:React.ReactElement}){
 return <Tooltip><TooltipTrigger render={children}/><TooltipContent>{label}</TooltipContent></Tooltip>;
}
function Lasso({controller,done}:{controller:WhiteboardController;done:()=>void}){
 const points=useRef<Point[]>([]),drawing=useRef(false);
 function point(event:ReactPointerEvent){return {x:event.clientX,y:event.clientY};}
 function start(event:ReactPointerEvent<HTMLCanvasElement>){
  if(event.button!==0||event.pointerType==='touch'&&controller.api.getAppState().penMode)return;
  const canvas=event.currentTarget,context=canvas.getContext('2d');
  if(!context)return;
  canvas.width=canvas.clientWidth;canvas.height=canvas.clientHeight;
  canvas.setPointerCapture(event.pointerId);points.current=[point(event)];drawing.current=true;
 }
 function move(event:ReactPointerEvent<HTMLCanvasElement>){
  if(!drawing.current)return;
  const canvas=event.currentTarget,context=canvas.getContext('2d'),bounds=canvas.getBoundingClientRect();
  if(!context)return;
  const previous=points.current.at(-1)!;points.current.push(point(event));
  context.strokeStyle=getComputedStyle(canvas).color;context.lineWidth=2;context.setLineDash([4,3]);context.beginPath();
  context.moveTo(previous.x-bounds.left,previous.y-bounds.top);context.lineTo(event.clientX-bounds.left,event.clientY-bounds.top);context.stroke();
 }
 function select(){
  if(!drawing.current)return;
  const appState=controller.api.getAppState();
  const polygon=points.current.map(({x,y})=>viewportCoordsToSceneCoords({clientX:x,clientY:y},appState));
  if(polygon.length>=3)controller.select(controller.getScene().elements.filter(element=>!element.locked&&contains(polygon,element.x+element.width/2,element.y+element.height/2)).map(element=>element.id));
  done();controller.focus();
 }
 return <canvas ref={node=>{if(node)node.focus();}} data-notes-lasso role="application" aria-label="Dibuja el contorno del lazo" tabIndex={0}
  className="text-primary absolute inset-0 z-30 h-full w-full touch-none cursor-crosshair outline-none" onPointerDown={start}
  onPointerMove={move} onPointerUp={select} onPointerCancel={done} onKeyDown={event=>{if(event.key==='Escape'){done();controller.focus();}}}/>;
}

export default function NotesBoard({page,config,readOnly,dark,capture,onChange,onPaper,onPreview}: {
 page:CanvasPage;config:NotesConnection;readOnly:boolean;dark:boolean;capture:(callback:(()=>void)|null)=>void;
 onChange:(scene:WhiteboardInitialData)=>void;onPaper:(paper:Paper)=>void;onPreview:(preview:string)=>void;
}){
 const {label:title,content}=page;
 const paper=page.paper??defaultPaper;
 const initial=useRef(content);
 const lastScene=useRef<{version:number;grid?:boolean;snapping?:boolean;library:WhiteboardInitialData['library']} | null>(null);
 const [epoch,retry]=useState(0),[ready,setReady]=useState<WhiteboardInitialData|null>(null),[error,setError]=useState('');
 const [controller,setController]=useState<WhiteboardController|null>(null);
 const [exportOpen,setExportOpen]=useState(false),[exporting,setExporting]=useState(false);
 const [request,setRequest]=useState({id:0,scope:'board'}),[frames,setFrames]=useState<{id:string;name:string;count:number}[]>([]);
 const [ink,setInk]=useState<Ink>('pen'),[penOnly,setPenOnly]=useState(false),[drawingMode,setDrawingMode]=useState(false),[lasso,setLasso]=useState(false);
 const [width,setWidth]=useState(2),[opacity,setOpacity]=useState(100),[color,setColor]=useState('#151515'),[recent,setRecent]=useState<string[]>([]);
 const [asset,setAsset]=useState<'pdf'|'project'|null>(null),[file,setFile]=useState<File|string|null>(null);
 const [pageNumber,setPageNumber]=useState(1),[pageCount,setPageCount]=useState(0),[busy,setBusy]=useState(false);
 const [full,setFull]=useState(false);
 const latest=useRef({onChange,title,readOnly,page,onPreview});latest.current={onChange,title,readOnly,page,onPreview};
 const library=useRef(content.library),paperLayer=useRef<HTMLDivElement>(null),previewTimer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
 const drawingArea=useRef<HTMLDivElement>(null),pickImage=useRef<HTMLInputElement>(null),camera=useRef<HTMLInputElement>(null),pickPdf=useRef<HTMLInputElement>(null);
 useEffect(()=>{
  let alive=true;
  setError('');
  Promise.all((initial.current.files||[]).map(async file=>({...file,dataURL:await config.load(file.dataURL)})))
   .then(files=>{if(alive)setReady({...initial.current,files});},()=>{if(alive)setError('No se pudieron abrir las imágenes del lienzo.');});
  return ()=>{alive=false;};
 },[epoch,config]);
 useEffect(()=>()=>clearTimeout(previewTimer.current),[]);
 useEffect(()=>{
  if(!controller)return;
  const place=(state:ReturnType<WhiteboardController['api']['getAppState']>)=>{
   const layer=paperLayer.current;if(!layer)return;
   const z=state.zoom.value,x=state.scrollX*z,y=state.scrollY*z;
   const [w,h]=paperSize(paper.format);
   const next=paper.format==='infinite'?`--note-gap:${20*z}px;--note-x:${x}px;--note-y:${y}px;`:
    `--note-gap:${20*z}px;translate:${x}px ${y}px;width:${w*z}px;height:${h*z}px;`;
   if(layer.dataset.position!==next){layer.dataset.position=next;layer.style.cssText=next;}
   setPenOnly(state.penMode);setDrawingMode(state.activeTool.type==='freedraw');
  };
  place(controller.api.getAppState());
  return controller.api.onChange((_,state)=>place(state));
 },[controller,paper.format]);
 useEffect(()=>{
  if(controller&&drawingArea.current)return bindPenGestures(drawingArea.current,controller);
 },[controller]);
 useEffect(()=>{
  const frame=window.frameElement as HTMLIFrameElement|null;
  const update=()=>setFull(window.parent.document.fullscreenElement===frame||Boolean(frame?.dataset.notesExpanded));
  const escape=(event:KeyboardEvent)=>{if(event.key==='Escape'&&frame?.dataset.notesExpanded){delete frame.dataset.notesExpanded;update();}};
  window.parent.document.addEventListener('fullscreenchange',update);
  window.addEventListener('keydown',escape);
  return ()=>{window.parent.document.removeEventListener('fullscreenchange',update);window.removeEventListener('keydown',escape);if(frame)delete frame.dataset.notesExpanded;};
 },[]);
 function snapshot(scene:WhiteboardScene){
  return {version:scene.version,grid:scene.appState.gridModeEnabled,snapping:scene.appState.objectsSnapModeEnabled,library:library.current};
 }
 function queuePreview(scene:WhiteboardInitialData,nextPaper?:Paper){
  clearTimeout(previewTimer.current);
  previewTimer.current=setTimeout(()=>{
   if(!config.valid())return;
   const active=latest.current.page;
   void thumbnail({...active,content:scene,paper:nextPaper??active.paper},config.load)
    .then(preview=>{if(config.valid())latest.current.onPreview(preview);},()=>{});
  },1250);
 }
 function publish(scene:WhiteboardScene){
  if(latest.current.readOnly)return;
  const previous=lastScene.current,next=snapshot(scene);
  if(previous?.version===next.version&&previous.grid===next.grid&&previous.snapping===next.snapping&&previous.library===next.library)return;
  lastScene.current=next;
  const content={elements:scene.elements,files:scene.files,appState:scene.appState,library:next.library};
  latest.current.onChange(content);queuePreview(content);
 }
 const callbacks=useRef({publish});callbacks.current={publish};
 useEffect(()=>{
  if(!controller)return;
  capture(()=>callbacks.current.publish(controller.getScene()));
  return ()=>capture(null);
 },[capture,controller]);
 const menu=useMemo(()=>controller?[{id:'files',items:[
  {id:'editable',label:'Descargar lienzo editable',icon:<DownloadIcon/>,onSelect:()=>{
   saveBlob(new Blob([controller.toJSON()],{type:'application/json'}),latest.current.title.replace(/[^\p{L}\p{N}\s._-]+/gu,'-')+'.excalidraw');
  }},
 ]}]:undefined,[controller]);
 function penStyle(type:Ink,tint=color){
  if(!controller||readOnly)return;
  const preset=inks[type];
  setInk(type);setWidth(preset.width);setOpacity(preset.opacity);setLasso(false);
  controller.api.updateScene({appState:{currentItemStrokeWidth:preset.width,currentItemOpacity:preset.opacity,currentItemStrokeColor:tint},captureUpdate:CaptureUpdateAction.NEVER});
  controller.api.setActiveTool({type:'freedraw'});
  controller.focus();
 }
 function changePaper(next:Paper){
  onPaper(next);
  if(controller)queuePreview(controller.getScene(),next);
 }
 async function fullScreen(){
  const frame=window.frameElement as HTMLIFrameElement|null;if(!frame)return;
  if(frame.dataset.notesExpanded){delete frame.dataset.notesExpanded;setFull(false);return;}
  if(window.parent.document.fullscreenElement===frame){await window.parent.document.exitFullscreen();return;}
  if(frame.requestFullscreen){try{await frame.requestFullscreen();return;}catch{}}
  frame.dataset.notesExpanded='true';setFull(true);
 }
 function exportBoard(){
  if(!controller)return;
  const elements=controller.getScene().elements;
  setFrames(elements.filter(element=>element.type==='frame').map(frame=>({id:frame.id,name:frame.name||'Marco',count:elements.filter(element=>element.frameId===frame.id).length})));
  setRequest(previous=>({id:previous.id+1,scope:controller.getSelectedIds().length?'selection':'board'}));setExportOpen(true);
 }
 async function exportDrawing(format:'png'|'pdf'){
  if(!controller||exporting)return;
  setExporting(true);setError('');
  try{await exportNotes([{...page,content:controller.getScene()}],title,format,config.load,dark);}catch(cause){setError(message(cause,'No se pudo exportar la página.'));}
  finally{setExporting(false);}
 }
 async function insertImage(data:string,locked=false){
  if(!controller||!config.valid()||readOnly)return;
  const image=new Image();image.src=data;await image.decode();
  if(!config.valid())return;
  const [w,h]=paperSize(paper.format),scale=Math.min((locked?w:440)/image.width,(locked?h:424)/image.height,1),fileId=crypto.randomUUID();
  const [width,height]=[image.width*scale,image.height*scale];
  const mimeType=data.startsWith('data:image/jpeg')?'image/jpeg':data.startsWith('data:image/webp')?'image/webp':data.startsWith('data:image/gif')?'image/gif':'image/png';
  controller.api.addFiles([{id:fileId as never,dataURL:data as never,mimeType,created:Date.now()}]);
  const skeleton={type:'image' as const,x:0,y:0,width,height,fileId:fileId as never,status:'saved' as const,locked};
  if(locked){
   const rendered=convertToExcalidrawElements([skeleton]);
   const old=controller.api.getSceneElementsIncludingDeleted();
   controller.api.updateScene({elements:[...rendered,...old],captureUpdate:CaptureUpdateAction.IMMEDIATELY});
   controller.api.scrollToContent(rendered,{fitToContent:true});
  }else controller.insert([skeleton]);
  publish(controller.getScene());
 }
 async function imageFile(image:File|undefined){
  if(!image||busy)return;
  setBusy(true);setError('');
  try{await insertImage(await config.load(await config.upload(image)));}catch(cause){setError(message(cause,'No se pudo abrir la imagen.'));}
  finally{setBusy(false);}
 }
 async function choosePdf(value:File|string){
  setFile(value);setAsset('pdf');setBusy(true);setError('');setPageCount(0);setPageNumber(1);
  try{setPageCount(await config.pdfPages(value));}catch(cause){setError(message(cause,'No se pudo leer el PDF.'));}
  finally{setBusy(false);}
 }
 async function addPdf(){
  if(!file||busy||pageNumber<1||pageNumber>pageCount)return;
  setBusy(true);setError('');
  try{await insertImage(await config.pdfPage(file,pageNumber),true);setAsset(null);setFile(null);}catch(cause){setError(message(cause,'No se pudo importar el PDF.'));}
  finally{setBusy(false);}
 }
 async function projectImage(id:string,type:string){
  if(type==='application/pdf'){await choosePdf(id);return;}
  setBusy(true);setError('');
  try{await insertImage(await config.imageFromProject(id));setAsset(null);}catch(cause){setError(message(cause,'No se pudo abrir la imagen.'));}
  finally{setBusy(false);}
 }
 const unavailable=!controller||readOnly||busy;
 return <TooltipProvider>
  <div data-project-notes-board data-project-notes-expanded={full || undefined} className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
   <div className="bg-background flex min-h-10 shrink-0 items-center gap-1 overflow-x-auto border-b px-2" role="toolbar" aria-label="Herramientas de escritura y papel">
    <h2 className="min-w-16 shrink-0 truncate px-1 text-sm font-medium sm:max-w-44" title={title}>{title}</h2>
    {!readOnly&&<>
     <ToggleGroup value={drawingMode&&!lasso?[ink]:[]} variant="outline" size="sm" aria-label="Útiles de escritura" className="shrink-0">
      {Object.entries(inks).map(([name,preset])=><ToolTip label={preset.label} key={name}><ToggleGroupItem value={name} disabled={unavailable} aria-label={preset.label} onClick={()=>penStyle(name as Ink)}><preset.Icon aria-hidden="true"/></ToggleGroupItem></ToolTip>)}
     </ToggleGroup>
     <ButtonGroup className="shrink-0">
      <ToolTip label="Seleccionar mediante lazo"><Button type="button" size="icon-sm" variant={lasso?'secondary':'outline'} disabled={unavailable} aria-pressed={lasso} aria-label="Seleccionar mediante lazo" onClick={()=>setLasso(value=>!value)}><LassoIcon aria-hidden="true"/></Button></ToolTip>
      <ToolTip label="Escribir solo con lápiz digital"><Button type="button" size="icon-sm" variant={penOnly?'secondary':'outline'} disabled={unavailable} aria-label="Escribir solo con lápiz digital" aria-pressed={penOnly} onClick={()=>controller?.api.updateScene({appState:{penMode:!penOnly},captureUpdate:CaptureUpdateAction.NEVER})}><SquarePenIcon aria-hidden="true"/></Button></ToolTip>
     </ButtonGroup>
     <Popover>
      <PopoverTrigger render={<Button type="button" size="icon-sm" variant="outline" disabled={unavailable} aria-label="Ajustar trazo"/>}><SlidersHorizontalIcon aria-hidden="true"/></PopoverTrigger>
      <PopoverContent className="flex w-64 flex-col gap-3">
       <ColorPicker value={color} aria-label="Color del trazo" swatches={[...new Set([...recent,'#151515','#2563eb','#16a34a','#e11d48','#ca8a04'])]}
        onValueChange={value=>{if(value){setColor(value);controller?.api.updateScene({appState:{currentItemStrokeColor:value},captureUpdate:CaptureUpdateAction.NEVER});}}}
        onValueCommit={value=>{if(value)setRecent(previous=>[value,...previous.filter(item=>item!==value)].slice(0,6));}}/>
       <label className="flex flex-col gap-1 text-sm">Grosor<Input type="number" min="1" max="24" value={width} onChange={event=>{const value=Math.min(24,Math.max(1,+event.target.value));setWidth(value);controller?.api.updateScene({appState:{currentItemStrokeWidth:value},captureUpdate:CaptureUpdateAction.NEVER});}}/></label>
       <label className="flex flex-col gap-1 text-sm">Opacidad (%)<Input type="number" min="1" max="100" value={opacity} onChange={event=>{const value=Math.min(100,Math.max(1,+event.target.value));setOpacity(value);controller?.api.updateScene({appState:{currentItemOpacity:value},captureUpdate:CaptureUpdateAction.NEVER});}}/></label>
      </PopoverContent>
     </Popover>
    </>}
    <Popover>
     <PopoverTrigger render={<Button type="button" size="icon-sm" variant="outline" aria-label="Formato de papel" disabled={readOnly}/> }><PanelTopIcon aria-hidden="true"/></PopoverTrigger>
     <PopoverContent className="flex w-60 flex-col gap-3">
      <Choice label="Formato de la página" value={paper.format} options={formats} change={format=>changePaper({...paper,format:format as Paper['format']})}/>
      <Choice label="Fondo del papel" value={paper.pattern} options={patterns} change={pattern=>changePaper({...paper,pattern:pattern as Paper['pattern']})}/>
     </PopoverContent>
    </Popover>
    {!readOnly&&<DropdownMenu>
     <DropdownMenuTrigger render={<Button type="button" size="icon-sm" variant="outline" aria-label="Incorporar archivos" disabled={unavailable}/> }><ImagePlusIcon aria-hidden="true"/></DropdownMenuTrigger>
     <DropdownMenuContent align="end">
      <DropdownMenuItem onClick={()=>camera.current?.click()}><CameraIcon/>Hacer fotografía</DropdownMenuItem>
      <DropdownMenuItem onClick={()=>pickImage.current?.click()}><ImagePlusIcon/>Elegir una imagen</DropdownMenuItem>
      <DropdownMenuItem onClick={()=>pickPdf.current?.click()}><FileUpIcon/>Importar PDF como fondo</DropdownMenuItem>
      <DropdownMenuItem onClick={()=>setAsset('project')}><FileUpIcon/>Documentos del proyecto</DropdownMenuItem>
     </DropdownMenuContent>
    </DropdownMenu>}
    <input ref={camera} hidden type="file" accept="image/*" capture="environment" aria-label="Hacer fotografía" onChange={event=>{void imageFile(event.currentTarget.files?.[0]);event.currentTarget.value='';}}/>
    <input ref={pickImage} hidden type="file" accept="image/png,image/jpeg,image/webp,image/gif" aria-label="Elegir imagen del lienzo" onChange={event=>{void imageFile(event.currentTarget.files?.[0]);event.currentTarget.value='';}}/>
    <input ref={pickPdf} hidden type="file" accept="application/pdf,.pdf" aria-label="Elegir PDF del lienzo" onChange={event=>{const file=event.currentTarget.files?.[0];if(file)void choosePdf(file);event.currentTarget.value='';}}/>
    <div className="ms-auto flex shrink-0 gap-1">
     <ToolTip label={full?'Salir de pantalla completa':'Pantalla completa'}><Button size="icon-sm" type="button" variant="ghost" onClick={()=>void fullScreen()} aria-label={full?'Salir de pantalla completa':'Pantalla completa'}><Maximize2Icon aria-hidden="true"/></Button></ToolTip>
     <DropdownMenu>
      <DropdownMenuTrigger render={<Button type="button" size="icon-sm" variant="outline" disabled={!controller||exporting} aria-label="Exportar"/>}><DownloadIcon aria-hidden="true"/></DropdownMenuTrigger>
      <DropdownMenuContent align="end">
       <DropdownMenuItem onClick={()=>void exportDrawing('png')}><DownloadIcon/>Exportar página como imagen</DropdownMenuItem>
       <DropdownMenuItem onClick={()=>void exportDrawing('pdf')}><DownloadIcon/>Exportar página en PDF</DropdownMenuItem>
       <DropdownMenuItem onClick={exportBoard}><EllipsisIcon/>Opciones de exportación del lienzo</DropdownMenuItem>
      </DropdownMenuContent>
     </DropdownMenu>
    </div>
   </div>
   {error&&<p role="alert" className="text-destructive flex shrink-0 items-center gap-2 px-2 py-1 text-sm">{error}{!ready&&<Button type="button" size="sm" variant="outline" onClick={()=>retry(n=>n+1)}>Reintentar</Button>}</p>}
   {!ready&&!error&&<Skeleton className="m-3 h-24" aria-label="Cargando el lienzo"/>}
   {ready&&<div ref={drawingArea} className="note-drawing relative min-h-0 flex-1 overflow-hidden">
    <div ref={paperLayer} aria-hidden="true" data-format={paper.format} data-pattern={paper.pattern} className="note-paper"/>
    <Whiteboard initialData={ready} readOnly={readOnly} theme={dark?'dark':'light'} name={title} label="Lienzo editable" background="plain"
     langCode="es-ES" assetPath="/brand/project-notes/assets/" onReady={api=>{
      lastScene.current=snapshot(api.getScene());setController(api);
      if(paper.format!=='infinite'&&!api.getScene().elements.length){const [width,height]=paperSize(paper.format);api.api.scrollToContent(convertToExcalidrawElements([{type:'rectangle',x:0,y:0,width,height}]),{fitToContent:true});}
     }} menu={menu} autosaveDelay={250} onSave={publish}
     onLibraryChange={entries=>{if(!controller||latest.current.readOnly)return;library.current=entries;publish(controller.getScene());}}/>
    {lasso&&controller&&<Lasso controller={controller} done={()=>setLasso(false)}/>}
   </div>}
   <Dialog open={Boolean(asset)} onOpenChange={open=>{if(!open&&!busy){setAsset(null);setFile(null);}}}>
    {asset&&<DialogContent>
     <DialogHeader>
      <DialogTitle>{asset==='pdf'?'Importar PDF como fondo':'Documentos del proyecto'}</DialogTitle>
      <DialogDescription>{asset==='pdf'?(busy?'Preparando el archivo…':'Elige qué página quieres anotar en el lienzo.'):'Elige una imagen o un PDF ya guardado.'}</DialogDescription>
     </DialogHeader>
     {asset==='pdf'?<label className="flex flex-col gap-2 text-sm">Página del PDF<Input type="number" min="1" max={pageCount||1} value={pageNumber} disabled={busy||!pageCount} onChange={event=>setPageNumber(+event.target.value)}/></label>:
      <div className="max-h-64 overflow-auto">
       {config.documents().length?config.documents().map(file=><Button variant="ghost" className="justify-start truncate" disabled={busy} key={file.id} onClick={()=>void projectImage(file.id,file.type)}>{file.name}</Button>):<p className="text-muted-foreground text-sm">No hay imágenes ni PDF disponibles.</p>}
      </div>}
     {error&&<p role="alert" className="text-destructive text-sm">{error}</p>}
     <DialogFooter><Button type="button" variant="outline" disabled={busy} onClick={()=>{setAsset(null);setFile(null);}}>Cancelar</Button>
      {asset==='pdf'&&<Button type="button" disabled={busy||!pageCount||pageNumber<1||pageNumber>pageCount} onClick={()=>void addPdf()}>Incorporar fondo</Button>}
     </DialogFooter>
    </DialogContent>}
   </Dialog>
   <ExportDialog open={exportOpen} onOpenChange={setExportOpen} controller={controller} frames={frames} dark={dark} request={request}/>
  </div>
 </TooltipProvider>;
}
