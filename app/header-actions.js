// Contextual header controls. Team presence still serves the workspace and shared cursors.
var ModernoHeaderActions=(()=>{
 'use strict';
 let enabled=true,host=null,standalone=null,observer=null,projectActions=null,secretaryControl=null;
 const $=selector=>document.querySelector(selector);
 const allowed=()=>enabled&&!_accessLoading&&['admin','colaborador','miembro'].includes(_accessRole)&&!!state.sessionUser&&!['portalcli','portalobra'].includes(state.view)&&!document.body.classList.contains('portalmode')&&$('#loginScreen')?.style.display!=='grid';

 function projectTools(){
  projectActions?.remove();projectActions=null;document.body.classList.remove('has-project-header-actions');
  if(state.view!=='proyectos'||!host?.isConnected||host===standalone)return;
  const source=$('#view .projects-primary-actions');
  if(!source)return;
  projectActions=document.createElement('div');projectActions.className='ha-project-actions';
  projectActions.setAttribute('aria-label','Acciones de proyectos');
  for(const selector of ['.projects-new','.projects-archive']){
   const button=source.querySelector(selector);
   if(button)projectActions.append(button.cloneNode(true));
  }
  host.prepend(projectActions);
  document.body.classList.add('has-project-header-actions');
 }
 function measure(){
  const active=!!host?.childElementCount;
  document.body.classList.toggle('has-header-actions',active);
  if(active)document.body.style.setProperty('--header-actions-width',Math.ceil(host.getBoundingClientRect().width)+'px');
  else document.body.style.removeProperty('--header-actions-width');
 }
 function clear(){
  observer?.disconnect();observer=null;
  projectActions?.remove();projectActions=null;
  secretaryControl?.remove();
  standalone?.remove();standalone=null;host=null;
  document.body.classList.remove('has-project-header-actions');measure();
 }
 function refresh(){
  if(!allowed()){clear();return;}
  const desktop=$('#desktop-header .desktop-actions');
  if(!desktop&&!secretaryControl){clear();return;}
  const target=desktop||standalone;
  if(!target?.isConnected||host!==target){
   clear();
   if(desktop)host=desktop;
   else{
    standalone=document.createElement('div');standalone.id='app-header-actions';standalone.className='ha-standalone desktop-actions';
    document.body.append(standalone);host=standalone;
   }
   observer=new ResizeObserver(measure);observer.observe(host);
  }
  if(secretaryControl&&secretaryControl.parentElement!==host)host.append(secretaryControl);
  projectTools();measure();
 }
 function setSecretaryControl(control){
  if(secretaryControl===control)return;
  secretaryControl?.remove();secretaryControl=control;
  refresh();
 }
 window.addEventListener('resize',refresh);
 // DesktopShell can replace its header after the window resize event.
 new MutationObserver(records=>{
  if(records.some(record=>[...record.addedNodes,...record.removedNodes].some(node=>node.id==='desktop-header')))refresh();
 }).observe(document.body,{childList:true});
 const originalRender=render;render=function(){const result=originalRender.apply(this,arguments);refresh();return result;};
 refresh();
 setTimeout(()=>presenceTrack(),0);
 return {refresh,setSecretaryControl,isEnabled:()=>enabled,setEnabled(value){enabled=value===true;if(!enabled&&typeof teamPresence!=='undefined')teamPresence?.stop();refresh();presenceTrack();}};
})();
