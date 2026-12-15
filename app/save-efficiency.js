(function(root){
  'use strict';
  const own=(v,k)=>Object.prototype.hasOwnProperty.call(v,k);
  const isObject=value=>value!==null&&typeof value==='object';
  // The inputs are JSON snapshots. Comparing their fields avoids re-encoding
  // each ancestor of a changed record just to discover that it differs.
  function equal(a,b){
    if(a===b)return true;
    if(!isObject(a)||!isObject(b)||Array.isArray(a)!==Array.isArray(b))return false;
    if(Array.isArray(a))return a.length===b.length&&a.every((value,i)=>equal(value,b[i]));
    const keys=Object.keys(a);
    return keys.length===Object.keys(b).length&&keys.every(key=>own(b,key)&&equal(a[key],b[key]));
  }
  // Paths are arrays, not JavaScript expressions or JSON Pointer strings.
  // Array length changes use one splice; stable arrays keep field-level edits.
  function delta(before,after,max=64){
    const ops=[];
    function walk(a,b,path){
      if(a===b)return;
      if(Array.isArray(a)&&Array.isArray(b)){
        if(a.length===b.length){
          for(let i=0;i<b.length;i++)if(a[i]!==b[i])walk(a[i],b[i],path.concat(String(i)));
          return;
        }
        let first=0,last=0;
        while(first<Math.min(a.length,b.length)&&equal(a[first],b[first]))first++;
        while(last<Math.min(a.length,b.length)-first&&equal(a[a.length-1-last],b[b.length-1-last]))last++;
        add({op:'splice',path,index:first,delete:a.length-first-last,items:b.slice(first,b.length-last)});return;
      }
      if(isObject(a)&&isObject(b)&&!Array.isArray(a)&&!Array.isArray(b)){
        for(const k of Object.keys(a))if(!own(b,k))add({op:'remove',path:path.concat(k)});
        for(const k of Object.keys(b)){
          if(!own(a,k))add({op:'set',path:path.concat(k),value:b[k]});
          else if(a[k]!==b[k])walk(a[k],b[k],path.concat(k));
        }
        return;
      }
      add({op:'set',path,value:b});
    }
    function add(op){
      if(ops.length>=max||op.path.length>64)throw Error('delta too large');
      ops.push(op);
    }
    try{walk(before,after,[]);return ops;}catch{return null;}
  }
  function change(plan){
    const full={bloque:plan.b,contenido:plan.merged,base:plan.version};
    if(plan.base===undefined||plan.version===null)return full;
    let base;try{base=plan.patchBase!==undefined?plan.patchBase:typeof plan.base==='string'?JSON.parse(plan.base):plan.base;}catch{return full;}
    const ops=delta(base,plan.merged);
    if(!ops)return full;
    const patch={bloque:plan.b,cambios:ops,base:plan.version};
    const fullLength=typeof plan.mergedHash==='string'
      ? JSON.stringify({...full,contenido:null}).length-4+plan.mergedHash.length
      : JSON.stringify(full).length;
    return JSON.stringify(patch).length<fullLength*.8?patch:full;
  }
  function backoff(attempt,random=Math.random){return Math.round(Math.min(120000,15000*2**Math.min(3,Math.max(0,attempt-1)))*(.85+.3*random()));}
  // No names, URLs, user identifiers, input values or server error text.
  function metrics(limit=120){
    const events=[];
    function record(operation,{ms=0,bytes=0,ok=true,delta=false}={}){
      if(!['save','poll','local','render'].includes(operation))return;
      events.push({operation,ms:Math.max(0,Math.round(ms)),bytes:Math.max(0,Math.round(bytes)),ok:!!ok,delta:!!delta,at:Date.now()});
      if(events.length>limit)events.splice(0,events.length-limit);
    }
    function snapshot(){return ['save','poll','local','render'].map(operation=>{
      const rows=events.filter(e=>e.operation===operation),times=rows.map(e=>e.ms).sort((a,b)=>a-b);
      return {operation,count:rows.length,errors:rows.filter(e=>!e.ok).length,p95:times.length?times[Math.ceil(times.length*.95)-1]:0,bytes:rows.reduce((n,e)=>n+e.bytes,0),deltas:rows.filter(e=>e.delta).length};
    });}
    return {record,snapshot};
  }
  const api={delta,change,backoff,metrics};
  root.ModernoEfficiency=api;
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
