/* Local DWG decoding in a dedicated worker. The original file stays untouched. */
var ModernoDwgPreview=(()=>{
 const WORKER_URL='/brand/cad/dwg-preview-worker.js?v=1';
 async function open(blob,{signal}={}){
  if(blob.size>50*1024*1024)throw Error('Límite de archivo CAD: 50 MB');
  const bytes=await blob.arrayBuffer();
  signal?.throwIfAborted();
  const worker=new Worker(WORKER_URL),jobs=new Map();
  let active=true,sequence=0;
  function close(reason=new DOMException('Lectura cancelada','AbortError')){
   if(!active)return;
   active=false;worker.terminate();signal?.removeEventListener('abort',cancel);
   for(const job of jobs.values()){clearTimeout(job.timer);job.reject(reason);}
   jobs.clear();
  }
  const cancel=()=>close();
  signal?.addEventListener('abort',cancel,{once:true});
  worker.onerror=()=>close(Error('No se pudo iniciar el lector DWG.'));
  worker.onmessage=({data})=>{
   const job=jobs.get(data.id);
   if(!job)return;
   clearTimeout(job.timer);jobs.delete(data.id);
   if(data.error)job.reject(Error(data.error));else job.resolve(data);
  };
  function request(data,transfer=[]){
   if(!active)return Promise.reject(new DOMException('Lectura cancelada','AbortError'));
   const id=++sequence;
   return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>close(Error('La lectura del DWG ha superado el tiempo disponible.')),20000);
    jobs.set(id,{resolve,reject,timer});
    try{worker.postMessage({id,...data},transfer);}catch(error){close(error);}
   });
  }
  try{
   const first=await request({bytes},[bytes]);
   const visibility=first.layers.map(layer=>[layer.name,layer.visible]);
   const initialHidden=JSON.stringify(visibility.filter(([,visible])=>!visible).map(([name])=>name));
   return {pages:1,format:'DWG',readOnly:true,metadata:{layers:first.layers},
    async pageSize(){return {width:first.width,height:first.height};},
    async render(page,canvas,{cadLayers}={}){
     if(page!==1)throw Error('Página CAD no válida');
     const hidden=visibility.filter(([name,visible])=>(Object.hasOwn(cadLayers??{},name)?cadLayers[name]:visible)===false).map(([name])=>name);
     const svg=JSON.stringify(hidden)===initialHidden?first.svg:(await request({hidden})).svg;
     const objectURL=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}));
     try{
      const image=new Image();image.src=objectURL;await image.decode();
      if(!active)throw new DOMException('Lectura cancelada','AbortError');
      canvas.width=first.width;canvas.height=first.height;
      const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0);
     }finally{URL.revokeObjectURL(objectURL);}
    },close};
  }catch(error){close();throw error;}
 }
 return {open};
})();
