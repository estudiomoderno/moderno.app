import * as React from 'react';
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
export function mountComponent(host:HTMLElement,Component:React.ComponentType<any>,onError?:()=>void,onReady?:()=>void){
 const shadow=host.attachShadow({mode:'open'});
 const sheet=document.createElement('link');sheet.rel='stylesheet';sheet.href='/brand/reui/team-profile.css?v=2046';
 const frame=document.createElement('div');frame.className='style-nova';
 const content=document.createElement('div'),portals=document.createElement('div');portals.className='reui-portals';frame.append(content,portals);
 host.style.visibility='hidden';let revealed=false;const reveal=()=>{if(revealed)return;revealed=true;host.style.visibility='';host.dataset.reuiReady='true';onReady?.();};
 sheet.addEventListener('load',reveal);sheet.addEventListener('error',()=>onError?.());shadow.append(sheet,frame);queueMicrotask(()=>{if(sheet.sheet)reveal();});
 const root=createRoot(content,{onUncaughtError:()=>{console.warn('Perfil ReUI no disponible; se recupera el menú anterior.');onError?.();}});
 const theme=()=>{const dark=document.body.classList.contains('dark');host.classList.toggle('dark',dark);frame.classList.toggle('dark',dark);};
 const observer=new MutationObserver(theme);observer.observe(document.body,{attributes:true,attributeFilter:['class']});theme();
 return {update(props:any){flushSync(()=>root.render(<Component {...props} container={portals}/>));},unmount(){observer.disconnect();flushSync(()=>root.unmount());}};
}
