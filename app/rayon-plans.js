/* A Rayon resource is an internal project reference, with no uploaded file or portal location. */
var ModernoRayonPlans=(()=>{
 const category='rayon-link';
 const identity=/^[A-Za-z0-9][A-Za-z0-9_-]{7,127}$/;
 const message='Pega un enlace HTTPS de Compartir de un modelo o una vista de Rayon.';

 function parse(value){
  const raw=typeof value==='string'?value.trim():'';
  if(!raw.startsWith('https://')||raw.length>2048||/[\s\\]/u.test(raw))return null;
  let url;
  try{url=new URL(raw);}catch{return null;}
  if(url.port||url.username||url.password)return null;
  const parts=url.pathname.replace(/\/$/,'').slice(1).split('/');
  if(url.hostname==='www.rayon.design'){
   if(parts.length!==3||parts[0]!=='app'||parts[1]!=='model')return null;
   parts.shift();
  }else if(url.hostname!=='app.rayon.design')return null;
  const [route,id,child,childId]=parts;
  if(!['model','view','share'].includes(route)||!identity.test(id||''))return null;
  if(parts.length!==2&&!(parts.length===4&&route==='model'&&child==='view'&&identity.test(childId||'')))return null;
  return {url:url.href,key:parts.join('/')+url.search+url.hash};
 }

 function isRecord(file){return file?.cat===category;}

 function pdfReference(collection,id){
  return ['files','obraPlanos'].includes(collection)&&typeof id==='string'&&id.length<=512&&/^(id:.+|legacy:[a-f0-9]{64})$/.test(id)?{collection,id}:null;
 }

 function read(file){
  if(!isRecord(file)||typeof file.id!=='string')return null;
  const parsed=parse(file.description?.url);
  if(!parsed)return null;
  const name=typeof file.description.name==='string'?file.description.name.trim().slice(0,120):'';
  const pdf=pdfReference(file.description.src,file.description.id);
  return {...parsed,id:file.id,name:name||'Plano de Rayon',...(pdf?{pdf}:{})};
 }

 function withPdf(file,pdf){
  const ref=pdfReference(pdf?.collection,pdf?.id);
  if(!read(file)||!ref)return null;
  // These existing description fields survive collaborator projection without exposing the PDF URL.
  return {...file,description:{...file.description,src:ref.collection,id:ref.id}};
 }

 function list(project){return (project.files||[]).map(read).filter(Boolean);}

 function prepare(project,value,previous,id){
  const parsed=parse(value?.url);
  if(!parsed)return {field:'url',message};
  const duplicate=list(project).find(link=>link.key===parsed.key&&link.id!==previous?.id);
  if(duplicate)return {field:'url',message:'Este enlace ya está vinculado a «'+duplicate.name+'» en el proyecto.'};
  const name=typeof value.name==='string'?value.name.trim():'';
  if(name.length>120)return {field:'name',message:'Escribe un nombre de 120 caracteres como máximo.'};
  // `description` survives the collaborator projection and is excluded from the portal projection.
  const record={id:previous?.id||id,cat:category,description:{name,url:parsed.url}};
  return {record:previous?.key===parsed.key&&previous.pdf?withPdf(record,previous.pdf):record};
 }

 return {isRecord,read,list,prepare,withPdf};
})();
if(typeof module!=='undefined')module.exports=ModernoRayonPlans;
