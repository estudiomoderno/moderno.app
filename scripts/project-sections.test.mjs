import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';

const ui=fs.readFileSync(new URL('../app/project-ui.js',import.meta.url),'utf8');
const documents=fs.readFileSync(new URL('../app/project-documents.js',import.meta.url),'utf8');
function fixture(){
 const project={id:1,notes:'Keep',files:[{id:'f1',name:'Contract.pdf',data:'private-original'}],events:[{id:'other',cat:'other',txt:'Keep'}],tasks:[]};
 const view={};
 const photoFile=()=>new File(['fictitious'],'Photo.jpg',{type:'image/jpeg'});
 const fixturePath='storage://archivos/00000000-0000-0000-0000-000000000001/fake.jpg';
 const c=vm.createContext({state:{projects:[project],sessionUser:{id:'fictional',name:'Ficticia'}},_accessRole:'colaborador',_accessLoading:false,
  byBrand:items=>items,canView:()=>true,teamMembers:()=>[],File,Date,URL,crypto:webcrypto,queueMicrotask,
  ModernoProjectInsights:{today:()=> '2026-10-22',validDate:s=>s==='2026-10-22'},
  ModernoDaily:{escape:s=>String(s??'').replaceAll('<','&lt;').replaceAll('>','&gt;')},
  ModernoProfileComponent:{mountProjectStudio:()=>({update:props=>{view.editor=props;},unmount:()=>{view.editor=null;}})},
  ModernoProjectTaskDetail:{prepareFiles:async files=>({files:files.map(file=>({name:file.name,type:file.type,data:fixturePath})),discard:async()=>{view.discarded=true;}})},
  ModernoProjectStudio:{
   openDiaryDraftTask:async (project,draft)=>{view.taskDraft=draft;},
   placeDiaryDraftTask:(project,after)=>{view.placement=after;return true;},
  },
  ModernoUnsavedChanges:{show:actions=>{view.unsaved=actions;return true;}},
  document:{createElement:()=>({dataset:{},remove(){}}),body:{append(){}},addEventListener(){}},
  structuredClone,fileViewIdentity:()=> 'fictional-study|fictional',persistEditorCopy:async()=>{},cloudDirty:()=>{},projectChangeStart:()=>{},projectChangeEnd:()=>{},
  persistSoon:()=>{},render:()=>{},toast:()=>{},closeModal:()=>{},modal:()=>{},fileSrc:file=>file?.data||file?.url,sb:{},ico:()=>'',fileImageAttrs:()=> 'src="fake"',
 });
 vm.runInContext(ui+'\n'+documents,c);
 return {c,project,view,photoFile,fixturePath};
}
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function addPhoto(view,file){view.editor.onPhotos([{id:'fictional-photo',file}]);}

test('categories separate formats, preserve legacy files and original file indices without mutation',()=>{
 const {c}=fixture(),p={files:['Legacy.pdf',{name:'Contract.pdf',type:'application/pdf'},{name:'Plan.png',cat:'plano',type:'image/png'},{name:'Plan.dwg',cat:'plano'}]},before=JSON.stringify(p);
 assert.deepEqual(Array.from(c.ModernoProjectDocuments.plans(p),x=>x.index),[2,3]);assert.equal(c.ModernoProjectDocuments.category(p.files[1]),'archivos');assert.equal(JSON.stringify(p),before);
 const upload=c.ModernoProjectDocuments.uploadCard({id:1},'planos');assert.match(upload,/data-section="planos"/);assert.match(upload,/this.dataset.section/);assert.match(upload,/this.closest\('\[data-project\]'\).dataset.section/);
});
test('moving categories retains original file content, ids, signatures and source positions',()=>{
 const {c,project}=fixture();const first={...project.files[0],signed:{by:'Ficticia'},cli:false};project.files[0]=first;
 c.projectFileMove(1,0);assert.deepEqual(JSON.parse(JSON.stringify(project.files[0])),{...first,cat:'plano'});c.projectFileMove(1,0);assert.deepEqual(JSON.parse(JSON.stringify(project.files[0])),{...first,cat:'documento'});
 const before=JSON.stringify(project);c._accessRole='gestoria';c.projectFileMove(1,0);assert.equal(JSON.stringify(project),before);
});
test('diary create/edit retains unrelated events, notes, author and uploaded references after serialization',async()=>{
 const {c,project,view,photoFile}=fixture();
 c.projectDiaryOpen(1);
 assert.match(view.editor.initial.time,/^\d\d:\d\d$/);
 view.editor.onChange({notes:'Visit <script>text</script>',time:'12:52',attendees:['Contacto ficticio','Visita externa ficticia']});
 addPhoto(view,photoFile());
 assert.equal(await view.editor.onSave(),true);
 const entry=project.events[1];assert.equal(entry.cat,'diario-obra');assert.equal(entry.files.length,1);assert.match(entry.files[0].data,/^storage:\/\//);assert.equal(project.notes,'Keep');assert.equal(project.events[0].txt,'Keep');assert.doesNotMatch(c.projectDiaryHtml(project),/<script>/);
 assert.equal(entry.start,'12:52');assert.equal(entry.assignees.length,2);
 c.state.projects=JSON.parse(JSON.stringify(c.state.projects));c.projectDiaryOpen(1,entry.id);view.editor.onChange({notes:'Edited'});assert.equal(await view.editor.onSave(),true);
 const saved=c.state.projects[0].events[1];assert.equal(saved.id,entry.id);assert.equal(saved.createdBy,entry.createdBy);assert.equal(saved.files[0].data,entry.files[0].data);assert.equal(saved.txt,'Edited');
});
test('cloud photo and local save failures leave both project collections unchanged and keep the draft',async()=>{
 const {c,project,view,photoFile,fixturePath}=fixture();const before=JSON.stringify(project);
 c.projectDiaryOpen(1);addPhoto(view,photoFile());view.editor.onChange({notes:'Draft'});
 c.ModernoProjectTaskDetail.prepareFiles=async()=>{throw Error('No se pudo subir la foto.');};
 assert.equal(await view.editor.onSave(),false);assert.equal(JSON.stringify(project),before);assert.match(view.editor.error,/No se pudo subir/);
 c.ModernoProjectTaskDetail.prepareFiles=async()=>({files:[{name:'Photo.jpg',type:'image/jpeg',data:fixturePath}],discard:async()=>{view.discarded=true;}});
 c.persistEditorCopy=async()=>{throw Error('Copia local inaccesible');};
 assert.equal(await view.editor.onSave(),false);assert.equal(JSON.stringify(project),before);assert.equal(view.discarded,true);assert.equal(view.editor.initial.notes,'Draft');
 assert.equal(view.editor.busy,false);assert.match(view.editor.error,/Copia local/);
});
test('diary attachment references resolve only against the original project and internal visits',()=>{
 const {c,project}=fixture();
 const photo={id:'photo',name:'Photo.jpg',data:'storage://archivos/ficticio.jpg'},visit={id:'visit',cat:'diario-obra',files:[photo]};
 project.events.push(visit);
 const ref=c.projectDiaryPhotoRef(visit,photo,0);
 project.tasks=[{id:1,files:[{src:ref}]}];
 assert.equal(c.projectDiaryTaskLinks(project).get(ref),project.tasks[0]);
 assert.equal(c.projectDiaryAttachment(project,ref).file,photo);
 assert.equal(c.projectDiaryAttachment({id:2,events:[]},ref),null);
 assert.equal(c.projectDiaryAttachment(project,'diario-obra:%ZZ/id%3Aphoto'),null);
 c._accessRole='gestoria';assert.equal(c.projectDiaryAttachment(project,ref),null);
});
test('session change during photo upload and concurrent edits cannot replace another visit',async()=>{
 const {c,project,view,photoFile}=fixture();c.projectDiaryOpen(1);const before=JSON.stringify(project);addPhoto(view,photoFile());
 c.ModernoProjectTaskDetail.prepareFiles=async()=>{c.fileViewIdentity=()=> 'other-study';return {files:[],discard:async()=>{}};};
 assert.equal(await view.editor.onSave(),false);assert.equal(JSON.stringify(project),before);
 const second=fixture();
 second.project.events.push({id:'visit',cat:'diario-obra',txt:'Old',files:[]});second.c.projectDiaryOpen(1,'visit');second.project.events[1].txt='Colleague edit';
 assert.equal(await second.view.editor.onSave(),false);assert.equal(second.project.events[1].txt,'Colleague edit');assert.match(second.view.editor.error,/Otra persona/);
});
test('staged incidents and tasks return to the same draft and only persist when the visit saves',async()=>{
 const {c,project,view,photoFile}=fixture();
 c.projectDiaryOpen(1);view.editor.onChange({notes:'Mantener el borrador'});addPhoto(view,photoFile());
 view.editor.onCreateTask('incidencia','fictional-photo');await tick();
 const first=view.taskDraft;
 assert.equal(first.type,'Incidencia');assert.match(first.photo.src,/^diario-obra:/);
 await first.onSave({...first.task,title:'Filtración',files:[{src:first.photo.src,name:first.photo.name,type:first.photo.type}]},{locate:true});
 first.onClose();assert.equal(project.tasks.length,0);assert.equal(project.events.length,1);
 const location={page:2,x:.4,y:.3};view.placement(location);
 assert.equal(view.editor.initial.notes,'Mantener el borrador');assert.equal(view.editor.tasks[0].located,true);
 view.editor.onCreateTask('tarea');await tick();
 const other=view.taskDraft;assert.equal(other.photo,null);
 await other.onSave({...other.task,title:'Comprobar el hueco'},{locate:true});other.onClose();view.placement(null);
 assert.equal(view.editor.tasks[1].located,false);assert.equal(project.tasks.length,0);
 assert.equal(await view.editor.onSave(),true);
 assert.equal(project.tasks.length,2);assert.equal(project.tasks[0].type,'Incidencia');assert.deepEqual(JSON.parse(JSON.stringify(project.tasks[0].planLocation)),location);
 assert.equal(c.projectDiaryAttachment(project,project.tasks[0].files[0].src).file,project.events[1].files[0]);
 assert.equal(c.projectDiaryVisitTasks(project,project.events[1]).length,2);
});
test('removing a legacy visit photo retains referenced files and task links without duplicating uploads',async()=>{
 const {c,project,view}=fixture();
 const first={name:'Quitar.jpg',data:'storage://archivos/fake-removed.jpg'},second={name:'Conservar.jpg',data:'storage://archivos/fake-kept.jpg'};
 const visit={id:'visit',cat:'diario-obra',date:'2026-10-22',files:[first,second]};project.events.push(visit);
 project.tasks=[{id:1,files:[{src:c.projectDiaryPhotoRef(visit,first,0)}]},{id:2,files:[{src:c.projectDiaryPhotoRef(visit,second,1)}]}];
 c.projectDiaryOpen(1,'visit');view.editor.onPhotos([view.editor.photos[1]]);
 c.ModernoProjectTaskDetail.prepareFiles=async()=>{throw Error('Unexpected duplicate upload');};
 assert.equal(await view.editor.onSave(),true);
 const entry=project.events[1];assert.equal(entry.files.length,1);
 assert.equal(project.tasks[0].files[0].data,first.data);assert.equal(c.projectDiaryAttachment(project,project.tasks[1].files[0].src).file,entry.files[0]);
 assert.equal(c.projectDiaryVisitTasks(project,entry).length,2);
});
test('discarding the visit abandons staged tasks and photos before any upload',async()=>{
 const {c,project,view,photoFile}=fixture(),before=JSON.stringify(project);
 let uploads=0;c.ModernoProjectTaskDetail.prepareFiles=async()=>{uploads++;throw Error('Unexpected upload');};
 c.projectDiaryOpen(1);addPhoto(view,photoFile());view.editor.onCreateTask('tarea','fictional-photo');await tick();
 const child=view.taskDraft;
 await child.onSave({...child.task,title:'Tarea que se descarta'},{locate:false});child.onClose();
 view.editor.onClose();await tick();
 assert.equal(view.unsaved.valid(),true);
 view.unsaved.leave();
 assert.equal(view.editor,null);
 assert.equal(JSON.stringify(project),before);
 assert.equal(uploads,0);
});
