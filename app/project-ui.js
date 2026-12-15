function projectUiIcon(name,className=''){return typeof uiIcon==='function'?uiIcon(name,className):`<span class="svgi ui-icon-asset ${className}" data-ui-icon="${name}" aria-hidden="true"></span>`;}
function projectCurrencySymbol(){return (CURR[state.account?.currency]||CURR.EUR).s;}
function shoppingClientCollaborationEnabled(project){return project?.clientShoppingCollaboration===true;}
function shoppingClientCollaborationToggle(pid){
 if(_accessLoading||myAccessLevel()!=='owner'||!canView('proyecto')){toast('Solo un administrador puede cambiar la colaboración con el cliente.');return false;}
 const project=state.projects.find(project=>project.id===pid);if(!project)return false;
 project.clientShoppingCollaboration=!shoppingClientCollaborationEnabled(project);
 persistSoon();cloudFlush();render();
 toast(project.clientShoppingCollaboration?'El cliente ya puede añadir productos a las listas compartidas.':'La colaboración está desactivada. Los productos añadidos se conservan.');
 return true;
}
/* Uiverse.io by vinodjangid07: supplied button design, scoped to the shopping overview. */
function shoppingListActions(pid){
 const project=state.projects.find(project=>project.id===pid),collaboration=shoppingClientCollaborationEnabled(project);
 const icons={create:'anadir-mas',export:'descargar',print:'imprimir',collaborate:'colaborar-con-cliente'};
 const actions=[['create','Nueva lista',`newRoom(${pid},'estancia','Nueva lista')`],['export','Descargar',`shoppingListExport(${pid})`],['print','Imprimir',`exportListsModal(${pid},'pdf',true)`]];
 if(myAccessLevel()==='owner')actions.push(['collaborate',collaboration?'Desactivar colaboración con cliente':'Colaborar con cliente',`shoppingClientCollaborationToggle(${pid})`]);
 return `<div class="shopping-actions" role="group" aria-label="Acciones de listas de compra">${actions.map(([key,label,action])=>`<button type="button" class="${key==='create'?'btn btn-dark':'shopping-action'} ${key==='collaborate'&&collaboration?'is-active':''}" data-shopping-action="${key}" aria-label="${label}" title="${label}" ${key==='collaborate'?`aria-pressed="${collaboration}"`:''} onclick="${action}">${projectUiIcon(icons[key],'shopping-action-icon')}${key==='create'?` ${label}`:''}</button>`).join('')}</div>`;
}
function shoppingListExport(pid){exportListsModal(pid);}

function shoppingListGroups(project){
 const groups=[['estancia','Estancias','Nueva lista'],['pav','Pavimentos y Revestimientos','Nueva lista de pavimentos'],['otra','Otras listas','Añadir otra lista']];
 const rooms=(project.rooms||[]).map((room,index)=>{
  const items=(room.sections||[]).flatMap(section=>section.items||[]);
  const icon=Object.hasOwn(RICONS,room.icon)?rico(room.icon):rico('sofa');
  const images=items.flatMap(item=>[item.img,...(item.files||[]).filter(file=>file?.type?.startsWith('image/')).map(fileSrc)]);
  return {id:String(room.id),kind:room.kind||'estancia',index,name:room.name||'Lista',icon,count:items.length,images:[...new Set(images.filter(image=>typeof image==='string'&&image.trim()))]};
 });
 return groups.map(([kind,label,addLabel])=>({kind,label,addLabel,rooms:rooms.filter(room=>room.kind===kind)})).filter(group=>group.kind==='estancia'||group.rooms.length);
}

function shoppingListOverview(project){
 const escape=ModernoDaily.escape, pid=project.id, groups=shoppingListGroups(project), canMove=shoppingRoomsMoveAllowed();
 const count=groups.reduce((sum,group)=>sum+group.rooms.reduce((n,room)=>n+room.count,0),0);
 const total=(project.rooms||[]).reduce((sum,room)=>sum+roomTotal(room),0);
 return `<div class="dl shopping-list-overview">
  <div class="shopping-index-native">
   <div class="shopping-list-header"><h2 class="sec" style="margin:0">Listas de compra</h2>${shoppingListActions(pid)}</div>
   ${groups.map(group=>`${group.kind==='estancia'?'':`<div class="dl-ghead"><b>${group.label}</b><button type="button" class="btn btn-ghost" onclick="newRoom(${pid},'${group.kind}')">${group.addLabel}</button></div>`}
    <div class="dl-grid">${group.rooms.map(room=>{
     const name=escape(room.name), label=`${room.count} producto${room.count===1?'':'s'}`, index=room.index;
     return `<div class="dl-card shopping-list-native-card" data-shopping-room-index="${index}">
      <button type="button" class="shopping-list-native-open" aria-label="Abrir ${name}" onclick="shoppingListOpen(${index})">
       <span class="dl-mosaic">${room.images.length?room.images.slice(0,5).map(source=>`<span class="t s">${shoppingImageHtml(source)}</span>`).join(''):`<span aria-hidden="true">${room.icon}</span>`}</span>
       <span class="dl-cfoot"><strong class="dl-name">${name}</strong><span>${label}</span></span>
      </button>
      ${canMove?`<button type="button" class="shopping-room-grip" aria-label="Mover ${name}" onpointerdown="shoppingRoomsMoveStart(event,${index})" onkeydown="shoppingRoomsMoveKey(event,${index})">⠿</button>`:''}
     </div>`;
    }).join('')}</div>`).join('')}
   ${(project.rooms||[]).length?'':'<p>Aún no hay listas de compra.</p>'}
  </div>
  ${(project.rooms||[]).length?`<div class="dl-budget" style="margin-top:24px">
   <div><span class="dl-lab">Presupuesto del Proyecto</span><div style="font-size:11px;color:var(--dl-soft);margin-top:3px">${count} producto${count===1?'':'s'}</div></div>
   <button type="button" class="shopping-quote" title="Crea un presupuesto con las fichas del proyecto, agrupadas por estancia" onclick="listToQuote(${pid})"><span class="shopping-quote-paper" aria-hidden="true">${ico('presupuestos')}</span><span>Generar presupuesto</span><span class="shopping-quote-arrow" aria-hidden="true">→</span></button>
   <b class="dl-num">${fmt(total)}</b>
  </div>`:''}
 </div>`;
}

function shoppingListOpen(index){
 if(state.view!=='proyecto'||projectTabKey(state.projTab)!=='listas'||!canView('proyecto')||_accessLoading)return;
 const project=state.projects.find(item=>item.id===state.currentProject),room=project?.rooms?.[index];
 if(room)openRoom(project.id,room.id);
}

function shoppingListIndexMount(panel,project,mount){
 const legacy=panel.querySelector('.shopping-index-native'),target=document.createElement('div');
 if(!legacy)return;
 target.className='shopping-list-index-host';legacy.before(target);
 const owner=shoppingProductIdentity();
 const valid=()=>target.isConnected&&state.view==='proyecto'&&projectTabKey(state.projTab)==='listas'&&state.currentProject===project.id&&owner===shoppingProductIdentity()&&!_accessLoading&&canView('proyecto')&&!document.querySelector('.overlay.open,dialog[open],[data-shopping-panel]');
 mount(target,{kind:'project-shopping-index',native:legacy,groups:shoppingListGroups(project),canMove:shoppingRoomsMoveAllowed(),collaboration:shoppingClientCollaborationEnabled(project),loadImage:(image,source)=>fileLoadProductImage(image,source,{quiet:true}),
  onOpen:index=>{if(valid())shoppingListOpen(index);},
  onCreate:kind=>{if(valid())newRoom(project.id,kind,kind==='estancia'?'Nueva lista':undefined);},
  onExport:()=>{if(valid())shoppingListExport(project.id);},
  onPrint:()=>{if(valid())exportListsModal(project.id,'pdf',true);},
  onCollaborate:myAccessLevel()==='owner'?()=>{if(valid())shoppingClientCollaborationToggle(project.id);}:null,
  onMove:(event,index)=>{if(valid()){if(event.type==='keydown')shoppingRoomsMoveKey(event,index);else shoppingRoomsMoveStart(event,index);}},
 });
}
function shoppingClientProductBadge(item){return item?.clientAdded===true?'<span class="shopping-client-added">Añadido por el cliente</span>':'';}
/* Project presentation. Existing editors and persistence remain the source of truth. */
function projectTabKey(key){return key==='resumen'?'proyecto':key==='chat'?'cliente':key;}
function projectMoreIcon(){return projectUiIcon('mas-opciones');}
function projectClientAvatar(p){
 if(!p.client)return '';
 const E=ModernoDaily.escape,initials=String(p.client).trim().split(/\s+/).slice(0,2).map(n=>n[0]).join('').toUpperCase();
 return `<span class="project-client-avatar" tabindex="0" aria-label="Cliente: ${E(p.client)}" data-client="${E(p.client)}" title="${E(p.client)}"><span aria-hidden="true">${E(initials)}</span><span class="project-avatar-tooltip" role="tooltip">${E(p.client)}</span></span>`;
}
function projectOpen(id){if(typeof ModernoProjectWorkspace==='object'&&ModernoProjectWorkspace.active())return ModernoProjectWorkspace.open(id);go('proyecto',id);if(state.projTab!=='planos')projTab('planos');}
function projectsArchivedToggle(){state.showArchived=!state.showArchived;render();projectsFadeRows();}
function projectFinanceIcon(){return '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="svgi" aria-hidden="true"><path stroke="none" d="M0 0h24v24H0z" fill="none" /><path d="M17.1 8.648a.568 .568 0 0 1 -.761 .011a5.682 5.682 0 0 0 -3.659 -1.34c-1.102 0 -2.205 .363 -2.205 1.374c0 1.023 1.182 1.364 2.546 1.875c2.386 .796 4.363 1.796 4.363 4.137c0 2.545 -1.977 4.295 -5.204 4.488l-.295 1.364a.557 .557 0 0 1 -.546 .443h-2.034l-.102 -.011a.568 .568 0 0 1 -.432 -.67l.318 -1.444a7.432 7.432 0 0 1 -3.273 -1.784v-.011a.545 .545 0 0 1 0 -.773l1.137 -1.102c.214 -.2 .547 -.2 .761 0a5.495 5.495 0 0 0 3.852 1.5c1.478 0 2.466 -.625 2.466 -1.614c0 -.989 -1 -1.25 -2.886 -1.954c-2 -.716 -3.898 -1.728 -3.898 -4.091c0 -2.75 2.284 -4.091 4.989 -4.216l.284 -1.398a.545 .545 0 0 1 .545 -.432h2.023l.114 .012a.544 .544 0 0 1 .42 .647l-.307 1.557a8.528 8.528 0 0 1 2.818 1.58l.023 .022c.216 .228 .216 .569 0 .773l-1.057 1.057" /></svg>';}
function shoppingRoomActions(pid,rid){
 const actions=[['settings','Ajustes de la lista',`roomMenu(${pid},${rid})`,'ajustes'],['export','Exportar lista','exportRoomModal()','exportar'],['delete','Eliminar lista',`shoppingRoomDelete(${pid},${rid})`,'eliminar']];
 return `<div class="shopping-actions" role="group" aria-label="Acciones de la lista">${actions.map(([key,label,action,icon])=>`<button type="button" class="shopping-action shopping-room-${key}" title="${label}" aria-label="${label}" onclick="${action}">${projectUiIcon(icon,'shopping-action-icon')}</button>`).join('')}</div>`;
}
function shoppingRoomPickerHtml(project,current){
 const E=ModernoDaily.escape;
 return `<div class="shopping-room-picker">
  <h2 class="sec"><button type="button" id="shopping-room-trigger" class="shopping-room-trigger" aria-label="Cambiar lista: ${E(current.name)}" aria-haspopup="menu" aria-expanded="false" aria-controls="shopping-room-menu" onclick="shoppingRoomPickerToggle()">
   <span class="shopping-room-current-icon" aria-hidden="true">${rico(current.icon)}</span><span class="shopping-room-current-name">${E(current.name)}</span><svg class="shopping-room-chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
  </button></h2>
  <div id="shopping-room-menu" class="shopping-room-menu" role="menu" aria-label="Listas de compra del proyecto" hidden>${(project.rooms||[]).map((room,index)=>`<button type="button" role="menuitemradio" aria-checked="${room.id===current.id}" tabindex="-1" data-room-index="${index}" onclick="shoppingRoomChoose(Number(this.dataset.roomIndex))" title="${E(room.name)}"><span class="shopping-room-choice-icon" aria-hidden="true">${rico(room.icon)}</span><span class="shopping-room-choice-name">${E(room.name)}</span><span class="shopping-room-choice-check" aria-hidden="true">${room.id===current.id?'✓':''}</span></button>`).join('')}<div class="shopping-room-menu-separator" role="separator"></div><button type="button" class="shopping-room-create-list" role="menuitem" tabindex="-1" onclick="shoppingRoomCreateList()"><span class="shopping-room-create-icon" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg></span><span class="shopping-room-choice-name">Crear nueva lista</span></button></div>
 </div>`;
}
var shoppingDeleteUi=null;
function shoppingRoomDeleteCleanup(){
 const entry=shoppingDeleteUi;shoppingDeleteUi=null;if(entry){entry.component?.unmount();entry.host.remove();}
 document.getElementById('overlay')?.classList.remove('shopping-delete-overlay');document.getElementById('modalBox')?.classList.remove('shopping-reui-confirm');
}
function shoppingRoomEnhanceDelete(name){
 if(!window.ModernoProfileComponent?.mountShoppingDelete)return;
 const host=document.createElement('span');host.className='shopping-delete-host';document.body.append(host);const entry={host,component:null};shoppingDeleteUi=entry;
 const recover=()=>queueMicrotask(()=>{if(shoppingDeleteUi===entry){shoppingRoomDeleteCleanup();document.getElementById('modalBox')?.focus();}});
 const confirm=_askOk,cancel=_askCancel,current=()=>shoppingDeleteUi===entry&&_askOk===confirm&&_askCancel===cancel;
 const props={name,onCancel:()=>{if(current())askCancelGo();},onConfirm:()=>{if(current())askConfirmGo();}};
 const ready=()=>{if(shoppingDeleteUi!==entry)return;document.getElementById('overlay')?.classList.add('shopping-delete-overlay');document.getElementById('modalBox')?.classList.add('shopping-reui-confirm');entry.component.update(props);};
 try{entry.component=ModernoProfileComponent.mountShoppingDelete(host,recover,ready);}catch(error){recover();}
}
function shoppingRoomsMoveAllowed(){return !_accessLoading&&myAccessLevel()==='owner'&&canView('proyecto');}
function shoppingRoomsMoveContext(index){
 if(!shoppingRoomsMoveAllowed()||state.view!=='proyecto'||projectTabKey(state.projTab)!=='listas'||document.querySelector('.overlay.open,dialog[open]'))return null;
 const p=state.projects.find(p=>p.id===state.currentProject),room=p?.rooms?.[index];
 return room?{p,room,owner:shoppingProductIdentity(),snapshot:p.rooms.slice(),kind:room.kind||'estancia'}:null;
}
function shoppingRoomsMoveCommit(ctx,target,after){
 if(!ctx||!shoppingRoomsMoveAllowed()||shoppingProductIdentity()!==ctx.owner||state.view!=='proyecto'||state.currentProject!==ctx.p.id||projectTabKey(state.projTab)!=='listas'||state.projects.find(p=>p.id===ctx.p.id)!==ctx.p||document.querySelector('.overlay.open,dialog[open]'))return false;
 const rooms=ctx.p.rooms;
 if(rooms.length!==ctx.snapshot.length||rooms.some((r,i)=>r!==ctx.snapshot[i]))return false;
 const group=rooms.filter(r=>(r.kind||'estancia')===ctx.kind),from=group.indexOf(ctx.room),to=group.indexOf(target);
 if(from<0||to<0||from===to)return false;
 const at=to+(after?1:0)-(from<to?1:0);if(at===from)return false;
 group.splice(from,1);group.splice(at,0,ctx.room);
 let i=0;rooms.forEach((r,index)=>{if((r.kind||'estancia')===ctx.kind)rooms[index]=group[i++];});
 render();
 const host=document.querySelector('.shopping-list-index-host'),index=rooms.indexOf(ctx.room);
 const restoreFocus=()=>requestAnimationFrame(()=>{
  if(state.view!=='proyecto'||state.currentProject!==ctx.p.id||projectTabKey(state.projTab)!=='listas'||shoppingProductIdentity()!==ctx.owner)return;
  const root=host?.isConnected?host.shadowRoot:document;
  root?.querySelector(`[data-shopping-room-index="${index}"] .shopping-room-grip`)?.focus({preventScroll:true});
 });
 if(host&&host.dataset.reuiReady!=='true')host.addEventListener('moderno:shopping-list-index-ready',restoreFocus,{once:true});
 else restoreFocus();
 return true;
}
function shoppingRoomsMoveKey(event,index){
 if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key))return;
 event.preventDefault();event.stopPropagation();const ctx=shoppingRoomsMoveContext(index);if(!ctx)return;
 const group=ctx.snapshot.filter(r=>(r.kind||'estancia')===ctx.kind),delta=['ArrowLeft','ArrowUp'].includes(event.key)?-1:1,target=group[group.indexOf(ctx.room)+delta];
 if(target)shoppingRoomsMoveCommit(ctx,target,delta>0);
}
function shoppingRoomsMoveStart(event,index){
 if(event.button!==0)return;event.preventDefault();event.stopPropagation();
 const ctx=shoppingRoomsMoveContext(index),button=event.currentTarget,source=button.closest('.dl-card');if(!ctx||!source)return;
 const grid=source.parentElement,root=source.getRootNode(),box=source.getBoundingClientRect(),ghost=source.cloneNode(true),gap=document.createElement('div');
 ghost.classList.add('shopping-drag-ghost');ghost.setAttribute('aria-hidden','true');ghost.inert=true;ghost.style.width=box.width+'px';ghost.style.height=box.height+'px';
 gap.className='shopping-room-gap';gap.style.height=box.height+'px';gap.textContent='Colocar estancia aquí';
 let destination=null,active=false;const x=event.clientX,y=event.clientY,offsetX=x-box.left,offsetY=y-box.top;
 const move=e=>{
  if(!active&&Math.hypot(e.clientX-x,e.clientY-y)<6)return;
  if(!active){active=true;(source.closest('.style-nova')||document.body).append(ghost);source.classList.add('shopping-drag-source');}
  ghost.style.left=e.clientX-offsetX+'px';ghost.style.top=e.clientY-offsetY+'px';
  const hit=root.elementFromPoint(e.clientX,e.clientY);if(hit===gap)return;
  const card=hit?.closest('[data-shopping-room-index]');
  if(card&&card!==source&&card.parentElement===grid){
   const rect=card.getBoundingClientRect(),sameRow=Math.abs(rect.top-box.top)<box.height/2,after=sameRow?e.clientX>rect.left+rect.width/2:e.clientY>rect.top+rect.height/2;
   destination={room:ctx.snapshot[Number(card.dataset.shoppingRoomIndex)],after};card[after?'after':'before'](gap);
  }else if(hit?.closest('.dl-grid')!==grid){destination=null;gap.remove();}
  const scroll=document.querySelector('.main');if(scroll){if(e.clientY<70)scroll.scrollBy(0,-18);else if(e.clientY>innerHeight-70)scroll.scrollBy(0,18);}
 };
 const stop=e=>{
  button.removeEventListener('pointermove',move);button.removeEventListener('pointerup',stop);button.removeEventListener('pointercancel',stop);button.removeEventListener('lostpointercapture',stop);document.removeEventListener('keydown',cancel);
  ghost.remove();gap.remove();source.classList.remove('shopping-drag-source');
  if(e.type==='pointerup'&&active&&destination)shoppingRoomsMoveCommit(ctx,destination.room,destination.after);
 };
 const cancel=e=>{if(e.key==='Escape'){e.preventDefault();stop(e);}};
 button.setPointerCapture(event.pointerId);button.addEventListener('pointermove',move);button.addEventListener('pointerup',stop);button.addEventListener('pointercancel',stop);button.addEventListener('lostpointercapture',stop);document.addEventListener('keydown',cancel);
}
function shoppingRoomPickerClose(focus=false){
 const menu=document.getElementById('shopping-room-menu'),trigger=document.getElementById('shopping-room-trigger');if(menu)menu.hidden=true;
 trigger?.setAttribute('aria-expanded','false');if(focus)trigger?.focus();
}
function shoppingRoomPickerToggle(force){
 const menu=document.getElementById('shopping-room-menu'),trigger=document.getElementById('shopping-room-trigger');if(!menu||!trigger)return;
 const open=force??menu.hidden;if(!open){shoppingRoomPickerClose(true);return;}
 menu.hidden=false;trigger.setAttribute('aria-expanded','true');
 const box=trigger.getBoundingClientRect(),below=innerHeight-box.bottom-16,above=box.top-16,up=below<180&&above>below;
 const available=Math.max(120,innerWidth-box.left-12);menu.style.maxWidth=Math.min(360,available)+'px';menu.style.minWidth=Math.min(200,available)+'px';
 menu.style.top=up?'auto':'calc(100% + 8px)';menu.style.bottom=up?'calc(100% + 8px)':'auto';menu.style.maxHeight=Math.max(80,Math.min(360,up?above:below))+'px';
 (menu.querySelector('[aria-checked="true"]')||menu.querySelector('button'))?.focus();
}
function shoppingRoomChoose(index){
 if(state.view!=='estancia'||!canView('proyecto')||!Number.isInteger(index))return false;
 const {p,r}=getRoom(),target=p?.rooms?.[index];if(!target)return false;
 if(document.querySelector('.overlay.open,dialog[open],[data-shopping-panel]')){toast('Guarda o cancela la edición antes de cambiar de lista.');return false;}
 shoppingRoomPickerClose();
 if(target.id!==r?.id){state.roomSearch='';state.rf=null;shoppingRoomSearchState={scope:'',open:false};openRoom(p.id,target.id);}
 document.getElementById('shopping-room-trigger')?.focus();return true;
}
function shoppingRoomCreateList(){
 if(state.view!=='estancia'||!canView('proyecto')||document.querySelector('.overlay.open,dialog[open],[data-shopping-panel]'))return false;
 const {p}=getRoom();if(!p)return false;
 shoppingRoomPickerClose();newRoom(p.id,'otra');return true;
}
function shoppingRoomPickerKey(event){
 const picker=event.target.closest?.('.shopping-room-picker');if(!picker)return;
 const menu=picker.querySelector('[role=menu]');if(!menu)return;
 if(event.key==='Escape'&&!menu.hidden){event.preventDefault();shoppingRoomPickerClose(true);return;}
 if(event.key==='Tab'&&!menu.hidden){shoppingRoomPickerClose(true);return;}
 if(!['ArrowDown','ArrowUp','Home','End'].includes(event.key))return;
 event.preventDefault();if(menu.hidden){shoppingRoomPickerToggle(true);if(['ArrowDown','ArrowUp'].includes(event.key))return;}
 const items=[...menu.querySelectorAll('[role=menuitemradio],[role=menuitem]')],index=items.indexOf(document.activeElement);
 const next=event.key==='Home'?0:event.key==='End'?items.length-1:(index+(event.key==='ArrowDown'?1:-1)+items.length)%items.length;items[next]?.focus();
}
/* Adapt the supplied filter example to existing shopping fields, not demo task data. */
var shoppingRoomSearchState={scope:'',open:false};
function shoppingLabelKey(value){return String(value||'').trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();}
function shoppingRoomLabel(section){const name=String(section?.name||'').trim();return shoppingLabelKey(name)==='general'?'':name;}
function shoppingRoomRows(room){return (room.sections||[]).flatMap((section,si)=>(section.items||[]).map((it,ii)=>({it,si,ii,label:shoppingRoomLabel(section)})));}
function shoppingRoomLabels(room){const seen=new Set();return (room.sections||[]).map(shoppingRoomLabel).filter(label=>{const key=shoppingLabelKey(label);if(!key||seen.has(key))return false;seen.add(key);return true;});}
function shoppingRoomLabelMatches(label,filter){return !filter||(filter==='none'?!label:shoppingLabelKey(label)===shoppingLabelKey(filter.slice(6)));}
function shoppingRoomLabelFilter(label){state.rf={...(state.rf||{}),label:'label:'+label};render();document.querySelector('.shopping-filter-control summary')?.focus();}
function shoppingRoomLabelChip(label){const E=ModernoDaily.escape;return label?`<button type="button" class="shopping-product-label" data-label="${E(label)}" aria-label="Filtrar etiqueta ${E(label)}" onclick="shoppingRoomLabelFilter(this.dataset.label)">${E(label)}</button>`:'';}
var shoppingProductContext=null;
function shoppingProductIdentity(){return [typeof ESTUDIO_ID==='undefined'?'':ESTUDIO_ID,state.sessionUser?.id||state.sessionUser?.mail||'',typeof _accessRole==='undefined'?'':_accessRole].join('|');}
function shoppingProductCurrent(){
 const ctx=shoppingProductContext;if(!ctx||state.view!=='estancia'||(typeof _accessLoading!=='undefined'&&_accessLoading)||!canView('proyecto')||ctx.owner!==shoppingProductIdentity())return null;
 const {p,r}=getRoom();return p&&r&&String(p.id)===ctx.project&&String(r.id)===ctx.room?{ctx,p,r}:null;
}
function shoppingRoomAddProduct(index,mode){
 if(state.view!=='estancia'||(typeof _accessLoading!=='undefined'&&_accessLoading)||!canView('proyecto')||document.querySelector('#overlay.open,dialog[open],[data-shopping-panel]'))return;
 const {p,r}=getRoom();if(!p||!r)return;
 const section=Number.isInteger(index)?r.sections[index]:null;
 if(Number.isInteger(index)&&!section)return;
 const label=section?shoppingRoomLabel(section):state.rf?.label?.startsWith('label:')?state.rf.label.slice(6):'';
 shoppingProductContext={project:String(p.id),room:String(r.id),owner:shoppingProductIdentity(),label,section};
 if(mode)shoppingProductOpen(mode);else shoppingProductSources();
}
function shoppingProductSources(){
 if(!shoppingProductCurrent())return;
 const icons={manual:'<path d="m15 5 4 4M4 20l4-1 12-12a3 3 0 0 0-4-4L4 15Z"/>',url:'<path d="m10 14 4-4M8 16l-2 2a4 4 0 0 1-6-6l4-4m12 0 2-2a4 4 0 0 1 6 6l-4 4"/>',library:'<path d="M5 3h14v18l-7-4-7 4Z"/>'};
 const entries=[['manual','Manualmente','Completa la ficha del producto.'],['url','Desde URL','Importa los datos desde la web de la tienda.'],['library','Desde la biblioteca','Utiliza un producto que ya tienes guardado.']];
 modal(`<div class="shopping-product-source"><h3>Añadir producto</h3><p>¿Cómo quieres añadirlo?</p><div class="shopping-product-methods">${entries.map(([mode,title,description])=>`<button type="button" class="shopping-product-method ${mode==='url'?'is-ai':''}" data-product-method="${mode}" onclick="shoppingProductMode(this.dataset.productMethod)"><span class="shopping-method-icon" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${icons[mode]}</svg></span><span><strong>${title}${mode==='url'?'<span class="shopping-ai-badge">✦ IA</span>':''}</strong><small>${description}</small></span><span class="shopping-method-arrow" aria-hidden="true">›</span></button>`).join('')}</div><div class="modal-foot"><button type="button" class="btn btn-ghost" onclick="closeModal()">Cancelar</button></div></div>`);
}
function shoppingProductMode(mode){
 if(document.querySelector('#modalBox .shopping-product-source'))shoppingProductOpen(mode);
}
function shoppingProductOpen(mode){
 const current=shoppingProductCurrent();if(!current)return;
 const {ctx,r}=current,index=ctx.section?r.sections.indexOf(ctx.section):shoppingRoomLabelTarget(r,ctx.label);
 if(ctx.section&&index<0){toast('La sección ya no está disponible.');return;}
 const si=Math.max(0,index);
 if(mode==='manual'){shoppingProductContext=null;if(document.querySelector('#overlay.open'))closeModal();itemModal(si,-1,false,ctx.section);return;}
 if(mode==='url'){shoppingProductContext=null;closeModal();ProductClipper.open('lista',si);return;}
 if(mode==='library')shoppingProductLibrary();
}
function shoppingProductLibrary(){
 if(!shoppingProductCurrent())return;
 modal(`<div class="shopping-product-source shopping-product-library"><h3>Biblioteca de productos</h3><label for="shopping-library-search" class="shopping-library-search-label">Buscar en la biblioteca</label><input id="shopping-library-search" type="search" placeholder="Buscar por nombre, proveedor o referencia" oninput="shoppingProductLibrarySearch(this)"><div id="shopping-library-results"></div><div class="modal-foot"><button type="button" class="btn btn-ghost" onclick="shoppingProductSources()">Volver</button><button type="button" class="btn btn-ghost" onclick="closeModal()">Cancelar</button></div></div>`);shoppingProductLibrarySearch(document.getElementById('shopping-library-search'));
}
function shoppingProductLibrarySearch(input){
 if(!input?.isConnected||!shoppingProductCurrent())return;const E=ModernoDaily.escape,q=shoppingLabelKey(input.value),box=document.getElementById('shopping-library-results');
 const items=(state.library||[]).map((item,index)=>({item,index})).filter(({item})=>!q||shoppingLabelKey([item.name,item.supplier,item.sku,item.cat].join(' ')).includes(q));
 shoppingProductContext.libraryOptions=new Map(items.map(({item,index})=>[index,item]));
 box.innerHTML=items.length?`<div class="shopping-library-grid">${items.map(({item,index})=>`<button type="button" class="shopping-library-product" data-library-index="${index}" onclick="shoppingProductLibraryAdd(Number(this.dataset.libraryIndex))" aria-label="Añadir ${E(item.name||'Producto')}">${item.img?`<img ${fileImageAttrs(item.img)} alt="" loading="lazy">`:'<span class="shopping-library-placeholder" aria-hidden="true">＋</span>'}<strong>${E(item.name||'Producto')}</strong><small>${E(item.supplier||'')}</small><span>${item.price==null?'Sin precio':fmt(item.price)}</span></button>`).join('')}</div>`:`<div class="shopping-library-empty"><span aria-hidden="true"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M5 3h14v18l-7-4-7 4Z"/></svg></span><strong>${q?'No hay productos que coincidan':'Aún no tienes productos en la biblioteca'}</strong><p>${q?'Prueba con otro nombre, proveedor o referencia.':'Empieza añadiendo tu primer producto a la biblioteca.'}</p></div>`;
}
function shoppingProductLibraryAdd(index){
 const current=shoppingProductCurrent();if(!current||!Number.isInteger(index)||!document.getElementById('shopping-library-results'))return false;
 const source=state.library?.[index];if(!source||current.ctx.libraryOptions?.get(index)!==source)return false;const {ctx,r}=current,item=ModernoSpec.fromProduct(source);let target=ctx.section?r.sections.indexOf(ctx.section):shoppingRoomLabelTarget(r,ctx.label);
 if(ctx.section&&target<0){toast('La sección ya no está disponible.');return false;}
 if(target<0){r.sections.push({id:crypto.randomUUID(),name:ctx.label||'General',items:[]});target=r.sections.length-1;}
 r.sections[target].items.push(item);shoppingProductContext=null;closeModal();render();toast('Producto añadido desde la biblioteca');return true;
}
function shoppingRoomLabelEditor(si,ii,sectionTarget){
 const {r}=getRoom(),E=ModernoDaily.escape,label=ii>=0?shoppingRoomLabel(r.sections[si]):sectionTarget?shoppingRoomLabel(sectionTarget):state.rf?.label?.startsWith('label:')?state.rf.label.slice(6):'';
 return `<label for="itLabel">Etiqueta (opcional)</label><input id="itLabel" list="shopping-label-options" placeholder="Sin etiqueta" value="${E(label)}" ${_accessRole==='colaborador'?'readonly':''}><datalist id="shopping-label-options">${shoppingRoomLabels(r).map(name=>`<option value="${E(name)}"></option>`).join('')}</datalist>`;
}
function shoppingRoomLabelTarget(room,label){const key=shoppingLabelKey(label)||'general';return (room.sections||[]).findIndex(section=>(shoppingLabelKey(shoppingRoomLabel(section))||'general')===key);}
function shoppingRoomReorderAllowed(si,toSi){
 if(shoppingRoomSort!=='manual'){toast('Elige Orden manual para mover productos.');return false;}
 const {r}=getRoom();if(shoppingLabelKey(shoppingRoomLabel(r.sections[si]))===shoppingLabelKey(shoppingRoomLabel(r.sections[toSi])))return true;
 toast('Para cambiar la etiqueta, abre la ficha del producto.');return false;
}
function shoppingRoomDropEnd(event){
 event.preventDefault();if(!dragIt)return;const {r}=getRoom(),source=dragIt.si;dropItemRow(event,source,r.sections[source].items.length);
}
function shoppingRoomToolIcon(name){
 const icons={sort:'ordenar',back:'volver',filter:'filtrar',search:'buscar',rows:'vista-de-lista',cards:'vista-de-tarjetas'};
 return icons[name]?projectUiIcon(icons[name]):'';
}
/* Presentation preference only; no product or project record is changed. */
var shoppingRoomViewMode='cards';
function shoppingRoomViewToggle(){
 if(state.view!=='estancia'||document.querySelector('#overlay.open,dialog[open]'))return;
 shoppingRoomViewMode=shoppingRoomViewMode==='rows'?'cards':'rows';render();document.getElementById('shopping-view-toggle')?.focus();
}
/* Sort copies of the display rows; keep source section/item indices for actions. */
var shoppingRoomSort='manual';
const shoppingSortOptions=[['manual','Orden manual'],['date-desc','Más recientes primero'],['date-asc','Más antiguos primero'],['price-asc','Precio: menor a mayor'],['price-desc','Precio: mayor a menor']];
function shoppingProductAddedTime(item){
 for(const value of [item.addedAt,item.createdAt])if(typeof value==='string'&&/^\d{4}-\d{2}-\d{2}(?:T|$)/.test(value)){const time=Date.parse(value);if(Number.isFinite(time))return time;}
 return null;
}
function shoppingRoomSortedRows(room,order=shoppingRoomSort){
 const rows=shoppingRoomRows(room);if(order==='manual'||!shoppingSortOptions.some(([key])=>key===order))return rows;
 const date=order.startsWith('date-'),direction=order.endsWith('desc')?-1:1;
 const value=item=>date?shoppingProductAddedTime(item):(item.price==null||String(item.price).trim()===''||!['number','string'].includes(typeof item.price)||!Number.isFinite(Number(item.price))?null:Number(item.price));
 return rows.map((row,index)=>({row,index,value:value(row.it)})).sort((a,b)=>a.value===null?(b.value===null?a.index-b.index:1):b.value===null?-1:direction*(a.value-b.value)||a.index-b.index).map(entry=>entry.row);
}
function shoppingRoomSortSet(order){
 if(state.view!=='estancia'||document.querySelector('#overlay.open,dialog[open]')||!shoppingSortOptions.some(([key])=>key===order))return;
 shoppingRoomSort=order;render();document.getElementById('shopping-sort-toggle')?.focus();
}
function shoppingRoomSortClose(focus){const control=document.querySelector('.shopping-sort-control');if(control){control.open=false;if(focus)control.querySelector('summary')?.focus();}}
function shoppingRoomSortKey(event){
 const control=event.target.closest?.('.shopping-sort-control');if(!control)return;
 if(event.key==='Escape'){event.preventDefault();shoppingRoomSortClose(true);return;}
 if(event.key==='Tab'){shoppingRoomSortClose(false);return;}
 if(!['ArrowDown','ArrowUp','Home','End'].includes(event.key))return;
 event.preventDefault();const items=[...control.querySelectorAll('[role=menuitemradio]')],index=items.indexOf(document.activeElement);
 if(!control.open){control.open=true;(event.key==='ArrowUp'||event.key==='End'?items.at(-1):items[0])?.focus();return;}
 const next=event.key==='Home'?0:event.key==='End'?items.length-1:index<0?(event.key==='ArrowUp'?items.length-1:0):(index+(event.key==='ArrowDown'?1:-1)+items.length)%items.length;items[next]?.focus();
}
function shoppingRoomSortHtml(){
 return `<details class="shopping-sort-control" ontoggle="this.querySelector('summary').setAttribute('aria-expanded',String(this.open))" onkeydown="shoppingRoomSortKey(event)"><summary id="shopping-sort-toggle" role="button" class="shopping-tool-button ${shoppingRoomSort!=='manual'?'has-sort':''}" title="Ordenar productos" aria-label="Ordenar productos" aria-haspopup="menu" aria-expanded="false" aria-controls="shopping-sort-menu">${shoppingRoomToolIcon('sort')}</summary><div id="shopping-sort-menu" class="shopping-sort-menu" role="menu" aria-label="Orden de productos"><strong>Ordenar productos</strong>${shoppingSortOptions.map(([key,label])=>`<button type="button" role="menuitemradio" aria-checked="${shoppingRoomSort===key}" onclick="shoppingRoomSortSet('${key}')"><span>${label}</span><span class="shopping-sort-check" aria-hidden="true">${shoppingRoomSort===key?'✓':''}</span></button>`).join('')}</div></details>`;
}
function shoppingProductRowLink(item,iconOnly=false){
 try{const url=new URL(item.url);if(!['https:','http:'].includes(url.protocol))return '';const E=ModernoDaily.escape;if(iconOnly)return `<a class="shopping-product-quick-link" href="${E(url.href)}" target="_blank" rel="noopener noreferrer" draggable="false" aria-label="Abrir web de ${E(item.name||'producto')} (nueva pestaña)" title="Abrir web del producto" onclick="event.stopPropagation()"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7 .5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/></svg></a>`;return `<a class="shopping-product-link" href="${E(url.href)}" target="_blank" rel="noopener noreferrer" title="${E(url.href)}"><span>${E(url.hostname.replace(/^www\./,'')+url.pathname)}</span><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 3h7v7m0-7L10 14M10 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-5"/></svg></a>`;}catch{return '';}
}
function shoppingProductRowDetails(item){
 const E=ModernoDaily.escape,amount=value=>value==null||value===''?'Por confirmar':fmt(value),unit=({ud:'ud',m2:'m²',m3:'m³'})[item.unit]||item.unit||'ud';
 const fields=[['Dimensiones',item.dims],['Color',item.color],['Plazo de entrega',item.plazo],['Precio unitario',amount(item.price)],['Coste profesional',amount(item.cost)],['Material',item.material],['Proveedor',item.supplier],['Referencia / SKU',item.sku],['Cantidad',String(item.qty??1)+' '+unit],['Precio total',amount(item.price==null||item.price===''?null:item.price*(item.qty??1))]];
 return `<dl class="shopping-product-details">${fields.map(([label,value])=>`<div><dt>${label}</dt><dd>${E(value||'—')}</dd></div>`).join('')}<div class="shopping-product-note"><dt>Nota interna</dt><dd>${E(item.note||'—')}</dd></div></dl>`;
}
function shoppingRoomTools(room){
 const E=ModernoDaily.escape,rf=state.rf||{},items=room.sections.flatMap(s=>s.items);
 const scope=String(state.currentProject)+':'+String(room.id);
 if(shoppingRoomSearchState.scope!==scope)shoppingRoomSearchState={scope,open:Boolean(state.roomSearch)};
 const options=(values,current)=>'<option value="">Todos</option>'+values.map(v=>`<option value="${E(v)}" ${v===current?'selected':''}>${E(v)}</option>`).join('');
 const fields=[['label','Etiqueta',rf.label],['supplier','Proveedor',rf.supplier],['min','Desde',rf.min],['max','Hasta',rf.max]].filter(([, ,value])=>value!==''&&value!=null);
 const open=shoppingRoomSearchState.open;
 return `<div class="dl-bar shopping-room-tools">
  <details class="shopping-filter-control" ontoggle="this.querySelector('summary').setAttribute('aria-expanded',String(this.open))">
   <summary role="button" class="shopping-tool-button ${fields.length?'has-filters':''}" title="Filtrar productos" aria-label="Filtrar productos" aria-controls="shopping-filter-panel" aria-expanded="false">${shoppingRoomToolIcon('filter')}${fields.length?'<span class="shopping-filter-dot" aria-hidden="true"></span>':''}</summary>
   <form id="shopping-filter-panel" class="shopping-filter-panel" aria-label="Filtros de productos" onsubmit="event.preventDefault();shoppingRoomFilterApply(this)">
    <strong>Filtrar productos</strong>
    <label>Etiqueta<select name="label" aria-label="Etiqueta"><option value="">Todas</option><option value="none" ${rf.label==='none'?'selected':''}>Sin etiqueta</option>${shoppingRoomLabels(room).map(name=>`<option value="label:${E(name)}" ${shoppingLabelKey(rf.label)===shoppingLabelKey('label:'+name)?'selected':''}>${E(name)}</option>`).join('')}</select></label>
    <label>Proveedor<select name="supplier" aria-label="Proveedor">${options([...new Set(items.map(i=>i.supplier).filter(Boolean))],rf.supplier)}</select></label>
    <fieldset><legend>Precio (${E(projectCurrencySymbol())})</legend><div class="shopping-filter-range"><label>Desde<input name="min" type="number" step="any" value="${E(rf.min||'')}" placeholder="Desde"></label><label>Hasta<input name="max" type="number" step="any" value="${E(rf.max||'')}" placeholder="Hasta"></label></div></fieldset>
    <div class="shopping-filter-actions"><button type="button" onclick="shoppingRoomFilterClear()">Restablecer</button><button type="button" onclick="shoppingRoomFilterClose(true)">Cancelar</button><button type="submit">Aplicar</button></div>
   </form>
  </details>
  <button type="button" id="shopping-view-toggle" class="shopping-tool-button" title="${shoppingRoomViewMode==='rows'?'Ver como tarjetas':'Ver como filas'}" aria-label="Vista en filas" aria-pressed="${shoppingRoomViewMode==='rows'}" onclick="shoppingRoomViewToggle()">${shoppingRoomToolIcon(shoppingRoomViewMode==='rows'?'cards':'rows')}</button>
  ${shoppingRoomSortHtml()}
  ${typeof ProductClipper!=='undefined'&&ProductClipper.canRefreshPrices(room)?'<button type="button" id="shopping-refresh-prices" class="shopping-tool-button" title="Actualizar precios web" aria-label="Actualizar precios web" onclick="ProductClipper.refreshPrices()"><img src="/brand/mail-icons/refresh.svg" alt=""><span>Actualizar precios web</span></button>':''}
  <div class="shopping-search-group">
   <button type="button" id="shopping-search-toggle" class="shopping-tool-button" title="Buscar producto" aria-label="Buscar producto" aria-expanded="${open}" aria-controls="shopping-product-search" onclick="shoppingRoomSearchToggle()">${shoppingRoomToolIcon('search')}</button>
   <div id="shopping-product-search" class="shopping-search-collapse" data-open="${open}" ${open?'':'inert'}><div class="shopping-search-inner"><input id="rsearch" type="search" aria-label="Buscar producto por nombre, SKU o proveedor" placeholder="Buscar producto" value="${E(state.roomSearch||'')}" oninput="shoppingRoomSearchInput(this)" onkeydown="if(event.key==='Escape'){event.preventDefault();shoppingRoomSearchToggle(false)}"></div></div>
  </div>
  <span class="shopping-add-toolbar"><button type="button" class="shopping-add-top" aria-label="Añadir producto a esta lista" onclick="shoppingRoomAddProduct()"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>Añadir producto</button></span>
 </div>${fields.length?`<div class="shopping-filter-chips" aria-label="Filtros activos">${fields.map(([key,label,value])=>`<button type="button" aria-label="Quitar filtro ${label}" onclick="shoppingRoomFilterRemove('${key}')">${label}: ${E(key==='label'?(value==='none'?'Sin etiqueta':value.slice(6)):value)} <span aria-hidden="true">×</span></button>`).join('')}</div>`:''}`;
}
function shoppingRoomSearchToggle(force){
 const open=force??!shoppingRoomSearchState.open;shoppingRoomSearchState.open=open;
 if(!open){state.roomSearch='';render();document.getElementById('shopping-search-toggle')?.focus();return;}
 const field=document.getElementById('shopping-product-search');if(!field)return;
 field.inert=false;field.dataset.open='true';document.getElementById('shopping-search-toggle')?.setAttribute('aria-expanded','true');document.getElementById('rsearch')?.focus();
}
function shoppingRoomSearchInput(input){
 const start=input.selectionStart,end=input.selectionEnd;state.roomSearch=input.value;render();const next=document.getElementById('rsearch');if(next){next.focus();if(start!==null)next.setSelectionRange(start,end);}
}
function shoppingRoomFilterClose(focus){const control=document.querySelector('.shopping-filter-control');if(control){control.open=false;control.querySelector('form')?.reset();if(focus)control.querySelector('summary')?.focus();}}
function shoppingRoomFilterApply(form){
 state.rf=Object.fromEntries(['label','supplier','min','max'].map(key=>[key,form.elements.namedItem(key).value]));render();document.querySelector('.shopping-filter-control summary')?.focus();
}
function shoppingRoomFilterClear(){state.rf=null;render();document.querySelector('.shopping-filter-control summary')?.focus();}
function shoppingRoomFilterRemove(key){if(!['label','supplier','min','max'].includes(key))return;if(state.rf)state.rf[key]='';render();document.querySelector('.shopping-filter-control summary')?.focus();}
function shoppingRoomDelete(pid,rid,onCancel,guard){
 const project=state.projects.find(p=>p.id===pid),room=project?.rooms?.find(r=>r.id===rid);if(!room)return;
 askConfirm(`¿Eliminar «${ModernoDaily.escape(room.name)}» y todos sus productos?`,'Eliminar lista',()=>{
  if(guard&&!guard()){toast('La lista o la sesión ha cambiado. Vuelve a abrir sus ajustes.');return;}
  const current=state.projects.find(p=>p.id===pid);if(!current?.rooms?.some(r=>r.id===rid))return;
  current.rooms=current.rooms.filter(r=>r.id!==rid);
  if(state.view==='estancia'&&state.currentProject===pid&&state.currentRoom===rid){state.projTab='listas';state.roomSearch='';state.rf=null;go('proyecto',pid);}else render();
  toast('Lista eliminada');
 },onCancel);
 shoppingRoomEnhanceDelete(room.name);
}
function projectTabsHtml(current){
 const groups=[
  [['planos','Planos','Planos'],['archivos','Documentos','Documentos']],
  [['listas','Compras','Compras'],['fin','Finanzas','Finanzas']],
  [['tareas','Tareas','Tareas'],['calobra','Calendario','Calendario']],
  [['obra','Obra','Obra'],['diario','Diario de obra','Diario']],
  [['notas','Notas','Diario'],['conversaciones','Conversaciones','Conversacion']],
  [['pres','Presentaciones','Presentaciones'],['cliente','Portal cliente','Portal Cliente']]
 ].map(group=>group.map((item,index)=>[...item,index]).filter(([key])=>(key!=='fin'||myAccessLevel()!=='colab')&&(!['utilidades','conversaciones'].includes(key)||canView(key)))).filter(group=>group.length);
 const selected=groups.flat().some(([key])=>key===current)?current:groups[0][0][0];
 return `<div class="project-tabs project-dock" style="grid-template-columns:repeat(5,32px 1px) 32px" role="tablist" aria-label="Secciones del proyecto">${groups.map((group,groupIndex)=>group.map(([key,label,icon,index])=>{
  const unavailable=['estudio','mediciones'].includes(key),edit=key==='ajustes';
  const action=unavailable?'':edit?'customizeModal(state.currentProject)':`projTab('${key}')`;
  return `<button type="button" style="grid-column:${groupIndex*2+1};grid-row:${index+1};--label-rise:${index<2?12:44}px" role="${edit?'button':'tab'}" id="project-tab-${key}" ${edit?'aria-haspopup="dialog"':`aria-controls="project-tab-panel" aria-selected="${current===key}"`} ${unavailable?'aria-disabled="true"':''} tabindex="${edit||selected===key?0:-1}" class="${current===key?'on':''}" aria-label="${label}" title="${label}${unavailable?' — No disponible todavía':''}" onclick="${action}"><img src="/brand/project-icons/${encodeURIComponent(icon)}.svg" alt="" aria-hidden="true" width="24" height="24"><span class="project-tab-label" aria-hidden="true">${label}${unavailable?' — No disponible todavía':''}</span></button>`;
 }).join('')).join('<span class="project-tab-separator" role="separator" aria-orientation="vertical"></span>')}</div>`;
}
function projectDrawerOpen(){
 mb.classList.add('project-drawer');ov.classList.add('project-drawer-overlay');
}
function projectClientCard(name){
 clientCard(name);if(!state.clients.some(c=>c.name===name))return;
 projectDrawerOpen();
 const close=document.createElement('button');close.type='button';close.className='btn btn-ghost project-drawer-close';close.setAttribute('aria-label','Cerrar ficha del cliente');close.textContent='×';close.onclick=closeModal;mb.prepend(close);
}
let projectClientDraft=null;
function projectClientCreate(id,draft,returnTo){
 projectClientDraft={id,draft:{...draft},returnTo,owner:fileViewIdentity()};state.afterClient='projectedit';clientModal(-1,'Cliente');
 const name=document.getElementById('clName');if(name)name.value=draft.client||'';
 const cancel=mb.querySelector('.modal-foot .btn-ghost');if(cancel)cancel.onclick=()=>projectClientCreateReturn();
}
function projectClientCreateReturn(name){
 const saved=projectClientDraft;projectClientDraft=null;state.afterClient=null;
 if(!saved||saved.owner!==fileViewIdentity())return;
 if(name)saved.draft.client=name;
 ModernoProjectEdit.open(saved.id,saved.draft,saved.returnTo);
}
if(typeof document!=='undefined'){
 document.addEventListener('click',event=>{const picker=document.querySelector('.shopping-room-picker');if(picker&&!picker.contains(event.target))shoppingRoomPickerClose();});
 document.addEventListener('keydown',shoppingRoomPickerKey);
 document.addEventListener('click',event=>{const control=document.querySelector('.shopping-sort-control[open]');if(control&&!control.contains(event.target))shoppingRoomSortClose(false);});
 document.addEventListener('click',event=>{const control=document.querySelector('.shopping-filter-control[open]');if(control&&!control.contains(event.target))shoppingRoomFilterClose(false);});
 document.addEventListener('keydown',event=>{if(event.key==='Escape'&&document.querySelector('.shopping-filter-control[open]')){event.preventDefault();shoppingRoomFilterClose(true);}});
 document.addEventListener('keydown',event=>{
  const tab=event.target.closest?.('.project-tabs [role="tab"]');if(!tab||!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
  event.preventDefault();const buttons=[...tab.parentElement.querySelectorAll('[role="tab"]:not([aria-disabled="true"])')],index=buttons.indexOf(tab);
  const next=event.key==='Home'?0:event.key==='End'?buttons.length-1:(index+(event.key==='ArrowRight'?1:-1)+buttons.length)%buttons.length;
  const id=buttons[next].id;buttons[next].click();document.getElementById(id)?.focus();
 });
}

var shoppingAddUi=null;
function shoppingRoomAddEnhance(){
 const wrapper=document.querySelector('.shopping-add-toolbar');
 if(shoppingAddUi?.wrapper===wrapper&&wrapper?.isConnected)return;
 if(shoppingAddUi){shoppingAddUi.component?.unmount();shoppingAddUi.host.remove();shoppingAddUi=null;}
 if(!wrapper||!window.ModernoProfileComponent?.mountShoppingAdd)return;
 const fallback=wrapper.querySelector('.shopping-add-top'),host=document.createElement('span');host.style.display='none';wrapper.append(host);
 const entry={wrapper,host,component:null},owner=shoppingProductIdentity(),project=state.currentProject,room=state.currentRoom;shoppingAddUi=entry;
 const recover=()=>queueMicrotask(()=>{if(shoppingAddUi===entry){entry.component?.unmount();host.remove();fallback.hidden=false;shoppingAddUi=null;}});
 try{entry.component=ModernoProfileComponent.mountShoppingAdd(host,recover,()=>{if(shoppingAddUi!==entry||!wrapper.isConnected)return;fallback.hidden=true;host.style.display='';});
  entry.component.update({onAdd:()=>{if(owner===shoppingProductIdentity()&&project===state.currentProject&&room===state.currentRoom)shoppingRoomAddProduct();}});
 }catch(e){recover();}
}

// Only DOM rendering is paged. State, totals, search, exports and cloud saving
// always retain the complete room. Explicit button also works without observers.
var shoppingRoomWindow={scope:'',count:60};
function shoppingRoomVisibleRows(rows,scope){
 if(shoppingRoomWindow.scope!==scope)shoppingRoomWindow={scope,count:60};
 return rows.slice(0,shoppingRoomWindow.count);
}
function shoppingRoomLoadMore(){
 if(state.view!=='estancia')return;
 shoppingRoomWindow.count+=60;render();
}

/* Shopping images and scroll control; presentation only, no persisted state. */
function shoppingImageHtml(source,alt=''){
 const attrs=fileImageAttrs(source).replace(/(?:^|\s)alt="[^"]*"/g,'');
 return `<span class="shopping-image-frame is-loading" data-shopping-image aria-busy="true"><span class="shopping-image-progress" aria-hidden="true"><span class="shopping-rolling-dots"></span></span><img ${attrs} alt="${ModernoDaily.escape(alt)}" loading="lazy" decoding="async"><span class="shopping-image-unavailable" role="img" aria-label="Imagen no disponible"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8" cy="8" r="1.5"/><path d="m3 17 5-5 4 4 3-3 6 6"/></svg></span></span>`;
}
var ModernoShoppingFeedback=(()=>{
 function imageState(img,status){
  const frame=img.closest('[data-shopping-image]');if(!frame?.isConnected)return;
  frame.classList.toggle('is-loading',status==='loading');frame.classList.toggle('is-ready',status==='ready');frame.classList.toggle('is-unavailable',status==='failed');frame.setAttribute('aria-busy',String(status==='loading'));
 }
 function boot(){
  if(document.getElementById('shopping-scroll-up'))return;
  const button=document.createElement('button');button.id='shopping-scroll-up';button.type='button';button.className='shopping-scroll-up';button.hidden=true;button.setAttribute('aria-label','Volver arriba');button.title='Volver arriba';
  button.innerHTML='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 12 6-6 6 6M12 6v13"/></svg>';document.body.append(button);
  let queued=false,observedSync=null;
  const resize=typeof ResizeObserver!=='undefined'?new ResizeObserver(()=>schedule()):null;
  const main=()=>document.querySelector('.main');
  function update(){
   queued=false;
   const active=typeof state!=='undefined'&&!!state.sessionUser&&typeof _accessLoading!=='undefined'&&!_accessLoading&&!document.body.classList.contains('portalmode')&&!!document.querySelector('#view .shopping-room-view,#view .shopping-list-header')&&!document.querySelector('.overlay.open,dialog[open]');
   button.hidden=!active||Math.max(main()?.scrollTop||0,window.scrollY||0)<=320;
   const sync=document.getElementById('syncTag');
   if(resize&&sync!==observedSync){if(observedSync)resize.unobserve(observedSync);if(sync)resize.observe(sync);observedSync=sync;}
   if(button.hidden)return;
   const r=sync?.getBoundingClientRect();
   const bottom=r&&r.height?Math.max(88,window.innerHeight-r.top+12):88;
   button.style.setProperty('--shopping-scroll-bottom',bottom+'px');
  }
  const schedule=()=>{if(!queued){queued=true;requestAnimationFrame(update);}};
  button.onclick=event=>{
   const behavior=window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth';
   if(event.detail===0){const target=document.querySelector('.studio-project-shopping')?.shadowRoot?.querySelector('[data-shopping-picker]')||document.querySelector('#shopping-room-trigger,#view .shopping-list-header h2');if(target){if(target.tagName!=='BUTTON')target.tabIndex=-1;target.focus({preventScroll:true});}}
   main()?.scrollTo({top:0,behavior});if(window.scrollY)window.scrollTo({top:0,behavior});schedule();
  };
  document.addEventListener('scroll',event=>{if(event.target===main()||event.target===document||event.target===document.scrollingElement)schedule();},{capture:true,passive:true});
  document.addEventListener('click',schedule,true);document.addEventListener('focusin',schedule);document.addEventListener('keydown',schedule,true);window.addEventListener('resize',schedule,{passive:true});
  const view=document.getElementById('view');if(view)new MutationObserver(schedule).observe(view,{childList:true,subtree:true});
  new MutationObserver(schedule).observe(document.body,{childList:true});
  update();
 }
 if(typeof window!=='undefined'&&typeof document!=='undefined')document.addEventListener('DOMContentLoaded',boot);
 return {imageState};
})();

/* Work diary uses the existing project events collection and private file resolver.
   Entries are distinct from agenda events and are never added to client files. */
function projectDiaryRecords(p){return (Array.isArray(p?.events)?p.events:[]).filter(e=>e?.cat==='diario-obra');}
function projectDiaryEntries(p){
 return projectDiaryRecords(p).sort((a,b)=>String(b.date||'').localeCompare(String(a.date||''))||
  projectDiaryTime(b.start).localeCompare(projectDiaryTime(a.start))||String(b.createdAt||'').localeCompare(String(a.createdAt||'')));
}
function projectDiaryTime(value){return typeof value==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)?value:'';}
function projectDiaryAttendees(visit){return Array.isArray(visit?.assignees)?visit.assignees.filter(name=>typeof name==='string'&&name.trim()):[];}
function projectDiaryAccess(){return !_accessLoading&&!state.portalAnon&&['admin','miembro','colaborador'].includes(_accessRole)&&Boolean(state.sessionUser?.mail||state.sessionUser?.id);}
// Reuse the task attachment's existing src field to point to a photo in this project.
function projectDiaryPhotoRef(visit,file,index){
 if(!visit?.id||!fileSrc(file))return '';
 const key=file.id==null||file.id===''?'index:'+index:'id:'+String(file.id);
 return 'diario-obra:'+encodeURIComponent(visit.id)+'/'+encodeURIComponent(key);
}
function projectDiaryAttachment(p,ref){
 if(!p||!projectDiaryAccess()||!state.projects.includes(p)||typeof ref!=='string'||!ref.startsWith('diario-obra:'))return null;
 const [encoded,key,extra]=ref.slice('diario-obra:'.length).split('/');
 if(!encoded||!key||extra!==undefined)return null;
 let id;
 try{id=decodeURIComponent(encoded);}catch{return null;}
 const visit=projectDiaryRecords(p).find(item=>String(item.id)===id);
 const index=Array.isArray(visit?.files)?visit.files.findIndex((file,i)=>projectDiaryPhotoRef(visit,file,i)===ref):-1;
 return index<0?null:{visit,index,file:visit.files[index]};
}
function projectDiaryTaskLinks(p){
 const links=new Map();
 for(const task of p.tasks||[])for(const file of task.files||[]){
  const ref=file?.src;
  if(typeof ref==='string'&&ref.startsWith('diario-obra:')&&!links.has(ref))links.set(ref,task);
 }
 return links;
}
function projectDiaryHtml(p){
 const E=ModernoDaily.escape,entries=projectDiaryEntries(p);
 return `<section class="project-diary"><header class="project-diary-heading"><div><h2 class="sec" style="margin-top:0">Diario de obra</h2><p>Visitas, observaciones y fotos de la obra, por fecha.</p></div><button type="button" class="btn btn-dark" onclick="projectDiaryOpen(${Number(p.id)})">${ico('mas')} Nueva visita</button></header>${entries.length?entries.map(e=>`<article class="project-diary-entry"><header><time datetime="${E(e.date)}">${E(String(e.date||'').split('-').reverse().join('/'))}</time><button type="button" class="btn btn-ghost" data-entry="${E(e.id)}" onclick="projectDiaryOpen(${Number(p.id)},this.dataset.entry)">Editar visita</button></header><p class="project-diary-notes">${E(e.txt)}</p><small>${E(e.createdBy||'Equipo')}</small><div class="project-diary-photos">${(e.files||[]).map((f,index)=>`<button type="button" data-entry="${E(e.id)}" onclick="projectDiaryPhoto(${Number(p.id)},this.dataset.entry,${index})" aria-label="Abrir foto ${index+1}"><img ${fileImageAttrs(fileSrc(f))} alt="${E(f.name)}" loading="lazy"></button>`).join('')}</div></article>`).join(''):'<div class="empty">Todavía no hay visitas registradas. Añade la primera visita con sus notas y fotos.</div>'}</section>`;
}
function projectDiaryVisitTasks(p,visit){
 const ids=new Set((Array.isArray(visit?.items)?visit.items:[]).map(item=>String(item?.id)));
 const photos=new Set((visit?.files||[]).map((file,index)=>projectDiaryPhotoRef(visit,file,index)).filter(Boolean));
 return (p.tasks||[]).filter(task=>ids.has(String(task.id))||(task.files||[]).some(file=>photos.has(file?.src)));
}
function projectDiaryOpen(pid,id=null){return ModernoProjectDiary.open(pid,id);}

const ModernoProjectDiary=(()=>{
 let active=null;
 const project=pid=>projectDiaryAccess()&&canView('proyecto')?byBrand(state.projects||[]).find(p=>String(p.id)===String(pid)&&!p.tpl):null;
 const current=draft=>project(draft.pid)?.events?.find(row=>row.cat==='diario-obra'&&String(row.id)===String(draft.id));
 const owner=draft=>active===draft&&draft.owner===fileViewIdentity()&&project(draft.pid);
 const matches=draft=>draft.editing?JSON.stringify(current(draft))===draft.original:!current(draft);
 const changed=draft=>dirty(draft)||draft.busy;
 function dirty(draft=active){
  return Boolean(draft&&(draft.tasks.size||JSON.stringify(draft.fields)!==draft.baseFields||JSON.stringify(draft.photos)!==draft.basePhotos));
 }
 function unmount(draft){
  const panel=draft.panel;
  if(!panel)return;
  draft.panel=null;panel.host.remove();panel.component?.unmount();
 }
 function clear(draft){
  if(active!==draft)return;
  active=null;unmount(draft);
  for(const url of draft.urls)URL.revokeObjectURL(url);
  if(typeof _rtFlushRerender==='function')_rtFlushRerender();
 }
 function validate(){if(active&&!owner(active))clear(active);}
 function present(draft){
  if(!owner(draft)||draft.panel)return;
  const host=document.createElement('div');host.className='studio-task-detail-host';
  // Reuse the editor marker already handled by the global realtime redraw guard.
  host.dataset.projectTaskDetail='';host.dataset.projectDiaryEditor='';
  document.body.append(host);
  draft.phase='editor';
  const panel={host};draft.panel=panel;
  const failed=()=>queueMicrotask(()=>{
   if(draft.panel!==panel)return;
   unmount(draft);
   toast('No se pudo abrir la visita. Vuelve a abrirla para reintentar.');
  });
  const contacts=[...new Set([...byBrand(state.clients||[]).map(c=>c.name),...teamMembers().map(member=>member.name)].filter(Boolean))].sort((a,b)=>a.localeCompare(b,'es'));
  const initialPhotos=draft.photos.map(id=>{
   const photo=draft.allPhotos.get(id);
   return {id,file:photo.pending||{name:photo.file.name||'Fotografía',type:photo.file.type||'image/jpeg',size:Number(photo.file.size)||0}};
  });
  const props={kind:'diary-editor',editing:draft.editing,photos:initialPhotos,contacts,
   onChange:patch=>{if(owner(draft)&&!draft.busy)draft.fields={...draft.fields,...patch};},
   onPhotos:files=>{
    if(!owner(draft)||draft.busy)return;
    for(const entry of files)if(!draft.allPhotos.has(entry.id)&&entry.file instanceof File){
     draft.allPhotos.set(entry.id,{id:entry.id,pending:entry.file,file:{name:entry.file.name,type:entry.file.type}});
    }
    draft.photos=files.map(entry=>entry.id).filter(id=>draft.allPhotos.has(id));
   },
   resolvePhoto:async id=>{
    const photo=draft.allPhotos.get(id);
    if(!owner(draft)||!photo?.file||!fileSrc(photo.file))return null;
    const url=await fileResolveForView(photo.file);
    return owner(draft)?url||null:null;
   },
   onCreateTask:(type,id)=>queueMicrotask(()=>taskEditor(draft,type,id)),
   onOpenTask:(id,staged)=>queueMicrotask(()=>{
    if(staged){const row=draft.tasks.get(id);if(row)taskEditor(draft,row.type,row.photoId,row);}
    else openSavedTask(draft,id);
   }),
   onSave:()=>commit(draft).then(saved=>{if(saved&&owner(draft)){clear(draft);render();}return saved;}),
   onClose:()=>queueMicrotask(()=>requestClose(draft)),
  };
  panel.props=props;
  try{panel.component=ModernoProfileComponent.mountProjectStudio(host,failed);update(draft);}
  catch{failed();}
 }
 function addSummary(summary,task,type,staged){
  summary.push({id:String(task.id),title:task.title||'Sin nombre',type,located:Boolean(task.planLocation),staged});
 }
 function update(draft){
  if(!draft.panel?.component||!owner(draft))return;
  const tasks=[];
  for(const row of draft.tasks.values())addSummary(tasks,row.task,row.task.type==='Incidencia'?'incidencia':'tarea',true);
  const p=project(draft.pid),visit=current(draft);
  if(visit)for(const task of projectDiaryVisitTasks(p,visit))addSummary(tasks,task,task.type==='Incidencia'?'incidencia':'tarea',false);
  draft.panel.component.update({...draft.panel.props,initial:draft.fields,busy:draft.busy,error:draft.error,tasks});
 }
 function make(p,entry){
  const now=new Date(),date=ModernoProjectInsights.today();
  const fields={date:entry?.date||date,time:entry?projectDiaryTime(entry.start):now.toTimeString().slice(0,5),notes:entry?.txt||'',attendees:projectDiaryAttendees(entry)};
  const allPhotos=new Map();
  for(const [index,file] of (entry?.files||[]).entries()){
   const id=file.id!=null&&!allPhotos.has(String(file.id))?String(file.id):crypto.randomUUID();
   allPhotos.set(id,{id,file,previous:projectDiaryPhotoRef(entry,file,index)});
  }
  const photos=[...allPhotos.keys()];
  return {pid:p.id,id:entry?.id||'diario-'+crypto.randomUUID(),editing:Boolean(entry),owner:fileViewIdentity(),original:entry?JSON.stringify(entry):null,
   fields,baseFields:JSON.stringify(fields),photos,basePhotos:JSON.stringify(photos),allPhotos,tasks:new Map(),busy:false,error:'',urls:new Set()};
 }
 function open(pid,id=null){
  validate();const p=project(pid);if(!p)return;
  const entry=id==null?null:projectDiaryRecords(p).find(row=>String(row.id)===String(id));if(id!=null&&!entry)return;
  if(active){
   const draft=active;
   if(String(draft.pid)===String(pid)&&(entry?draft.editing&&String(draft.id)===String(entry.id):!draft.editing)){
    if(draft.phase!=='task')present(draft);
    return;
   }
   if(requestClose(draft,()=>open(pid,id)))return;
  }
  active=make(p,entry);present(active);
 }
 function requestClose(draft,after=()=>{}){
  if(!owner(draft))return false;
  if(draft.busy)return true;
  if(!dirty(draft)){clear(draft);return false;}
  return ModernoUnsavedChanges.show({valid:()=>Boolean(owner(draft)),save:()=>commit(draft),
   leave:()=>{clear(draft);render();after();},primaryLabel:'Guardar visita'});
 }
 function navigate(after){
  const draft=active;
  if(!draft||draft.phase==='plan')return false;
  if(draft.phase==='task')return true;
  return requestClose(draft,after);
 }
 function galleryRef(draft,id){return 'diario-obra:'+encodeURIComponent(draft.id)+'/'+encodeURIComponent('id:'+id);}
 function newTaskId(draft,p){
  let id=Date.now();
  while(draft.tasks.has(String(id))||(p.tasks||[]).some(task=>String(task.id)===String(id)))id++;
  return id;
 }
 async function taskEditor(draft,type,photoId,previous){
  const p=owner(draft);
  if(!p||draft.phase!=='editor'||draft.busy)return;
  const photo=photoId?draft.allPhotos.get(photoId):null;
  if(photoId&&!photo)return;
  let preview;
  if(photo?.pending){preview=URL.createObjectURL(photo.pending);draft.urls.add(preview);}
  else if(photo&&fileSrc(photo.file))preview=await fileResolveForView(photo.file)||undefined;
  if(!owner(draft)||draft.phase!=='editor')return;
  const kind=type==='incidencia'?'Incidencia':'Diseño';
  const task=previous?.task||{id:newTaskId(draft,p),type:kind,files:[]};
  const photoInput=photo&&{name:photo.file.name||'Fotografía',type:photo.file.type||'',src:galleryRef(draft,photo.id),preview};
  draft.phase='task';unmount(draft);
  try{
   await ModernoProjectStudio.openDiaryDraftTask(p,{
    task,type:kind,photo:photoInput,pendingFiles:previous?.pendingFiles||[],
    onSave:async (next,{locate,pendingFiles=[]})=>{
     if(owner(draft)!==p||draft.phase!=='task')throw Error('La visita o tu acceso al proyecto ha cambiado.');
     draft.tasks.set(String(next.id),{type,photoId,task:next,pendingFiles});
     if(locate)draft.pendingPlacement=String(next.id);
     return next;
    },
    onClose:()=>{
     if(!owner(draft))return;
     const id=draft.pendingPlacement;draft.pendingPlacement=null;
     if(!id){present(draft);return;}
     draft.phase='plan';
     if(!ModernoProjectStudio.placeDiaryDraftTask(p,location=>{
      if(!owner(draft))return;
      if(location){const row=draft.tasks.get(id);if(row)row.task={...row.task,planLocation:location};}
      present(draft);
     })){draft.error='No se ha podido abrir el plano. Puedes guardar la visita y ubicar la tarea más adelante.';present(draft);}
    },
   });
  }catch(error){if(owner(draft)){draft.error=error.message||'No se pudo abrir la tarea.';present(draft);}}
 }
 function openSavedTask(draft,id){
  const p=owner(draft);
  if(!p||draft.phase!=='editor'||draft.busy||!(p.tasks||[]).some(task=>String(task.id)===id))return;
  draft.phase='task';unmount(draft);
  ModernoProjectStudio.openDiarySavedTask(p,id,{
   beforeNavigate:()=>{if(owner(draft))draft.phase='plan';},
   onClose:({navigated}={})=>{if(owner(draft)&&!navigated)present(draft);},
  });
 }
 function fileRecord(photo,prepared){
  const uploaded=prepared.get(photo.id);
  if(uploaded){const {name,type,size}=uploaded;return {id:photo.id,name,type,data:fileSrc(uploaded),...(size?{size}:{})};}
  return {...photo.file,id:String(photo.file.id)===photo.id?photo.file.id:photo.id};
 }
 function remapTask(task,refs){
  let modified=false;
  const files=(task.files||[]).map(file=>{
   const reference=refs.get(file?.src);
   if(!reference)return file;
   if(reference.src===file.src)return file;
   modified=true;
   if(reference.src)return {...file,src:reference.src};
   const {src,...attachment}=file;
   return {...attachment,data:reference.data};
  });
  return modified?{...task,files}:task;
 }
 async function commit(draft){
  const p=owner(draft);if(!p||draft.busy)return false;
  draft.error='';
  if(!ModernoProjectInsights.validDate(draft.fields.date)||draft.fields.time&&!projectDiaryTime(draft.fields.time)){
   draft.error='Indica una fecha y una hora válidas.';update(draft);return false;
  }
  if(!matches(draft)){draft.error='Otra persona ha cambiado esta visita. Copia tus observaciones y vuelve a abrirla antes de guardar.';update(draft);return false;}
  draft.busy=true;update(draft);
  const staged=[...draft.tasks.values()];
  const used=new Set([...draft.photos,...staged.flatMap(row=>row.photoId&&row.task.files?.some(file=>file.src===galleryRef(draft,row.photoId))?[row.photoId]:[])]);
  const newPhotos=[...used].map(id=>draft.allPhotos.get(id)).filter(photo=>photo?.pending);
  const attachments=staged.flatMap(row=>row.pendingFiles);
  const valid=()=>owner(draft)===p&&matches(draft);
  let prepared, applied=false;
  try{
   const uploads=[...newPhotos.map(photo=>photo.pending),...attachments];
   prepared=uploads.length?await ModernoProjectTaskDetail.prepareFiles(uploads,valid):{files:[],discard:async()=>{}};
   if(owner(draft)!==p)throw Error('La sesión o el proyecto han cambiado.');
   if(!matches(draft))throw Error('Otra persona ha cambiado esta visita. Copia tus observaciones y vuelve a abrirla antes de guardar.');
   const byId=new Map(newPhotos.map((photo,index)=>[photo.id,prepared.files[index]]));
   const refs=new Map();
   for(const photo of draft.allPhotos.values()){
    const file=fileRecord(photo,byId),data=fileSrc(file);
    if(!data)continue;
    const stable=galleryRef(draft,photo.id),value=draft.photos.includes(photo.id)?{src:stable}:{data};
    refs.set(stable,value);if(photo.previous)refs.set(photo.previous,value);
   }
   const before=projectChangeStart(p),oldEvents=p.events,oldTasks=p.tasks,old=current(draft);
   if(staged.some(({task})=>(oldTasks||[]).some(previous=>String(previous.id)===String(task.id))))throw Error('Una tarea nueva tiene un identificador repetido. Cancela esa tarea y vuelve a añadirla.');
   let cursor=newPhotos.length;
   const newTasks=staged.map(({task,pendingFiles})=>{
    const next=remapTask(task,refs);
    const files=[...(next.files||[]),...prepared.files.slice(cursor,cursor+pendingFiles.length)];
    cursor+=pendingFiles.length;
    return {...next,files};
   });
   const actualTasks=(oldTasks||[]).map(task=>remapTask(task,refs));
   const tasksChanged=newTasks.length>0||actualTasks.some((task,index)=>task!==oldTasks[index]);
   const linked=Array.isArray(old?.items)?[...old.items]:[];
   const linkedIds=new Set(linked.map(item=>String(item?.id)));
   for(const task of [...(old?projectDiaryVisitTasks(p,old):[]),...newTasks]){
    const id=String(task.id);
    if(!linkedIds.has(id)){linked.push({id:task.id});linkedIds.add(id);}
   }
   const entry={...old,id:draft.id,cat:'diario-obra',date:draft.fields.date,txt:draft.fields.notes.trim(),files:draft.photos.map(id=>fileRecord(draft.allPhotos.get(id),byId)),
    createdBy:old?.createdBy||state.sessionUser.name||'Equipo',createdAt:old?.createdAt||new Date().toISOString()};
   if(draft.fields.time||old?.start)entry.start=draft.fields.time;
   if(draft.fields.attendees.length||Array.isArray(old?.assignees))entry.assignees=draft.fields.attendees;
   if(linked.length||Array.isArray(old?.items))entry.items=linked;
   const nextEvents=old?oldEvents.map(row=>row===old?entry:row):[...(oldEvents||[]),entry];
   const nextTasks=[...actualTasks,...newTasks];
   p.events=nextEvents;if(tasksChanged)p.tasks=nextTasks;
   try{await persistEditorCopy();}
   catch(error){
    if(p.events===nextEvents){if(oldEvents===undefined)delete p.events;else p.events=oldEvents;}
    if(tasksChanged&&p.tasks===nextTasks){if(oldTasks===undefined)delete p.tasks;else p.tasks=oldTasks;}
    throw error;
   }
   applied=true;
   if(owner(draft)===p){if(tasksChanged)projectChangeEnd(p,before);cloudDirty();}
   return true;
  }catch(error){
   if(!applied)await prepared?.discard();
   draft.error=error.message||'No se pudo guardar la visita.';return false;
  }finally{draft.busy=false;update(draft);}
 }
 return {open,validate,navigate,dirty:()=>Boolean(active&&changed(active)),resumePlan:pid=>{
  if(active?.phase==='plan'&&active.pid===pid&&owner(active))present(active);
 }};
})();
async function projectDiaryPhoto(pid,id,index){
 if(!projectDiaryAccess())return;
 const identity=fileViewIdentity(),p=state.projects.find(p=>p.id===pid),entry=(p?.events||[]).find(e=>e.id===id&&e.cat==='diario-obra'),file=entry?.files?.[index];if(!file)return;
 const source=await fileResolveForView(file);if(!source||identity!==fileViewIdentity()||!projectDiaryAccess())return;
 const current=state.projects.find(p=>p.id===pid)?.events?.find(e=>e.id===id&&e.cat==='diario-obra')?.files?.[index];if(fileSrc(current)!==fileSrc(file))return;
 modal(`<h3>Foto de la visita</h3><img ${fileImageAttrs(fileSrc(file))} alt="${ModernoDaily.escape(file.name)}" style="display:block;width:100%;max-height:70vh;object-fit:contain"><div class="btn-row"><button class="btn btn-dark" onclick="closeModal()">Cerrar</button></div>`,true);
}

/* Shared project dialog edit transaction and unsaved change guard. */
var ModernoProjectEdit=(()=>{
 let entry=null;
 const addressKeys=['street','number','address2','city','province','cp','country','placeId'];
 const allowed=p=>p&&!p.tpl&&!_accessLoading&&['admin','colaborador','miembro'].includes(_accessRole)&&canView('proyecto')&&byBrand([p]).includes(p);
 function project(){return entry&&entry.owner===fileViewIdentity()?state.projects.find(p=>p.id===entry.id&&allowed(p)):null;}
 function cleanup(){entry=null;}
 function change(key,value){
  if(!project()||!['name','status','client','type','tags',...addressKeys].includes(key))return;
  if(addressKeys.includes(key)){entry.draft.addressChanged=true;if(key!=='placeId')entry.draft.placeId='';}
  entry.draft[key]=String(value);
 }
 function data(values){return JSON.stringify(['name','status','tags','client','type',...addressKeys].map(key=>String(values[key]??'').trim()));}
 function close(active,next){
  if(active!==entry)return;
  const {returnTo,id}=active;
  closeModal();
  next?.();
  if(!returnTo||state.view!=='proyectos')return;
  const main=document.querySelector('.main');
  if(main)main.scrollTop=returnTo.top;
  requestAnimationFrame(()=>{
   if(state.view!=='proyectos'||active.owner!==fileViewIdentity()||entry)return;
   const overview=document.getElementById('projects-overview');
   const target=overview?.shadowRoot?.querySelector(`[data-project-edit-origin="${CSS.escape(String(id))}"]`);
   const scroller=overview?.closest('.main');
   if(scroller)scroller.scrollTop=returnTo.top;
   target?.focus({preventScroll:true});
  });
 }
 async function save(){
  const p=project(),active=entry;
  if(!p||!active)throw Error('La sesión o el proyecto han cambiado.');
  const draft=active.draft, name=draft.name.trim(),client=draft.client.trim();
  if(!name||name.length>200)throw Error('Escribe un nombre de hasta 200 caracteres.');
  if(client&&client!==active.originalClient&&!ModernoNewProject.clientNames().includes(client))throw Error('Selecciona un cliente existente de la lista.');
  const changeBefore=projectChangeStart(p);
  const values={name,client:client||null,type:draft.type,status:p.status==='Archivado'?p.status:draft.status,tags:draft.tags.split(',').map(tag=>tag.trim()).filter(Boolean)};
  if(draft.addressChanged)Object.assign(values,{
   addr:ModernoNewProject.formatAddress(draft),city:draft.city.trim(),cp:draft.cp.trim(),country:draft.country.trim(),
   placeId:draft.placeId&&window.ModernoPlaces?.canPersistLocation?.()?draft.placeId:undefined,
  });
  return ModernoProjectManagement.persistFields(p,values,changeBefore,()=>entry===active&&Boolean(project()));
 }
 function navigate(next){
  if(!project())return false;
  const active=entry;
  const valid=()=>entry===active&&Boolean(project());
  const leave=()=>{if(valid())close(active,next);};
  if(data(active.draft)===active.baseline){leave();return true;}
  return ModernoUnsavedChanges.show({primaryLabel:null,discardLabel:'Descartar cambios',valid,leave});
 }
 function open(id,saved,returnTo=state.view==='proyectos'?{top:document.querySelector('.main')?.scrollTop||0}:null){
  const p=state.projects.find(item=>item.id===id);if(!allowed(p))return;
  const baseline={tags:(p.tags||[]).join(', '),client:p.client||'',name:p.name||'',type:p.type||'',status:p.status||'En progreso',...ModernoNewProject.addressFields(p),addressChanged:false};
  const active={id,owner:fileViewIdentity(),draft:{...baseline,...saved},baseline:data(baseline),originalClient:baseline.client,returnTo};
  if(!ModernoNewProject.mount('mountNewProject',{
   mode:'edit',draft:{...active.draft},brands:[],code:p.num||'',types:ModernoNewProject.types,clients:ModernoNewProject.clientNames(),
   onChange:change,
   onSave:async()=>{if(await save())close(active,render);},
   onCancel:()=>queueMicrotask(()=>{if(entry!==active||ModernoUnsavedChanges.active())return;
    if(!navigate())closeModal();}),
   onNewClient:()=>queueMicrotask(()=>{if(entry===active)projectClientCreate(id,active.draft,active.returnTo);}),
  }))return;
  entry=active;
 }
 return {open,cleanup,change,save,navigate,active:()=>Boolean(project())};
})();

/* Task phases use compact dialog actions and a reversible confirmation step. */
var ModernoTaskPhaseEditor=(()=>{
 let entry=null;
 const E=value=>ModernoDaily.escape(String(value??''));
 const identity=()=>JSON.stringify([ESTUDIO_ID,state.sessionUser?.id,state.sessionUser?.mail,_accessRole]);
 const allowed=p=>!_accessLoading&&['admin','colaborador','miembro'].includes(_accessRole)&&canView('proyecto')&&byBrand([p]).includes(p);
 function valid(ctx){return entry===ctx&&identity()===ctx.owner&&state.projects.find(p=>p.id===ctx.pid)===ctx.project&&allowed(ctx.project)&&Array.isArray(ctx.project.phases)&&(ctx.phase===null||(ctx.project.phases.includes(ctx.phase)&&(typeof ctx.phase==='object'||ctx.project.phases[ctx.index]===ctx.phase)&&JSON.stringify(ctx.phase)===ctx.snapshot));}
 function stale(){toast('La fase o la sesión ha cambiado. Vuelve a abrir Editar fase.');}
 function read(){const form=document.getElementById('task-phase-form');if(!form||!document.getElementById('overlay')?.classList.contains('open')||!document.getElementById('modalBox')?.classList.contains('task-phase-dialog'))return null;return {name:document.getElementById('phN').value,color:form.querySelector('[name=phaseColor]:checked')?.value||'#E2E2E0',start:document.getElementById('phS').value,end:document.getElementById('phE').value};}
 function show(ctx,value){
  if(!valid(ctx)){stale();return;}
  const palette=[['#fdf880','Amarillo'],['#CBBBF2','Lila'],['#F2C4A0','Melocotón'],['#BFD9C8','Verde'],['#F6DBD7','Rosa'],['#D3DDC8','Oliva'],['#E2E2E0','Gris']];
  const color=/^#(?:[\da-f]{3}|[\da-f]{6}|[\da-f]{8})$/i.test(value.color||'')?value.color:'#E2E2E0';
  if(!palette.some(([c])=>c.toLowerCase()===color.toLowerCase()))palette.push([color,'Color actual']);
  modal(`<form id="task-phase-form" onsubmit="event.preventDefault();ModernoTaskPhaseEditor.save()"><header class="task-phase-header"><h3>${ctx.phase===null?'Nueva fase':'Editar fase'} <span>· ${E(ctx.project.num||'')}</span></h3><button type="button" class="task-phase-close" aria-label="Cerrar edición de fase" onclick="closeModal()">${ico('cerrar')||'×'}</button></header>
   <div class="task-phase-body"><label for="phN">Nombre</label><input id="phN" name="name" value="${E(value.name)}" required maxlength="200" autocomplete="off" placeholder="Ej: Diseño, Obra, Licencias…">
   <fieldset class="task-phase-colors"><legend>Color</legend><div>${palette.map(([c,label],i)=>`<label class="task-phase-color" title="${E(label)}"><input class="sr-only" type="radio" name="phaseColor" value="${E(c)}" aria-label="${E(label)}" ${c.toLowerCase()===color.toLowerCase()?'checked':''}><span style="--phase-color:${E(c)}" aria-hidden="true"></span></label>`).join('')}</div></fieldset>
   <div class="task-phase-dates"><div><label for="phS">Inicio</label><input id="phS" type="date" data-range-end="phE" value="${E(value.start||'')}"></div><div><label for="phE">Fin</label><input id="phE" type="date" data-after="phS" min="${E(value.start||'')}" value="${E(value.end||'')}"></div></div><p id="task-phase-error" role="alert"></p></div>
   <footer class="modal-foot">${ctx.phase!==null?'<button type="button" class="btn task-phase-danger" onclick="ModernoTaskPhaseEditor.remove()">Eliminar fase</button>':''}<button type="button" class="btn task-phase-cancel" onclick="closeModal()">Cancelar</button><button type="submit" class="btn task-phase-primary">Guardar</button></footer></form>`);
  document.getElementById('modalBox').classList.add('task-phase-dialog');document.getElementById('phN').focus();
 }
 function open(pid,index){
  const project=state.projects.find(p=>p.id===pid);if(!project||!allowed(project))return;
  ensurePhases(project);const phase=index>=0?project.phases[index]:null;if(index>=0&&!phase)return;
  const value=phase===null?{name:'',color:'#E2E2E0',start:new Date().toISOString().slice(0,10),end:new Date(Date.now()+30*864e5).toISOString().slice(0,10)}:{name:typeof phase==='string'?phase:phase.name||phase.n||'',color:phase.color,start:phase.start,end:phase.end};
  const ctx={pid,index,project,phase,owner:identity(),snapshot:JSON.stringify(phase)};entry=ctx;show(ctx,value);
 }
 function save(){
  const ctx=entry,value=read();if(!ctx||!value)return;if(!valid(ctx)){stale();return;}
  const name=value.name.trim();let error='';
  if(!name||name.length>200)error='Escribe un nombre de hasta 200 caracteres.';
  else if([value.start,value.end].some(d=>d&&!ModernoProjectInsights.validDate(d)))error='Revisa las fechas de la fase.';
  else if(value.start&&value.end&&value.end<value.start)error='La fecha de fin debe ser igual o posterior al inicio.';
  if(error){document.getElementById('task-phase-error').textContent=error;return;}
  const next={...(ctx.phase&&typeof ctx.phase==='object'?ctx.phase:{}),...value,name};
  if(ctx.phase===null)ctx.project.phases.push(next);else ctx.project.phases[typeof ctx.phase==='object'?ctx.project.phases.indexOf(ctx.phase):ctx.index]=next;
  entry=null;persistSoon();closeModal();render();
 }
 function remove(pid,index){
  const ctx=entry,value=read();if(!ctx||!value||ctx.phase===null)return;
  if((pid!=null&&pid!==ctx.pid)||(index!=null&&index!==ctx.index)||!valid(ctx)){stale();return;}
  const name=typeof ctx.phase==='string'?ctx.phase:ctx.phase.name||ctx.phase.n||'Fase';
  askConfirm(`¿Quieres eliminar la fase «${E(name)}» de ${E(ctx.project.num||'este proyecto')}? Las tareas del proyecto se conservarán.`, 'Eliminar fase',()=>{
   if(!valid(ctx)){stale();return;}const at=typeof ctx.phase==='object'?ctx.project.phases.indexOf(ctx.phase):ctx.index;
   ctx.project.phases.splice(at,1);const current=ctx.project.curPhase||0;ctx.project.curPhase=Math.max(0,Math.min(current-(at<current?1:0),ctx.project.phases.length-1));
   entry=null;persistSoon();render();toast('Fase eliminada');
  },()=>show(ctx,value));
  const box=document.getElementById('modalBox');box.classList.add('task-phase-confirm');box.querySelector('h3').textContent='Eliminar fase';box.setAttribute('aria-label','Eliminar fase');box.querySelector('.modal-foot button')?.focus();
 }
 return {open,save,remove};
})();

function projectSettingsHtml(p){return `<div class="project-options-control"><details class="project-options"><summary class="btn btn-ghost project-options-trigger" aria-label="Opciones del proyecto" title="Opciones del proyecto">${projectMoreIcon()}</summary><div class="project-options-body"><button class="btn btn-ghost" onclick="projTab('proyecto')">Inicio del proyecto</button>
      <button class="btn btn-ghost" onclick="customizeModal(${p.id})">${ico('editar')} Editar datos</button>
      <button class="btn btn-ghost" onclick="customizeModal(${p.id},'appearance')">${ico('personalizar')} Personalizar proyecto</button>
      <button id="project-client-access" class="btn btn-ghost" onclick="projTab('cliente')">${ico('portal')} Portal del cliente</button>
      <button class="btn btn-ghost" onclick="duplicateProject(${p.id})">${ico('dup_proyecto')} Duplicar proyecto</button>
      ${_accessRole==='colaborador'||p.status==='Archivado'?'':`<button class="btn btn-ghost project-delete-action" onclick="deleteProject(${p.id})">${ico('eliminar')} Eliminar proyecto</button>`}
    </div></details></div>`;}

/* Native product accordions keep their contents mounted while opening and closing. */
var ModernoProductFolds=(()=>{
 const pending=new WeakMap();
 if(typeof document==='undefined'||!document.addEventListener)return {};
 document.addEventListener('click',event=>{
  const summary=event.target.closest?.('.shopping-product-editor .product-editor-fold>summary');if(!summary)return;
  event.preventDefault();const details=summary.parentElement,previous=pending.get(details),opening=previous?!previous.opening:!details.open,start=details.getBoundingClientRect().height;
  previous?.animation.cancel();pending.delete(details);
  if(matchMedia('(prefers-reduced-motion: reduce)').matches||!details.animate){details.open=opening;summary.setAttribute('aria-expanded',String(opening));return;}
  details.open=opening;const end=details.getBoundingClientRect().height;details.open=true;
  const animation=details.animate([{height:start+'px',overflow:'hidden'},{height:end+'px',overflow:'hidden'}],{duration:200,easing:'ease-in-out'}),record={animation,opening};
  pending.set(details,record);summary.setAttribute('aria-expanded',String(opening));
  animation.finished.then(()=>{if(pending.get(details)!==record)return;pending.delete(details);details.open=opening;}).catch(()=>{});
 });
 return {};
})();

/* Shopping list settings are a metadata draft; existing transfer and delete flows remain explicit. */
var ModernoRoomSettings=(()=>{
 let entry=null;
 const E=v=>ModernoDaily.escape(String(v??''));
 const allowed=p=>!_accessLoading&&['admin','miembro','colaborador'].includes(_accessRole)&&canView('proyecto')&&byBrand([p]).includes(p);
 function valid(ctx){return entry===ctx&&shoppingProductIdentity()===ctx.owner&&allowed(ctx.p)&&state.currentProject===ctx.p.id&&state.projects.filter(p=>p.id===ctx.p.id).length===1&&state.projects.includes(ctx.p)&&ctx.p.rooms.filter(r=>r.id===ctx.r.id).length===1&&ctx.p.rooms.includes(ctx.r)&&JSON.stringify([ctx.r.name,ctx.r.icon])===ctx.snapshot;}
 function stale(){toast('La lista o la sesión ha cambiado. Vuelve a abrir sus ajustes.');}
 function read(){const ctx=entry,form=document.getElementById('shopping-list-settings-form');if(!ctx||ctx.form!==form||!form?.isConnected||!document.getElementById('overlay').classList.contains('open'))return null;return {name:document.getElementById('rmName').value,icon:ctx.icon};}
 function show(ctx,draft){
  if(!valid(ctx)){stale();return;}ctx.icon=draft.icon;
  modal(`<form id="shopping-list-settings-form" class="shopping-list-settings" onsubmit="event.preventDefault();ModernoRoomSettings.save()"><header><h3>Ajustes de la lista</h3><button type="button" class="product-editor-close" aria-label="Cerrar ajustes de la lista" onclick="closeModal()">×</button></header>
  <div class="shopping-list-settings-body"><label for="rmName">Nombre</label><input id="rmName" value="${E(draft.name)}" required maxlength="200" autocomplete="off">
   <div class="shopping-list-icon-picker"><button type="button" id="rmIconToggle" class="btn btn-ghost" aria-expanded="false" aria-controls="rmIcons" onclick="ModernoRoomSettings.toggleIcons()"><span id="rmIconPreview" aria-hidden="true">${rico(draft.icon)}</span>Cambiar icono</button><div id="rmIcons" hidden>${picker(draft.icon)}</div></div>
   <div class="shopping-list-settings-actions"><button type="button" class="btn btn-ghost" onclick="ModernoRoomSettings.action('export')">${ico('rm_exportar')} Exportar a otro proyecto</button><button type="button" class="btn btn-ghost" onclick="ModernoRoomSettings.action('import')">${ico('rm_importar')} Importar de otro proyecto</button><button type="button" class="btn btn-ghost" onclick="ModernoRoomSettings.action('duplicate')">${ico('copiar')} Duplicar lista</button></div>
  </div><footer><div><p>Eliminar la lista borrará todos sus productos.</p><div class="shopping-list-settings-footer"><button type="button" class="btn room-settings-delete" onclick="ModernoRoomSettings.remove()">Eliminar</button><button type="submit" class="btn room-settings-save">Guardar</button></div></div></footer></form>`);
  ctx.form=document.getElementById('shopping-list-settings-form');document.getElementById('rmName').focus();
 }
 function picker(icon){return `<div class="shopping-list-icon-grid" role="group" aria-label="Iconos de la lista">${Object.keys(RICONS).map(key=>`<button type="button" data-icon="${E(key)}" aria-label="Icono ${E(key)}" aria-pressed="${key===icon}" title="${E(key)}" onclick="ModernoRoomSettings.icon(this.dataset.icon)">${rico(key)}</button>`).join('')}</div>`;}
 function toggleIcons(){if(!read()||!valid(entry))return;const icons=document.getElementById('rmIcons'),opening=icons.hidden;icons.hidden=!opening;document.getElementById('rmIconToggle').setAttribute('aria-expanded',String(opening));}
 function open(pid,rid){const p=state.projects.find(p=>p.id===pid),r=p?.rooms?.find(r=>r.id===rid);if(!p||!r||!allowed(p))return;const ctx={p,r,owner:shoppingProductIdentity(),snapshot:JSON.stringify([r.name,r.icon]),icon:r.icon||''};entry=ctx;show(ctx,{name:r.name||'',icon:r.icon||''});}
 function icon(value){const draft=read(),ctx=entry;if(!draft||!valid(ctx)||!Object.hasOwn(RICONS,value))return;ctx.icon=value;document.getElementById('rmIconPreview').innerHTML=rico(value);document.querySelectorAll('#rmIcons [data-icon]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.icon===value)));}
 function save(){const draft=read(),ctx=entry;if(!draft)return;if(!valid(ctx)){stale();return;}const name=draft.name.trim();if(!name||name.length>200){document.getElementById('rmName').focus();return;}ctx.r.name=name;if((ctx.r.icon||'')!==draft.icon)ctx.r.icon=draft.icon;entry=null;persistSoon();closeModal();render();toast('Lista actualizada');}
 function action(kind){const draft=read(),ctx=entry;if(!draft)return;if(!valid(ctx)){stale();return;}if(draft.name!==String(ctx.r.name||'')||draft.icon!==(ctx.r.icon||'')){toast('Guarda los cambios de nombre o icono antes de usar esta acción.');return;}if(kind==='duplicate')return duplicateShoppingRoom(ctx.p.id,ctx.r.id);if(!['export','import'].includes(kind))return;closeModal();return kind==='export'?roomToProjectModal(ctx.p.id,ctx.r.id):roomFromProjectModal(ctx.p.id,ctx.r.id);}
 function remove(){const draft=read(),ctx=entry;if(!draft)return;if(!valid(ctx)){stale();return;}shoppingRoomDelete(ctx.p.id,ctx.r.id,()=>show(ctx,draft),()=>valid(ctx));}
 return {open,icon,toggleIcons,save,action,remove};
})();
