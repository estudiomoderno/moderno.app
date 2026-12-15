/* Consulta de Gestoría. No utiliza formularios de edición ni escribe bloques. */
var gestoriaStatusText='Solo lectura',gestoriaLoading=false,gestoriaFailed=false,gestoriaSurface=null,gestoriaRequest=0;
function gestoriaStatus(message){
  if(message)gestoriaStatusText=message;
  const tag=document.getElementById('gestoria-read-status');
  if(tag)tag.textContent=gestoriaStatusText;
  if(gestoriaSurface?.host.isConnected)gestoriaSurface.component?.update(gestoriaReadProps());
}
async function gestoriaLoad(){
  const estudio=ESTUDIO_ID,request=++gestoriaRequest;
  gestoriaLoading=true;gestoriaFailed=false;
  gestoriaStatus('Solo lectura · Actualizando consulta…');
  let response;
  try { response=await sb.rpc('gestoria_consultar',{p_estudio:estudio}); } catch {}
  if(_accessRole!=='gestoria'||ESTUDIO_ID!==estudio||request!==gestoriaRequest)return;
  gestoriaLoading=false;
  const {data,error}=response||{};
  if(error||!data||data.readonly!==true){_gestoriaData=null;gestoriaFailed=true;gestoriaStatus('Solo lectura · No se pudo actualizar');render();return;}
  _gestoriaData=data;showLogin(false);render();
  gestoriaStatus('Solo lectura · Consulta actualizada');
}
function gestoriaFiles(e){return [e.file,...(Array.isArray(e.files)?e.files:[])].filter(f=>f&&typeof f==='object'&&(f.type==='application/pdf'||/\.pdf$/i.test(f.name||''))&&(f.data||f.url));}
function gestoriaReadProps(){
  const data=_gestoriaData;
  const files=(record,label)=>gestoriaFiles(record).map(file=>file.name||label);
  return {
    kind:'gestoria',status:gestoriaStatusText,loading:gestoriaLoading,failed:gestoriaFailed,
    refresh:()=>{if(_accessRole==='gestoria')gestoriaLoad();},
    download:(type,row,index)=>gestoriaPdf(row,index,type),summary:gestoriaInvoice,
    tables:data?[
      {key:'projects',label:'Proyectos',columns:['Proyecto','Cliente','Importe'],rows:(data.projects||[]).map((p,index)=>({index,values:[p.num+' '+p.name,p.client||'',fmt(p.total||0)]}))},
      {key:'entries',label:'Contabilidad',columns:['Fecha','Concepto','Tipo','Importe','Estado'],rows:(data.entries||[]).map((e,index)=>({index,values:[e.date||'',e.concept||'',e.kind==='in'?'Ingreso':'Gasto',fmt(e.amount||0),e.status||''],files:files(e,'Descargar PDF')}))},
      {key:'invoices',label:'Facturas',columns:['Factura','Fecha','Cliente','Total'],summary:true,rows:(data.invoices||[]).map((f,index)=>({index,values:[f.ref||f.num||'',f.date||'',typeof f.client==='string'?f.client:'',fmt(f.total||0)],files:files(f,'Descargar PDF original')}))},
    ]:null,
  };
}
function gestoriaRender(view){
  gestoriaRelease();
  view.innerHTML='<section data-gestoria-fallback>'+vGestoria()+'</section>';
  const mount=globalThis.ModernoProfileComponent?.mountControlledSurfaces;if(!mount)return;
  const fallback=view.firstElementChild,host=document.createElement('div');host.dataset.gestoriaHost='';host.hidden=true;view.prepend(host);
  const recover=()=>{fallback.hidden=false;host.remove();};
  try{
    const component=mount(host,recover,()=>{if(host.isConnected){fallback.hidden=true;host.hidden=false;}});
    gestoriaSurface={host,component};component.update(gestoriaReadProps());
  }catch{recover();}
}
function gestoriaRelease(){gestoriaSurface?.component?.unmount();gestoriaSurface=null;}
function vGestoria(){
  const E=ModernoDaily.escape,d=_gestoriaData;
  const status='<p id="gestoria-read-status" role="status">'+E(gestoriaStatusText)+'</p>';
  if(!d)return '<h1>Finanzas y Contabilidad</h1><p>No hay una consulta disponible.</p>'+status+'<button class="btn btn-dark" onclick="gestoriaLoad()">Reintentar</button>';
  return '<h1>Finanzas y Contabilidad</h1><p>Gestoría · Solo lectura. Puedes consultar y descargar PDF.</p>'+status+'<button class="btn btn-ghost" onclick="gestoriaLoad()">Actualizar consulta</button>'+
  '<h2 class="sec">Proyectos</h2><div class="ws-table-wrap"><table class="ws-task-table"><thead><tr><th>Proyecto</th><th>Cliente</th><th>Importe</th></tr></thead><tbody>'+(d.projects||[]).map(p=>'<tr><td>'+E(p.num+' '+p.name)+'</td><td>'+E(p.client||'')+'</td><td>'+fmt(p.total||0)+'</td></tr>').join('')+'</tbody></table></div>'+
  '<h2 class="sec">Contabilidad</h2><div class="ws-table-wrap"><table class="ws-task-table"><thead><tr><th>Fecha</th><th>Concepto</th><th>Tipo</th><th>Importe</th><th>Estado</th><th>PDF</th></tr></thead><tbody>'+(d.entries||[]).map((e,i)=>'<tr><td>'+E(e.date||'')+'</td><td>'+E(e.concept||'')+'</td><td>'+(e.kind==='in'?'Ingreso':'Gasto')+'</td><td>'+fmt(e.amount||0)+'</td><td>'+E(e.status||'')+'</td><td>'+gestoriaFiles(e).map((f,j)=>'<button class="btn btn-ghost" onclick="gestoriaPdf('+i+','+j+')">'+E(f.name||'Descargar PDF')+'</button>').join('')+'</td></tr>').join('')+'</tbody></table></div>'+
  '<h2 class="sec">Facturas</h2><div class="ws-table-wrap"><table class="ws-task-table"><thead><tr><th>Factura</th><th>Fecha</th><th>Cliente</th><th>Total</th><th>Documento</th></tr></thead><tbody>'+(d.invoices||[]).map((f,i)=>'<tr><td>'+E(f.ref||f.num||'')+'</td><td>'+E(f.date||'')+'</td><td>'+E(typeof f.client==='string'?f.client:'')+'</td><td>'+fmt(f.total||0)+'</td><td>'+gestoriaFiles(f).map((file,j)=>'<button class="btn btn-ghost" onclick="gestoriaPdf('+i+','+j+',&quot;invoices&quot;)">'+E(file.name||'Descargar PDF original')+'</button>').join('')+'<button class="btn btn-ghost" onclick="gestoriaInvoice('+i+')">Resumen PDF</button></td></tr>').join('')+'</tbody></table></div>';
}
async function gestoriaPdf(entry,index,kind='entries',originalViewer=false){
  if(_accessRole!=='gestoria'||!_gestoriaData)return;
  const consulta=_gestoriaData,estudio=ESTUDIO_ID;
  if(!['entries','invoices'].includes(kind))return;
  const f=gestoriaFiles((_gestoriaData[kind]||[])[entry]||{})[index];if(!f)return;
  const src=await fileResolveForView(f);if(!src)return;
  const valid=()=>_accessRole==='gestoria'&&ESTUDIO_ID===estudio&&_gestoriaData===consulta;
  if(!valid())return;
  if(!originalViewer&&globalThis.ModernoDocumentEditor?.openAttachment({
    url:src,title:f.name||'Factura',filename:f.name,valid,fallback:()=>gestoriaPdf(entry,index,kind,true),
  }))return;
  const a=document.createElement('a');a.href=src;a.download=f.name||'documento.pdf';a.target='_blank';a.rel='noopener';a.click();
}
async function gestoriaInvoice(index){
  if(_accessRole!=='gestoria'||!_gestoriaData)return;
  const f=(_gestoriaData.invoices||[])[index];if(!f)return;
  const E=ModernoDaily.escape,em=_gestoriaData.emitter||{},z=document.getElementById('printZone');
  z.innerHTML='<article style="padding:24px"><h1>Consulta de factura '+E(f.ref||f.num||'')+'</h1><p>Resumen de consulta. No sustituye al documento original.</p><p>'+E(em.name||'')+' · '+E(em.nif||'')+'</p><p>'+E(em.addr||'')+' '+E(em.city||'')+'</p><p>'+E(f.date||'')+' · '+E(typeof f.client==='string'?f.client:'')+'</p><table style="width:100%"><thead><tr><th>Concepto</th><th>Cantidad</th><th>Precio</th></tr></thead><tbody>'+(f.lines||[]).filter(l=>l.hidden!==true&&l.on!==false).map(l=>'<tr><td>'+E(l.name||'')+'</td><td>'+E(l.qty||0)+'</td><td>'+fmt(l.price||0)+'</td></tr>').join('')+'</tbody></table><p><b>Total: '+fmt(f.total||0)+'</b></p></article>';
  await printAs('Factura '+(f.ref||f.num||''));
}
