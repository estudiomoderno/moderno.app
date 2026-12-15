/* The library renders the existing ledger, brand catalogue and project-list actions. */
window.ModernoProducts=(()=>{
 'use strict';
 const chunk=48;
 const emptyFilters={cat:'',sup:'',min:'',max:''};
 const normalize=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
 const amount=value=>value!==null&&value!==undefined&&value!==''&&Number.isFinite(Number(value));
 const categoryOf=product=>product.cat||'Otros';
 let mounted=null;
 function clear(){
  const entry=mounted;
  mounted=null;
  entry?.component?.unmount();
 }
 function fallback(entry){
  if(mounted!==entry)return;
  clear();
  if(entry.host.isConnected)entry.host.outerHTML=vLegacyLibrary();
 }
 function getScope(){return fileViewIdentity()+'|'+state.brandFilter;}
 function permitted(entry){
  return entry===mounted&&entry.host.isConnected&&entry.scope===getScope()&&state.view==='biblioteca'&&
   canView('biblioteca')&&!_accessLoading&&!state.portalAnon;
 }
 function available(){return typeof window.ModernoProfileComponent?.mountProductLibrary==='function';}
 function update(entry){
  const brands=ModernoBrands.snapshot(),isStudy=!brands.selected,library=state.library||[];
  const rawFilters=state.libF||emptyFilters;
  const filters=Object.fromEntries(Object.keys(emptyFilters).map(key=>[key,String(rawFilters[key]??'')]));
  const query=String(state.libQ||''),search=normalize(query);
  const categories=WorkflowPolish.categoryOrder([...new Set([...(state.customCats||[]),...library.map(categoryOf)])]);
  const counts=new Map();
  for(const product of library)counts.set(categoryOf(product),(counts.get(categoryOf(product))||0)+1);
  const isMatch=(product,supplier)=>
   (!search||normalize([product.name,product.sku,supplier].join(' ')).includes(search))&&
   (!isStudy||(
    (!filters.cat||categoryOf(product)===filters.cat)&&(!filters.sup||product.supplier===filters.sup)&&
    (filters.min===''||amount(product.price)&&product.price>=Number(filters.min))&&
    (filters.max===''||amount(product.price)&&product.price<=Number(filters.max))
   ));
  const products=isStudy
   ? library.flatMap((product,index)=>isMatch(product,product.supplier)?[{key:'study:'+index,product,index,supplier:product.supplier}]:[])
   : brands.rows.flatMap(record=>isMatch(record.product,record.brandName)?[{key:'brand:'+record.id,product:record.product,record,supplier:record.brandName}]:[]);
  const canUse=isStudy&&libraryAvailableProjects().length>0;
  const visible=products.slice(0,entry.limit);
  const visibleByKey=new Map(visible.map(item=>[item.key,item]));
  function chooseItem(key,action){
   if(!permitted(entry)||document.querySelector('#overlay.open,dialog[open],[data-shopping-panel]'))return;
   const item=visibleByKey.get(key);
   if(!item||ModernoBrands.snapshot().selected===isStudy)return;
   if(isStudy){
    if(state.library[item.index]!==item.product)return;
    if(action==='open')libEdit(item.index);
    if(action==='project'&&libraryAvailableProjects().length)libUse(item.index);
   }else{
    if(action==='save')ModernoBrands.openRecord(item.record);
   }
  }
  function redraw(callback){
   if(!permitted(entry))return;
   callback();entry.limit=chunk;update(entry);
  }
  const canManage=_accessRole==='admin';
  entry.component.update({
   view:isStudy?'study':'brands',filters,query,canManage,
   loading:isStudy?_accessLoading:brands.pending,unavailable:!isStudy&&brands.failed,
   products:visible.map(({key,product,record,supplier})=>({
    key,name:String(product.name||'Producto'),supplier:String(supplier||''),reference:String(product.sku||''),
    image:typeof product.img==='string'?product.img:'',category:categoryOf(product),
    price:amount(product.price)?fmt(product.price):'',unit:product.unit?unitLabel(product.unit):'',
    suggestedCategory:isStudy&&product.ai===true,
    action:record?(record.rights.saveToStudy?'save':null):(canUse?'project':null),
   })),
   count:products.length,currency:state.account?.currency||'EUR',canAdd:true,
   categories:categories.map(name=>({name,count:counts.get(name)||0,image:Object.hasOwn(state.catImgs||{},name)?state.catImgs[name]:''})),
   suppliers:[...new Set(library.map(product=>product.supplier).filter(Boolean).map(String))].sort((a,b)=>a.localeCompare(b,'es')),
   onView:view=>{if(permitted(entry)){entry.limit=chunk;ModernoBrands.choose(view==='brands');}},
   onQuery:value=>redraw(()=>{state.libQ=value;}),
   onFilter:value=>redraw(()=>{state.libF=value;}),
   onOpen:key=>chooseItem(key,'open'),
   onAction:chooseItem,
   onMore:()=>{if(permitted(entry)){entry.limit+=chunk;update(entry);}},
   onRetry:()=>{if(permitted(entry)){ModernoBrands.retry();update(entry);}},
   onAdd:()=>{if(permitted(entry))libEdit(-1);},
   onCapture:()=>{if(permitted(entry))ProductClipper.open('biblioteca');},
   onCategoryAdd:name=>{if(!permitted(entry)||_accessRole!=='admin'||!addLibCat(name))return false;persistSoon();update(entry);return true;},
   onCategoryRename:name=>{if(permitted(entry)&&_accessRole==='admin'&&categories.includes(name))catRenameModal(name);},
   onCategoryImage:(name,file)=>{if(permitted(entry)&&_accessRole==='admin'&&categories.includes(name))setLibraryCategoryImage(name,file);},
   onCategoryMove:(name,offset)=>{if(permitted(entry)&&_accessRole==='admin'&&categories.includes(name))WorkflowPolish.categoryMove(name,categories.indexOf(name)+offset);},
   onCategoryDrag:event=>{if(permitted(entry)&&_accessRole==='admin')WorkflowPolish.categoryDrag(event);},
   loadImage:fileLoadProductImage,
  });
 }
 function refresh(){
  const placeholder=document.querySelector('[data-product-library]');
  if(!placeholder||!available()){clear();return;}
  const scope=getScope();
  if(mounted?.scope===scope&&mounted.host!==placeholder)placeholder.replaceWith(mounted.host);
  if(mounted?.scope!==scope){
   clear();
   const entry={host:placeholder,scope,component:null,limit:chunk};
   mounted=entry;
   try{entry.component=window.ModernoProfileComponent.mountProductLibrary(placeholder,()=>queueMicrotask(()=>fallback(entry)));}
   catch(error){fallback(entry);return;}
  }
  update(mounted);
 }
 return {available,refresh};
})();
