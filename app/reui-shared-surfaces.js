window.ModernoSharedSurfaces=(()=>{
 const sections=new Map();
 let confirmation;

 function refresh(){
  for(const [element,component] of sections){
   if(element.isConnected)continue;
   component.unmount();sections.delete(element);
  }
  const mount=window.ModernoProfileComponent?.mountSharedSurfaces;
  if(!mount)return;
  for(const host of document.querySelectorAll('[data-shared-surface]')){
   if(sections.has(host))continue;
   const fallback=host.nextElementSibling;
   const kind=host.dataset.sharedSurface;
   const props=kind==='utilities'?{kind,onCalculate:utilCalc}:{kind,title:host.dataset.surfaceTitle};
   const recover=()=>queueMicrotask(()=>{
    sections.get(host)?.unmount();sections.delete(host);host.remove();
    if(fallback)fallback.hidden=false;
   });
   try{
    const component=mount(host,recover,()=>{if(host.isConnected&&fallback)fallback.hidden=true;});
    sections.set(host,component);component.update(props);
   }catch{recover();}
  }
 }

 function closeConfirm(){
  const entry=confirmation;confirmation=null;
  if(!entry)return;
  entry.component?.unmount();entry.host.remove();
  entry.overlay.classList.remove('reui-confirm-overlay');
  entry.box.classList.remove('reui-confirm-fallback');entry.box.removeAttribute('aria-hidden');
 }

 function confirm(label,extraLabel,overlay,box,actions){
  const mount=window.ModernoProfileComponent?.mountSharedSurfaces;
  if(!mount||!/^(eliminar|borrar|vaciar|quitar|retirar|desconectar|cancelar invitaci[oó]n)\b/i.test(label))return;
  const description=box.querySelector('[data-shared-confirm-message]');
  if(!description)return;
  const plaintext=description.cloneNode(true);
  plaintext.querySelectorAll('br').forEach(line=>line.replaceWith('\n'));
  queueMicrotask(()=>{
   if(!description.isConnected||!overlay.classList.contains('open')||document.querySelector('.shopping-delete-host'))return;
   const host=document.createElement('span');host.className='reui-confirm-host';document.body.append(host);
   const entry={host,overlay,box,component:null};confirmation=entry;
   const active=()=>confirmation===entry&&description.isConnected&&overlay.classList.contains('open');
   const ready=()=>{
    if(!active())return;
    overlay.classList.add('reui-confirm-overlay');box.classList.add('reui-confirm-fallback');box.setAttribute('aria-hidden','true');
    entry.component.update({kind:'confirm',message:plaintext.textContent,label,extraLabel,
     onCancel:()=>{if(active())actions.cancel();},onConfirm:()=>{if(active())actions.confirm();},onExtra:()=>{if(active())actions.extra();}});
   };
   const recover=()=>queueMicrotask(()=>{if(active()){closeConfirm();box.focus({preventScroll:true});}});
   try{entry.component=mount(host,recover,ready);}catch{recover();}
  });
 }

 const previousRender=render;
 render=function(...args){const result=previousRender.apply(this,args);refresh();return result;};
 refresh();
 return {confirm,closeConfirm};
})();
