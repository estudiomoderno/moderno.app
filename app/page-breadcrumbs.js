/* Finance toolbar presentation. Existing router, permissions and draft guards remain authoritative. */
var ModernoPageBreadcrumbs=(()=>{
 'use strict';
 let enabled=true,financeBar=null,financeComponent=null,originalFinance=true,nativeFinance=null;
 let budgetMode='quotes';
 const media=window.matchMedia('(min-width:1100px)');
 const finance=[
  {view:'informes',label:'Resumen'},
  {view:'facturas',label:'Ventas'},
  {view:'contabilidad',label:'Gastos'},
  {view:'presupuestos',label:'Presupuestos'},
  {view:'prevision',label:'Previsión'}
 ];
 const financeViews=['informes','presupuestos','facturas','contabilidad','prevision'];
 const allowed=()=>finance.filter(item=>canView(item.view)&&document.querySelector('aside.sidebar .nav-item[data-view="'+item.view+'"]'));
 const financial=()=>financeViews.includes(state.view);
 function clearFinance(){financeComponent?.unmount();financeComponent=null;financeBar?.remove();financeBar=null;}
 function navigate(view){
  if(document.querySelector('.overlay.open,dialog[open]')){toast('Guarda o cancela la edición antes de cambiar de sección.');return false;}
  if(view==='facturas'||view==='presupuestos')return openFinanceListing(view);
  if(canView(view)){go(view);return state.view===view;}
  return false;
 }
 function search(value){state.financeSearch=String(value||'');render();}
 function allowsProjectBudget(){return canView('presupuestos')&&canView('informes')&&canView('proyectos');}
 function selectBudgetMode(mode){
  if(!allowsProjectBudget()||state.view!=='presupuestos'||state.qView==='nuevo'||!['quotes','projects'].includes(mode))return false;
  if(budgetMode!==mode){budgetMode=mode;render();}
  return true;
 }
 function newQuote(){
  if(document.querySelector('.overlay.open,dialog[open]')){toast('Guarda o cancela la edición antes de crear un presupuesto.');return false;}
  if(draftEditing()&&draftDirty()){draftExitModal('presupuestos',undefined,newQuote);return false;}
  if(state.view==='presupuestos'&&state.qView==='nuevo')return true;
  budgetMode='quotes';state.qView='nuevo';state.draft=null;
  if(state.view==='presupuestos')render();else go('presupuestos');setTimeout(safeRefresh,0);return state.view==='presupuestos';
 }
 function newInvoice(){
  if(document.querySelector('.overlay.open,dialog[open]')){toast('Guarda o cancela la edición antes de crear una factura.');return false;}
  if(draftEditing()&&draftDirty()){draftExitModal('facturas',undefined,newInvoice);return false;}
  if(state.view==='facturas'&&state.fView==='nuevo')return true;
  state.fView='nuevo';state.draft=null;
  if(state.view==='facturas')render();else go('facturas');setTimeout(safeRefresh,0);return state.view==='facturas';
 }
 function newExpense(){
  if(document.querySelector('.overlay.open,dialog[open]')){toast('Guarda o cancela la edición antes de registrar un gasto.');return false;}
  return ModernoExpenseSheet.open();
 }
 function openGenerator(view){
  if(!canView(view))return false;
  if(view==='facturas')return newInvoice();
  if(view==='contabilidad')return newExpense();
  if(view==='presupuestos')return newQuote();
  return false;
 }
 function createDocument(){return openGenerator(['informes','prevision'].includes(state.view)?'presupuestos':state.view);}
 function createLabel(){
  if(state.view==='facturas')return 'Nueva factura';
  if(state.view==='contabilidad'&&ModernoExpenseSheet.allowed())return 'Nuevo gasto';
  if(['informes','presupuestos','prevision'].includes(state.view))return 'Nuevo presupuesto';
  return '';
 }
 async function share(){
  const data={title:'Finanzas · Moderno.app',text:'Finanzas de Moderno.app',url:location.href};
  if(navigator.share){try{await navigator.share(data);return;}catch(error){if(error?.name==='AbortError')return;}}
  try{await navigator.clipboard.writeText(data.url);toast('Enlace de Finanzas copiado');}catch{toast('No se ha podido compartir el enlace');}
 }
 function syncNative(active){
  const head=document.querySelector('#ngFin>.nav-head');if(!head)return;
  if(active&&!nativeFinance){
   const label=head.querySelector('.nav-group-label'),chevron=head.querySelector('.chev');
   nativeFinance={head,label,chevron,text:label.textContent,hidden:chevron.hidden,expanded:head.getAttribute('aria-expanded'),onclick:head.onclick};
   label.textContent='Finanzas';chevron.hidden=true;head.removeAttribute('aria-expanded');
   head.onclick=()=>{const first=allowed()[0];if(first){navigate(first.view);if(financial())document.body.classList.remove('sbopen');}};
  }else if(!active&&nativeFinance){
   const saved=nativeFinance;saved.head.onclick=saved.onclick;saved.label.textContent=saved.text;saved.chevron.hidden=saved.hidden;
   if(saved.expanded===null)saved.head.removeAttribute('aria-expanded');else saved.head.setAttribute('aria-expanded',saved.expanded);nativeFinance=null;
  }
  document.body.classList.toggle('finance-navigation',active);
 }
 function fallbackFinance(sections){
  financeBar.replaceChildren();
  const toolbar=document.createElement('div');toolbar.className='finance-fallback-toolbar';
  const sectionsRow=document.createElement('div');sectionsRow.className='finance-fallback-sections';
  const tabs=document.createElement('nav');tabs.className='finance-fallback';tabs.setAttribute('aria-label','Secciones de Finanzas');sectionsRow.append(tabs);
  financeBar.append(sectionsRow);
  const symbols={informes:'▦',facturas:'▧',presupuestos:'▤',contabilidad:'▥',prevision:'◷'};
  sections.forEach(item=>{const b=document.createElement('button');b.type='button';b.dataset.financeView=item.view;const icon=document.createElement('span');icon.className='finance-fallback-icon';icon.setAttribute('aria-hidden','true');icon.textContent=symbols[item.view]||'•';b.append(icon,document.createTextNode(item.label));if(state.view===item.view)b.setAttribute('aria-current','page');b.addEventListener('click',()=>navigate(item.view));tabs.append(b);});
  const finder=document.createElement('div');finder.className='finance-fallback-search';finder.setAttribute('role','search');finder.setAttribute('aria-label','Buscar en Finanzas');
  const label=document.createElement('button');label.type='button';label.textContent='Buscar';
  const input=document.createElement('input');input.id='finance-search';input.type='search';input.value=state.financeSearch||'';input.placeholder='Factura, presupuesto, cliente o proyecto';input.setAttribute('aria-label','Buscar en Finanzas');label.addEventListener('click',()=>input.focus());input.addEventListener('input',()=>search(input.value));finder.append(label,input);toolbar.append(finder);
  const actionLabel=createLabel();
  if(actionLabel){const create=document.createElement('button');create.type='button';create.className='finance-fallback-new';create.textContent='+ '+actionLabel;create.addEventListener('click',createDocument);toolbar.append(create);}
  const send=document.createElement('button');send.type='button';send.className='finance-fallback-share';send.setAttribute('aria-label','Compartir Finanzas');send.title='Compartir';send.textContent='↗';send.addEventListener('click',share);toolbar.append(send);financeBar.append(toolbar);
  if(state.view==='presupuestos'&&state.qView!=='nuevo'&&allowsProjectBudget()){
   const views=document.createElement('nav');views.className='finance-fallback';views.setAttribute('aria-label','Vistas de presupuestos');
   for(const [id,label] of [['quotes','Documentos'],['projects','Seguimiento por proyecto']]){
    const item=document.createElement('button');item.type='button';item.textContent=label;item.setAttribute('aria-pressed',String(id===budgetMode));
    item.addEventListener('click',()=>selectBudgetMode(id));views.append(item);
   }
   financeBar.append(views);
  }
 }
 function placeFinanceBar(view){
  const main=view.parentElement;
  if(main?.parentElement?.matches('[data-reui-workspace]')){
   if(financeBar.nextElementSibling!==main)main.before(financeBar);
  }else if(financeBar.parentElement!==view)view.prepend(financeBar);
 }
 function refreshFinance(){
  const availableSections=allowed();
  const navActive=enabled&&availableSections.length>0&&!_accessLoading&&!['portalcli','portalobra'].includes(state.view);
  const sections=navActive&&financial()&&canView(state.view)?availableSections:null;
  syncNative(navActive);
  if(!sections?.length){clearFinance();return;}
  const view=document.querySelector('#view');if(!view){clearFinance();return;}
  if(!financeBar){
   financeBar=document.createElement('div');financeBar.id='page-route-bar';financeBar.className='is-finance';placeFinanceBar(view);
   if(originalFinance&&window.ModernoProfileComponent?.mountFinanceToolbar){
    const host=document.createElement('span');host.className='route-component-host';financeBar.append(host);
    financeComponent=ModernoProfileComponent.mountFinanceToolbar(host,()=>{originalFinance=false;clearFinance();queueMicrotask(safeRefresh);});
   }
  }else placeFinanceBar(view);
  const props={finance:sections,current:state.view,search:state.financeSearch||'',actionLabel:createLabel(),onNavigate:navigate,onSearch:search,onCreate:createDocument,onShare:share,
   budgetMode:state.view==='presupuestos'&&state.qView!=='nuevo'&&allowsProjectBudget()?budgetMode:null,onBudgetMode:selectBudgetMode};
  if(financeComponent)financeComponent.update(props);else fallbackFinance(sections);
 }
 function safeRefresh(){try{refreshFinance();}catch(error){clearFinance();syncNative(false);enabled=false;if(document.body.classList.contains('desktop-shell'))ModernoDesktopShell.setEnabled(false);console.warn('Ruta superior desactivada; se conserva la navegación original.',error);}}
 const originalRender=render;render=function(){
  const active=document.activeElement;
  const focused=financeBar?.contains(active)?active.shadowRoot?.activeElement||active:null;
  const result=originalRender.apply(this,arguments);
  safeRefresh();
  // The main renderer replaces #view content. Restore focus within the reused toolbar.
  if(focused&&financeBar&&document.activeElement===document.body){
   const replacement=focused.isConnected?focused:financeBar.querySelector(
    focused.id==='finance-search'?'#finance-search':focused.closest('[aria-label="Vistas de presupuestos"]')?'[aria-pressed="true"]':'[aria-current="page"]'
   );
   replacement?.focus({preventScroll:true});
  }
  return result;
 };
 const originalEnable=ModernoDesktopShell.setEnabled;ModernoDesktopShell.setEnabled=function(){const result=originalEnable.apply(this,arguments);safeRefresh();return result;};
 document.addEventListener('moderno:app-shell',safeRefresh);
 media.addEventListener('change',safeRefresh);safeRefresh();
 return {refresh:safeRefresh,openGenerator,selectBudgetMode,resetBudgetMode(){budgetMode='quotes';},projectBudgetSelected:()=>budgetMode==='projects',setEnabled(value){enabled=value===true;safeRefresh();}};
})();
