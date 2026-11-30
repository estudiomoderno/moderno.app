/* The ReUI Agenda reads the same records and delegates changes to the existing editor. */
window.ModernoAgenda=(()=>{
  let mounted=null, failed=false, nextKey=0, contacts=new Map();
  const keys=new WeakMap();
  const available=()=>!failed&&typeof window.ModernoProfileComponent?.mountAgenda==='function';
  const text=value=>String(value??'');
  const normalize=value=>text(value).trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  const active=()=>state.view==='agenda'&&!_accessLoading&&canView('agenda');

  function contactFor(key){
    const contact=contacts.get(key);
    return active()&&contact&&state.clients.includes(contact)&&byBrand([contact]).length?contact:null;
  }

  function relatedProjects(contact){
    if(!contact?.name||!canView('proyecto'))return [];
    const supplier=contact.type==='Proveedor'?normalize(contact.name):'';
    const projects=[];
    for(const project of byBrand(state.projects).filter(item=>!item.tpl)){
      const roles=[];
      if(project.client===contact.name)roles.push('Cliente');
      if(Array.isArray(project.obraAgenda)&&project.obraAgenda.includes(contact.name))roles.push('Agenda de obra');
      if(supplier&&project.rooms?.some(room=>[room.items||[],...(room.sections||[]).map(section=>section.items||[])]
        .some(items=>items.some(item=>normalize(item?.supplier)===supplier))))roles.push('Proveedor en listas');
      if(roles.length)projects.push({id:text(project.id),num:text(project.num),name:text(project.name),role:roles.join(' · ')});
    }
    return projects;
  }

  function workspace(contact){
    if(contact.type!=='Cliente'||wsOrder.length<2)return '';
    return contact.brand==='both'?'Ambas':text(BRAND[contact.brand]?.name);
  }

  function details(key){
    const contact=contactFor(key);
    if(!contact)return null;
    const fields=[['Nombre fiscal',contact.fiscal],['Teléfono',contact.phone],['Correo electrónico',contact.email],['NIF/CIF',contact.nif],
      ['Dirección',[contact.addr,[contact.cp,contact.city].filter(Boolean).join(' '),contact.province,contact.country].filter(Boolean).join(', ')],
      ['Especialidad',contact.trade],['Espacio de trabajo',workspace(contact)],['Notas',contact.notes]];
    return {fields:fields.filter(([,value])=>value).map(([label,value])=>({label,value:text(value)})),folder:text(contact.folder),projects:relatedProjects(contact)};
  }

  function action(kind,key,projectId){
    if(!active())return;
    if(kind==='create'){clientModal();return;}
    if(kind==='pdf'){agendaExportPDF();return;}
    if(kind==='csv'){agendaExportCSV();return;}
    if(kind==='import'){importModal();return;}
    const contact=contactFor(key);
    if(!contact)return;
    if(kind==='edit'){clientModal(state.clients.indexOf(contact));return;}
    if(kind==='project'&&relatedProjects(contact).some(item=>item.id===projectId)){
      const project=state.projects.find(item=>text(item.id)===projectId);
      if(project)projectOpen(project.id);
    }
  }

  function filter(category,search){
    if(!active()||(category!=='Todos'&&!Object.hasOwn(TYPE_TAB,category)))return;
    state.agendaTab=category;state.agQ=search;
    update();
  }

  function update(){
    const {tabs,tab,shown,total}=agendaContactList();
    contacts=new Map();
    const rows=shown.map(row=>{
      const contact=state.clients[row.__i];
      if(!keys.has(contact))keys.set(contact,String(++nextKey));
      const id=keys.get(contact);
      contacts.set(id,contact);
      return {id,num:text(row.num),name:text(row.name)||'Sin nombre',fiscal:text(row.fiscal),trade:text(row.trade),type:text(row.type),phone:text(row.phone),nif:text(row.nif),workspace:workspace(row)};
    });
    mounted?.component.update({rows,total,category:tab,categories:tabs,search:text(state.agQ),multiWorkspace:wsOrder.length>1,onFilter:filter,onDetails:details,onAction:action});
  }

  function clear(){
    mounted?.component?.unmount();mounted=null;contacts.clear();
  }

  function refresh(){
    const slot=active()&&document.querySelector('[data-agenda-grid]');
    if(!slot||!available()){clear();return;}
    const owner=JSON.stringify([ESTUDIO_ID,state.sessionUser?.id,_accessRole]);
    if(mounted?.owner!==owner){
      clear();
      const host=document.createElement('div');host.className='agenda-reui-host';slot.append(host);
      const entry={host,owner,component:null};mounted=entry;
      const recover=()=>queueMicrotask(()=>{if(mounted===entry){failed=true;clear();render();}});
      try{entry.component=ModernoProfileComponent.mountAgenda(host,recover);}catch(error){recover();return;}
    }else if(mounted.host.parentElement!==slot)slot.append(mounted.host);
    update();
  }

  const originalRender=render;
  render=function(){
    const focused=mounted?.host.shadowRoot?.activeElement;
    const result=originalRender.apply(this,arguments);
    refresh();
    if(focused?.isConnected&&mounted?.host.shadowRoot.activeElement!==focused)focused.focus({preventScroll:true});
    return result;
  };
  return {available,refresh};
})();
if(state.view==='agenda')render();
