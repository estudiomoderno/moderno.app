import model from '../app/new-project.js';
import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
const html=fs.readFileSync(new URL('../app/index.html',import.meta.url),'utf8');
const editor=fs.readFileSync(new URL('../app/project-ui.js',import.meta.url),'utf8').split('var ModernoProjectEdit=')[1].split('/* Task phases')[0];
const management=fs.readFileSync(new URL('../app/project-management.js',import.meta.url),'utf8');
function fixture(){
 const p={id:1,name:'Proyecto ficticio',client:null,status:'En progreso',addr:'Dirección original',cp:'00123',rooms:[{id:4}],color:'#123456',placeId:'old-reference'};
 let persisted=0;const c={_accessLoading:false,_accessRole:'admin',byBrand:list=>list,canView:()=>true,fileViewIdentity:()=> 'ficticio',window:{ModernoPlaces:{canPersistLocation:()=>false}},ModernoNewProject:{...model,clientNames:()=>[],mount:()=>true},folderPhotoSources:()=>[],state:{projects:[p]},projectChangeStart:()=>null,projectChangeEnd(){},persistEditorCopy:async()=>{persisted++;},cloudDirty(){}};
 vm.createContext(c);vm.runInContext(management+';var ModernoProjectEdit='+editor,c);c.ModernoProjectEdit.open(1);
 return {c,p,edit:c.ModernoProjectEdit,persisted:()=>persisted};
}
test('address-only edit uses the persisted metadata transaction and preserves unrelated data',async()=>{
 const f=fixture();f.edit.change('street','Dirección nueva, Portal B');await f.edit.save();
 assert.equal(f.p.addr,'Dirección nueva, Portal B, 00123');assert.equal(f.persisted(),1);assert.equal(Object.hasOwn(f.p,'placeId'),false);
 assert.equal(f.p.color,'#123456');assert.deepEqual(f.p.rooms,[{id:4}]);
});
test('unchanged address preserves its reference and invalid client prevents all changes',async()=>{
 const f=fixture();f.edit.change('name','Otro nombre');f.edit.change('client','Inexistente');
 await assert.rejects(f.edit.save(),/Selecciona un cliente/);assert.equal(f.p.name,'Proyecto ficticio');assert.equal(f.persisted(),0);
 f.edit.change('client','');await f.edit.save();assert.equal(f.p.name,'Otro nombre');assert.equal(f.p.placeId,'old-reference');
});
test('create/edit address adapter recovers canonical fields including manual unit and leading postal zero',async()=>{
 const fields={street:'Calle ficticia',number:'12B',address2:'Portal B, 2.º A',city:'Ciudad',province:'Provincia',cp:'00123',country:'España'};
 const project={addr:model.formatAddress(fields),city:fields.city,cp:fields.cp,country:fields.country};
 assert.deepEqual(model.addressFields(project),{...fields,placeId:''});
 const f=fixture();for(const [key,value] of Object.entries({...fields,placeId:'fake-only'}))f.edit.change(key,value);await f.edit.save();
 assert.equal(f.p.addr,project.addr);assert.equal(f.p.city,'Ciudad');assert.equal(f.p.cp,'00123');assert.equal(f.p.country,'España');assert.equal(f.persisted(),1);assert.equal('placeId' in f.p,false);
 assert.deepEqual(model.addressFields(f.p),{...fields,placeId:''});
});
test('unrecognised historical addresses stay whole on a metadata-only save',async()=>{
 const f=fixture();assert.equal(model.addressFields(f.p).street,f.p.addr);f.edit.change('name','Cambio de nombre');await f.edit.save();assert.equal(f.p.addr,'Dirección original');assert.equal(f.p.cp,'00123');
});
test('a city with the same name as its province stays in the correct fields',()=>{const fields={street:'Avenida ficticia',number:'',address2:'',city:'Córdoba',province:'Córdoba',cp:'14010',country:'España'};assert.deepEqual(model.addressFields({addr:model.formatAddress(fields),city:fields.city,cp:fields.cp,country:fields.country}),{...fields,placeId:''});});
