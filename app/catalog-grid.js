/* Keep the ReUI catalog mounted through same-study renders. */
(() => {
 'use strict';
 let mounted=null;
 function clear(){
  if(mounted)mounted.component?.unmount();
  mounted=null;
 }
 function fallback(host){
  if(mounted?.host!==host)return;
  clear();
  host.outerHTML=CatalogUI.legacyView();
 }
 function sync(){
  const placeholder=document.querySelector('[data-service-catalog]');
  const mount=window.ModernoProfileComponent?.mountServiceCatalog;
  if(!placeholder||!mount){clear();return;}
  const scope=JSON.stringify([ESTUDIO_ID,state.sessionUser?.id,state.brandFilter]);
  if(mounted?.scope===scope&&mounted.host!==placeholder)placeholder.replaceWith(mounted.host);
  if(mounted?.scope!==scope){
   clear();
   mounted={host:placeholder,scope,component:null};
   try{mounted.component=mount(placeholder,()=>queueMicrotask(()=>fallback(placeholder)));}
   catch(error){fallback(placeholder);return;}
  }
  mounted.component.update(CatalogUI.gridData());
 }
 const original=window.render;
 window.render=function(){const result=original.apply(this,arguments);sync();return result;};
 sync();
})();
