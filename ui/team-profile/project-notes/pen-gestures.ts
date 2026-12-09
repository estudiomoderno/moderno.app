import {CaptureUpdateAction,viewportCoordsToSceneCoords} from '@excalidraw/excalidraw';
import type {WhiteboardController} from '../licensed/project-notes/board/whiteboard';

type Point={x:number;y:number};
type Viewport=Pick<ReturnType<WhiteboardController['api']['getAppState']>,'zoom'|'scrollX'|'scrollY'>;

// Keep Excalidraw's native path for mouse, pen and standard touch. Its pen mode
// otherwise disables pinch zoom while freedraw is selected and can end a pen stroke
// when a palm lands. In pen mode the host handles touch navigation only.
export function bindPenGestures(host:HTMLDivElement,controller:WhiteboardController){
 const active=new Map<number,Point>();
 const caught=new Set<number>();
 const pens=new Set<number>();
 let origin:{scene:Point;zoom:Viewport['zoom']['value'];distance:number}|null=null;
 let frame=0,next:Viewport|null=null;
 function points(){
  const [a,b]=active.values();
  return b?{center:{x:(a.x+b.x)/2,y:(a.y+b.y)/2},distance:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))}:
   {center:a,distance:0};
 }
 function flush(){
  frame=0;
  if(next){controller.api.updateScene({appState:next,captureUpdate:CaptureUpdateAction.NEVER});next=null;}
 }
 function anchor(){
  cancelAnimationFrame(frame);frame=0;next=null;
  if(!active.size){origin=null;return;}
  const state=controller.api.getAppState(),{center,distance}=points();
  origin={scene:viewportCoordsToSceneCoords({clientX:center.x,clientY:center.y},state),zoom:state.zoom.value,distance};
 }
 function down(event:PointerEvent){
  if(!(event.target instanceof Element)||!event.target.closest('canvas.interactive,[data-notes-lasso]'))return;
  if(event.pointerType==='pen'){pens.add(event.pointerId);active.clear();anchor();return;}
  if(event.pointerType!=='touch'||!controller.api.getAppState().penMode)return;
  event.preventDefault();event.stopImmediatePropagation();
  caught.add(event.pointerId);
  try{event.target.setPointerCapture?.(event.pointerId);}catch{}
  if(pens.size||active.size>=2)return;
  active.set(event.pointerId,{x:event.clientX,y:event.clientY});anchor();
 }
 function move(event:PointerEvent){
  if(event.pointerType!=='touch'||!caught.has(event.pointerId))return;
  event.preventDefault();event.stopImmediatePropagation();
  if(!active.has(event.pointerId)||!origin||pens.size)return;
  active.set(event.pointerId,{x:event.clientX,y:event.clientY});
  const {center,distance}=points(),state=controller.api.getAppState();
  const value=Math.min(30,Math.max(.1,origin.zoom*(origin.distance?distance/origin.distance:1))) as Viewport['zoom']['value'];
  next={zoom:{value},scrollX:(center.x-state.offsetLeft)/value-origin.scene.x,scrollY:(center.y-state.offsetTop)/value-origin.scene.y};
  if(!frame)frame=requestAnimationFrame(flush);
 }
 function up(event:PointerEvent){
  if(pens.delete(event.pointerId))return;
  if(!caught.delete(event.pointerId))return;
  event.preventDefault();event.stopImmediatePropagation();
  if(!active.delete(event.pointerId))return;
  cancelAnimationFrame(frame);flush();anchor();
 }
 const hostOptions={capture:true,passive:false};
 host.addEventListener('pointerdown',down,hostOptions);
 host.addEventListener('pointermove',move,hostOptions);
 window.addEventListener('pointerup',up,hostOptions);
 window.addEventListener('pointercancel',up,hostOptions);
 return ()=>{
  cancelAnimationFrame(frame);
  host.removeEventListener('pointerdown',down,true);
  host.removeEventListener('pointermove',move,true);
  window.removeEventListener('pointerup',up,true);
  window.removeEventListener('pointercancel',up,true);
 };
}
