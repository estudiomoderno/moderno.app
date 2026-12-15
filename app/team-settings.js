/* Team actions use verified memberships and role IDs, never local role labels. */
window.TeamSettings=(()=>{
 const E=ModernoDaily.escape;
 const profiles={colaborador:['Colaborador','Proyectos, tareas, biblioteca y contactos. Sin finanzas ni márgenes internos.'],gestoria:['Gestoría (solo lectura)','Consulta contabilidad y descarga PDF. No permite editar.'],contratista:['Contratista (obra)','Seguimiento y documentación de las obras compartidas.'],cliente:['Cliente','Portal del cliente y contenido compartido con él.']};
 let data=null,study='',person='',loading=false,error='',busy=false,request=null;
 const sessionPerson=()=>state.sessionUser?.id||state.sessionUser?.mail||'';
 const permitted=()=>!!ESTUDIO_ID&&_accessRole==='admin';
 const valid=()=>permitted()&&study===ESTUDIO_ID&&person===sessionPerson();
 const scoped=fn=>{const expected=study,actor=person;return ()=>{if(valid()&&study===expected&&person===actor)return fn();};};
 const announce=()=>{if(typeof document!=='undefined')document.dispatchEvent(new Event('moderno:team-settings'));};
 const roleName=m=>m.perfil==='admin'?'Administrador':data?.roles.find(r=>r.id===m.role_id)?.nombre||profiles[m.perfil]?.[0]||'Sin acceso';
 const opts=id=>(data?.roles||[]).map(r=>`<option value="${E(r.id)}" ${r.id===id?'selected':''}>${E(r.nombre)}</option>`).join('');
 async function rpc(name,args){if(!valid())throw Error('El acceso o estudio ha cambiado.');const expected=study,actor=person;const result=await sb.rpc(name,{p_estudio:expected,...args});if(result.error)throw result.error;if(!valid()||study!==expected||person!==actor)throw Error('El estudio ha cambiado.');return result.data;}
 function explain(e){if(e?.code==='23503')return 'Este rol está asignado. Cambia primero el rol de sus miembros e invitaciones.';if(e?.code==='23505')return 'Ya existe un rol con ese nombre.';if(e?.code==='PT409')return 'Otra persona ha cambiado el equipo. Vuelve a abrir esta sección.';return 'No se pudo completar la acción. Vuelve a abrir Equipo y comprueba tu conexión.';}
 async function load(){
  if(!permitted()||(valid()&&loading))return;
  if(!valid()){data=null;busy=false;}
  study=ESTUDIO_ID;person=sessionPerson();loading=true;error='';
  const pending=Symbol();request=pending;announce();
  try{const result=await rpc('app_equipo',{});if(request===pending&&valid())data=result;}
  catch(e){if(request===pending&&valid())error=explain(e);}
  finally{
   if(request===pending){
    loading=false;
    if(valid()&&state.view==='ajustes'){
     if(typeof document!=='undefined'&&document.querySelector('#reui-account-settings[data-reui-ready]'))announce();
     else render();
    }
   }
  }
 }
 function snapshot(){
  const current=valid()?data:null;
  return {
   loaded:!!current,loading:valid()?loading:permitted(),busy:valid()&&busy,error:valid()?error:'',scope:valid()?study+':'+person:'',
   members:(current?.miembros||[]).map(m=>({id:m.id,name:m.nombre||m.email||'Miembro sin nombre',email:m.email||'',role:roleName(m),roleId:m.role_id||'',protected:m.perfil==='admin'})),
   invitations:(current?.invitaciones||[]).map(i=>({id:i.email,email:i.email,role:i.rol==='admin'?'Administrador':current.roles.find(r=>r.id===i.role_id)?.nombre||'Colaborador'})),
   roles:(current?.roles||[]).map(r=>({id:r.id,name:r.nombre,profile:r.perfil,revision:r.revision,description:profiles[r.perfil]?.[1]||''})),
   profiles:Object.entries(profiles).map(([id,[name,description]])=>({id,name,description})),
   defaultRole:current?.roles.find(r=>r.perfil==='colaborador')?.id||current?.roles[0]?.id||'admin',
  };
 }
 function view(){
  if(!valid())data=null;
  if(!data)return `<section class="settings-section"><h2>Equipo</h2><p role="status">${E(error||'Cargando personas y permisos…')}</p><button type="button" class="btn btn-ghost" onclick="TeamSettings.load()">Volver a cargar</button></section>`;
  return `<section class="settings-section"><h2>Personas</h2><p>El acceso corresponde a este estudio. Los documentos y el historial se conservan al retirar a una persona.</p><div class="settings-table-wrap"><table class="settings-table"><thead><tr><th>Persona</th><th>Rol</th><th>Acciones</th></tr></thead><tbody>${data.miembros.map((m,i)=>`<tr><td><strong>${E(m.nombre)}</strong>${m.nombre===m.email?'':'<br>'+E(m.email)}</td><td>${E(roleName(m))}</td><td>${m.perfil==='admin'?'<span>Administrador protegido</span>':`<div class="settings-team-actions"><button class="btn btn-ghost" type="button" onclick="TeamSettings.assign(${i})">Cambiar rol</button><button class="btn btn-ghost" type="button" onclick="TeamSettings.remove(${i})">Retirar acceso</button></div>`}</td></tr>`).join('')}</tbody></table></div></section>
  <section class="settings-section"><h2>Invitar al equipo</h2><div class="settings-invite"><div class="settings-field"><label for="team-email">Correo electrónico</label><input id="team-email" type="email" required autocomplete="off"></div><div class="settings-field"><label for="team-role">Rol</label><select id="team-role">${opts(data.roles.find(r=>r.perfil==='colaborador')?.id)}<option value="admin">Administrador</option></select></div><button type="button" class="btn btn-dark" onclick="TeamSettings.invite()">Invitar</button></div><p>El correo se envía al pulsar Invitar.</p>${data.invitaciones.length?'<h3>Invitaciones pendientes</h3>'+data.invitaciones.map((i,n)=>`<article class="settings-role"><div><strong>${E(i.email)}</strong><p>${E(i.rol==='admin'?'Administrador':data.roles.find(r=>r.id===i.role_id)?.nombre||'Colaborador')}</p></div><button type="button" class="btn btn-ghost" onclick="TeamSettings.cancelInvite(${n})">Cancelar invitación</button></article>`).join(''):'<p>No hay invitaciones pendientes.</p>'}</section>
  <section class="settings-section"><h2>Roles y permisos</h2><p>Crea nombres propios y asigna a cada rol uno de los perfiles de acceso disponibles. Los administradores conservan el control del estudio.</p><button type="button" class="btn btn-ghost" onclick="TeamSettings.edit(-1)">+ Crear rol</button>${data.roles.map((r,i)=>`<article class="settings-role"><div><strong>${E(r.nombre)}</strong><p>${E(profiles[r.perfil]?.[1]||'')}</p></div><div class="settings-team-actions"><button type="button" class="btn btn-ghost" onclick="TeamSettings.edit(${i})">Editar</button><button type="button" class="btn btn-ghost" onclick="TeamSettings.removeRole(${i})">Eliminar</button></div></article>`).join('')}</section>`;
 }
 async function action(fn,{legacy=true}={}){
  if(busy||!valid())return false;
  const expected=study,actor=person,same=()=>valid()&&study===expected&&person===actor;
  busy=true;error='';announce();
  try{await fn();if(!same())return false;if(legacy)closeModal();await load();return same();}
  catch(e){if(same()){error=explain(e);if(legacy)toast(error);}return false;}
  finally{if(same()){busy=false;announce();}}
 }
 function edit(index){if(!valid()||!data)return;const r=data.roles[index];modal(`<h3>${r?'Editar rol':'Crear rol'}</h3><label for="team-role-name">Nombre</label><input id="team-role-name" maxlength="80" value="${E(r?.nombre||'')}"><label for="team-profile">Permisos</label><select id="team-profile">${Object.entries(profiles).map(([k,v])=>`<option value="${k}" ${r?.perfil===k?'selected':''}>${E(v[0])} — ${E(v[1])}</option>`).join('')}</select><p>Los cambios de permisos se aplican a todas las personas que tengan este rol.</p><div class="modal-foot"><button type="button" class="btn btn-ghost" onclick="closeModal()">Cancelar</button><button type="button" class="btn btn-dark" onclick="TeamSettings.saveRole(${index})">Guardar cambios</button></div>`);}
 function writeRole(id,revision,name,profile,options){
  name=name.trim();
  if(!valid()||!data||!name||name.length>80||!Object.hasOwn(profiles,profile)||(id&&!data.roles.some(role=>role.id===id)))return false;
  return action(()=>rpc('app_rol_guardar',{p_id:id,p_nombre:name,p_perfil:profile,p_revision:revision}),options);
 }
 function saveRole(index){const r=data?.roles[index],name=document.getElementById('team-role-name').value.trim(),profile=document.getElementById('team-profile').value;if(!name){toast('Escribe un nombre para el rol.');return;}return writeRole(r?.id||null,r?.revision??null,name,profile);}
 function removeRole(index){const r=data?.roles[index];if(!r)return;askConfirm(`¿Eliminar el rol «${E(r.nombre)}»? Solo se puede eliminar si no tiene personas ni invitaciones asignadas.`,'Eliminar rol',scoped(()=>action(()=>rpc('app_rol_borrar',{p_id:r.id,p_revision:r.revision}))));}
 function assign(index){const m=data?.miembros[index];if(!m||m.perfil==='admin')return;modal(`<h3>Cambiar rol</h3><p>${E(m.nombre)} · ${E(m.email)}</p><label for="team-assignment">Rol</label><select id="team-assignment">${opts(m.role_id)}</select><div class="modal-foot"><button type="button" class="btn btn-ghost" onclick="closeModal()">Cancelar</button><button type="button" class="btn btn-dark" onclick="TeamSettings.saveAssignment(${index})">Guardar cambios</button></div>`);}
 function writeAssignment(user,id,options){
  if(!valid()||!data?.miembros.some(m=>m.id===user&&m.perfil!=='admin')||!data.roles.some(role=>role.id===id))return false;
  return action(()=>rpc('app_equipo_asignar',{p_usuario:user,p_role_id:id}),options);
 }
 function saveAssignment(index){const m=data?.miembros[index],id=document.getElementById('team-assignment').value;if(m)return writeAssignment(m.id,id);}
 function remove(index){const m=data?.miembros[index];if(!m||m.perfil==='admin')return;askConfirm(`¿Retirar a ${E(m.nombre)} (${E(m.email)}) de este estudio? Sus archivos, documentos y aportaciones seguirán guardados.`,'Retirar acceso',scoped(()=>action(async()=>{await cloudFlush();if(syncHasChanges())throw Error('Hay cambios pendientes');const result=await rpc('app_revocar_acceso',{p_email:m.email,p_base:_cloudSeen.config});if(!result?.revocado)throw Error('Sin confirmar');cloudApplyRemote('config',result.contenido,result.updated_at);})));}
 function cancelInvite(index){const invitation=data?.invitaciones[index];if(!invitation||!valid())return;askConfirm(`¿Cancelar la invitación de ${E(invitation.email)}? Ya no podrá usarla para entrar en este estudio. Sus cuentas y archivos se conservan.`,'Cancelar invitación',scoped(()=>action(async()=>{const cancelled=await rpc('app_equipo_cancelar_invitacion',{p_email:invitation.email});toast(cancelled?'Invitación cancelada.':'La invitación ya no está pendiente. Si ya se aceptó, el acceso se conserva.');})));}
 function invite(email,id,options){
  if(email===undefined){const input=document.getElementById('team-email');if(!input.reportValidity())return false;email=input.value;id=document.getElementById('team-role').value;}
  email=email.trim().toLowerCase();
  if(!email||!valid()||!data||(id!=='admin'&&!data.roles.some(role=>role.id===id)))return false;
  return action(async()=>{const original=study;await rpc('app_equipo_invitar',{p_email:email,p_role_id:id==='admin'?null:id,p_admin:id==='admin'});try{await mailFnSend({email},original);toast('Invitación enviada.');}catch{toast('La invitación está creada, pero no se pudo enviar el correo. Puedes volver a intentarlo.');}},options);
 }
 function forRow(list,key,id,fn){
  if(!valid()||!data)return;
  const index=data[list].findIndex(row=>row[key]===id);
  if(index!==-1)fn(index);
 }
 const actions={
  reload:load,invite:(email,id)=>invite(email,id,{legacy:false}),
  saveRole:(id,revision,name,profile)=>writeRole(id,revision,name,profile,{legacy:false}),
  removeRole:id=>forRow('roles','id',id,removeRole),
  saveAssignment:(user,id)=>writeAssignment(user,id,{legacy:false}),
  remove:id=>forRow('miembros','id',id,remove),
  cancelInvite:id=>forRow('invitaciones','email',id,cancelInvite),
 };
 return {load,view,snapshot,actions,edit,saveRole,removeRole,assign,saveAssignment,remove,invite,cancelInvite};
})();
