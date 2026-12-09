import {convertToExcalidrawElements,exportToCanvas,getCommonBounds} from '@excalidraw/excalidraw';
import type {BinaryFiles} from '@excalidraw/excalidraw/types';
import type {JSONContent} from '@tiptap/react';
import type {CanvasPage,NotePage,Paper} from './types';

export const defaultPaper:Paper={format:'infinite',pattern:'grid'};
export const paperSize=(format:Paper['format']):[number,number]=>format==='landscape'?[1123,794]:[794,1123];
const image=(src:string)=>new Promise<HTMLImageElement>((resolve,reject)=>{
 const element=new Image();element.onload=()=>resolve(element);element.onerror=()=>reject(Error('No se pudo abrir una imagen de la página.'));element.src=src;
});
function surface(width:number,height:number){
 const canvas=document.createElement('canvas');canvas.width=Math.ceil(width);canvas.height=Math.ceil(height);
 const context=canvas.getContext('2d');if(!context)throw Error('No se pudo preparar la página.');
 return {canvas,context};
}
function paintPaper(context:CanvasRenderingContext2D,width:number,height:number,pattern:Paper['pattern'],dark:boolean,scale=1){
 context.fillStyle=dark?'#121212':'#fff';context.fillRect(0,0,width,height);
 if(pattern==='plain'||20*scale<4)return;
 context.strokeStyle=dark?'#424242':'#dedede';context.fillStyle=context.strokeStyle;
 context.beginPath();
 if(pattern==='dots'){
  for(let y=20;y<height;y+=20)for(let x=20;x<width;x+=20)context.fillRect(x,y,1.3,1.3);
 }else{
  for(let y=20;y<height;y+=20){context.moveTo(0,y+.5);context.lineTo(width,y+.5);}
  if(pattern==='grid')for(let x=20;x<width;x+=20){context.moveTo(x+.5,0);context.lineTo(x+.5,height);}
  context.stroke();
 }
}
async function drawNote(page:CanvasPage,load:(source:string)=>Promise<string>,dark:boolean,maxSize:number,keepPaper=true){
 const paper=page.paper??defaultPaper,fixed=paper.format!=='infinite';
 const [paperWidth,paperHeight]=paperSize(paper.format);
 const original=page.content.elements?.filter(element=>!element.isDeleted)??[];
 const anchors=fixed?convertToExcalidrawElements([{type:'rectangle',x:0,y:0,width:paperWidth,height:paperHeight,opacity:0,strokeWidth:0}]):[];
 const elements=[...original,...anchors];
 const [x,y,right,bottom]=elements.length?getCommonBounds(elements):[0,0,paperWidth,paperHeight];
 const sourceWidth=Math.max(1,right-x),sourceHeight=Math.max(1,bottom-y);
 const width=fixed?paperWidth:sourceWidth,height=fixed?paperHeight:sourceHeight;
 const scale=Math.min(maxSize/Math.max(width,height),2);
 const {canvas,context}=surface(width*scale,height*scale);
 context.save();context.scale(scale,scale);
 if(keepPaper)paintPaper(context,width,height,paper.pattern,dark,scale);
 context.restore();
 if(!original.length)return canvas;
 const files=Object.fromEntries(await Promise.all((page.content.files??[]).map(async file=>[file.id,{...file,dataURL:await load(file.dataURL),created:file.created??0}]))) as BinaryFiles;
 const rasterScale=Math.min(scale,3600/Math.max(sourceWidth,sourceHeight));
 const rendered=await exportToCanvas({elements,files,exportPadding:0,appState:{exportBackground:false,exportWithDarkMode:dark},
  getDimensions:(w,h)=>({width:Math.ceil(w*rasterScale),height:Math.ceil(h*rasterScale),scale:rasterScale})});
 context.drawImage(rendered,fixed?x*scale:0,fixed?y*scale:0,sourceWidth*scale,sourceHeight*scale);
 rendered.width=0;rendered.height=0;
 return canvas;
}

// Document pages remain editable in Tiptap. Draw their supported formatting into printable A4 sheets.
async function documentCanvases(page:Extract<NotePage,{type:'document'}>,load:(source:string)=>Promise<string>,dark:boolean){
 const [width,height]=paperSize('portrait'),margin=56,body=width-2*margin;
 const pages:HTMLCanvasElement[]=[];let surfaceNow=surface(width,height),line=margin;
 function start(){pages.push(surfaceNow.canvas);paintPaper(surfaceNow.context,width,height,'plain',dark);line=margin;}
 function advance(amount:number){if(line+amount>height-margin){surfaceNow=surface(width,height);start();}}
 function draw(run:{text:string;marks?:JSONContent['marks']},x:number,baseline:number,size:number){
  const context=surfaceNow.context;
  const flags=run.marks??[];
  const bold=flags.some(mark=>mark.type==='bold'),italic=flags.some(mark=>mark.type==='italic');
  context.font=`${italic?'italic ':''}${bold?'700 ':''}${size}px sans-serif`;
  const span=context.measureText(run.text).width;
  const tint=flags.find(mark=>mark.type==='highlight')?.attrs?.color;
  const foreground=flags.find(mark=>mark.type==='textStyle')?.attrs?.color;
  if(tint){context.fillStyle=tint;context.fillRect(x,baseline-size,span,size*1.22);}
  context.fillStyle=foreground||(dark?'#eee':'#171717');context.fillText(run.text,x,baseline);
  if(flags.some(mark=>mark.type==='underline'||mark.type==='strike'))context.fillRect(x,baseline+(flags.some(mark=>mark.type==='strike')?-size/3:3),span,1);
  return span;
 }
 function paragraphs(inline:JSONContent[],size:number,indent:number,prefix=''){
  const runs=inline.flatMap(node=>node.type==='hardBreak'?[{text:'\n',marks:node.marks}]:String(node.text||'').split(/(\n|\s+)/u).filter(Boolean).map(text=>({text,marks:node.marks})));
  if(prefix)runs.unshift({text:prefix,marks:undefined});
  const leading=Math.ceil(size*1.55);let x=margin+indent;
  advance(leading);
  for(const run of runs){
   const context=surfaceNow.context,flags=run.marks??[];
   context.font=`${flags.some(mark=>mark.type==='italic')?'italic ':''}${flags.some(mark=>mark.type==='bold')?'700 ':''}${size}px sans-serif`;
   const segment=context.measureText(run.text).width<=body-indent?[run.text]:Array.from(run.text);
   for(const text of segment){
    const w=context.measureText(text).width;
    if(text==='\n'||x+w>width-margin&&x>margin+indent){line+=leading;advance(leading);x=margin+indent;}
    if(text!=='\n'&&(text.trim()||x>margin+indent))x+=draw({...run,text},x,line+size,size);
   }
  }
  line+=leading+6;
 }
 async function block(node:JSONContent,indent=0,prefix=''){
  if(node.type==='image'&&node.attrs?.src){
   const picture=await image(await load(String(node.attrs.src)));
   const scale=Math.min(1,(body-indent)/picture.naturalWidth,(height-2*margin-20)/picture.naturalHeight);
   const h=picture.naturalHeight*scale;advance(h+12);
   surfaceNow.context.drawImage(picture,margin+indent,line,picture.naturalWidth*scale,h);line+=h+12;
  }else if(node.type==='horizontalRule'){
   advance(24);surfaceNow.context.fillStyle=dark?'#555':'#ccc';surfaceNow.context.fillRect(margin,line+10,body,1);line+=24;
  }else if(node.type==='orderedList'||node.type==='bulletList'||node.type==='taskList'){
   for(const [index,item] of (node.content??[]).entries()){
    const marker=node.type==='orderedList'?`${Number(node.attrs?.start||1)+index}. `:node.type==='taskList'?(item.attrs?.checked?'☑ ':'☐ '):'• ';
    for(const [position,child] of (item.content??[]).entries())await block(child,indent+16,position===0?marker:'');
   }
  }else if(node.type==='paragraph'||node.type==='heading'||node.type==='codeBlock'){
   const heading=node.type==='heading';
   const content=heading?(node.content??[]).map(run=>({...run,marks:[...(run.marks??[]),{type:'bold'}]})):node.content??[];
   paragraphs(content,heading?Math.max(20,30-Number(node.attrs?.level||1)*3):16,indent,prefix);
  }else{
   for(const child of node.content??[])await block(child,indent+(node.type==='blockquote'?20:0),prefix);
  }
 }
 start();await block(page.content);return pages;
}

export function downloadNote(blob:Blob,name:string){
 const url=URL.createObjectURL(blob),anchor=document.createElement('a');
 anchor.href=url;anchor.download=name.replace(/[^\p{L}\p{N}\s._-]+/gu,'-');anchor.click();
 setTimeout(()=>URL.revokeObjectURL(url),30_000);
}
export async function thumbnail(page:CanvasPage,load:(source:string)=>Promise<string>){
 const canvas=await drawNote(page,load,false,132);
 const data=canvas.toDataURL('image/jpeg',.65);canvas.width=0;canvas.height=0;return data;
}
export async function exportNotes(pages:NotePage[],name:string,format:'png'|'pdf',load:(source:string)=>Promise<string>,dark:boolean){
 if(!pages.length)throw Error('Elige al menos una página.');
 const Pdf=format==='pdf'?await import('pdf-lib'):null;
 const output=await Pdf?.PDFDocument.create();
 if(output)output.setTitle(name);
 for(const page of pages){
  const canvases=page.type==='canvas'?[await drawNote(page,load,dark,1600)]:await documentCanvases(page,load,dark);
  for(const [index,canvas] of canvases.entries()){
   try{
    const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(value=>value?resolve(value):reject(Error('No se pudo preparar la exportación.')),'image/png'));
    if(output){
     const picture=await output.embedPng(await blob.arrayBuffer());
     const scale=Math.min(842/Math.max(canvas.width,canvas.height),1);
     const format=page.type==='document'?'portrait':page.paper?.format;
     const [width,height]=format==='portrait'?[595.28,841.89]:format==='landscape'?[841.89,595.28]:[canvas.width*scale,canvas.height*scale];
     output.addPage([width,height]).drawImage(picture,{x:0,y:0,width,height});
    }else downloadNote(blob,`${name}${canvases.length>1?`-${index+1}`:''}.png`);
   }finally{canvas.width=0;canvas.height=0;}
  }
 }
 if(output){const file=await output.save();downloadNote(new Blob([new Uint8Array(file)],{type:'application/pdf'}),name+'.pdf');}
}
