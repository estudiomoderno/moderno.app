import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {compileFunction} from 'node:vm';

const workerSource=readFileSync(new URL('../app/brand/cad/dwg-preview-worker.js',import.meta.url),'utf8');
function decoder(){
 let response;
 const worker={postMessage(message){response=message;}};
 compileFunction(workerSource,['self'])(worker);
 return data=>{
  worker.onmessage({data:{id:1,...data}});
  return response;
 };
}
const fixture=name=>Uint8Array.from(readFileSync(new URL('./fixtures/'+name,import.meta.url))).buffer;

test('DWG versions read through the published browser bundle',()=>{
 for(const [name,version] of [['plano-ficticio-2000.dwg','AC1015'],['plano-ficticio-2018.dwg','AC1032']]){
  const result=decoder()({bytes:fixture(name)});
  assert.equal(result.error,undefined);
  assert.equal(result.version,version);
  assert.deepEqual(result.pages,[{name:'Modelo',kind:'model'}]);
  assert.match(result.first.svg,/<line/);
  assert.match(result.first.svg,/<circle/);
  assert.equal(result.first.notice,'');
 }
});

test('architecture vectors preserve coordinates, graphic styles and paper layout clipping',()=>{
 const decode=decoder();
 const result=decode({bytes:fixture('plano-arquitectura-ficticio.dwg')});
 assert.equal(result.error,undefined);
 assert.deepEqual(result.pages,[{name:'Modelo',kind:'model'},{name:'Planta de presentación',kind:'layout'}]);
 assert.deepEqual(result.layers.map(layer=>layer.name),['0','Muros ficticios','Referencias ficticias','Rótulos ficticios','defpoints']);
 const {svg,width,height}=result.first;
 assert.match(svg,/viewBox="76 -1124 1248 918"/);
 assert.match(svg,/<g transform="scale\(1 -1\)"/);
 assert.match(svg,/<polygon[^>]+stroke="rgb\(12,94,187\)"[^>]+stroke-width="0\.7mm"/);
 assert.match(svg,/A 110 110/);
 assert.match(svg,/matrix\([^)]* 350 800\)/);
 assert.match(svg,/ESTANCIA FICTICIA/);
 assert.match(svg,/1200\.00/);
 assert.match(svg,/fill="rgb\(205,41,62\)"/);
 assert.match(svg,/<pattern[^>]+patternUnits="userSpaceOnUse"/);
 const hidden=decode({page:1,hidden:['Referencias ficticias']});
 assert.equal(hidden.width,width);
 assert.equal(hidden.height,height);
 assert.doesNotMatch(hidden.svg,/205,41,62|<pattern/);
 assert.match(hidden.svg,/ESTANCIA FICTICIA/);
 const blank=decode({page:1,hidden:result.layers.map(layer=>layer.name)});
 assert.match(blank.notice,/oculta por sus capas/);
 const paper=decode({page:2,hidden:[]});
 assert.match(paper.svg,/<clipPath id="dwg-viewport-1"/);
 assert.match(paper.svg,/PRESENTACION FICTICIA/);
 assert.match(paper.svg,/<polygon/);
 assert.doesNotMatch(paper.svg,/205,41,62/); // Layer frozen in this viewport only.
});

test('invalid DWG signatures, incompatible versions and truncated data have distinct errors',()=>{
 for(const [header,pattern] of [ ['%PDF-1.6',/cabecera DWG válida/],['AC9999',/AC9999 no es compatible/],['AC1032',/está incompleto/] ]){
  const bytes=new TextEncoder().encode(header).buffer;
  assert.match(decoder()({bytes}).error,pattern);
 }
});
