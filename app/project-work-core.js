/* Pure project-work data model. Rendering, permissions and persistence stay owned by the app. */
(function(root){
 'use strict';

 const STATUSES=Object.freeze(['pending','in-progress','done']);
 const STATUS_SET=new Set(STATUSES);
 const CHAPTER_PATCH=new Set(['name','color','start','end']);
 const WORK_PATCH=new Set(['t','desc','assignee','start','end','status','progress','done','file']);
 const MAX_NAME=240,MAX_DESCRIPTION=12000,MAX_ASSIGNEE=400;
 const own=(value,key)=>Object.prototype.hasOwnProperty.call(value,key);
 const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
 const displayColor=(value,fallback='#64748b')=>typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value)?value.toLowerCase():fallback;

 class ProjectWorkError extends Error{
  constructor(code,message,path=[]){super(message);this.name='ProjectWorkError';this.code=code;this.path=path;}
 }
 function fail(code,message,path=[]){throw new ProjectWorkError(code,message,path);}

 function clone(value,seen=new WeakMap()){
  if(value===null||typeof value!=='object')return value;
  if(seen.has(value))return seen.get(value);
  if(value instanceof Date)return new Date(value.getTime());
  if(Array.isArray(value)){
   const next=[];seen.set(value,next);
   for(const item of value)next.push(clone(item,seen));
   return next;
  }
  const next=Object.getPrototypeOf(value)===null?Object.create(null):{};seen.set(value,next);
  for(const key of Object.keys(value))next[key]=clone(value[key],seen);
  return next;
 }

 function isId(value){return typeof value==='string'?value.length>0&&value.length<=240:
  typeof value==='number'&&Number.isSafeInteger(value);}
 const idToken=value=>(typeof value==='number'?'n':'s')+':'+String(value).length+':'+String(value);
 const entityKey=(kind,id)=>kind+':'+idToken(id);
 const sameId=(left,right)=>typeof left===typeof right&&left===right;

 function stable(value){
  if(Array.isArray(value))return '['+value.map(stable).join(',')+']';
  if(object(value))return '{'+Object.keys(value).sort().map(key=>JSON.stringify(key)+':'+stable(value[key])).join(',')+'}';
  return JSON.stringify(value);
 }
 function hash(value){
  const text=stable(value);let result=2166136261;
  for(let index=0;index<text.length;index++)result=Math.imul(result^text.charCodeAt(index),16777619)>>>0;
  return result.toString(36).padStart(7,'0');
 }
 function legacyId(kind,seed,used){
  const base='legacy-'+kind+'-'+hash(seed);let candidate=base,suffix=1;
  while(used.has(idToken(candidate)))candidate=base+'-'+(++suffix);
  used.add(idToken(candidate));return candidate;
 }
 const fileSeed=file=>object(file)?[file.id,file.name,file.type,file.path,file.source,file.bucket,file.size]:file??null;

 function prepare(source,{strict=false}={}){
  const rows=Array.isArray(source)?clone(source):[];
  const issues=[],chapterIds=new Set(),workIds=new Set(),chapterLegacy=new Set(),workLegacy=new Set();
  for(let chapterIndex=0;chapterIndex<rows.length;chapterIndex++){
   let chapter=rows[chapterIndex];
   if(!object(chapter)){
    issues.push({code:'invalid_chapter',path:['obraF',chapterIndex]});
    if(strict)fail('invalid_chapter','El capítulo de obra no es válido.',['obraF',chapterIndex]);
    chapter={name:'',items:[]};rows[chapterIndex]=chapter;
   }
   const path=['obraF',chapterIndex,'id'];
   if(chapter.id==null||chapter.id===''){
    chapter.id=legacyId('chapter',[chapter.name,chapter.color,chapter.start,chapter.end],chapterIds);
    chapterLegacy.add(entityKey('chapter',chapter.id));
   }else if(!isId(chapter.id)){
    issues.push({code:'invalid_id',path});
    if(strict)fail('invalid_id','El identificador del capítulo no es válido.',path);
    chapter.id=legacyId('chapter',[chapter.name,chapter.color,chapter.start,chapter.end],chapterIds);
    chapterLegacy.add(entityKey('chapter',chapter.id));
   }else{
    const token=idToken(chapter.id);
    if(chapterIds.has(token)){
     issues.push({code:'duplicate_id',path});
     if(strict)fail('duplicate_id','Hay capítulos con el mismo identificador.',path);
     chapter.id=legacyId('chapter',[chapter.name,chapter.color,chapter.start,chapter.end,chapterIndex],chapterIds);
     chapterLegacy.add(entityKey('chapter',chapter.id));
    }else chapterIds.add(token);
   }
   if(!Array.isArray(chapter.items)){
    issues.push({code:'invalid_items',path:['obraF',chapterIndex,'items']});
    if(strict)fail('invalid_items','La lista de trabajos del capítulo no es válida.',['obraF',chapterIndex,'items']);
    chapter.items=[];
   }
   for(let workIndex=0;workIndex<chapter.items.length;workIndex++){
    let work=chapter.items[workIndex];
    if(!object(work)){
     issues.push({code:'invalid_work',path:['obraF',chapterIndex,'items',workIndex]});
     if(strict)fail('invalid_work','El trabajo de obra no es válido.',['obraF',chapterIndex,'items',workIndex]);
     work={t:''};chapter.items[workIndex]=work;
    }
    const workPath=['obraF',chapterIndex,'items',workIndex,'id'];
    if(work.id==null||work.id===''){
     work.id=legacyId('work',[chapter.id,work.t,work.desc,work.assignee,work.start,work.end,work.status,work.progress,work.done,fileSeed(work.file)],workIds);
     workLegacy.add(entityKey('work',work.id));
    }else if(!isId(work.id)){
     issues.push({code:'invalid_id',path:workPath});
     if(strict)fail('invalid_id','El identificador del trabajo no es válido.',workPath);
     work.id=legacyId('work',[chapter.id,work.t,work.desc,work.assignee,work.start,work.end,work.status,work.progress,work.done,fileSeed(work.file)],workIds);
     workLegacy.add(entityKey('work',work.id));
    }else{
     const token=idToken(work.id);
     if(workIds.has(token)){
      issues.push({code:'duplicate_id',path:workPath});
      if(strict)fail('duplicate_id','Hay trabajos con el mismo identificador.',workPath);
      work.id=legacyId('work',[chapter.id,work.t,work.desc,work.assignee,work.start,work.end,work.status,work.progress,work.done,workIndex],workIds);
      workLegacy.add(entityKey('work',work.id));
     }else workIds.add(token);
    }
   }
  }
  return {rows,issues,chapterIds,workIds,chapterLegacy,workLegacy};
 }

 function isISODate(value){
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
  const [year,month,day]=value.split('-').map(Number);
  if(year<1||year>9999)return false;
  const date=new Date(Date.UTC(year,month-1,day));
  return date.getUTCFullYear()===year&&date.getUTCMonth()===month-1&&date.getUTCDate()===day;
 }
 function shiftDate(value,days){
  if(!isISODate(value))return null;
  const [year,month,day]=value.split('-').map(Number),date=new Date(Date.UTC(year,month-1,day));
  date.setUTCDate(date.getUTCDate()+days);
  return date.toISOString().slice(0,10);
 }
 function inclusiveDays(start,end){
  if(!isISODate(start)||!isISODate(end)||end<start)return null;
  return Math.round((Date.parse(end+'T00:00:00Z')-Date.parse(start+'T00:00:00Z'))/86400000)+1;
 }
 function ownRange(record){
  const hasStart=record?.start!=null&&record.start!=='',hasEnd=record?.end!=null&&record.end!=='';
  const validStart=!hasStart||isISODate(record.start),validEnd=!hasEnd||isISODate(record.end);
  if(!validStart||!validEnd)return {start:hasStart?String(record.start):null,end:hasEnd?String(record.end):null,complete:false,valid:false,source:null,days:null};
  if(hasStart&&hasEnd&&record.end<record.start)return {start:record.start,end:record.end,complete:false,valid:false,source:null,days:null};
  if(hasStart&&hasEnd)return {start:record.start,end:record.end,complete:true,valid:true,source:'record',days:inclusiveDays(record.start,record.end)};
  return {start:hasStart?record.start:null,end:hasEnd?record.end:null,complete:false,valid:true,source:null,days:null};
 }
 function resolveRange(record,children=[]){
  const direct=ownRange(record);
  if(direct.complete||!direct.valid||direct.start||direct.end)return direct;
  const ranges=(Array.isArray(children)?children:[]).map(ownRange).filter(range=>range.complete);
  if(!ranges.length)return direct;
  const start=ranges.map(range=>range.start).sort()[0],end=ranges.map(range=>range.end).sort().at(-1);
  return {start,end,complete:true,valid:true,source:'children',days:inclusiveDays(start,end)};
 }

 function storedState(work){
  if(work?.done===true)return {status:'done',progress:100,done:true};
  const status=typeof work?.status==='string'?work.status:'';
  if(status==='done')return {status:'done',progress:100,done:true};
  if(status==='pending')return {status:'pending',progress:0,done:false};
  const encoded=/^in-progress:(\d{1,3})$/.exec(status),number=Number(work?.progress);
  if(encoded){
   const progress=Number(encoded[1]);
   if(progress>=1&&progress<=99)return {status:'in-progress',progress,done:false};
  }
  if(status==='in-progress')return {status:'in-progress',progress:Number.isInteger(number)&&number>=1&&number<=99?number:1,done:false};
  if(Number.isInteger(number)&&number>=0&&number<=100)return number===0?{status:'pending',progress:0,done:false}:
   number===100?{status:'done',progress:100,done:true}:{status:'in-progress',progress:number,done:false};
  if(work?.done===false)return {status:'pending',progress:0,done:false};
  return {status:'pending',progress:0,done:false};
 }
 function persistedState(state){
  return {status:state.status==='in-progress'?'in-progress:'+state.progress:state.status,done:state.done};
 }
 function validateProgress(value,path){
  if(!Number.isInteger(value)||value<0||value>100)fail('invalid_progress','El porcentaje debe ser un entero entre 0 y 100.',path);
  return value;
 }
 function requestedState(current,patch,path){
  const hasDone=own(patch,'done'),hasStatus=own(patch,'status'),hasProgress=own(patch,'progress');
  if(hasDone&&typeof patch.done!=='boolean')fail('invalid_done','El indicador de terminado no es válido.',path.concat('done'));
  let status=hasStatus?patch.status:current.status,progress=hasProgress?validateProgress(patch.progress,path.concat('progress')):current.progress;
  if(hasStatus){
   if(typeof status!=='string')fail('invalid_status','El estado del trabajo no es válido.',path.concat('status'));
   const encoded=/^in-progress:(\d{1,3})$/.exec(status);
   if(encoded){
    const encodedProgress=Number(encoded[1]);
    if(encodedProgress<1||encodedProgress>99||hasProgress&&progress!==encodedProgress)fail('invalid_status','El avance incluido en el estado no es válido.',path.concat('status'));
    status='in-progress';progress=encodedProgress;
   }else if(!STATUS_SET.has(status))fail('invalid_status','El estado del trabajo no es válido.',path.concat('status'));
  }
  if(hasDone){
   if(patch.done){
    if(hasStatus&&status!=='done'||hasProgress&&progress!==100)fail('inconsistent_progress','Estado y porcentaje no coinciden con trabajo terminado.',path);
    return {status:'done',progress:100,done:true};
   }
   if(hasStatus&&status==='done'||hasProgress&&progress===100)fail('inconsistent_progress','Un trabajo no terminado no puede tener estado o avance terminado.',path);
   if(!hasStatus&&!hasProgress)return {status:'pending',progress:0,done:false};
  }
  if(hasProgress&&!hasStatus)status=progress===0?'pending':progress===100?'done':'in-progress';
  if(hasStatus&&!hasProgress){
   if(status==='pending')progress=0;
   else if(status==='done')progress=100;
   else if(current.status!=='in-progress')progress=1;
  }
  if(status==='pending'&&progress!==0||status==='done'&&progress!==100||status==='in-progress'&&(progress<1||progress>99))
   fail('inconsistent_progress','El estado y el porcentaje del trabajo no coinciden.',path);
  return {status,progress,done:status==='done'};
 }

 function text(value,name,max,path,{required=false}={}){
  if(value==null&&!required)return '';
  if(typeof value!=='string')fail('invalid_'+name,'El campo '+name+' no es válido.',path);
  const next=value.trim();
  if(required&&!next)fail('invalid_'+name,'El campo '+name+' es obligatorio.',path);
  if(next.length>max)fail('invalid_'+name,'El campo '+name+' es demasiado largo.',path);
  return next;
 }
 function color(value,path){
  if(typeof value!=='string'||!/^#[0-9a-f]{6}$/i.test(value))fail('invalid_color','El color del capítulo debe usar formato hexadecimal.',path);
  return value.toLowerCase();
 }
 function dateValue(value,path){
  if(value==null||value==='')return null;
  if(!isISODate(value))fail('invalid_date','La fecha debe usar el formato AAAA-MM-DD y existir en el calendario.',path);
  return value;
 }
 function setDates(record,patch,path,{validateExisting=false}={}){
  if(own(patch,'start')){
   const value=dateValue(patch.start,path.concat('start'));if(value===null)delete record.start;else record.start=value;
  }
  if(own(patch,'end')){
   const value=dateValue(patch.end,path.concat('end'));if(value===null)delete record.end;else record.end=value;
  }
  if(validateExisting||own(patch,'start')||own(patch,'end')){
   const range=ownRange(record);
   if(!range.valid)fail('invalid_date_range','La fecha final no puede ser anterior a la inicial y ambas fechas deben ser válidas.',path);
  }
 }
 function checkPatch(patch,allowed,path){
  if(!object(patch))fail('invalid_patch','Los cambios no son válidos.',path);
  for(const key of Object.keys(patch))if(!allowed.has(key))fail('unknown_field','El campo '+key+' no se puede modificar desde Obra.',path.concat(key));
 }
 function applyChapterPatch(chapter,patch,path,{create=false}={}){
  checkPatch(patch,CHAPTER_PATCH,path);
  if(create||own(patch,'name'))chapter.name=text(patch.name,'name',MAX_NAME,path.concat('name'),{required:true});
  if(create||own(patch,'color'))chapter.color=color(patch.color,path.concat('color'));
  setDates(chapter,patch,path,{validateExisting:create});
 }
 function applyWorkPatch(work,patch,path,{create=false}={}){
  checkPatch(patch,WORK_PATCH,path);
  if(create||own(patch,'t'))work.t=text(patch.t,'title',MAX_NAME,path.concat('t'),{required:true});
  if(create||own(patch,'desc'))work.desc=text(patch.desc,'description',MAX_DESCRIPTION,path.concat('desc'));
  if(create||own(patch,'assignee'))work.assignee=text(patch.assignee,'assignee',MAX_ASSIGNEE,path.concat('assignee'));
  setDates(work,patch,path,{validateExisting:create});
  if(own(patch,'file')){
   if(patch.file==null)delete work.file;
   else if(!object(patch.file))fail('invalid_file','El archivo del trabajo no es válido.',path.concat('file'));
   else work.file=clone(patch.file);
  }
  const state=requestedState(create?{status:'pending',progress:0,done:false}:storedState(work),patch,path);
  Object.assign(work,persistedState(state));
  // Collaborator saves filter the legacy numeric field. Encoded status is the portable source of truth.
  delete work.progress;
 }

 function locateChapter(rows,selector,path=[]){
  const hasKey=typeof selector.chapterKey==='string',hasId=own(selector,'chapterId');
  if(!hasKey&&!hasId)fail('missing_target','Falta indicar el capítulo.',path);
  const matches=[];
  rows.forEach((chapter,index)=>{if(hasKey?entityKey('chapter',chapter.id)===selector.chapterKey:sameId(chapter.id,selector.chapterId))matches.push(index);});
  if(matches.length!==1)fail(matches.length?'ambiguous_target':'missing_target',matches.length?'El capítulo no es único.':'No se encuentra el capítulo.',path);
  return matches[0];
 }
 function locateWork(rows,selector,path=[]){
  const hasKey=typeof selector.workKey==='string',hasId=own(selector,'workId');
  if(!hasKey&&!hasId)fail('missing_target','Falta indicar el trabajo.',path);
  const matches=[];
  rows.forEach((chapter,chapterIndex)=>chapter.items.forEach((work,workIndex)=>{
   if(hasKey?entityKey('work',work.id)===selector.workKey:sameId(work.id,selector.workId))matches.push({chapterIndex,workIndex});
  }));
  if(matches.length!==1)fail(matches.length?'ambiguous_target':'missing_target',matches.length?'El trabajo no es único.':'No se encuentra el trabajo.',path);
  return matches[0];
 }
 function insertion(value,max,path){
  if(value==null)return max;
  if(!Number.isInteger(value)||value<0||value>max)fail('invalid_order','La posición indicada no es válida.',path);
  return value;
 }
 function nextId(kind,used,idFactory,path,provided){
  let value=provided;
  if(value==null||value===''){
   const factory=idFactory??(root.crypto&&typeof root.crypto.randomUUID==='function'?()=>root.crypto.randomUUID():null);
   if(!factory)fail('id_factory_required','No se puede crear un identificador estable en este entorno.',path);
   value=factory(kind);
  }
  if(!isId(value))fail('invalid_id','El nuevo identificador no es válido.',path);
  const token=idToken(value);if(used.has(token))fail('duplicate_id','El nuevo identificador ya existe.',path);used.add(token);return value;
 }

 function legacyTarget(prepared,kind,record,options,path,persist,{keep=true,requiresIdentity=false}={}){
  const key=entityKey(kind,record.id),legacy=(kind==='chapter'?prepared.chapterLegacy:prepared.workLegacy).has(key);
  if(legacy&&options.allowLegacyIds===false&&requiresIdentity)
   fail('legacy_id_required','Este registro antiguo necesita un identificador persistido antes de poder reordenarlo o trasladarlo.',path);
  if(legacy&&keep&&options.allowLegacyIds!==false)persist.add(key);
  return key;
 }
 function operation(rows,prepared,change,options,index,persist){
  const path=['changes',index];
  if(!object(change)||typeof change.type!=='string')fail('invalid_change','La operación de Obra no es válida.',path);
  const {chapterIds,workIds}=prepared,idFactory=options.idFactory;
  switch(change.type){
   case 'chapter.create':{
    const source=object(change.chapter)?clone(change.chapter):{};
    const id=nextId('chapter',chapterIds,idFactory,path.concat('chapter','id'),source.id??change.id);
    delete source.id;const chapter={...source,id,items:[]};
    const itemSources=Array.isArray(change.chapter?.items)?change.chapter.items:[];
    applyChapterPatch(chapter,Object.fromEntries([...CHAPTER_PATCH].filter(key=>own(source,key)).map(key=>[key,source[key]])),path.concat('chapter'),{create:true});
    for(let itemIndex=0;itemIndex<itemSources.length;itemIndex++){
     const itemSource=clone(itemSources[itemIndex]);
     if(!object(itemSource))fail('invalid_work','El trabajo de obra no es válido.',path.concat('chapter','items',itemIndex));
     const workId=nextId('work',workIds,idFactory,path.concat('chapter','items',itemIndex,'id'),itemSource.id);
     delete itemSource.id;const work={...itemSource,id:workId};
     applyWorkPatch(work,Object.fromEntries([...WORK_PATCH].filter(key=>own(itemSource,key)).map(key=>[key,itemSource[key]])),path.concat('chapter','items',itemIndex),{create:true});
     chapter.items.push(work);
    }
    rows.splice(insertion(change.at,rows.length,path.concat('at')),0,chapter);break;
   }
   case 'chapter.update':{
    const chapterIndex=locateChapter(rows,change,path),chapter=rows[chapterIndex];
    legacyTarget(prepared,'chapter',chapter,options,path,persist);
    applyChapterPatch(chapter,change.patch,path.concat('patch'));break;
   }
   case 'chapter.delete':{
    const chapterIndex=locateChapter(rows,change,path);
    legacyTarget(prepared,'chapter',rows[chapterIndex],options,path,persist,{keep:false});
    rows.splice(chapterIndex,1);break;
   }
   case 'chapter.move':{
    const from=locateChapter(rows,change,path),to=insertion(change.to,rows.length-1,path.concat('to'));
    legacyTarget(prepared,'chapter',rows[from],options,path,persist,{requiresIdentity:true});
    const [chapter]=rows.splice(from,1);rows.splice(to,0,chapter);break;
   }
   case 'chapter.duplicate':{
    const source=rows[locateChapter(rows,change,path)],chapter=clone(source);
    legacyTarget(prepared,'chapter',source,options,path,persist,{keep:false});
    chapter.id=nextId('chapter',chapterIds,idFactory,path.concat('id'),change.id);
    chapter.items.forEach((work,workIndex)=>{
     work.id=nextId('work',workIds,idFactory,path.concat('workIds',workIndex),change.workIds?.[workIndex]);
     applyWorkPatch(work,{},path.concat('items',workIndex));
    });
    if(change.patch)applyChapterPatch(chapter,change.patch,path.concat('patch'));
    const from=rows.indexOf(source),at=insertion(change.at,rows.length,path.concat('at'));
    rows.splice(change.at==null?from+1:at,0,chapter);break;
   }
   case 'work.create':{
    const chapterIndex=locateChapter(rows,change,path),chapter=rows[chapterIndex],source=object(change.work)?clone(change.work):{};
    legacyTarget(prepared,'chapter',chapter,options,path,persist);
    const id=nextId('work',workIds,idFactory,path.concat('work','id'),source.id??change.id);delete source.id;
    const work={...source,id};
    applyWorkPatch(work,Object.fromEntries([...WORK_PATCH].filter(key=>own(source,key)).map(key=>[key,source[key]])),path.concat('work'),{create:true});
    chapter.items.splice(insertion(change.at,chapter.items.length,path.concat('at')),0,work);break;
   }
   case 'work.update':{
    const target=locateWork(rows,change,path),work=rows[target.chapterIndex].items[target.workIndex];
    legacyTarget(prepared,'work',work,options,path,persist);
    applyWorkPatch(work,change.patch,path.concat('patch'));break;
   }
   case 'work.delete':{
    const target=locateWork(rows,change,path),work=rows[target.chapterIndex].items[target.workIndex];
    legacyTarget(prepared,'work',work,options,path,persist,{keep:false});
    rows[target.chapterIndex].items.splice(target.workIndex,1);break;
   }
   case 'work.move':{
    const target=locateWork(rows,change,path),destination=change.toChapterKey!=null||own(change,'toChapterId')?
     locateChapter(rows,{chapterKey:change.toChapterKey,chapterId:change.toChapterId},path.concat('destination')):target.chapterIndex;
    const fromItems=rows[target.chapterIndex].items,toItems=rows[destination].items;
    legacyTarget(prepared,'work',fromItems[target.workIndex],options,path,persist,{requiresIdentity:true});
    legacyTarget(prepared,'chapter',rows[target.chapterIndex],options,path,persist,{requiresIdentity:true});
    if(destination!==target.chapterIndex)legacyTarget(prepared,'chapter',rows[destination],options,path,persist,{requiresIdentity:true});
    const max=toItems.length-(destination===target.chapterIndex?1:0),to=insertion(change.to,max,path.concat('to'));
    const [work]=fromItems.splice(target.workIndex,1);toItems.splice(to,0,work);break;
   }
   case 'work.duplicate':{
    const target=locateWork(rows,change,path),source=rows[target.chapterIndex].items[target.workIndex],work=clone(source);
    legacyTarget(prepared,'work',source,options,path,persist,{keep:false});
    work.id=nextId('work',workIds,idFactory,path.concat('id'),change.id);
    applyWorkPatch(work,change.patch??{},path.concat('patch'));
    const destination=change.toChapterKey!=null||own(change,'toChapterId')?
     locateChapter(rows,{chapterKey:change.toChapterKey,chapterId:change.toChapterId},path.concat('destination')):target.chapterIndex;
    legacyTarget(prepared,'chapter',rows[destination],options,path,persist);
    const items=rows[destination].items,at=insertion(change.at,items.length,path.concat('at'));
    items.splice(change.at==null&&destination===target.chapterIndex?target.workIndex+1:at,0,work);break;
   }
   default:fail('unknown_change','La operación '+change.type+' no está admitida.',path.concat('type'));
  }
 }

 function applyOperations(project,changes,options={}){
  if(!object(project))fail('invalid_project','El proyecto no es válido.');
  const list=Array.isArray(changes)?changes:[changes];
  if(!list.length)return clone(project);
  const next=clone(project),prepared=prepare(next.obraF,{strict:true}),persist=new Set();
  next.obraF=prepared.rows;
  list.forEach((change,index)=>operation(next.obraF,prepared,change,options,index,persist));
  for(const chapter of next.obraF){
   const chapterKey=entityKey('chapter',chapter.id);
   if(prepared.chapterLegacy.has(chapterKey)&&!persist.has(chapterKey))delete chapter.id;
   for(const work of chapter.items){
    const workKey=entityKey('work',work.id);
    if(prepared.workLegacy.has(workKey)&&!persist.has(workKey))delete work.id;
   }
  }
  return next;
 }

 function snapshot(project,options={}){
  const today=options.today==null?null:dateValue(options.today,['today']);
  const prepared=prepare(project?.obraF),calendar=[],allWorks=[];
  const chapters=prepared.rows.map((source,chapterIndex)=>{
   const chapterKey=entityKey('chapter',source.id),chapterColor=displayColor(source.color);
   const items=source.items.map((row,workIndex)=>{
    const state=storedState(row),key=entityKey('work',row.id),range=ownRange(row);
    const overdue=Boolean(today&&isISODate(row.end)&&row.end<today&&state.status!=='done');
    const work={...row,key,persistedId:!prepared.workLegacy.has(key),title:String(row.t||''),description:String(row.desc||''),
     assignee:String(row.assignee||''),color:displayColor(row.color,chapterColor),status:state.status,progress:state.progress,done:state.done,
     range,overdue,delayed:overdue,chapterKey,chapterIndex,workIndex};
    allWorks.push(work);
    if(range.complete)calendar.push({key,kind:'work',chapterKey,workKey:key,title:String(work.t||''),color:work.color,
     start:range.start,end:range.end,endExclusive:shiftDate(range.end,1),days:range.days,derived:false});
    return work;
   });
   const range=resolveRange(source,items),workCount=items.length,doneCount=items.filter(work=>work.done).length;
   const progress=workCount?Math.round(items.reduce((sum,work)=>sum+work.progress,0)/workCount):0;
   const overdueCount=items.filter(work=>work.overdue).length;
   const overdue=Boolean(today&&range.end&&range.end<today&&items.some(work=>!work.done));
   const chapter={...source,key:chapterKey,persistedId:!prepared.chapterLegacy.has(chapterKey),title:String(source.name||''),color:chapterColor,items,works:items,range,workCount,doneCount,
    overdueCount,overdue,delayed:overdue,progress,chapterIndex};
   if(range.complete)calendar.push({key:chapterKey,kind:'chapter',chapterKey,title:String(chapter.name||''),color:chapter.color,
    start:range.start,end:range.end,endExclusive:shiftDate(range.end,1),days:range.days,derived:range.source==='children'});
   return chapter;
  });
  const progress=allWorks.length?Math.round(allWorks.reduce((sum,work)=>sum+work.progress,0)/allWorks.length):0;
  const starts=calendar.map(event=>event.start).filter(Boolean).sort(),ends=calendar.map(event=>event.end).filter(Boolean).sort();
  return {chapters,progress,workCount:allWorks.length,doneCount:allWorks.filter(work=>work.done).length,
   overdueCount:allWorks.filter(work=>work.overdue).length,
   range:starts.length?{start:starts[0],end:ends.at(-1),days:inclusiveDays(starts[0],ends.at(-1))}:null,
   calendar,issues:prepared.issues.map(issue=>clone(issue))};
 }

 function resolve(project,key,options={}){
  if(typeof key!=='string'||!key)return null;
  const view=snapshot(project,options);
  for(const chapter of view.chapters){
   if(chapter.key===key)return {kind:'chapter',key,chapterIndex:chapter.chapterIndex,chapterId:chapter.id,record:clone(chapter)};
   const work=chapter.items.find(item=>item.key===key);
   if(work)return {kind:'work',key,chapterIndex:chapter.chapterIndex,workIndex:work.workIndex,chapterId:chapter.id,workId:work.id,record:clone(work)};
  }
  return null;
 }

 function aliases(fields,kind,path){
  if(!object(fields))fail('invalid_patch','Los campos de Obra no son válidos.',path);
  const allowed=kind==='chapter'?new Set(['title','name','color','start','end']):
   new Set(['chapter','chapterKey','title','t','description','desc','assignee','start','end','status','progress','done','file']);
  for(const key of Object.keys(fields))if(!allowed.has(key))fail('unknown_field','El campo '+key+' no se puede modificar desde Obra.',path.concat(key));
  const patch={};
  const pair=(primary,legacy,target)=>{
   if(own(fields,primary)&&own(fields,legacy)&&fields[primary]!==fields[legacy])fail('conflicting_field','Hay dos valores distintos para '+primary+'.',path);
   if(own(fields,primary)||own(fields,legacy))patch[target]=own(fields,primary)?fields[primary]:fields[legacy];
  };
  if(kind==='chapter')pair('title','name','name');
  else{
   pair('title','t','t');pair('description','desc','desc');
  }
  for(const key of kind==='chapter'?['color','start','end']:['assignee','start','end','status','progress','done','file'])if(own(fields,key))patch[key]=fields[key];
  return patch;
 }
 function translated(project,change,index){
  const path=['changes',index];
  if(!object(change)||typeof change.kind!=='string'){
   if(object(change)&&typeof change.type==='string')return [change];
   fail('invalid_change','La operación de Obra no es válida.',path);
  }
  const fields=change.fields??{},target=change.key?resolve(project,change.key):null;
  switch(change.kind){
   case 'chapter':{
    const patch=aliases(fields,'chapter',path.concat('fields'));
    if(change.key){if(target?.kind!=='chapter')fail('invalid_target','No se encuentra el capítulo de Obra.',path.concat('key'));return [{type:'chapter.update',chapterKey:change.key,patch}];}
    return [{type:'chapter.create',chapter:{...patch,...(Array.isArray(change.items)?{items:change.items}:{})},id:change.id,at:change.at}];
   }
   case 'work':{
    const patch=aliases(fields,'work',path.concat('fields'));
    const chapterKey=fields.chapterKey??fields.chapter??change.chapterKey;
    if(change.key){
     if(target?.kind!=='work')fail('invalid_target','No se encuentra el trabajo de Obra.',path.concat('key'));
     const operations=[];
     if(chapterKey&&chapterKey!==target.record.chapterKey)operations.push({type:'work.move',workKey:change.key,toChapterKey:chapterKey,to:change.to});
     if(Object.keys(patch).length)operations.push({type:'work.update',workKey:change.key,patch});
     return operations;
    }
    if(typeof chapterKey!=='string'||!chapterKey)fail('missing_target','Falta indicar el capítulo del nuevo trabajo.',path.concat('fields','chapter'));
    return [{type:'work.create',chapterKey,work:patch,id:change.id,at:change.at}];
   }
   case 'duplicate-chapter':
    if(target?.kind!=='chapter')fail('invalid_target','No se encuentra el capítulo que se quiere duplicar.',path.concat('key'));
    return [{type:'chapter.duplicate',chapterKey:change.key,id:change.id,workIds:change.workIds,at:change.at,
     ...(change.fields?{patch:aliases(change.fields,'chapter',path.concat('fields'))}:{})}];
   case 'remove-chapter':
    if(target?.kind!=='chapter')fail('invalid_target','No se encuentra el capítulo que se quiere eliminar.',path.concat('key'));
    return [{type:'chapter.delete',chapterKey:change.key}];
   case 'move-chapter':{
    if(target?.kind!=='chapter'||![1,-1].includes(change.direction))fail('invalid_order','No se puede mover ese capítulo.',path);
    const to=target.chapterIndex+change.direction;
    return to<0||to>=snapshot(project).chapters.length?[]:[{type:'chapter.move',chapterKey:change.key,to}];
   }
   case 'duplicate-work':
    if(target?.kind!=='work')fail('invalid_target','No se encuentra el trabajo que se quiere duplicar.',path.concat('key'));
    return [{type:'work.duplicate',workKey:change.key,id:change.id,at:change.at,toChapterKey:change.chapterKey,
     ...(change.fields?{patch:aliases(change.fields,'work',path.concat('fields'))}:{})}];
   case 'remove-work':
    if(target?.kind!=='work')fail('invalid_target','No se encuentra el trabajo que se quiere eliminar.',path.concat('key'));
    return [{type:'work.delete',workKey:change.key}];
   case 'move-work':{
    if(target?.kind!=='work'||![1,-1].includes(change.direction))fail('invalid_order','No se puede mover ese trabajo.',path);
    const chapter=snapshot(project).chapters[target.chapterIndex],to=target.workIndex+change.direction;
    return to<0||to>=chapter.items.length?[]:[{type:'work.move',workKey:change.key,to}];
   }
   case 'schedule':{
    if(!target)fail('invalid_target','No se encuentra el registro que se quiere planificar.',path.concat('key'));
    const previous=value=>value==null||value===''?null:value;
    if(own(change,'previousStart')&&previous(change.previousStart)!==previous(target.record.start)||
      own(change,'previousEnd')&&previous(change.previousEnd)!==previous(target.record.end))
     fail('stale_schedule','Las fechas cambiaron antes de aplicar esta planificación.',path);
    return [{type:target.kind+'.update',[target.kind+'Key']:change.key,patch:{start:change.start??null,end:change.end??null}}];
   }
   case 'toggle':
    if(target?.kind!=='work'||typeof change.done!=='boolean')fail('invalid_target','No se puede cambiar el terminado de ese trabajo.',path);
    return [{type:'work.update',workKey:change.key,patch:{done:change.done}}];
   default:fail('unknown_change','La operación '+change.kind+' no está admitida.',path.concat('kind'));
  }
 }
 function errorResult(error){
  return {code:error instanceof ProjectWorkError?error.code:'internal_error',message:error?.message||'No se pudo aplicar el cambio de Obra.',
   path:error instanceof ProjectWorkError?clone(error.path):[]};
 }
 function applyChanges(project,changes,options={}){
  try{
   if(!object(project))fail('invalid_project','El proyecto no es válido.');
   const list=Array.isArray(changes)?changes:[changes];let changed=clone(project);
   for(let index=0;index<list.length;index++){
    const operations=translated(changed,list[index],index);
    if(operations.length)changed=applyOperations(changed,operations,options);
   }
   return {ok:true,changed,error:null};
  }catch(error){return {ok:false,changed:null,error:errorResult(error)};}
 }
 function update(project,key,fields,options={}){
  const target=resolve(project,key);if(!target)return {ok:false,changed:null,error:{code:'missing_target',message:'No se encuentra el registro de Obra.',path:[]}};
  return applyChanges(project,{kind:target.kind,key,fields},options);
 }
 function schedule(project,key,{start=null,end=null,previousStart,previousEnd}={},options={}){
  return applyChanges(project,{kind:'schedule',key,start,end,...(previousStart!==undefined?{previousStart}:{}),...(previousEnd!==undefined?{previousEnd}:{})},options);
 }
 function toggle(project,key,done=true,options={}){
  return applyChanges(project,{kind:'toggle',key,done},options);
 }
 function moveChapter(project,key,direction,options={}){return applyChanges(project,{kind:'move-chapter',key,direction},options);}
 function moveWork(project,key,direction,options={}){
  return applyChanges(project,{kind:'move-work',key,direction},options);
 }
 function calendarSnapshot(project,options={}){
  return snapshot(project,options).calendar.filter(event=>event.kind==='work'||!event.derived)
   .map(({key,kind,title,start,end,color})=>({key,kind,title,start,end,color}));
 }

 const api=Object.freeze({STATUSES,ProjectWorkError,isISODate,resolveRange,snapshot,resolve,applyChanges,update,schedule,toggle,moveChapter,moveWork,calendarSnapshot});
 root.ModernoProjectWorkCore=api;
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
