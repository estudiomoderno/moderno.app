/* Notebook records travel in the existing project note field. Keep the legacy notes text separate. */
const ModernoProjectNotes=(()=>{
 'use strict';
 const prefix='moderno-notas/1\n';
 const types=new Set(['document','canvas']);
 const imageType=/^image\/(?:png|jpeg|webp|gif)$/i;
 const dataImage=/^data:image\/(?:png|jpeg|webp|gif);base64,/i;
 const pdfType='application/pdf',pdfPrefix='moderno-notas-pdf/1:';
 const sourceType=source=>typeof source==='string'&&(/^(https?:\/\/|data:(?:application\/pdf|image\/(?:png|jpeg|webp|gif));base64,)/i).test(source);
 const isPdf=file=>file?.type===pdfType||/\.pdf$/i.test(file?.name||'');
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
  entry.api?.status({busy:!!entry.saving||entry.uploads.size>0,dirty:entry.revision!==entry.saved,error:entry.error,legacy:entry.config.legacy(),recovery:entry.recovery});
 }
 function pdfSource(source){
  if(typeof source!=='string')return null;
  const parsed=/^moderno-notas-pdf\/1:([1-9]\d{0,3}):(.*)$/.exec(source);
  return parsed&&sourceType(parsed[2])?{page:Number(parsed[1]),source:parsed[2]}:null;
 }
 function imageRefs(value){
  const refs=new Map();
  function collect(node,page){
   if(node?.type==='image'&&sourceType(node.attrs?.src)&&!refs.has(node.attrs.src))refs.set(node.attrs.src,page);
   if(Array.isArray(node?.content))node.content.forEach(child=>collect(child,page));
  }
  for(const book of value.books)for(const page of book.pages){
   if(page.type==='document')collect(page.content,page.id);
   if(page.type==='canvas')for(const file of page.content?.files||[]){
    const source=pdfSource(file.dataURL)?.source||file.dataURL;
    if(sourceType(source)&&!refs.has(source))refs.set(source,page.id);
   }
  }
  return refs;
 }
 function documents(project){
  if(typeof project?.note!=='string'||!project.note.startsWith(prefix))return [];
  const {value}=read(project.note);
  if(!Array.isArray(value.assets))return [];
  const refs=imageRefs(value),out=[];
  for(const file of value.assets){
   const page=refs.get(file?.data);
   if(typeof file?.id==='string'&&typeof file.name==='string'&&page){out.push({...file,page});refs.delete(file.data);}
  }
  return out;
 }
 function projectFiles(entry){
  const project=entry.config.project();
  return [...(project?.files||[]),...(project?.obraPlanos||[])].filter(file=>file&&!file.docKind&&!file.docRef&&!file.subiendo&&sourceType(fileSrc(file))&&(imageType.test(file.type||'')||isPdf(file)));
 }
 async function upload(entry,file){
  if(!allowed(entry))throw Error('El proyecto o la sesión han cambiado.');
  const pdf=isPdf(file),mime=pdf?pdfType:file?.type;
  if(!pdf&&!imageType.test(mime||'')||!file?.size||file.size>(pdf?50:8)*1024*1024)throw Error('Elige una imagen JPG, PNG, WebP o GIF de hasta 8 MB o un PDF de hasta 50 MB.');
  const source=await fileUp(file);
  if(!allowed(entry))throw Error('El proyecto o la sesión han cambiado.');
  if(!sourceType(source)||sb&&source.startsWith('data:'))throw Error('No se pudo subir el archivo. Vuelve a intentarlo.');
  entry.uploaded.set(source,{id:crypto.randomUUID(),name:file.name,type:mime,size:file.size,data:source,createdAt:new Date().toISOString()});
  return source;
 }
 function blobFromProject(entry,id){
  const file=projectFiles(entry).find(file=>String(file.id??fileSrc(file))===id);
  if(!file)throw Error('El documento ya no está disponible en este proyecto.');
  return file;
 }
 async function getFile(entry,source){
  if(current!==entry||!entry.config.valid()||!sourceType(source))throw Error('El archivo o la sesión han cambiado.');
  if(source.startsWith('data:')){
   const blob=_dataUrlBlob(source);
   if(!blob)throw Error('No se pudo leer la copia local del archivo.');
   return blob;
  }
  const url=await fileResolveForView({data:source});
  if(!url||current!==entry||!entry.config.valid())throw Error('No se pudo abrir el archivo de la nota.');
  const response=await fetch(url,{signal:entry.signal.signal});
  if(!response.ok)throw Error('No se pudo abrir el archivo de la nota.');
  return response.blob();
 }
 async function openPdf(blob){
  if(!blob?.size||blob.size>50*1024*1024)throw Error('Elige un PDF de hasta 50 MB.');
  const pdf=await loadProjectPlanPdf();
  // A file selected inside the notes iframe has a different ArrayBuffer prototype.
  const data=new Uint8Array(await blob.arrayBuffer());
  const task=pdf.getDocument({data,isEvalSupported:false,enableXfa:false,
   cMapUrl:projectPlanPdfPath+'cmaps/',cMapPacked:true,standardFontDataUrl:projectPlanPdfPath+'standard_fonts/',
   wasmUrl:projectPlanPdfPath+'wasm/',iccUrl:projectPlanPdfPath+'iccs/'});
  try{return {pdf:await task.promise,close:()=>task.destroy().catch(()=>{})};}catch(error){await task.destroy().catch(()=>{});throw error;}
 }
 async function pdfPicture(blob,number){
  const {pdf,close}=await openPdf(blob);
  try{
   if(!Number.isInteger(number)||number<1||number>pdf.numPages)throw Error('Selecciona una página del PDF.');
   const page=await pdf.getPage(number),natural=page.getViewport({scale:1});
   const viewport=page.getViewport({scale:1600/Math.max(natural.width,natural.height)});
   const canvas=document.createElement('canvas');canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
   try{await page.render({canvas,viewport,background:'#ffffff'}).promise;return canvas.toDataURL('image/jpeg',.9);}finally{canvas.width=0;canvas.height=0;}
  }finally{await close();}
 }
 async function load(entry,source){
  if(!allowed(entry)&&!(current===entry&&entry.config.valid()))throw Error('El proyecto o la sesión han cambiado.');
  if(dataImage.test(source))return source;
  if(entry.loaded.has(source))return entry.loaded.get(source);
  const promise=(async()=>{
   const pdf=pdfSource(source),blob=await getFile(entry,pdf?.source||source);
   const data=pdf?await pdfPicture(blob,pdf.page):await _readDataURL(blob);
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
    if(!dataImage.test(source))continue;
    let ref=entry.assets.get(source);
    if(!ref&&sb){
     const blob=_dataUrlBlob(source);
     if(!blob)throw Error('No se pudo leer una imagen del lienzo.');
     const ext=blob.type.split('/')[1];
     ref=await upload(entry,new File([blob],'imagen-nota.'+ext,{type:blob.type}));
     entry.assets.set(source,ref);
     entry.loaded.set(ref,Promise.resolve(source));
    }
    if(ref)file.dataURL=ref;
   }
  }
  const refs=imageRefs(draft);
  const original=Array.isArray(draft.assets)?draft.assets:[];
  draft.assets=[...original,...entry.uploaded.values()].filter((file,index,files)=>refs.has(file?.data)&&files.findIndex(earlier=>earlier?.data===file.data)===index);
 }
 async function keepDraft(entry,draft){
  if(!entry.draftKey||entry.recovery)return;
  const raw=JSON.stringify({base:entry.base??null,draft});
  await pendingArchiveStore().write(entry.draftKey,raw);
 }
 async function restoreDraft(entry){
  if(!entry.draftKey)return;
  try{
   const raw=await pendingArchiveStore().read(entry.draftKey);
   if(!raw||!allowed(entry)||entry.revision!==entry.saved)return;
   const record=JSON.parse(raw),saved=prefix+JSON.stringify(record.draft);
   if(saved===entry.base){await discardDraft(entry);return;}
   if(read(saved).readOnly)return;
   if((entry.base??null)!==record.base){entry.recovery=saved;status(entry);return;}
   entry.value=record.draft;entry.revision++;
   entry.api?.replace(entry.value,entry.readOnly);status(entry);
   entry.timer=setTimeout(()=>save(entry).catch(()=>{}),450);
  }catch{}
 }
 async function discardDraft(entry){
  if(entry.draftKey)await pendingArchiveStore().remove(entry.draftKey).catch(()=>{});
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
   await keepDraft(entry,draft).catch(()=>{});
   await normalizeCanvasFiles(entry,draft);
   const project=entry.config.project();
   if(!allowed(entry)||!project)throw Error('El proyecto o la sesión han cambiado.');
   if(project.note!==entry.base)throw Error('Los cuadernos cambiaron desde otro lugar. Conserva tu edición antes de volver a abrirlos.');
   const next=prefix+JSON.stringify(draft),previous=entry.base;
   const previousFiles=project.files;
   const files=Array.isArray(previousFiles)?previousFiles:[];
   const other=files.filter(file=>file?.cat!=='notas');
   const existing=new Set(other.map(fileSrc));
   // The existing Storage authorization scans structured project files. Keep one
   // owner-side reference to each notes asset so collaborators can authorize it.
   const linked=draft.assets.filter(file=>!existing.has(file.data)).map(({id,name,type,data,createdAt})=>({id,name,type,data,createdAt,cat:'notas'}));
   if(linked.length&&previousFiles!=null&&!Array.isArray(previousFiles))throw Error('El formato de los archivos del proyecto requiere revisión.');
   const unchanged=linked.length===files.length-other.length&&linked.every((file,i)=>{
    const old=files[other.length+i];return old?.cat==='notas'&&old.id===file.id&&fileSrc(old)===file.data;
   });
   const nextFiles=unchanged?previousFiles:[...other,...linked];
   project.note=next;
   if(nextFiles!==previousFiles)project.files=nextFiles;
   try{
    await persistEditorCopy();
    if(!allowed(entry)||entry.config.project()?.note!==next)throw Error('Los cuadernos cambiaron durante el guardado.');
   }catch(error){
    if(project.note===next){if(previous===undefined)delete project.note;else project.note=previous;}
    if(nextFiles!==previousFiles&&project.files===nextFiles){if(previousFiles===undefined)delete project.files;else project.files=previousFiles;}
    throw error;
   }
   entry.base=next;entry.saved=revision;
   if(entry.revision===revision){entry.value=draft;if(!entry.recovery)await discardDraft(entry);}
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
  const viewport=window.visualViewport;
  const top=Math.max(bounds.top,scroll?.top??0,viewport?.offsetTop??0);
  const bottom=Math.min(innerHeight,scroll?.bottom??innerHeight,viewport?viewport.offsetTop+viewport.height:innerHeight);
  const height=Math.max(0,bottom-top);
  Object.assign(entry.frame.style,{top:top+'px',left:bounds.left+'px',width:bounds.width+'px',height:height+'px'});
  const shell=anchor.closest('[data-reui-workspace-frame]');
  if(shell){
   const style=getComputedStyle(shell);
   entry.frame.style.setProperty('--project-notes-start-radius',`max(0px, ${style.borderEndStartRadius} - ${style.borderInlineStartWidth})`);
   entry.frame.style.setProperty('--project-notes-end-radius',`max(0px, ${style.borderEndEndRadius} - ${style.borderInlineEndWidth})`);
  }
  if(anchor.style.minHeight!==height+'px')anchor.style.minHeight=height+'px';
  const end=window.ModernoProjectStudio?.toolContentBottom?.(bottom,bounds)??bottom;
  const clearance=Math.max(0,bottom-Math.max(top,end));
  entry.frame.contentDocument?.documentElement?.style.setProperty('--project-tool-scroll-clearance',clearance+'px');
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
  frame.allow='clipboard-write';frame.allowFullscreen=true;frame.referrerPolicy='no-referrer';
  const data=read(project.note);
  let draftKey;
  try{
   let session=sessionStorage.getItem('moderno-notas-tab');
   if(!session){session=crypto.randomUUID();sessionStorage.setItem('moderno-notas-tab',session);}
   draftKey='moderno-notas-borrador:'+session+':'+config.key;
  }catch{}
  const entry={frame,anchor,config,base:project.note,value:data.value,readOnly:data.readOnly,
   signal:new AbortController(),loaded:new Map(),assets:new Map(),uploaded:new Map(),uploads:new Set(),saved:0,revision:0,active:config.selection||'legacy',draftKey};
  current=entry;
  entry.observer=new ResizeObserver(()=>position(entry));
  const theme=()=>entry.api?.theme(document.body.classList.contains('dark'));
  entry.theme=new MutationObserver(theme);entry.theme.observe(document.body,{attributes:true,attributeFilter:['class']});
  const reposition=()=>position(entry);
  window.addEventListener('resize',reposition,{signal:entry.signal.signal});
  window.addEventListener('scroll',reposition,{capture:true,signal:entry.signal.signal});
  window.visualViewport?.addEventListener('resize',reposition,{signal:entry.signal.signal});
  window.visualViewport?.addEventListener('scroll',reposition,{signal:entry.signal.signal});
  document.addEventListener('visibilitychange',()=>{
   if(document.hidden&&allowed(entry)){entry.api?.capture();if(dirty())save(entry).catch(()=>{});}
  },{signal:entry.signal.signal});
  frame.addEventListener('load',()=>{
   if(current!==entry||!entry.config.valid())return;
   position(entry);
   const connect=frame.contentWindow?.ModernoNotesFrame?.connect;
   if(!connect){stop();entry.config.onFailure();return;}
   const runUpload=file=>{
    const pending=upload(entry,file);entry.uploads.add(pending);status(entry);
    const finished=()=>{entry.uploads.delete(pending);status(entry);};pending.then(finished,finished);
    return pending;
   };
   const sourceFor=async file=>typeof file==='string'?getFile(entry,fileSrc(blobFromProject(entry,file))):file;
   entry.api=connect({value:entry.value,selection:entry.active,readOnly:entry.readOnly,legacy:entry.config.legacy(),
    change:value=>change(entry,value),save:()=>save(entry),
    select:id=>{if(current===entry){entry.active=id;entry.config.select(id);}},
    editLegacy:text=>entry.config.editLegacy(text),saveLegacy:()=>entry.config.saveLegacy(),
    upload:runUpload,load:src=>load(entry,src),valid:()=>current===entry&&entry.config.valid(),
    documents:()=>projectFiles(entry).map(file=>({id:String(file.id??fileSrc(file)),name:file.name,type:isPdf(file)?pdfType:file.type})),
    imageFromProject:id=>load(entry,fileSrc(blobFromProject(entry,id))),
    pdfPages:async file=>{const {pdf,close}=await openPdf(await sourceFor(file));try{return pdf.numPages;}finally{await close();}},
    pdfPage:async (file,page)=>{
     if(!allowed(entry))throw Error('El proyecto o la sesión han cambiado.');
     const preview=await pdfPicture(await sourceFor(file),page);
     const source=typeof file==='string'?fileSrc(blobFromProject(entry,file)):await runUpload(file);
     const ref=pdfPrefix+page+':'+source;
     entry.assets.set(preview,ref);entry.loaded.set(ref,Promise.resolve(preview));
     return preview;
    },
   });
   theme();status(entry);void restoreDraft(entry);
  },{once:true,signal:entry.signal.signal});
  frame.src='/brand/project-notes/frame.html?v=2110';document.body.append(frame);observe(entry);
 }
 function observe(entry){
  entry.observer.disconnect();entry.observer.observe(entry.anchor);
  const main=entry.anchor.closest('.main');if(main)entry.observer.observe(main);
  const dock=document.querySelector('.studio-project-tools');if(dock)entry.observer.observe(dock);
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
    discard:()=>{entry.value=read(entry.base).value;entry.saved=entry.revision;entry.api?.replace(entry.value,entry.readOnly);void discardDraft(entry);},leave:()=>action?.()});
  }).finally(()=>{entry.leaving=false;});
  return true;
 }
 return {show,stop,dirty,navigate,documents,capture:()=>current?.api?.capture(),updateLegacy:()=>{if(current)status(current);},isWorkspace:raw=>typeof raw==='string'&&raw.startsWith(prefix)};
})();
