(function(global){
 'use strict';
 let mounted=null;
 let queryOwner=null;
 const queries=new Map();
 let forecast=null;
 const mobile=global.matchMedia('(max-width: 900px)');

 function clear(){
  if(!mounted)return;
  try{mounted.component?.unmount();}catch(error){}
  mounted=null;
 }

 function sync(){
  syncForecast();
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
  if(book){
   const owner=JSON.stringify([ESTUDIO_ID,state.sessionUser?.id,state.brandFilter]);
   if(owner!==queryOwner){queryOwner=owner;queries.clear();}
   data.initialQuery=queries.get(book);
   data.onQueryChange=query=>{queries.set(book,query);};
  }
  mounted.component.update({...data,onProject:projectId=>{
   const id=(state.projects||[]).find(project=>String(project.id)===String(projectId))?.id;
   if(id==null||!canView('proyectos')||book!=='quotes'&&!canView('informes'))return;
   go('proyecto',id);
   if(state.view==='proyecto'&&state.currentProject===id)projTab('fin');
  }});
 }

 function syncForecast(){
  const host=mobile.matches?document.querySelector('[data-finance-forecast-overview]'):null;
  if(forecast?.host===host)return;
  if(forecast){
   forecast.component.unmount();
   delete forecast.host.dataset.reuiReady;
   forecast.host.replaceChildren();
   forecast=null;
  }
  const mount=global.ModernoProfileComponent?.mountFinanceOverview;
  if(!host||!mount)return;
  const container=document.createElement('span');
  container.style.display='block';
  host.replaceChildren(container);
  const component=mount(container,()=>{delete host.dataset.reuiReady;},()=>{host.dataset.reuiReady='true';});
  forecast={host,component};
  component.update({cards:JSON.parse(host.dataset.financeForecastOverview),highlightTotal:true});
 }

 const previous=global.render;
 global.render=function(){clear();const result=previous.apply(this,arguments);sync();return result;};
 sync();
 mobile.addEventListener('change',syncForecast);
 global.ModernoFinanceGrid={refresh:sync,clear};
})(window);
