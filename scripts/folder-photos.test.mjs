import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';
const html=readFileSync(new URL('../app/index.html',import.meta.url),'utf8');
const helpers=html.slice(html.indexOf('function folderPhotoSources('),html.indexOf('function folderCard('));
const sample='data:image/jpeg;base64,YQ==';
function context(extra={}){const c={...extra};vm.createContext(c);vm.runInContext(helpers,c);return c;}
test('folder photos accept only bounded embedded thumbnails, not external URLs or HTML',()=>{const c=context();assert.equal(c.folderPhotoSources({folderPhotos:[sample,'https://example.invalid/p.jpg','data:image/svg+xml;base64,YQ==',sample+'" onerror="x',sample+'a'.repeat(48000)]}).length,1);assert.equal(c.folderPhotoSources({}).length,0);assert.equal(c.folderPhotoSources({folderPhotos:Array(5).fill(sample)}).length,3);});
test('appearance stores filtered thumbnails without modifying original attachments or changing project status',async()=>{
 const project={id:1,name:'Ficticio',folderPhotos:[],files:[{data:'storage://archivos/test/original.jpg'}],status:'En progreso'};
 let pending,commits=0;
 const c=context({state:{projects:[project]},fileViewIdentity:()=> 'ficticio',_accessRole:'admin',_accessLoading:false,
  canView:()=>true,byBrand:list=>list,visibleWsOrder:()=>[],ModernoNewProject:{mount:(_,props)=>{pending=props;}},
  folderPhotoThumbnail(){},persistEditorCopy:async()=>{commits++;},cloudDirty(){},projectChangeStart(){},projectChangeEnd(){},closeModal(){},render(){},toast(){}});
 vm.runInContext(readFileSync(new URL('../app/project-management.js',import.meta.url),'utf8'),c);c.ModernoProjectManagement.open(1,'appearance');
 await pending.onSave({color:'#abcdef',folderPhotos:[sample,'https://example.invalid/original.jpg']});
 assert.equal(project.color,'#ABCDEF');assert.equal(project.folderPhotos.length,1);assert.equal(project.folderPhotos[0],sample);
 assert.equal(project.files[0].data,'storage://archivos/test/original.jpg');assert.equal(project.status,'En progreso');assert.equal(commits,1);
});
test('chosen folder colors override neutral defaults and choose readable text',()=>{const code=html.slice(html.indexOf('function folderColors('),html.indexOf('const state ='));const c={PALETTE:{},darken:()=> '#333333'};vm.createContext(c);vm.runInContext(code,c);assert.equal(c.folderColors({}).front,'#eeeeee');assert.equal(c.folderColors({color:'#000000'}).ink,'#ffffff');assert.equal(c.folderColors({color:'#D3DDC8'}).front,'#D3DDC8');assert.equal(c.folderColors({color:'#ffffff'}).ink,'#242424');assert.equal(c.folderColors({color:'#bad'}).front,'#eeeeee');});
