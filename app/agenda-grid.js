/* The ReUI Agenda reads the same records and delegates changes to the existing editor. */
window.ModernoAgenda=(()=>{
  let mounted=null, failed=false, nextKey=0, contacts=new Map();
  const keys=new WeakMap();
  const available=()=>!failed&&typeof window.ModernoProfileComponent?.mountAgenda==='function';
  const text=value=>String(value??'');
  const normalize=value=>text(value).trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  const active=()=>state.view==='agenda'&&!_accessLoading&&canView('agenda');

  function whatsappNumber(contact){
    const phone=text(contact.phone).trim();
    if(/[\r\n\u2028\u2029]|\(\s*0\s*\)/u.test(phone))return '';
    const compact=phone.replace(/[().\p{Zs}\t-]/gu,'');
    let number;
    if(compact.startsWith('+'))number=compact.slice(1);
    else if(compact.startsWith('00'))number=compact.slice(2);
    else if(['espana','spain','es','esp'].includes(normalize(contact.country))){
      number=/^[5-9]\d{8}$/.test(compact)?'34'+compact:compact;
      if(!/^34[5-9]\d{8}$/.test(number))return '';
    }else return '';
    if(number.startsWith('34')&&!/^34[5-9]\d{8}$/.test(number))return '';
    return /^[1-9]\d{6,14}$/.test(number)?number:'';
  }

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

  function contactPhoto(contact){
    const safePhoto=window.ModernoHeaderPresence?.photo;
    if(!safePhoto)return '';
    const saved=safePhoto(contact.avatar)||safePhoto(contact.photo);
    if(saved||contact.type!=='Team'||!contact.email)return saved;
    const email=normalize(contact.email);
    const member=[state.sessionUser,...(state.users||[])].find(user=>user&&normalize(user.mail||user.email)===email&&safePhoto(user.avatar));
    return safePhoto(member?.avatar);
  }

  function exportContacts(format,ids){
    if(!active())return;
    const selected=ids.length?ids.map(contactFor).filter(Boolean):null;
    if(selected&&!selected.length)return;
    if(format==='pdf')agendaExportPDF(selected);
    else agendaExportCSV(selected);
  }

  function readPins(owner){
    try{
      const saved=JSON.parse(localStorage.getItem('moderno-agenda-pins:'+owner)||'[]');
      return Array.isArray(saved)?saved.filter(key=>typeof key==='string'):[];
    }catch{return [];}
  }

  function editContact(contact=null){
    const entry=mounted;
    if(!entry||entry.editor)return;
    const exists=()=>mounted===entry&&active()&&(!contact||state.clients.includes(contact)&&byBrand([contact]).length);
    const close=()=>{if(mounted===entry){entry.editor=null;update();}};
    const numeric=value=>/(\d+)\s*$/.exec(value||'')?.[1]||'';
    const nextNumber=type=>numeric(nextClientNum(type,state.clients.indexOf(contact)))||'1';
    const type=contact?.type||'Cliente';
    const phoneCountry=state.account?.country||'España';
    const country=PAISES.includes(contact?.country)?contact.country:phoneCountry;
    const workspaces=wsOrder.map(value=>({value,label:BRAND[value]?.name||'Mi espacio'}));
    const brand=wsOrder.includes(contact?.brand)||contact?.brand==='both'?contact.brand:wsOrder[0];
    if(workspaces.length>1)workspaces.push({value:'both',label:'Ambas'});
    const numberFrom=(kind,value)=>idPre(kind)+' - '+(Math.max(1,Math.floor(+value||0))||nextNumber(kind));
    const duplicate=(kind,value)=>state.clients.find(item=>item!==contact&&_capNorm(item.num||'')===_capNorm(numberFrom(kind,value)));
    entry.editor={
      draft:{number:numeric(contact?.num)||nextNumber(type),type,brand,country,
        ...Object.fromEntries(['trade','name','fiscal','nif','addr','cp','city','province','placeId','phone','email']
          .map(key=>[key,text(contact?.[key])]))},
      editing:Boolean(contact),workspaces,types:Object.keys(ID_PREFIX),countries:[...PAISES].sort((a,b)=>a.localeCompare(b,APP_LOCALE?APP_LOCALE():'es')),
      countryCodes:PAIS_ISO,phoneCountry,prefix:idPre,nextNumber,trades:tradeList,
      usedBy:(kind,value)=>{const item=duplicate(kind,value);return item?item.name||'otro contacto':null;},
      addTrade:(kind,value)=>{
        if(!exists())return;
        const values=tradeList(kind);
        if(!values.some(item=>normalize(item)===normalize(value)))values.push(value);
        persistSoon();
      },
      onSave:draft=>{
        if(!exists()||!Object.hasOwn(ID_PREFIX,draft.type))return 'El contacto ya no está disponible.';
        const {number,...fields}=draft;
        const num=numberFrom(fields.type,number);
        if(duplicate(fields.type,number))return 'El ID '+num+' ya lo tiene otro contacto. Elige otro número.';
        const data={...fields,num,name:fields.name||'Sin nombre',fiscal:fields.fiscal||fields.name,cp:fields.cp.trim(),
          brand:fields.type==='Cliente'?fields.brand:wsOrder[0],
          trade:['Contratista','Técnico'].includes(fields.type)?fields.trade:'',
          folder:contact?.folder||'',notes:contact?.notes||''};
        commitClientData(data,state.clients.indexOf(contact),close,false);
        return null;
      },
      onDelete:()=>{if(contact&&exists())removeAgendaContact(contact,close);},
    };
    entry.closeEditor=close;
    update();
  }

  function action(kind,key,projectId){
    if(!active())return;
    if(kind==='create'){editContact();return;}
    const contact=contactFor(key);
    if(!contact)return;
    if(kind==='edit'){editContact(contact);return;}
    if(kind==='delete'){delClient(state.clients.indexOf(contact));return;}
    if(kind==='whatsapp'){
      const number=whatsappNumber(contact);
      if(number)window.open('https://wa.me/'+number,'_blank','noopener,noreferrer');
      return;
    }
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
      const pinKey=JSON.stringify([row.num,row.brand,normalize(row.name)]);
      return {id,pinKey,avatar:contactPhoto(row),num:text(row.num),name:text(row.name)||'Sin nombre',fiscal:text(row.fiscal),trade:text(row.trade),
        type:text(row.type),phone:text(row.phone),canWhatsApp:Boolean(whatsappNumber(row)),email:text(row.email),nif:text(row.nif),
        city:text(row.city),country:text(row.country),workspace:workspace(row)};
    });
    mounted?.component.update({rows,total,category:tab,categories:tabs,search:text(state.agQ),multiWorkspace:wsOrder.length>1,
      initialPins:mounted.pins,savePins:mounted.savePins,onFilter:filter,onDetails:details,onAction:action,onExport:exportContacts,
      editor:mounted.editor,closeEditor:mounted.closeEditor,
      parseImport:(name,content)=>/\.vcf$/i.test(name)?parseVcf(content):parseCsv(content),
      importContacts:(rows,type)=>{if(active()&&Object.hasOwn(ID_PREFIX,type)&&rows.length)importAgendaContacts(rows,type);}});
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
      const entry={host,owner,component:null,pins:readPins(owner),savePins(pins){
        try{localStorage.setItem('moderno-agenda-pins:'+owner,JSON.stringify(pins));}catch{}
      }};mounted=entry;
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
