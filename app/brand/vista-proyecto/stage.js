/* Bootstrap only the fixture pages emitted by the isolated dev server. */
(()=>{
 'use strict';
 const role=document.documentElement.dataset.projectFixture;
 if(!['shell','native'].includes(role)||typeof state==='undefined'||sb!==null)return;
 const fixtureUser={id:'moderno-trial-user',name:'Lucía Vega',mail:'lucia@example.invalid',prov:'email'};
 const fields=['entries','quotes','invoices','library'];
 state.sessionUser=fixtureUser;
 state.onboarded=true;
 state.myRole='admin';
 state.portalAnon=false;
 _accessRole='admin';
 _accessLoading=false;
 ESTUDIO_ID='moderno-trial-studio';
 state.account.name='Moderno Prueba';
 state.account.apiToken='';
 BRAND.cm.name='Moderno Prueba';
 state.brandFilter='all';
 state.projects=[];
 state.clients=[{id:9021,name:'Cliente ficticio',type:'Cliente',brand:'cm',email:'cliente@example.invalid'}];
 state.users=[
  {name:'Lucía Vega',email:'lucia@example.invalid',role:'Administrador'},
  {name:'Daniel Ruiz',email:'daniel@example.invalid',role:'Miembro'}
 ];
 for(const field of [...fields,'docs','catalog','notifs'])state[field]=[];
 window.removeEventListener('beforeunload',persistNow);
 clearTimeout(_saveT);
 let activeId=null;
 let onChange=null;
 let lastSnapshot='';
 let timer=0;
 function snapshot(){
  const project=state.projects.find(item=>item.id===activeId);
  if(!project)return null;
  try{ModernoSpec.prepare(project);}catch(error){toast(error.message);return null;}
  return JSON.parse(JSON.stringify({project,...Object.fromEntries(fields.map(key=>[key,state[key]||[]]))}));
 }
 function publish(){
  if(!onChange)return;
  const next=snapshot();
  const encoded=JSON.stringify(next);
  if(next&&encoded!==lastSnapshot){lastSnapshot=encoded;onChange(next);}
 }
 persistNow=()=>{clearTimeout(timer);publish();};
 persistSoon=()=>{clearTimeout(timer);timer=setTimeout(publish,0);};
 applySessionUI();
 drawBrandSwitch();
 showLogin(false);
 ModernoAppLoading.sessionReady();
 if(role==='shell'){
  window.ModernoTrialShell={
   toggleMenu(){
    const trigger=document.querySelector('#moderno-reui-shell [data-sidebar="trigger"]')
      ||document.querySelector('.sb-toggle');
    trigger?.click();
   }
  };
  go('pruebas');
  document.getElementById('toast')?.classList.remove('show','on');
  const collapse=()=>{
   if(matchMedia('(max-width:767px)').matches)return;
   const trigger=document.querySelector('#moderno-reui-shell [data-sidebar="trigger"][aria-expanded="true"]');
   trigger?.click();
  };
  requestAnimationFrame(()=>requestAnimationFrame(collapse));
  return;
 }

 // The native renderer and handlers run intact with an in-memory project.
 ModernoDesktopShell.setEnabled(false);
 ModernoPageBreadcrumbs.setEnabled(false);
 ModernoProjectWorkspace.setEnabled(false);
 routeWrite=()=>{};
 window.ModernoTrialNative={
  open(data,tab,roomId,change){
   const value=structuredClone(data);
   state.projects=[value.project];
   activeId=value.project.id;
   for(const field of fields)state[field]=value[field]||[];
   onChange=null;
   go('proyecto',activeId);
   if(tab==='ai'){go('home');lastSnapshot=JSON.stringify(snapshot());onChange=change;return;}
   if(tab==='listas'&&value.project.rooms.some(room=>room.id===roomId)){
    openRoom(activeId,roomId);
   }else if(tab==='ajustes'){
    projTab('proyecto');
    customizeModal(activeId);
   }else{
    projTab(tab);
   }
   lastSnapshot=JSON.stringify(snapshot());
   onChange=change;
  },
  leave(){
   if(document.querySelector('.overlay.open,dialog[open]')||window.ModernoProjectEdit?.active()||window.ModernoUnsavedChanges?.active())return {blocked:true};
   const focused=document.activeElement;
   if(focused instanceof HTMLElement)focused.blur();
   clearTimeout(timer);
   const next=snapshot();
   const changed=next&&JSON.stringify(next)!==lastSnapshot;
   onChange=null;
   return changed?next:null;
  }
 };
})();
