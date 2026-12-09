/* Presentation for the existing project shopping lists. The app still owns editing and saving. */
window.ModernoProjectShopping=(()=>{
 'use strict';
 const percent=new Intl.NumberFormat('es-ES',{style:'percent',maximumFractionDigits:2});
 const emptyFilters={label:'',supplier:'',min:'',max:'',status:''};
 const hasAmount=value=>value!==null&&value!==undefined&&value!==''&&Number.isFinite(Number(value));
 const money=value=>hasAmount(value)?fmt(value):'Por confirmar';
 const unique=values=>[...new Set(values.filter(Boolean).map(String))].sort((a,b)=>a.localeCompare(b,'es'));
 const choices=values=>unique(values).map(value=>({id:value,label:value}));
 const sectionName=section=>String(section.name||'General');
 const sectionId=index=>'shopping-group-'+index;

 function externalUrl(value){
  try{const url=new URL(value);return ['http:','https:'].includes(url.protocol)?url.href:'';}
  catch{return '';}
 }
 function projectItem(row,showCost){
  const {it,si,ii}=row, name=String(it.name||'Producto');
  const quantity=hasAmount(it.qty)?Number(it.qty).toLocaleString('es-ES',{maximumFractionDigits:20})+' '+((!it.unit||it.unit==='ud')&&Number(it.qty)!==1?'uds':unitLabel(it.unit)):'Por confirmar';
  const discount=showCost&&hasAmount(it.cost)&&Number(it.price)>0&&Number(it.cost)<=Number(it.price)
   ? percent.format((Number(it.price)-Number(it.cost))/Number(it.price)):'';
  const fields=[
   ['Dimensiones',it.dims],['Material',it.material],['Color',it.color],['Proveedor',it.supplier],
   ['Referencia / SKU',it.sku],['Plazo de entrega',it.plazo],['Cantidad',quantity],['Precio unitario',money(it.price)],
  ];
  if(showCost)fields.push(['Coste profesional',money(it.cost)],['Descuento profesional',discount]);
  return {
   key:si+':'+ii+':'+String(it.id??''),section:si,index:ii,name,supplier:String(it.supplier||''),
   image:typeof it.img==='string'?it.img:'',url:externalUrl(it.url),status:String(it.status||''),clientAdded:it.clientAdded===true,
   total:hasAmount(it.price)&&hasAmount(it.qty)?fmt(it.price*it.qty):'Total por confirmar',quantity,
   details:fields.map(([label,value])=>[label,String(value??'')]),note:String(it.note||''),
   comments:(Array.isArray(it.comments)?it.comments:[]).filter(comment=>typeof comment?.txt==='string').map(comment=>({
    author:String(comment.who||'Cliente'),text:comment.txt,date:String(comment.when||''),
   })),
   cursor:window.ModernoProjectCursors?.productKey(it)||'',
  };
 }
 function getSections(room,grouped,order,query,filters,limit,showCost){
  const search=_capNorm(query),filtering=search||Object.values(filters).some(Boolean);
  const items=shoppingRoomSortedRows(room,order).filter(({it,label})=>
   (!search||_capNorm([it.name,it.sku,it.supplier].join(' ')).includes(search))&&
   shoppingRoomLabelMatches(label,filters.label)&&(!filters.supplier||it.supplier===filters.supplier)&&
   (!filters.status||it.status===filters.status)&&(!filters.min||it.price>=+filters.min)&&(!filters.max||it.price<=+filters.max));
  const counts=new Map(),products=new Map();
  items.forEach((row,index)=>{
   counts.set(row.si,(counts.get(row.si)||0)+1);
   if(index>=limit)return;
   if(!products.has(row.si))products.set(row.si,[]);
   products.get(row.si).push(projectItem(row,showCost));
  });
  const sections=grouped.flatMap((section,index)=>!filtering||counts.has(index)?[{
   ...section,products:products.get(index)||[],
  }]:[]);
  return {sections,remaining:Math.max(0,items.length-limit),matches:items.length};
 }
 function loadImage(img,source){
  const template=document.createElement('template');
  template.innerHTML='<img '+fileImageAttrs(source)+'>';
  const attributes=template.content.firstElementChild;
  for(const name of ['src','data-private-file'])if(attributes.hasAttribute(name))img.setAttribute(name,attributes.getAttribute(name));
  return fileLoadImage(img);
 }
 function mount(panel,project,context,mountControls){
  const {r:room}=getRoom();
  if(!room)return;
  context.shoppingRoom=room.id;
  const host=document.createElement('div');
  host.className='studio-project-shopping';panel.classList.add('studio-panel-shopping');panel.append(host);
  const owner=shoppingProductIdentity();
  const valid=()=>host.isConnected&&state.view==='estancia'&&!_accessLoading&&!state.portalAnon&&
   canView('proyecto')&&owner===shoppingProductIdentity()&&getRoom().p===project&&getRoom().r===room;
  const usable=()=>valid()&&!document.querySelector('#overlay.open,dialog[open],[data-shopping-panel]');
  const initialSections=room.sections.slice(),rows=shoppingRoomRows(room);
  const sections=initialSections.map((section,index)=>({
   id:sectionId(index),index,name:sectionName(section),description:String(section.description||section.desc||''),
   count:section.items.length,total:fmt(section.items.reduce((sum,item)=>sum+item.price*item.qty,0)),
  }));
  const items=new Map(rows.map(({it,si,ii})=>[si+':'+ii,it]));
  const showCost=_accessRole!=='colaborador'&&myAccessLevel()!=='colab',cost=showCost?roomCost(room):null;
  const canOrganize=showCost;
  const viewState=context.shoppingLists.get(String(room.id))||{closed:[],limit:60};
  context.shoppingLists.set(String(room.id),viewState);
  const validSection=index=>Boolean(initialSections[index]&&room.sections[index]===initialSections[index]);
  const validProduct=product=>validSection(product.section)&&room.sections[product.section].items[product.index]===items.get(product.section+':'+product.index);
  const nativeActions={
   overview:()=>projTab('listas'),create:shoppingRoomCreateList,settings:()=>roomMenu(project.id,room.id),
   export:exportRoomModal,refresh:()=>ProductClipper.refreshPrices(),margin:marginModal,section:newSection,
  };
  function openSectionAction(index,action){
   if(!usable()||!canOrganize||!validSection(index))return;
   if(action==='rename')renameSection(index);
   else if(action==='delete')delSection(index);
   else if(action==='up'||action==='down')shoppingReorder(index,null,index+(action==='up'?-1:1));
  }
  mountControls(host,{
   kind:'project-shopping',name:String(room.name||'Lista'),room:String(room.id),
   rooms:(project.rooms||[]).map(r=>({id:String(r.id),label:String(r.name||'Lista')})),
   total:fmt(roomTotal(room)),count:rows.length,cost:showCost?money(cost):'',gain:showCost?money(cost===null?null:roomTotal(room)-cost):'',
   margin:showCost&&room.margin?room.margin+'%':'',
   initial:{...viewState,filters:Object.fromEntries(Object.keys(emptyFilters).map(key=>[key,state.rf?.[key]||''])),query:state.roomSearch||'',sort:shoppingRoomSort,view:shoppingRoomViewMode},
   labels:[{id:'none',label:'Sin etiqueta'},...shoppingRoomLabels(room).map(label=>({id:'label:'+label,label}))],
   suppliers:choices(rows.map(row=>row.it.supplier)),statuses:choices(rows.map(row=>row.it.status)),
   sorts:shoppingSortOptions.map(([id,label])=>({id,label})),
   canRefresh:ProductClipper.canRefreshPrices(room),canOrganize,
   getSections:(sort,query,filters,limit)=>getSections(room,sections,sort,query,filters,limit,showCost),
   onRoom:id=>{
    if(!usable())return;
    const index=project.rooms.findIndex(item=>String(item.id)===id);
    requestAnimationFrame(()=>{if(usable()&&shoppingRoomChoose(index))document.querySelector('.studio-project-shopping')?.shadowRoot?.querySelector('[data-shopping-picker]')?.focus();});
   },
   onAction:action=>requestAnimationFrame(()=>{
    if(usable()&&Object.hasOwn(nativeActions,action)&&(action!=='margin'||showCost))nativeActions[action]();
   }),
   onSection:(index,action)=>requestAnimationFrame(()=>openSectionAction(index,action)),
   onAdd:(index,source)=>{if(usable()&&validSection(index))shoppingRoomAddProduct(index,source);},
   onProduct:(product,action)=>{if(usable()&&validProduct(product)){
    if(action==='edit')itemModal(product.section,product.index);
    else if(action==='photo')imgZoom(product.section,product.index);
   }},
   loadImage,
   onState:patch=>{
    if(!valid())return;
    if(patch.closed)viewState.closed=patch.closed;
    if(patch.limit)viewState.limit=patch.limit;
    if(patch.filters)state.rf=patch.filters;
    if(patch.query!==undefined)state.roomSearch=patch.query;
    if(patch.sort)shoppingRoomSort=patch.sort;
    if(patch.view){shoppingRoomViewMode=patch.view;document.dispatchEvent(new Event('moderno:cursor-context'));}
   },
   onMove:(event,product)=>{
    if(!usable()||!canOrganize||shoppingRoomSort!=='manual'||!validProduct(product))return;
    if(event.type==='keydown'){
     if(!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(event.key))return;
     const item=items.get(product.section+':'+product.index);
     shoppingMoveKey(event,product.section,product.index);
     const key=window.ModernoProjectCursors?.productKey(item);
     if(key)requestAnimationFrame(()=>{
      if(getRoom().r!==room||shoppingProductIdentity()!==owner)return;
      const root=document.querySelector('.studio-project-shopping')?.shadowRoot;
      root?.querySelector('[data-cursor-product="'+CSS.escape(key)+'"] .shopping-product-grip')?.focus({preventScroll:true});
     });
    }else{
     shoppingMoveStart(event,product.section,product.index);
    }
   },
   onDrag:(event,product,phase)=>{
    if(phase==='end'){dragIt=null;return;}
    if(!usable()||!canOrganize||shoppingRoomSort!=='manual'||!validProduct(product))return;
    if(phase==='start'){
     dragItem(event,product.section,product.index);
     event.dataTransfer.setData('text/plain','Producto de la lista');
    }
    else dropItemRow(event,product.section,product.index);
   },
  });
 }
 function fallback(host){
  const replacement=document.createElement('template');
  replacement.innerHTML=vRoom(true);
  const panel=replacement.content.querySelector('#project-tab-panel');
  if(panel){host.replaceWith(...panel.children);shoppingRoomAddEnhance();}
 }
 let shoppingPanel=null;
 function present(kind,options){
  if(shoppingPanel||!window.ModernoProfileComponent?.mountShoppingForm)return null;
  const host=document.createElement('div');host.dataset.shoppingPanel=kind;
  const focused=document.activeElement,origin=focused?.shadowRoot?.activeElement||focused;
  const {p, r}=getRoom(),owner=shoppingProductIdentity();
  if(!p||!r||state.view!=='estancia'||!canView('proyecto')||_accessLoading)return null;
  document.body.append(host);
  let component,closed=false;
  const panel={kind,host,valid:()=>{
   const current=getRoom();
   return shoppingPanel===panel&&!closed&&host.isConnected&&state.view==='estancia'&&String(current.p?.id)===String(p.id)&&String(current.r?.id)===String(r.id)&&shoppingProductIdentity()===owner&&canView('proyecto')&&!_accessLoading;
  },update(patch){
   if(!panel.valid())return;
   Object.assign(options,patch);
   component.update({kind, ...options, onClose:()=>panel.close()});
  },close(restore=true){
   if(closed)return;
   closed=true;if(shoppingPanel===panel)shoppingPanel=null;
   options.onDispose?.();
   queueMicrotask(()=>{
    component?.unmount();host.remove();
    if(restore&&!shoppingPanel&&origin?.isConnected)origin.focus({preventScroll:true});
   });
  }};
  shoppingPanel=panel;
  try{
   component=ModernoProfileComponent.mountShoppingForm(host,()=>{panel.close();toast('No se pudo abrir la ficha de Compras. Vuelve a intentarlo.');});
   panel.update({});
   return panel;
  }catch(error){panel.close();toast('No se pudo abrir la ficha de Compras. Vuelve a intentarlo.');return null;}
 }
 document.addEventListener('moderno:app-shell',()=>{if(shoppingPanel&&!shoppingPanel.valid())shoppingPanel.close(false);});
 function currentItem(si,ii){return getRoom().r?.sections?.[si]?.items?.[ii];}
 function productImages(item){
  return uniqueInOrder([item.img,...(Array.isArray(item.files)?item.files:[]).filter(file=>file?.type?.startsWith('image/')).map(fileSrc)]);
 }
 function uniqueInOrder(images){return [...new Set(images.filter(image=>typeof image==='string'&&image))];}
 function translateProperties(value){
  const axes={width:'Ancho',height:'Altura',depth:'Fondo',length:'Largo',diameter:'Diámetro'};
  return String(value??'').replace(/\b(width|height|depth|length|diameter)(?=\s*:)/gi,axis=>axes[axis.toLowerCase()]);
 }
 function openProduct(si,ii){
  const item=currentItem(si,ii);if(!item)return;
  const panel=present('product',{
   title:item.name||'Producto',images:productImages(item),url:externalUrl(item.url),loadImage,
   fields:[['Proveedor',item.supplier],['Referencia',item.sku],['Dimensiones',translateProperties(item.dims)],['Material',item.material],['Color',item.color],
    ['Precio',hasAmount(item.price)?fmt(item.price):''],['Cantidad',hasAmount(item.qty)?String(item.qty)+' '+unitLabel(item.unit||'ud'):''],
    ['Importe total',hasAmount(item.price)&&hasAmount(item.qty)?fmt(item.price*item.qty):'']].filter(([,value])=>value!=null&&value!==''),
   onEdit:()=>{if(!panel?.valid()||currentItem(si,ii)!==item)return;panel.close(false);queueMicrotask(()=>openEditor(si,ii));},
  });
 }
 function validEditor({source}){
  const {p,r}=getRoom();
  return source?.panel?.valid()&&source.p===p&&source.room===r&&
   (!source.sectionTarget||r.sections.includes(source.sectionTarget))&&
   (!source.item||r.sections[source.si]===source.section&&r.sections[source.si].items[source.ii]===source.item);
 }
 function amountsForEditor(values){
  const amounts=shoppingProductAmounts(values.price,values.cost,values.qty);
  if(!amounts)throw Error('Revisa precio, coste y cantidad. Escribe importes válidos, iguales o mayores que cero.');
  if(values.margin!==''&&(!Number.isFinite(Number(values.margin))||Number(values.margin)<=-100))throw Error('Indica un margen superior a −100 % o deja el campo vacío.');
  return amounts;
 }
 async function prepareFiles(draft){
  const {source}=draft;
  if(!validEditor(draft))throw Error('La lista ha cambiado. Conserva tus cambios y vuelve a abrir la ficha.');
  const result={image:draft.image,files:[...draft.files]};
  async function upload(file){
   if(!validEditor(draft))throw Error('La ficha se cerró antes de incorporar los archivos.');
   if(source.uploaded?.has(file))return source.uploaded.get(file);
   const data=await fileUp(file);
   if(!data||!validEditor(draft))throw Error('No se pudo preparar «'+file.name+'». Revisa la ficha y vuelve a intentarlo.');
   source.uploaded?.set(file,data);
   return data;
  }
  if(draft.photo)result.image=await upload(draft.photo);
  for(const file of draft.pendingFiles)result.files.push({name:file.name,type:file.type||'',data:await upload(file)});
  return result;
 }
 function openEditor(si,ii,sectionTarget,suggestion){
  const {p,r}=getRoom();if(!p||!r)return;
  const item=ii>=0?currentItem(si,ii):null;if(ii>=0&&!item)return;
  const source={p,room:r,section:r.sections[si],sectionTarget,sectionLabel:sectionTarget?shoppingRoomLabel(sectionTarget):null,item,si,ii,panel:null,uploaded:new WeakMap()};
  const label=item?shoppingRoomLabel(source.section):sectionTarget?source.sectionLabel:state.rf?.label?.startsWith('label:')?state.rf.label.slice(6):'';
  const values=Object.fromEntries(['name','url','sku','supplier','price','cost','qty','unit','dims','material','color','plazo','note','desc'].map(key=>[key,String(item?.[key]??'')]));
  if(!item){values.qty='1';values.unit=r.kind==='pav'?'m2':'ud';}
  values.unit||='ud';values.label=label;
  values.margin=mgAuto(item)==='libre'?'':String(mgAuto(item)??'');
  if(suggestion&&values.price==='')values.price=String(suggestion.price);
  const showCost=_accessRole!=='colaborador'&&myAccessLevel()!=='colab';
  if(!showCost){values.cost='';values.margin='';}
  source.panel=present('editor',{
   title:item?'Editar producto':'Añadir producto',itemName:item?.name||'',values,loadImage,
   initial:{image:item?.img||'',files:[...(item?.files||[])],libId:item?.libId??null},
   status:item?.status||'',suggestion:suggestion?.text||'',showCost,labelLocked:_accessRole==='colaborador',
   units:[...new Set(['ud','m2','m','m3','l','kg','h',values.unit])].map(unit=>({value:unit,label:({ud:'Unidades',m2:'m²',m:'Metros lineales',m3:'m³',l:'Litros',kg:'Kilogramos',h:'Horas'})[unit]||unit})),
   suppliers:unique((state.clients||[]).filter(client=>client.type==='Proveedor').map(client=>client.name)),labels:shoppingRoomLabels(r),
   money:fmt,adjustAmount:shoppingProductMargin,download:(file)=>{if(validEditor({source})&&file.data)descargaArchivo(file.data,file.name);},
   onSave:async draft=>{
    amountsForEditor(draft.values);
    const attachments=await prepareFiles({...draft,source});
    saveItem(si,ii,{...draft,...attachments,source});source.panel.close(false);render();
   },
   onLibrary:_accessRole==='admin'?async draft=>{
    if(!validEditor({source})||_accessRole!=='admin')throw Error('Solo el administrador puede añadir productos a la biblioteca.');
    const {name,url,sku,supplier,margin,unit,dims,material,color,plazo,desc}=draft.values;
    const amounts=amountsForEditor(draft.values),attachments=await prepareFiles({...draft,source}),id=newLibraryId();
    if(!validEditor({source})||_accessRole!=='admin')throw Error('La sesión ha cambiado.');
    state.library.push({id,name:name||'Producto',url,sku,supplier,...amounts,margin:margin===''?null:Number(margin),unit,dims,material,color,plazo,desc,
     files:structuredClone(attachments.files),img:attachments.image,cat:aiCategory(name+' '+url)});
    persistSoon();return {...attachments,libId:id};
   }:null,
   compare:libId=>SpecMaster.comparison(libId,state.library||[],_accessRole==='admin'),
   onDelete:item?()=>{
    if(!validEditor({source}))throw Error('El producto ya no está disponible.');
    if(!delItem(si,ii))throw Error('No se pudo eliminar el producto.');
    persistSoon();source.panel.close(false);toast('Producto eliminado');
   }:null,
   actions:item&&showCost?[
    ['visibility',item.hidden?'Mostrar al cliente':'Ocultar al cliente'],['duplicate','Duplicar producto'],['copy','Copiar a otra lista'],['alternative','Añadir opción alternativa'],
   ]:[],
   onAction:action=>{
    if(!validEditor({source})||!showCost)throw Error('Un administrador debe realizar esta acción.');
    if(action==='copy'){source.panel.close(false);copyItemModal(si,ii);return;}
    if(action==='visibility')item.hidden=!item.hidden;
    else ModernoSpec.editItems(p,r,si,ii,action);
    persistSoon();source.panel.close(false);render();
    toast(action==='visibility'?(item.hidden?'Producto oculto al cliente':'Producto visible al cliente'):action==='duplicate'?'Producto duplicado':'Opción alternativa creada');
   },
  });
 }
 return {mount,fallback,present,openEditor,openProduct,validEditor};
})();
