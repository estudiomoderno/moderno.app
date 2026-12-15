/* Settings own a draft; merely opening or leaving a field never mutates a study. */
window.SettingsUI=(()=>{
  'use strict';
  const E=ModernoDaily.escape, C=ModernoSettingsCore;
  const sections=[
    ['cuenta','Perfil','Mi Cuenta.svg','Mi cuenta'],
    ['preferencias','Preferencias','Ajustes.svg'],
    ['estudio','Estudio','Logo estudio ajustes.svg'],
    ['impuestos','Ajustes','tax.svg','Impuestos'],
    ['facturacion','Plan','Facturación.svg'],
    ['equipo','Team','Invitar Usuario.svg','Equipo'],
    ['integraciones','Integraciones','integraciones.svg'],
  ];
  const personal=new Set(['cuenta','preferencias']);
  const editable=new Set(['cuenta','estudio','impuestos','preferencias']);
  const preferences=[['assigned','Me asignan una tarea'],['unassigned','Dejan de asignarme una tarea'],['status','Cambia el estado de una tarea'],['due','Se acerca el vencimiento'],['phase','Cambia una fase'],['comments','Hay comentarios nuevos']];
  let section=window.ModernoRouter?.parse(location)?.settingsSection||'preferencias', draft=null, base=null, owner='', busy=false, metadata=null, message='', error=false, failedSave=false, previous='home', profileRequest='', profileAttempt='', teamAttempt='';
  let mounted=null, mountedFailure=null, mountedHistory=null;
  let openPlans=false;
  const clone=x=>JSON.parse(JSON.stringify(x));
  const icon=name=>'<span class="settings-icon" aria-hidden="true">'+(name==='integraciones.svg'?'<img src="/brand/sidebar-icons/integraciones.svg" alt="" width="22" height="22">':ModernoSettingsIcons[name]||'')+'</span>';
  const isAdmin=()=>_accessRole==='admin';
  const allowed=k=>personal.has(k)||k==='integraciones'||isAdmin();
  const navigation=()=>sections.filter(([id])=>allowed(id)).map(([id,label,iconName])=>({id,label,iconName}));
  const active=()=>['ajustes','admin'].includes(state.view);
  const dirty=()=>!!draft&&!C.equal(draft,base,section);
  const sessionKey=()=>String(ESTUDIO_ID||'')+'|'+meMail();
  const billing=window.MODERNO_BILLING_CONFIG?.enabled===true&&window.ModernoBilling?.isSandbox(SUPABASE_URL)
    ?window.ModernoBilling.create({
      rpc:(name,args)=>sb.rpc(name,args),
      invoke:(name,body)=>sb.functions.invoke(name,{body}),
      navigate:url=>location.assign(url),
      search:()=>location.search,
      render:()=>refreshAccount(),
    }):null;
  function values(){
    const A=state.account||{},S=A.studioDetails||{},M=metadata||{};
    if(section==='cuenta')return {first:M.given_name??(state.sessionUser?.name||'').split(' ')[0],last:M.family_name??(state.sessionUser?.name||'').split(' ').slice(1).join(' '),email:meMail(),timezone:M.timezone||Intl.DateTimeFormat().resolvedOptions().timeZone,avatar:M.avatar_url||state.sessionUser?.avatar||''};
    if(section==='estudio')return {name:A.name||'',...Object.fromEntries(['type','location','country','about','taxId','web','instagram','facebook','email','phone','address','address2','city','postcode','province','contactCountry','logo'].map(k=>[k,S[k]??'']))};
    if(section==='impuestos')return {...Object.fromEntries(['country','currency','taxName','vat','irpf'].map(k=>[k,A[k]??''])),paymentIban:C.bankConflict(A,state.emitter)?'':C.paymentIban(A,state.emitter),retention:!!state.irpf,margin:state.defMargin??0,fc:serie(true),ps:serie(false),...Object.fromEntries(['name','nif','addr','city','country','phone'].map(k=>['emitter_'+k,state.emitter?.[k]??'']))};
    if(section==='preferencias')return Object.fromEntries(preferences.map(([k])=>[k,!!M.task_email_preferences?.[k]]));
    return {};
  }
  function start(){owner=sessionKey();base=values();draft=clone(base);message='';error=false;failedSave=false;}
  function status(text,bad=false){
    message=text;error=bad;failedSave=false;
    const n=document.getElementById('settings-status');
    if(n){n.textContent=text;n.dataset.error=String(bad);}
    refreshAccount();
  }
  function edit(key,value){
    if(!draft||busy||owner!==sessionKey()||!Object.hasOwn(draft,key))return;
    draft[key]=value;
  }
  function field(key,label,type='text',opts=''){
    const id='settings-'+key,v=draft[key]??'';
    let input=type==='textarea'?`<textarea id="${id}" data-setting="${key}">${E(v)}</textarea>`:type==='select'?`<select id="${id}" data-setting="${key}">${opts}</select>`:type==='tel'?ModernoPhone.field(v,PAIS_ISO,state.account?.country,`id="${id}" data-setting="${key}"`):`<input id="${id}" data-setting="${key}" type="${type}" ${key==='email'&&section==='cuenta'&&!isAdmin()?'readonly':''} value="${E(v)}" ${type==='number'?'min="0" max="100" step="any"':''} ${key==='first'||key==='name'?'required':''} maxlength="${key==='avatar'?300000:500}">`;
    return `<div class="settings-field"><label for="${id}">${E(label)}</label>${input}</div>`;
  }
  const options=(list,value)=>list.map(v=>`<option value="${E(v)}" ${v===value?'selected':''}>${E(v)}</option>`).join('');
  const box=(title,text,body)=>`<section class="settings-section"><h2>${E(title)}</h2>${text?`<p>${E(text)}</p>`:''}${body||''}</section>`;
  const fields=html=>`<div class="settings-fields">${html}</div>`;
  function photo(key,label){return `<div class="settings-person">${draft[key]?`<img class="settings-photo" ${fileImageAttrs(draft[key])} alt="${E(label)}">`:''}<button class="btn btn-ghost" type="button" data-settings-action="photo">Elegir imagen</button><input hidden style="display:none" type="file" id="settings-photo" accept="image/png,image/jpeg,image/webp" data-photo="${key}"><span>JPG, PNG o WebP · hasta 5 MB</span></div>`;}
  function content(){
    if(section==='historial')return `<div data-settings-history><div data-settings-history-fallback>${histBody()}</div></div>`;
    if(section==='cuenta')return box('Perfil personal','Tus datos de acceso a Moderno.app.',photo('avatar','Foto de perfil')+fields(field('first','Nombre')+field('last','Apellidos')+field('email','Correo electrónico','email')+field('timezone','Zona horaria','select',options([...new Set([draft.timezone,...Intl.supportedValuesOf('timeZone')])],draft.timezone)))+'')+box('Apariencia','Elige cómo se muestra la aplicación en este navegador.',`<div class="settings-theme"><button type="button" class="btn btn-ghost" onclick="SettingsUI.theme(false)">${icon('modo no oscuro.svg')}Claro</button><button type="button" class="btn btn-ghost" onclick="SettingsUI.theme(true)">${icon('Modo oscuro.svg')}Oscuro</button></div>`);
    if(section==='estudio')return box('Información del estudio','Los datos de tu estudio.',photo('logo','Logo del estudio')+fields(field('name','Nombre del estudio')+field('type','Tipo de estudio')+field('location','Localización')+field('country','País','select',options(['',...PAISES],draft.country))+field('taxId','Identificación fiscal')+field('web','Página web')+field('instagram','Instagram')+field('facebook','Facebook')+field('about','Sobre el estudio','textarea')))+box('Contacto','Correo, teléfono y dirección del estudio.',fields(field('email','Correo de contacto','email')+field('phone','Teléfono','tel')+field('address','Dirección')+field('address2','Dirección adicional')+field('city','Ciudad')+field('postcode','Código postal')+field('province','Provincia')+field('contactCountry','País de contacto','select',options([...new Set(['',draft.contactCountry,...PAISES])],draft.contactCountry))))+box('Espacios de trabajo','Gestiona las marcas y áreas del estudio.','<div class="settings-workspaces">'+visibleWsOrder().map((k,i)=>`<button type="button" class="btn btn-ghost" data-workspace-edit="${i}">${E(BRAND[k]?.name||'Espacio de trabajo')}${state.brandFilter===k?' · Actual':''}</button>`).join('')+'<button type="button" class="btn btn-ghost" data-settings-action="workspace">+ Añadir espacio de trabajo</button></div>')+box('Dirección de acceso','Tu acceso actual es app.moderno.app. Las direcciones personalizadas todavía no están disponibles.','<p>La incorporación de personas se gestiona mediante invitaciones en Equipo.</p><button type="button" class="btn btn-ghost" data-settings-action="import">Importar datos</button> <button type="button" class="btn btn-ghost" data-settings-action="history">Historial de versiones</button> <button type="button" class="btn btn-ghost" data-settings-action="trash">Papelera</button> <button type="button" class="btn btn-ghost" data-settings-action="sync">Estado de guardado</button>');
    if(section==='impuestos')return box('Configuración fiscal','Impuestos y datos de facturación de tu estudio.',fields(field('country','País fiscal','select',options([...new Set([draft.country,...PAISES])],draft.country))+field('currency','Divisa','select',options([...new Set([draft.currency,...Object.keys(CURR)])],draft.currency))+field('taxName','Nombre del impuesto')+field('vat','Impuesto por defecto (%)','number')+field('irpf','Retención por defecto (%)','number'))+`<label class="settings-check"><input data-setting="retention" type="checkbox" ${draft.retention?'checked':''}> Aplicar retención</label>`)+box('Emisor de documentos','Datos para tus facturas y presupuestos.',fields(field('emitter_name','Razón social')+field('emitter_nif','NIF / CIF')+field('emitter_addr','Dirección')+field('emitter_city','Ciudad')+field('emitter_country','País','select',options([...new Set([draft.emitter_country,...PAISES])],draft.emitter_country))+field('emitter_phone','Teléfono','tel')+field('margin','Margen por defecto (%)','number')+field('fc','Serie de facturas')+field('ps','Serie de presupuestos')))+box('Pagos por transferencia','La cuenta se usará en los nuevos documentos. Los anteriores conservan sus datos.',fields(field('paymentIban','IBAN'))+(C.bankConflict(state.account,state.emitter)?`<p>Hay dos cuentas anteriores distintas. Elige cuál usar para los nuevos documentos o escribe otra arriba.</p><div class="settings-bank-choices"><button type="button" class="btn btn-ghost" data-settings-bank="account">Usar ${E(state.account.iban)}</button><button type="button" class="btn btn-ghost" data-settings-bank="emitter">Usar ${E(state.emitter.iban)}</button></div>`:''));
    if(section==='equipo')return TeamSettings.view();
    if(section==='facturacion')return box('Suscripción de Moderno.app','Tu estudio todavía no tiene datos de suscripción disponibles.','')+box('Facturas de la suscripción','No tienes facturas de la suscripción.','');
    return box('Preferencias generales','Español es el idioma disponible actualmente.',`<div class="settings-theme"><button type="button" class="btn btn-ghost" onclick="SettingsUI.theme(false)">Claro</button><button type="button" class="btn btn-ghost" onclick="SettingsUI.theme(true)">Oscuro</button></div>`)+box('Notificaciones en la aplicación','Consulta la actividad que ya recibe tu estudio.','<button type="button" class="btn btn-ghost" data-settings-action="notifications">Ver notificaciones</button>')+box('Preferencias de correo','Los avisos de tareas por correo todavía no están disponibles. Puedes dejar elegidas tus preferencias.',preferences.map(([k,t])=>`<label class="settings-check"><input data-setting="${k}" type="checkbox" ${draft[k]?'checked':''}>${E(t)}</label>`).join(''));
  }
  function view(){
    if(!allowed(section))section='preferencias';
    if(section==='integraciones')return vIntegraciones();
    if(owner!==sessionKey()){metadata=null;profileAttempt='';start();}else if(!draft)start();
    const [,label,,heading]=sections.find(([id])=>id===section)??[];
    const title=heading??label??'Historial de versiones';
    const save=editable.has(section);
    const feedback=failedSave?`<div id="settings-save-failure"><p role="alert">No se han podido guardar los cambios</p><p>${E(message)}</p><button class="btn btn-ghost" type="button" data-settings-action="retry">Reintentar</button></div>`:'';
    const fallback=`<div class="settings-page"><header><h1>${title}</h1><p>Ajustes de Moderno.app</p></header><form id="settings-form"><fieldset class="settings-fieldset" ${busy?'disabled':''}>${content()}</fieldset>${save?`${feedback}<div class="settings-actions"><span class="settings-status" id="settings-status" role="status" aria-live="polite" data-error="${error}">${failedSave?'':E(message)}</span><button class="btn btn-dark" type="submit" ${busy||(personal.has(section)&&!metadata)?'disabled':''}>Guardar cambios</button></div>`:''}</form></div>`;
    return sections.some(([key])=>key===section)&&window.ModernoProfileComponent?.mountAccountSettings
      ?`<div id="reui-account-settings"><template>${fallback}</template></div>`:fallback;
  }
  function formElement(){
    return mounted?.host.shadowRoot?.getElementById('settings-form')||document.getElementById('settings-form');
  }
  function refreshAccount(){
    const host=document.getElementById('reui-account-settings');
    const mount=window.ModernoProfileComponent?.mountAccountSettings;
    const showPlan=!!billing&&!!sb&&!!ESTUDIO_ID&&!_accessLoading&&active()&&isAdmin();
    const showBilling=showPlan&&section==='facturacion';
    const showTeamPlan=showPlan&&section==='equipo';
    if(!showBilling&&!showTeamPlan)billing?.leave();
    if(mounted?.host&&mounted.host!==host){mounted.component?.unmount();mounted=null;}
    if(active()&&section==='integraciones'&&state.sessionUser)window.IntegrationsUI?.mount?.();
    else window.IntegrationsUI?.leave?.();
    if(!host||!mount)return;
    if(!mounted){
      const entry={host,component:null};
      const recover=()=>queueMicrotask(()=>{
        if(mounted!==entry)return;
        const fallback=host.querySelector('template')?.content;
        mounted=null;entry.component?.unmount();
        if(fallback)host.replaceWith(fallback);
      });
      mounted=entry;
      try{entry.component=mount(host,recover);}catch{recover();return;}
    }
    const formValues={...draft};
    for(const key of ['avatar','logo'])if(formValues[key])formValues[key]=window.ModernoHeaderPresence?.photo?.(formValues[key])||'';
    const props={page:section,values:formValues,canSave:personal.has(section)?!!metadata:isAdmin(),
      message,error,failedSave,busy,edit,save};
    if(personal.has(section)||section==='facturacion')Object.assign(props,{
      canEditEmail:isAdmin(),dark:document.body.classList.contains('dark'),preferences,
      upload:file=>image(file,'avatar'),showProfile:()=>open('cuenta'),showNotifications:()=>notifModal(),setDark:theme,
    });
    if(showBilling)Object.assign(props,{
      billing:billing.view(ESTUDIO_ID,sessionKey()),canManageBilling:true,openPlans,
      reloadBilling:()=>billing.reload(),billingAction:action=>billing.act(action,ESTUDIO_ID,sessionKey()),
    });
    if(section==='estudio'||section==='impuestos')Object.assign(props,{
      countries:PAISES,countryCodes:PAIS_ISO,phoneCountry:state.account?.country,
    });
    if(section==='impuestos')Object.assign(props,{
      currencies:Object.keys(CURR),bankChoices:C.bankConflict(state.account,state.emitter)?[state.account.iban,state.emitter.iban]:[],
    });
    if(section==='estudio')Object.assign(props,{
      upload:file=>image(file,'logo'),
      workspaces:visibleWsOrder().map(id=>({id,name:BRAND[id]?.name||'Espacio de trabajo',current:state.brandFilter===id})),
      studioAction,
    });
    if(section==='equipo')Object.assign(props,{
      team:TeamSettings.snapshot(),teamActions:TeamSettings.actions,
      showTeamPlans:showTeamPlan&&ModernoBilling.canOfferTeamUpgrade(billing.view(ESTUDIO_ID,sessionKey(),{overviewOnly:true}))
        ?()=>open('facturacion',{plans:true}):undefined,
    });
    mounted.component?.update(props);
  }
  function studioAction(action,workspace){
    if(section!=='estudio'||!isAdmin()||owner!==sessionKey()||busy)return;
    if(action==='workspace')discardThen(()=>{
      if(workspace===undefined)addWorkspace();
      else if(visibleWsOrder().includes(workspace))wsEditModal(workspace);
    });
    if(action==='import')discardThen(()=>importDataModal());
    if(action==='history')open('historial');
    if(action==='trash')trashModal();
    if(action==='sync')syncDetails();
  }
  document.addEventListener('moderno:team-settings',()=>{if(section==='equipo'&&active())refreshAccount();});
  function refreshFailure(){
    const slot=document.getElementById('settings-save-failure');
    const mount=window.ModernoProfileComponent?.mountSyncFeedback;
    if(mountedFailure?.slot&&mountedFailure.slot!==slot){mountedFailure.component?.unmount();mountedFailure=null;}
    if(!slot||!mount||mountedFailure)return;
    const host=document.createElement('div'),fallback=Array.from(slot.children);
    slot.append(host);
    const restore=()=>{host.remove();fallback.forEach(node=>{node.hidden=false;});};
    try{
      const component=mount(host,restore,()=>fallback.forEach(node=>{node.hidden=true;}));
      mountedFailure={slot,component};
      component?.update({mode:'err',detail:message,retry:()=>save(),retrying:busy});
    }catch{restore();}
  }
  function refreshHistory(){
    const slot=document.querySelector('[data-settings-history]');
    if(mountedHistory?.slot!==slot){mountedHistory?.component?.unmount();mountedHistory=null;}
    const mount=window.ModernoProfileComponent?.mountControlledSurfaces;
    if(!slot||!mount||mountedHistory||!isAdmin())return;
    const fallback=slot.firstElementChild,host=document.createElement('div');
    host.hidden=true;slot.prepend(host);
    const recover=()=>{fallback.hidden=false;host.remove();};
    const study=ESTUDIO_ID,user=sessionKey(),block=state._histBloque||'proyectos';
    const valid=()=>host.isConnected&&active()&&section==='historial'&&isAdmin()&&ESTUDIO_ID===study&&sessionKey()===user;
    const response=state._hist?.bloque===block?state._hist:null;
    try {
      const component=mount(host,recover,()=>{if(host.isConnected){fallback.hidden=true;host.hidden=false;}});
      mountedHistory={slot,component};
      component.update({kind:'history',block,blocks:Object.keys(CLOUD_BLOCKS),
        status:!sb||!study?'offline':response?.failed?'failed':response?.rows?'ready':'loading',
        rows:(response?.rows||[]).map(row=>({id:row.id,timestamp:new Date(row.guardado_en).toLocaleString(APP_LOCALE()),count:blockCount(row.contenido),actor:row.actor})),
        choose(value){if(valid()&&Object.hasOwn(CLOUD_BLOCKS,value)){state._histBloque=value;state._hist=null;render();}},
        restore(id){if(valid())histRestore(id);},
        retry(){if(valid()&&sb&&study){state._hist=null;render();}},
      });
    }catch{recover();}
  }
  function guardExit(fn){
    if(busy)return true;
    if(!dirty())return false;
    const owner=sessionKey(),currentSection=section;
    const valid=()=>active()&&sessionKey()===owner&&section===currentSection;
    return ModernoUnsavedChanges.show({
      valid, primaryLabel:'Guardar cambios',
      async save(){
        if(!await save())throw Error(message||'Revisa los campos y vuelve a intentar el guardado.');
        return valid();
      },
      leave(){if(valid()){draft=null;fn();}},
    });
  }
  function discardThen(fn){if(!guardExit(fn))fn();}
  function selectSection(key){
    if(section===key)return;
    section=key;draft=null;metadata=null;profileAttempt='';teamAttempt='';openPlans=false;
  }
  function setRouteSection(key){selectSection(key||'preferencias');}
  function open(k='preferencias',{plans=false}={}){
    if(k==='ordenes')k='facturacion';
    if(k==='idioma'||k==='notificaciones')k='preferencias';
    if(!allowed(k))return;
    discardThen(()=>{if(!active())previous=state.view;selectSection(k);openPlans=k==='facturacion'&&plans;go('ajustes');document.body.classList.remove('sbopen');document.getElementById('settings-switch').open=false;loadPersonal();});
  }
  async function loadPersonal(){
    if(!personal.has(section)||!sb)return;
    const key=sessionKey(),sec=section,request=key+'|'+sec;
    if(profileRequest===request)return;profileRequest=request;profileAttempt=request;
    try{const {data,error}=await sb.auth.getUser();if(error)throw error;if(!data.user)throw C.problem('La sesión ha caducado.');if(key!==sessionKey()||sec!==section||!active())return;
      metadata=data.user.user_metadata||{};
      if(!dirty()){state.sessionUser=sbUserToSession(data.user);start();}
      render();
    }catch(e){if(key===sessionKey()&&sec===section)status('No hemos podido cargar tus datos. Vuelve a abrir esta sección.',true);}
    finally{if(profileRequest===request)profileRequest='';}
  }
  async function loadInvitations(){
    const key=sessionKey();try{const {data,error}=await sb.from('invitaciones').select('email,rol').eq('estudio_id',ESTUDIO_ID);if(error)throw error;if(key!==sessionKey()||section!=='equipo')return;
      const el=document.getElementById('settings-invitations');if(el)el.textContent=data?.length?'Invitaciones registradas: '+data.map(v=>v.email+' ('+(v.rol==='admin'?'Administrador':'Colaborador')+')').join(' · '):'No hay invitaciones registradas.';
    }catch(e){const el=document.getElementById('settings-invitations');if(el)el.textContent='No se pudieron consultar las invitaciones. Vuelve a abrir Equipo.';}
  }
  async function save(form=formElement()){
    if(busy||!draft||!editable.has(section))return;
    if(!allowed(section)||owner!==sessionKey()){status('Tu acceso o estudio ha cambiado. Abre de nuevo Ajustes.',true);return;}
    if(!form?.reportValidity())return;
    busy=true;const key=sessionKey(),sec=section;
    message='';error=false;failedSave=false;
    form.querySelectorAll('button,input,select,textarea').forEach(b=>b.disabled=true);
    try{
      if(!sb)throw C.problem('Vuelve a entrar para guardar los cambios.');
      if(personal.has(sec)){
        const {data,error}=await sb.auth.getUser();if(error)throw error;if(!data.user)throw C.problem('La sesión ha caducado.');
        if(key!==sessionKey())throw C.problem('La sesión ha cambiado.');
        const md=data.user.user_metadata||{};let update={};
        if(sec==='cuenta'){
          if(!draft.first.trim())throw C.problem('Escribe tu nombre.');
          if(!Intl.supportedValuesOf('timeZone').includes(draft.timezone)&&draft.timezone!=='UTC')throw C.problem('Zona horaria no válida.');
          const initial={given_name:base.first,family_name:base.last,timezone:base.timezone,avatar_url:base.avatar};
          const current={given_name:md.given_name??base.first,family_name:md.family_name??base.last,timezone:md.timezone??base.timezone,avatar_url:md.avatar_url??base.avatar};
          const merged=C.patch(current,initial,{given_name:draft.first.trim(),family_name:draft.last.trim(),timezone:draft.timezone,avatar_url:draft.avatar});
          update={data:{...md,...merged,full_name:[merged.given_name,merged.family_name].filter(Boolean).join(' ')}};
          if(draft.email.trim().toLowerCase()!==base.email.toLowerCase()){
            if(!isAdmin())throw C.problem('Pide al administrador que te ayude a cambiar el correo.');
            update.email=draft.email.trim().toLowerCase();
          }
        }else{
          const current={...Object.fromEntries(preferences.map(([k])=>[k,false])),...md.task_email_preferences};
          update={data:{...md,task_email_preferences:C.patch(current,base,draft)}};
        }
        const result=await sb.auth.updateUser(update);if(result.error)throw result.error;
        if(key!==sessionKey())throw C.problem('La sesión cambió durante el guardado. Comprueba tu perfil al volver a entrar.');
        metadata=result.data.user.user_metadata||{};state.sessionUser=sbUserToSession(result.data.user);applySessionUI();start();
        message=update.email?'Revisa tu correo para confirmar el cambio.':'';
      }else{
        if(!isAdmin()||!ESTUDIO_ID)throw C.problem('Solo el administrador puede guardar los ajustes del estudio.');
        // Convert only changed numeric fields, preserving empty and legacy values on unrelated saves.
        if(sec==='impuestos'){
          for(const k of ['vat','irpf','margin'])if(draft[k]!==base[k])draft[k]=C.percent(draft[k]);
          for(const k of ['fc','ps'])if(draft[k]!==base[k])draft[k]=C.series(draft[k]);
        }
        const merged=C.patch(values(),base,draft);
        if(key!==sessionKey()||!isAdmin())throw C.problem('El acceso al estudio ha cambiado.');
        if(sec==='estudio'){
          if(!merged.name.trim())throw C.problem('Escribe el nombre del estudio.');
          for(const [k,v]of Object.entries(merged))if(JSON.stringify(v)!==JSON.stringify(base[k])){
            if(k==='name')state.account={...state.account,name:v};
            else state.account={...state.account,studioDetails:{...state.account.studioDetails,[k]:v}};
          }
        }else{
          for(const [k,v]of Object.entries(merged))if(JSON.stringify(v)!==JSON.stringify(base[k])){
            if(k==='retention')state.irpf=v;
            else if(k==='margin')state.defMargin=v;
            else if(k==='fc'||k==='ps')state.series={...state.series,[k]:v};
            else if(k.startsWith('emitter_'))state.emitter={...state.emitter,[k.slice(8)]:v};
            else state.account={...state.account,[k]:v};
          }
        }
        persistNow();
        for(let n=0;_cloudBusy&&n<100;n++)await new Promise(resolve=>setTimeout(resolve,100));
        if(key!==sessionKey()||!isAdmin())throw C.problem('El acceso al estudio ha cambiado.');
        await cloudFlush();
        for(let n=0;_cloudBusy&&n<100;n++)await new Promise(resolve=>setTimeout(resolve,100));
        if(key!==sessionKey()||!isAdmin()||_cloudBusy||_saveErr||_cloudHash.config!==canon(CLOUD_BLOCKS.config.get()))throw C.problem('No hemos podido confirmar el guardado. Mantén esta pestaña abierta y vuelve a intentarlo.');
        start();
      }
      error=false;
    }catch(e){message=C.explain(e);error=true;failedSave=true;}
    finally{busy=false;render();}
    return !error;
  }
  async function image(file,key){
    if(!file)return;const expectedOwner=owner,expectedDraft=draft;
    try{
      if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>5*1024*1024)throw C.problem('Elige un JPG, PNG o WebP de hasta 5 MB.');
      const bitmap=await createImageBitmap(file);const scale=Math.min(1,256/Math.max(bitmap.width,bitmap.height));const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
      const value=canvas.toDataURL('image/webp',0.85);if(value.length>180000)throw C.problem('La imagen es demasiado grande. Elige otra.');
      if(owner!==expectedOwner||draft!==expectedDraft)return;draft[key]=value;message='Imagen preparada. Pulsa Guardar cambios.';render();
    }catch(e){status(e.userMessage||'No se ha podido abrir esa imagen. Prueba con otro archivo.',true);}
  }
  function placeStudyMenu(){
    const d=document.getElementById('settings-switch');
    if(!d?.open)return;
    const popup=d.querySelector('.settings-popup'),anchor=d.querySelector('summary');
    if(!popup||!anchor)return;
    const r=anchor.getBoundingClientRect(),gap=8,w=Math.min(240,innerWidth-24);
    popup.style.width=w+'px';popup.style.maxWidth=w+'px';
    popup.style.maxHeight=Math.max(80,innerHeight-24)+'px';
    const h=popup.getBoundingClientRect().height;
    const mini=document.body.classList.contains('navmini')&&innerWidth>810;
    const x=mini?r.right+gap:r.left;
    const y=mini?r.top:(r.bottom+gap+h<=innerHeight-12?r.bottom+gap:r.top-gap-h);
    popup.style.left=Math.max(12,Math.min(x,innerWidth-w-12))+'px';
    popup.style.top=Math.max(12,Math.min(y,innerHeight-h-12))+'px';
  }
  document.addEventListener('toggle',e=>{if(e.target.id==='settings-switch')placeStudyMenu();},true);
  document.addEventListener('scroll',placeStudyMenu,true);
  window.addEventListener('resize',placeStudyMenu);
  document.addEventListener('transitionend',e=>{if(e.target.classList?.contains('sidebar'))placeStudyMenu();});
  function chrome(){
    document.body.classList.toggle('settings-mode',active());
    let switcher=document.getElementById('settings-switch');
    if(!switcher){switcher=document.createElement('details');switcher.id='settings-switch';switcher.className='settings-switch';(document.getElementById('sidebarStudy')||document.querySelector('.sidebar')).append(switcher);}
    const ws=visibleWsOrder(),name=state.account?.name||'Mi estudio',logo=state.account?.studioDetails?.logo;
    const html=`<summary aria-label="Menú del estudio"><img class="study-settings-collapsed" src="/brand/study-settings.svg" alt="" aria-hidden="true"><span class="settings-initial">${logo?`<img ${fileImageAttrs(logo)} alt="">`:E(name.slice(0,2).toUpperCase())}</span><span class="settings-switch-name">${E(name)}</span>${icon('Flechas Menu.svg')}</summary><div class="settings-popup">${ws.length>1?'<button type="button" data-workspace="all">Todos los espacios</button>':''}${ws.map((k,i)=>`<button type="button" data-workspace="${i}" aria-pressed="${state.brandFilter===k}">${E(BRAND[k]?.name||'Espacio')}</button>`).join('')}<hr><button type="button" data-settings-section="preferencias">${icon('Ajustes.svg')}Ajustes</button>${isAdmin()?`<button type="button" data-settings-section="equipo">${icon('Invitar Usuario.svg')}Invitar al equipo</button>`:''}<button type="button" data-settings-action="notifications">${icon('Notificaciones.svg')}Notificaciones</button><button type="button" data-settings-action="logout">${icon('Cerrar Sesion.svg')}Cerrar sesión</button></div>`;
    if(switcher.dataset.html!==html){switcher.innerHTML=html;switcher.dataset.html=html;placeStudyMenu();}
    let nav=document.getElementById('settings-nav');if(!nav){nav=document.createElement('nav');nav.id='settings-nav';nav.className='settings-nav';nav.setAttribute('aria-label','Ajustes');(document.querySelector('.sb-scroll')||document.querySelector('.sidebar')).prepend(nav);}
    nav.innerHTML=`<button class="settings-back" type="button" data-settings-action="back" aria-label="Volver a la aplicación">${icon('arrow-back-up.svg')}<span class="settings-nav-label">Ajustes</span></button>`+navigation().map(({id,label,iconName})=>`<button type="button" data-settings-section="${id}" title="${label}" ${id===section?'aria-current="page"':''}>${icon(iconName)}<span class="settings-nav-label">${label}</span></button>`).join('');
  }
  function theme(dark){if(document.body.classList.contains('dark')!==dark)themeToggle();try{localStorage.setItem('moderno.settings.theme',dark?'dark':'light');}catch{}refreshAccount();}
  function editField(el){if(el.dataset.setting&&el.isConnected!==false)edit(el.dataset.setting,el.type==='checkbox'?el.checked:el.value);}
  document.addEventListener('input',e=>editField(e.target));
  document.addEventListener('change',e=>{if(e.target.dataset.photo)image(e.target.files[0],e.target.dataset.photo);editField(e.target);});
  document.addEventListener('submit',e=>{if(e.target.id==='settings-form'){e.preventDefault();save();}});
  document.addEventListener('click',e=>{
    const bank=e.target.closest('[data-settings-bank]');if(bank&&draft&&section==='impuestos'&&!busy){draft.paymentIban=bank.dataset.settingsBank==='account'?state.account.iban:state.emitter.iban;status('Cuenta elegida. Pulsa Guardar cambios.');render();return;}
    const b=e.target.closest('[data-settings-section],[data-settings-action],[data-workspace],[data-workspace-edit]');if(!b)return;
    if(b.dataset.settingsSection){open(b.dataset.settingsSection);return;}
    if(b.dataset.workspace!==undefined){discardThen(()=>{const k=b.dataset.workspace==='all'?'all':visibleWsOrder()[+b.dataset.workspace];if(k){projectChangeSpace(k);document.getElementById('settings-switch').open=false;}});return;}
    if(b.dataset.workspaceEdit!==undefined){discardThen(()=>wsEditModal(visibleWsOrder()[+b.dataset.workspaceEdit]));return;}
    const a=b.dataset.settingsAction;
    if(a==='photo')document.getElementById('settings-photo').click();
    if(a==='retry')save();
    if(a==='reset')discardThen(()=>{start();render();});
    if(a==='back')discardThen(()=>{draft=null;go(canView(previous)&&!['admin','ajustes'].includes(previous)?previous:'home');document.body.classList.remove('sbopen');});
    if(a==='notifications')notifModal();
    if(a==='sync')syncDetails();
    if(a==='import')discardThen(()=>importDataModal());
    if(a==='history')open('historial');
    if(a==='trash')discardThen(()=>trashModal());
    if(a==='workspace')discardThen(()=>addWorkspace());
    if(a==='invite'){const input=document.getElementById('invMail');if(input.reportValidity())invEnviar();}
    if(a==='logout')discardThen(async()=>{if(await prepareAppReload())sbLogout();});
  });
  document.addEventListener('click',e=>{const d=document.getElementById('settings-switch');if(d&&!d.contains(e.target))d.open=false;});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'){const d=document.getElementById('settings-switch');if(d?.open){d.open=false;d.querySelector('summary').focus();}}});
  window.addEventListener('beforeunload',e=>{if(dirty()||busy){e.preventDefault();e.returnValue='';}});
  const oldRender=render;render=function(){
    const result=oldRender.apply(this,arguments);
    if(!active())openPlans=false;
    chrome();refreshAccount();refreshFailure();refreshHistory();
    if(active()&&personal.has(section)&&!metadata&&!_accessLoading&&profileAttempt!==sessionKey()+'|'+section)loadPersonal();
    if(!active()||section!=='equipo')teamAttempt='';
    else if(sb&&isAdmin()&&!_accessLoading&&teamAttempt!==sessionKey()){
      teamAttempt=sessionKey();TeamSettings.load();
    }
    return result;
  };
  const oldGo=go;go=function(v,arg){if(active()&&v!==state.view&&(dirty()||busy)){discardThen(()=>{draft=null;oldGo(v,arg);});return;}const out=oldGo(v,arg);if(active()&&!metadata)loadPersonal();return out;};
  const oldPrepare=prepareAppReload;prepareAppReload=async function(report){if(dirty()||busy){const message='Guarda o descarta los cambios de Ajustes antes de actualizar.';if(typeof report==='function')report(message);toast(message);return false;}return oldPrepare(report);};
  vAjustes=view;vAdmin=view;
  try{const t=localStorage.getItem('moderno.settings.theme');if(t)theme(t==='dark');}catch{}
  chrome();if(active()){render();loadPersonal();}
  return {open,view,save,theme,dirty,guardExit,setRouteSection,navigation,currentSection:()=>section};
})();
