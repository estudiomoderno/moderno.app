/* Decode DWG locally and keep the preview as SVG. The original file stays untouched. */
var ModernoDwgPreview=(()=>{
 const megabyte=1024*1024;
 const workerUrl='/brand/cad/dwg-preview-worker.js?v=2';
 async function open(blob,{signal,legacyFrame=false}={}){
  if(blob.size>50*megabyte)throw Error('Límite de archivo CAD: 50 MB');
  const bytes=await blob.arrayBuffer();
  signal?.throwIfAborted();
  const worker=new Worker(workerUrl),jobs=new Map();
  let failure,sequence=0;
  function close(reason=new DOMException('Lectura cancelada','AbortError')){
   if(failure)return;
   failure=reason;
   worker.terminate();
   signal?.removeEventListener('abort',cancel);
   for(const job of jobs.values()){
    clearTimeout(job.timer);
    job.reject(reason);
   }
   jobs.clear();
  }
  const cancel=()=>close();
  signal?.addEventListener('abort',cancel,{once:true});
  worker.onerror=()=>close(Error('No se pudo ejecutar el lector DWG en el navegador.'));
  worker.onmessageerror=()=>close(Error('El navegador no pudo recibir la vista del DWG.'));
  worker.onmessage=({data})=>{
   const job=jobs.get(data.id);
   if(!job)return;
   clearTimeout(job.timer);
   jobs.delete(data.id);
   if(data.error)job.reject(Error(data.error));else job.resolve(data);
  };
  function request(data,transfer=[],timeout=20000){
   if(failure)return Promise.reject(failure);
   const id=++sequence;
   return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>close(Error('El procesamiento del DWG ha superado el tiempo disponible.')),timeout);
    jobs.set(id,{resolve,reject,timer});
    try{worker.postMessage({id,...data},transfer);}catch(error){close(error);}
   });
  }
  try{
   // Large drawings have more time to parse. A redraw has its own fixed budget.
   const timeout=Math.min(60000,20000+Math.floor(blob.size/megabyte)*800);
   const initial=await request({bytes,legacyFrame},[bytes],timeout);
   const {layers,pages,version,first}=initial;
   const hiddenLayers=visibility=>layers.filter(({name,visible})=>
    (Object.hasOwn(visibility??{},name)?visibility[name]:visible)===false).map(({name})=>name);
   let cachedKey=JSON.stringify([1,hiddenLayers()]),cachedFrame=first;
   return {pages:pages.length,format:'DWG',readOnly:true,metadata:{layers,pages,version,legacyFrame:initial.legacyFrame},
    async renderVector(page,{cadLayers}={}){
     if(failure)throw failure;
     const hidden=hiddenLayers(cadLayers),key=JSON.stringify([page,hidden]);
     if(key===cachedKey)return cachedFrame;
     const {svg,width,height,notice}=await request({page,hidden});
     cachedKey=key;
     cachedFrame={svg,width,height,notice};
     return cachedFrame;
    },close};
  }catch(error){close();throw error;}
 }
 return {open};
})();
