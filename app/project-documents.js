/* Document navigation and authorized plan saving through the existing private upload flow. */
var ModernoProjectDocuments = (() => {
  const E = value => String(value ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
  const types = {pdf:'application/pdf',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',dxf:'application/dxf',dwg:'application/vnd.dwg'};
  const dwgTypes=new Set(['application/acad','application/x-autocad','application/x-dwg','image/vnd.dwg','image/x-dwg']);
  function type(file) {
    if(!file || typeof file !== 'object' || ['rayon-link','google-drive-link'].includes(file.cat) || file.docRef || file.body) return '';
    const extension=String(file.name || '').match(/\.([a-z0-9]+)$/i)?.[1].toLowerCase();
    const mime=String(file.type||'').split(';')[0].trim().toLowerCase();
    if(extension==='dxf')return types.dxf;
    if(types[extension]===types.dwg||dwgTypes.has(mime))return types.dwg;
    if(Object.values(types).includes(mime))return mime;
    return Object.hasOwn(types,extension)?types[extension]:'';
  }
  function category(file){
    if(file?.cat==='rayon-link')return 'recursos';
    return file&&typeof file==='object'&&!file.docRef&&!file.docKind&&file.cat==='plano'?'planos':'archivos';
  }
  function plans(project) {
    return (project.files || []).map((file,index)=>({file,index,type:type(file)})).filter(x=>category(x.file)==='planos');
  }
  function heading(section) {
    const title=section==='planos'?'Planos':section==='archivos'?'Documentos':'Planos y Archivos';
    return `<h2 class="sec" id="pj-espacio" style="margin-top:0">${title}</h2>`;
  }
  function action(project,index) {
    const file=(project.files||[])[index];
    if(!type(file))return '';
    const label=['application/dxf','application/vnd.dwg'].includes(type(file))?'Abrir visor':'Ver y anotar';
    return `<button type="button" class="btn project-plan-open" data-slot="button" data-variant="default" data-size="default" ${file.subiendo||!(file.url||file.data)?'disabled title="Archivo pendiente de subida o sin contenido"':''} data-project="${E(project.id)}" data-index="${index}" onclick="event.stopPropagation();projectPlanOpen(Number(this.dataset.project),Number(this.dataset.index),'files')">${label}</button>`;
  }
  function card(project,index,{available,clientVisible,actions=true,selection=false}={}) {
    const stored=(project.files||[])[index],file=typeof stored==='string'?{name:stored}:stored||{},name=String(file.name||'Archivo');
    if(['rayon-link','google-drive-link'].includes(file.cat))return '';
    if(available===undefined)available=Boolean(file.url||file.data||file.body||file.docRef);
    if(clientVisible===undefined)clientVisible=file.cli!==false;
    const ext=name.includes('.')?name.split('.').pop().slice(0,5).toUpperCase():'DOC',id=E(project.id),label=E(name);
    const data=`data-project="${id}" data-index="${index}"`;
    const visibility=!available?'<span class="project-file-status is-missing" title="Solo se guardó el nombre. Vuelve a subirlo para abrir el archivo.">Solo nombre</span>':`<span class="project-file-status">${clientVisible?'Lo ve el cliente':'Oculto al cliente'}</span>`;
    const open=category(file)==='planos'?`projectPlanOpen(Number(this.dataset.project),Number(this.dataset.index),'files')`:`fileView(Number(this.dataset.project),Number(this.dataset.index))`;
    return `<article class="project-file-card">${selection?`<label class="project-file-selection"><input type="checkbox" aria-label="Compartir ${label}" ${data} ${clientVisible?'checked':''} ${available?'':'disabled'} onchange="fileCliToggle(Number(this.dataset.project),Number(this.dataset.index))"><span>Compartir</span></label>`:''}<button type="button" class="project-file-open" ${data} aria-label="Abrir ${label}" onclick="${open}">${category(file)==='planos'?ModernoPlanGallery.preview(project.id,index,'files'):`<span class="project-file-sheet" aria-hidden="true"><span class="project-file-fold"></span><span class="project-file-extension">${E(ext)}</span><span class="project-file-lines"></span></span>`}<strong class="project-document-name">${label}</strong></button><div class="project-file-meta">${file.signed?'<span class="project-file-status is-signed">Firmado</span>':''}${visibility}</div>${actions?`<div class="project-file-actions">${action(project,index)}${!file.docRef&&!file.docKind?`<button type="button" class="btn project-file-category" data-slot="button" data-variant="outline" data-size="default" ${data} onclick="projectFileMove(Number(this.dataset.project),Number(this.dataset.index))">Mover a ${category(file)==='planos'?'Documentos':'Planos'}</button>`:''}${category(file)==='planos'?ModernoPlanOptions.button(project.id,index,'files',name):`<button type="button" class="project-file-delete" ${data} aria-label="Eliminar archivo ${label}" title="Eliminar archivo" onclick="trashFile(Number(this.dataset.project),Number(this.dataset.index))">×</button>`}</div>`:''}</article>`;
  }
  function uploadCard(project,section='archivos'){const accept=section==='planos'?'.pdf,.dxf,.dwg,image/png,image/jpeg,image/webp':'';return `<label class="project-file-card project-file-add" role="button" tabindex="0" aria-label="${section==='planos'?'Subir o arrastrar plano':'Subir o arrastrar archivos'}" data-project="${E(project.id)}" data-section="${section==='planos'?'planos':'archivos'}" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();this.querySelector('input').click()}" ondragover="ModernoProjectDocuments.dragFiles(event)" ondragleave="if(!this.contains(event.relatedTarget))this.classList.remove('is-dragover')" ondrop="ModernoProjectDocuments.dropFiles(event,Number(this.dataset.project),this.dataset.section)"><img class="project-upload-illustration" src="/brand/illustrations/subir-planos.webp?v=36573" width="640" height="427" alt="" aria-hidden="true" draggable="false" decoding="async" onerror="this.hidden=true"><strong>${section==='planos'?'Subir o arrastrar plano':'<span class="project-file-plus" aria-hidden="true">+</span> Subir o arrastrar archivos'}</strong><input type="file" ${accept?`accept="${accept}"`:''} multiple hidden onchange="addFiles(Number(this.closest('[data-project]').dataset.project),this.files,this.closest('[data-project]').dataset.section);this.value='' "></label>`;}
  function dragFiles(event){if(!Array.from(event.dataTransfer?.types||[]).includes('Files'))return;event.preventDefault();event.stopPropagation();event.dataTransfer.dropEffect='copy';event.currentTarget.classList.add('is-dragover');}
  function dropFiles(event,pid,section='archivos'){event.preventDefault();event.stopPropagation();event.currentTarget.classList.remove('is-dragover');const files=event.dataTransfer?.files;if(files?.length)addFiles(pid,files,section);}
  async function readBlob(source,type,signal) {
    const max=50*1024*1024;
    signal?.throwIfAborted();
    if(source.startsWith('data:')){
      const encoded=source.match(/^data:[a-z0-9.+-]+\/[a-z0-9.+-]+;base64,([a-z0-9+/=\r\n]*)$/i)?.[1];
      if(encoded===undefined)throw Error('Archivo local no válido.');
      if(encoded.length>Math.ceil(max/3)*4)throw Error('Límite de archivo: 50 MB');
      const raw=atob(encoded);
      if(raw.length>max)throw Error('Límite de archivo: 50 MB');
      const bytes=new Uint8Array(raw.length);
      for(let index=0;index<raw.length;index++)bytes[index]=raw.charCodeAt(index);
      return new Blob([bytes],{type});
    }
    const response=await fetch(source,{signal,credentials:'omit'});
    if(!response.ok){
      await response.body?.cancel().catch(()=>{});
      const message=response.status===401||response.status===403?'El acceso al archivo del plano ha caducado o no está autorizado.':
        response.status===404?'El archivo original del plano no está disponible.':'No se pudo descargar el plano (HTTP '+response.status+').';
      throw Object.assign(Error(message),{status:response.status});
    }
    if(Number(response.headers.get('content-length'))>max){
      await response.body?.cancel().catch(()=>{});
      throw Error('Límite de archivo: 50 MB');
    }
    const reader=response.body?.getReader();
    if(!reader)throw Error('No se pudo leer el archivo');
    let size=0;const chunks=[];
    try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>max)throw Error('Límite de archivo: 50 MB');chunks.push(value);}}
    catch(error){await reader.cancel().catch(()=>{});throw error;}
    finally{reader.releaseLock();}
    return new Blob(chunks,{type});
  }
  return {category,uploadCard,dragFiles,dropFiles,type,plans,heading,action,card,readBlob};
})();

const projectPlanPdfPath='/brand/document-pdf/';
let projectPlanPdfLibrary;
function loadProjectPlanPdf(){
  projectPlanPdfLibrary??=import('/brand/document-pdf/pdf.js').then(pdfjs=>{
    pdfjs.GlobalWorkerOptions.workerSrc=projectPlanPdfPath+'pdf.worker.js';
    return pdfjs;
  }).catch(error=>{
    projectPlanPdfLibrary=null;
    throw Error('No se pudo cargar el lector PDF del navegador.',{cause:error});
  });
  return projectPlanPdfLibrary;
}

let projectPlanDialog=null;
function projectPlanIdentity(){return fileViewIdentity()+'|'+(state.sessionUser?.mail||state.sessionUser?.id||'');}
async function projectPlanOpen(pid,index,collection='files',workspace=null){
  if(projectPlanDialog)return;
  if(!['files','obraPlanos'].includes(collection))return;
  const project=state.projects.find(p=>p.id===pid),file=project?.[collection]?.[index],kind=ModernoProjectDocuments.type(file);
  if(!kind){toast('Este formato no se puede abrir en el visor');return;}
  const identity=projectPlanIdentity(),source=fileSrc(file);
  const cad=kind==='application/dxf'||kind==='application/vnd.dwg',presentation=Boolean(workspace?.presentation);
  const allowed=()=>{
    const current=state.projects.find(p=>p.id===pid)?.[collection]?.[index];
    return !_accessLoading&&['admin','miembro','colaborador'].includes(_accessRole)&&!state.portalAnon&&Boolean(state.sessionUser?.mail||state.sessionUser?.id)&&identity===projectPlanIdentity()&&current&&fileSrc(current)===source&&String(current.id??index)===String(file.id??index)&&ModernoProjectDocuments.type(current)===kind;
  };
  if(!allowed()){toast('Comprueba tu sesión y tu acceso al proyecto');return;}
  const controller=new AbortController(),dialog=document.createElement('section');dialog.className='project-plan-dialog';dialog.setAttribute('role',workspace?'region':'dialog');dialog.setAttribute('aria-label','Plano del proyecto');
  const header=document.createElement('header'),title=document.createElement('strong'),close=document.createElement('button'),root=document.createElement('section');
  const actions=document.createElement('div'),save=document.createElement('button'),saveCopy=document.createElement('button'),remove=document.createElement('button'),edit=document.createElement('button');actions.className='plan-dialog-actions';
  save.type='button';save.className='project-plan-action project-plan-save';save.dataset.slot='button';save.dataset.variant='default';save.dataset.size='default';save.textContent='Guardar';save.disabled=true;
  saveCopy.type='button';saveCopy.className='project-plan-action project-plan-icon-button project-plan-copy';saveCopy.dataset.slot='button';saveCopy.dataset.variant='outline';saveCopy.dataset.size='icon';saveCopy.disabled=true;saveCopy.title='Guardar como copia';saveCopy.dataset.tooltip='Guardar como copia';saveCopy.setAttribute('aria-label','Guardar como copia');saveCopy.innerHTML=uiIcon('guardar-como-copia');
  remove.type='button';remove.setAttribute('aria-label','Eliminar plano');remove.className='project-plan-action project-plan-delete';remove.dataset.slot='button';remove.dataset.variant='destructive';remove.dataset.size='default';remove.innerHTML=uiIcon('eliminar')+'<span>Eliminar</span>';
  edit.type='button';edit.setAttribute('aria-label','Editar plano');edit.className='project-plan-action project-plan-edit';edit.dataset.slot='button';edit.dataset.variant='ghost';edit.dataset.size='default';edit.innerHTML=uiIcon('ajustes')+'<span>Editar</span>';
  close.type='button';close.className='project-plan-action project-plan-icon-button project-plan-close';close.dataset.slot='button';close.dataset.variant='outline';close.dataset.size='icon-xs';close.title='Cerrar';close.setAttribute('aria-label','Cerrar');close.innerHTML=uiIcon('cerrar');
  title.textContent=file.name;actions.append(save,saveCopy,remove,edit,close);header.append(title,actions);root.textContent='Abriendo plano…';dialog.append(header,root);const view=workspace?.host||document.getElementById('project-tab-panel')||document.getElementById('view');if(!view)throw Error('Vista del proyecto no disponible');view.replaceChildren(dialog);
  const fitDialog=()=>{const top=Math.max(0,Math.round(dialog.getBoundingClientRect().top));dialog.style.height=`calc(100dvh - ${top}px)`;dialog.style.minHeight='0';};if(!workspace){fitDialog();window.addEventListener('resize',fitDialog,{signal:controller.signal});close.focus();}else dialog.classList.add('studio-plan-dialog');
  if(presentation){dialog.classList.add('studio-plan-display');header.hidden=true;}
  let editor=null,doc=null,closed=false,closing=false,saving=false;
  async function dismiss(force=false,renderView=true){
    if(closed||closing||saving&&!force)return;closing=true;
    try{
      if(editor&&!force&&editor.hasChanges()){showExitAlert(renderView?(workspace?workspace.onClose:render):()=>{});return false;}
      if(workspace&&editor)workspace.onContext?.(editor.viewContext());
      if(editor&&!force)await editor.close();
      else if(editor)await editor.discard();else await doc?.close?.();
      closed=true;controller.abort();clearInterval(timer);globalThis.ModernoUnsavedChanges?.validate();dialog.remove();if(projectPlanDialog===handle)projectPlanDialog=null;if(renderView){if(workspace)workspace.onClose();else render();}return true;
    }finally{closing=false;}
  }
  const timer=setInterval(()=>{if(!saving&&!allowed())dismiss(true);},250);
  // Opaque file scope: URLs, names and document bytes never enter a broadcast.
  crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([pid,String(file.id??index),source]))).then(hash=>{if(!closed){dialog.dataset.cursorFile=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');document.dispatchEvent(new Event('moderno:cursor-context'));}}).catch(()=>{});
  async function store(copy,confirmExit=false){
    if(closed||saving||!editor||cad||presentation)return false;saving=true;save.disabled=true;saveCopy.disabled=true;
    try{
      const blob=await editor.exportPdf(),annotationRecord=editor.snapshot();if(closed||!allowed())throw Error('El plano ha cambiado mientras se preparaba');
      const base=String(file.name||'Plano').replace(/\.[a-zA-Z0-9]{1,10}$/,'')||'Plano',siblings=project[collection]||[];let name=base+(copy?' - copia':'')+'.pdf';
      if(copy){let n=2;while(siblings.some(item=>String(item?.name||'').toLocaleLowerCase()===name.toLocaleLowerCase()))name=base+' - copia ('+(n++)+').pdf';}
      const data=await fileUp(new File([blob],name,{type:'application/pdf'}));if(!data)throw Error('No se pudo subir el plano');if(closed||!allowed())throw Error('El plano ha cambiado durante la subida');
      const nextId=copy?crypto.randomUUID():(file.id||crypto.randomUUID()),revision='plan-comments-'+Date.now()+'-'+crypto.randomUUID();
      const next={...file,id:nextId,name,type:'application/pdf',data,when:hoyEs(),planAnnotations:{record:{...annotationRecord,reference:{...annotationRecord.reference,fileId:String(nextId)}},revision}};delete next.url;delete next.subiendo;delete next.signed;
      if(copy){if(collection==='files')next.cli=false;siblings.push(next);}else{
        const previous=confirmExit?{...file}:null;
        delete file.url;delete file.subiendo;delete file.signed;Object.assign(file,next);
        if(confirmExit){
          try{await persistEditorCopy();}
          catch(error){
            for(const key of Object.keys(file))if(!Object.hasOwn(previous,key))delete file[key];
            Object.assign(file,previous);throw error;
          }
        }
      }
      editor.markSaved();
      if(confirmExit)cloudDirty();else persistSoon();
      if(copy)toast('Copia del plano creada');
      else if(!confirmExit)await dismiss(true);
      return true;
    }catch(error){
      if(confirmExit)throw error;
      if(!closed)toast(error.message||'No se pudo guardar el plano');
      return false;
    }
    finally{saving=false;if(!closed){save.disabled=false;saveCopy.disabled=false;}}
  }
  function showExitAlert(action){
    if(closed||saving)return;
    ModernoUnsavedChanges.show({
      primaryLabel:'Guardar cambios', valid:()=>!closed&&allowed(),
      save:()=>store(false,true),
      async leave(){if(await dismiss(true,false))action?.();},
    });
  }
  function navigate(action){
    if(closed){action?.();return;}
    if(saving||globalThis.ModernoUnsavedChanges?.active()||document.querySelector('dialog[open]'))return;
    if(editor?.hasChanges()){showExitAlert(action);return;}
    dismiss(true,false).then(done=>{if(done)action?.();});
  }
  function confirmDelete(){
    if(document.getElementById('project-plan-delete-confirm'))return;
    const warning=document.createElement('dialog');warning.id='project-plan-delete-confirm';warning.className='project-plan-alert-dialog';warning.setAttribute('role','alertdialog');warning.setAttribute('aria-labelledby','project-plan-delete-title');warning.setAttribute('aria-describedby','project-plan-delete-description');warning.innerHTML=`<div class="project-plan-alert-header" data-slot="alert-dialog-header"><div class="project-plan-alert-media" data-slot="alert-dialog-media" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7"/></svg></div><div><h3 id="project-plan-delete-title" data-slot="alert-dialog-title">¿Eliminar plano?</h3><p id="project-plan-delete-description" data-slot="alert-dialog-description">Se eliminará «${ModernoDaily.escape(file.name||'Plano')}» y se moverá a la Papelera.</p></div></div><div class="project-plan-alert-footer" data-slot="alert-dialog-footer"><button type="button" class="btn btn-ghost" data-cancel>Cancelar</button><button type="button" class="btn project-plan-alert-delete" data-confirm>Eliminar</button></div>`;
    warning.querySelector('[data-cancel]').onclick=()=>warning.close();warning.addEventListener('close',()=>{warning.remove();remove.focus();},{once:true});
    warning.querySelector('[data-confirm]').onclick=async()=>{const currentProject=state.projects.find(p=>p.id===pid),currentIndex=(currentProject?.[collection]||[]).findIndex(item=>item===file||(fileSrc(item)===source&&String(item.id??index)===String(file.id??index)));if(currentIndex<0){warning.close();return;}warning.close();await dismiss(true);if(collection==='files'){trashFile(pid,currentIndex);persistSoon();}else{obraSnap(pid);currentProject.obraPlanos.splice(currentIndex,1);persistSoon();render();toast('Plano eliminado');}};
    document.body.append(warning);warning.showModal();warning.querySelector('[data-cancel]').focus();
  }
  const escape=event=>{if(!presentation&&event.key==='Escape'&&!event.defaultPrevented&&!event.composedPath().some(element=>element.classList?.contains('studio-plan-toolbar'))&&!globalThis.ModernoUnsavedChanges?.active()&&!document.querySelector('dialog[open]')){event.preventDefault();dismiss();}};window.addEventListener('keydown',escape,{signal:controller.signal});
  const handle={dismiss,navigate,workspace:!!workspace,context:()=>editor?.viewContext(),hasChanges:()=>editor?.hasChanges(),details:()=>editor?{readOnly:cad||presentation,nativeDwg:kind==='application/vnd.dwg',layers:doc?.metadata?.layers||[]}:null,visibility:value=>editor?.setVisibility(value),setZoomTarget:target=>editor?.setZoomTarget(target),
   refreshTasks:()=>editor?.refreshTasks(),showTaskPoint:(point,id)=>editor?.showTaskPoint(point,id)};
  projectPlanDialog=handle;save.onclick=()=>store(false);saveCopy.onclick=()=>store(true);remove.onclick=confirmDelete;edit.onclick=()=>ModernoPlanOptions.open(pid,index,collection,name=>{file.name=name;title.textContent=name;});close.onclick=()=>dismiss();
  try{
    const resolved=await fileResolveForView(file);
    if(!resolved)throw Error('Archivo no disponible; comprueba tu acceso o vuelve a subirlo desde Archivos.');
    if(closed||!allowed())return;
    let blob;
    try{blob=await ModernoProjectDocuments.readBlob(resolved,kind,controller.signal);}
    catch(error){
      if(resolved===source||![401,403].includes(error.status)||closed||!allowed())throw error;
      const renewed=await fileResolveForView(file,{refresh:true});
      if(!renewed||closed||!allowed())throw error;
      blob=await ModernoProjectDocuments.readBlob(renewed,kind,controller.signal);
    }
    const pdfjs=kind==='application/pdf'?await loadProjectPlanPdf():undefined;
    if(closed||!allowed())return;
    const storedAnnotations=file.planAnnotations?.record;
    if(kind==='application/vnd.dwg')doc=await ModernoDwgPreview.open(blob,{signal:controller.signal,legacyFrame:storedAnnotations?.pages===1});
    else if(cad)doc=await ModernoCadViewer.open(blob);
    else doc=await ModernoPlanEditor.openFile(blob,{pdfjs,pdfAssets:pdfjs?{
      cMapUrl:projectPlanPdfPath+'cmaps/',cMapPacked:true,
      standardFontDataUrl:projectPlanPdfPath+'standard_fonts/',
      wasmUrl:projectPlanPdfPath+'wasm/',iccUrl:projectPlanPdfPath+'iccs/',
    }:undefined});
    if(closed||!allowed()){await doc.close?.();return;}
    const model=new ModernoPlanAnnotations.Model({reference:{studyId:ESTUDIO_ID,projectId:String(pid),fileId:String(file.id??index),revisionId:'original'},pages:doc.pages,authorize:edit=>!closed&&allowed()&&(!edit||!cad&&!presentation)});
    if(storedAnnotations){
      if(kind!=='application/vnd.dwg')model.load(file.planAnnotations.record,String(file.planAnnotations.revision||'stored-comments'));
      // A saved DWG note may only be pinned to the original model-space frame.
      else if(doc.metadata.legacyFrame)model.load({...storedAnnotations,pages:doc.pages},String(file.planAnnotations.revision||'stored-comments'));
    }
    const products=(project.rooms||[]).flatMap((room,ri)=>(room.sections||[]).flatMap((section,si)=>(section.items||[]).map((item,ii)=>({id:String(item.instanceId||item.id||`${ri}:${si}:${ii}`),name:String(item.name||'Producto'),room:String(room.name||''),reference:String(item.sku||item.ref||'')}))));
    const author={id:String(state.sessionUser?.id||state.sessionUser?.mail||'usuario'),name:String(state.sessionUser?.name||'Equipo'),avatar:String(state.sessionUser?.avatar||'')};
    const taskRef=workspace?.taskPlan?await ModernoProjectTaskDetail.reference(pid,collection,file):null;
    if(closed||!allowed()){await doc.close?.();return;}
    const taskPlan=taskRef?workspace.taskPlan(taskRef):null;
    editor=await ModernoPlanEditor.mount(root,{document:doc,model,filename:file.name,readOnly:cad||presentation,products,author,workspace:!!workspace,initialContext:workspace?.context,initialVisibility:workspace?.visibility,taskPlan,mountNavigation:workspace?globalThis.ModernoProfileComponent?.mountProjectStudio:undefined,onDetached:()=>{if(closed)return;closed=true;controller.abort();clearInterval(timer);globalThis.ModernoUnsavedChanges?.validate();if(projectPlanDialog===handle)projectPlanDialog=null;}});save.disabled=cad||presentation;saveCopy.disabled=cad||presentation;
    if(closed){await editor.discard();return;}
    root.querySelector('h2').textContent=file.name;if(workspace){editor.setVisibility(workspace.visibility);workspace.onReady?.();}
  }catch(error){
    if(closed)return;
    try{await doc?.close?.();}catch{}
    if(closed)return;
    root.replaceChildren();
    if(workspace?.onError)workspace.onError(root,error);
    else{
      const message=document.createElement('p');
      message.setAttribute('role','alert');
      message.textContent=error.name==='AbortError'?'Lectura cancelada':error.message;
      root.append(message);
    }
  }
}
if(typeof module!=='undefined')module.exports=ModernoProjectDocuments;

function projectFileMove(pid,index){
 const project=state.projects.find(p=>p.id===pid),stored=project?.files?.[index];
 if(stored==null||_accessLoading||state.portalAnon||!['admin','miembro','colaborador'].includes(_accessRole))return;
 const file=typeof stored==='string'?{name:stored}:stored;if(file.docRef||file.docKind)return;
 project.files[index]={...file,cat:ModernoProjectDocuments.category(file)==='planos'?'documento':'plano'};
 persistSoon();render();toast('Archivo movido a '+(ModernoProjectDocuments.category(project.files[index])==='planos'?'Planos':'Documentos'));
}
