(function(global){
 'use strict';
 let mounted=null;
 let quoteOwner=null, quoteQuery;

 function clear(){
  if(!mounted)return;
  try{mounted.component?.unmount();}catch(error){}
  mounted=null;
 }

 function sync(){
  const host=document.querySelector('.finance-reui-grid-host');
  if(!host){clear();return;}
  const budget=host.hasAttribute('data-finance-grid-budget');
  const book=host.getAttribute('data-finance-grid-book');
  if(!budget&&(!book||typeof global.financeGridComponentData!=='function')){clear();return;}
  const profile=global.ModernoProfileComponent;
  const mount=budget?profile?.mountProjectFinanceGrid:profile?.mountFinanceGrid;
  if(!mount){host.innerHTML='<div class="finance-empty"><b>La tabla no está disponible</b><span>Actualiza la página para cargar el componente.</span></div>';return;}
  if(mounted?.host!==host){
   clear();
   const entry={host,component:null};mounted=entry;
   const recover=()=>queueMicrotask(()=>{if(mounted!==entry)return;clear();host.innerHTML='<div class="finance-empty"><b>No se ha podido cargar la tabla</b><span>Vuelve a abrir esta sección.</span></div>';});
   try{entry.component=mount(host,recover);}catch(error){recover();return;}
  }
  const data=budget?global.financeProjectBudgetData():global.financeGridComponentData(book);
  if(book==="quotes"){
   const owner=JSON.stringify([ESTUDIO_ID,state.sessionUser?.id,state.brandFilter]);
   if(owner!==quoteOwner){quoteOwner=owner;quoteQuery=undefined;}
   data.initialQuery=quoteQuery;
   data.onQueryChange=query=>{quoteQuery=query;};
  }
  mounted.component.update({...data,onProject:projectId=>{
   const id=(state.projects||[]).find(project=>String(project.id)===String(projectId))?.id;
   if(id==null||!canView('proyectos')||book!=='quotes'&&!canView('informes'))return;
   go('proyecto',id);
   if(state.view==='proyecto'&&state.currentProject===id)projTab('fin');
  }});
 }

 const previous=global.render;
 global.render=function(){clear();const result=previous.apply(this,arguments);sync();return result;};
 sync();
 global.ModernoFinanceGrid={refresh:sync,clear};
})(window);
