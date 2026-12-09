import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';

const require=createRequire(import.meta.url);
const core=require('../app/project-work-core.js');
const json=value=>JSON.parse(JSON.stringify(value));
const ids=(...values)=>{let index=0;return ()=>values[index++];};

function fictionalProject(){
 return {id:'project-fictional',name:'Proyecto ficticio',obraF:[
  {id:1,name:'Demoliciones',color:'#9a3412',start:'2026-03-01',end:'2026-03-08',meta:{collapsed:false},items:[
   {id:11,t:'Retirada de pavimentos',desc:'Conservar el soporte',assignee:'Industrial A',start:'2026-03-01',end:'2026-03-03',status:'done',done:true,color:'#779955',file:{name:'acta.pdf',path:'fictional/acta.pdf'},custom:'keep'},
   {id:12,t:'Demolición de tabiques',desc:'Solo tabiques marcados',assignee:'Industrial B',start:'2026-03-04',end:'2026-03-08',status:'in-progress:40',done:false,custom:'also-keep'}
  ]},
  {id:'1',name:'Instalaciones',color:'#2563eb',meta:{collapsed:true},items:[
   {id:'12',t:'Electricidad',desc:'',assignee:'Industrial C',status:'pending',done:false},
   {id:'13',t:'Fontanería',desc:'Prueba de presión',assignee:'Industrial C',start:'2026-03-09',end:'2026-03-10',status:'in-progress',progress:25,done:false}
  ]}
 ]};
}

test('snapshot never seeds or mutates projects and gives stable typed keys to legacy rows',()=>{
 const empty={id:'empty'},beforeEmpty=json(empty),emptyView=core.snapshot(empty);
 assert.deepEqual(emptyView.chapters,[]);
 assert.deepEqual({progress:emptyView.progress,workCount:emptyView.workCount,doneCount:emptyView.doneCount,
  overdueCount:emptyView.overdueCount,range:emptyView.range,calendar:emptyView.calendar,issues:emptyView.issues},
 {progress:0,workCount:0,doneCount:0,overdueCount:0,range:null,calendar:[],issues:[]});
 assert.deepEqual(empty,beforeEmpty);

 const project={obraF:[
  {name:'Capítulo legado',color:'#112233',extra:{owner:'fictional'},items:[{t:'Trabajo legado',done:false,file:{name:'ficticio.pdf'}}]},
  {id:1,name:'Número',color:'#223344',items:[]},
  {id:'1',name:'Texto',color:'#334455',items:[]},
  {name:'Sin items históricos',color:'#445566'},
  {id:'bad-color',name:'Color anterior inválido',color:'red',items:[{id:'bad-work',t:'Trabajo',color:'also-red'}]}
 ]};
 const before=json(project),first=core.snapshot(project),second=core.snapshot(project);
 assert.deepEqual(project,before);
 assert.equal(Object.hasOwn(project.obraF[0],'id'),false);
 assert.equal(Object.hasOwn(project.obraF[0].items[0],'id'),false);
 assert.equal(first.chapters[0].persistedId,false);
 assert.equal(first.chapters[0].items[0].persistedId,false);
 assert.equal(first.chapters[0].key,second.chapters[0].key);
 assert.equal(first.chapters[0].items[0].key,second.chapters[0].items[0].key);
 assert.notEqual(first.chapters[1].key,first.chapters[2].key,'number and string IDs are distinct');
 assert.deepEqual(first.chapters[0].extra,{owner:'fictional'});
 assert.deepEqual(first.chapters[3].works,[]);
 assert.equal(first.issues.some(issue=>issue.code==='invalid_items'),true);
 assert.equal(first.chapters[4].color,'#64748b');
 assert.equal(first.chapters[4].items[0].color,'#64748b');
});

test('legacy done and both old and portable progress encodings project to canonical UI state',()=>{
 const project={obraF:[{id:'c',name:'Estados',color:'#123456',items:[
  {id:'done-legacy',t:'Terminado antiguo',done:true,status:'in-progress:23',progress:23},
  {id:'numeric',t:'Avance numérico antiguo',done:false,progress:42},
  {id:'portable',t:'Avance portable',status:'in-progress:67',done:false},
  {id:'plain',t:'Avance anterior',status:'in-progress',progress:25,done:false},
  {id:'pending',t:'Sin avance',done:false}
 ]}]};
 const rows=core.snapshot(project).chapters[0].items;
 assert.deepEqual(rows.map(({status,progress,done})=>[status,progress,done]),[
  ['done',100,true],['in-progress',42,false],['in-progress',67,false],['in-progress',25,false],['pending',0,false]
 ]);

 const changed=core.applyChanges(project,{kind:'work',key:rows[1].key,fields:{assignee:'Industrial ficticio'}});
 assert.equal(changed.ok,true);
 const stored=changed.changed.obraF[0].items[1];
 assert.equal(stored.status,'in-progress:42');
 assert.equal(stored.done,false);
 assert.equal(Object.hasOwn(stored,'progress'),false,'new writes do not persist a filtered progress field');
 assert.equal(project.obraF[0].items[1].progress,42,'the source stays untouched');

 const partial=core.applyChanges(changed.changed,{kind:'work',key:rows[1].key,fields:{status:'in-progress',progress:73}});
 assert.equal(partial.ok,true);
 assert.equal(partial.changed.obraF[0].items[1].status,'in-progress:73');
 assert.equal(Object.hasOwn(partial.changed.obraF[0].items[1],'progress'),false);
 assert.equal(core.snapshot(partial.changed).chapters[0].items[1].progress,73);
});

test('toggle synchronizes portable status, legacy done and the projected percentage',()=>{
 const project=fictionalProject(),work=core.snapshot(project).chapters[0].items[1];
 const completed=core.toggle(project,work.key,true);
 assert.equal(completed.ok,true);
 const stored=completed.changed.obraF[0].items[1];
 assert.deepEqual({status:stored.status,done:stored.done},{status:'done',done:true});
 assert.equal(Object.hasOwn(stored,'progress'),false);
 assert.equal(core.snapshot(completed.changed).chapters[0].items[1].progress,100);

 const reopened=core.toggle(completed.changed,work.key,false);
 assert.equal(reopened.ok,true);
 assert.deepEqual({status:reopened.changed.obraF[0].items[1].status,done:reopened.changed.obraF[0].items[1].done},{status:'pending',done:false});
 assert.equal(core.snapshot(reopened.changed).chapters[0].items[1].progress,0);
});

test('dates are strict, inclusive, optimistic and calendar snapshots contain only planned rows',()=>{
 assert.equal(core.isISODate('2028-02-29'),true);
 for(const value of ['2026-02-29','2026-02-30','2026-2-03','03/02/2026',''])assert.equal(core.isISODate(value),false,value);
 assert.deepEqual(core.resolveRange({start:'2026-04-01',end:'2026-04-03'}),{
  start:'2026-04-01',end:'2026-04-03',complete:true,valid:true,source:'record',days:3
 });
 assert.deepEqual(core.resolveRange({},[
  {start:'2026-04-04',end:'2026-04-05'},{start:'2026-04-01',end:'2026-04-02'},{t:'Sin fechas'}
 ]),{start:'2026-04-01',end:'2026-04-05',complete:true,valid:true,source:'children',days:5});

 const project={obraF:[{id:'chapter',name:'Capítulo',color:'#123456',items:[
  {id:'late',t:'Vencido',start:'2026-04-01',end:'2026-04-02',status:'in-progress:50',done:false},
  {id:'today',t:'Termina hoy',start:'2026-04-03',end:'2026-04-03',status:'pending',done:false},
  {id:'undated',t:'Sin fecha',status:'done',done:true}
 ]}]};
 const view=core.snapshot(project,{today:'2026-04-03'});
 assert.equal(view.chapters[0].items.length,3);
 assert.equal(view.chapters[0].works,view.chapters[0].items);
 assert.deepEqual(view.chapters[0].items.map(row=>row.delayed),[true,false,false]);
 assert.equal(view.chapters[0].progress,50);
 assert.equal(view.progress,50);
 assert.equal(view.calendar.length,3,'two dated works and their derived chapter');
 assert.equal(view.calendar.find(row=>row.key===view.chapters[0].items[0].key).endExclusive,'2026-04-03');
 const exported=view.calendar.filter(event=>event.kind==='work'||!event.derived).map(({key,kind,title,start,end,color})=>({key,kind,title,start,end,color}));
 assert.deepEqual(core.calendarSnapshot(project,{today:'2026-04-03'}),exported);
 assert.equal(core.calendarSnapshot(project).some(row=>row.kind==='chapter'),false,'a derived chapter is not exported as a duplicate planned event');

 const scheduled=core.schedule(project,view.chapters[0].items[2].key,{start:'2026-04-04',end:'2026-04-06',previousStart:null,previousEnd:null});
 assert.equal(scheduled.ok,true);
 assert.deepEqual([scheduled.changed.obraF[0].items[2].start,scheduled.changed.obraF[0].items[2].end],['2026-04-04','2026-04-06']);
 const stale=core.schedule(scheduled.changed,view.chapters[0].items[2].key,{start:'2026-04-05',end:'2026-04-07',previousStart:null,previousEnd:null});
 assert.equal(stale.ok,false);assert.equal(stale.error.code,'stale_schedule');assert.equal(stale.changed,null);
});

test('invalid edits are atomic and reject impossible dates, percentages and conflicting state',()=>{
 const project=fictionalProject(),before=json(project),work=core.snapshot(project).chapters[0].items[1];
 for(const fields of [
  {start:'2026-02-30',end:'2026-03-02'},
  {start:'2026-03-10',end:'2026-03-02'},
  {status:'unknown'},
  {progress:24.5},
  {progress:101},
  {status:'pending',progress:40},
  {done:true,status:'in-progress',progress:40}
 ]){
  const result=core.applyChanges(project,{kind:'work',key:work.key,fields});
  assert.equal(result.ok,false,JSON.stringify(fields));
  assert.equal(result.changed,null);
  assert.deepEqual(project,before);
 }
 const atomic=core.applyChanges(project,[
  {kind:'work',key:work.key,fields:{title:'Cambio que no debe filtrarse'}},
  {kind:'schedule',key:work.key,start:'2026-06-02',end:'2026-06-01'}
 ]);
 assert.equal(atomic.ok,false);assert.deepEqual(project,before);assert.equal(atomic.changed,null);
});

test('legacy protection allows simple edits without IDs but blocks identity-sensitive reordering',()=>{
 const project={obraF:[
  {name:'Primero',color:'#111111',items:[{t:'Trabajo uno',done:false}]},
  {name:'Segundo',color:'#222222',items:[{t:'Trabajo dos',done:false}]}
 ]};
 const before=json(project),view=core.snapshot(project),first=view.chapters[0],firstWork=first.items[0];
 const simple=core.applyChanges(project,{kind:'work',key:firstWork.key,fields:{title:'Trabajo renombrado'}},{allowLegacyIds:false});
 assert.equal(simple.ok,true);
 assert.equal(Object.hasOwn(simple.changed.obraF[0].items[0],'id'),false);
 const toggled=core.applyChanges(project,{kind:'toggle',key:firstWork.key,done:true},{allowLegacyIds:false});
 assert.equal(toggled.ok,true);assert.equal(Object.hasOwn(toggled.changed.obraF[0].items[0],'id'),false);
 const blocked=core.applyChanges(project,{kind:'move-chapter',key:first.key,direction:1},{allowLegacyIds:false});
 assert.equal(blocked.ok,false);assert.equal(blocked.error.code,'legacy_id_required');assert.deepEqual(project,before);

 const allowed=core.applyChanges(project,{kind:'chapter',key:first.key,fields:{title:'Renombrado'}});
 assert.equal(allowed.ok,true);
 assert.equal(allowed.changed.obraF[0].id,first.id);
 assert.equal(Object.hasOwn(allowed.changed.obraF[1],'id'),false,'unrelated legacy chapters are not silently migrated');
 assert.equal(Object.hasOwn(allowed.changed.obraF[0].items[0],'id'),false,'unrelated legacy works are not silently migrated');
 assert.equal(core.snapshot(allowed.changed).chapters[0].key,first.key,'the key survives the edit');
});

test('resolve, reordering and cross-chapter movement preserve typed IDs and arbitrary metadata',()=>{
 const project=fictionalProject(),before=json(project),view=core.snapshot(project);
 assert.notEqual(view.chapters[0].key,view.chapters[1].key);
 const found=core.resolve(project,view.chapters[0].items[0].key);
 assert.deepEqual([found.kind,found.chapterIndex,found.workIndex,found.workId],['work',0,0,11]);
 assert.equal(found.record.color,'#779955');
 assert.equal(view.chapters[0].items[1].color,'#9a3412','work without a color inherits its chapter color');
 assert.equal(core.calendarSnapshot(project).find(row=>row.key===found.key).color,'#779955');
 found.record.file.name='changed outside';
 assert.equal(project.obraF[0].items[0].file.name,'acta.pdf','resolve returns a detached record');

 const reordered=core.applyChanges(project,{kind:'move-chapter',key:view.chapters[1].key,direction:-1});
 assert.equal(reordered.ok,true);
 assert.deepEqual(reordered.changed.obraF.map(chapter=>chapter.id),['1',1]);
 assert.deepEqual(reordered.changed.obraF[1].meta,{collapsed:false});
 assert.deepEqual(reordered.changed.obraF[1].items[0].file,{name:'acta.pdf',path:'fictional/acta.pdf'});

 const moved=core.applyChanges(project,{kind:'work',key:view.chapters[0].items[0].key,fields:{chapter:view.chapters[1].key}});
 assert.equal(moved.ok,true);
 assert.deepEqual(moved.changed.obraF.map(chapter=>chapter.items.map(work=>work.id)),[[12],['12','13',11]]);
 assert.equal(moved.changed.obraF[1].items[2].custom,'keep');
 assert.deepEqual(project,before);
});

test('create and duplicate operations assign persisted IDs without losing schedules, files or custom metadata',()=>{
 const project=fictionalProject();
 const createdChapter=core.applyChanges(project,{kind:'chapter',fields:{title:'Revestimientos',color:'#16a34a'}},{idFactory:ids('chapter-new')});
 assert.equal(createdChapter.ok,true);
 const chapter=core.snapshot(createdChapter.changed).chapters.at(-1);
 assert.equal(chapter.id,'chapter-new');
 const invalidWork=core.applyChanges(createdChapter.changed,{kind:'work',fields:{chapter:chapter.key,title:'Pintura',custom:'not-allowed'}},{idFactory:ids('work-new')});
 assert.equal(invalidWork.ok,false,'unknown persisted fields are rejected instead of being silently dropped');
 const validWork=core.applyChanges(createdChapter.changed,{kind:'work',fields:{chapter:chapter.key,title:'Pintura',description:'Dos manos',
  assignee:'Industrial D',start:'2026-04-10',end:'2026-04-12',status:'in-progress',progress:35,file:{name:'muestra.jpg'}}},{idFactory:ids('work-new')});
 assert.equal(validWork.ok,true);
 const stored=validWork.changed.obraF.at(-1).items[0];
 assert.deepEqual({id:stored.id,status:stored.status,done:stored.done},{id:'work-new',status:'in-progress:35',done:false});
 assert.equal(Object.hasOwn(stored,'progress'),false);

 const duplicate=core.applyChanges(project,{kind:'duplicate-chapter',key:core.snapshot(project).chapters[0].key,
  fields:{title:'Demoliciones copia'}},{idFactory:ids('chapter-copy','work-copy-1','work-copy-2')});
 assert.equal(duplicate.ok,true);
 const copy=duplicate.changed.obraF[1];
 assert.equal(copy.id,'chapter-copy');assert.equal(copy.name,'Demoliciones copia');
 assert.deepEqual(copy.meta,{collapsed:false});
 assert.deepEqual(copy.items.map(work=>work.id),['work-copy-1','work-copy-2']);
 assert.deepEqual(copy.items[0].file,{name:'acta.pdf',path:'fictional/acta.pdf'});
 assert.equal(copy.items[1].status,'in-progress:40');
 assert.equal(Object.hasOwn(copy.items[1],'progress'),false);
 copy.meta.collapsed=true;copy.items[0].file.name='other.pdf';
 assert.deepEqual(duplicate.changed.obraF[0].meta,{collapsed:false});
 assert.equal(duplicate.changed.obraF[0].items[0].file.name,'acta.pdf');
});

test('chapter and work ordering helpers are bounded no-ops at list edges',()=>{
 const project=fictionalProject(),view=core.snapshot(project);
 const chapter=core.moveChapter(project,view.chapters[0].key,-1);
 assert.equal(chapter.ok,true);assert.deepEqual(chapter.changed,project);
 const work=core.moveWork(project,view.chapters[0].items[0].key,-1);
 assert.equal(work.ok,true);assert.deepEqual(work.changed,project);
});
