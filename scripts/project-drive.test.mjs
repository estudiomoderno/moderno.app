import {test} from 'node:test';
import assert from 'node:assert/strict';
import drive from '../app/project-drive.js';

const folder='folder-237a4fe5-7dbd-43e9-92d2-b8cc36d54d04';
function fixture(finance=true){
  const photo={id:'photo',name:'Visita.jpg',data:'data:image/png;base64,cGhvdG8='};
  const link='diario-obra:visita/id:photo';
  const p={id:81,folder:'moderno-drive/1\n'+JSON.stringify({folders:[{id:folder,name:'Obra',parent:'my-drive'}]}),
    files:[
      {id:'plan',name:'Plano.pdf',cat:'plano',data:'data:application/pdf;base64,cGxhbg=='},
      {id:'link',name:'Copia antigua.pdf',docKind:'factura',docRef:'F-01'},
      {id:'manual',name:'Acta.txt',type:'text/plain',body:'Acta',folder},
    ],tasks:[{id:'task',files:[{src:link},{id:'drawing',name:'Croquis.png',data:'data:image/png;base64,YQ=='}]}]};
  const sources={finance,
    invoices:[{ref:'F-01',projectId:81,client:'Ficticio'},{ref:'F-02',projectId:82}],
    quotes:[{ref:'PS-1',projectId:'81'}],entries:[{id:6,kind:'out',file:{name:'Gasto.jpg',data:'data:image/png;base64,ZW50cnk='}}],
    documents:[{id:'contract',name:'Contrato ficticio',generator:{projectId:81},body:'Texto'}],
    visits:[{id:'visita',files:[photo]}],visible:()=>true,photoRef:()=>link,taskFile:file=>file.src===link?photo:file};
  return {p,sources};
}

test('the project explorer references uploads, reports, finance and office documents with no source mutation',()=>{
  const {p,sources}=fixture(),before=JSON.stringify([p,sources]);
  const records=drive.catalogue(p,sources);
  assert.deepEqual([...records.values()].map(item=>item.file.name).sort(),
    ['Acta.txt','Contrato ficticio','Croquis.png','F-01 — Ficticio.pdf','Gasto.jpg','PS-1.pdf','Plano.pdf','Visita.jpg'].sort());
  assert.deepEqual([...records.get('visit:visita:photo').groups],['diario','tareas']);
  assert.equal(records.get('files:plan').manual,undefined);
  assert.equal(records.get('files:manual').manual,true);
  const items=drive.tree(p,records,sources);
  assert.equal(items.find(item=>item.id===folder).children[0].id,'files:manual');
  assert.equal(items.find(item=>item.id==='category:diario').children[0].id,items.find(item=>item.id==='category:tareas').children[0].id);
  assert.equal(JSON.stringify([p,sources]),before);
  sources.entries[0].file.name='Gasto renovado.jpg';
  assert.equal(drive.catalogue(p,sources).get('entry:6').file.name,'Gasto renovado.jpg');
});
test('a project file link cannot reintroduce a finance record or category for a collaborator',()=>{
  const {p,sources}=fixture(false);
  p.files.push({id:'stale',docRef:'F-99',name:'Factura privada.pdf'});
  const records=drive.catalogue(p,sources);
  const nodes=drive.tree(p,records,sources);
  assert.ok([...records.values()].every(item=>item.type!=='finance'&&item.origin!=='entry'));
  assert.ok(nodes.every(item=>!['category:presupuestos','category:facturas','category:gastos'].includes(item.id)));
  assert.ok(!JSON.stringify(nodes).includes('Factura privada'));
  assert.ok(nodes.find(item=>item.id==='category:planos').children.length);
});
test('el catálogo excluye las imágenes de producto por su origen y mantiene los documentos vinculados explícitamente',()=>{
  const {p,sources}=fixture();
  p.rooms=[{sections:[{items:[{img:'https://example.invalid/media/hero',files:[
    {id:'gallery',name:'Galería sin extensión',type:'image/png',size:500,url:'https://example.invalid/media/hero'},
    {id:'thumbnail',name:'Miniatura sin extensión',cat:'miniatura',size:400,url:'https://example.invalid/preview'},
    {id:'store',name:'Tienda.jpg',size:350,url:'https://example.invalid/image'},
    {id:'technical',name:'Ficha técnica.png',cat:'ficha-tecnica',type:'image/png',size:100,url:'https://example.invalid/technical'},
    {id:'pdf',name:'Manual de instalación.pdf',type:'application/pdf',size:200,url:'https://example.invalid/manual'},
  ]}]}]}];
  p.files.push({id:'explicit',name:'Foto adjunta desde Documentos.jpg',type:'image/jpeg',size:300,url:'https://example.invalid/media/hero'});
  const before=JSON.stringify(p);
  const records=drive.catalogue(p,sources);
  const other=drive.tree(p,records,sources).find(item=>item.id==='category:otros').children;
  assert.deepEqual(other.filter(node=>node.sizeBytes).map(node=>node.name),
    ['Ficha técnica.png','Manual de instalación.pdf','Foto adjunta desde Documentos.jpg']);
  assert.equal(other.reduce((total,row)=>total+row.sizeBytes,0),600);
  assert.equal(records.size,11);
  assert.equal(JSON.stringify(p),before);
});
test('folders preserve legacy metadata and safely reject unreadable versions',()=>{
  assert.deepEqual(drive.readFolders('Carpeta antigua'),{folders:[],previous:'Carpeta antigua'});
  assert.equal(drive.readFolders('moderno-drive/1\ntexto dañado').invalid,true);
  assert.equal(drive.readFolders('moderno-drive/1\n{"folders":[],"starred":false}').invalid,true);
});
