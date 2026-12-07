/* Project dialog: session-only draft, existing creation and save contracts. */
(function(root){
 'use strict';
 const types=['Interiorismo','Reforma integral','Reforma parcial','Obra nueva','Decoración','Paisajismo','Otro'];
 const keys=new Set(['brand','name','client','street','number','address2','city','province','cp','country','placeId','type','from','template']);
 let draft=null,owner='',resume=null,ui=null;
 const identity=()=>JSON.stringify([typeof ESTUDIO_ID==='undefined'?'':ESTUDIO_ID,state.sessionUser?.id,state.sessionUser?.mail,_accessRole]);
 const allowed=()=>!_accessLoading&&['admin','colaborador','miembro'].includes(_accessRole)&&canView('proyecto');
 function nextNumber(brand){let n=Math.max(1,Number(nextProjNum(brand))||1);const taken=new Set(state.projects.filter(p=>!p.tpl&&p.brand===brand).map(p=>p.num));while(taken.has(projPre(brand)+'-'+n))n++;return n;}
 function code(brand){return projPre(brand)+'-'+nextNumber(brand);}
 function formatAddress(value){return [[value.street,value.number].map(x=>String(x||'').trim()).filter(Boolean).join(' '),value.address2,value.city,value.province,value.cp,value.country].map(x=>String(x||'').trim()).filter(Boolean).join(', ');}
 // Recover only the address layout we can identify from existing city/country/CP.
 // Older free text is kept whole, and never reformatted merely by opening/saving.
 function addressFields(project){
  const raw=String(project.addr||''),value={street:raw,number:'',address2:'',city:String(project.city||''),province:'',cp:String(project.cp||''),country:String(project.country||''),placeId:''};
  const parts=raw.split(',').map(s=>s.trim());
  for(const key of ['country','cp'])if(value[key]&&parts.at(-1)===value[key])parts.pop();
  const cityIndex=value.city?(parts.length>=3&&parts.at(-2)===value.city?parts.length-2:parts.lastIndexOf(value.city)):-1;
  if(cityIndex>0&&parts.length-cityIndex<=2){
   value.province=parts[cityIndex+1]||'';
   value.address2=parts.slice(1,cityIndex).join(', ');
   value.street=parts[0];
  }else if(parts.length===1){value.street=parts[0];}
  else return value;
  const number=value.street.match(/^(.*?)\s+(\d+[a-zA-Z]?(?:[-/]\d+[a-zA-Z]?)?)$/);
  if(number){value.street=number[1];value.number=number[2];}
  // Lossless decoding is required; ambiguous historical strings stay untouched.
  if(formatAddress(value)!==raw.trim())return {...value,street:raw,number:'',address2:'',province:''};
  return value;
 }
 function data(){return draft&&owner===identity()?{...draft}:null;}
 function clientNames(){return [...new Set(state.clients.filter(c=>c.type==='Cliente').map(c=>c.name))];}
 function props(){const brands=visibleWsOrder().map(key=>({key,name:BRAND[key]?.name||'Mi espacio',code:code(key)}));
  return {mode:'create',draft:{...draft},brands,types,clients:clientNames(),onChange:change,
   onSave:()=>Promise.resolve().then(()=>createProject()),
   onCancel:()=>queueMicrotask(closeModal),onNewClient:()=>queueMicrotask(createClient)};
 }
 function cleanup(){
  const entry=ui;ui=null;
  if(entry){entry.host.remove();entry.component?.unmount();}
  document.getElementById('overlay')?.classList.remove('new-project-enhanced-overlay');
  const box=document.getElementById('modalBox');
  box?.classList.remove('new-project-enhanced');box?.removeAttribute('aria-hidden');
 }
 function mount(method,values){
  modal('');
  const box=document.getElementById('modalBox'),overlay=document.getElementById('overlay');
  box.classList.add('new-project-enhanced');box.removeAttribute('aria-modal');box.setAttribute('aria-hidden','true');
  overlay.classList.add('new-project-enhanced-overlay');
  const host=document.createElement('span');host.className='new-project-sheet-host';document.body.append(host);
  const entry={host,component:null};ui=entry;
  const failed=()=>queueMicrotask(()=>{if(ui===entry){closeModal();toast('No se pudo abrir la ventana del proyecto. Vuelve a intentarlo.');}});
  try{
   entry.component=root.ModernoProfileComponent?.[method]?.(host,failed);
   if(!entry.component){failed();return false;}
   entry.component.update(values);
   return true;
  }catch{failed();return false;}
 }
 function change(key,value){
  if(!draft||owner!==identity()||!keys.has(key))return;
  if(['street','number','address2','city','province','cp','country'].includes(key))draft.placeId='';
  draft[key]=String(value);
 }
 function open(preClient,templateId){
  if(!allowed())return;
  const saved=templateId==null&&resume&&resume.owner===identity()?resume.draft:null;resume=null;
  draft=saved?{...saved}:{brand:visibleWsOrder()[0],name:'',client:'',street:'',number:'',address2:'',city:'',province:'',cp:'',country:'',placeId:'',type:'',from:'blank',template:String(state.projects.find(p=>p.tpl)?.id||'')};
  if(templateId!=null){
   const template=state.projects.find(p=>p.tpl&&String(p.id)===String(templateId));if(!template){toast('Esta plantilla ya no está disponible.');return;}
   draft.from='tpl';draft.template=String(template.id);
  }
  if(preClient!=null)draft.client=String(preClient);
  owner=identity();
  mount('mountNewProject',props());
 }
 function validate(){
  if(!data()||!allowed()){toast('La sesión ha cambiado. Vuelve a abrir Nuevo proyecto.');return false;}
  let error='';if(!visibleWsOrder().includes(draft.brand))error='Selecciona una serie disponible.';else if(!draft.name.trim())error='Escribe el nombre del proyecto.';else if(draft.name.trim().length>200)error='El nombre es demasiado largo.';else if(draft.type&&!types.includes(draft.type))error='Selecciona un tipo de proyecto válido.';
  if(error){toast(error);return false;}return true;
 }
 function createClient(){if(!data())return;resume={owner,draft:{...draft}};state.afterClient='newproject';closeModal();clientModal(-1,'Cliente');const cancel=document.querySelector('#modalBox .modal-foot .btn-ghost');if(cancel)cancel.onclick=()=>{state.afterClient=null;closeModal();open();};}
 function created(){draft=null;resume=null;}
 root.ModernoNewProject={open,openTemplate:id=>open(undefined,id),cleanup,change,data,validate,code,nextNumber,formatAddress,addressFields,createClient,created,types,clientNames,mount};
 if(typeof module!=='undefined')module.exports={formatAddress,addressFields,types};
})(typeof globalThis!=='undefined'?globalThis:this);
