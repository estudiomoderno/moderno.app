import fs from 'node:fs';import vm from 'node:vm';import test from 'node:test';import assert from 'node:assert/strict';
const html=fs.readFileSync(new URL('../app/index.html',import.meta.url),'utf8');
test('collaborator can delete a product through the same guarded editItems operation',()=>{
 const p={rooms:[]},r={sections:[{items:[{id:'fixture',name:'Ficticio'}]}]};let edits=0,renders=0;
 const context={_accessRole:'colaborador',getRoom:()=>({p,r}),ModernoSpec:{editItems:(project,room,si,ii,op)=>{assert.equal(project,p);assert.equal(room,r);assert.equal(op,'remove');edits++;}},render:()=>renders++,toast:message=>assert.fail(message)};
 vm.createContext(context);vm.runInContext(html.slice(html.indexOf('function delItem('),html.indexOf('function itemModal(')),context);
 assert.equal(context.delItem(0,0),true);assert.equal(edits,1);assert.equal(renders,1);
});
test('collaborators cannot open project deletion, archiving or permanent removal',()=>{
 const state={projects:[{id:1,status:'En progreso'},{id:2,status:'Archivado',num:'PR-2'}],trash:[]};
 const context={_accessRole:'colaborador',_accessLoading:false,state,canView:()=>true,byBrand:list=>list,ModernoNewProject:{mount:()=>assert.fail('confirmation must not open')}};
 vm.createContext(context);
 vm.runInContext(fs.readFileSync(new URL('../app/project-management.js',import.meta.url),'utf8'),context);
 const before=JSON.stringify(state);
 for(const [id,mode] of [[1,'delete'],[1,'archive'],[2,'purge']])context.ModernoProjectManagement.open(id,mode);
 assert.equal(JSON.stringify(state),before);
});
