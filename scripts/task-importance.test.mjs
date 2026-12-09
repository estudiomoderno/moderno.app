import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source=readFileSync(new URL('../app/project-task-detail.js',import.meta.url),'utf8');
async function open(role='admin',write=async()=>{},bucket=null){
 const original={id:7,title:'Tarea ficticia',col:'pend',due:'2026-09-13',type:'Diseño',amount:80,acc:false,
  files:[{id:4,name:'Plano ficticio'}],comments:[{cid:'1',txt:'Conservar'}],deps:[],subs:[{txt:'Subtarea',done:false}],assignees:['Ana']};
 const project={id:1,tasks:[structuredClone(original),{id:8,title:'Trabajo dependiente',deps:[7]}],events:[
  {id:'visit',cat:'diario-obra',items:[{id:7},{id:8}],files:[{id:'photo',name:'Foto de la obra'}]},
 ]};
 let props;
 let sequence=0;
 const c=vm.createContext({state:{projects:[project],entries:[],users:[]},_accessRole:role,crypto:{randomUUID:()=> 'ficticio-'+(++sequence)},
  sb:bucket?{storage:{from(name){assert.equal(name,'archivos');return bucket;}}}:null,ESTUDIO_ID:'estudio-ficticio',hoyEs:()=> '09/12/2026',
  document:{createElement:()=>({dataset:{},remove(){}}),body:{append(){}}},
  KCOLS:[['pend']],ModernoDaily:{due:date=>({date:date||''})},
  ModernoSync:{canonical:value=>JSON.stringify(value)},
  ModernoProfileComponent:{mountProjectStudio:()=>({update:next=>{props=next;},unmount(){}})},
  taskAssignees:task=>task?.assignees||[],taskSetAssignees:(task,names)=>{task.assignees=names;},
  teamMembers:()=>[],APP_LOCALE:()=> 'es-ES',fileViewIdentity:()=> 'studio-ficticio',
  tkFileObj:file=>file,fileSrc:file=>file?.url||null,tkMergeComments:(a,b)=>a||b,
  canView:()=>role==='admin',taskReleaseCheck(){},taskBlocked:()=>false,depWouldCycle:()=>false,
  projectChangeStart(){},projectChangeEnd(){},persistEditorCopy:write,cloudDirty(){},render(){},toast(){}});
 vm.runInContext(source,c);
 const service=vm.runInContext('ModernoProjectTaskDetail',c);
 await service.open(project,7,{getProject:()=>project,section:()=> 'tareas',canLocate:false});
 return {original,props,project,service};
}
const json=value=>JSON.parse(JSON.stringify(value));

test('Sheet 9 sets and clears importance while preserving task attachments and content',async()=>{
 for(const flag of [true,false]){
  const {original,props,project}=await open();
  await props.onSave({priority:flag?'important':'normal'},false,false,[]);
  const result=project.tasks[0];
  assert.equal(result.important,flag);
  for(const key of ['id','title','col','due','type','files','comments','subs','deps','amount'])assert.deepEqual(json(result[key]),original[key],key);
 }
});

test('the collaborator edit does not write private accounting fields',async()=>{
 const {props,project}=await open('colaborador');
 await props.onSave({priority:'important'},false,false,[]);
 const result=project.tasks[0];
 assert.equal(result.important,true);assert.ok(!('amount' in result));assert.ok(!('acc' in result));assert.equal(result.files[0].id,4);
});

test('deleting a task drops its dependency and visit links while preserving the original photo',async()=>{
 const {props,project}=await open();
 await props.onDelete();
 assert.deepEqual(json(project.tasks),[{id:8,title:'Trabajo dependiente',deps:[]}]);
 assert.deepEqual(json(project.events[0].items),[{id:8}]);
 assert.deepEqual(json(project.events[0].files),[{id:'photo',name:'Foto de la obra'}]);
});

test('storage of a failed deletion restores all links',async()=>{
 const {props,project}=await open('admin',async()=>{throw Error('Fallo ficticio');});
 await assert.rejects(props.onDelete(),/Fallo ficticio/);
 assert.equal(project.tasks[0].id,7);
 assert.deepEqual(project.tasks[1].deps,[7]);
 assert.deepEqual(project.events[0].items,[{id:7},{id:8}]);
});

const fakeFile=(name,text)=>({name,type:'text/plain',size:text.length,arrayBuffer:async()=>new TextEncoder().encode(text).buffer});
function fixtureBucket(fail){
 const objects=new Map(),removed=[];
 const bucket={
  async upload(path,file){
   objects.set(path,new TextDecoder().decode(await file.arrayBuffer()));
   return {error:file.name===fail?{statusCode:500}:null};
  },
  getPublicUrl:path=>({data:{publicUrl:'https://fixture.invalid/storage/v1/object/public/archivos/'+path}}),
  async remove(paths){for(const path of paths){objects.delete(path);removed.push(path);}return {error:null};},
 };
 return {bucket,objects,removed};
}
test('a failed private upload rolls back the reserved paths, including a partial upload',async()=>{
 const {bucket,objects,removed}=fixtureBucket('Fallo.txt');
 const {service}=await open('admin',async()=>{},bucket);
 await assert.rejects(service.prepareFiles([fakeFile('Correcto.txt','sí'),fakeFile('Fallo.txt','x')],()=>true),/No se pudo subir/);
 assert.deepEqual(removed,['estudio-ficticio/ficticio-1.txt','estudio-ficticio/ficticio-2.txt']);
 assert.equal(objects.size,0);
});
test('private task files reuse storage references and cleanup preserves committed files',async()=>{
 const {bucket,objects,removed}=fixtureBucket();
 const {service,project}=await open('colaborador',async()=>{},bucket);
 const file=fakeFile('Ejemplo.txt','Ensayo');
 const prepared=await service.prepareFiles([file],()=>true);
 assert.equal(prepared.files[0].name,'Ejemplo.txt');
 assert.equal(Object.hasOwn(prepared.files[0],'size'),false);
 assert.equal(objects.get('estudio-ficticio/ficticio-1.txt'),'Ensayo');
 project.tasks[0].files.push(prepared.files[0]);
 await prepared.discard();
 assert.equal(removed.length,0);
});
