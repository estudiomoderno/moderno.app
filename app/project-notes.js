/* Notebook records travel in the existing project note field. Keep the legacy notes text separate. */
const ModernoProjectNotes=(()=>{
 'use strict';
 const prefix='moderno-notas/1\n';
 const types=new Set(['document','canvas']);
 const imageType=/^image\/(?:png|jpeg|webp|gif)$/i;
 const dataImage=/^data:image\/(?:png|jpeg|webp|gif);base64,/i;
 let current=null;
 function read(raw){
  if(typeof raw==='string'&&raw.startsWith(prefix)){
   try{
    const value=JSON.parse(raw.slice(prefix.length));
    if(value?.v===1&&Array.isArray(value.books)&&value.books.every(book=>book&&typeof book.id==='string'&&Array.isArray(book.pages)&&book.pages.every(page=>page&&typeof page.id==='string'&&types.has(page.type))))return {value,readOnly:false};
   }catch{}
   return {value:{v:1,books:[]},readOnly:true};
  }
  return {value:{v:1,books:[],...(raw==null?{}:{previous:raw})},readOnly:false};
 }
 function allowed(entry){
  return current===entry&&entry.config.valid()&&!entry.readOnly&&entry.frame.isConnected;
 }
 function status(entry){
  entry.api?.status({busy:!!entry.saving||entry.uploads.size>0,dirty:entry.revision!==entry.saved,error:entry.error,legacy:entry.config.legacy()});
 }
 async function upload(entry,file){
  if(!allowed(entry))throw Error('El proyecto o la sesión han cambiado.');
  if(!imageType.test(file?.type)||file.size>8*1024*1024)throw Error('Elige una imagen JPG, PNG, WebP o GIF de hasta 8 MB.');
  const source=await fileUp(file);
  if(!allowed(entry))throw Error('El proyecto o la sesión han cambiado.');
  if(!source||sb&&dataImage.test(source))throw Error('No se pudo subir la imagen. Vuelve a intentarlo.');
  return source;
 }
 async function load(entry,source){
  if(!allowed(entry)&&!(current===entry&&entry.config.valid()))throw Error('El proyecto o la sesión han cambiado.');
  if(dataImage.test(source))return source;
  if(entry.loaded.has(source))return entry.loaded.get(source);
  const promise=(async()=>{
   const url=await fileResolveForView({data:source});
   if(!url||current!==entry||!entry.config.valid())throw Error('No se pudo abrir la imagen de esta nota.');
   const response=await fetch(url,{signal:entry.signal.signal});
   if(!response.ok)throw Error('No se pudo abrir la imagen de esta nota.');
   const blob=await response.blob();
   const data=await _readDataURL(blob);
   if(!dataImage.test(data)||current!==entry||!entry.config.valid())throw Error('La imagen o la sesión han cambiado.');
   entry.assets.set(data,source);
   return data;
  })();
  entry.loaded.set(source,promise);
  try{return await promise;}catch(error){entry.loaded.delete(source);throw error;}
 }
 async function normalizeCanvasFiles(entry,draft){
  for(const book of draft.books)for(const page of book.pages){
   if(page.type!=='canvas'||!Array.isArray(page.content?.files))continue;
   for(const file of page.content.files){
    const source=file.dataURL;
    if(!dataImage.test(source)||!sb)continue;
    let ref=entry.assets.get(source);
    if(!ref){
     const blob=_dataUrlBlob(source);
     if(!blob)throw Error('No se pudo leer una imagen del lienzo.');
     const ext=blob.type.split('/')[1];
     ref=await upload(entry,new File([blob],'imagen-nota.'+ext,{type:blob.type}));
     entry.assets.set(source,ref);
     entry.loaded.set(ref,Promise.resolve(source));
    }
    file.dataURL=ref;
   }
  }
 }
 async function save(entry=current){
  if(!entry||!allowed(entry))return false;
  if(entry.uploads.size){await Promise.all(entry.uploads);return save(entry);}
  clearTimeout(entry.timer);
  if(entry.saving)return entry.saving.then(()=>entry.revision===entry.saved?true:save(entry));
  if(entry.revision===entry.saved)return true;
  const revision=entry.revision,draft=structuredClone(entry.value);
  entry.error='';
  const operation=(async()=>{
   await normalizeCanvasFiles(entry,draft);
   const project=entry.config.project();
   if(!allowed(entry)||!project)throw Error('El proyecto o la sesión han cambiado.');
   if(project.note!==entry.base)throw Error('Los cuadernos cambiaron desde otro lugar. Conserva tu edición antes de volver a abrirlos.');
   const next=prefix+JSON.stringify(draft),previous=entry.base;
   project.note=next;
   try{
    await persistEditorCopy();
    if(!allowed(entry)||entry.config.project()?.note!==next)throw Error('Los cuadernos cambiaron durante el guardado.');
   }catch(error){if(project.note===next){if(previous===undefined)delete project.note;else project.note=previous;}throw error;}
   entry.base=next;entry.saved=revision;
   if(entry.revision===revision)entry.value=draft;
   cloudDirty();
   return true;
  })();
  entry.saving=operation;
  status(entry);
  try{return await operation;}
  catch(error){entry.error=error.message||'No se pudieron guardar los cuadernos.';throw error;}
  finally{if(entry.saving===operation){entry.saving=null;status(entry);}}
 }
 function change(entry,value){
  if(!allowed(entry))return;
  entry.value=structuredClone(value);entry.revision++;entry.error='';
  clearTimeout(entry.timer);status(entry);
  entry.timer=setTimeout(()=>save(entry).catch(()=>{}),450);
 }
 function position(entry){
  const anchor=entry.anchor;if(!anchor?.isConnected)return;
  const bounds=anchor.getBoundingClientRect(),scroll=anchor.closest('.main')?.getBoundingClientRect();
  const top=Math.max(bounds.top,scroll?.top??0),bottom=Math.min(innerHeight,scroll?.bottom??innerHeight);
  const end=window.ModernoProjectStudio?.toolContentBottom?.(bottom)??bottom;
  const height=Math.max(0,Math.min(end,bottom-58)-top);
  Object.assign(entry.frame.style,{top:top+'px',left:bounds.left+'px',width:bounds.width+'px',height:height+'px'});
  const minSpace=height;
  if(anchor.style.minHeight!==minSpace+'px')anchor.style.minHeight=minSpace+'px';
 }
 function stop(){
  const entry=current;if(!entry)return;
  current=null;clearTimeout(entry.timer);entry.signal.abort();entry.observer.disconnect();entry.theme.disconnect();entry.frame.remove();
 }
 function show(anchor,config){
  const project=config.project();if(!project)return;
  if(current&&current.config.key!==config.key)stop();
  if(current){
   current.config=config;current.anchor=anchor;observe(current);
   if(!current.saving&&current.saved===current.revision&&current.base!==project.note){
    const data=read(project.note);current.base=project.note;current.value=data.value;current.readOnly=data.readOnly;
    current.api?.replace(current.value,current.readOnly);
   }
   status(current);return;
  }
  const frame=document.createElement('iframe');
  frame.className='project-notes-frame';frame.title='Cuadernos y páginas del proyecto';
  frame.allow='clipboard-write';frame.referrerPolicy='no-referrer';
  const data=read(project.note);
  const entry={frame,anchor,config,base:project.note,value:data.value,readOnly:data.readOnly,
   signal:new AbortController(),loaded:new Map(),assets:new Map(),uploads:new Set(),saved:0,revision:0,active:config.selection||'legacy'};
  current=entry;
  entry.observer=new ResizeObserver(()=>position(entry));
  const theme=()=>entry.api?.theme(document.body.classList.contains('dark'));
  entry.theme=new MutationObserver(theme);entry.theme.observe(document.body,{attributes:true,attributeFilter:['class']});
  const reposition=()=>position(entry);
  window.addEventListener('resize',reposition,{signal:entry.signal.signal});
  window.addEventListener('scroll',reposition,{capture:true,signal:entry.signal.signal});
  document.addEventListener('visibilitychange',()=>{
   if(document.hidden&&allowed(entry)){entry.api?.capture();if(dirty())save(entry).catch(()=>{});}
  },{signal:entry.signal.signal});
  frame.addEventListener('load',()=>{
   if(current!==entry||!entry.config.valid())return;
   const connect=frame.contentWindow?.ModernoNotesFrame?.connect;
   if(!connect){stop();entry.config.onFailure();return;}
   entry.api=connect({value:entry.value,selection:entry.active,readOnly:entry.readOnly,legacy:entry.config.legacy(),
    change:value=>change(entry,value),save:()=>save(entry),
    select:id=>{if(current===entry){entry.active=id;entry.config.select(id);}},
    editLegacy:text=>entry.config.editLegacy(text),saveLegacy:()=>entry.config.saveLegacy(),
    upload:file=>{
     const pending=upload(entry,file);entry.uploads.add(pending);status(entry);
     const finished=()=>{entry.uploads.delete(pending);status(entry);};pending.then(finished,finished);
     return pending;
    },load:src=>load(entry,src),valid:()=>current===entry&&entry.config.valid()});
   theme();status(entry);
  },{once:true,signal:entry.signal.signal});
  frame.src='/brand/project-notes/frame.html?v=1';document.body.append(frame);observe(entry);
 }
 function observe(entry){
  entry.observer.disconnect();entry.observer.observe(entry.anchor);
  const main=entry.anchor.closest('.main');if(main)entry.observer.observe(main);
  position(entry);
 }
 function dirty(){return !!current&&(current.saving||current.uploads.size>0||current.saved!==current.revision);}
 function navigate(action){
  const entry=current;if(!entry||!allowed(entry))return false;
  entry.api?.capture();if(!dirty())return false;
  if(entry.leaving)return true;
  entry.leaving=true;
  void save(entry).then(saved=>{if(saved&&allowed(entry))action?.();}).catch(()=>{
   if(!allowed(entry))return;
   ModernoUnsavedChanges.show({primaryLabel:'Guardar notas',valid:()=>allowed(entry),save:()=>save(entry),
    discard:()=>{entry.value=read(entry.base).value;entry.saved=entry.revision;entry.api?.replace(entry.value,entry.readOnly);},leave:()=>action?.()});
  }).finally(()=>{entry.leaving=false;});
  return true;
 }
 return {show,stop,dirty,navigate,capture:()=>current?.api?.capture(),updateLegacy:()=>{if(current)status(current);},isWorkspace:raw=>typeof raw==='string'&&raw.startsWith(prefix)};
})();
