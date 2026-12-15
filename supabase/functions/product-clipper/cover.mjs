import {CaptureError,verifyImage} from './network.mjs';

const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
export const coverMode='cover-only';
export const coverPath=(study,id)=>study+'/clipper/'+id+'/cover';

function readRevision(input) {
 const {confirmed,name,category,unit,useSourcePrice,primaryImage}=input??{};
 if(confirmed!==true||typeof name!=='string'||!name.trim()||name.trim().length>500||
  typeof category!=='string'||!category.trim()||category.trim().length>150||
  typeof unit!=='string'||!unit.trim()||unit.trim().length>40||
  (primaryImage!=null&&(typeof primaryImage!=='string'||!uuid.test(primaryImage)))){
  throw new CaptureError('invalid_revision','Revisa el nombre, la categoría, la unidad y la portada antes de guardar.');
 }
 return {confirmed:true,name:name.trim(),category:category.trim(),unit:unit.trim(),useSourcePrice:useSourcePrice===true,primaryImage:primaryImage??null};
}

async function fetchVerified(candidate,capture,fetchPage,signal) {
 for(const url of [candidate.url,...(Array.isArray(candidate.alternatives)?candidate.alternatives:[])].slice(0,3)){
  try{
   const {bytes,headers}=await fetchPage(url,{maxBytes:4*1024*1024,timeoutMs:10000,signal,referer:capture.url});
   const {contentType}=verifyImage(bytes,headers['content-type']);
   return {bytes,contentType};
  }catch{if(signal.aborted)break;}
 }
 throw new CaptureError('cover_unavailable','No se pudo leer la portada. Elige otra imagen o guarda el producto sin portada.');
}

export async function confirmQuickCapture({actor,id,revision:input,read,reserve,stage,release,absorb,saveFile,removeFile,fetchPage,signal}) {
 const row=await read(actor,id);
 if(!row||row.destino?.captureMode!==coverMode)throw new CaptureError('capture_unavailable','La captura rápida no está disponible.');
 if(row.estado==='absorbido')return {status:'already_absorbed',itemId:row.item_id};
 const revision=readRevision(input),capture=row.captura;
 if(!capture||capture.mode!==coverMode)throw new CaptureError('capture_unavailable','La captura todavía no está lista.');
 const candidate=revision.primaryImage?(capture.images||[]).find(image=>image.id===revision.primaryImage):null;
 if(revision.primaryImage&&!candidate)throw new CaptureError('cover_unavailable','La portada no pertenece a esta captura. Elige una de las imágenes disponibles o guarda sin portada.');
 const lease=await reserve(actor,id,revision);
 if(lease.status==='already_absorbed')return lease;
 if(lease.status==='ready')return absorb(actor,id,revision);

 const path=coverPath(row.estudio_id,id);
 try{
  if(lease.removePrevious)await removeFile(path);
  const file=candidate?await saveFile(path,{reuse:lease.reuse,load:()=>fetchVerified(candidate,capture,fetchPage,signal)}):null;
  await stage(actor,id,lease.token,file);
  return await absorb(actor,id,revision);
 }catch(error){
  // An unacknowledged Storage mutation can still be in flight. Its lease
  // prevents a second request from deleting or replacing the same object.
  if(!error?.uncertainStorage)await release(actor,id,lease.token).catch(()=>{});
  throw error;
 }
}

export async function cancelQuickCapture({actor,id,cancel,removeFile}) {
 const result=await cancel(actor,id);
 if(result.status==='cancelled'&&result.cleanup)await removeFile(coverPath(result.studyId,id));
 const {status,itemId}=result;
 return itemId?{status,itemId}:{status};
}
