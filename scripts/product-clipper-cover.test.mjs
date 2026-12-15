import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createHandler} from '../supabase/functions/product-clipper/core.mjs';
import {coverPath} from '../supabase/functions/product-clipper/cover.mjs';
import {saveCaptureCover} from '../supabase/functions/product-clipper/storage.mjs';

const user='11111111-1111-4111-8111-111111111111',study='22222222-2222-4222-8222-222222222222';
const id='33333333-3333-4333-8333-333333333333',otherId='44444444-4444-4444-8444-444444444444';
const image='55555555-5555-4555-8555-555555555555',otherImage='66666666-6666-4666-8666-666666666666';
const scope={id,actor:user,estudio_id:study,destino:{captureMode:'cover-only',kind:'biblioteca',brand:'cm'}};
const row={...scope,estado:'listo',captura:{mode:'cover-only',url:'https://shop.example.com/item',images:[
 {id:image,url:'https://shop.example.com/front.webp'},{id:otherImage,url:'https://shop.example.com/side.webp'}
]}};
const revision={confirmed:true,name:'Mesa',category:'Mobiliario',unit:'ud',primaryImage:otherImage};
const bytes=await fs.readFile(new URL('../app/brand/illustrations/nuevo-producto.webp',import.meta.url));
const path=coverPath(study,id);
function fixture(overrides={}){
 const fetched=[],calls=[];
 const request=body=>createHandler({
  authenticate:async()=>({id:user}),read:async(actor,id)=>id===row.id?row:null,
  reserveCover:async(actor,id,revision)=>{calls.push(['reserve',revision.primaryImage]);return {status:'reserved',token:'lease'};},
  stageCover:async(actor,id,token,file)=>{calls.push(['stage',token,file]);},
  releaseCover:async(actor,id,token)=>{calls.push(['release',token]);},
  fetchPage:async(url)=>{fetched.push(url);return {bytes,headers:{'content-type':'image/webp'}};},
  saveCover:async(path,{load})=>{const file=await load();calls.push(['save',path]);return {storagePath:path,data:'storage://archivos/'+path,contentType:file.contentType};},
  removeCover:async(path)=>{calls.push(['remove',path]);},
  absorb:async(actor,id)=>{calls.push(['product',id]);return {status:'absorbed',itemId:'same-id'};},
  cancel:async()=>({status:'cancelled',studyId:study,cleanup:false}),...overrides,
 })(new Request('https://api.example.com',{method:'POST',headers:{Authorization:'Bearer fixture-token-1234567890'},body:JSON.stringify(body)}));
 return {request,fetched,calls};
}

test('only the explicitly selected image is fetched and saved to the fixed private path',async()=>{
 const f=fixture(),response=await f.request({action:'confirm',id,revision});
 assert.equal(response.status,200);assert.deepEqual(await response.json(),{status:'absorbed',itemId:'same-id'});
 assert.deepEqual(f.fetched,['https://shop.example.com/side.webp']);
 assert.deepEqual(f.calls,[['reserve',otherImage],['save',path],['stage','lease',{storagePath:path,data:'storage://archivos/'+path,contentType:'image/webp'}],['product',id]]);
});
test('foreign capture and image identifiers never reach privileged Storage',async()=>{
 const f=fixture();
 assert.equal((await f.request({action:'confirm',id:otherId,revision})).status,400);
 assert.equal((await f.request({action:'confirm',id,revision:{...revision,primaryImage:otherId}})).status,422);
 assert.deepEqual(f.fetched,[]);assert.deepEqual(f.calls,[]);
});
test('an unavailable image releases its claim and a subsequent confirmation can omit it',async()=>{
 const f=fixture({fetchPage:async()=>{throw Error('shop unavailable');}});
 const failed=await f.request({action:'confirm',id,revision});
 assert.equal(failed.status,422);assert.equal((await failed.json()).code,'cover_unavailable');
 assert.deepEqual(f.calls,[['reserve',otherImage],['release','lease']]);
 const confirmed=await f.request({action:'confirm',id,revision:{...revision,primaryImage:null}});
 assert.equal(confirmed.status,200);
 assert.deepEqual(f.calls.slice(2),[['reserve',null],['stage','lease',null],['product',id]]);
});
test('confirming a finished capture is idempotent and cancellation never removes its saved file',async()=>{
 const f=fixture({read:async()=>({...row,estado:'absorbido',item_id:'same-id'}),
  cancel:async()=>({status:'already_absorbed',itemId:'same-id'})});
 for(const action of ['confirm','cancel'])assert.deepEqual(await (await f.request({action,id,revision})).json(),{status:'already_absorbed',itemId:'same-id'});
 assert.deepEqual(f.fetched,[]);assert.deepEqual(f.calls,[]);
});
test('cancellation of a preview creates no objects and cancellation of an unsaved attempt removes only its fixed path',async()=>{
 const f=fixture();
 assert.deepEqual(await (await f.request({action:'cancel',id})).json(),{status:'cancelled'});assert.deepEqual(f.calls,[]);
 const dirty=fixture({cancel:async()=>({status:'cancelled',studyId:study,cleanup:true})});
 assert.deepEqual(await (await dirty.request({action:'cancel',id})).json(),{status:'cancelled'});
 assert.deepEqual(dirty.calls,[['remove',path]]);
});
test('a lost upload acknowledgement uses the same bytes and never writes an additional object',async()=>{
 const objects=new Map();
 let uploads=0;
 const server={storage:{from:()=>({
  upload:async(path,bytes,options)=>{uploads++;objects.set(path,new Blob([bytes],{type:options.contentType}));return {error:Error('connection lost')};},
  download:async(path)=>({data:objects.get(path)})
 })}};
 const load=async()=>({bytes,contentType:'image/webp'});
 await assert.rejects(saveCaptureCover({server,path,reuse:false,load}),{uncertainStorage:true});
 const retried=await saveCaptureCover({server,path,reuse:true,load:()=>assert.fail('retry must not fetch again')});
 assert.deepEqual(retried,{storagePath:path,data:'storage://archivos/'+path,contentType:'image/webp'});
 assert.equal(uploads,1);assert.equal(objects.size,1);
});
