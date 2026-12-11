/* Presentation for the project index. Project actions use the existing handlers. */
var ModernoProjectsOverview=(()=>{
 'use strict';
 const roles=['admin','miembro','colaborador'];
 const views=['visual','list'];
 let host=null,component=null,failed=false,owner='',view='visual';
 const normalize=value=>String(value??'').trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const pool=()=>byBrand((state.projects||[]).filter(project=>!project.tpl));
 const allowed=()=>!_accessLoading&&!state.portalAnon&&Boolean(state.sessionUser)&&roles.includes(_accessRole)&&canView('proyectos')&&canView('proyecto');
 const identity=()=>JSON.stringify([fileViewIdentity(),state.brandFilter]);
 const available=()=>!failed&&allowed()&&Boolean(window.ModernoProfileComponent?.mountProjectsOverview);
 const resolveCover=source=>fileResolveForView({data:source});
 const matchText=project=>normalize([project.num,project.name,project.client].filter(Boolean).join(' '));
 const searchPool=()=>pool().filter(project=>project.status!=='Archivado'&&(!project.brand||project.brand==='both'||wsVisible(project.brand)));
 function cover(project){
  try{
   const photo=folderPhotoSources(project)[0];
   const file=photo?{data:photo,type:'image/jpeg'}:ClientPortalSite.cover(project),source=fileSrc(file);
   if(!source||!/^image\/(?:jpeg|png|webp)$/i.test(file.type||''))return null;
   const origins=[new URL(SUPABASE_URL).origin,'https://auth.moderno.app','https://cgqtylvaapwbuwqvpjtb.supabase.co'];
   const path=ModernoFiles.storagePath(source,origins);
   if(path ? path.split('/')[0]!==ESTUDIO_ID : !/^data:image\/(?:jpeg|png|webp);base64,[a-z0-9+/=\r\n]+$/i.test(source))return null;
   return {source,private:Boolean(path),...ClientPortalSite.coverPosition(file)};
  }catch{return null;}
 }
 function projectRows(projects=pool()){
  const today=ModernoProjectInsights.today();
  return sortProjects(projects).map(project=>{
   const {id,num,name,client,status}=project;
   const metrics=ModernoProjectInsights.metrics(project,today);
   const notices=projectOverdueTasks(project,today).map(({task,index})=>({index,title:task.title||'Tarea',date:task.due}));
   return {
    id,num:num||'',name:name||'Proyecto',client:client||'',status:status||'',
    href:ModernoRouter.path({view:'proyecto',project:id}),
    search:matchText(project),
    color:project.color?folderColors(project).front:null,icon:typeof project.icon==='string'?project.icon:'',cover:cover(project),notices,
    progress:metrics.total?{done:metrics.total-metrics.pending,total:metrics.total,percent:metrics.progress}:null,
    nextDue:metrics.next?.due||null,
   };
  });
 }
 function searchRows(query){
  if(!allowed())return [];
  const term=normalize(query);
  return projectRows(searchPool().filter(project=>!term||matchText(project).includes(term)));
 }
 function openSearchProject(id){
  if(!allowed())return false;
  const project=searchPool().find(item=>String(item.id)===String(id));
  if(!project)return false;
  return projectOpen(project.id);
 }
 function run(scope,action,id,index,menuScroll){
  if(scope!==identity()||!allowed()||state.view!=='proyectos')return;
  if(action==='new'){newProject();return;}
  if(action==='archive-view'){projectsArchivedToggle();return;}
  const project=pool().find(project=>project.id===id);
  if(!project)return;
  switch(action){
   case 'open': projectOpen(id);break;
   case 'task': if(projectOverdueTasks(project).some(notice=>notice.index===index))openDailyTask(id,index);break;
   case 'edit': ModernoProjectEdit.open(id,null,Number.isFinite(menuScroll)?{top:menuScroll}:undefined);break;
   case 'appearance': customizeModal(id,'appearance');break;
   case 'duplicate': duplicateProject(id);break;
   case 'archive': if(_accessRole==='admin')toggleArchive(id);break;
   case 'delete': if(_accessRole!=='colaborador')deleteProject(id);break;
  }
 }
 function cleanup(){
  component?.unmount();component=null;host=null;
 }
 function refresh(){
  const current=state.view==='proyectos'&&available()?document.getElementById('projects-overview'):null;
  if(host&&host!==current)cleanup();
  if(!current)return;
  const scope=identity();
  const key=LS_KEY+'_project_view:'+JSON.stringify([ESTUDIO_ID,state.sessionUser?.id||state.sessionUser?.mail,state.brandFilter]);
  if(owner!==scope){owner=scope;view='visual';try{
   const saved=localStorage.getItem(key);
   if(views.includes(saved))view=saved;
   else if(saved==='compact')localStorage.setItem(key,'visual');
  }catch{}}
  const recover=()=>queueMicrotask(()=>{
   if(host!==current)return;
   cleanup();failed=true;render();
  });
  try{
   if(!component){
    host=current;
    component=ModernoProfileComponent.mountProjectsOverview(host,recover);
   }
   component.update({
    scope,rows:projectRows(),query:state.projQ||'',archived:Boolean(state.showArchived),view,
    canArchive:_accessRole==='admin',canDelete:_accessRole!=='colaborador',
    onQuery:value=>{if(scope===identity())state.projQ=value;},
    onView:value=>{if(scope===identity()&&views.includes(value)){view=value;try{localStorage.setItem(key,value);}catch{}}},
    onAction:(...args)=>queueMicrotask(()=>run(scope,...args)),
    resolveCover,
   });
  }catch{recover();}
 }
 const originalRender=render;
 render=function(...args){
  const result=originalRender.apply(this,args);refresh();return result;
 };
 return {available,refresh,searchRows,openSearchProject,resolveCover};
})();
