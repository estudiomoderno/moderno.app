/* Edit only the selected plan's display name; original file and storage references stay intact. */
var ModernoPlanOptions=(()=>{
 const E=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 let context=null;
 const allowed=()=>!_accessLoading&&!state.portalAnon&&['admin','miembro','colaborador'].includes(_accessRole)&&canView('proyecto');
 function button(pid,index,collection='obraPlanos',name='Plano'){
  return `<button type="button" class="plan-options-button" data-slot="button" data-variant="outline" data-size="icon" aria-label="Opciones de ${E(name)}" title="Opciones del plano" onclick="ModernoPlanOptions.open(${Number(pid)},${Number(index)},'${collection==='files'?'files':'obraPlanos'}')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="5" cy="12" r="1" fill="currentColor"/><circle cx="12" cy="12" r="1" fill="currentColor"/><circle cx="19" cy="12" r="1" fill="currentColor"/></svg></button>`;
 }
 function current(){
  const c=context;
  const connected=c&&(c.host?c.host.isConnected:document.getElementById('plan-options-name')===c.input&&c.input?.isConnected);
  if(!connected||!sameScope(c)||!state.projects.includes(c.project)||!c.project[c.collection]?.includes(c.file)||JSON.stringify(c.file)!==c.original){
   if(!c?.host)toast('El plano ha cambiado. Cierra las opciones y vuelve a abrirlo.');
   return null;
  }
  return c;
 }
 function sameScope(c){return allowed()&&state.view==='proyecto'&&String(state.currentProject)===String(c.project.id)&&c.identity===fileViewIdentity();}
 function close(c){
  if(context!==c)return;
  context=null;
  if(!c.host){closeModal();return;}
  c.host.remove();queueMicrotask(()=>c.component?.unmount());
  if(sameScope(c)&&c.focus?.isConnected)c.focus.focus({preventScroll:true});
 }
 function validate(){if(context?.host&&!sameScope(context))close(context);}
 function open(pid,index,collection='obraPlanos',onSaved=null,native=false){
  if(!allowed()||state.view!=='proyecto'||String(state.currentProject)!==String(pid)||!['files','obraPlanos'].includes(collection))return;
  const project=state.projects.find(p=>p.id===pid),file=project?.[collection]?.[index];
  if(!file||typeof file!=='object'||(collection==='files'&&ModernoProjectDocuments.category(file)!=='planos'))return;
  const name=String(file.name||'Plano'),ext=name.match(/\.[a-zA-Z0-9]{1,10}$/)?.[0]||'',base=ext?name.slice(0,-ext.length):name;
  if(context?.host)close(context);
  if(!native&&window.ModernoProfileComponent?.mountProjectStudio){
   const focus=document.activeElement?.shadowRoot?.activeElement||document.activeElement;
   closeModal();
   const host=document.createElement('div');host.dataset.planOptionsSheet='';document.body.append(host);
   const entry={project,file,collection,ext,original:JSON.stringify(file),identity:fileViewIdentity(),host,focus,onSaved:typeof onSaved==='function'?onSaved:null};
   context=entry;
   function recover(){if(context===entry){close(entry);if(sameScope(entry))open(pid,index,collection,onSaved,true);}}
   try{
    entry.component=ModernoProfileComponent.mountProjectStudio(host,recover);
    entry.component.update({kind:'plan-options',initial:base,extension:ext,
     onClose:()=>close(entry),onSave:value=>context===entry&&save(value),onRemove:()=>context===entry&&remove(true),
    });
   }catch(error){recover();}
   return;
  }
  modal(`<form class="shopping-product-editor plan-options-editor" onsubmit="event.preventDefault();ModernoPlanOptions.save()"><header class="product-editor-header"><h3>Editar plano</h3><p>Nombre y gestión del plano.</p><button type="button" class="product-editor-close" aria-label="Cerrar opciones del plano" onclick="closeModal()">×</button></header><div class="product-editor-body plan-options-body"><div class="product-editor-column"><section class="product-editor-section"><label for="plan-options-name">Nombre del plano</label><input id="plan-options-name" type="text" required maxlength="240" value="${E(base)}" aria-describedby="plan-options-extension"><p class="product-editor-help" id="plan-options-extension">${ext?'Formato del archivo: '+E(ext):'El archivo original se conserva.'}</p><p class="plan-options-warning" id="plan-options-confirm" hidden>¿Eliminar este plano del proyecto?</p></section></div></div><footer class="modal-foot product-editor-footer"><button type="button" class="btn shopping-editor-delete" id="plan-options-delete" onclick="ModernoPlanOptions.remove()">Eliminar</button><button type="button" class="btn btn-ghost" onclick="closeModal()">Cancelar</button><button type="submit" class="btn btn-dark" id="plan-options-save">Guardar</button></footer></form>`);
  context={project,file,collection,ext,original:JSON.stringify(file),identity:fileViewIdentity(),input:document.getElementById('plan-options-name'),confirm:false,onSaved:typeof onSaved==='function'?onSaved:null};
  context.input.focus();context.input.select();
 }
 function save(input){
  const c=current();if(!c||c.confirm)return false;
  const value=(c.host?String(input??''):c.input.value).trim();
  if(!value){if(c.input){c.input.setCustomValidity('Escribe un nombre para el plano.');c.input.reportValidity();c.input.oninput=()=>c.input.setCustomValidity('');}return false;}
  const name=value+c.ext;
  if(name!==c.file.name){c.file.name=name;persistSoon();}
  close(c);if(c.onSaved)c.onSaved(name);else render();
  return true;
 }
 function remove(confirmed=false){
  const c=current();if(!c)return false;
  if(c.host&&!confirmed)return false;
  if(!c.host&&!c.confirm){c.confirm=true;document.getElementById('plan-options-confirm').hidden=false;document.getElementById('plan-options-delete').textContent='Confirmar eliminación';document.getElementById('plan-options-save').hidden=true;c.input.disabled=true;return false;}
  const index=c.project[c.collection].indexOf(c.file);
  close(c);
  if(c.collection==='files')trashFile(c.project.id,index);else obraPlanoDel(c.project.id,index);
  persistSoon();
  return true;
 }
 return {button,open,save,remove,validate};
})();
