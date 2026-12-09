/* Explicit, field-by-field library refresh into an unsaved editor draft only. */
var SpecMaster=(()=>{
 const fields={name:'Nombre',url:'Enlace',sku:'Referencia / variante',supplier:'Proveedor',dims:'Dimensiones',
  material:'Material / acabado',color:'Color',plazo:'Plazo',unit:'Unidad',price:'Precio cliente',cost:'Coste profesional'};
 function comparison(libId,library,allowed){
  const origin=ModernoSpec.origin({libId},library);
  if(origin.kind==='independiente')return null;
  const note={biblioteca:'Copia independiente de biblioteca.',ambiguo:'Origen de biblioteca ambiguo.',no_disponible:'El producto de origen ya no está disponible en biblioteca.'}[origin.kind];
  if(!origin.master||!allowed)return {note,master:null,fields:[]};
  const selected=Object.entries(fields).filter(([key])=>Object.hasOwn(origin.master,key)).map(([key,label])=>({key,label,value:String(origin.master[key]??'')}));
  return {note,master:JSON.stringify(origin.master),fields:selected};
 }
 return {comparison};
})();
