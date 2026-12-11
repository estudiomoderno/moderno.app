(function(global){
 'use strict';
 let mounted=null;
 let queryOwner=null;
 const queries=new Map();
 const sortings=new Map();
 let forecast=null;
 let summary=null;
 let focusSummaryPeriod=false;
 const mobile=global.matchMedia('(max-width: 900px)');

 function clear(){
  if(!mounted)return;
  try{mounted.component?.unmount();}catch(error){}
  mounted=null;
 }

 function sync(){
  syncForecast();
  syncSummary();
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
   if(owner!==queryOwner){queryOwner=owner;queries.clear();sortings.clear();}
   data.initialQuery=queries.get(book);
   data.onQueryChange=query=>{queries.set(book,query);};
   data.initialSorting=sortings.get(book);
   data.onSortChange=sorting=>{sortings.set(book,sorting);};
  }
  mounted.component.update({...data,onProject:projectId=>{
   const id=(state.projects||[]).find(project=>String(project.id)===String(projectId))?.id;
   if(id==null||!canView('proyectos')||book!=='quotes'&&!canView('informes'))return;
   go('proyecto',id);
   if(state.view==='proyecto'&&state.currentProject===id)projTab('fin');
  }});
 }

 function clearSummary(){
  const previous=summary;
  summary=null;
  previous?.component?.unmount();
  previous?.dashboard?.unmount();
 }

 function syncSummary(){
  const host=document.querySelector('[data-finance-summary-dashboard]');
  if(summary?.host===host)return;
  clearSummary();
  if(!host||!canView('informes')){focusSummaryPeriod=false;return;}
  const chartsHost=host.querySelector('[data-finance-summary-charts]');
  const entry={host,component:null,dashboard:null};
  summary=entry;
  const canOpen=view=>view==='proyecto'?canView('proyectos')&&canView('proyecto')&&_accessRole!=='colaborador':canView(view);
  function onOpen(view,projectId){
   if(summary!==entry||state.view!=='informes'||!canOpen(view))return;
   if(document.querySelector('.overlay.open,dialog[open]'))return;
   if(view!=='proyecto'){go(view);return;}
   const project=byBrand(state.projects||[]).find(p=>String(p.id)===projectId&&!p.tpl&&p.status!=='Archivado');
   if(!project)return;
   go('proyecto',project.id);
   if(state.view==='proyecto'&&state.currentProject===project.id)projTab('fin');
  }
  const current=()=>summary===entry&&host.isConnected&&state.view==='informes'&&canView('informes');
  const chartError=()=>queueMicrotask(()=>{
   if(summary!==entry||!chartsHost.isConnected)return;
   entry.component?.unmount();
   entry.component=null;
   const message=document.createElement('p');
   message.setAttribute('role','status');
   message.textContent='Los gráficos no están disponibles en este momento.';
   const fallback=chartsHost.cloneNode(false);
   fallback.replaceChildren(message);
   chartsHost.replaceWith(fallback);
  });
  const dashboardError=()=>queueMicrotask(()=>{
   if(summary!==entry||entry.host!==host||!host.isConnected)return;
   entry.dashboard?.unmount();
   entry.dashboard=null;
   const fallback=host.cloneNode(false);
   fallback.append(...host.childNodes);
   host.replaceWith(fallback);
   entry.host=fallback;
  });
  import('/brand/finance-summary/charts.js?v=2085').then(module=>{
   if(!current())return;
   const dashboard=JSON.parse(host.dataset.financeSummaryDashboard);
   const refocus=focusSummaryPeriod;
   focusSummaryPeriod=false;
   try{
    entry.dashboard=module.mountDashboard(host,{...dashboard,onPeriodChange:value=>{
     if(!current()||!dashboard.options.some(option=>option.value===value))return;
     state.financeSummaryPeriod=value;
     focusSummaryPeriod=true;
     render();
    }},dashboardError,refocus);
   }catch(error){dashboardError();}
   const data=JSON.parse(chartsHost.dataset.financeSummaryCharts);
   chartsHost.replaceChildren();
   entry.component=module.mount(chartsHost,{...data,format:fmt,locale:APP_LOCALE(),canOpen,onOpen},chartError);
  }).catch(chartError);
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
 global.render=function(){clear();clearSummary();const result=previous.apply(this,arguments);sync();return result;};
 sync();
 mobile.addEventListener('change',syncForecast);
 global.ModernoFinanceGrid={refresh:sync,clear};
})(window);
